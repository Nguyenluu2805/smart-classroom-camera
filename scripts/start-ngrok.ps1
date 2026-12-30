param(
  [int]$Port = 3000
)

# Refresh PATH from Machine + User registry so freshly installed ngrok is found
$machinePath = [System.Environment]::GetEnvironmentVariable("Path", "Machine")
$userPath = [System.Environment]::GetEnvironmentVariable("Path", "User")
$env:Path = "$machinePath;$userPath"

$ngrokCmd = Get-Command ngrok -ErrorAction SilentlyContinue
if (-not $ngrokCmd) {
  Write-Host "Chưa tìm thấy ngrok CLI. Hãy cài đặt bằng lệnh:" -ForegroundColor Yellow
  Write-Host "  winget install --id Ngrok.Ngrok -e" -ForegroundColor Cyan
  exit 1
}

# Check if local Next.js server is already running
$serverOk = $false
try {
  $res = Invoke-WebRequest -Uri "http://127.0.0.1:$Port" -Method HEAD -TimeoutSec 3 -ErrorAction Stop
  if ($res.StatusCode -ge 200 -and $res.StatusCode -lt 500) { $serverOk = $true }
} catch {
  # HEAD may return 404/405 in some setups; still means port is listening
  if ($_.Exception.Response) { $serverOk = $true }
}

if (-not $serverOk) {
  Write-Host "Cảnh báo: Chưa thấy server chạy trên http://127.0.0.1:$Port" -ForegroundColor Yellow
  Write-Host "Hãy mở một cửa sổ terminal khác và chạy: npm run start  (hoặc npm run dev)" -ForegroundColor Cyan
  Write-Host ""
}

# Check ngrok config file for authtoken
$cfgPath = Join-Path $env:LOCALAPPDATA "ngrok\ngrok.yml"
if (-not (Test-Path $cfgPath)) {
  Write-Host "Bạn chưa cấu hình authtoken cho ngrok!" -ForegroundColor Yellow
  Write-Host "1) Lấy token tại: https://dashboard.ngrok.com/get-started/your-authtoken" -ForegroundColor Cyan
  Write-Host "2) Chạy lệnh:     ngrok config add-authtoken <TOKEN_CUA_BAN>" -ForegroundColor Cyan
  Write-Host "3) Sau đó chạy:   npm run ngrok" -ForegroundColor Cyan
  Write-Host ""
  exit 1
}

$cfgContent = Get-Content -Path $cfgPath -Raw -ErrorAction SilentlyContinue
if ($cfgContent -notmatch "authtoken\s*:") {
  Write-Host "File cấu hình ngrok chưa có authtoken!" -ForegroundColor Yellow
  Write-Host "1) Lấy token tại: https://dashboard.ngrok.com/get-started/your-authtoken" -ForegroundColor Cyan
  Write-Host "2) Chạy lệnh:     ngrok config add-authtoken <TOKEN_CUA_BAN>" -ForegroundColor Cyan
  Write-Host ""
  exit 1
}

Write-Host "Đang mở HTTPS tunnel qua ngrok cho http://127.0.0.1:$Port ..." -ForegroundColor Green
Write-Host "Mở URL https://xxxx.ngrok-free.app trên điện thoại để dùng camera thật (cam trước/sau)." -ForegroundColor Gray
Write-Host ""
& ngrok http $Port --host-header=rewrite
