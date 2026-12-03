param([switch]$NoBrowser)

. (Join-Path $PSScriptRoot 'scripts\local-processes.ps1')
$lock = $null
try {
    $lock = Enter-StackLock
    $state = Get-StackState
    $stackNode = (Get-Command 'node.exe' -CommandType Application | Select-Object -First 1).Source
    $settings = & $stackNode $stackHelper settings
    if ($LASTEXITCODE -ne 0) { throw 'Unable to read application settings. Install server dependencies and check server/.env and client/.env.' }
    $config = $settings | ConvertFrom-Json

    if (!(Test-StackDb)) {
        if (!$config.mongoPort) { throw 'The configured MongoDB server is unreachable. Check MONGO_URI and start that server.' }
        if (!(Find-StackProcess $state.MongoDB)) {
            if (Test-StackPort '127.0.0.1' $config.mongoPort) {
                throw "A process is already using MongoDB port $($config.mongoPort). Check MongoDB and MONGO_URI."
            }
            $binary = Find-StackMongo $config.mongoExe
            $base = Split-Path -Parent (Split-Path -Parent (Split-Path -Parent $binary))
            $defaultData = Join-Path $env:LOCALAPPDATA 'SocialEcho\MongoDB\data'
            if (Test-Path -LiteralPath (Join-Path $base 'data') -PathType Container) {
                $defaultData = Join-Path $base 'data'
            }
            $data = if ($config.mongoData) { $config.mongoData } else { $defaultData }
            $log = if ($config.mongoLog) { $config.mongoLog } else { Join-Path (Split-Path -Parent $data) 'mongod.log' }
            New-Item -ItemType Directory -Path $data,(Split-Path -Parent $log) -Force | Out-Null
            $data = (Resolve-Path -LiteralPath $data).Path
            $log = Join-Path (Resolve-Path -LiteralPath (Split-Path -Parent $log)).Path (Split-Path -Leaf $log)
            $argsMongo = @('--dbpath', ('"{0}"' -f $data), '--bind_ip', '127.0.0.1', '--port', $config.mongoPort,
                '--logpath', ('"{0}"' -f $log), '--logappend')
            Start-StackProcess MongoDB $binary $argsMongo (Split-Path -Parent $binary) $state
        }
        Wait-StackReady MongoDB { Test-StackDb } $state.MongoDB 35
    }
    Write-Host 'MongoDB is connected.'

    if (!(Test-StackApi $config.api)) {
        if (!(Find-StackProcess $state.API)) {
            if (Test-StackPort $config.apiHost $config.apiPort) { throw "API port $($config.apiPort) is already in use." }
            Start-StackProcess API $stackNode @('index.js') (Join-Path $stackRoot 'server') $state
        }
        Wait-StackReady API { Test-StackApi $config.api } $state.API
    }
    Write-Host "API ready at $($config.api)/health"

    if (!(Test-StackWeb $config.browser)) {
        if (!(Find-StackProcess $state.Web)) {
            if (Test-StackPort $config.browserHost $config.browserPort) { throw "Frontend port $($config.browserPort) is already in use." }
            $vite = @('node_modules/vite/bin/vite.js', '--host', $config.browserHost, '--port', $config.browserPort, '--strictPort')
            Start-StackProcess Web $stackNode $vite (Join-Path $stackRoot 'client') $state
        }
        Wait-StackReady Web { Test-StackWeb $config.browser } $state.Web
    }
    Write-Host "SocialEcho is ready at $($config.browser)"
    if (!$NoBrowser) {
        try { Start-Process $config.browser }
        catch { Write-Warning "Open $($config.browser) in your browser." }
    }
} catch {
    Write-Error -Message $_.Exception.Message -ErrorAction Continue
    exit 1
} finally {
    if ($lock) { $lock.Dispose() }
}
