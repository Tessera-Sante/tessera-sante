@echo off
rem SPDX-License-Identifier: EUPL-1.2
rem Tessera Sante : essai d'une YubiKey a l'adresse locale http://localhost (29 decembre 2026).
rem Rien n'est installe. Aucune donnee de Tessera n'est lue. Fermer cette fenetre arrete tout.
setlocal
set "TESSERA_ESSAI=%~f0"
powershell -NoProfile -ExecutionPolicy Bypass -Command "$t=[IO.File]::ReadAllText($env:TESSERA_ESSAI,[Text.Encoding]::UTF8); $p=[regex]::Split($t,'(?m)^#--PARTIE--\r?\n'); & ([scriptblock]::Create($p[1])) $p[2]"
if errorlevel 1 echo L'essai n'a pas pu demarrer : photographiez cette fenetre et envoyez la photo.
echo.
pause
exit /b
#--PARTIE--
param([string]$page)
$ErrorActionPreference = 'Stop'
$ecoutes = @(); $port = 0
foreach ($essai in 47815..47824) {
  try {
    $a = New-Object Net.Sockets.TcpListener([Net.IPAddress]::Loopback, $essai); $a.Server.ExclusiveAddressUse = $true; $a.Start(); $ecoutes = @($a); $port = $essai
    try { $b = New-Object Net.Sockets.TcpListener([Net.IPAddress]::IPv6Loopback, $essai); $b.Server.ExclusiveAddressUse = $true; $b.Start(); $ecoutes += $b } catch { }
    break
  } catch { $derniere = $_.Exception.Message }
}
if (-not $port) { Write-Host "Impossible d'ouvrir l'adresse locale : $derniere"; exit 1 }
$adresse = "http://localhost:$port/"
Write-Host ''
Write-Host '  Tessera - essai de la YubiKey'
Write-Host "  Adresse locale : $adresse (visible de ce poste seulement)"
Write-Host "  Laissez cette fenetre ouverte pendant l'essai, puis fermez-la."
Write-Host ''
$octets = [Text.Encoding]::UTF8.GetBytes($page)
$csp = "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'none'; form-action 'none'; base-uri 'none'; frame-ancestors 'none'"
if (-not $env:TESSERA_ESSAI_SANS_NAVIGATEUR) {
  $edge = @(${env:ProgramFiles(x86)}, $env:ProgramFiles) | Where-Object { $_ } | ForEach-Object { Join-Path $_ 'Microsoft\Edge\Application\msedge.exe' } | Where-Object { Test-Path -LiteralPath $_ } | Select-Object -First 1
  if ($edge) { Start-Process -FilePath $edge -ArgumentList "--app=$adresse" } else { Start-Process $adresse }
}
$fin = (Get-Date).AddHours(1)
try {
  while ((Get-Date) -lt $fin) {
    $attente = $true
    foreach ($e in $ecoutes) {
      if (-not $e.Pending()) { continue }
      $attente = $false; $c = $e.AcceptTcpClient()
      try {
        $f = $c.GetStream(); $f.ReadTimeout = 500; $f.WriteTimeout = 5000
        $tampon = New-Object byte[] 16384; $n = 0; $texte = ''
        while ($n -lt $tampon.Length -and -not $texte.Contains("`r`n`r`n")) {
          $lu = $f.Read($tampon, $n, $tampon.Length - $n); if ($lu -le 0) { break }
          $n += $lu; $texte = [Text.Encoding]::ASCII.GetString($tampon, 0, $n)
        }
        $bonHote = $texte -match "(?im)^Host:\s*localhost:$port\s*$"
        if ($bonHote -and $texte -match '^GET / HTTP') { $etat = '200 OK'; $corps = $octets } else { $etat = '404 Not Found'; $corps = New-Object byte[] 0 }
        $tete = "HTTP/1.1 $etat`r`nContent-Type: text/html; charset=utf-8`r`nContent-Length: $($corps.Length)`r`nCache-Control: no-store`r`nX-Content-Type-Options: nosniff`r`nContent-Security-Policy: $csp`r`nConnection: close`r`n`r`n"
        $h = [Text.Encoding]::ASCII.GetBytes($tete); $f.Write($h, 0, $h.Length); if ($corps.Length) { $f.Write($corps, 0, $corps.Length) }; $f.Flush()
      } catch { } finally { $c.Close() }
    }
    if ($attente) { Start-Sleep -Milliseconds 50 }
  }
} finally { foreach ($e in $ecoutes) { $e.Stop() } }
Write-Host "  Essai termine au bout d'une heure."
exit 0
#--PARTIE--
<!DOCTYPE html>
<html lang="fr"><head><meta charset="utf-8"><title>Tessera : essai de la YubiKey</title>
<meta name="viewport" content="width=device-width, initial-scale=1">
<style>
:root{color-scheme:light dark}
body{font:16px/1.5 "Segoe UI",system-ui,sans-serif;max-width:44rem;margin:0 auto;padding:1.5rem;background:#f5f7f7;color:#1c2b2b}
h1{font-size:1.5rem;margin:0 0 .5rem}h2{font-size:1.1rem;margin:0 0 .25rem}
section{background:#fff;border:1px solid #cdd8d8;border-radius:8px;padding:1rem;margin:1rem 0}p{margin:.25rem 0 .75rem}
button{font:inherit;font-weight:600;padding:.5rem 1rem;border-radius:6px;border:1px solid #0b5a55;background:#0b5a55;color:#fff;margin:0 .5rem .5rem 0;cursor:pointer}
button:disabled{opacity:.5;cursor:default}
pre{font:14px/1.5 Consolas,monospace;white-space:pre-wrap;overflow-wrap:anywhere;margin:0}
@media(prefers-color-scheme:dark){body{background:#152020;color:#e4eded}section{background:#1e2c2c;border-color:#3c5050}}
</style></head><body>
<h1>Essai de la YubiKey à l’adresse locale</h1>
<p>Aucune donnée de Tessera n’est lue. Rien n’est effacé sur votre YubiKey.</p>
<section><h2>1. La clé sur ce poste</h2><p>Branchez la YubiKey, cliquez, puis touchez-la à chaque demande : une fois pour l’enregistrer, trois fois pour la relire.</p>
<button id="b1">Essayer la clé</button></section>
<section><h2>2. Le dossier réseau</h2><p>Choisissez un dossier du réseau où vous pouvez écrire, hors du dossier des données de Tessera. L’essai y dépose un petit fichier, « essai-yubikey-tessera.json », sans aucun secret.</p>
<button id="b2" disabled>Choisir le dossier et déposer le fichier</button></section>
<section><h2>3. La même clé sur un autre poste</h2><p>Sur un second poste, lancez ce même essai et commencez ici : choisissez le même dossier, puis touchez la clé.</p>
<button id="b3">Relire le fichier avec la clé</button><button id="b4">Effacer le fichier d’essai</button></section>
<section><h2>Résultat</h2><pre id="r" role="status" aria-live="polite"></pre><p></p><button id="b5">Copier le résultat</button></section>
<script>
'use strict';
var FICHIER = 'essai-yubikey-tessera.json', TEXTE = 'Tessera (fictif)', fiche = null, dossier = null;
var $ = function (i) { return document.getElementById(i); }, enc = new TextEncoder(), rnd = function (n) { return crypto.getRandomValues(new Uint8Array(n)); };
var b64 = function (o) { return btoa(String.fromCharCode.apply(null, new Uint8Array(o))); };
var deb = function (s) { return Uint8Array.from(atob(s), function (c) { return c.charCodeAt(0); }); };
function note(ok, t) { $('r').textContent += (ok ? 'RÉUSSI  ' : 'ÉCHEC   ') + t + '\n'; }
function info(t) { $('r').textContent += t + '\n'; }
async function secret(f) {
  var a = await navigator.credentials.get({ publicKey: { challenge: rnd(32), rpId: location.hostname, userVerification: 'discouraged',
    allowCredentials: [{ type: 'public-key', id: deb(f.id) }], extensions: { prf: { eval: { first: deb(f.selPRF) } } } } });
  var p = a.getClientExtensionResults().prf;
  if (!p || !p.results || !p.results.first) throw new Error('la clé n’a pas renvoyé son secret (fonction PRF)');
  return new Uint8Array(p.results.first);
}
async function cle(s, f) {
  var k = await crypto.subtle.importKey('raw', s, 'HKDF', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'HKDF', hash: 'SHA-256', salt: deb(f.sel), info: enc.encode('essai-yubikey') }, k, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}
async function ouvrir(f) {
  var k = await cle(await secret(f), f);
  return new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: deb(f.iv) }, k, deb(f.texte))) === TEXTE;
}
function action(id, titre, fn) {
  $(id).addEventListener('click', async function () {
    var b = $(id); b.disabled = true;
    try { await fn(); } catch (e) { note(false, titre + ' : ' + e.name + ', ' + e.message); }
    b.disabled = false;
  });
}
action('b1', 'La clé sur ce poste', async function () {
  var c = await navigator.credentials.create({ publicKey: { rp: { name: 'Tessera Santé (essai)', id: location.hostname },
    user: { id: rnd(16), name: 'essai', displayName: 'Essai (fictif)' }, challenge: rnd(32),
    pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }],
    authenticatorSelection: { authenticatorAttachment: 'cross-platform', userVerification: 'discouraged', residentKey: 'discouraged' }, extensions: { prf: {} } } });
  var x = c.getClientExtensionResults().prf;
  if (!x || x.enabled === false) throw new Error('cette clé ou ce navigateur ne prend pas en charge la fonction PRF (YubiKey 5, version 5.2 ou plus)');
  note(true, 'Clé enregistrée pour « ' + location.hostname + ' »');
  var f = { id: b64(c.rawId), selPRF: b64(rnd(32)), sel: b64(rnd(16)), iv: b64(rnd(12)) }, s = await secret(f);
  f.texte = b64(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: deb(f.iv) }, await cle(s, f), enc.encode(TEXTE)));
  note(true, 'Texte chiffré avec la clé');
  for (var i = 1; i <= 2; i++) note(await ouvrir(f), 'Texte rouvert avec la clé (' + i + ' sur 2)');
  fiche = f; $('b2').disabled = false;
});
action('b2', 'Le dossier réseau', async function () {
  dossier = await showDirectoryPicker({ mode: 'readwrite' });
  var h = await dossier.getFileHandle(FICHIER, { create: true }), w = await h.createWritable();
  await w.write(JSON.stringify(fiche)); await w.close();
  var relu = JSON.parse(await (await h.getFile()).text());
  note(relu.texte === fiche.texte, 'Fichier déposé et relu dans le dossier choisi');
});
action('b3', 'La même clé sur un autre poste', async function () {
  dossier = await showDirectoryPicker({ mode: 'readwrite' });
  var f = JSON.parse(await (await (await dossier.getFileHandle(FICHIER)).getFile()).text());
  note(await ouvrir(f), 'Fichier du dossier rouvert avec la clé' + (fiche && fiche.id === f.id ? ' (même poste)' : ' (enregistrée à une autre ouverture ou sur un autre poste)'));
});
action('b4', 'Effacer le fichier', async function () {
  dossier = dossier || await showDirectoryPicker({ mode: 'readwrite' });
  await dossier.removeEntry(FICHIER); note(true, 'Fichier d’essai effacé');
});
$('b5').addEventListener('click', async function () { try { await navigator.clipboard.writeText($('r').textContent); $('b5').textContent = 'Résultat copié'; } catch (e) { note(false, 'Copie impossible : photographiez l’écran'); } });
info('Navigateur : ' + ((navigator.userAgentData && navigator.userAgentData.brands.map(function (b) { return b.brand + ' ' + b.version; }).join(', ')) || navigator.userAgent));
note(isSecureContext && !!window.PublicKeyCredential, 'Adresse ' + location.origin + ' acceptée par le navigateur');
</script></body></html>
