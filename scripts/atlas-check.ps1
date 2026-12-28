param(
  [string]$Cluster = 'psico.pearx7o.mongodb.net',
  [string]$User = 'tomiidev',
  [string]$Database = 'pulso_piloto'
)
$ErrorActionPreference = 'Stop'
if ($Cluster -notmatch '^[a-z0-9-]+\.[a-z0-9-]+\.mongodb\.net$' -or $Database -notmatch '^[a-zA-Z0-9_-]+$') {
  throw 'Revisá el nombre del clúster y la base.'
}
Push-Location -LiteralPath (Split-Path -Parent $PSScriptRoot)
try {
  if (Test-Path -LiteralPath '.env.local') {
    throw 'Ya existe .env.local. Se conserva el archivo sin cambios.'
  }
  $password = Read-Host "Contraseña de Atlas para $User" -AsSecureString
  if (!$password.Length) { throw 'Falta la contraseña.' }
  $credential = [pscredential]::new($User, $password)
  $encoded = [uri]::EscapeDataString($credential.GetNetworkCredential().Password)
  $uri = 'mongodb+srv://' + [uri]::EscapeDataString($User) + ':' + $encoded + '@' + $Cluster + '/?retryWrites=true&w=majority'
  @{uri=$uri; db=$Database} | ConvertTo-Json -Compress | node ./scripts/atlas-check.mjs
  if ($LASTEXITCODE -ne 0) { throw 'No se completó la configuración.' }
} finally {
  if ($password) { $password.Dispose() }
  Pop-Location
}
