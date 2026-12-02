# Báo cáo tối ưu giao diện LMS — 05/11/2026

Đã sửa trực tiếp frontend theo hướng mobile-first cho Student, Teacher và Admin. Giữ API, database, quy trình xác minh, phân quyền và xử lý điểm danh hiện có.

## Thiết kế và bố cục

- Mobile 320–767 px: một cột cho nội dung chính, header gọn, menu hamburger mở thành ngăn điều hướng, avatar và nút đăng xuất có vùng chạm rõ ràng.
- Tablet 768–1023 px: menu thu gọn để dành không gian cho nội dung; thẻ dữ liệu có thể xếp hai cột.
- Desktop từ 1024 px: sidebar trái cố định 256 px, nội dung dùng phần chiều rộng còn lại.
- Dùng chung DashboardChrome, DashboardSidebar và DashboardHeader; giữ các mục menu và chức năng riêng của từng vai trò. Mục đang chọn có aria-current và màu phân biệt.
- Giữ liên kết Trang chủ, chuyển đổi sáng/tối, avatar, thông tin tài khoản và đăng xuất. Trạng thái theme đồng bộ giữa header và menu.
- Không dùng overflow-x:hidden cho cả trang để che lỗi bố cục. Ràng buộc chiều rộng, min-width, xuống dòng và bố trí lại phần tử.
- Thống nhất tím/trắng, khoảng cách, bo góc, focus, màu trạng thái và vùng chạm tối thiểu 44 px cho nút.
- Giảm padding trên điện thoại; form tìm kiếm và bộ lọc ngày không bị ép vào một dòng.

## Các khu vực đã xử lý

### Student

- Tổng quan: thẻ thống kê một cột trên mobile; các vùng lịch và tiến độ tự chia cột khi đủ chỗ.
- Cá nhân: ảnh đại diện, nút chọn ảnh tiếng Việt và thông tin tài khoản gói trong thẻ riêng.
- Các label trong form cá nhân được liên kết với input; mật khẩu và API không đổi.
- Lịch sử giữ dạng thẻ và nút Xem chi tiết; popup ngày/giờ, phương thức, trạng thái và GPS xuống dòng rõ ràng.
- Lớp học, lịch học, danh sách và chi tiết bài tập được tối ưu. Lịch mặc định dạng danh sách trên mobile, có thể chuyển sang lịch tháng.
- Sửa banner chi tiết bài tập có chiều cao cố định làm cắt tiêu đề dài; banner nay tự giãn theo nội dung.

### Teacher

- Sidebar/header dùng chung; trang bắt đầu ca dạy, chọn lớp và các thao tác điểm danh vẫn giữ chức năng.
- Bảng lớp, sinh viên, điểm danh, lịch sử, buổi học và bảng chấm bài chuyển thành thẻ có nhãn ở màn hình nhỏ.
- Bổ sung tiêu đề cột bị thiếu trong bảng quản lý buổi học.
- Lịch giảng dạy mặc định dạng danh sách trên mobile; các ô lịch có thao tác hỗ trợ Enter/Space.
- Chi tiết lớp học, danh sách sinh viên, chi tiết bài tập và form sửa/tạo bài tập dùng bố cục co giãn.
- Giữ popup chi tiết GPS và nút Xem chi tiết.

### Admin

- Tổng quan, thống kê và danh sách gần đây tự co giãn theo breakpoint.
- Tài khoản, chuyên ngành, môn học, lớp học dùng ResponsiveTable; mobile đọc dưới dạng thẻ có nhãn, giữ thao tác thêm/sửa/xóa.
- Form thêm/sửa dữ liệu và chi tiết lớp dùng ModalFrame, giới hạn chiều cao theo viewport và cuộn nội dung.
- Nút đóng vẫn truy cập được; Escape đóng popup; Tab không đi ra ngoài popup; đóng popup trả focus về nút mở.
- Giữ chức năng thêm/xóa sinh viên khỏi danh sách lớp, kiểm thử bằng thay đổi state UI rồi hủy; không gửi yêu cầu ghi dữ liệu thật.

## Component và file

Tạo mới:

- frontend/components/DashboardChrome.tsx
- frontend/components/ResponsiveTable.tsx
- frontend/components/ModalFrame.tsx
- frontend/lib/useResponsiveLayout.ts
- frontend/tests/responsive-ui.cjs

Sửa:

- frontend/app/globals.css
- frontend/app/dashboard/student/page.tsx
- frontend/app/dashboard/instructor/page.tsx
- frontend/app/dashboard/admin/page.tsx
- frontend/components/ProfileSettings.tsx
- frontend/components/AccountAvatar.tsx
- frontend/components/ThemeToggle.tsx
- frontend/components/AttendanceDetails.tsx
- frontend/components/StudentAssignments.tsx
- frontend/components/InstructorAssignments.tsx
- frontend/tests/attendance-ui.cjs
- frontend/package.json
- .gitignore (bỏ qua ảnh kiểm thử local)
- RESPONSIVE_UI_REPORT.md


## Kiểm tra

- ESLint: qua, không cảnh báo.
- TypeScript --noEmit: qua.
- Next.js production build: qua.
- npm run test:responsive: **189 lượt kiểm tra bố cục, không có lỗi phát hiện**, dùng Edge headless với dữ liệu dài bằng tiếng Việt.
- Kiểm tra cả 7 kích thước: **320, 375, 390, 430, 768, 1024, 1440 px**.
- Ma trận bao gồm tất cả mục chính của ba vai trò, trang chủ, đăng nhập, đăng ký, chi tiết bài tập, form quản trị, popup lớp và GPS.
- Kiểm tra tràn ngang trang và tràn ngang không cần thiết trong các bảng đã chuyển thành thẻ/popup.
- Kiểm tra menu mở/đóng, Escape, trả focus, focus trap trong modal, kích thước nút đóng và thao tác thêm/xóa sinh viên trong form chưa lưu.
- Không thấy pageerror trong các trang của ma trận kiểm thử.
- Đã xem ảnh render của desktop/mobile, trang cá nhân và form lớp trên màn hình 320 px.

Ảnh nằm tại:

- artifacts/responsive/student-desktop.png
- artifacts/responsive/student-mobile-profile.png
- artifacts/responsive/student-mobile-assignment-detail.png
- artifacts/responsive/instructor-desktop.png
- artifacts/responsive/instructor-mobile-profile.png
- artifacts/responsive/admin-desktop.png
- artifacts/responsive/admin-mobile-profile.png
- artifacts/responsive/admin-mobile-Lớp học.png

## Chạy lại kiểm thử

Trong frontend, chạy npm run build rồi npm run start -- --port 3100 ở một terminal.
Ở terminal khác chạy npm run test:responsive.
Cần Microsoft Edge. Có thể đặt UI_BASE_URL cho bộ responsive nếu dùng cổng khác.

Các API trong kiểm thử giao diện được chặn bằng fixture; bộ responsive chỉ cho phép GET và không ghi vào database thật.

## Giới hạn kiểm chứng

- Đã kiểm tra bằng Edge headless và mô phỏng kích thước màn hình; chưa kiểm tra trực tiếp trên thiết bị iOS/Safari/Android vật lý.
- Trên desktop, bảng quá nhiều cột có vùng cuộn riêng. Lịch tháng có bảy cột và được cuộn trong vùng riêng khi người dùng chọn nó trên màn hình nhỏ; mặc định mobile hiển thị danh sách.

