# Local server for the game on Windows; started by start.bat. Uses only what ships with Windows.
param([int]$Port = 0)
$ErrorActionPreference = 'Stop'

$types = @{
  '.html' = 'text/html; charset=utf-8'
  '.js'   = 'text/javascript; charset=utf-8'
  '.glb'  = 'model/gltf-binary'
  '.mp3'  = 'audio/mpeg'
  '.m4a'  = 'audio/mp4'
  '.ogg'  = 'audio/ogg'
  '.wav'  = 'audio/wav'
}
$root = [IO.Path]::GetFullPath($PSScriptRoot).TrimEnd('\') + '\'

$ports = if ($Port) { @($Port) } else { 8080..8089 }
$listener = $null
foreach ($p in $ports) {
  $candidate = New-Object Net.HttpListener
  $candidate.Prefixes.Add("http://localhost:$p/")
  try { $candidate.Start(); $listener = $candidate; break }
  catch { Write-Host "Port $p is not available." }
}
if (-not $listener) {
  Write-Host 'Could not start. Try another port: start.bat 9000'
  exit 1
}

$url = "http://localhost:$p"
Write-Host "Sky Bridge is running at $url"
Write-Host 'Close this window to stop it.'
try { Start-Process $url } catch { Write-Host "Open $url in your browser." }

try {
  while ($true) {
    # Wait in short steps so that Ctrl+C works.
    $task = $listener.GetContextAsync()
    while (-not $task.Wait(250)) { }
    $context = $task.Result
    $response = $context.Response
    try {
      $name = [Uri]::UnescapeDataString($context.Request.RawUrl.Split('?')[0]).TrimStart('/')
      if (-not $name) { $name = 'index.html' }
      $file = [IO.Path]::GetFullPath((Join-Path $root $name))
      $type = $types[[IO.Path]::GetExtension($file)]
      # Serve only the game's own file types, and only from this folder.
      if ($name -eq 'music/tracks.json') {
        # The list of music files, made fresh on every request.
        $folder = Join-Path $root 'music'
        $tracks = @()
        if (Test-Path -LiteralPath $folder) {
          $tracks = @(Get-ChildItem -LiteralPath $folder -File | Where-Object { $_.Extension -in '.mp3', '.m4a', '.ogg', '.wav' } | ForEach-Object { [string]$_.Name })
        }
        $bytes = [Text.Encoding]::UTF8.GetBytes((ConvertTo-Json -InputObject $tracks -Compress))
        $response.ContentType = 'application/json; charset=utf-8'
        $response.Headers.Add('Cache-Control', 'no-cache')
        $response.ContentLength64 = $bytes.Length
        if ($context.Request.HttpMethod -ne 'HEAD') {
          $response.OutputStream.Write($bytes, 0, $bytes.Length)
        }
      } elseif ($type -and $file.StartsWith($root, 'OrdinalIgnoreCase') -and [IO.File]::Exists($file)) {
        $bytes = [IO.File]::ReadAllBytes($file)
        $response.ContentType = $type
        $response.Headers.Add('Cache-Control', 'no-cache')
        $response.ContentLength64 = $bytes.Length
        if ($context.Request.HttpMethod -ne 'HEAD') {
          $response.OutputStream.Write($bytes, 0, $bytes.Length)
        }
      } else {
        $response.StatusCode = 404
      }
    } catch {
      # A bad path or a closed browser tab must not stop the server.
      try { $response.StatusCode = 400 } catch { }
    } finally {
      try { $response.Close() } catch { }
    }
  }
} finally {
  $listener.Close()
}
