# Camera thông minh quản lý lớp học

Tác giả đề tài: **Lưu Xuân Hoàng Nguyên**

Hệ thống web hỗ trợ giảng viên theo dõi mức độ tập trung và tương tác trong lớp học theo thời gian thực bằng **camera thật** và **Google Gemini API** (không dùng MediaPipe trong luồng chính, không dùng số liệu giả làm số liệu thật).

## Nguyên tắc bắt buộc
- **Không nhận diện danh tính**, không điểm danh bằng khuôn mặt.
- **Không lưu video gốc, không ghi âm, không lưu ảnh sinh viên.**
- Chỉ phân tích khi người dùng chủ động bật camera và tích đồng ý gửi khung hình tới Google Gemini.
- **Không dùng để kỷ luật, trừ điểm hay xếp hạng sinh viên** — chỉ hỗ trợ cải thiện giảng dạy.
- Bản cá nhân: Gemini API key chỉ lưu trong trình duyệt (`localStorage`), không gửi lên máy chủ.
- Bản máy chủ: Gemini API key nằm trong biến môi trường `GEMINI_API_KEY` phía backend, có đăng nhập và phân quyền `admin` / `lecturer`.

## Chạy cục bộ (Local)

Yêu cầu: **Node.js 22+** (khuyên dùng Node 24 để chạy sẵn `node:sqlite`).

```bash
npm install
npm run dev
```

Mở trình duyệt Chrome tại `http://localhost:3000`.

### Kiểm thử tự động
```bash
# Kiểm thử bộ phân tích JSON, chuẩn hóa tọa độ 0-1 / 0-1000 và phân loại lỗi Gemini
npm run test:unit

# Kiểm thử backend SQLite, đăng nhập, phân quyền RBAC và API (cần server đang chạy ở cổng 3000)
npm run test:api
```

### Build bản chính thức
```bash
cp .env.example .env.local
# Điền GEMINI_API_KEY, SESSION_SECRET và đổi mật khẩu mặc định trong .env.local
npm run build
npm run start
```

### Tài khoản mặc định (môi trường phát triển)
- Quản trị viên: `admin` / `admin123` (trang `/admin`)
- Giảng viên: `giangvien` / `giangvien123`

> **Lưu ý bảo mật:** Luôn đổi mật khẩu mặc định và đặt `SESSION_SECRET` ngẫu nhiên trước khi triển khai thật.

## Mở qua HTTPS bằng ngrok (dùng camera trên điện thoại)

Trình duyệt điện thoại chỉ cấp quyền camera (`getUserMedia`) qua **HTTPS**. Bạn có thể mở nhanh bằng ngrok trong 3 bước:

1. Đăng ký tài khoản ngrok miễn phí, lấy authtoken tại `https://dashboard.ngrok.com/get-started/your-authtoken` và chạy **một lần**:
   ```powershell
   ngrok config add-authtoken <TOKEN_CUA_BAN>
   ```
2. Đảm bảo ứng dụng đang chạy ở cổng `3000`:
   ```powershell
   npm run start   # hoặc: npm run dev
   ```
3. Mở thêm một cửa sổ terminal và chạy:
   ```powershell
   npm run ngrok
   ```
   Mở đường link `https://xxxx.ngrok-free.app` in trên màn hình bằng Chrome trên điện thoại để bật camera trước/sau.

*(File cấu hình mẫu: [deploy/ngrok.yml](deploy/ngrok.yml), script khởi chạy: [scripts/start-ngrok.ps1](scripts/start-ngrok.ps1). Không bao giờ commit authtoken vào repo.)*

## Bản đóng gói một file HTML (Bản cá nhân)
Mở trực tiếp file `standalone/camera-thong-minh.html` bằng Chrome trên máy tính (chỉ hỗ trợ camera trên `localhost`/HTTPS hoặc dùng chế độ tải file ảnh/video lên để phân tích). File không cần cài đặt Node hay build lại.

## Nguồn và giấy phép video demo mẫu
Hai file trong `public/demo/`:
- `lop-tap-trung.mp4`
- `lop-co-vi-pham.mp4`

Được tạo tổng hợp bằng AI cho đề tài (không chứa hình ảnh/danh tính sinh viên thật), giấy phép **CC0 / Nội bộ đề tài**. Khi bấm **Demo**, hệ thống vẫn gửi khung hình thật từ video mẫu tới Gemini để phân tích, không dùng số liệu dựng sẵn.

## Tài liệu vận hành lớp thật & HTTPS
Xem chi tiết tại [docs/HUONG-DAN-VAN-HANH.md](docs/HUONG-DAN-VAN-HANH.md) và cấu hình reverse proxy HTTPS trong thư mục `deploy/` (`Caddyfile`, `nginx.conf`).
