[CmdletBinding(SupportsShouldProcess)]
param([Parameter(Mandatory)][string]$ComfyUIPath)
$ErrorActionPreference = 'Stop'
$root = (Resolve-Path -LiteralPath $ComfyUIPath).Path
$custom = Join-Path $root 'custom_nodes'
if (-not (Test-Path -LiteralPath $custom -PathType Container)) {
    throw 'Select the ComfyUI root directory containing custom_nodes.'
}
$source = (Resolve-Path -LiteralPath $PSScriptRoot).Path
$dest = Join-Path $custom 'Valhalla_Multi_Angle_Camera'
if ($source -eq $dest) { throw 'Extract the release outside the installed node folder before running this installer.' }
foreach ($file in @('__init__.py','node.py','camera_profiles.py','web/camera_lora_profiles.json','pose_library_presets.json','frontend_21511/v21511/valhalla_multi_angle.js')) {
    if (-not (Test-Path -LiteralPath (Join-Path $source $file))) { throw "Missing release file: $file" }
}
if ($PSCmdlet.ShouldProcess($dest, 'Back up existing camera node and install v2.15.11')) {
    if (Test-Path -LiteralPath $dest) {
        $backup = Join-Path $root ('Valhalla_Multi_Angle_Camera-backup-' + (Get-Date -Format 'yyyyMMdd-HHmmss-fff'))
        Move-Item -LiteralPath $dest -Destination $backup
        New-Item -ItemType Directory -Path $dest | Out-Null
        Write-Host "Backup: $backup"
    } else {
        New-Item -ItemType Directory -Path $dest | Out-Null
    }
    # Install clean assets; restore only user versioned profile JSON sidecars.
    Get-ChildItem -LiteralPath $source -Force | Where-Object { $_.Name -notin @('.git','__pycache__') } | ForEach-Object {
        Copy-Item -LiteralPath $_.FullName -Destination $dest -Recurse -Force
    }
    if ($backup -and (Test-Path -LiteralPath (Join-Path $backup "web"))) {
        Get-ChildItem -LiteralPath (Join-Path $backup "web") -Filter "camera_lora_profiles_v*.json" | Copy-Item -Destination (Join-Path $dest "web")
    }
    Write-Host "Installed $dest. Restart ComfyUI and refresh its frontend."
}
