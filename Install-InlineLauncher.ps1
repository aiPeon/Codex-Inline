param(
    [string]$DesktopDirectory = [Environment]::GetFolderPath('Desktop'),
    [string]$ProgramsDirectory = [Environment]::GetFolderPath('Programs'),
    [string]$TaskbarDirectory = "$env:APPDATA\Microsoft\Internet Explorer\Quick Launch\User Pinned\TaskBar"
)
$ErrorActionPreference = 'Stop'
$script = Join-Path $PSScriptRoot 'Start-Inline.ps1'
$launcher = Join-Path $PSScriptRoot 'InlineLauncher.exe'
$compiler = Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
$shell = New-Object -ComObject WScript.Shell
$desktop = Join-Path $DesktopDirectory 'Codex.lnk'
$menu = Join-Path $ProgramsDirectory 'ChatGPT Inline.lnk'
$backup = Join-Path $PSScriptRoot 'legacy\shortcuts\Codex-before-launcher.lnk'
$links = foreach ($path in $desktop, $menu) {
    $link = $shell.CreateShortcut($path)
    if (Test-Path -LiteralPath $path) {
        $legacy = $path -eq $desktop -and
            [IO.Path]::GetFileName($link.TargetPath) -eq 'powershell.exe' -and
            $link.Arguments.EndsWith('-File "' + $script + '"', [StringComparison]::OrdinalIgnoreCase)
        if ($legacy) {
            if (Test-Path -LiteralPath $backup) { throw "Backup already exists: $backup" }
        } elseif ($link.TargetPath -ne $launcher -or $link.Arguments) {
            throw "Refusing to overwrite unrelated shortcut: $path"
        }
    }
    $link
}

$source = Join-Path $PSScriptRoot 'src\InlineLauncher.cs'
if (!(Test-Path -LiteralPath $launcher) -or
    (Get-Item -LiteralPath $source).LastWriteTimeUtc -gt (Get-Item -LiteralPath $launcher).LastWriteTimeUtc) {
    & $compiler /nologo /target:winexe /optimize+ "/out:$launcher" $source
    if ($LASTEXITCODE -ne 0) { throw 'Could not build the Inline launcher.' }
}
if (!('TaskWin' -as [type])) { Add-Type -Path (Join-Path $PSScriptRoot 'src\TaskWin.cs') }
$package = Get-AppxPackage -Name OpenAI.Codex | Select-Object -First 1
if (!$package) { throw 'Install the OpenAI.Codex desktop app first.' }
# Keep the packaged taskbar artwork available after the versioned app directory changes.
$theme = Get-ItemProperty -LiteralPath 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Themes\Personalize' -ErrorAction SilentlyContinue
$variant = if ($theme.SystemUsesLightTheme -eq 0) { 'dark' } else { 'light' }
$iconSource = Join-Path $package.InstallLocation "app\resources\chatgpt-app-$variant.ico"
$iconFile = Join-Path $PSScriptRoot "chatgpt-app-$variant.ico"
if (Test-Path -LiteralPath $iconSource) {
    if (!(Test-Path -LiteralPath $iconFile) -or
        (Get-FileHash -LiteralPath $iconSource).Hash -ne (Get-FileHash -LiteralPath $iconFile).Hash) {
        Copy-Item -LiteralPath $iconSource -Destination $iconFile
    }
}
if (!(Test-Path -LiteralPath $iconFile)) { $iconFile = Join-Path $package.InstallLocation 'app\ChatGPT.exe' }
$icon = "$iconFile,0"
foreach ($link in $links) {
    if ($link.TargetPath -ne $launcher -or $link.WorkingDirectory -ne $PSScriptRoot -or $link.IconLocation -ne $icon) {
        if ([IO.Path]::GetFileName($link.TargetPath) -eq 'powershell.exe') {
            [IO.Directory]::CreateDirectory([IO.Path]::GetDirectoryName($backup)) | Out-Null
            [IO.File]::Copy($desktop, $backup)
        }
        $link.TargetPath = $launcher
        $link.Arguments = ''
        $link.WorkingDirectory = $PSScriptRoot
        $link.IconLocation = $icon
        $link.Save()
    }
    [TaskWin]::SetShortcutAppId($link.FullName)
    Write-Output "$($link.FullName) -> $launcher ($([TaskWin]::AppId))"
}

# Only update the artwork of the existing Inline pin. Leave native pins alone.
$pin = Join-Path $TaskbarDirectory 'ChatGPT.lnk'
if (Test-Path -LiteralPath $pin -PathType Leaf) {
    $link = $shell.CreateShortcut($pin)
    $folder = (New-Object -ComObject Shell.Application).Namespace($TaskbarDirectory)
    if ($link.TargetPath -eq $launcher -and !$link.Arguments -and
        $folder.ParseName('ChatGPT.lnk').ExtendedProperty('System.AppUserModel.ID') -ceq [TaskWin]::AppId -and
        $link.IconLocation -ne $icon) {
        $link.IconLocation = $icon
        $link.Save()
        [TaskWin]::RefreshIcon($pin)
        Write-Output "Updated pinned icon: $iconFile"
    }
}
