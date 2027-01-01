#Requires -Version 5.1
# Only read official files from the supplied installation. Every installer
# invocation explicitly targets a fresh tree without the Windhawk executable.
[CmdletBinding()]
param(
    [Parameter(Mandatory=$true)]
    [ValidateNotNullOrEmpty()]
    [string]$WindhawkRoot,
    [string]$CachePath,
    [switch]$Offline,
    [string]$LegacyRuntime
)
$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest
# Intentional offline cache misses and a rejected restore are tested under PowerShell 7.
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
foreach ($path in @($manager, $hostTest, $powershell)) {
    if (![IO.File]::Exists($path)) { throw "缺少测试文件 $path" }
}
foreach ($item in @('dependencies.json', 'files.sha256', 'legacy-v1.sha256',
        'mt-bridge.cjs', 'worker.py', 'windhawk-zh-cn.js', 'offline-v1.js.bak')) {
    if (![IO.File]::Exists((Join-Path $bundle $item))) { throw "缺少新版文件 $item" }
}
if ([IO.File]::Exists((Join-Path $bundle 'runtime.zip'))) {
    throw '新版发布目录中仍有旧 runtime.zip，请改用干净的构建目录。'
}
if ($CachePath) {
    $CachePath = $ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($CachePath)
}
if ($LegacyRuntime) {
    $LegacyRuntime = (Get-Item -LiteralPath $LegacyRuntime).FullName
    Assert-TestFile $LegacyRuntime '9B37A55DAC4782BD7566C093AAA610FEA8C11E22A9E9D60D8B5BAB85CAE04EBC'
    Add-Type -AssemblyName System.IO.Compression.FileSystem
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
$emptyCache = Join-Path $trial '空缓存'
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
$directories += $emptyCache

function Assert-TestTree {
    if ($trial -ne (Join-Path $scratch $unique) -or $base -eq $source) { throw '隔离路径校验失败。' }
    foreach ($dir in $directories) {
        if (![IO.Directory]::Exists($dir) -or
            ([IO.File]::GetAttributes($dir) -band [IO.FileAttributes]::ReparsePoint)) {
            throw "临时目录缺失或为链接 $dir"
        }
    }
}
function Invoke-TestStep([string]$Action, [int]$Expected = 0, [switch]$EmptyOfflineCache) {
    Assert-TestTree
    $options = @()
    if ($EmptyOfflineCache) {
        if ([IO.Directory]::GetFileSystemEntries($emptyCache).Length) { throw '空缓存测试目录中存在意外文件。' }
        $options += @('-CachePath', $emptyCache, '-Offline')
    } else {
        if ($CachePath) { $options += @('-CachePath', $CachePath) }
        if ($Offline) { $options += '-Offline' }
    }
    Write-Host ">> $Action (expected exit $Expected)"
    & $powershell -NoProfile -NonInteractive -File $manager -Action $Action -WindhawkRoot $trial @options
    if ($LASTEXITCODE -ne $Expected) { throw "$Action failed (exit $LASTEXITCODE)" }
    if ($EmptyOfflineCache -and [IO.Directory]::GetFileSystemEntries($emptyCache).Length) {
        throw '离线操作向空缓存写入了文件。'
    }
}
function Assert-OriginalMode {
    foreach ($name in $originals.Keys) {
        Assert-TestFile (Join-Path $base $name) $originals[$name]
    }
    if ([IO.Directory]::Exists($engine) -or [IO.File]::Exists($entry) -or [IO.File]::Exists($script)) {
        throw '原版界面中残留翻译文件。'
    }
}
function Assert-StaticMode {
    Assert-TestFile $script (Get-TestDigest (Join-Path $bundle 'offline-v1.js.bak'))
    Assert-TestFile $index '91F29A7527F59BEAA14DCC907339E0CFDBA2955284313ABF125A77E9EA409A34'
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
    # Even if a populated caller cache exists, an explicit empty cache must fail closed.
    Invoke-TestStep 'Install' -Expected 1 -EmptyOfflineCache
    Assert-OriginalMode
    Invoke-TestStep 'Static'
    Assert-StaticMode
    Invoke-TestStep 'Install' -Expected 1 -EmptyOfflineCache
    Assert-StaticMode
    Write-Host 'PASS  缺少离线依赖时保护原版和静态汉化。'
    if ($LegacyRuntime) {
        Assert-TestTree
        [IO.Compression.ZipFile]::ExtractToDirectory($LegacyRuntime, $engine)
        $legacyPython = Join-Path $engine 'python\python312.zip'
        $legacyPythonHash = '3920D3955BD60FFCC20EF7341DD011210CD62A3244A9BF9FCF7C879986AB45B1'
        Assert-TestFile $legacyPython $legacyPythonHash
        Invoke-TestStep 'Install' -EmptyOfflineCache
        Assert-TestFile $legacyPython $legacyPythonHash
        Assert-TestFile $script (Get-TestDigest (Join-Path $bundle 'windhawk-zh-cn.js'))
        Invoke-TestStep 'Status' -EmptyOfflineCache
        & $node $hostTest $base
        if ($LASTEXITCODE) { throw '复用旧版引擎的翻译测试失败。' }
        Invoke-TestStep 'Restore' -EmptyOfflineCache
        Assert-OriginalMode
        Invoke-TestStep 'Status' -EmptyOfflineCache
        Write-Host 'PASS  v1.0.0 运行时离线复用、检查、翻译与还原。'
        Invoke-TestStep 'Static'
        Assert-StaticMode
    }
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
    Assert-OriginalMode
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
