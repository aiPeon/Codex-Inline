param([switch]$Check,[int]$RestartId=0,[string]$ThreadId,[string]$TurnId)
$ErrorActionPreference='Stop'
Set-Location -LiteralPath $PSScriptRoot
$log=Join-Path $PSScriptRoot 'logs\inline-start.log'
function Write-Status([string]$line){
 Add-Content -LiteralPath $log -Value ("{0:s} {1}" -f (Get-Date),$line) -Encoding UTF8
}
function Find-CodexMain {
 $apps=@(Get-CimInstance Win32_Process -Filter "Name='ChatGPT.exe'" | Where-Object {
  $_.ExecutablePath -eq $exe -and $_.CommandLine -notmatch '--type='
 })
 if($apps.Count -gt 1){throw 'Multiple desktop sessions detected. Launch cancelled.'}
 if($apps.Count -eq 1){
  if($apps[0].CommandLine -match '--user-data-dir'){throw 'A separate profile is open. Launch cancelled.'}
  return $apps[0]
 }
}
function Get-InlinePort($item){
 if($null -eq $item){return 0}
 return [int]([regex]::Match($item.CommandLine,'--remote-debugging-port=(\d+)').Groups[1].Value)
}
function Set-InlineTaskbarGroup([int]$ProcessId){
 try{
  if(!('TaskWin' -as [type])){Add-Type -Path (Join-Path $PSScriptRoot 'src\TaskWin.cs')}
  $p=Get-Process -Id $ProcessId
  for($i=0;$i -lt 50 -and $p.MainWindowHandle -eq 0;$i++){
   Start-Sleep -Milliseconds 200
   $p.Refresh()
  }
  if($p.Path -eq $exe -and $p.MainWindowHandle -ne 0){
   [TaskWin]::Group($p.MainWindowHandle,$p.Id)
   Write-Status "Grouped main window $ProcessId under $([TaskWin]::AppId)"
  }else{Write-Status "Taskbar grouping: no matching main window for $ProcessId"}
 }catch{Write-Status "Taskbar grouping: $($_.Exception.Message)"}
}
$guard=New-Object Threading.Mutex($false,'Local\CodexInlineDefaultLaunch')
$owned=$false
try {
 $pkg=Get-AppxPackage -Name OpenAI.Codex | Select-Object -First 1
 $exe=Join-Path $pkg.InstallLocation 'app\ChatGPT.exe'
 $node=Get-Command node.exe -CommandType Application | ForEach-Object { $_.Source } |
   Where-Object { ([version](& $_ -p 'process.versions.node')).Major -ge 22 } | Select-Object -First 1
 if(!$node){throw 'Node.js 22 or later is required.'}
 $worker=Join-Path $PSScriptRoot 'src\inline-worker.mjs'
 $probe=Join-Path $PSScriptRoot 'src\inline-check.mjs'
 if($RestartId){
  $old=Find-CodexMain
  if(!$old -or $old.ProcessId -ne $RestartId -or (Get-InlinePort $old)){throw 'Original session changed.'}
  Write-Status 'Waiting for the current reply to finish.'
  & $node $probe wait $ThreadId $TurnId
  if($LASTEXITCODE -ne 0){Write-Status 'Restart skipped: busy, cancelled or different turn.';return}
 }
 $owned=$guard.WaitOne(25000)
 if(!$owned){throw 'Another launch is still in progress.'}
 $main=Find-CodexMain
 if($RestartId -and $main){
  if($main.ProcessId -ne $RestartId -or $main.CreationDate -ne $old.CreationDate){throw 'Session changed before restart.'}
  $process=Get-Process -Id $RestartId
  if($process.MainWindowHandle -ne 0){
   if(!$process.CloseMainWindow()){throw 'Normal close was declined.'}
   [void]$process.WaitForExit(4000)
  }
  $process.Refresh()
  if(!$process.HasExited){
   if($process.MainWindowHandle -ne 0){throw 'Window remains open. Restart cancelled.'}
   & $node $probe wait $ThreadId $TurnId
   if($LASTEXITCODE -ne 0){throw 'Activity detected. Restart cancelled.'}
   $process.Refresh()
   if(!$process.HasExited -and $process.MainWindowHandle -eq 0){
    Write-Status 'Closing the idle tray instance.'
    Stop-Process -InputObject $process -ErrorAction Stop
    if(!$process.WaitForExit(8000)){throw 'Waiting for shutdown timed out.'}
   }
  }
  Start-Sleep -Milliseconds 1200
  $main=Find-CodexMain
 }
 if(!$main){
  if($Check){'stopped';return}
  $listener=[Net.Sockets.TcpListener]::new([Net.IPAddress]::Loopback,0)
  $listener.Start()
  $port=$listener.LocalEndpoint.Port
  $listener.Stop()
  Write-Status 'Opening official desktop app with its default profile.'
  $app=Start-Process -FilePath $exe -ArgumentList "--remote-debugging-address=127.0.0.1 --remote-debugging-port=$port" -PassThru
  Start-Sleep -Milliseconds 1200
  $main=Find-CodexMain
  if(!$main){throw 'Desktop app did not start.'}
 }elseif(!$Check){
  if((Get-Process -Id $main.ProcessId).MainWindowHandle -eq 0){
   Start-Process -FilePath $exe
  }else{
   (New-Object -ComObject WScript.Shell).AppActivate([int]$main.ProcessId) | Out-Null
  }
 }
 $appId=$main.ProcessId
 $port=Get-InlinePort $main
 if(!$Check){Set-InlineTaskbarGroup $appId}
 if(!$port){
  "window=$appId default-profile no-debug"
  Write-Status 'Reused existing standard app. No second instance launched.'
  return
 }
 for($i=0;$i -lt 20;$i++){
  $listen=Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue
  if($listen){break}
  Start-Sleep -Milliseconds 300
 }
 if(!$listen -or @($listen | Where-Object {$_.LocalAddress -ne '127.0.0.1' -or $_.OwningProcess -ne $appId}).Count){throw 'Cannot verify local-only endpoint for this app.'}
 $existing=Get-CimInstance Win32_Process -Filter "Name='node.exe'" | Where-Object {$_.CommandLine -like "*inline-worker.mjs* $port $appId*"}
 if($Check){
  "window=$appId worker=$($existing.ProcessId) loopback=$($listen.LocalAddress)"
  & $node $probe check $port
  if($LASTEXITCODE -ne 0){throw 'No ready Inline composer detected.'}
  return
 }
 if(!$existing){
  $env:INLINE_PACKAGE_FAMILY=$pkg.PackageFamilyName
  $env:INLINE_CODEX_EXE=Join-Path $pkg.InstallLocation 'app\resources\codex.exe'
  $child=Start-Process -FilePath $node -ArgumentList ('"'+$worker+'" '+$port+' '+$appId) -WindowStyle Hidden -WorkingDirectory $PSScriptRoot -RedirectStandardError (Join-Path $PSScriptRoot 'logs\inline-error.txt') -PassThru
  if($child.WaitForExit(1200)){throw 'Inline worker exited. See logs\inline-error.txt.'}
 }
 Write-Status "Default window $appId, loopback verified, worker started or reused."
 $guard.ReleaseMutex()
 $owned=$false
 for($i=0;$i -lt 20;$i++){
  $status=& $node $probe check $port
  if($LASTEXITCODE -eq 0){Write-Status "Verified $status";return}
  Start-Sleep -Milliseconds 900
 }
 Write-Status 'No active composer verified yet. Worker will attach when available.'
} catch {
 Write-Status $_.Exception.Message
 if($Check){throw}
 if($RestartId -and $exe -and !(Get-Process ChatGPT -ErrorAction SilentlyContinue)){
  Start-Process -FilePath $exe
 }
} finally {
 if($owned){$guard.ReleaseMutex()}
 $guard.Dispose()
}
