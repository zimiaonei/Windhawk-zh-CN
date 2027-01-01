[CmdletBinding()]
param(
    [Parameter(Mandatory=$true)][ValidateSet('Install','Restore','Static','Status','Prepare')][string]$Action,
    [string]$WindhawkRoot,
    [string]$CachePath,
    [switch]$Offline
)
$ErrorActionPreference='Stop'
Set-StrictMode -Version Latest

function Resolve-WindhawkExtension([string]$Root) {
    $relative='UI\resources\app\extensions\windhawk'
    $explicit=[bool]$Root
    if($explicit) {
        $candidates=@($Root)
    } else {
        $candidates=@()
        $uninstall='Microsoft\Windows\CurrentVersion\Uninstall\Windhawk'
        foreach($prefix in @('HKLM:\SOFTWARE','HKLM:\SOFTWARE\WOW6432Node')){
            $key=Get-ItemProperty -LiteralPath (Join-Path $prefix $uninstall) -Name InstallLocation -ErrorAction SilentlyContinue
            if($key -and $key.InstallLocation){$candidates+=$key.InstallLocation}
        }
        foreach($dir in @($env:ProgramW6432,$env:ProgramFiles,$PSScriptRoot)){
            if($dir){$candidates+=(Join-Path $dir 'Windhawk')}
        }
        $candidates+=$PSScriptRoot
        $candidates+=(Split-Path -Parent $PSScriptRoot)
    }
    $matchesFound=@()
    foreach($dir in $candidates){
        if(!$dir -or !(Test-Path -LiteralPath $dir -PathType Container)){continue}
        $full=(Get-Item -LiteralPath $dir).FullName
        if(!$explicit -and ![IO.File]::Exists((Join-Path $full 'windhawk.exe'))){continue}
        $ext=Join-Path $full $relative
        if(![IO.File]::Exists((Join-Path $ext 'dist\extension.js'))){continue}
        $cursor=$full
        foreach($part in @('')+($relative.Split('\'))){
            if($part){$cursor=Join-Path $cursor $part}
            if(([IO.File]::GetAttributes($cursor) -band [IO.FileAttributes]::ReparsePoint) -ne 0){
                throw "检测到链接目录，停止操作。$cursor"
            }
        }
        if($matchesFound -notcontains $ext){$matchesFound+=$ext}
    }
    if($matchesFound.Count -ne 1){throw '未找到唯一的 Windhawk 安装目录。请使用 -WindhawkRoot 指定含 windhawk.exe 的文件夹，详见使用说明。'}
    return $matchesFound[0]
}
# DOWNLOAD_HELPERS
function Get-Digest([string]$Path){
    if(![IO.File]::Exists($Path)){return ''}
    if(([IO.File]::GetAttributes($Path) -band [IO.FileAttributes]::ReparsePoint) -ne 0){throw "文件链接需要人工检查 $Path"}
    $h=[Security.Cryptography.SHA256]::Create()
    $stream=[IO.File]::OpenRead($Path)
    try{return [BitConverter]::ToString($h.ComputeHash($stream)).Replace('-','')}finally{$stream.Dispose();$h.Dispose()}
}
function Confirm-LocalFile([string]$Path,[string[]]$Allowed){
    if($Allowed -notcontains (Get-Digest $Path)){throw "文件与预期版本不符，已停止以保护原有改动。请检查 $Path"}
}
function Confirm-LocalDirectory([string]$Path) {
    if([IO.Directory]::Exists($Path) -and ([IO.File]::GetAttributes($Path) -band [IO.FileAttributes]::ReparsePoint) -ne 0){throw "目录是链接，未在其内执行安装或还原。$Path"}
}
if($Action -eq 'Prepare'){
    try{$verified=@(Get-SourceFiles);Write-Host "已校验 $($verified.Count) 个上游包，可离线安装。";exit 0}
    catch{Write-Host $_.Exception.Message -ForegroundColor Red;exit 1}
}
try{$base=Resolve-WindhawkExtension $WindhawkRoot}
catch{Write-Host $_.Exception.Message -ForegroundColor Red;exit 1}
Write-Host "Windhawk 扩展目录 $base"
$view=Join-Path $base 'webview'
$index=Join-Path $view 'index.html'
$backup=Join-Path $view 'index.html.before-local-zh-1.7.3.bak'
$scriptFile=Join-Path $view 'windhawk-zh-cn.js'
$engine=Join-Path $base 'wh-local-en-zh-1'
$original=Join-Path $base 'dist\extension.js'
$addition=Join-Path $base 'dist\extension.zh-local.js'
$manifest=Join-Path $base 'package.json'
$manifestCopy=Join-Path $base 'package.json.before-local-zh-1.7.3.bak'
$inventory=Join-Path $PSScriptRoot 'files.sha256'
$legacy=Join-Path $PSScriptRoot 'legacy-v1.sha256'
$oldHash='__STATIC__'
$newHash='__JS__'
$autoHashes=@(
    $newHash
    'EA5D1640DD205E6863F211E54270A9AC01AFB9394FA64A3141B6B6BA508B0B7C'
    '14A484CFE2276DE188EB4741A635108D16454BA5EDFA236E38C1692475CAAC26'
)
# Only our two scripts may differ from a verified runtime inventory on upgrade.
# Both v1.0.0 and v1.0.1 used the same scripts with different Python distributions.
$previousRuntime=@{
    'mt-bridge.cjs'=@('40DDE3F8C12B76CB49349253FB5085E4417EC1A4270DB0B42F8A007A112A0A19')
    'worker.py'=@(
        '1A814FFCD1FFFA9BF923E537ACF3D28DB339950451081DCC29995E20C2D9C4CE'
        '1F2BB359CF62F7C8B3E33EF1EDC2C0E147CF4D5CB32076425F27D1FEE172D641'
        'E4D7894769E85016F34A7F29839C81823415F2215FE83E790352D5C12670834E'
    )
}
$origIndex='C0020888674A2B7BEB2F4079B31B27206492F49A69456FC6EE98893646A7CDEA'
$zhIndex='91F29A7527F59BEAA14DCC907339E0CFDBA2955284313ABF125A77E9EA409A34'
$origManifest='FB9663B6CC3E46B85275453A31026ED4211C12D174C891066882475E33244A5D'
$zhManifest='F932E185BEA207BA508629AFCC6CD5BA1D2AF7BF68069A592315D5C8737F63B0'
$copyHash='6B75CE82D6FA5E3377E5BC65CCA813A999C57ECD411BDF7C6B7A50B4E0CD3CC2'
$utf8=New-Object System.Text.UTF8Encoding($false)
function Write-LocalFile([string]$Path,[byte[]]$Body,[string]$Expected,[string[]]$Before){
    Confirm-LocalFile $Path $Before
    if((Get-Digest $Path) -eq $Expected){return}
    $stage=$Path+'.'+[Guid]::NewGuid().ToString('N')+'.tmp'
    $fallback=$stage+'.old'
    try{
        [IO.File]::WriteAllBytes($stage,$Body)
        Confirm-LocalFile $stage @($Expected)
        Confirm-LocalFile $Path $Before
        if([IO.File]::Exists($Path)){[IO.File]::Replace($stage,$Path,$fallback)}
        else{[IO.File]::Move($stage,$Path)}
        Confirm-LocalFile $Path @($Expected)
        if([IO.File]::Exists($fallback)){[IO.File]::Delete($fallback)}
    }finally{if([IO.File]::Exists($stage)){[IO.File]::Delete($stage)}}
}
function Remove-LocalFile([string]$Path,[string[]]$Allowed){
    if([IO.File]::Exists($Path)){Confirm-LocalFile $Path $Allowed;[IO.File]::Delete($Path)}
}
function Get-ScriptTargets([string]$List) {
    $targets=@{}
    foreach($row in [IO.File]::ReadAllLines($List)){
        $name=$row.Substring(65)
        if(!$previousRuntime.ContainsKey($name)){continue}
        if($targets.ContainsKey($name)){throw "运行时清单存在重复条目 $name"}
        $targets[$name]=$row.Substring(0,64)
    }
    if($targets.Count -ne $previousRuntime.Count){throw '运行时清单缺少翻译脚本。'}
    return $targets
}
function Test-Runtime([string]$Location,[switch]$RemoveFiles,[switch]$AllowPrevious,[string]$List=$inventory) {
    $dirs=New-Object 'System.Collections.Generic.HashSet[string]'
    Confirm-LocalDirectory $Location
    $expectedRoot=[IO.Path]::GetFullPath($Location)+'\'
    $keep=$false
    foreach($row in [IO.File]::ReadAllLines($List)){
        $rel=$row.Substring(65).Replace('/','\')
        $f=[IO.Path]::GetFullPath([IO.Path]::Combine($Location,$rel))
        if(!$f.StartsWith($expectedRoot,[StringComparison]::OrdinalIgnoreCase)){throw '目录校验未通过。'}
        $parent=[IO.Path]::GetDirectoryName($f)
        while($parent -ne $Location){
            if(!$dirs.Add($parent)){break}
            Confirm-LocalDirectory $parent
            $parent=[IO.Path]::GetDirectoryName($parent)
        }
        $allowed=@($row.Substring(0,64))
        if(($AllowPrevious -or $RemoveFiles) -and $previousRuntime.ContainsKey($rel)){
            $allowed+=$previousRuntime[$rel]
        }
        if($RemoveFiles){
            if(![IO.File]::Exists($f)){continue}
            if($allowed -notcontains (Get-Digest $f)){$keep=$true;continue}
            try{[IO.File]::Delete($f)}catch{$keep=$true}
        }else{Confirm-LocalFile $f $allowed}
    }
    if($RemoveFiles){
        foreach($sub in ($dirs | Sort-Object -Property Length -Descending)){
            if([IO.Directory]::Exists($sub)){try{[IO.Directory]::Delete($sub,$false)}catch{$keep=$true}}
        }
        if([IO.Directory]::Exists($Location)){try{[IO.Directory]::Delete($Location,$false)}catch{$keep=$true}}
        if($keep){Write-Host '已保留修改过或仍在使用的文件。可关闭管理窗口，等待 90 秒后再运行还原清理。'}
    }
}
try{
    foreach($dir in @($base,$view,(Join-Path $base 'dist'),$engine)){Confirm-LocalDirectory $dir}
    Confirm-LocalFile $inventory @('__LIST__')
    Confirm-LocalFile $legacy @('__LEGACY__')
    if([IO.File]::Exists((Join-Path $engine 'python\python312.zip')) -or [IO.File]::Exists((Join-Path $engine 'python\python312.dll'))){
        $inventory=$legacy
        Write-Host '检测到 v1.0.0 本地引擎，将按旧版清单验证，完整时直接复用。'
    }
    Confirm-LocalFile $original @('46A52A698DB47D04CB134C7DCA57A42A294BED614BB1C8323862219532C29563')
    Confirm-LocalFile (Join-Path $view 'main.00022388fd0b5324.js') @('A772F98F408CC230E29D6DBEBFADFFAC92310FE4D7220752262C09D6776DBA2D')
    Confirm-LocalFile $index @($origIndex,$zhIndex)
    Confirm-LocalFile $backup @('',$origIndex)
    Confirm-LocalFile $manifest @($origManifest,$zhManifest)
    Confirm-LocalFile $manifestCopy @('',$origManifest)
    $uiBefore=Get-Digest $scriptFile
    if((@('',$oldHash)+$autoHashes) -notcontains $uiBefore){throw "汉化脚本已被修改，保留原文件。$scriptFile"}
    Confirm-LocalFile $addition @('',$copyHash)
    $plainIndex=$index
    if((Get-Digest $backup) -eq $origIndex){$plainIndex=$backup}
    Confirm-LocalFile $plainIndex @($origIndex)
    $html=[IO.File]::ReadAllText($plainIndex)
    $translated=$html.Replace('</body>','<script src="windhawk-zh-cn.js"></script></body>')
    $plainManifest=$manifest
    if((Get-Digest $manifestCopy) -eq $origManifest){$plainManifest=$manifestCopy}
    Confirm-LocalFile $plainManifest @($origManifest)
    $pkg=[IO.File]::ReadAllText($plainManifest)
    $newPkg=$pkg.Replace('"./dist/extension.js"','"./dist/extension.zh-local.js"')
    if($Action -eq 'Status'){
        if((Get-Digest $manifest) -eq $zhManifest){
            Confirm-LocalFile $manifestCopy @($origManifest)
            Confirm-LocalFile $index @($zhIndex)
            Confirm-LocalFile $backup @($origIndex)
            Confirm-LocalFile $scriptFile $autoHashes
            Confirm-LocalFile $addition @($copyHash)
            if($uiBefore -eq $newHash){
                Test-Runtime $engine
                Write-Host '离线自动翻译已安装，界面、两份备份、本地引擎和模型逐项校验通过。'
            }else{
                Test-Runtime $engine -AllowPrevious
                Write-Host '已校验旧版界面、两份备份、本地引擎和模型。运行「安装汉化」可离线升级。'
            }
        }elseif((Get-Digest $index) -eq $origIndex){
            Confirm-LocalFile $scriptFile @('')
            Write-Host '当前为原版界面。'
        }elseif((Get-Digest $scriptFile) -eq $oldHash){
            Confirm-LocalFile $backup @($origIndex)
            Write-Host '当前只使用人工汉化。'
        }
        else{throw '安装尚未完成。'}
        if((Get-Digest $manifest) -eq $origManifest -and ([IO.Directory]::Exists($engine) -or [IO.File]::Exists($addition))){
            Write-Host '检测到尚未清理的翻译文件，请关闭管理窗口后重试还原或切换。'
        }
        exit 0
    }
    # Validate the entire installed runtime before the first write, including
    # both previously installed scripts. A partial cleanup after restoring the
    # original manifest can be retried without deleting unknown files.
    $hasEngine=[IO.Directory]::Exists($engine)
    if($hasEngine -and ($Action -eq 'Install' -or (Get-Digest $manifest) -eq $zhManifest)){
        Test-Runtime $engine -AllowPrevious
    }
    if($Action -ne 'Restore'){
        $src=Join-Path $PSScriptRoot 'windhawk-zh-cn.js'
        $wanted=$newHash
        if($Action -eq 'Static'){$src=Join-Path $PSScriptRoot 'offline-v1.js.bak';$wanted=$oldHash}
        Confirm-LocalFile $src @($wanted)
        if($Action -eq 'Static'){Write-LocalFile $backup ($utf8.GetBytes($html)) $origIndex @('',$origIndex)}
    }
    if($Action -eq 'Install'){
        $targets=Get-ScriptTargets $inventory
        foreach($name in $targets.Keys){
            Confirm-LocalFile (Join-Path $PSScriptRoot $name) @($targets[$name])
        }
        $entry=[IO.File]::ReadAllText($original)
        $entry=$entry.Replace('data-content="panel"','data-content="panel" data-zh-mt="1"')
        $entry=$entry.Replace('this._panel.webview.onDidReceiveMessage((e=>this._handleMessage(e)),null,this._disposables)','this._panel.webview.onDidReceiveMessage((e=>{if(e&&e.command==="windhawkLocalTranslate"){try{return require("../wh-local-en-zh-1/mt-bridge.cjs").handle(this._panel.webview,e)}catch{return this._panel.webview.postMessage({type:"reply",command:e.command,messageId:e.messageId,data:{translations:[],unavailable:true}})}}return this._handleMessage(e)}),null,this._disposables)')
        if(!$hasEngine){
            $packages=@(Get-SourceFiles)
            $tmp=Join-Path $base ('wh-zh-stage-'+[Guid]::NewGuid().ToString('N'))
            [void][IO.Directory]::CreateDirectory($tmp)
            try{
                Expand-SourceFiles $packages $tmp
                Test-Runtime $tmp
                [IO.Directory]::Move($tmp,$engine)
            }finally{
                if([IO.Directory]::Exists($tmp)){Test-Runtime $tmp -RemoveFiles}
            }
        }else{
            foreach($name in $targets.Keys){
                $payload=[IO.File]::ReadAllBytes((Join-Path $PSScriptRoot $name))
                $allowed=@($targets[$name])+$previousRuntime[$name]
                Write-LocalFile (Join-Path $engine $name) $payload $targets[$name] $allowed
            }
        }
        Test-Runtime $engine
        Write-LocalFile $backup ($utf8.GetBytes($html)) $origIndex @('',$origIndex)
        Write-LocalFile $manifestCopy ($utf8.GetBytes($pkg)) $origManifest @('',$origManifest)
        Write-LocalFile $addition ($utf8.GetBytes($entry)) $copyHash @('',$copyHash)
        Write-LocalFile $scriptFile ([IO.File]::ReadAllBytes($src)) $wanted @($uiBefore)
        Write-LocalFile $index ($utf8.GetBytes($translated)) $zhIndex @($origIndex,$zhIndex)
        Write-LocalFile $manifest ($utf8.GetBytes($newPkg)) $zhManifest @($origManifest,$zhManifest)
        Write-Host '离线自动翻译已安装。先保存编辑内容，关闭管理窗口并重新打开，确认顶部显示“自动翻译”。'
    }else{
        Write-LocalFile $manifest ($utf8.GetBytes($pkg)) $origManifest @($origManifest,$zhManifest)
        if($Action -eq 'Static'){
            Write-LocalFile $scriptFile ([IO.File]::ReadAllBytes($src)) $wanted @($uiBefore)
            Write-LocalFile $index ($utf8.GetBytes($translated)) $zhIndex @($origIndex,$zhIndex)
            Write-Host '已切回仅人工汉化。'
        }else{
            Write-LocalFile $index ($utf8.GetBytes($html)) $origIndex @($origIndex,$zhIndex)
            Remove-LocalFile $scriptFile @($uiBefore)
            Remove-LocalFile $backup @($origIndex)
            Write-Host '原版界面已还原。'
        }
        Remove-LocalFile $manifestCopy @($origManifest)
        Remove-LocalFile $addition @($copyHash)
        if([IO.Directory]::Exists($engine)){Test-Runtime $engine -RemoveFiles}
        Write-Host '请重新打开 Windhawk 管理窗口。'
    }
    exit 0
}catch{Write-Host $_.Exception.Message -ForegroundColor Red;exit 1}
