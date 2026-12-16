param([switch]$PrepareOnly,[switch]$BrowserOnly,[switch]$SkipBrowserCheck,[switch]$PrivateCombatIcons,[string]$Bundle)
$ErrorActionPreference='Stop'
$root=Split-Path -Parent $MyInvocation.MyCommand.Path
$src=Join-Path $root '.upstream'
$pin='652a6da5bdf4acfb66135d5aee1db8e7a03c52c7'
function Run([string]$exe,[string[]]$argv){ & $exe @argv; if($LASTEXITCODE -ne 0){throw "$exe failed: $LASTEXITCODE"} }
if(!$Bundle){$candidate=Join-Path $root 'Companion-Plugin-Assets.zip'; if(Test-Path -LiteralPath $candidate){$Bundle=$candidate}}
if($Bundle){
  $Bundle=(Resolve-Path -LiteralPath $Bundle).Path
  if((Get-FileHash -LiteralPath $Bundle -Algorithm SHA256).Hash.ToLowerInvariant() -ne 'bdcc75e6dc2555cab1a0545576dfe5693699fb555c668097790eb4934fb08946'){throw 'Unexpected plugin archive checksum.'}
}
if(!(Test-Path $src)){
  Run 'git' @('clone','--no-checkout','https://github.com/taengu/A2Tools-DPS-Meter.git',$src)
  Run 'git' @('-C',$src,'checkout','--detach',$pin)
}
if((git -C $src rev-parse HEAD).Trim() -ne $pin){throw 'Wrong upstream checkout. Use a fresh .upstream directory.'}
if((git -C $src status --porcelain) -or (Test-Path (Join-Path $src 'src-tauri/src/plugins/companion_policy.rs')) -or (Test-Path (Join-Path $src 'src-tauri/companion-bundle')) -or (Test-Path (Join-Path $src 'src-tauri/companion-notices'))){throw 'Existing prepared or modified checkout. Move .upstream to a backup before rebuilding.'}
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
  Run 'node' @((Join-Path $root 'scripts/test-navigation.mjs'))
  $toolArgs=@((Join-Path $root 'scripts/add-companion-tools.mjs'),$dest)
  if($PrivateCombatIcons){
    if($env:GITHUB_ACTIONS -eq 'true'){throw 'Private combat artwork must not be downloaded by public CI.'}
    $privateCache=Join-Path $root '.private-combat-icons'
    Run 'node' @((Join-Path $root 'scripts/import-combat-icons.mjs'),$src,$privateCache)
    $toolArgs+=@($privateCache)
  }
  Run 'node' $toolArgs
  Run 'node' @((Join-Path $root 'scripts/test-companion-tools.mjs'),$dest)
  Run 'node' @((Join-Path $root 'scripts/test-dps-meter.mjs'))
  Run 'node' @((Join-Path $root 'scripts/test-shop-vision.mjs'))
  Write-Host 'All nine assistants and 548 offline recordings staged for installer resources.'
 }finally{if(Test-Path -LiteralPath $temp){Remove-Item -LiteralPath $temp -Recurse -Force}}
}else{Write-Host 'Host-only build (no local private plugin assets).'}
Run 'node' @((Join-Path $root 'scripts/prepare.mjs'),$src)
Run 'node' @((Join-Path $root 'scripts/test-prepared-bridge.mjs'),$src)
Run 'node' @((Join-Path $root 'scripts/test-workspace-state.mjs'),$src)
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
 if($env:COMPANION_SIGNING_THUMBPRINT){
   if($env:COMPANION_SIGNING_THUMBPRINT -notmatch '^[0-9a-fA-F]{40}$'){throw 'Invalid signing certificate thumbprint'}
   $signConfig=Join-Path ([IO.Path]::GetTempPath()) ('companion-signing-'+[guid]::NewGuid()+'.json')
   try {
     $config=@{bundle=@{windows=@{certificateThumbprint=$env:COMPANION_SIGNING_THUMBPRINT;digestAlgorithm='sha256';timestampUrl='http://timestamp.digicert.com';tsp=$true}}}
     [IO.File]::WriteAllText($signConfig,($config | ConvertTo-Json -Depth 5))
     Run 'npm.cmd' ($buildArgs + @('--config',$signConfig))
   } finally {
     Remove-Item -LiteralPath $signConfig -ErrorAction SilentlyContinue
   }
 }else{
   Run 'npm.cmd' $buildArgs
 }
}finally{Pop-Location}
Write-Host "Installer output: $src/src-tauri/target/release/bundle/nsis"
