# Creates a demo run of specs/support-desk-knowledge-base/spec.json with the labeled fault drop-tenant-filter.
# Needs the Engine running (start-engine.ps1) and LATHE_DEMO_PASSWORD (printed once by setup.ps1).
$ErrorActionPreference = 'Stop'
$repo = (Resolve-Path (Join-Path $PSScriptRoot '..\..\..\..')).Path
$engine = 'http://localhost:3000'   # through the Workspace proxy, like the browser
$origin = 'http://localhost:3000'   # the Engine's public origin (CSRF check)
$workspace = 'http://localhost:3000'

if (-not $env:LATHE_DEMO_PASSWORD) {
  $secure = Read-Host 'LATHE_DEMO_PASSWORD' -AsSecureString
  $env:LATHE_DEMO_PASSWORD = [System.Net.NetworkCredential]::new('', $secure).Password
}

# Windows PowerShell 5.1 silently drops a `Cookie` passed through -Headers (HttpWebRequest replaces it
# with the session's CookieContainer), and its cookie jar refuses `Secure` cookies over http. So parse
# every Set-Cookie from sign-in and put each name=value pair, unmodified, into a WebRequestSession as a
# non-Secure cookie for this host. Works on PowerShell 5.1 and 7.
function Get-SetCookiePairs($response) {
  $raw = @($response.BaseResponse.Headers.GetValues('Set-Cookie')) -join ', '
  # 5.1 joins repeated headers with commas; split only where a new `name=` starts (not inside Expires dates).
  $raw -split ',\s*(?=[^;,=\s]+=)' | ForEach-Object { ($_ -split ';')[0].Trim() } | Where-Object { $_ -match '^[^=]+=' }
}
function New-Session([string]$email) {
  $body = @{ email = $email; password = $env:LATHE_DEMO_PASSWORD } | ConvertTo-Json
  $response = Invoke-WebRequest -Method Post -Uri "$engine/auth/sign-in/email" -UseBasicParsing `
    -ContentType 'application/json' -Headers @{ Origin = $origin } -Body $body
  $pairs = @(Get-SetCookiePairs $response)
  if (-not ($pairs | Where-Object { $_ -match '^(__Secure-)?lathe\.session_token=' })) { throw "sign-in as $email returned no session cookie" }
  $session = New-Object Microsoft.PowerShell.Commands.WebRequestSession
  $hostName = ([Uri]$engine).Host
  foreach ($p in $pairs) {
    $i = $p.IndexOf('=')
    $session.Cookies.Add((New-Object System.Net.Cookie($p.Substring(0, $i), $p.Substring($i + 1), '/', $hostName)))
  }
  # The session needs an active org before any org-scoped route answers.
  $me = Invoke-RestMethod -Uri "$engine/v1/me" -Headers @{ Origin = $origin } -WebSession $session
  $membership = @($me.memberships)[0]
  if (-not $membership) { throw "$email has no membership" }
  Invoke-RestMethod -Method Post -Uri "$engine/v1/session/active-org" -ContentType 'application/json' `
    -Headers @{ Origin = $origin } -WebSession $session -Body (@{ membershipId = $membership.membershipId } | ConvertTo-Json) | Out-Null
  return $session
}
function Invoke-Engine($session, [string]$method, [string]$path, $body = $null) {
  $params = @{ Method = $method; Uri = "$engine$path"; Headers = @{ Origin = $origin }; WebSession = $session }
  if ($null -ne $body) { $params.ContentType = 'application/json'; $params.Body = ($body | ConvertTo-Json -Depth 5) }
  Write-Host "step: $method $path"
  try { return Invoke-RestMethod @params }
  catch {
    $status = $null; $text = $null
    if ($_.Exception.Response) {
      $status = [int]$_.Exception.Response.StatusCode
      try { $text = (New-Object System.IO.StreamReader($_.Exception.Response.GetResponseStream())).ReadToEnd() } catch { $text = $_.ErrorDetails.Message }
    }
    if (-not $text -and $_.ErrorDetails) { $text = $_.ErrorDetails.Message }
    Write-Host "FAILED $method $path status=$status body=$text"
    throw
  }
}
# ReadAllText returns a plain string. Get-Content -Raw adds NoteProperties that Windows PowerShell 5.1 ConvertTo-Json serializes (3.8 MB body).
$specText = [System.IO.File]::ReadAllText((Join-Path $repo 'specs\support-desk-knowledge-base\spec.json'))

$submitter = New-Session 'submitter@demo.test'
$approver = New-Session 'plan-approver@demo.test'

$projects = Invoke-Engine $submitter 'Get' '/v1/projects'
$project = $projects.items | Where-Object { $_.slug -eq 'support-desk' } | Select-Object -First 1
if (-not $project) { throw 'project support-desk not found: run setup.ps1' }

$spec = Invoke-Engine $submitter 'Post' "/v1/projects/$($project.id)/specs" @{ title = 'Support Desk Knowledge Base'; body = $specText }
# A second person approves the spec (separation of duties).
$spec = Invoke-Engine $approver 'Post' "/v1/specs/$($spec.id)/decision" @{ decision = 'approved'; contentSha256 = $spec.contentSha256 }

$run = Invoke-Engine $submitter 'Post' "/v1/projects/$($project.id)/runs" @{ specId = $spec.id; demo = $true; faultInjection = 'drop-tenant-filter' }
Write-Host "Run $($run.id) created (state $($run.state), fault drop-tenant-filter, injected by Lathe)."
Write-Host "Run URL: $workspace/runs/$($run.id)"
