#Requires -Version 5.1
# Only read official files from the supplied installation. Every installer
# invocation explicitly targets a fresh, disposable tree containing no EXE.
[CmdletBinding()]
param(
    [Parameter(Mandatory=$true)]
    [ValidateNotNullOrEmpty()]
    [string]$WindhawkRoot
)
$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest
# An intentionally rejected restore is part of this test under PowerShell 7.
$PSNativeCommandUseErrorActionPreference = $false

$project = Split-Path -Parent $PSScriptRoot
$bundle = Join-Path $project 'dist'
$manager = Join-Path $bundle 'manage.ps1'
$hostTest = Join-Path $PSScriptRoot 'host.cjs'
$powershell = Join-Path $env:SystemRoot 'System32\WindowsPowerShell\v1.0\powershell.exe'
$node = (Get-Command 'node.exe' -CommandType Application | Select-Object -First 1).Source
$subdir = 'UI\resources\app\extensions\windhawk'
$source = Join-Path (Get-Item -LiteralPath $WindhawkRoot).FullName $subdir
$suffix = '.before-local-zh-1.7.3.bak'

function Get-TestDigest([string]$Path) {
    return (Get-FileHash -LiteralPath $Path -Algorithm SHA256).Hash
}
function Assert-TestFile([string]$Path, [string]$Digest) {
    if ((Get-TestDigest $Path) -ne $Digest) { throw "文件内容不匹配 $Path" }
}
foreach ($path in @($manager, $hostTest, $powershell, (Join-Path $bundle 'runtime.zip'),
        (Join-Path $bundle 'windhawk-zh-cn.js'), (Join-Path $bundle 'offline-v1.js.bak'),
        (Join-Path $bundle 'files.sha256'))) {
    if (![IO.File]::Exists($path)) { throw "缺少测试文件 $path" }
}

# Accept a clean installation or the original backups created by this project.
$originals = [ordered]@{
    'package.json' = 'FB9663B6CC3E46B85275453A31026ED4211C12D174C891066882475E33244A5D'
    'dist\extension.js' = '46A52A698DB47D04CB134C7DCA57A42A294BED614BB1C8323862219532C29563'
    'webview\index.html' = 'C0020888674A2B7BEB2F4079B31B27206492F49A69456FC6EE98893646A7CDEA'
    'webview\main.00022388fd0b5324.js' = 'A772F98F408CC230E29D6DBEBFADFFAC92310FE4D7220752262C09D6776DBA2D'
}
$inputs = @{}
foreach ($name in $originals.Keys) {
    $inputPath = Join-Path $source $name
    if (($name -in @('package.json','webview\index.html')) -and [IO.File]::Exists($inputPath + $suffix)) {
        $inputPath += $suffix
    }
    Assert-TestFile $inputPath $originals[$name]
    $inputs[$name] = $inputPath
}

$scratch = (Get-Item -LiteralPath ([IO.Path]::GetTempPath())).FullName
$unique = 'wh-测试 ' + [Guid]::NewGuid().ToString('N').Substring(0,16)
$trial = [IO.Path]::GetFullPath((Join-Path $scratch $unique))
$base = Join-Path $trial $subdir
$manifest = Join-Path $base 'package.json'
$index = Join-Path $base 'webview\index.html'
$script = Join-Path $base 'webview\windhawk-zh-cn.js'
$engine = Join-Path $base 'wh-local-en-zh-1'
$entry = Join-Path $base 'dist\extension.zh-local.js'
$directories = @($trial)
foreach ($component in $subdir.Split('\')) {
    $directories += (Join-Path $directories[-1] $component)
}
$directories += (Join-Path $base 'dist')
$directories += (Join-Path $base 'webview')

function Assert-TestTree {
    if ($trial -ne (Join-Path $scratch $unique) -or $base -eq $source) { throw '隔离路径校验失败。' }
    foreach ($dir in $directories) {
        if (![IO.Directory]::Exists($dir) -or
            ([IO.File]::GetAttributes($dir) -band [IO.FileAttributes]::ReparsePoint)) {
            throw "临时目录缺失或为链接 $dir"
        }
    }
}
function Invoke-TestStep([string]$Action, [int]$Expected = 0) {
    Assert-TestTree
    Write-Host ">> $Action (expected exit $Expected)"
    & $powershell -NoProfile -NonInteractive -File $manager -Action $Action -WindhawkRoot $trial
    if ($LASTEXITCODE -ne $Expected) { throw "$Action failed (exit $LASTEXITCODE)" }
}
function Assert-StaticMode {
    Assert-TestFile $script (Get-TestDigest (Join-Path $bundle 'offline-v1.js.bak'))
    Assert-TestFile $manifest $originals['package.json']
    Assert-TestFile ($index + $suffix) $originals['webview\index.html']
    if ([IO.Directory]::Exists($engine) -or [IO.File]::Exists($entry)) { throw '静态模式残留翻译引擎。' }
}

# No -Force, no recursive removal. On failure preserve the isolated tree for inspection.
[void](New-Item -Path $trial -ItemType Directory -ErrorAction Stop)
try {
    foreach ($dir in $directories) { [void][IO.Directory]::CreateDirectory($dir) }
    Assert-TestTree
    foreach ($name in $originals.Keys) {
        $destination = Join-Path $base $name
        [IO.File]::Copy($inputs[$name], $destination, $false)
        Assert-TestFile $destination $originals[$name]
    }
    Invoke-TestStep 'Status'
    Invoke-TestStep 'Static'
    Assert-StaticMode
    Invoke-TestStep 'Install'
    Invoke-TestStep 'Status'
    Invoke-TestStep 'Install'
    Assert-TestFile $script (Get-TestDigest (Join-Path $bundle 'windhawk-zh-cn.js'))
    Assert-TestFile ($index + $suffix) $originals['webview\index.html']
    Assert-TestFile ($manifest + $suffix) $originals['package.json']
    & $node --check $entry
    if ($LASTEXITCODE) { throw '扩展入口语法检查失败。' }
    & $node $hostTest $base
    if ($LASTEXITCODE) { throw '本地翻译集成测试失败。' }

    # A foreign edit must prevent a restore, leaving both entry points intact.
    $savedManifest = [IO.File]::ReadAllBytes($manifest)
    $savedIndex = Get-TestDigest $index
    [IO.File]::AppendAllText($manifest, ' ')
    $changed = Get-TestDigest $manifest
    Invoke-TestStep 'Restore' 1
    Assert-TestFile $manifest $changed
    Assert-TestFile $index $savedIndex
    [IO.File]::WriteAllBytes($manifest, $savedManifest)

    Invoke-TestStep 'Static'
    Assert-StaticMode
    Invoke-TestStep 'Install'
    Invoke-TestStep 'Restore'
    Invoke-TestStep 'Restore'
    Invoke-TestStep 'Status'
    Assert-TestTree
    foreach ($name in $originals.Keys) {
        Assert-TestFile (Join-Path $base $name) $originals[$name]
    }
    # Delete only the verified four copies. Non-empty directories fail the test.
    foreach ($name in $originals.Keys) { [IO.File]::Delete((Join-Path $base $name)) }
    for ($i = $directories.Count - 1; $i -ge 0; $i--) {
        [IO.Directory]::Delete($directories[$i], $false)
    }
    Write-Host 'PASS  安装、重装、备份、离线翻译、冲突保护、静态模式、重复还原及清理。'
} catch {
    Write-Warning "隔离测试失败，保留了临时目录 $trial"
    throw
}
