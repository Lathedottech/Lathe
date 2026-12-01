# Creates a demo run of specs/support-desk-knowledge-base/spec.json with the labeled fault drop-tenant-filter.
# Needs the Engine running (start-engine.ps1) and LATHE_DEMO_PASSWORD (printed once by setup.ps1).
$ErrorActionPreference = 'Stop'
$repo = (Resolve-Path (Join-Path $PSScriptRoot '..\..\..\..')).Path
$engine = 'http://127.0.0.1:4000'
$origin = 'http://localhost:3000'   # the Engine's public origin (CSRF check)
$workspace = 'http://localhost:3000'

if (-not $env:LATHE_DEMO_PASSWORD) {
  $secure = Read-Host 'LATHE_DEMO_PASSWORD' -AsSecureString
  $env:LATHE_DEMO_PASSWORD = [System.Net.NetworkCredential]::new('', $secure).Password
}

# The session cookie is `Secure`, so PowerShell's cookie jar drops it over http. Keep it by hand.
function New-Session([string]$email) {
  $body = @{ email = $email; password = $env:LATHE_DEMO_PASSWORD } | ConvertTo-Json
  $response = Invoke-WebRequest -Method Post -Uri "$engine/auth/sign-in/email" -UseBasicParsing `
    -ContentType 'application/json' -Headers @{ Origin = $origin } -Body $body
  $cookie = @($response.Headers['Set-Cookie']) | Where-Object { $_ -match 'session_token=' } | Select-Object -First 1
  if (-not $cookie) { throw "sign-in as $email returned no session cookie" }
  $pair = ($cookie -split ';')[0]
  # The session needs an active org before any org-scoped route answers.
  $me = Invoke-RestMethod -Uri "$engine/v1/me" -Headers @{ Origin = $origin; Cookie = $pair }
  $membership = @($me.memberships)[0]
  if (-not $membership) { throw "$email has no membership" }
  Invoke-RestMethod -Method Post -Uri "$engine/v1/session/active-org" -ContentType 'application/json' `
    -Headers @{ Origin = $origin; Cookie = $pair } -Body (@{ membershipId = $membership.membershipId } | ConvertTo-Json) | Out-Null
  return $pair
}
function Invoke-Engine([string]$cookie, [string]$method, [string]$path, $body = $null) {
  $params = @{ Method = $method; Uri = "$engine$path"; Headers = @{ Origin = $origin; Cookie = $cookie } }
  if ($null -ne $body) { $params.ContentType = 'application/json'; $params.Body = ($body | ConvertTo-Json -Depth 5) }
  return Invoke-RestMethod @params
}
$specText = Get-Content (Join-Path $repo 'specs\support-desk-knowledge-base\spec.json') -Raw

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
