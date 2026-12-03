$ErrorActionPreference = 'Stop'
$stackRoot = Split-Path -Parent $PSScriptRoot
$stackRuntime = Join-Path $stackRoot '.socialecho-local'
$stackStateFile = Join-Path $stackRuntime 'processes.json'
$stackHelper = Join-Path $stackRoot 'server\scripts\local-runtime.js'

function Enter-StackLock {
    New-Item -ItemType Directory -Path $stackRuntime -Force | Out-Null
    try {
        [IO.File]::Open((Join-Path $stackRuntime 'control.lock'), 'OpenOrCreate', 'ReadWrite', 'None')
    } catch [IO.IOException] {
        throw 'Another SocialEcho start or stop command is already running.'
    }
}

function Get-StackState {
    $state = @{}
    if (Test-Path -LiteralPath $stackStateFile) {
        $saved = Get-Content -LiteralPath $stackStateFile -Raw | ConvertFrom-Json
        foreach ($name in @('MongoDB', 'API', 'Web')) {
            $entry = $saved.PSObject.Properties[$name]
            if ($entry) { $state[$name] = $entry.Value }
        }
    }
    return $state
}

function Save-StackState($state) {
    $temporary = $stackStateFile + '.tmp'
    $state | ConvertTo-Json -Depth 4 | Set-Content -LiteralPath $temporary -Encoding UTF8
    Move-Item -LiteralPath $temporary -Destination $stackStateFile -Force
}

function Find-StackProcess($record) {
    if (!$record) { return }
    $process = Get-Process -Id $record.Id -ErrorAction SilentlyContinue
    if (!$process) { return }
    try {
        if ($process.StartTime.ToFileTimeUtc().ToString() -eq $record.Started -and $process.Path -eq $record.Executable) {
            return $process
        }
    } catch {
        Write-Verbose ('Unable to confirm ownership of process ' + $record.Id)
    }
}

function Start-StackProcess($name, $bin, $arguments, $directory, $state) {
    $outLog = Join-Path $stackRuntime ($name + '.log')
    $errorLog = Join-Path $stackRuntime ($name + '.error.log')
    $process = Start-Process -FilePath $bin -ArgumentList $arguments -WorkingDirectory $directory -WindowStyle Hidden -RedirectStandardOutput $outLog -RedirectStandardError $errorLog -PassThru
    if ($process.HasExited) { throw "$name exited early. Check $errorLog." }
    $state[$name] = @{ Id = $process.Id; Started = $process.StartTime.ToFileTimeUtc().ToString(); Executable = (Resolve-Path -LiteralPath $bin).Path }
    Save-StackState $state
    Write-Host "Started $name (PID $($process.Id))."
}

function Test-StackPort([string]$address, [int]$port) {
    $client = New-Object Net.Sockets.TcpClient
    try {
        return ($client.ConnectAsync($address, $port).Wait(400) -and $client.Connected)
    } catch {
        return $false
    } finally {
        $client.Dispose()
    }
}

function Test-StackDb {
    & $stackNode $stackHelper ping
    return ($LASTEXITCODE -eq 0)
}

function Test-StackApi($url) {
    try {
        $health = Invoke-RestMethod -Uri ($url + '/health') -TimeoutSec 2 -ErrorAction Stop
        return ($health.service -eq 'socialecho-api' -and $health.database -eq 'connected')
    } catch {
        return $false
    }
}

function Test-StackWeb($url) {
    try {
        $page = Invoke-WebRequest -Uri $url -UseBasicParsing -TimeoutSec 2 -ErrorAction Stop
        return ($page.StatusCode -eq 200 -and $page.Content -match '<title>SocialEcho</title>')
    } catch {
        return $false
    }
}

function Wait-StackReady($name, [scriptblock]$probe, $record, [int]$seconds = 30) {
    $end = [DateTime]::UtcNow.AddSeconds($seconds)
    do {
        if (& $probe) { return }
        if ($record -and !(Get-Process -Id $record.Id -ErrorAction SilentlyContinue)) { break }
        Start-Sleep -Milliseconds 400
    } while ([DateTime]::UtcNow -lt $end)
    throw "$name did not become ready. Check its configuration and logs in $stackRuntime."
}

function Find-StackMongo($configured) {
    if ($configured) {
        if (!(Test-Path -LiteralPath $configured -PathType Leaf)) { throw 'MONGOD_EXE does not point to an executable file.' }
        return (Resolve-Path -LiteralPath $configured).Path
    }
    $command = Get-Command 'mongod.exe' -CommandType Application -ErrorAction SilentlyContinue | Select-Object -First 1
    if ($command) { return $command.Source }
    $projectDrive = (Split-Path -Qualifier $stackRoot) + '\'
    $roots = @(
        (Join-Path $projectDrive 'SocialEchoRuntime\MongoDB'),
        (Join-Path $env:LOCALAPPDATA 'SocialEcho\MongoDB'),
        (Join-Path $env:ProgramFiles 'MongoDB\Server')
    )
    foreach ($directory in $roots) {
        if (!(Test-Path -LiteralPath $directory -PathType Container)) { continue }
        $binary = Get-ChildItem -LiteralPath $directory -Directory | Sort-Object Name -Descending |
            ForEach-Object { Join-Path $_.FullName 'bin\mongod.exe' } |
            Where-Object { Test-Path -LiteralPath $_ -PathType Leaf } | Select-Object -First 1
        if ($binary) { return $binary }
    }
    throw 'MongoDB is unavailable. Start an existing MongoDB service or set MONGOD_EXE in server/.env.'
}
