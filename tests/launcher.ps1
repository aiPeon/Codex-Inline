# Windows PowerShell. Only operate on shortcuts in an isolated fixture.
$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot
$dir = Join-Path ([IO.Path]::GetTempPath()) ('inline-launcher-' + [guid]::NewGuid())
$desktop = Join-Path $dir 'Codex.lnk'
$menu = Join-Path $dir 'ChatGPT Inline.lnk'
$official = Join-Path $dir 'ChatGPT.lnk'
$taskbar = Join-Path $dir 'TaskBar'
$pin = Join-Path $taskbar 'ChatGPT.lnk'
$shell = New-Object -ComObject WScript.Shell
$explorer = New-Object -ComObject Shell.Application
function Get-AppxPackage($Name) { [pscustomobject]@{InstallLocation = $dir} }
function Install-Fixture {
    & (Join-Path $dir 'Install-InlineLauncher.ps1') -DesktopDirectory $dir -ProgramsDirectory $dir -TaskbarDirectory $taskbar | Out-Null
    foreach ($path in $desktop, $menu) {
        $link = $shell.CreateShortcut($path)
        $item = $explorer.Namespace($dir).ParseName([IO.Path]::GetFileName($path))
        if ($link.TargetPath -ne (Join-Path $dir 'InlineLauncher.exe') -or $link.Arguments -or
            $link.IconLocation -notmatch 'chatgpt-app-(light|dark)\.ico,0$' -or
            $item.ExtendedProperty('System.AppUserModel.ID') -cne 'com.openai.codex') {
            throw "Wrong launcher or identity: $path"
        }
    }
}
try {
    $src = New-Item -ItemType Directory -Path (Join-Path $dir 'src')
    $assets = New-Item -ItemType Directory -Path (Join-Path $dir 'app\resources') -Force
    foreach ($variant in 'light','dark') {
        [IO.File]::WriteAllText((Join-Path $assets.FullName "chatgpt-app-$variant.ico"), $variant)
    }
    New-Item -ItemType Directory -Path $taskbar | Out-Null
    Copy-Item -LiteralPath (Join-Path $root 'Install-InlineLauncher.ps1') -Destination $dir
    foreach ($file in 'TaskWin.cs','InlineLauncher.cs') {
        Copy-Item -LiteralPath (Join-Path $root "src\$file") -Destination $src.FullName
    }
    $start = Get-Content -Raw -LiteralPath (Join-Path $root 'Start-Inline.ps1')
    if ($start -match 'ChatGPT\.lnk|!App' -or $start -notmatch '\[TaskWin\]::Group\(') {
        throw 'Window grouping must be independent of the native Start Menu shortcut.'
    }
    Install-Fixture
    $initial = (Get-Item -LiteralPath $menu).LastWriteTimeUtc
    $native = $shell.CreateShortcut($official)
    $native.TargetPath = Join-Path $dir 'ChatGPT.exe'
    $native.Save()
    $before = (Get-FileHash -LiteralPath $official).Hash
    Copy-Item -LiteralPath $official -Destination $pin
    Install-Fixture
    if ($before -ne (Get-FileHash -LiteralPath $pin).Hash) { throw 'Modified native pin' }
    $pinned = $shell.CreateShortcut($pin)
    $pinned.TargetPath = Join-Path $dir 'InlineLauncher.exe'
    $pinned.Save()
    [TaskWin]::SetShortcutAppId($pin)
    [IO.File]::Delete($desktop)
    $old = $shell.CreateShortcut($desktop)
    $old.TargetPath = Join-Path $dir 'InlineLauncher.exe'
    $old.Save()
    Install-Fixture
    if ($shell.CreateShortcut($pin).IconLocation -ne $shell.CreateShortcut($menu).IconLocation -or
        $shell.CreateShortcut($pin).TargetPath -ne $pinned.TargetPath -or
        $explorer.Namespace($taskbar).ParseName('ChatGPT.lnk').ExtendedProperty('System.AppUserModel.ID') -cne 'com.openai.codex') {
        throw 'Icon update failed or damaged pin'
    }
    if ($before -ne (Get-FileHash -LiteralPath $official).Hash -or
        $initial -ne (Get-Item -LiteralPath $menu).LastWriteTimeUtc) { throw 'Unexpected shortcut rewrite' }
    $other = $shell.CreateShortcut($menu)
    $other.TargetPath = Join-Path $dir 'Other.exe'
    $other.Save()
    try { Install-Fixture; throw 'Unexpected overwrite' }
    catch { if ($_.Exception.Message -notlike 'Refusing to overwrite unrelated shortcut:*') { throw } }
    'PASS: fresh install, native shortcut replacement, identity repair, idempotence, unrelated shortcut protection'
} finally {
    if ((Split-Path -Leaf $dir) -match '^inline-launcher-[0-9a-f-]{36}$' -and
        (Split-Path -Parent $dir) -eq [IO.Path]::GetTempPath().TrimEnd('\') -and (Test-Path -LiteralPath $dir)) {
        Remove-Item -LiteralPath $dir -Recurse -Force
    }
}
