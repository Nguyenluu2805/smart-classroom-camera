# HƯỚNG DẪN VẬN HÀNH TRONG LỚP HỌC THẬT

Sản phẩm: **Camera thông minh quản lý lớp học**  
Tác giả đề tài: **Lưu Xuân Hoàng Nguyên**

---

## 1. Quy trình đạo đức & pháp lý trước khi dùng trong lớp thật

Hệ thống được thiết kế theo nguyên tắc **hỗ trợ cải thiện giảng dạy**, tuyệt đối **không nhận diện danh tính, không điểm danh bằng khuôn mặt, không lưu video/ảnh gốc và không ghi âm**.

Trước khi thử nghiệm hoặc vận hành tại lớp học thật:

1. **Xin phép nhà trường / khoa / bộ môn**
   - Nộp đề xuất mô tả rõ: mục tiêu nghiên cứu/cải thiện giảng dạy, dữ liệu gửi tới Google Gemini chỉ là khung hình tĩnh theo chu kỳ (mặc định 8 giây), không lưu trữ video gốc, không nhận diện cá nhân.
   - Đính kèm cam kết chỉ lưu các chỉ số tổng hợp (sĩ số ước lượng, % tập trung, số lượt cúi đầu/giơ tay/điện thoại/ngủ gật/nói chuyện/rời chỗ).
   - Nêu rõ hệ thống **không dùng để kỷ luật, trừ điểm hay xếp hạng sinh viên**.

2. **Thông báo minh bạch và lấy sự đồng thuận từ sinh viên**
   - Dán thông báo rõ ràng hoặc trình chiếu slide đầu giờ học.
   - Nêu rõ sinh viên có quyền đặt câu hỏi hoặc yêu cầu tạm dừng nếu không đồng ý.

### Mẫu thông báo ngắn gửi sinh viên (có thể chiếu ở slide đầu buổi)

> **Thông báo thử nghiệm công cụ hỗ trợ giảng dạy**  
> Hôm nay lớp chúng ta có sử dụng hệ thống *"Camera thông minh quản lý lớp học"* (tác giả đề tài: Lưu Xuân Hoàng Nguyên) nhằm theo dõi mức độ tập trung chung của cả lớp để giảng viên điều chỉnh nhịp giảng dạy (đặt câu hỏi, thảo luận hoặc nghỉ ngắn).  
> - Hệ thống **không** nhận diện tên hay khuôn mặt cá nhân, **không** điểm danh bằng khuôn mặt.  
> - Hệ thống **không** lưu video gốc, **không** lưu ảnh sinh viên và **không** ghi âm.  
> - Kết quả **chỉ** là chỉ số tổng hợp hỗ trợ giảng viên, **tuyệt đối không** dùng để trừ điểm hay kỷ luật.  
> - Khung hình định kỳ (8 giây/lần) được gửi tới Google Gemini AI để phân tích tức thời và tự hủy khỏi bộ nhớ ngay sau khi trả về chỉ số.

---

## 2. Thiết lập camera & thiết bị trong lớp học

- **Bắt buộc HTTPS** khi mở trên điện thoại hoặc máy tính qua mạng LAN/Internet (trình duyệt chỉ cấp quyền `getUserMedia` trên `https://` hoặc `http://localhost`).
- **Chế độ Webcam gần**: đặt trước mặt giảng viên/người thử nghiệm để kiểm tra nhận diện tư thế, cúi đầu, hướng nhìn. Mặc định mở cam trước.
- **Chế độ Camera toàn lớp**:
  - Đặt điện thoại hoặc webcam góc rộng trên giá đỡ (tripod) ở **góc trước-trái hoặc góc trước-phải** phòng học (tầm cao 1,8m – 2,2m) để nhìn rõ mặt và tay sinh viên hướng về bảng, **hoặc** đặt cam sau điện thoại ở cuối lớp nếu muốn quan sát tổng thể hành vi.
  - Tránh hướng thẳng camera vào cửa sổ có ánh sáng mạnh (ngược sáng).
  - Bật chế độ **Không làm phiền** trên điện thoại và cắm sạc dự phòng nếu đo cả buổi (90–120 phút).

---

## 3. Quản lý chi phí Gemini API & chu kỳ phân tích

- Chu kỳ mặc định: **8 giây / khung hình** (~450 lượt gọi/giờ).
- Với buổi học 90 phút:
  - 8 giây/lần: ~675 lượt gọi.
  - 15 giây/lần: ~360 lượt gọi (khuyên dùng cho tiết lý thuyết dài để tiết kiệm quota).
  - 30 giây/lần: ~180 lượt gọi.
- Khi hết quota (HTTP 429), sai API key (401/403) hoặc mất mạng: hệ thống **tự động tạm dừng** và báo lỗi rõ ràng, không gọi lặp gây tốn chi phí.

---

## 4. Triển khai bản chính thức nhiều người dùng (HTTPS)

1. Tạo file `.env.local` từ `.env.example` và điền đầy đủ:
   - `GEMINI_API_KEY`: API key chính thức phía máy chủ (không lộ ra frontend).
   - `SESSION_SECRET`: chuỗi ngẫu nhiên dài ít nhất 32 ký tự.
   - `ADMIN_PASSWORD` & `LECTURER_PASSWORD`: đổi khỏi mật khẩu mặc định trước khi chạy thật.
2. Build và chạy ứng dụng Next.js:
   ```bash
   npm install
   npm run build
   npm run start
   ```
3. Đặt Caddy (`deploy/Caddyfile`) hoặc Nginx (`deploy/nginx.conf`) phía trước cổng `3000` để cấp HTTPS hợp lệ và bổ sung header `Permissions-Policy: camera=(self), microphone=()`.
4. Sao lưu định kỳ file `data/classroom.db` (chỉ chứa tài khoản, phiên học, chỉ số tổng hợp và đối chiếu thủ công — không có ảnh/video).

---

## 5. Xử lý sự cố thường gặp

| Hiện tượng | Nguyên nhân thường gặp | Cách xử lý |
|---|---|---|
| Trình duyệt không cho bật camera | Mở bằng `http://` trên IP LAN hoặc đã chặn quyền | Mở qua HTTPS hoặc cấp lại quyền camera ở biểu tượng ổ khóa trên thanh địa chỉ |
| Báo lỗi API key không hợp lệ | Nhập sai key hoặc key bị thu hồi | Kiểm tra lại trong Google AI Studio, bấm nút **Kiểm tra** trước khi lưu |
| Báo chạm giới hạn quota (429) | Vượt RPM/RPD của gói Gemini hiện tại | Tăng chu kỳ lên 15–30s, đổi sang `gemini-2.5-flash-lite` hoặc nâng quota |
| Khung bao lệch hoặc đếm thiếu | Ngược sáng, phòng quá tối hoặc học sinh ngồi khuất | Điều chỉnh góc đặt camera cao hơn, bật thêm đèn lớp, dùng chế độ **Camera toàn lớp** |
| Kết quả khác quan sát thật | Giới hạn nhận diện ảnh tĩnh từ xa | Dùng tab **Đối chiếu** trong mục **Thêm** để ghi nhận độ lệch MAE và hiệu chỉnh góc quay |

---

## 6. Giới hạn hiện tại của hệ thống

- Phân tích dựa trên từng khung hình tĩnh (snapshot) gửi theo chu kỳ nên không đo được hành vi chuyển động liên tục giữa hai lần quét.
- Ở phòng học lớn (> 40 sinh viên) hoặc ngồi sát nhau, độ chính xác nhận diện điện thoại/nói chuyện riêng ở hàng ghế cuối sẽ giảm.
- Cần kết nối Internet ổn định để gọi Google Gemini API.
- Bản `node:sqlite` sử dụng module SQLite tích hợp sẵn trong Node.js 24 (đã có cảnh báo experimental nhẹ từ Node runtime; có thể chuyển sang PostgreSQL khi mở rộng quy mô toàn trường).
