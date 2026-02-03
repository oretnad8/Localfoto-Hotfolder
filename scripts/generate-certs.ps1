$certParams = @{
    Subject = "CN=localhost"
    CertStoreLocation = "Cert:\CurrentUser\My"
    KeyExportPolicy = "Exportable"
    KeySpec = "KeyExchange"
    KeyUsage = "DigitalSignature", "KeyEncipherment"
    TextExtension = @("2.5.29.37={text}1.3.6.1.5.5.7.3.1")
    FriendlyName = "LocalFoto Kiosk Localhost"
}

$cert = New-SelfSignedCertificate @certParams
$pwd = ConvertTo-SecureString -String "password" -Force -AsPlainText
$destPath = Join-Path $PSScriptRoot "..\certs\cert.pfx"

# Ensure dir exists
$parentDir = Split-Path $destPath -Parent
if (!(Test-Path $parentDir)) {
    New-Item -ItemType Directory -Path $parentDir | Out-Null
}

Export-PfxCertificate -Cert $cert -FilePath $destPath -Password $pwd
Write-Host "Certificate generated at: $destPath"
