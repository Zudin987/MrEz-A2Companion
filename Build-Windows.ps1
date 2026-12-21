param([switch]$PrepareOnly,[switch]$BrowserOnly,[switch]$SkipBrowserCheck,[switch]$PrivateCombatIcons,[switch]$UsePrepared,[switch]$SkipSourceChecks,[string]$Bundle)
$ErrorActionPreference='Stop'
$root=Split-Path -Parent $MyInvocation.MyCommand.Path
$src=Join-Path $root '.upstream'
$pin='652a6da5bdf4acfb66135d5aee1db8e7a03c52c7'
function Run([string]$exe,[string[]]$argv){
  $timer=[System.Diagnostics.Stopwatch]::StartNew()
  try { & $exe @argv; if($LASTEXITCODE -ne 0){throw "$exe failed: $LASTEXITCODE"} }
  finally { Write-Host ("[timing] {0} {1}: {2:n1}s" -f $exe,($argv -join ' '),$timer.Elapsed.TotalSeconds) }
}
if(($UsePrepared -or $SkipSourceChecks) -and $env:GITHUB_ACTIONS -ne 'true'){throw 'CI-only build option'}
if($UsePrepared -and ($PrepareOnly -or $BrowserOnly -or !$SkipBrowserCheck)){throw 'Prepared build must be a standalone native CI build'}
if($UsePrepared){
  if(!(Test-Path (Join-Path $src 'src-tauri/src/plugins/companion_policy.rs')) -or !(Test-Path (Join-Path $src 'public/companion.js'))){throw 'Prepared source not found'}
  if((git -C $src rev-parse HEAD).Trim() -ne $pin){throw 'Prepared source pin mismatch'}
}else{
if(!$Bundle){$candidate=Join-Path $root 'Companion-Plugin-Assets.zip'; if(Test-Path -LiteralPath $candidate){$Bundle=$candidate}}
if($Bundle){
  $Bundle=(Resolve-Path -LiteralPath $Bundle).Path
  if((Get-FileHash -LiteralPath $Bundle -Algorithm SHA256).Hash.ToLowerInvariant() -ne 'bdcc75e6dc2555cab1a0545576dfe5693699fb555c668097790eb4934fb08946'){throw 'Unexpected plugin archive checksum.'}
}
if(!(Test-Path $src)){
  Run 'git' @('init',$src)
  Run 'git' @('-C',$src,'remote','add','origin','https://github.com/taengu/A2Tools-DPS-Meter.git')
  Run 'git' @('-C',$src,'fetch','--depth=1','origin',$pin)
  Run 'git' @('-C',$src,'checkout','--detach','FETCH_HEAD')
}
if((git -C $src rev-parse HEAD).Trim() -ne $pin){throw 'Wrong upstream checkout. Use a fresh .upstream directory.'}
if((git -C $src status --porcelain) -or (Test-Path (Join-Path $src 'src-tauri/src/plugins/companion_policy.rs')) -or (Test-Path (Join-Path $src 'src-tauri/companion-bundle')) -or (Test-Path (Join-Path $src 'src-tauri/companion-notices'))){throw 'Existing prepared or modified checkout. Move .upstream to a backup before rebuilding.'}
Run 'node' @((Join-Path $root 'scripts/season2-data.mjs'),$src)
if($Bundle){
 $temp=Join-Path ([IO.Path]::GetTempPath()) ('mrez-build-'+[guid]::NewGuid())
 try {
  Expand-Archive -LiteralPath $Bundle -DestinationPath $temp
  $ids=@{'boss-telegraph'='0.1.9-action.52';'heal-alert'='1.6.7';'objective-tracker'='0.1.15';'black-cloud-cards'='0.3.11'}
  foreach($id in $ids.Keys){
   $m=Get-Content -LiteralPath (Join-Path $temp "$id/manifest.json") -Raw | ConvertFrom-Json
   if($m.id -ne $id -or $m.version -ne $ids[$id]){throw "Unexpected manifest: $id"}
  }
  $dest=Join-Path $src 'src-tauri/companion-bundle'
  New-Item -ItemType Directory -Path $dest | Out-Null
  foreach($id in $ids.Keys){Copy-Item -LiteralPath (Join-Path $temp $id) -Destination (Join-Path $dest $id) -Recurse}
  $packs=@('yandere','tsundere','demon-lord','anime-butler')
  foreach($pack in $packs){
    $clips=Get-ChildItem -LiteralPath (Join-Path $dest "boss-telegraph/clips/$pack") -File -Filter '*.js'
    if($clips.Count -ne 137){throw "Incomplete offline voice pack $pack ($($clips.Count)/137)"}
  }
  # Update only known user-facing text, never the internal compatibility IDs or protocol.
  $utf8=New-Object System.Text.UTF8Encoding($false)
  foreach($file in (Get-ChildItem -LiteralPath $dest -Recurse -File | Where-Object {$_.Extension -in '.html','.js' -and $_.FullName -notmatch '[\\/]clips[\\/]'})){
    $original=[IO.File]::ReadAllText($file.FullName)
    $updated=$original.Replace('Only disabling the plugin in A2Tools stops native packet delivery.','Disable Raid Assistant in Companion to stop native event delivery.').Replace('in A2Tools stops native packet delivery','in Companion stops native event delivery')
    if($updated -cne $original){[IO.File]::WriteAllText($file.FullName,$updated,$utf8)}
  }
  Run 'node' @((Join-Path $root 'scripts/upgrade-assistants.mjs'),$dest)
  $testDir=Join-Path $temp 'tests'
  if(Test-Path -LiteralPath $testDir){
    Copy-Item -LiteralPath $testDir -Destination (Join-Path $dest 'tests') -Recurse
    try {
      Run 'node' @((Join-Path $dest 'tests/hybrid.test.cjs'))
      Run 'node' @((Join-Path $root 'scripts/test-assistants.mjs'),$dest)
    } finally {Remove-Item -LiteralPath (Join-Path $dest 'tests') -Recurse -Force}
  }else{throw 'Assistant regression fixtures missing'}
  Run 'node' @((Join-Path $root 'scripts/split-assistants.mjs'),$dest)
  Run 'node' @((Join-Path $root 'scripts/local-objectives-and-voice.mjs'),$dest)
  Run 'node' @((Join-Path $root 'scripts/redesign-assistants.mjs'),$dest)
  Run 'node' @((Join-Path $root 'scripts/refine-overlays.mjs'),$dest)
  Run 'node' @((Join-Path $root 'scripts/test-v040.mjs'),$dest)
  Run 'node' @((Join-Path $root 'scripts/stage-navigation.mjs'),$dest)
  $voiceArchive=Join-Path $root 'Raid-Assistant-S2-Two-Voices-Opus.zip'
  if((Get-FileHash -LiteralPath $voiceArchive -Algorithm SHA256).Hash.ToLowerInvariant() -ne 'd19ae086d80d3877cc3092a68af694290398731953e0de78a5a43141eafe9ed7'){throw 'Unexpected Season 2 voice archive checksum.'}
  $voiceTemp=Join-Path $temp 's2-voices'
  Expand-Archive -LiteralPath $voiceArchive -DestinationPath $voiceTemp
  $guardianArchive=Join-Path $root 'Raid-Assistant-Sleepy-Guardian-Opus.zip'
  if((Get-FileHash -LiteralPath $guardianArchive -Algorithm SHA256).Hash.ToLowerInvariant() -ne '7d4d3508c2daf007e06f9955f87f12ea599ffa11258ba0990ae655f41dc7374d'){throw 'Unexpected Sleepy Guardian voice archive checksum.'}
  $guardianTemp=Join-Path $temp 'sleepy-guardian-voice'
  Expand-Archive -LiteralPath $guardianArchive -DestinationPath $guardianTemp
  $hussArchive=Join-Path $root 'Raid-Assistant-Huss-Huss-Huss-Opus.zip'
  if((Get-FileHash -LiteralPath $hussArchive -Algorithm SHA256).Hash.ToLowerInvariant() -ne 'bb17a14d36a943292d9cb3978a8f2224e9a2ad5221e6dcdab836cf5a18382a7e'){throw 'Unexpected Huss Huss Huss voice archive checksum.'}
  $hussTemp=Join-Path $temp 'huss-huss-huss-voice'
  Expand-Archive -LiteralPath $hussArchive -DestinationPath $hussTemp
  Run 'node' @((Join-Path $root 'scripts/stage-raid-voices.mjs'),$dest,$voiceTemp,$guardianTemp,$hussTemp)
  if(!$SkipSourceChecks){Run 'node' @((Join-Path $root 'scripts/test-navigation.mjs'))}
  $toolArgs=@((Join-Path $root 'scripts/add-companion-tools.mjs'),$dest)
  if($PrivateCombatIcons){
    if($env:GITHUB_ACTIONS -eq 'true'){throw 'Private combat artwork must not be downloaded by public CI.'}
    $privateCache=Join-Path $root '.private-combat-icons'
    Run 'node' @((Join-Path $root 'scripts/import-combat-icons.mjs'),$src,$privateCache)
    $toolArgs+=@($privateCache)
  }
  Run 'node' $toolArgs
  Run 'node' @((Join-Path $root 'scripts/test-companion-tools.mjs'),$dest)
  Run 'node' @((Join-Path $root 'scripts/test-smart-defaults.mjs'),$dest)
  Run 'node' @((Join-Path $root 'scripts/test-combat-tracker.mjs'),$dest)
  if(!$SkipSourceChecks){Run 'node' @((Join-Path $root 'scripts/test-dps-meter.mjs'))}
  if(!$SkipSourceChecks){Run 'node' @((Join-Path $root 'scripts/test-shop-vision.mjs'))}
  Write-Host 'All nine assistants and four manifest-validated offline voice packs staged for installer resources.'
 }finally{if(Test-Path -LiteralPath $temp){Remove-Item -LiteralPath $temp -Recurse -Force}}
}else{Write-Host 'Host-only build (no local private plugin assets).'}
Run 'node' @((Join-Path $root 'scripts/prepare.mjs'),$src)
Run 'node' @((Join-Path $root 'scripts/test-prepared-bridge.mjs'),$src)
Run 'node' @((Join-Path $root 'scripts/test-workspace-state.mjs'),$src)
}
if($UsePrepared -and !$Bundle){$candidate=Join-Path $root 'Companion-Plugin-Assets.zip';if(Test-Path -LiteralPath $candidate){$Bundle=$candidate}}
if($PrepareOnly){return}
if($Bundle -and !$SkipBrowserCheck){
  $uiTools=Join-Path ([IO.Path]::GetTempPath()) ('companion-ui-tools-'+[guid]::NewGuid())
  try {
    New-Item -ItemType Directory -Path $uiTools | Out-Null
    Run 'npm.cmd' @('install','--prefix',$uiTools,'--no-save','--package-lock=false','playwright@1.56.1')
    $env:COMPANION_UI_TOOLS=$uiTools
    Run 'node' @((Join-Path $root 'scripts/smoke-desktop-ui.mjs'),$src,(Join-Path $root 'ui-preview'))
  } finally {
    Remove-Item Env:COMPANION_UI_TOOLS -ErrorAction SilentlyContinue
    Remove-Item -LiteralPath $uiTools -Recurse -Force
  }
}
if($BrowserOnly){return}
Push-Location $src
try{
 Run 'npm.cmd' @('ci')
 Run 'npm.cmd' @('run','tauri','--','icon',(Join-Path $src 'public/companion-icon.png'))
 Run 'npm.cmd' @('run','build')
 Run 'node' @((Join-Path $root 'scripts/verify-ui.mjs'),$src)
 Run 'node' @('--check','public/companion.js')
 Run 'cargo' @('test','--manifest-path','src-tauri/Cargo.toml','--lib','companion_')
 $buildArgs=@('run','tauri','build','--','--bundles','nsis')
 # The exact frontend has already been built and verified. Disable Tauri's duplicate hook.
 $buildConfig=Join-Path ([IO.Path]::GetTempPath()) ('companion-build-'+[guid]::NewGuid()+'.json')
 $config=@{build=@{beforeBuildCommand=$null}}
 try {
 if($env:COMPANION_SIGNING_THUMBPRINT){
   if($env:COMPANION_SIGNING_THUMBPRINT -notmatch '^[0-9a-fA-F]{40}$'){throw 'Invalid signing certificate thumbprint'}
   $config.bundle=@{windows=@{certificateThumbprint=$env:COMPANION_SIGNING_THUMBPRINT;digestAlgorithm='sha256';timestampUrl='http://timestamp.digicert.com';tsp=$true}}
 }
 [IO.File]::WriteAllText($buildConfig,($config | ConvertTo-Json -Depth 8))
 Run 'npm.cmd' ($buildArgs + @('--config',$buildConfig))
 Run 'node' @((Join-Path $root 'scripts/verify-ui.mjs'),$src)
 } finally {Remove-Item -LiteralPath $buildConfig -ErrorAction SilentlyContinue}
}finally{Pop-Location}
Write-Host "Installer output: $src/src-tauri/target/release/bundle/nsis"


