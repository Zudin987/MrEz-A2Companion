# Local-only memory sampler for the Companion process and its descendants.
# Start Companion first, then run this script during normal play.
param(
    [ValidateRange(1,240)][int]$Minutes=60,
    [ValidateRange(1,120)][int]$IntervalSeconds=5,
    [ValidateRange(100,4000)][double]$BudgetMiB=500,
    [switch]$EnforceBudget,
    [ValidateSet("mixed","idle","abyss","recovery","dummy","raid","shop","details","all-assistants","upgrade")][string]$Scenario="mixed",
    [string]$OutputPath=(Join-Path ([Environment]::GetFolderPath('Desktop')) ("Companion-memory-"+(Get-Date -Format 'yyyyMMdd-HHmmss')+".csv")),
    [string]$BaselineCsv
)
$ErrorActionPreference='Stop'
if(Test-Path -LiteralPath $OutputPath){throw "Refusing to overwrite $OutputPath"}
$parent=Split-Path -Parent ([IO.Path]::GetFullPath($OutputPath))
if(!(Test-Path -LiteralPath $parent -PathType Container)){throw "Output folder does not exist: $parent"}
# Compare only complete, single-host observations from the same scenario.
function Get-BenchmarkSummary($rows) {
    $valid=@($rows | Where-Object {[int]$_.HostCount -eq 1 -and [int]$_.MissingProcessCount -eq 0})
    if($rows.Count -lt 10 -or $valid.Count -lt [Math]::Ceiling($rows.Count*.95)){throw "Need at least 10 observations and 95% complete single-host samples for a paired comparison."}
    $memory=@($valid | ForEach-Object {[double]$_.TotalPrivateMB} | Sort-Object)
    $cpu=@($valid | Where-Object {$null -ne $_.OneCoreCPUPercent -and "$($_.OneCoreCPUPercent)" -ne '' -and [int]$_.CPUComparedProcessCount -gt 0} | ForEach-Object {[double]$_.OneCoreCPUPercent} | Sort-Object)
    [pscustomobject]@{
        Count=$valid.Count
        PeakPrivateMiB=$memory[-1]
        P95PrivateMiB=$memory[[Math]::Ceiling($memory.Count*.95)-1]
        MeanOneCoreCPU=if($cpu.Count -ge [Math]::Ceiling(($valid.Count-1)*.95)){[Math]::Round(($cpu | Measure-Object -Average).Average,2)}else{$null}
        P95OneCoreCPU=if($cpu.Count -ge [Math]::Ceiling(($valid.Count-1)*.95)){$cpu[[Math]::Ceiling($cpu.Count*.95)-1]}else{$null}
    }
}
$baseline=$null
if($BaselineCsv){
    $baselineRows=@(Import-Csv -LiteralPath $BaselineCsv)
    if(!$baselineRows.Count -or @($baselineRows | Where-Object {$_.Scenario -ne $Scenario}).Count){throw "Baseline CSV must use the same scenario: $Scenario"}
    $baseline=Get-BenchmarkSummary $baselineRows
}
$observedRows=[Collections.Generic.List[object]]::new()
$end=(Get-Date).AddMinutes($Minutes)
$previousCpu=@{}
$previousTime=$null
$version=$null
$samples=[Collections.Generic.List[object]]::new()
$observations=0
$missingHost=0
$multipleHosts=0
Write-Host "Sampling Companion every $IntervalSeconds seconds for $Minutes minutes. Ctrl+C stops sampling. Output: $OutputPath"
do {
    $snapshot=@(Get-CimInstance Win32_Process -Property ProcessId,ParentProcessId,Name)
    $roots=@($snapshot | Where-Object {$_.Name -ieq 'MrEz-A2Companion.exe'})
    $ids=[Collections.Generic.HashSet[int]]::new()
    foreach($root in $roots){[void]$ids.Add([int]$root.ProcessId)}
    do {
        $changed=$false
        foreach($entry in $snapshot){
            if($ids.Contains([int]$entry.ParentProcessId) -and $ids.Add([int]$entry.ProcessId)){$changed=$true}
        }
    } while($changed)
    $processes=@(foreach($pidValue in $ids){Get-Process -Id $pidValue -ErrorAction SilentlyContinue})
    $hostProcesses=@($processes | Where-Object {$_.ProcessName -ieq 'MrEz-A2Companion'})
    $childProcesses=@($processes | Where-Object {$_.ProcessName -ine 'MrEz-A2Companion'})
    function SumMB($group,[string]$field){
        $sum=($group | Measure-Object -Property $field -Sum).Sum
        return [math]::Round(([double]$sum/1MB),2)
    }
    $sampleTime=Get-Date
    $currentCpu=@{}
    $cpuDelta=0.0
    $cpuMatched=0
    foreach($proc in $processes){
        try{if($null -ne $proc.CPU){$key=([string]$proc.Id)+":"+$proc.StartTime.ToFileTimeUtc();$currentCpu[$key]=[double]$proc.CPU;if($previousCpu.ContainsKey($key)){$cpuDelta += [math]::Max(0,($currentCpu[$key]-$previousCpu[$key]));$cpuMatched++}}}catch{}
    }
    $cpuPercent=$null
    $oneCorePercent=$null
    if($previousTime -and $cpuMatched -gt 0){
        $elapsed=($sampleTime-$previousTime).TotalSeconds
        if($elapsed -gt 0){
            $oneCorePercent=[math]::Round(100*$cpuDelta/$elapsed,2)
            $cpuPercent=[math]::Round($oneCorePercent/[Environment]::ProcessorCount,2)
        }
    }
    if(!$version -and $hostProcesses.Count -eq 1) {
        try { $version=$hostProcesses[0].MainModule.FileVersionInfo.ProductVersion } catch {}
    }
    $previousCpu=$currentCpu;$previousTime=$sampleTime
    $row=[pscustomobject]@{
        Timestamp=(Get-Date).ToString('o')
        Scenario=$Scenario
        CompanionVersion=$version
        HostCount=$hostProcesses.Count
        ChildCount=$childProcesses.Count
        MissingProcessCount=[Math]::Max(0,$ids.Count-$processes.Count)
        HostPrivateMB=(SumMB $hostProcesses 'PrivateMemorySize64')
        ChildPrivateMB=(SumMB $childProcesses 'PrivateMemorySize64')
        TotalPrivateMB=(SumMB $processes 'PrivateMemorySize64')
        HostWorkingSetMB=(SumMB $hostProcesses 'WorkingSet64')
        ChildWorkingSetMB=(SumMB $childProcesses 'WorkingSet64')
        TotalWorkingSetMB=(SumMB $processes 'WorkingSet64')
        TotalCPUPercent=$cpuPercent
        OneCoreCPUPercent=$oneCorePercent
        CPUComparedProcessCount=$cpuMatched
        HandleCount=($processes | Measure-Object -Property HandleCount -Sum).Sum
    }
    $row | Export-Csv -LiteralPath $OutputPath -NoTypeInformation -Append
    $observations++
    if($baseline){$observedRows.Add($row)}
    if($row.HostCount -eq 0){$missingHost++}
    if($row.HostCount -gt 1){$multipleHosts++}
    if($row.HostCount -gt 0){$samples.Add($row)}
    Write-Host ("{0} | Host {1} MB | Children {2} MB | Total private {3} MB | Processes {4}" -f $row.Timestamp,$row.HostPrivateMB,$row.ChildPrivateMB,$row.TotalPrivateMB,$processes.Count)
    if((Get-Date) -lt $end){Start-Sleep -Seconds $IntervalSeconds}
} while((Get-Date) -lt $end)
Write-Host "Finished. CSV: $OutputPath"

if($baseline){
    $candidate=Get-BenchmarkSummary @($observedRows.ToArray())
    if([Math]::Abs($candidate.Count-$baseline.Count) -gt [Math]::Max(2,$baseline.Count*.1)){Write-Warning "Different sample counts; match duration and interval before judging regressions."}
    Write-Host "Paired comparison (candidate minus baseline; negative is lower):"
    foreach($metric in @('PeakPrivateMiB','P95PrivateMiB','MeanOneCoreCPU','P95OneCoreCPU')){
        if($null -ne $baseline.$metric -and $null -ne $candidate.$metric){
            Write-Host ("{0}: {1} -> {2} (delta {3})" -f $metric,$baseline.$metric,$candidate.$metric,[Math]::Round(($candidate.$metric-$baseline.$metric),2))
        }else{Write-Host "$metric unavailable (insufficient CPU matches)."}
    }
    Write-Host "Use matching game content/settings and record game FPS/frame pacing separately. This sampler does not measure game frame times."
}

if($samples.Count -gt 0){
    $complete=@($samples | Where-Object {$_.MissingProcessCount -eq 0})
    $incomplete=$samples.Count-$complete.Count
    $private=@($samples | ForEach-Object {$_.TotalPrivateMB} | Sort-Object)
    $completePrivate=@($complete | ForEach-Object {$_.TotalPrivateMB} | Sort-Object)
    $p95=if($completePrivate.Count){$completePrivate[[Math]::Max(0,[Math]::Ceiling($completePrivate.Count*.95)-1)]}else{"unavailable"}
    $cpu=@($samples | ForEach-Object {$_.OneCoreCPUPercent} | Where-Object {$null -ne $_})
    $cpuMean=if($cpu.Count -gt 0){[Math]::Round(($cpu | Measure-Object -Average).Average,2)}else{"unavailable"}
    $peak=$private[-1]
    $workingPeak=($samples | Measure-Object -Property TotalWorkingSetMB -Maximum).Maximum
    $cpuSorted=@($cpu | Sort-Object)
    $cpuP95=if($cpuSorted.Count){$cpuSorted[[Math]::Max(0,[Math]::Ceiling($cpuSorted.Count*.95)-1)]}else{"unavailable"}
    $above=@($samples | Where-Object {$_.TotalPrivateMB -ge $BudgetMiB}).Count
    $growth=if($complete.Count -ge 2){[Math]::Round($complete[-1].TotalPrivateMB-$complete[0].TotalPrivateMB,2)}else{"unavailable"}
    Write-Host ("Scenario {0} · {1} samples · private memory p95 {2} MiB · average CPU {3}% of one logical core" -f $Scenario,$samples.Count,$p95,$cpuMean)
    Write-Host ("Peak private {0} MiB · peak aggregate working set {1} MiB · CPU p95 {2}% of one logical core · first-to-last change {3} MiB · {4} samples at/above {5} MiB" -f $peak,$workingPeak,$cpuP95,$growth,$above,$BudgetMiB)
    Write-Host ("Complete process-tree samples: {0}/{1} (incomplete: {2})" -f $complete.Count,$samples.Count,$incomplete)
    Write-Host "Memory p95 and first-to-last change use complete samples only; sampled peak includes all observations. CPU is estimated for processes present at both observations."
    if($EnforceBudget -and $above -gt 0){throw "Sampled private memory exceeded budget. See $OutputPath"}
    Write-Host ("Host present: {0}/{1} observations · missing: {2} · multiple hosts: {3}" -f $samples.Count,$observations,$missingHost,$multipleHosts)
    if($EnforceBudget -and $complete.Count -lt [Math]::Ceiling($observations*.95)){throw "Insufficient complete process-tree observations to verify the memory budget. See $OutputPath"}
    if($EnforceBudget -and $Scenario -ne "upgrade" -and ($missingHost -gt 0 -or $multipleHosts -gt 0)){throw "Host disappeared or duplicated during a non-upgrade run. See $OutputPath"}
}
if($EnforceBudget -and $samples.Count -eq 0){throw "No Companion process samples collected."}
