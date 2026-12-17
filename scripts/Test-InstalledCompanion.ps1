param(
    [Parameter(Mandatory=$true)][string]$Installer,
    [Parameter(Mandatory=$true)][ValidateSet('clean','upgrade','upgrade-1.4.1','upgrade-1.6.0','upgrade-1.7.0','upgrade-current','upgrade-1.7.1','upgrade-latest')][string]$Scenario
)
$ErrorActionPreference='Stop'
if ($env:GITHUB_ACTIONS -ne 'true' -or !$env:RUNNER_TEMP) {
    throw 'This installation check requires a fresh Windows Actions runner.'
}
$Installer=(Resolve-Path -LiteralPath $Installer).Path
$version=(Get-Content -LiteralPath VERSION -Raw).Trim()
$script:setupSignature=Get-AuthenticodeSignature -LiteralPath $Installer
$root=Join-Path $env:RUNNER_TEMP 'companion-install-check'
$installPath=Join-Path $root 'app'
$appData=Join-Path ([Environment]::GetFolderPath('ApplicationData')) 'com.mrez.a2companion'
$debugLog=Join-Path $appData 'debug.log'
if ((Test-Path -LiteralPath $root) -or (Test-Path -LiteralPath $appData)) { throw 'Expected a fresh install and data directory.' }
New-Item -Path $root -ItemType Directory | Out-Null
$report=Join-Path (Get-Location).Path "installed-$Scenario"
New-Item -Path $report -ItemType Directory | Out-Null

function Install-Companion([string]$path) {
    $process=Start-Process -FilePath $path -ArgumentList "/S /D=$installPath" -PassThru
    if (!$process.WaitForExit(150000)) { $process.Kill(); throw 'Installer did not exit within 150 seconds.' }
    if ($process.ExitCode -ne 0) { throw "Installer returned $($process.ExitCode)." }
}

function Get-InstalledApp([string]$expectedVersion) {
    $binary=Get-Item -LiteralPath (Join-Path $installPath 'MrEz-A2Companion.exe')
    $reported=$binary.VersionInfo.ProductVersion
    $versionPattern='^'+[Regex]::Escape($expectedVersion)+'(?:\.0)?$'
    if ($reported -notmatch $versionPattern) {
        throw "Installed version mismatch. Expected $expectedVersion, found $reported."
    }
    if ($expectedVersion -eq $version -and $script:setupSignature.Status -eq 'Valid') {
        $appSignature=Get-AuthenticodeSignature -LiteralPath $binary.FullName
        if ($appSignature.Status -ne 'Valid' -or $appSignature.SignerCertificate.Thumbprint -ne $script:setupSignature.SignerCertificate.Thumbprint) {
            throw 'The installed binary and installer must share a trusted publisher signature.'
        }
    }
    $manifests=@(Get-ChildItem -LiteralPath $installPath -Recurse -Filter manifest.json |
      Where-Object {$_.FullName -like '*companion-bundle*'} |
      ForEach-Object {(Get-Content -LiteralPath $_.FullName -Raw | ConvertFrom-Json).id})
    $required=@('boss-telegraph','heal-alert','objective-tracker','black-cloud-cards','hidden-cube-radar','event-timers','performance-monitor','dps-meter')
    foreach ($id in $required) {
        if ($id -notin $manifests) { throw "Missing installed assistant $id." }
    }
    return $binary.FullName
}

function Start-CheckedApp([string]$binary, [string]$stage) {
    $startLines=if (Test-Path -LiteralPath $debugLog) {@(Get-Content -LiteralPath $debugLog).Count}else{0}
    $hostReady=Join-Path $appData 'startup-check-host.ready'
    $workspaceReady=Join-Path $appData 'startup-check-workspace.ready'
    foreach ($marker in @($hostReady,$workspaceReady)) {
        if (Test-Path -LiteralPath $marker) { Remove-Item -LiteralPath $marker -Force }
    }
    $env:COMPANION_STARTUP_CHECK='1'
    $env:A2TOOLS_DEBUG_LOG='1'
    $app=Start-Process -FilePath $binary -WorkingDirectory $installPath -PassThru
    try {
        $timer=[System.Diagnostics.Stopwatch]::StartNew()
        do {
            $app.Refresh()
            if ($app.HasExited) { throw "Installed app exited with $($app.ExitCode) at startup." }
            if (Test-Path -LiteralPath $debugLog) {
                $lines=@(Get-Content -LiteralPath $debugLog | Select-Object -Skip $startLines)
                # The old baseline cannot emit readiness files. Its log is only
                # used for the baseline launch, never for the candidate.
                if ($stage -eq 'baseline' -and (($lines -match 'Plugins: checked and loaded') -or
                    (($lines -match 'Plugins: 8 loaded') -and ($lines -match 'window settings .*visible true') -and
                    ($lines -match 'starts \(in settings\)')))) {
                    $lines | Set-Content -LiteralPath (Join-Path $report "$stage-startup.log") -Encoding UTF8
                    Write-Host 'Baseline launched.'
                    return
                }
            }
            if ($stage -ne 'baseline' -and (Test-Path -LiteralPath $hostReady) -and (Test-Path -LiteralPath $workspaceReady)) {
                if ((Get-Content -LiteralPath $hostReady -Raw) -ceq 'host' -and
                    (Get-Content -LiteralPath $workspaceReady -Raw) -ceq 'workspace') {
                    Start-Sleep -Seconds 2
                    $app.Refresh()
                    if ($app.HasExited) { throw "Candidate exited after readiness: $($app.ExitCode)." }
                    if (Test-Path -LiteralPath $debugLog) {
                        Get-Content -LiteralPath $debugLog | Select-Object -Skip $startLines |
                            Set-Content -LiteralPath (Join-Path $report "$stage-startup.log") -Encoding UTF8
                    }
                    Copy-Item -LiteralPath $hostReady,$workspaceReady -Destination $report
                    Write-Host "$stage completed host startup and a visible settings registry read with all eight assistants."
                    return
                }
            }
            Start-Sleep -Milliseconds 500
        } while ($timer.Elapsed.TotalSeconds -lt 45)
        throw "$stage did not reach assistant startup within 45 seconds (host=$(Test-Path -LiteralPath $hostReady), workspace=$(Test-Path -LiteralPath $workspaceReady))."
    } finally {
        foreach ($marker in @($hostReady,$workspaceReady)) {
            if (Test-Path -LiteralPath $marker) { Copy-Item -LiteralPath $marker -Destination $report; Remove-Item -LiteralPath $marker -Force }
        }
        Remove-Item Env:COMPANION_STARTUP_CHECK -ErrorAction SilentlyContinue
        Remove-Item Env:A2TOOLS_DEBUG_LOG -ErrorAction SilentlyContinue
        if (!$app.HasExited) {
            Stop-Process -Id $app.Id -Force
            [void]$app.WaitForExit(10000)
        }
    }
}

try {
    if ($Scenario -ne 'clean') {
        if ($Scenario -eq 'upgrade-latest') {
            $response=& gh api "repos/$env:GITHUB_REPOSITORY/releases/latest"
            if($LASTEXITCODE -ne 0){throw 'Could not resolve latest public upgrade baseline'}
            $release=($response -join "`n") | ConvertFrom-Json
            if($release.draft -or $release.prerelease -or $release.tag_name -cnotmatch '^v(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)
            $oldVersion='1.7.1'
            $asset='MrEz-A2Companion-x64-unsigned-opt-in-setup.exe'
            $digest='d1ef194246bf8ee0c01713b77dd07d403f1e60d571090285afccf90d06aea355'
            $stageName='current-baseline'
        } elseif ($Scenario -eq 'upgrade-1.7.0') {
            $oldVersion='1.7.0'
            $asset='MrEz-A2Companion-x64-unsigned-opt-in-setup.exe'
            $digest='d2d7bb9ba6afa0b2c382171507285eb0ffe978a1c75bb92f543e9b375c13aa9c'
            $stageName='current-baseline'
        } elseif ($Scenario -eq 'upgrade-1.6.0') {
            $oldVersion='1.6.0'
            $asset='MrEz-A2Companion-x64-unsigned-opt-in-setup.exe'
            $digest='2612be880c02c2b4b58dd08f1a3f96105a5e6c9863e299b57d256718ad4c1968'
            $stageName='current-baseline'
        } elseif ($Scenario -eq 'upgrade-1.4.1') {
            $oldVersion='1.4.1'
            $asset='MrEz-A2Companion-x64-unsigned-opt-in-setup.exe'
            $digest='af1725f509101410111f390e0ec20be372aaa60cdf766b84ea859bfd17b50d3f'
            $stageName='current-baseline'
        } else {
            $oldVersion='1.3.0'
            $asset='MrEz-A2Companion-x64-setup.exe'
            $digest='16dcf09eacae1d123491520a94cf9da06a603cebfa7a51a378eaf9cc748d50ef'
            $stageName='baseline'
        }
        $cache=Join-Path $env:RUNNER_TEMP 'companion-baseline-cache'
        New-Item -Path $cache -ItemType Directory -Force | Out-Null
        $baseline=Join-Path $cache "baseline-v$oldVersion-$digest.exe"
        if((Test-Path -LiteralPath $baseline) -and (Get-FileHash -LiteralPath $baseline -Algorithm SHA256).Hash -ine $digest){Remove-Item -LiteralPath $baseline -Force}
        if(!(Test-Path -LiteralPath $baseline)){Invoke-WebRequest -UseBasicParsing -Uri "https://github.com/Zudin987/MrEz-A2Companion/releases/download/v$oldVersion/$asset" -OutFile $baseline}
        if ((Get-FileHash -LiteralPath $baseline -Algorithm SHA256).Hash -ine $digest) { Remove-Item -LiteralPath $baseline -Force; throw 'Upgrade baseline checksum mismatch.' }
        Install-Companion $baseline
        Start-CheckedApp (Get-InstalledApp $oldVersion) $stageName
        $fixtureDir=Join-Path $appData 'plugin-data\dps-meter'
        New-Item -Path $fixtureDir -ItemType Directory -Force | Out-Null
        Set-Content -LiteralPath (Join-Path $fixtureDir 'meter-prefs.json') -Value '{"opacity":78,"record":true}' -Encoding ASCII
        Set-Content -LiteralPath (Join-Path $fixtureDir 'meter-appearance-presets.json') -Value '[{"name":"Audit appearance","values":{"opacity":78}}]' -Encoding ASCII
        Set-Content -LiteralPath (Join-Path $fixtureDir 'meter-history-index-v2.json') -Value '[{"id":"audit-123","key":"fight-audit-123","last":123}]' -Encoding ASCII
        Set-Content -LiteralPath (Join-Path $fixtureDir 'fight-audit-123.json') -Value '{"id":"audit-123","last":123,"rows":[]}' -Encoding ASCII
        $checks=@(Get-ChildItem -LiteralPath $fixtureDir -Filter '*.json' -File | Get-FileHash -Algorithm SHA256)
    }
    Install-Companion $Installer
    Start-CheckedApp (Get-InstalledApp $version) $Scenario
    if ($Scenario -ne 'clean') {
        if ($Scenario -in @('upgrade-current','upgrade-1.4.1','upgrade-1.6.0','upgrade-1.7.0','upgrade-1.7.1','upgrade-latest')) {
            Start-CheckedApp (Get-InstalledApp $version) 'restart'
        }
        foreach ($snapshot in $checks) {
            if ((Get-FileHash -LiteralPath $snapshot.Path -Algorithm SHA256).Hash -cne $snapshot.Hash) {
                throw "Upgrade changed a saved fixture: $($snapshot.Path)"
            }
        }
        Write-Host 'Upgrade retained saved preferences, presets and encounter history.'
    }
} finally {
    if (Test-Path -LiteralPath $debugLog) { Copy-Item -LiteralPath $debugLog -Destination $report }
}
){throw 'Invalid latest release baseline'}
            $oldVersion=$release.tag_name.Substring(1)
            if([version]$oldVersion -gt [version]$version){throw 'Upgrade candidate is older than public release'}
            $assets=@($release.assets | Where-Object {$_.state -ceq 'uploaded' -and $_.name -cin @('MrEz-A2Companion-x64-setup.exe','MrEz-A2Companion-x64-unsigned-opt-in-setup.exe','MrEz-A2Companion-x64-unsigned-manual-setup.exe')})
            if($assets.Count -ne 1 -or $assets[0].digest -cnotmatch '^sha256:[0-9a-f]{64}
            $oldVersion='1.7.1'
            $asset='MrEz-A2Companion-x64-unsigned-opt-in-setup.exe'
            $digest='d1ef194246bf8ee0c01713b77dd07d403f1e60d571090285afccf90d06aea355'
            $stageName='current-baseline'
        } elseif ($Scenario -eq 'upgrade-1.7.0') {
            $oldVersion='1.7.0'
            $asset='MrEz-A2Companion-x64-unsigned-opt-in-setup.exe'
            $digest='d2d7bb9ba6afa0b2c382171507285eb0ffe978a1c75bb92f543e9b375c13aa9c'
            $stageName='current-baseline'
        } elseif ($Scenario -eq 'upgrade-1.6.0') {
            $oldVersion='1.6.0'
            $asset='MrEz-A2Companion-x64-unsigned-opt-in-setup.exe'
            $digest='2612be880c02c2b4b58dd08f1a3f96105a5e6c9863e299b57d256718ad4c1968'
            $stageName='current-baseline'
        } elseif ($Scenario -eq 'upgrade-1.4.1') {
            $oldVersion='1.4.1'
            $asset='MrEz-A2Companion-x64-unsigned-opt-in-setup.exe'
            $digest='af1725f509101410111f390e0ec20be372aaa60cdf766b84ea859bfd17b50d3f'
            $stageName='current-baseline'
        } else {
            $oldVersion='1.3.0'
            $asset='MrEz-A2Companion-x64-setup.exe'
            $digest='16dcf09eacae1d123491520a94cf9da06a603cebfa7a51a378eaf9cc748d50ef'
            $stageName='baseline'
        }
        $baseline=Join-Path $root "baseline-v$oldVersion.exe"
        Invoke-WebRequest -UseBasicParsing -Uri "https://github.com/Zudin987/MrEz-A2Companion/releases/download/v$oldVersion/$asset" -OutFile $baseline
        if ((Get-FileHash -LiteralPath $baseline -Algorithm SHA256).Hash -ine $digest) { throw 'Upgrade baseline checksum mismatch.' }
        Install-Companion $baseline
        Start-CheckedApp (Get-InstalledApp $oldVersion) $stageName
        $fixtureDir=Join-Path $appData 'plugin-data\dps-meter'
        New-Item -Path $fixtureDir -ItemType Directory -Force | Out-Null
        Set-Content -LiteralPath (Join-Path $fixtureDir 'meter-prefs.json') -Value '{"opacity":78,"record":true}' -Encoding ASCII
        Set-Content -LiteralPath (Join-Path $fixtureDir 'meter-appearance-presets.json') -Value '[{"name":"Audit appearance","values":{"opacity":78}}]' -Encoding ASCII
        Set-Content -LiteralPath (Join-Path $fixtureDir 'meter-history-index-v2.json') -Value '[{"id":"audit-123","key":"fight-audit-123","last":123}]' -Encoding ASCII
        Set-Content -LiteralPath (Join-Path $fixtureDir 'fight-audit-123.json') -Value '{"id":"audit-123","last":123,"rows":[]}' -Encoding ASCII
        $checks=@(Get-ChildItem -LiteralPath $fixtureDir -Filter '*.json' -File | Get-FileHash -Algorithm SHA256)
    }
    Install-Companion $Installer
    Start-CheckedApp (Get-InstalledApp $version) $Scenario
    if ($Scenario -ne 'clean') {
        if ($Scenario -in @('upgrade-current','upgrade-1.4.1','upgrade-1.6.0','upgrade-1.7.0')) {
            Start-CheckedApp (Get-InstalledApp $version) 'restart'
        }
        foreach ($snapshot in $checks) {
            if ((Get-FileHash -LiteralPath $snapshot.Path -Algorithm SHA256).Hash -cne $snapshot.Hash) {
                throw "Upgrade changed a saved fixture: $($snapshot.Path)"
            }
        }
        Write-Host 'Upgrade retained saved preferences, presets and encounter history.'
    }
} finally {
    if (Test-Path -LiteralPath $debugLog) { Copy-Item -LiteralPath $debugLog -Destination $report }
}
){throw 'Latest release has no unique digest-verified installer'}
            $asset=$assets[0].name
            $digest=$assets[0].digest.Substring(7)
            $stageName='current-baseline'
        } elseif ($Scenario -in @('upgrade-current','upgrade-1.7.1')) {
            $oldVersion='1.7.1'
            $asset='MrEz-A2Companion-x64-unsigned-opt-in-setup.exe'
            $digest='d1ef194246bf8ee0c01713b77dd07d403f1e60d571090285afccf90d06aea355'
            $stageName='current-baseline'
        } elseif ($Scenario -eq 'upgrade-1.7.0') {
            $oldVersion='1.7.0'
            $asset='MrEz-A2Companion-x64-unsigned-opt-in-setup.exe'
            $digest='d2d7bb9ba6afa0b2c382171507285eb0ffe978a1c75bb92f543e9b375c13aa9c'
            $stageName='current-baseline'
        } elseif ($Scenario -eq 'upgrade-1.6.0') {
            $oldVersion='1.6.0'
            $asset='MrEz-A2Companion-x64-unsigned-opt-in-setup.exe'
            $digest='2612be880c02c2b4b58dd08f1a3f96105a5e6c9863e299b57d256718ad4c1968'
            $stageName='current-baseline'
        } elseif ($Scenario -eq 'upgrade-1.4.1') {
            $oldVersion='1.4.1'
            $asset='MrEz-A2Companion-x64-unsigned-opt-in-setup.exe'
            $digest='af1725f509101410111f390e0ec20be372aaa60cdf766b84ea859bfd17b50d3f'
            $stageName='current-baseline'
        } else {
            $oldVersion='1.3.0'
            $asset='MrEz-A2Companion-x64-setup.exe'
            $digest='16dcf09eacae1d123491520a94cf9da06a603cebfa7a51a378eaf9cc748d50ef'
            $stageName='baseline'
        }
        $baseline=Join-Path $root "baseline-v$oldVersion.exe"
        Invoke-WebRequest -UseBasicParsing -Uri "https://github.com/Zudin987/MrEz-A2Companion/releases/download/v$oldVersion/$asset" -OutFile $baseline
        if ((Get-FileHash -LiteralPath $baseline -Algorithm SHA256).Hash -ine $digest) { throw 'Upgrade baseline checksum mismatch.' }
        Install-Companion $baseline
        Start-CheckedApp (Get-InstalledApp $oldVersion) $stageName
        $fixtureDir=Join-Path $appData 'plugin-data\dps-meter'
        New-Item -Path $fixtureDir -ItemType Directory -Force | Out-Null
        Set-Content -LiteralPath (Join-Path $fixtureDir 'meter-prefs.json') -Value '{"opacity":78,"record":true}' -Encoding ASCII
        Set-Content -LiteralPath (Join-Path $fixtureDir 'meter-appearance-presets.json') -Value '[{"name":"Audit appearance","values":{"opacity":78}}]' -Encoding ASCII
        Set-Content -LiteralPath (Join-Path $fixtureDir 'meter-history-index-v2.json') -Value '[{"id":"audit-123","key":"fight-audit-123","last":123}]' -Encoding ASCII
        Set-Content -LiteralPath (Join-Path $fixtureDir 'fight-audit-123.json') -Value '{"id":"audit-123","last":123,"rows":[]}' -Encoding ASCII
        $checks=@(Get-ChildItem -LiteralPath $fixtureDir -Filter '*.json' -File | Get-FileHash -Algorithm SHA256)
    }
    Install-Companion $Installer
    Start-CheckedApp (Get-InstalledApp $version) $Scenario
    if ($Scenario -ne 'clean') {
        if ($Scenario -in @('upgrade-current','upgrade-1.4.1','upgrade-1.6.0','upgrade-1.7.0')) {
            Start-CheckedApp (Get-InstalledApp $version) 'restart'
        }
        foreach ($snapshot in $checks) {
            if ((Get-FileHash -LiteralPath $snapshot.Path -Algorithm SHA256).Hash -cne $snapshot.Hash) {
                throw "Upgrade changed a saved fixture: $($snapshot.Path)"
            }
        }
        Write-Host 'Upgrade retained saved preferences, presets and encounter history.'
    }
} finally {
    if (Test-Path -LiteralPath $debugLog) { Copy-Item -LiteralPath $debugLog -Destination $report }
}
