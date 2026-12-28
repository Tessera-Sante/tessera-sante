# SPDX-License-Identifier: EUPL-1.2
# Essai réel des outils du partage sous Windows PowerShell 5.1 (GitHub, flux tests.yml, tâche « outils-windows »).
# Dossiers temporaires et données fictives seulement.
$ErrorActionPreference = 'Stop'
$depot = Split-Path -Parent $PSScriptRoot
$base = Join-Path ([System.IO.Path]::GetTempPath()) ('tessera-essai-' + [guid]::NewGuid().ToString('N'))
$script:echecs = 0
function Verifier([bool]$ok, [string]$texte) {
  if ($ok) { Write-Host ('OK     ' + $texte) } else { Write-Host ('ÉCHEC  ' + $texte); $script:echecs++ }
}
function Lancer([string]$script, [string[]]$parametres) {
  $s = & powershell.exe -NoProfile -ExecutionPolicy Bypass -File $script @parametres 2>&1 | Out-String
  Write-Host $s
  return [pscustomobject]@{ Code = $LASTEXITCODE; Texte = $s }
}

# ------------------------------------------------------------------ Dossier réseau
$reseau = Join-Path $base 'Tessera'
New-Item -ItemType Directory -Path $reseau -Force | Out-Null
$maj = Join-Path $reseau 'mettre-a-jour-outil.ps1'
Copy-Item (Join-Path $depot 'kit\outils\mettre-a-jour-outil.ps1') $maj
$commun = @('-Source', $depot, '-Installer', '-Lanceur', 'installer-tessera.cmd')

$r = Lancer $maj ($commun + '-Simulation')
Verifier ($r.Code -eq 0 -and -not (Test-Path (Join-Path $reseau 'app')) -and -not (Test-Path (Join-Path $reseau 'data'))) 'simulation : rien n''est créé'
$r = Lancer $maj ($commun + '-SansConfirmation')
Verifier ($r.Code -eq 0) 'première installation'
Verifier (Test-Path (Join-Path $reseau 'app\index.html')) 'app installé'
Verifier (Test-Path (Join-Path $reseau 'data')) 'data créé'
Verifier (Test-Path (Join-Path $reseau 'installer-tessera.cmd')) 'outils ajoutés'
Verifier ($r.Texte -match 'Prochaines') 'prochaines étapes affichées'

$coffre = Join-Path $reseau 'data\coffre.json'
[System.IO.File]::WriteAllText($coffre, '{"format":"SIC-coffre","creeLe":"2026-12-24T01:00:00.000Z"}')
$r = Lancer $maj ($commun + '-SansConfirmation')
$index = [System.IO.File]::ReadAllText((Join-Path $reseau 'app\index.html'))
Verifier ($r.Code -eq 0 -and $index -match 'name="tessera-donnees" content="2026-12-24T01:00:00.000Z\|[^"]*Tessera\\data"') 'data figé après la création des données'

[System.IO.File]::WriteAllText($coffre, '{"format":"SIC-coffre","creeLe":"2026-12-25T01:00:00.000Z"}')
$r = Lancer $maj ($commun + '-SansConfirmation')
$index = [System.IO.File]::ReadAllText((Join-Path $reseau 'app\index.html'))
Verifier ($r.Texte -match 'ATTENTION' -and $index -match '2026-12-24T01:00:00.000Z') 'autres données dans data : signalées, rien de changé'

# Droits : groupe très large signalé, aucun droit changé
& icacls.exe $reseau /grant '*S-1-1-0:(OI)(CI)M' | Out-Null
$avant = (Get-Acl (Join-Path $reseau 'app')).Sddl
$r = Lancer $maj ($commun + '-SansConfirmation')
Verifier ($r.Texte -match 'groupe tr.s large') 'groupe très large signalé'
Verifier ((Get-Acl (Join-Path $reseau 'app')).Sddl -eq $avant) 'droits inchangés'

# ------------------------------------------------------------------ Double-clic réel (0.176.2)
# Le fichier .cmd posé seul dans un dossier est lancé par cmd.exe, depuis un disque puis depuis un chemin réseau (\\...), que
# cmd.exe refuse comme dossier courant. Seule l'adresse de téléchargement est remplacée, par les outils de ce dépôt.
$adresse = ([uri](Join-Path $depot 'kit\outils')).AbsoluteUri + '/'
$latin = [System.Text.Encoding]::GetEncoding(28591)
function Essayer-Cmd([string]$nom, [bool]$parReseau) {
  $dossier = Join-Path $base ('cmd-' + [guid]::NewGuid().ToString('N'))
  New-Item -ItemType Directory -Path $dossier -Force | Out-Null
  $texte = $latin.GetString([System.IO.File]::ReadAllBytes((Join-Path $depot ('kit\outils\' + $nom))))
  $texte = $texte -replace '(?m)^set "ADRESSE=[^"]*"', ('set "ADRESSE=' + $adresse + '"')
  [System.IO.File]::WriteAllBytes((Join-Path $dossier $nom), $latin.GetBytes($texte))
  $lance = $dossier
  if ($parReseau) { $lance = '\\localhost\' + $dossier.Substring(0, 1) + '$' + $dossier.Substring(2) }
  Push-Location -LiteralPath $lance
  # Les messages de cmd.exe sur la sortie d'erreur ne doivent pas arrêter l'essai
  $ErrorActionPreference = 'Continue'
  try { $s = 'O', '', '' | & (Join-Path $lance $nom) -Source $depot 2>&1 | Out-String } finally { Pop-Location }
  Write-Host $s
  return [pscustomobject]@{ Dossier = $dossier; Texte = $s }
}
foreach ($nom in @('installer-tessera.cmd', 'mettre-a-jour-tessera.cmd')) {
  foreach ($parReseau in @($false, $true)) {
    $ou = $nom + $(if ($parReseau) { ' lancé depuis un chemin réseau' } else { ' lancé depuis un disque' })
    $r = Essayer-Cmd $nom $parReseau
    Verifier ($r.Texte -match 'Script telecharge et controle') ($ou + ' : script téléchargé et contrôlé')
    Verifier (Test-Path (Join-Path $r.Dossier 'app\index.html')) ($ou + ' : app installé')
    Verifier ((Test-Path (Join-Path $r.Dossier 'data')) -eq ($nom -eq 'installer-tessera.cmd')) ($ou + ' : dossier data')
    Verifier ($r.Texte -notmatch 'is not recognized|pas reconnu') ($ou + ' : aucune commande coupée')
  }
}

# ------------------------------------------------------------------ Avancement du téléchargement (0.176.3)
$enLigne = Join-Path $base 'EnLigne'
New-Item -ItemType Directory -Path $enLigne -Force | Out-Null
$maj = Join-Path $enLigne 'mettre-a-jour-outil.ps1'
Copy-Item (Join-Path $depot 'kit\outils\mettre-a-jour-outil.ps1') $maj
$site = Join-Path $base 'site'
New-Item -ItemType Directory -Path (Join-Path $site 'kit') -Force | Out-Null
Copy-Item (Join-Path $depot 'app') $site -Recurse
Copy-Item (Join-Path $depot 'kit\outils') (Join-Path $site 'kit') -Recurse
$enLigneParam = @('-Adresse', (([uri]$site).AbsoluteUri + '/'), '-Installer')
$garde = Join-Path ([System.IO.Path]::GetTempPath()) 'TesseraSante-telechargement'
$r = Lancer $maj ($enLigneParam + '-Simulation')
$m = [regex]::Matches($r.Texte, 'de Tessera : (\d+) fichiers sur (\d+)')
Verifier ($r.Code -eq 0 -and $m.Count -eq 1 -and $m[0].Groups[1].Value -eq $m[0].Groups[2].Value) 'avancement : dernière ligne seulement dans un fichier'
Verifier ($r.Texte -match 'des outils : (\d+) fichiers sur \1') 'avancement des outils'
Verifier (Test-Path (Join-Path $garde 'index.html')) 'vérification : fichiers gardés pour l''installation'

# Un seul téléchargement : un fichier absent du site est repris de la vérification ; un fichier gardé puis modifié ne l'est pas
Remove-Item (Join-Path $site 'app\js\nouveautes.js')
[System.IO.File]::AppendAllText((Join-Path $garde 'js\version.js'), '// modifié')
$r = Lancer $maj ($enLigneParam + '-SansConfirmation')
$nbFichiers = [int]$m[0].Groups[2].Value
Verifier ($r.Code -eq 0 -and (Test-Path (Join-Path $enLigne 'app\js\nouveautes.js'))) 'installation sans second téléchargement'
Verifier ($r.Texte -match ('dont ' + ($nbFichiers - 1) + ' ')) 'fichier gardé puis modifié : téléchargé de nouveau'
Verifier ((Get-FileHash (Join-Path $enLigne 'app\js\version.js')).Hash -eq (Get-FileHash (Join-Path $depot 'app\js\version.js')).Hash) 'version installée identique à celle du site'
Verifier (-not (Test-Path $garde)) 'fichiers gardés effacés après l''installation'

Remove-Item -LiteralPath $base -Recurse -Force -ErrorAction SilentlyContinue
if ($script:echecs) { Write-Host ($script:echecs.ToString() + ' échec(s)'); exit 1 }
Write-Host 'Tous les essais sont réussis.'
exit 0
