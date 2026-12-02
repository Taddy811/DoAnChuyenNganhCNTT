# Kiểm tra điểm danh QR và GPS — 17/11/2026

## Kết luận và giới hạn xác minh

1. **Có lấy GPS tự động trong source code.** `handleScan` gọi và chờ `deviceLocation()` sau khi đọc QR, sau đó mới POST `/api/student/scan-qr`. Helper gọi `navigator.geolocation.getCurrentPosition()` mỗi lần với `enableHighAccuracy: true`, `maximumAge: 0`, `timeout: 15000`. Trình duyệt quản lý việc hỏi quyền; quyền bị từ chối, thiếu định vị hoặc trang HTTP không an toàn đều làm thao tác thất bại và cho phép thử lại. Không có tọa độ mặc định.
2. **Đã có đường ghi GPS vào MongoDB; chưa xác nhận ghi thành công trên database thực tế trong phiên này.** API bắt buộc `locationConsent: true` và GPS số hữu hạn, đúng miền tọa độ, accuracy > 0, timestamp không quá 30 giây và không vượt tương lai 5 giây. `record()` ghi thời gian máy chủ `recordedAt`, `method: qr` và `encryptedLocation` bằng Mongoose. `latitude`, `longitude`, `accuracy`, `capturedAt` và `address` (nếu tra được) nằm trong JSON mã hóa AES-256-GCM, không phải các cột công khai riêng. Giữ nguyên thiết kế này để không làm lộ vị trí qua API danh sách.
3. **Sinh viên và giáo viên dùng cùng API chi tiết và cùng vị trí đã lưu.** Popup không gọi định vị hiện tại. Bản ghi cũ không GPS hiển thị “Không có dữ liệu vị trí”. Phân quyền ở backend kiểm tra chủ tài khoản hoặc lớp hiện do giáo viên phụ trách. Chưa chạy được popup trên trình duyệt trong phiên này.
4. **Chưa tra được địa chỉ với cấu hình triển khai hiện tại:** `.env` có khóa mã hóa nhưng chưa có `GEOCODING_REVERSE_URL`. Dịch vụ reverse geocoding trả `null` khi chưa cấu hình, lỗi hoặc timeout; vẫn giữ tọa độ thực đã nhận. Giao diện thông báo chưa tra được địa chỉ và cho xem tọa độ. Không tạo địa chỉ giả. Cần cấu hình endpoint reverse geocoding tương thích Nominatim do dự án quản lý/được phép sử dụng; thêm `GEOCODING_API_KEY` nếu nhà cung cấp yêu cầu, rồi khởi động lại backend.

GPS hiện được lưu tối đa 90 ngày theo chính sách có sẵn. API chi tiết trả `location: null` sau khi hết hạn; tác vụ dọn dữ liệu sẽ xóa payload hết hạn. Phiên sửa này không thay đổi chính sách lưu giữ.

## Những lỗi đã sửa

- Lịch sử sinh viên không lọc lại theo tên/username trong frontend: việc đổi tên tài khoản không còn làm ẩn bản ghi thuộc cùng `studentId` mà API đã cho phép xem.
- Lịch sử giáo viên dùng danh sách đã được backend giới hạn theo lớp phụ trách, không loại bỏ dữ liệu vì tên giáo viên tại thời điểm ghi khác tên hiện tại hoặc lớp đổi người phụ trách.
- Thời gian lịch sử giáo viên dùng `recordedAt`, không dùng `updatedAt`. Không suy đoán giờ điểm danh của dữ liệu cũ. Thứ tự lịch sử sinh viên ưu tiên `recordedAt`, rồi thời điểm tạo bản ghi/ngày học.
- Dừng camera sau khi đọc QR trong lúc chờ GPS, giữ khóa chống gửi trùng và hiển thị thông báo đang lấy vị trí.
- Helper trình duyệt từ chối tọa độ, accuracy và timestamp sai/cũ trước khi gửi API. Sửa thông báo lỗi quyền vị trí để hướng dẫn cấp quyền rồi thử lại.
- Popup gắn kết quả tải với ID bản ghi; khi ID thay đổi hoặc request bị hủy, không hiển thị vị trí/error của bản ghi trước đó.
- API chi tiết từ chối giáo viên đối với `classId` cũ sai định dạng mà không phát sinh lỗi truy vấn ObjectId.
- Bổ sung chú thích schema về các trường GPS trong payload mã hóa và các bài kiểm thử hồi quy.

## File chỉnh sửa trong phiên này

| File | Thay đổi |
| --- | --- |
| `frontend/lib/api.ts` | Kiểm tra GPS mới/hợp lệ; thông báo lỗi quyền vị trí |
| `frontend/app/dashboard/student/page.tsx` | Lịch sử theo tài khoản, thời gian, trạng thái chờ GPS và dừng camera |
| `frontend/app/dashboard/instructor/page.tsx` | Lịch sử theo lớp được cấp quyền và giờ điểm danh đã lưu |
| `frontend/components/AttendanceDetails.tsx` | Tránh hiển thị kết quả cũ khi chuyển bản ghi |
| `backend/controllers/attendanceDetailController.js` | Kiểm tra classId trước truy vấn phân quyền |
| `backend/models/Attendance.js` | Ghi rõ cấu trúc GPS mã hóa; không đổi schema lưu trữ |
| `frontend/package.json` | Lệnh `test:qr:gps` |
| `frontend/tests/qr-gps.test.cjs` | 5 test helper định vị với callback mô phỏng |
| `backend/tests/qrGpsValidation.test.js` | 3 test xác thực, mã hóa GPS và reverse geocoding mô phỏng |
| `backend/tests/qrGps.test.js` | Test tích hợp HTTP + MongoDB: lưu/đọc, phân quyền, thiếu/cũ GPS, dữ liệu cũ, chống sửa và đổi tên |
| `QR_GPS_AUDIT.md` | Báo cáo này |

Các thay đổi có sẵn trong working tree trước phiên này được giữ nguyên; không commit, reset hoặc sửa cấu hình bí mật.

## Kết quả kiểm thử

| Kiểm tra | Kết quả |
| --- | --- |
| `cd frontend; npm run test:qr:gps` | **PASS 5/5**. Gọi mới mỗi lần, chờ callback, quyền bị từ chối/timeout/không khả dụng, HTTPS, GPS sai/cũ, thử lại. Dữ liệu vị trí là mô phỏng. |
| `cd backend; node --test tests/qrGpsValidation.test.js` | **PASS 3/3**. GPS không hợp lệ bị từ chối, mã hóa/giải mã giữ các trường GPS, geocoder lỗi không tạo địa chỉ. Geocoder là mô phỏng. |
| `cd frontend; npx tsc --noEmit` | **PASS** |
| ESLint các file frontend thay đổi | **PASS** |
| `cd backend; npm test` | **BLOCKED/FAIL do môi trường**. MongoDB kiểm thử ban đầu lỗi quyền đổi tên WiredTiger trong thư mục tạm. Khi chuyển TEMP/TMP của tiến trình test vào workspace, MongoDB khởi động nhưng Mongoose bị `connect EACCES 127.0.0.1:<port>`. Bốn test tích hợp dừng trước phần xác nhận chức năng; không được tính là đạt. |
| `cd frontend; npm run build` | **BLOCKED/FAIL do mạng**. `next/font` không tải được Inter từ `fonts.googleapis.com`. Không sửa font ngoài phạm vi yêu cầu. |
| Popup trên máy tính/điện thoại, quét QR camera và GPS thiết bị thật | **Chưa xác minh**. Kết nối localhost từ tiến trình kiểm thử bị EACCES; mở ứng dụng qua công cụ giao diện hết thời gian chờ. Không có điện thoại thật để kiểm thử. |

## Kiểm tra tiếp trên máy có quyền truy cập

1. Chạy `npm test` trong backend và `npm run test:qr:gps` trong frontend, trong môi trường cho phép kết nối localhost. Bộ test MongoDB tạo database tạm riêng, không dùng dữ liệu thật.
2. Cấu hình reverse geocoding và khởi động backend/frontend. Dùng localhost trên máy tính; dùng HTTPS khi điện thoại truy cập qua mạng LAN.
3. Giảng viên mở buổi điểm danh, sinh viên quét QR. Chấp nhận vị trí khi được hỏi, đối chiếu request gồm latitude/longitude/accuracy/timestamp và phản hồi thành công. Thử từ chối quyền, tắt dịch vụ vị trí, timeout, cấp quyền lại và quét lại; không được tạo bản ghi khi thiếu GPS.
4. Mở “Xem chi tiết” bằng chính tài khoản sinh viên và giáo viên phụ trách. So sánh ngày giờ, QR Code, tọa độ/accuracy/địa chỉ. Di chuyển thiết bị rồi mở lại lịch sử: vị trí bản ghi cũ phải giữ nguyên. Dùng buổi/ngày hoặc tài khoản kiểm thử khác để kiểm tra lần điểm danh mới, vì hệ thống chặn điểm danh trùng một buổi.
5. Dùng tài khoản ngoài lớp để xác nhận API chi tiết trả 403; kiểm tra dữ liệu cũ không GPS và bản ghi GPS hết hạn hiển thị thiếu dữ liệu vị trí.
