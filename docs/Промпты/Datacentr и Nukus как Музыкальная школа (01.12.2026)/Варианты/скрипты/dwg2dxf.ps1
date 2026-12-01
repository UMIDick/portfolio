param([Parameter(Mandatory=$true)][string]$Dwg, [Parameter(Mandatory=$true)][string]$OutDxf, [int]$TimeoutSec=600)
$ErrorActionPreference='Stop'
$Acc="C:\Program Files\Autodesk\AutoCAD 2026\accoreconsole.exe"
$Work=Join-Path $PSScriptRoot '..\acc'
$Work=(Resolve-Path $Work).Path
$Copy=Join-Path $Work 'input.dwg'
Copy-Item -LiteralPath $Dwg -Destination $Copy -Force
if (Test-Path -LiteralPath $OutDxf) { Remove-Item -LiteralPath $OutDxf -Force }
$o=$OutDxf.Replace('\','/')
$lines=@('SECURELOAD','0','FILEDIA','0','_.DXFOUT',"`"$o`"",'_V','_2018','16','QUIT','Y')
$Scr=Join-Path $Work 'run.scr'
[IO.File]::WriteAllText($Scr, ($lines -join "`r`n")+"`r`n", [Text.Encoding]::Default)
$Log=Join-Path $Work 'console.log'
$p=Start-Process -FilePath $Acc -ArgumentList "/i `"$Copy`" /s `"$Scr`" /l en-US" -WorkingDirectory $Work -NoNewWindow -PassThru -RedirectStandardOutput $Log
if (-not $p.WaitForExit($TimeoutSec*1000)) { $p | Stop-Process -Force; Write-Output "TIMEOUT" }
Remove-Item -LiteralPath $Copy -Force -ErrorAction SilentlyContinue
Get-ChildItem $Work -Filter 'input.*' | Remove-Item -Force -ErrorAction SilentlyContinue
if (Test-Path -LiteralPath $OutDxf) { "OK $OutDxf $((Get-Item -LiteralPath $OutDxf).Length)" } else { "FAIL"; ((Get-Content -LiteralPath $Log -Raw) -replace "`0",'') | Select-Object -Last 1 }
