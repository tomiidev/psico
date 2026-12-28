param([string]$Directory = (Join-Path $HOME ".pulso"))
$ErrorActionPreference = "Stop"
if ($PSVersionTable.PSVersion.Major -lt 7) { throw "Se requiere PowerShell 7.3 o posterior." }
$null = New-Item -Path $Directory -ItemType Directory -Force
$keyPath = Join-Path $Directory "localhost.key"
$certPath = Join-Path $Directory "localhost.crt"
if ((Test-Path -LiteralPath $keyPath) -or (Test-Path -LiteralPath $certPath)) {
    throw "Ya existe un certificado o una clave. No se sobrescribieron."
}
$rsa = [System.Security.Cryptography.RSA]::Create(3072)
try {
    $request = [System.Security.Cryptography.X509Certificates.CertificateRequest]::new(
        "CN=localhost", $rsa, [System.Security.Cryptography.HashAlgorithmName]::SHA256,
        [System.Security.Cryptography.RSASignaturePadding]::Pkcs1)
    $san = [System.Security.Cryptography.X509Certificates.SubjectAlternativeNameBuilder]::new()
    $san.AddDnsName("localhost")
    $san.AddIpAddress([System.Net.IPAddress]::Loopback)
    $request.CertificateExtensions.Add($san.Build())
    $now = [DateTimeOffset]::UtcNow
    $cert = $request.CreateSelfSigned($now.AddMinutes(-5), $now.AddDays(90))
    try {
        [System.IO.File]::WriteAllText($keyPath, $rsa.ExportPkcs8PrivateKeyPem())
        [System.IO.File]::WriteAllText($certPath, $cert.ExportCertificatePem())
        Write-Output "Certificado local de prueba creado. No se modificó la confianza del sistema."
    } finally { $cert.Dispose() }
} finally { $rsa.Dispose() }
