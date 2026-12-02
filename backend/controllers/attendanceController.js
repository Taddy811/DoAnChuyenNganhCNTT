const Attendance = require('../models/Attendance');
const User = require('../models/User');
const mongoose = require('mongoose');
const Class = require('../models/Class');

// =================================================================
// 1. HÀM LẤY TOÀN BỘ DANH SÁCH ĐIỂM DANH (Sắp xếp mới nhất lên đầu)
// =================================================================
const getAttendance = async (req, res) => {
  try {
    let filter = {};
    if (req.user.role === 'student') {
      const keys = [req.user.name, req.user.username].filter(Boolean);
      const ambiguous = await User.exists({ _id: { $ne: req.user._id }, $or: [{ name: { $in: keys } }, { username: { $in: keys } }] });
      filter = { $or: [{ studentId: req.user._id }, ...(!ambiguous ? [{ studentId: null, studentName: { $in: keys } }] : [])] };
    } else if (req.user.role === 'instructor') {
      if (await User.countDocuments({ name: req.user.name, role: 'instructor' }) !== 1) return res.status(409).json({ message: 'Tên giảng viên chưa định danh duy nhất.' });
      const classes = await Class.find({ instructor: req.user.name, isDeleted: { $ne: true } }).select('_id');
      filter = { classId: { $in: classes.map(c => String(c._id)) } };
    }
    const records = await Attendance.find(filter).sort({ createdAt: -1 });
    res.status(200).json(records);
  } catch (error) { 
    res.status(500).json({ error: error.message }); 
  }
};

// =================================================================
// 2. LƯU ĐIỂM DANH
// =================================================================
const saveAttendance = async (req, res) => {
  try {
    // Nhận toàn bộ dữ liệu điểm danh và instructorId từ Frontend gửi lên
    const { classId, className, subjectName, date, instructor, instructorId, records } = req.body;

    const cls = mongoose.isObjectIdOrHexString(classId) ? await Class.findOne({ _id: classId, isDeleted: { $ne: true }, instructor: req.user.name }) : null;
    if (!cls) return res.status(403).json({ message: 'Bạn không phụ trách lớp này.' });
    if (instructor !== req.user.name || String(instructorId) !== String(req.user._id)) return res.status(403).json({ message: 'Thông tin giảng viên không hợp lệ.' });
    
    if (!classId || typeof date !== 'string' || !Array.isArray(records) || records.length === 0
        || records.some((r) => !r || typeof r.studentName !== 'string' || !['Có mặt', 'Muộn', 'Vắng'].includes(r.status))) {
      return res.status(400).json({ error: 'Dữ liệu điểm danh gửi lên không hợp lệ!' });
    }

    // BƯỚC A: Tạo danh sách lệnh cập nhật/thêm mới hàng loạt cho MongoDB (bulkWrite)
    const operations = records.map(record => ({
      updateOne: {
        filter: { classId, date, studentName: record.studentName }, // Khóa chính: Lớp, Ngày, Sinh viên
        // Atomic pipeline preserves attendance evidence even if a manual save races it.
        update: [{ $set: Object.fromEntries(Object.entries({ classId, className, subjectName, date, instructor, studentName: record.studentName, status: record.status, note: record.note || '-', method: 'manual' }).map(([key, value]) => [key, { $cond: [{ $in: ['$method', ['face', 'qr', 'photo', 'sface']] }, `$${key}`, { $literal: value ?? null }] }])) }],
        upsert: true // Nếu có rồi thì ghi đè trạng thái, chưa có thì tự động tạo mới
      }
    }));

    // Thực thi lưu tất cả sinh viên trong đúng 1 request duy nhất
    if (operations.length) await Attendance.bulkWrite(operations);

    res.status(200).json({ message: 'Lưu điểm danh thành công!' });
  } catch (error) { 
    console.error("Lỗi tại saveAttendance:", error);
    res.status(500).json({ error: error.message }); 
  }
};

module.exports = { getAttendance, saveAttendance };
