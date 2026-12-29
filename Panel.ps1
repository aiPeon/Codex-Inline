param([Parameter(Mandatory)][ValidateSet('Open','Stop')] [string]$Action, [switch]$NoBrowser)
$ErrorActionPreference = 'Stop'
$node = (Get-Command node.exe -CommandType Application | Select-Object -First 1).Source
$script = Join-Path $PSScriptRoot 'src\panel-server.mjs'
if ($Action -eq 'Stop') {
    & $node $script stop
    exit $LASTEXITCODE
}
$lock = [Threading.Mutex]::new($false, 'Local\CodexInlinePanel')
try {
    if (!$lock.WaitOne(10000)) { throw 'Panel startup busy.' }
    try {
        $url = & $node $script url 2>$null
        if ($LASTEXITCODE -ne 0) {
            $proc = Start-Process -WindowStyle Hidden -PassThru -FilePath $node -ArgumentList ('"' + $script + '" serve')
            for ($i = 0; $i -lt 20; $i++) {
                if ($proc.WaitForExit(150)) { throw 'Panel exited during startup.' }
                $url = & $node $script url 2>$null
                if ($LASTEXITCODE -eq 0) { break }
            }
        }
        if ($url -notmatch '^http://127\.0\.0\.1:\d+/[a-f0-9]{48}/$') { throw 'No local panel address.' }
        if (!$NoBrowser) { Start-Process -FilePath $url }
    } finally { $lock.ReleaseMutex() }
} finally { $lock.Dispose() }
