# Restore only the pinned upstream build and the reviewed local patch.
$ErrorActionPreference = 'Stop'
$target = Join-Path $PSScriptRoot 'codex-dashboard'
$patch = Join-Path $PSScriptRoot 'patches\dashboard-metrics.patch'
$revision = 'fde0a8d40a67a449cdf002167de56db81ea47844'
$source = 'https://github.com/Nobody0803102/codex-dashboard.git'
function Invoke-DashboardGit {
    & git -C $target @args
    if ($LASTEXITCODE -ne 0) { throw 'Dashboard restore failed. Inspect the Git output above.' }
}
if (!(Test-Path -LiteralPath $target)) {
    & git init -q $target
    if ($LASTEXITCODE -ne 0) { throw 'Cannot initialize Dashboard dependency.' }
    Invoke-DashboardGit remote add origin $source
} elseif (!(Test-Path -LiteralPath (Join-Path $target '.git'))) {
    throw 'Existing non-Git directory found. No files changed.'
}
if ((Invoke-DashboardGit remote get-url origin) -ne $source) { throw 'Unexpected upstream. No files changed.' }
if (!(Test-Path -LiteralPath (Join-Path $target 'plugins'))) {
    if (Get-ChildItem -LiteralPath $target -Force | Where-Object Name -ne '.git') { throw 'Existing files found. No checkout performed.' }
    Invoke-DashboardGit fetch --no-tags --depth=1 origin $revision
    Invoke-DashboardGit checkout --detach $revision
}
if ((Invoke-DashboardGit rev-parse HEAD) -ne $revision) { throw 'Unexpected Dashboard revision.' }
$changes = Invoke-DashboardGit diff HEAD --name-only -- plugins/codex-dashboard/runtime/metrics.mjs
if ($changes) {
    Invoke-DashboardGit apply --reverse --check $patch
} else {
    Invoke-DashboardGit apply --check $patch
    Invoke-DashboardGit apply $patch
}
Write-Output 'Codex Dashboard 0.1.7 and Inline patch are ready.'
