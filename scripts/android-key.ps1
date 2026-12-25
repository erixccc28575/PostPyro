# Vytvorí podpisový kľúč pre Android a pomôže ho vložiť do GitHub Secrets.
# Nič neodosiela: kľúč aj heslo zostanú v priečinku Dokumenty\PostPyro-kluc.
& {
  $ErrorActionPreference = 'Stop'
  $dir = if ($env:PP_KEY_DIR) { $env:PP_KEY_DIR } else { Join-Path ([Environment]::GetFolderPath('MyDocuments')) 'PostPyro-kluc' }
  $pfx = Join-Path $dir 'postpyro.pfx'
  $txt = Join-Path $dir 'heslo.txt'

  if ((Test-Path $pfx) -and (Test-Path $txt)) {
    Write-Host 'Kľúč už existuje, použijem ho.' -ForegroundColor Yellow
  } elseif ((Test-Path $pfx) -or (Test-Path $txt)) {
    throw "V priečinku $dir je len časť kľúča. Nič som nezmenil."
  } else {
    New-Item -ItemType Directory -Force $dir | Out-Null
    $bytes = New-Object byte[] 24
    $rng = [Security.Cryptography.RandomNumberGenerator]::Create(); $rng.GetBytes($bytes); $rng.Dispose()
    $password = ([BitConverter]::ToString($bytes) -replace '-', '').ToLower()
    $cert = New-SelfSignedCertificate -Type Custom -Subject 'CN=PostPyro' -FriendlyName 'postpyro' -KeyAlgorithm RSA -KeyLength 4096 `
      -HashAlgorithm SHA256 -KeyUsage DigitalSignature -KeyExportPolicy Exportable -NotAfter (Get-Date).AddYears(30) -CertStoreLocation 'Cert:\CurrentUser\My'
    try {
      $secure = ConvertTo-SecureString $password -AsPlainText -Force
      Export-PfxCertificate -Cert $cert -FilePath $pfx -Password $secure -ChainOption EndEntityCertOnly | Out-Null
      [IO.File]::WriteAllText($txt, $password)
    } finally { Remove-Item "Cert:\CurrentUser\My\$($cert.Thumbprint)" -DeleteKey }
    Write-Host 'Kľúč je vytvorený.' -ForegroundColor Green
  }

  if ($env:PP_KEY_DIR) { return }
  Start-Process 'https://github.com/erixccc28575/PostPyro/settings/secrets/actions/new'
  Set-Clipboard 'ANDROID_KEYSTORE_PASSWORD'
  Read-Host "`n1/4  V schránke je NÁZOV prvého tajomstva. Vložte ho do poľa Name (Ctrl+V) a potom tu stlačte Enter"
  Set-Clipboard ([IO.File]::ReadAllText($txt))
  Read-Host '2/4  Teraz je v schránke HODNOTA. Vložte ju do poľa Secret, kliknite na Add secret a stlačte tu Enter'
  Start-Process 'https://github.com/erixccc28575/PostPyro/settings/secrets/actions/new'
  Set-Clipboard 'ANDROID_KEYSTORE_BASE64'
  Read-Host '3/4  V schránke je NÁZOV druhého tajomstva. Vložte ho do poľa Name a stlačte tu Enter'
  Set-Clipboard ([Convert]::ToBase64String([IO.File]::ReadAllBytes($pfx)))
  Read-Host '4/4  Teraz je v schránke HODNOTA (dlhý text). Vložte ju do poľa Secret, kliknite na Add secret a stlačte tu Enter'
  Set-Clipboard ' '
  Write-Host "`nHotovo. Priečinok $dir si zálohujte a nikomu ho neposielajte." -ForegroundColor Green
  Start-Process $dir
}
