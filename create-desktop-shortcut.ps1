<#
.SYNOPSIS
  Creates a Windows Desktop shortcut "T3 Code (Quota HUD).lnk" that launches
  T3 Code Desktop with the in-app 5H/7D Quota Pulse titlebar HUD (Route 2A).
#>
$ErrorActionPreference = 'Stop'

$RepoDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$LauncherBat = Join-Path $RepoDir 'launch-t3code.bat'
$DesktopDir = [Environment]::GetFolderPath('Desktop')
$ShortcutPath = Join-Path $DesktopDir 'T3 Code (Quota HUD).lnk'

# Reuse official T3 Code executable icon when available
$T3Candidates = @(
  (Join-Path $env:LOCALAPPDATA 'Programs\t3code\T3 Code (Beta).exe'),
  (Join-Path $env:LOCALAPPDATA 'Programs\t3code\T3 Code.exe')
)
$IconPath = $T3Candidates | Where-Object { Test-Path $_ } | Select-Object -First 1

$WshShell = New-Object -ComObject WScript.Shell
$Shortcut = $WshShell.CreateShortcut($ShortcutPath)
$Shortcut.TargetPath = 'cmd.exe'
$Shortcut.Arguments = "/c `"$LauncherBat`""
$Shortcut.WorkingDirectory = $RepoDir
$Shortcut.WindowStyle = 7  # Minimized console window
$Shortcut.Description = 'Launch T3 Code Desktop with T3 Quota Pulse 5H/7D Titlebar HUD'
if ($IconPath) {
  $Shortcut.IconLocation = "$IconPath,0"
}
$Shortcut.Save()

Write-Host "Created desktop shortcut: $ShortcutPath" -ForegroundColor Green
Write-Host "Tip: Quit any existing T3 Code window first, then double-click this shortcut." -ForegroundColor Cyan
