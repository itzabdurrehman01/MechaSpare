# Makes the key that signs the MechaSpare Android app, once.
# The key and password stay on this computer; GitHub gets a copy as encrypted secrets.
$ErrorActionPreference = 'Stop'
$repo = 'itzabdurrehman01/MechaSpare'
$folder = Join-Path ([Environment]::GetFolderPath('MyDocuments')) 'MechaSpare signing key'
$key = Join-Path $folder 'mechaspare.p12'
$passwordFile = Join-Path $folder 'password.txt'

$openssl = @("$env:ProgramFiles\Git\usr\bin\openssl.exe", "$env:ProgramFiles\Git\mingw64\bin\openssl.exe", "$env:ProgramFiles\Git\ucrt64\bin\openssl.exe") | Where-Object { Test-Path $_ } | Select-Object -First 1
if (-not $openssl) { $found = Get-Command openssl -ErrorAction SilentlyContinue; if ($found) { $openssl = $found.Source } }
if (-not $openssl) { throw 'OpenSSL was not found. Install Git for Windows first.' }
if (-not (Get-Command gh -ErrorAction SilentlyContinue)) { throw 'The GitHub CLI (gh) was not found.' }

if (Test-Path $key) {
  # Never replace a key: phones would refuse updates signed with a new one.
  Write-Host 'You already have a key. Using that one.'
} else {
  New-Item -ItemType Directory -Force $folder | Out-Null
  $bytes = New-Object byte[] 24
  $rng = [Security.Cryptography.RandomNumberGenerator]::Create()
  $rng.GetBytes($bytes)
  $password = -join ($bytes | ForEach-Object { $_.ToString('x2') })
  [IO.File]::WriteAllText($passwordFile, $password)
  $pem = Join-Path $folder 'temporary.pem'
  $crt = Join-Path $folder 'temporary.crt'
  try {
    # OpenSSL writes progress to the error stream, which is not a failure.
    $ErrorActionPreference = 'Continue'
    & $openssl req -x509 -newkey rsa:4096 -sha256 -days 10950 -nodes -keyout $pem -out $crt -subj '/CN=MechaSpare/C=PK' 2>$null
    if ($LASTEXITCODE -ne 0) { throw 'Could not make the key.' }
    & $openssl pkcs12 -export -name mechaspare -inkey $pem -in $crt -out $key -passout "file:$passwordFile" 2>$null
    if ($LASTEXITCODE -ne 0) { throw 'Could not save the key.' }
  } finally {
    Remove-Item $pem, $crt -Force -ErrorAction SilentlyContinue
    $ErrorActionPreference = 'Stop'
  }
}

# Sent from files, not through a PowerShell pipe, which can add a hidden character.
function Send-Secret($name, $file) {
  $p = Start-Process gh -ArgumentList 'secret', 'set', $name, '--repo', $repo -RedirectStandardInput $file -NoNewWindow -Wait -PassThru
  if ($p.ExitCode -ne 0) { throw "GitHub did not accept $name. Run ""gh auth login"" and try again." }
}
$encoded = Join-Path $folder 'temporary.b64'
try {
  [IO.File]::WriteAllText($encoded, [Convert]::ToBase64String([IO.File]::ReadAllBytes($key)))
  Send-Secret 'ANDROID_KEYSTORE_BASE64' $encoded
  Send-Secret 'ANDROID_KEYSTORE_PASSWORD' $passwordFile
} finally {
  Remove-Item $encoded -Force -ErrorAction SilentlyContinue
}

Write-Host ''
Write-Host "Done. Your key is in: $folder"
Write-Host 'Copy that folder to a USB drive and never share it.'
