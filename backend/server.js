const express = require('express');
const mongoose = require('mongoose');
const dotenv = require('dotenv');
const cors = require('cors');
const path = require('path');
// Load configuration before importing routes and security services.
dotenv.config({ path: path.join(__dirname, '.env') });
const instructorRoutes = require('./routes/instructorRoutes');
const studentRoutes = require('./routes/studentRoutes');
const userRoutes = require('./routes/userRoutes');
// Tải các biến môi trường từ file .env


// Khởi tạo ứng dụng Express
const app = express();

// 1. Bật chìa khóa CORS (Cho phép Frontend sau này gọi vào thoải mái)
app.use(cors());

// 2. Cho phép nhận dữ liệu dạng JSON
app.use(express.json());
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));
app.use('/api/auth', require('./routes/authRoutes'));
app.use('/api/majors', require('./routes/majorRoutes'));
app.use('/api/subjects', require('./routes/subjectRoutes'));
app.use('/api/classes', require('./routes/classRoutes'));
app.use('/api/attendance', require('./routes/attendanceRoutes'));
app.use('/api/sessions', require('./routes/sessionRoutes'));
app.use('/api/assignments', require('./routes/assignmentRoutes'));
app.use('/api/instructor', instructorRoutes);
app.use('/api/student', studentRoutes);
app.use('/api/face', require('./routes/faceRoutes'));
app.use('/api/user', userRoutes);
app.use('/api/user/avatar', require('./routes/avatarRoutes'));
app.use((err, req, res, next) => { if (err) return res.status(err.status === 413 ? 413 : 400).json({message:err.status === 413 ? 'Dữ liệu vượt dung lượng cho phép.' : 'Yêu cầu không hợp lệ.'}); next(); });
// 3. Kết nối với nhà kho MongoDB
mongoose.connect(process.env.MONGO_URI)
  .then(() => { console.log('✅ Kết nối MongoDB thành công!'); require('./services/attendanceRetention').startRetention(); })
  .catch((err) => console.log('❌ Lỗi kết nối MongoDB:', err));

// 4. Tuyến đường Test cơ bản
app.get('/', (req, res) => {
  res.send('Chào mừng đến với API của LMS Pro!');
});

// 5. Mở cửa nhà bếp ở cổng 5000
const PORT = process.env.PORT || 5000;
app.listen(PORT, () => {
  console.log(`🚀 Server Backend đang chạy tại http://localhost:${PORT}`);
});
