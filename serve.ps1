# MisJudge local static server - Windows zero-dependency (built-in PowerShell)
# Serves game\dist over http://localhost so the bundled game can be played
# without installing Node.js or Python.

$ErrorActionPreference = 'Stop'

# Locate the built game folder (this script sits next to the "game" folder)
$root = Join-Path $PSScriptRoot 'game\dist'
if (-not (Test-Path $root)) {
    Write-Host ""
    Write-Host "[ERROR] Game folder not found: $root" -ForegroundColor Red
    Write-Host "Make sure this script stays next to the 'game' folder."
    Read-Host "Press Enter to exit"
    exit 1
}
$rootFull = [System.IO.Path]::GetFullPath($root)

# Content-Type map. .js MUST be text/javascript or browsers reject ES modules.
$mime = @{
    '.html'='text/html; charset=utf-8'; '.htm'='text/html; charset=utf-8'
    '.js'='text/javascript'; '.mjs'='text/javascript'; '.css'='text/css'
    '.json'='application/json'; '.svg'='image/svg+xml'; '.ico'='image/x-icon'
    '.png'='image/png'; '.jpg'='image/jpeg'; '.jpeg'='image/jpeg'
    '.gif'='image/gif'; '.webp'='image/webp'
    '.mp3'='audio/mpeg'; '.ogg'='audio/ogg'; '.wav'='audio/wav'
    '.ttf'='font/ttf'; '.woff'='font/woff'; '.woff2'='font/woff2'
    '.txt'='text/plain; charset=utf-8'; '.map'='application/json'
}

# Find a free port starting at 5173
$listener = $null
$port = 0
for ($p = 5173; $p -lt 5273; $p++) {
    $try = New-Object System.Net.HttpListener
    $try.Prefixes.Add("http://localhost:$p/")
    try { $try.Start(); $listener = $try; $port = $p; break }
    catch { $try.Close() }
}
if (-not $listener) {
    Write-Host "[ERROR] Could not start server - all ports 5173-5272 are busy." -ForegroundColor Red
    Read-Host "Press Enter to exit"
    exit 1
}

$url = "http://localhost:$port/"
Write-Host ""
Write-Host "  ============================================"
Write-Host "    MisJudge server is running" -ForegroundColor Green
Write-Host "    Open: $url"
Write-Host "    To quit: close this window or press Ctrl+C"
Write-Host "  ============================================"
Write-Host ""

# Open the browser AFTER the server is listening (fixes 'cannot connect')
Start-Process $url

# Request loop
try {
    while ($listener.IsListening) {
        $ctx = $listener.GetContext()
        $req = $ctx.Request
        $res = $ctx.Response
        try {
            $rel = [System.Uri]::UnescapeDataString($req.Url.AbsolutePath)
            if ([string]::IsNullOrEmpty($rel) -or $rel -eq '/') { $rel = '/index.html' }
            $rel  = $rel.TrimStart('/').Replace('/', '\')
            $path = [System.IO.Path]::GetFullPath((Join-Path $root $rel))

            # Block path traversal outside the dist folder
            if (-not $path.StartsWith($rootFull, [System.StringComparison]::OrdinalIgnoreCase)) {
                $res.StatusCode = 403
            }
            elseif (Test-Path $path -PathType Leaf) {
                $bytes = [System.IO.File]::ReadAllBytes($path)
                $ext = [System.IO.Path]::GetExtension($path).ToLower()
                $ct = $mime[$ext]; if (-not $ct) { $ct = 'application/octet-stream' }
                $res.ContentType = $ct
                $res.ContentLength64 = $bytes.Length
                $res.OutputStream.Write($bytes, 0, $bytes.Length)
            }
            else {
                $res.StatusCode = 404
                $msg = [System.Text.Encoding]::UTF8.GetBytes("404 Not Found: $rel")
                $res.OutputStream.Write($msg, 0, $msg.Length)
            }
        }
        catch {
            try { $res.StatusCode = 500 } catch {}
        }
        finally {
            try { $res.OutputStream.Close() } catch {}
        }
    }
}
finally {
    $listener.Stop()
}
