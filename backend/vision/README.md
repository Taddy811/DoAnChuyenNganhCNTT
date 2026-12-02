# Đăng ký và điểm danh bằng OpenCV

Máy chủ chạy YuNet 2023mar để tìm đúng một khuôn mặt, căn chỉnh theo các điểm mốc rồi dùng SFace 2021dec tạo vector 128 chiều. Khi sinh viên đồng ý và đăng ký thành công, hồ sơ tài khoản lưu vector và hai ảnh mẫu đăng ký dưới dạng mã hóa. Admin có thể xem ảnh từ chi tiết tài khoản sinh viên. Khi đặt lại hồ sơ, hệ thống xóa cả vector lẫn ảnh mẫu của hồ sơ đó.

Ảnh chụp lúc điểm danh được xử lý trong bộ nhớ. Máy chủ so một ảnh chính diện với mẫu của sinh viên đang đăng nhập, kiểm tra buổi học, tư cách thành viên, chống ghi trùng và dùng luồng GPS hiện có. Kết quả xuất hiện trong lịch sử điểm danh.

## Cài trên Windows

Từ thư mục gốc có chứa `backend` và `frontend`, với Python 3.11 hoặc 3.12 đã cài, chạy trong PowerShell:

```powershell
cd backend
npm run face:setup
npm run dev
```

Lệnh cài đặt tự tìm Python và tạo môi trường riêng trong `backend/.venv`. Nếu cấu hình `FACE_PYTHON` trong `backend/.env`, dùng đường dẫn tới Python của môi trường riêng muốn dùng. Lần cài đầu cần mạng để lấy OpenCV và hai tệp ONNX chính thức. Lệnh kiểm tra SHA-256 và chạy thử cả hai mô hình trước khi báo `YuNet + SFace OK`. Khi điểm danh, các mô hình chạy ngay trên máy chủ. Giữ nguyên khóa `DATA_ENCRYPTION_KEY` đang dùng cho GPS. Mở frontend như bình thường. Điện thoại cần HTTPS để dùng camera/GPS, máy chạy ứng dụng có thể thử qua localhost.

## Thử với tài khoản sinh viên

1. Vào **Cá nhân → Đăng ký khuôn mặt**. Đồng ý, mở camera trước, chụp chính diện rồi nghiêng đầu theo hướng được yêu cầu. Với buổi triển khai đầu tiên, giảng viên nên đối chiếu thẻ sinh viên khi đăng ký để mẫu đầu tiên thuộc đúng chủ tài khoản.
2. Giảng viên mở ca điểm danh như khi dùng QR. Sinh viên vào **Điểm danh → Quét khuôn mặt**, chọn đúng lớp, đồng ý sử dụng camera và vị trí, bấm **Bắt đầu quét** rồi nhìn thẳng và bấm **Chụp và xác nhận**. Nhấn **Tải lại** nếu giảng viên vừa mở ca.
3. Xem **Lịch sử điểm danh → Chi tiết** ở tài khoản sinh viên hoặc giảng viên. Admin có thể vào **Người dùng → Sửa sinh viên → Đặt lại mẫu khuôn mặt** để sinh viên đăng ký lại.

Khi đăng ký, hệ thống chọn ngẫu nhiên hướng nghiêng để kiểm tra chuyển động cơ bản. Lượt chụp dùng một lần và hết hạn sau hai phút. Khi điểm danh, hệ thống đối chiếu một ảnh chính diện. Một ảnh đơn có thể bị giả mạo bằng ảnh tĩnh, video hoặc camera ảo. Độ giống cosine mặc định 0,45 là giá trị khởi đầu cho bản thử nghiệm. Trước khi dùng cho điểm danh chính thức, thử trên thiết bị của lớp với sự đồng ý của sinh viên, gồm ảnh chụp khác thời điểm của cùng người và các cặp khác người. Ghi riêng tỷ lệ chấp nhận nhầm và từ chối nhầm. Giữ phương án QR hoặc giảng viên điểm danh khi hệ thống từ chối.

## Kiểm tra bộ Kaggle

Để tải bộ [AI-Face-Dataset-3000_Images](https://www.kaggle.com/datasets/shavaizbutt/ai-face-dataset-3000-images) qua KaggleHub và kiểm tra ảnh, chạy trong thư mục `backend`:

```powershell
npm run face:dataset
```

Nếu đã giải nén dữ liệu trên máy, truyền đường dẫn để kiểm tra trực tiếp:

```powershell
npm run face:dataset -- "C:\datasets\AI-Face-Dataset-3000_Images"
```

Lệnh quét cả thư mục con, thống kê số ảnh đọc được với một mặt đủ lớn, số ảnh không thấy mặt, có nhiều mặt, mặt quá nhỏ và ảnh lỗi. Báo cáo liệt kê các thư mục ảnh lớn nhất và các tệp có thể chứa nhãn để kiểm tra cấu trúc dữ liệu. Không ghi ảnh hay mẫu Kaggle vào MongoDB. Các số đếm này đo được khả năng xử lý ảnh. Để đo khả năng xác minh danh tính cần thêm các cặp cùng người và khác người có nhãn đáng tin cậy.

[Hướng dẫn YuNet và SFace của OpenCV](https://docs.opencv.org/4.x/d0/dd4/tutorial_dnn_face.html)
