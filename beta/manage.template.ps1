#Requires -Version 5.1
[CmdletBinding()]
param(
    [Parameter(Mandatory=$true)][ValidateSet('Install','Restore')][string]$Action,
    [string]$WindhawkRoot,
    [string]$CachePath,
    [switch]$Offline,
    [switch]$Interactive
)
$ErrorActionPreference='Stop'
$PSNativeCommandUseErrorActionPreference=$false
Set-StrictMode -Version Latest
Import-Module -Name (Join-Path $PSHOME 'Modules\Microsoft.PowerShell.Security\Microsoft.PowerShell.Security.psd1') -ErrorAction Stop
__HELPERS__

$modId='local@windhawk-zh-local'
$cpp='windhawk-zh-local.wh.cpp'
$ownedLines=@'
__OWNED__
'@
$inventory=Join-Path $PSScriptRoot 'files.sha256'
$receipt='owned.sha256'

function Resolve-BetaRoot {
    $roots=@($WindhawkRoot)
    if(!$WindhawkRoot){
        $roots=@($PSScriptRoot,(Split-Path -Parent $PSScriptRoot))
        foreach($reg in @('HKLM:\SOFTWARE','HKLM:\SOFTWARE\WOW6432Node')){
            $key=Join-Path $reg 'Microsoft\Windows\CurrentVersion\Uninstall\Windhawk'
            $item=Get-ItemProperty -LiteralPath $key -Name InstallLocation -ErrorAction SilentlyContinue
            if($item){$roots+=$item.InstallLocation}
        }
        foreach($process in @(Get-Process -Name windhawk,windhawk-ui -ErrorAction SilentlyContinue)){
            if($process.Path){$roots+=[IO.Path]::GetDirectoryName($process.Path)}
        }
        foreach($folder in @($env:ProgramW6432,$env:ProgramFiles)){
            if($folder){$roots+=(Join-Path $folder 'Windhawk')}
        }
    }
    $found=@()
    foreach($dir in $roots){
        if(!$dir -or ![IO.Directory]::Exists($dir)){continue}
        $dir=(Get-Item -LiteralPath $dir).FullName
        $valid=$true
        foreach($name in @('windhawk.exe','windhawk-cli.exe')){
            $file=Join-Path $dir $name
            if(![IO.File]::Exists($file) -or [Diagnostics.FileVersionInfo]::GetVersionInfo($file).FileVersion -ne '2.0.0-beta.1'){
                $valid=$false;break
            }
            [void](Get-Digest $file)
            $sig=Get-AuthenticodeSignature -LiteralPath $file
            if($sig.Status -ne 'Valid' -or $sig.SignerCertificate.GetNameInfo([Security.Cryptography.X509Certificates.X509NameType]::SimpleName,$false) -ne 'Open Source Developer Michael Maltsev'){
                throw "未能验证官方签名，已停止。$file"
            }
        }
        if($valid -and $found -notcontains $dir){Confirm-LocalDirectory $dir;$found+=$dir}
    }
    if($found.Count -ne 1){throw '请用 -WindhawkRoot 指定唯一的 Windhawk 2.0.0-beta.1 安装目录。'}
    return $found[0]
}

function Confirm-BetaInstall([string]$Folder) {
    # WH 2.0 can be installed without its optional local compiler. Check before
    # requesting elevation or downloading the translation runtime.
    $ini=Join-Path $Folder 'windhawk.ini'
    if(!(Get-Digest $ini)){throw '未找到 windhawk.ini，请核对 Windhawk 安装目录。'}
    $storage=@{}
    $inStorage=$false
    foreach($line in [IO.File]::ReadAllLines($ini)){
        if($line -match '^\s*\[([^\]]+)\]'){$inStorage=($Matches[1] -eq 'Storage');continue}
        if($inStorage -and $line -match '^\s*(Portable|AppDataPath|CompilerPath)\s*=(.*)$'){
            $storage[$Matches[1]]=$Matches[2].Trim().Trim('"')
        }
    }
    if($storage['Portable'] -and $storage['Portable'] -ne '0'){throw '此预发布版仅适用于 Windhawk 标准安装，暂不支持便携版。'}
    $dataDir=[Environment]::ExpandEnvironmentVariables([string]$storage['AppDataPath'])
    if(!$dataDir -or [IO.Path]::GetFullPath([IO.Path]::Combine($Folder,$dataDir)).TrimEnd('\') -ne (Join-Path $env:ProgramData 'Windhawk')){
        throw '此预发布版要求使用 Windhawk 标准数据目录 %ProgramData%\Windhawk。'
    }
    $compiler=[Environment]::ExpandEnvironmentVariables([string]$storage['CompilerPath'])
    if(!$compiler -or ![IO.File]::Exists([IO.Path]::Combine($Folder,$compiler,'bin\clang++.exe'))){
        throw '未找到 Windhawk 编译器。请用同版本官方安装程序补装开发工具，再运行 install.cmd。'
    }
}

function Get-LocalMod {
    # Read only this ID's config. Avoid a full mod listing and profile sync.
    $json=& $cli --app-root $root --json mod config get $modId
    $code=$LASTEXITCODE
    $result=($json -join [Environment]::NewLine) | ConvertFrom-Json
    if($code -eq 4 -and $result.error.code -eq 'MOD_NOT_INSTALLED' -and $result.error.message -eq "Mod not installed: $modId"){return $null}
    if($code -ne 0 -or !$result.success -or $result.data.id -ne $modId){throw '无法确认本地汉化插件状态，已停止。'}
    return $result.data
}
function Remove-LocalMod {
    & $cli --app-root $root mod remove $modId --yes
    if($LASTEXITCODE){throw 'Windhawk 未能移除本地汉化插件，保留运行库。'}
    Start-Sleep -Milliseconds 1500
}
function Get-OwnedMap([string]$Text){
    $map=@{}
    foreach($line in ($Text.Trim() -split '\r?\n')){
        if($line -cnotmatch '^([0-9A-Fa-f]{64}) (worker\.py|preload\.py|mods\.json|panel\.js|windhawk-zh-local\.wh\.cpp)$'){throw '汉化文件清单格式错误。'}
        $map.Add($Matches[2],$Matches[1])
    }
    if($map.Count -ne 5){throw '汉化文件清单不完整。'}
    return $map
}
function Get-BetaPath([string]$Folder,[string]$Rel){
    $p=[IO.Path]::GetFullPath([IO.Path]::Combine($Folder,$Rel))
    if(!$p.StartsWith($Folder+'\',[StringComparison]::OrdinalIgnoreCase)){throw '安装路径校验失败。'}
    $parent=[IO.Path]::GetDirectoryName($p)
    while($parent -ne $Folder){
        Confirm-LocalDirectory $parent
        $parent=[IO.Path]::GetDirectoryName($parent)
    }
    return $p
}
function Confirm-BetaFiles([string]$Folder,[hashtable]$Files){
    Confirm-LocalDirectory $Folder
    foreach($rel in $Files.Keys){Confirm-LocalFile (Get-BetaPath $Folder $rel) @($Files[$rel])}
}
function Clear-BetaFiles([string]$Folder,[hashtable]$Files){
    # Remove verified files only. Never follow links or recursively delete a tree.
    Confirm-LocalDirectory $Folder
    $dirs=@{}
    foreach($rel in $Files.Keys){
        if($rel -eq $receipt){continue}
        $file=Get-BetaPath $Folder $rel
        $dir=[IO.Path]::GetDirectoryName($file)
        while($dir -ne $Folder){$dirs[$dir]=$true;$dir=[IO.Path]::GetDirectoryName($dir)}
        if([IO.File]::Exists($file) -and (Get-Digest $file) -eq $Files[$rel]){
            try{[IO.File]::Delete($file)}catch{Write-Warning "保留使用中的文件 $rel"}
        }
    }
    foreach($dir in ($dirs.Keys | Sort-Object -Property Length -Descending)){
        if([IO.Directory]::Exists($dir)){try{[IO.Directory]::Delete($dir,$false)}catch{}}
    }
    $record=Join-Path $Folder $receipt
    if([IO.File]::Exists($record) -and [IO.Directory]::GetFileSystemEntries($Folder).Length -eq 1){
        Confirm-LocalFile $record @($Files[$receipt])
        [IO.File]::Delete($record)
    }
    try{[IO.Directory]::Delete($Folder,$false)}catch{Write-Warning "保留未识别、已更改或占用中的文件 $Folder"}
}

try{
    $root=Resolve-BetaRoot
    if($Action -eq 'Install'){Confirm-BetaInstall $root}
    $admin=[Security.Principal.WindowsPrincipal]::new([Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
    if($Interactive -and !$admin){
        if($Offline -or $CachePath){throw '自定义缓存或离线安装请从管理员 PowerShell 运行。'}
        Write-Host 'Windhawk 需要管理员权限管理本地插件，将显示 Windows 权限确认窗口。'
        $argsForAdmin='-NoLogo -NoProfile -NonInteractive -File "'+$PSCommandPath+'" -Action '+$Action+' -WindhawkRoot "'+$root+'"'
        $child=Start-Process -FilePath "$env:SystemRoot\System32\WindowsPowerShell\v1.0\powershell.exe" -ArgumentList $argsForAdmin -WindowStyle Hidden -Verb RunAs -Wait -PassThru
        if($child.ExitCode){throw '操作未完成。请在管理员 PowerShell 中直接运行 manage.ps1 以查看具体错误。'}
        if($Action -eq 'Install'){Write-Host '已安装汉化，请重新打开 Windhawk。'}else{Write-Host '已移除汉化，保留其他插件和个人词典。'}
        exit 0
    }
    $cli=Join-Path $root 'windhawk-cli.exe'
    $target=Join-Path $root 'Windhawk-zh-CN'
    Confirm-LocalDirectory $target
    Confirm-LocalFile $inventory @('__LIST__')
    $own=Get-OwnedMap $ownedLines
    $deps=@{}
    foreach($line in [IO.File]::ReadAllLines($inventory)){
        $name=$line.Substring(65)
        if($own.ContainsKey($name)){
            if($line.Substring(0,64) -ne $own[$name]){throw '运行库和汉化包清单不一致。'}
        }else{$deps.Add($name,$line.Substring(0,64))}
    }
    $previous=Get-LocalMod
    $exists=[IO.Directory]::Exists($target)
    if($exists){
        $record=Join-Path $target $receipt
        $recordHash=Get-Digest $record
        if(!$recordHash){throw "目标目录缺少汉化安装记录，保留该目录 $target"}
        $old=Get-OwnedMap ([IO.File]::ReadAllText($record))
        if($previous){
            $source=Join-Path $env:ProgramData ('Windhawk\ModsSource\'+$modId+'.wh.cpp')
            $stored=Join-Path $target $cpp
            Confirm-LocalFile $stored @($old[$cpp])
            if(!(Get-Digest $source) -or (([IO.File]::ReadAllText($source) -replace '\r','').TrimEnd() -cne ([IO.File]::ReadAllText($stored) -replace '\r','').TrimEnd())){
                throw '已安装的汉化插件源码与记录不同，为保留本地编辑，已停止。'
            }
        }
        $old[$receipt]=$recordHash
        $old+=$deps
    }elseif($previous){throw '存在同名插件但缺少安装记录，请先检查同名插件。'}
    if($Action -eq 'Restore'){
        if($previous){Remove-LocalMod}
        if($exists){Clear-BetaFiles $target $old}
        Write-Host '汉化插件已移除。请重新打开 Windhawk 界面。'
        exit 0
    }
    Confirm-BetaFiles $PSScriptRoot $own
    if($exists){Confirm-BetaFiles $target $old}else{$packages=@(Get-SourceFiles)}
    $id=[Guid]::NewGuid().ToString('N')
    $stage=Join-Path $root "wh-zh-stage-$id"
    $backup=Join-Path $root "wh-zh-previous-$id"
    $new=$own+$deps
    $moved=$false
    $placed=$false
    $attempt=$false
    $suspended=$false
    [void](New-Item -ItemType Directory -Path $stage)
    try{
        if($exists){
            foreach($rel in $deps.Keys){
                $dest=Get-BetaPath $stage $rel
                [void][IO.Directory]::CreateDirectory([IO.Path]::GetDirectoryName($dest))
                [IO.File]::Copy((Get-BetaPath $target $rel),$dest,$false)
            }
            foreach($rel in $own.Keys){
                if($rel -ne $cpp){[IO.File]::Copy((Join-Path $PSScriptRoot $rel),(Join-Path $stage $rel),$false)}
            }
        }else{Expand-SourceFiles $packages $stage}
        [IO.File]::Copy((Join-Path $PSScriptRoot $cpp),(Join-Path $stage $cpp),$false)
        $record=Join-Path $stage $receipt
        [IO.File]::WriteAllText($record,$ownedLines)
        $new[$receipt]=Get-Digest $record
        Confirm-BetaFiles $stage $new
        if($previous -and !$previous.config.disabled){
            & $cli --app-root $root mod disable $modId
            if($LASTEXITCODE){throw '未能暂停旧版汉化，已停止更新。'}
            $suspended=$true
            Start-Sleep -Milliseconds 1500
        }
        if($exists){[IO.Directory]::Move($target,$backup);$moved=$true}
        [IO.Directory]::Move($stage,$target)
        $placed=$true
        $options=@()
        if($previous -and $previous.config.disabled){$options+='--disabled'}
        $attempt=$true
        & $cli --app-root $root mod install --file (Join-Path $target $cpp) $modId @options
        if($LASTEXITCODE){throw 'Windhawk 未能安装本地插件。'}
        if($suspended -and (Get-LocalMod).config.disabled){
            & $cli --app-root $root mod enable $modId
            if($LASTEXITCODE){throw '新版汉化未能启用。'}
        }
    }catch{
        if($attempt -and !$previous -and (Get-LocalMod)){Remove-LocalMod}
        if($placed){[IO.Directory]::Move($target,$stage)}
        if($moved){[IO.Directory]::Move($backup,$target)}
        if($suspended){& $cli --app-root $root mod enable $modId}
        throw
    }finally{
        if([IO.Directory]::Exists($stage)){Clear-BetaFiles $stage $new}
    }
    if($moved){Clear-BetaFiles $backup $old}
    Write-Host '已安装汉化插件。请重新打开 Windhawk 界面。'
    exit 0
}catch{Write-Host $_.Exception.Message -ForegroundColor Red;exit 1}
