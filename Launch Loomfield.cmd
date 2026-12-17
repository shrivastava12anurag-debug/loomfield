@echo off
setlocal
cd /d "%~dp0"
powershell -NoProfile -Command "$nodeCmd=Get-Command node.exe -ErrorAction SilentlyContinue; if ($nodeCmd) { $exe=$nodeCmd.Source } else { $pkg=Get-AppxPackage OpenAI.CodexPrimaryRuntime | Select-Object -First 1; if ($pkg) { $exe=Join-Path $pkg.InstallLocation 'dependencies\node\bin\node.exe' } }; if (!$exe -or !(Test-Path $exe)) { Write-Error 'Install Node.js 22.13 or newer to start Loomfield.'; exit 1 }; & $exe server.js; exit $LASTEXITCODE"
pause
