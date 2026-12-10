param([Parameter(Mandatory=$true)][string]$Bundle,[switch]$MigrateSettings)
$ErrorActionPreference='Stop'
$expected='bdcc75e6dc2555cab1a0545576dfe5693699fb555c668097790eb4934fb08946'
$Bundle=(Resolve-Path -LiteralPath $Bundle).Path
if((Get-FileHash -LiteralPath $Bundle -Algorithm SHA256).Hash.ToLowerInvariant() -ne $expected){throw 'This importer accepts only the verified Hybrid & Diagnostics bundle.'}
if(Get-Process -Name 'MrEz-A2Companion' -ErrorAction SilentlyContinue){throw 'Exit Companion before importing.'}
$target=Join-Path $env:APPDATA 'com.mrez.a2companion'
$source=Join-Path $env:APPDATA 'com.a2tools.dps-meter'
$ids=@{'boss-telegraph'='0.1.9-action.52';'heal-alert'='1.6.7';'objective-tracker'='0.1.15';'black-cloud-cards'='0.3.11'}
$temp=Join-Path ([IO.Path]::GetTempPath()) ('mrez-import-'+[guid]::NewGuid())
try {
 Expand-Archive -LiteralPath $Bundle -DestinationPath $temp
 foreach($id in $ids.Keys){
  $manifest=Get-Content -LiteralPath (Join-Path $temp "$id/manifest.json") -Raw | ConvertFrom-Json
  if($manifest.id -ne $id -or $manifest.version -ne $ids[$id]){throw "Unexpected manifest: $id"}
 }
 $dest=Join-Path $target 'custom_plugins'
 New-Item -ItemType Directory -Force -Path $dest | Out-Null
 foreach($id in $ids.Keys){
  $p=Join-Path $dest $id
  if(Test-Path -LiteralPath $p){throw "Existing plugin $id; move it to a backup outside custom_plugins before importing."}
 }
 foreach($id in $ids.Keys){
  Copy-Item -LiteralPath (Join-Path $temp $id) -Destination (Join-Path $dest $id) -Recurse
  if($MigrateSettings){
   $old=Join-Path $source "plugin-data/$id"
   $new=Join-Path $target "plugin-data/$id"
   if((Test-Path -LiteralPath $old) -and !(Test-Path -LiteralPath $new)){
    New-Item -ItemType Directory -Force -Path (Split-Path $new) | Out-Null
    Copy-Item -LiteralPath $old -Destination $new -Recurse
   }
  }
 }
 Write-Host "Imported four plugins to $dest. Launch Companion."
}finally{if(Test-Path -LiteralPath $temp){Remove-Item -LiteralPath $temp -Recurse -Force}}
