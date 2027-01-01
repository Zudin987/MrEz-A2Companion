# Sample the Companion process tree on Windows, including WebView2 children.
# Run with the same scenario, interval and duration for baseline and candidate.
[CmdletBinding()]
param(
 [Parameter(Mandatory)][int]$RootPid,
 [Parameter(Mandatory)][string]$Phase,
 [ValidateRange(5,3600)][int]$Seconds=120,
 [ValidateRange(1,10)][int]$Interval=1,
 [string]$Output="companion-profile.csv"
)
$root=Get-Process -Id $RootPid -ErrorAction Stop
$rootStart=$root.StartTime
$previous=@{}
$previousTime=$null
$rows=[System.Collections.Generic.List[object]]::new()
$clock=[System.Diagnostics.Stopwatch]::StartNew()
while($clock.Elapsed.TotalSeconds -lt $Seconds){
 $live=Get-Process -Id $RootPid -ErrorAction SilentlyContinue
 if(!$live -or $live.StartTime -ne $rootStart){Write-Warning "Companion root exited; ending sample.";break}
 $all=Get-CimInstance Win32_Process -Property ProcessId,ParentProcessId,Name
 $ids=[System.Collections.Generic.HashSet[int]]::new()
 [void]$ids.Add($RootPid)
 do {
  $changed=$false
  foreach($p in $all){if($ids.Contains([int]$p.ParentProcessId) -and $ids.Add([int]$p.ProcessId)){$changed=$true}}
 }while($changed)
 $sampleTime=$clock.Elapsed.TotalSeconds
 $current=@{}
 $cpuDelta=0.0;$cpuCount=0;$private=0L;$working=0L;$webPrivate=0L;$count=0
 foreach($procId in $ids){
  $p=Get-Process -Id $procId -ErrorAction SilentlyContinue
  if(!$p){continue}
  try {
   $key="$($p.Id):$($p.StartTime.Ticks)"
   $cpu=[double]$p.CPU
   $current[$key]=$cpu
   if($previous.ContainsKey($key)){$cpuDelta+=[Math]::Max(0,$cpu-$previous[$key]);$cpuCount++}
   $private+=$p.PrivateMemorySize64;$working+=$p.WorkingSet64;$count++
   if($p.ProcessName -eq "msedgewebview2"){$webPrivate+=$p.PrivateMemorySize64}
  }catch{continue}
 }
 $cpuPercent=$null
 if($null -ne $previousTime -and $sampleTime -gt $previousTime){
  $cpuPercent=[Math]::Round(100*$cpuDelta/($sampleTime-$previousTime)/[Environment]::ProcessorCount,3)
 }
 $rows.Add([pscustomobject]@{
  Phase=$Phase;ElapsedSeconds=[Math]::Round($sampleTime,2);ProcessCount=$count
  PrivateMiB=[Math]::Round($private/1MB,2);WorkingSetMiB=[Math]::Round($working/1MB,2)
  WebViewPrivateMiB=[Math]::Round($webPrivate/1MB,2);CpuPercentSurvivingProcesses=$cpuPercent
  CpuSampledProcesses=$cpuCount
 })
 $previous=$current;$previousTime=$sampleTime
 Start-Sleep -Seconds $Interval
}
$rows | Export-Csv -Path $Output -NoTypeInformation
$rows | Measure-Object PrivateMiB,WorkingSetMiB,WebViewPrivateMiB,CpuPercentSurvivingProcesses -Average -Maximum | Format-Table Property,Average,Maximum
Write-Host "Saved $($rows.Count) samples to $Output. Working sets can double-count shared pages; private bytes are not physical RAM."
