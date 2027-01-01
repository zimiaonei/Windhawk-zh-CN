# Embedded in manage.ps1 at build time. No network calls on Status, Static or Restore.
function Get-SourceFiles {
    $lock=Join-Path $PSScriptRoot 'dependencies.json'
    Confirm-LocalFile $lock @('__LOCK__')
    $items=[IO.File]::ReadAllText($lock) | ConvertFrom-Json
    if($CachePath){
        $cache=$ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($CachePath)
    }else{
        $cache=Join-Path $env:LOCALAPPDATA 'Windhawk-zh-CN\cache\v1.0.1'
    }
    if($Offline -and ![IO.Directory]::Exists($cache)){throw "离线缓存不存在 $cache"}
    [void][IO.Directory]::CreateDirectory($cache)
    Confirm-LocalDirectory $cache
    Write-Host "个人依赖缓存 $cache"
    foreach($item in $items){
        $uri=[uri]$item.url
        if($uri.Scheme -ne 'https' -or $uri.Host -notin @('www.python.org','files.pythonhosted.org','argos-net.com') -or
            $item.file -notmatch '^[a-zA-Z0-9_.-]+$' -or $uri.Segments[-1] -cne $item.file){throw '依赖来源与清单不符。'}
        $file=Join-Path $cache $item.file
        if(![IO.File]::Exists($file)){
            if($Offline){throw "离线缓存缺少 $($item.file)，请先执行预下载依赖。"}
            $part=Join-Path $cache ([Guid]::NewGuid().ToString('N')+'.part')
            $client=New-Object Net.WebClient
            $client.Headers['User-Agent']='Windhawk-zh-CN/1.0.1'
            Write-Host "从 $($uri.Host) 下载 $($item.file)"
            try{
                if($PSVersionTable.PSVersion.Major -lt 6){
                    [Net.ServicePointManager]::SecurityProtocol=[Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12
                }
                $client.DownloadFile($uri,$part)
                Confirm-LocalFile $part @($item.sha256)
                [IO.File]::Move($part,$file)
            }finally{
                $client.Dispose()
                if([IO.File]::Exists($part)){[IO.File]::Delete($part)}
            }
        }
        if(([IO.FileInfo]$file).Length -ne $item.bytes -or (Get-Digest $file) -ne $item.sha256){
            throw "文件校验失败，未执行或覆盖。请移走该文件后重试 $file"
        }
        [pscustomobject]@{Path=$file;Digest=$item.sha256}
    }
}

function Expand-SourceFiles([object[]]$Packages,[string]$Stage) {
    Add-Type -AssemblyName System.IO.Compression
    Add-Type -AssemblyName System.IO.Compression.FileSystem
    $paths=New-Object 'System.Collections.Generic.HashSet[string]'
    foreach($row in [IO.File]::ReadAllLines($inventory)){[void]$paths.Add($row.Substring(65))}
    foreach($own in @('mt-bridge.cjs','worker.py')){
        [IO.File]::Copy((Join-Path $PSScriptRoot $own),(Join-Path $Stage $own),$false)
    }
    foreach($pkg in $Packages) {
        # Hold a read handle across verification and extraction.
        $stream=[IO.File]::OpenRead($pkg.Path)
        try{
            $sha=[Security.Cryptography.SHA256]::Create()
            try{$actual=[BitConverter]::ToString($sha.ComputeHash($stream)).Replace('-','')}finally{$sha.Dispose()}
            if($actual -ne $pkg.Digest){throw '解压前校验失败。'}
            $stream.Position=0
            $archive=[IO.Compression.ZipArchive]::new($stream,[IO.Compression.ZipArchiveMode]::Read,$true)
            try{
                foreach($entry in $archive.Entries){
                    if(!$entry.Name){continue}
                    $name=$entry.FullName
                    if($pkg.Path.EndsWith('.whl')){$rel='mtlib/'+$name}
                    elseif($pkg.Path.EndsWith('.argosmodel')){
                        if(!$name.StartsWith('translate-en_zh-1_9/')){continue}
                        $rel='mtmodel/'+$name.Substring('translate-en_zh-1_9/'.Length)
                    }else{$rel='python/'+$name}
                    if(!$paths.Contains($rel)){continue}
                    $dest=[IO.Path]::GetFullPath([IO.Path]::Combine($Stage,$rel))
                    if(!$dest.StartsWith($Stage+'\',[StringComparison]::OrdinalIgnoreCase)){throw '解压路径超出预期。'}
                    [void][IO.Directory]::CreateDirectory([IO.Path]::GetDirectoryName($dest))
                    [IO.Compression.ZipFileExtensions]::ExtractToFile($entry,$dest,$false)
                }
            }finally{$archive.Dispose()}
        }finally{$stream.Dispose()}
    }
}
