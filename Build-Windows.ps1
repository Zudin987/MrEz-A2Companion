param([switch]$PrepareOnly)
$ErrorActionPreference='Stop'
$root=Split-Path -Parent $MyInvocation.MyCommand.Path
$src=Join-Path $root '.upstream'
$pin='652a6da5bdf4acfb66135d5aee1db8e7a03c52c7'
function Run([string]$exe,[string[]]$argv){ & $exe @argv; if($LASTEXITCODE -ne 0){throw "$exe failed: $LASTEXITCODE"} }
if(!(Test-Path $src)){
  Run 'git' @('clone','--no-checkout','https://github.com/taengu/A2Tools-DPS-Meter.git',$src)
  Run 'git' @('-C',$src,'checkout','--detach',$pin)
}
if((git -C $src rev-parse HEAD).Trim() -ne $pin){throw 'Wrong upstream checkout. Use a fresh .upstream directory.'}
if(!(Test-Path (Join-Path $src 'src-tauri/src/plugins/companion_policy.rs'))){
  Run 'node' @((Join-Path $root 'scripts/prepare.mjs'),$src)
}else{ Write-Host 'Using previously prepared checkout. Delete .upstream to rebuild from clean sources.' }
if($PrepareOnly){return}
Push-Location $src
try{
 Run 'npm.cmd' @('ci')
 Run 'cargo' @('test','--manifest-path','src-tauri/Cargo.toml','--lib','companion_policy')
 Run 'npm.cmd' @('run','tauri','build','--','--bundles','nsis')
}finally{Pop-Location}
Write-Host "Installer output: $src/src-tauri/target/release/bundle/nsis"
