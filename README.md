# DoAnChuyenNganhCNTT · E-Learning LMS

Hệ thống quản lý học tập và điểm danh cho quản trị viên, giảng viên và sinh viên. Frontend dùng Next.js 16.4.6 với App Router, React 19, TypeScript và Tailwind CSS 4. Backend dùng Node.js, Express 5, MongoDB và Mongoose.

## Tính năng

| Vai trò | Chức năng |
| --- | --- |
| Quản trị viên | Quản lý tài khoản, chuyên ngành, môn học và lớp học. Nhập danh sách tài khoản từ Excel, xếp sinh viên vào lớp và đặt lại mẫu khuôn mặt cho sinh viên khi cần. |
| Giảng viên | Xem lịch dạy, quản lý lớp và buổi học, giao bài tập, điểm danh thủ công hoặc mở buổi điểm danh qua QR và khuôn mặt. Xem lịch sử, lọc và xuất Excel danh sách lớp hoặc lịch sử điểm danh. |
| Sinh viên | Xem lịch học, lớp đang học, bài tập và tiến độ. Đăng ký mẫu khuôn mặt trong mục Cá nhân, điểm danh bằng QR hoặc một ảnh chính diện, xem lịch sử và mở bản đồ vị trí đã lưu. |

Tài khoản được điều hướng tới `/dashboard/admin`, `/dashboard/instructor` hoặc `/dashboard/student` sau khi đăng nhập. Người dùng có thể cập nhật hồ sơ, đổi mật khẩu và sử dụng OTP qua email để khôi phục tài khoản.

## Cấu trúc dự án

| Thư mục | Nội dung |
| --- | --- |
| [frontend/app](frontend/app) | Giao diện đăng nhập, đăng ký và dashboard của ba vai trò |
| [frontend/components](frontend/components) | Thành phần giao diện dùng chung, camera khuôn mặt và chi tiết điểm danh |
| [frontend/lib](frontend/lib) | Hàm gọi API, lấy GPS và hỗ trợ xuất Excel |
| [backend/routes](backend/routes), [backend/controllers](backend/controllers) | Định tuyến, phân quyền và xử lý nghiệp vụ |
| [backend/models](backend/models), [backend/services](backend/services) | Mô hình MongoDB và các dịch vụ điểm danh |
| [backend/vision](backend/vision) | Cài đặt và vận hành OpenCV với YuNet, SFace |

## Cài đặt và chạy

Cần Node.js **20.19 trở lên**, npm và MongoDB cục bộ hoặc MongoDB Atlas. Để dùng chức năng khuôn mặt, cài Python 3.11 hoặc 3.12 trên máy chạy backend.

Tại thư mục gốc, chạy các lệnh sau trong PowerShell.

```powershell
npm ci
npm --prefix backend ci
npm --prefix frontend ci
if (-not (Test-Path backend/.env)) {
    Copy-Item backend/.env.example backend/.env
}
```

Điền cấu hình trong `backend/.env` theo phần bên dưới và khởi động MongoDB. Sau đó, dùng lệnh sau để mở cả frontend và backend.

```powershell
npm run dev
```

Frontend mặc định chạy ở `http://localhost:3000`, backend ở `http://localhost:5000`. Có thể chạy riêng bằng `npm run backend` và `npm run frontend` từ thư mục gốc trong hai terminal. Nếu đổi cổng backend, sửa đích chuyển tiếp `/api/*` và `/uploads/*` trong [frontend/next.config.ts](frontend/next.config.ts).

Để cài OpenCV và mô hình khuôn mặt, chạy lệnh sau từ thư mục gốc. Xem thêm [hướng dẫn OpenCV](backend/vision/README.md).

```powershell
npm --prefix backend run face:setup
```

## Biến môi trường backend

Mẫu đầy đủ nằm trong [backend/.env.example](backend/.env.example). `MONGO_URI` phải chỉ tới database của dự án và `PORT` mặc định là `5000`. Ví dụ kết nối cục bộ là `mongodb://127.0.0.1:27017/lms-project`.

| Biến | Cách cấu hình |
| --- | --- |
| `JWT_SECRET`, `QR_SECRET` | Dùng hai khóa ngẫu nhiên riêng. Khi chạy production, mỗi khóa phải có ít nhất 32 ký tự. |
| `DATA_ENCRYPTION_KEY` | Khóa mã hóa GPS và mẫu khuôn mặt. Dùng 64 ký tự hex. Giữ lại khóa hiện có để đọc dữ liệu đã mã hóa. |
| `EMAIL_USER`, `EMAIL_PASS` | Tài khoản gửi email và mật khẩu ứng dụng dùng cho OTP khôi phục mật khẩu. |
| `GEOCODING_REVERSE_URL`, `GEOCODING_API_KEY` | URL dịch vụ tra địa chỉ tương thích Nominatim và token Bearer nếu dịch vụ yêu cầu. |
| `GOOGLE_MAPS_GEOCODING_API_KEY` | Khóa Google Geocoding API tùy chọn. |
| `FACE_PYTHON`, `FACE_COSINE_THRESHOLD` | Đường dẫn Python tùy chọn và ngưỡng so khớp SFace. Mặc định dùng `backend/.venv` và ngưỡng `0.45`. |

Có thể tạo khóa ngẫu nhiên bằng lệnh sau. Chạy riêng cho từng khóa và lưu kết quả vào `backend/.env`.

```powershell
node -p "require('node:crypto').randomBytes(32).toString('hex')"
```

Giữ khóa thật và thông tin đăng nhập trong `backend/.env` trên máy chạy ứng dụng.

## Sử dụng điểm danh

1. Giảng viên mở **Điểm danh**, chọn lớp rồi bấm **Mở buổi và tạo QR**. Mã QR có hiệu lực 60 giây.
2. Sinh viên vào **Điểm danh** và chọn **Quét mã QR** hoặc **Quét khuôn mặt**. Trình duyệt cần quyền camera và vị trí. Dùng localhost trên máy phát triển hoặc HTTPS khi truy cập từ thiết bị khác.
3. Hệ thống chờ tối đa 30 giây để lấy mẫu GPS mới có sai số ước tính từ 10 m trở xuống. Khi mẫu chưa đạt, sinh viên có thể lấy lại vị trí.
4. Sau lần quét khuôn mặt thành công, giảng viên phụ trách có thể mở lần 2 cho từng sinh viên trong buổi đang mở. Lịch sử lưu giờ và vị trí của hai lần trong cùng bản ghi chuyên cần theo lớp và ngày học.

Sinh viên và giảng viên có thể mở **Lịch sử điểm danh → Xem chi tiết**, sau đó xem tọa độ đã lưu trên OpenStreetMap hoặc Google Maps. Việc hiển thị địa chỉ chi tiết phụ thuộc vào dữ liệu của dịch vụ tra địa chỉ. Khi thiếu địa chỉ chi tiết và có dữ liệu GeoNames cục bộ, giao diện hiển thị tên địa danh gần đó cùng khoảng cách tham khảo.

## API chính

| Nhóm | Chức năng |
| --- | --- |
| `/api/auth`, `/api/user` | Tài khoản, xác thực, hồ sơ và ảnh đại diện |
| `/api/majors`, `/api/subjects`, `/api/classes`, `/api/sessions`, `/api/assignments` | Chuyên ngành, môn học, lớp, buổi học và bài tập |
| `/api/instructor/start`, `/api/instructor/qr/:sessionId`, `/api/instructor/end/:sessionId` | Mở buổi, lấy mã QR và kết thúc buổi |
| `/api/student/scan-qr`, `/api/face` | Điểm danh QR, hồ sơ khuôn mặt, buổi học và quyền lần 2 |
| `/api/attendance`, `/api/attendance/:id/details` | Điểm danh thủ công, lịch sử và vị trí từng lần điểm danh |

## Kiểm thử và build

Chạy các lệnh kiểm thử và build sau từ thư mục gốc.

```powershell
npm --prefix backend test
npm --prefix frontend run test:qr:gps
npm --prefix frontend run lint
npm --prefix frontend run build
```

Kiểm thử tích hợp backend khởi động MongoDB tạm bằng `mongodb-memory-server`. Lần đầu có thể cần tải trình chạy MongoDB. Để kiểm tra TypeScript riêng, chạy `npx tsc --noEmit` trong [frontend](frontend).

## Thành viên

| STT | Họ và tên | MSSV | Vai trò | Tỉ lệ hoàn thành |
| --- | --- | --- | --- | --- |
| 1 | Trần Tiến Đạt | 2380611133 | Nhóm trưởng / Fullstack | 100% |
