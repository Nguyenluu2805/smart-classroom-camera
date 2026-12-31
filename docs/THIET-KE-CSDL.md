# Thiết kế Cơ sở dữ liệu — Camera thông minh quản lý lớp học

Tác giả đề tài: **Lưu Xuân Hoàng Nguyên**  
Tệp DDL chuẩn: [db/schema.sql](file:///d:/AI_camera/db/schema.sql)

## 1. Nguyên tắc thiết kế (Privacy by Design)
- **Không lưu video gốc, không lưu ảnh khuôn mặt, không ghi âm.**
- **Không lưu Gemini API key cá nhân của người dùng trên máy chủ.**
- Mỗi lần giảng viên mở hệ thống đo lớp học được tách thành một **buổi học (`class_sessions`)** gắn rõ **Ngày học (`session_date`)**, **Ca học (`shift_code`: CA1–CA5)**, **Lớp**, **Môn học** và **Phòng học**.
- Trên `class_sessions` có sẵn các trường thống kê tổng hợp (rollup) để tra cứu lịch sử nhanh mà không cần quét toàn bộ bảng `session_metric_points`.

## 2. Sơ đồ quan hệ thực thể (ERD)

```mermaid
erDiagram
    users ||--o{ classes : "giảng dạy"
    users ||--o{ class_sessions : "tạo buổi học"
    class_shifts ||--o{ class_sessions : "thuộc ca"
    classes ||--o{ class_sessions : "có các buổi"
    class_sessions ||--o{ session_metric_points : "ghi chỉ số định kỳ"
    class_sessions ||--o{ session_manual_checks : "đối chiếu thủ công"

    users {
        int id PK
        string username UK
        string display_name
        string role
        string password_hash
        timestamp created_at
    }

    class_shifts {
        string code PK "CA1..CA5"
        string name
        string start_time
        string end_time
        int sort_order
    }

    classes {
        string id PK
        string class_code UK
        string class_name
        string subject_name
        string room_name
        int lecturer_id FK
        timestamp created_at
    }

    class_sessions {
        string id PK
        string class_id FK
        int user_id FK
        string shift_code FK
        string session_date "YYYY-MM-DD"
        string class_name
        string subject_name
        string room_name
        string mode "near | wide"
        string source
        timestamp started_at
        timestamp ended_at
        string status "active | ended"
        int avg_focus_percent
        int avg_facing_board_percent
        int max_present_count
        int total_violations
        int sample_count
    }

    session_metric_points {
        string id PK
        string session_id FK
        timestamp timestamp
        int present_count
        int focus_percent
        int facing_board_percent
        int head_down_count
        int hand_raise_count
        int phone_count
        int sleeping_count
        int talking_count
        int leaving_seat_count
        text summary
        text suggestion
    }

    session_manual_checks {
        string id PK
        string session_id FK
        timestamp timestamp
        jsonb manual_json
        jsonb ai_json
        int abs_error_present
        int abs_error_focus
        int abs_error_violations
        text note
    }
```

## 3. Khung giờ ca học mặc định (`class_shifts`)

| Mã ca | Tên hiển thị | Giờ bắt đầu | Giờ kết thúc |
|---|---|---|---|
| `CA1` | Ca 1 | 07:00 | 09:30 |
| `CA2` | Ca 2 | 09:40 | 12:10 |
| `CA3` | Ca 3 | 13:00 | 15:30 |
| `CA4` | Ca 4 | 15:40 | 18:10 |
| `CA5` | Ca 5 | 18:15 | 20:45 |

Hệ thống tự chọn ca học phù hợp với đồng hồ hiện tại và cho phép giảng viên đổi tay trong **`Thêm → Buổi học`**.

## 4. Chỉ mục (Indexes) phục vụ lọc theo ca & ngày
- `idx_class_sessions_date_shift (session_date DESC, shift_code)`: lọc lịch sử nhanh theo ngày và ca.
- `idx_class_sessions_user_date (user_id, session_date DESC)`: phân quyền giảng viên xem các buổi của chính mình.
- `idx_metric_points_session_ts (session_id, timestamp ASC)`: vẽ biểu đồ diễn biến tập trung theo thứ tự thời gian.
- `idx_manual_checks_session_ts (session_id, timestamp ASC)`: tính sai số trung bình tuyệt đối (MAE) từng buổi.

## 5. Chế độ lưu trữ thực tế
- **Bản Cá nhân (không cần backend)**: lịch sử từng ca/buổi học được lưu trong `localStorage` của trình duyệt (`smart_classroom_sessions_v1`, tối đa 50 buổi gần nhất).
- **Bản Máy chủ (PostgreSQL tự động khi có biến môi trường)**: [src/lib/db.ts](file:///d:/AI_camera/src/lib/db.ts) tự động phát hiện `NETLIFY_DB_URL` hoặc `DATABASE_URL`, khởi tạo schema 6 bảng khớp [db/schema.sql](file:///d:/AI_camera/db/schema.sql), seed ca học `CA1–CA5` và lưu bền vững trên Cloud PostgreSQL (Neon / Supabase / Netlify Database).
- **Fallback cục bộ (khi chưa cấu hình Postgres)**: khi `NETLIFY_DB_URL` và `DATABASE_URL` đều trống, hệ thống tự chuyển sang lưu nguyên tử tại `data/classroom-store.json` (hoặc `/tmp/smart-classroom-data/classroom-store.json` trên serverless) với cùng API bất đồng bộ. Endpoint `GET /api/shifts` trả thêm trường `"storage": "postgres" | "json"` để kiểm chứng trạng thái thực tế.
