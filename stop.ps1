param([switch]$KeepMongoDB)

. (Join-Path $PSScriptRoot 'scripts\local-processes.ps1')
$lock = $null
try {
    $lock = Enter-StackLock
    $state = Get-StackState
    foreach ($name in @('Web', 'API', 'MongoDB')) {
        if ($name -eq 'MongoDB' -and $KeepMongoDB) { continue }
        $process = Find-StackProcess $state[$name]
        if (!$process) {
            $state.Remove($name)
            continue
        }
        if ($name -eq 'MongoDB') {
            $stackNode = (Get-Command 'node.exe' -CommandType Application | Select-Object -First 1).Source
            & $stackNode $stackHelper shutdown $process.Id
            if ($LASTEXITCODE -ne 0 -or !$process.WaitForExit(15000)) {
                throw 'The managed MongoDB process could not be shut down cleanly. Its process record was kept.'
            }
        } else {
            Stop-Process -InputObject $process
            if (!$process.WaitForExit(5000)) { throw "$name did not exit." }
        }
        $state.Remove($name)
        Save-StackState $state
        Write-Host "Stopped managed $name."
    }
    Save-StackState $state
    Write-Host 'SocialEcho shutdown finished.'
} catch {
    Write-Error -Message $_.Exception.Message -ErrorAction Continue
    exit 1
} finally {
    if ($lock) { $lock.Dispose() }
}
