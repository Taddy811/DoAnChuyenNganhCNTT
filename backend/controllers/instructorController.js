const Session = require('../models/Session');
const Class = require('../models/Class');
const User = require('../models/User');
const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const { activeFilter } = require('../utils/softDelete');

const secretKey = require('../utils/qrKey')(); // Khóa bảo mật tạo QR

const attendanceSessions = require('../services/attendanceSessions');
const formatDate = require('../utils/dataSecurity').schoolDate;

// 1. Chấm công: Bắt đầu ca dạy
const startSession = async (req, res) => {
  try {
    const { classId, instructorId } = req.body;
    if (String(instructorId) !== String(req.user._id)) return res.status(403).json({ message: 'Giảng viên không hợp lệ.' });

    if (!mongoose.Types.ObjectId.isValid(classId) || !mongoose.Types.ObjectId.isValid(instructorId)) {
      return res.status(400).json({ message: 'Dữ liệu lớp học hoặc giảng viên không hợp lệ' });
    }

    const [cls, instructor] = await Promise.all([
      Class.findOne({ _id: classId, ...activeFilter }),
      User.findOne({ _id: instructorId, role: 'instructor', ...activeFilter }),
    ]);

    if (!cls) return res.status(404).json({ message: 'Lớp học không còn hoạt động.' });
    if (cls.instructor !== req.user.name) return res.status(403).json({ message: 'Bạn không phụ trách lớp này.' });
    if (!instructor) return res.status(404).json({ message: 'Giảng viên không còn hoạt động.' });

    const session = await Session.create({
      classId,
      instructorId,
      date: formatDate(),
      startTime: new Date(),
      expiresAt: new Date(Date.now() + 120 * 60000),
      source: 'qr'
    });
    await attendanceSessions.syncSession(session);
    res.status(201).json(session);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

// 2. Tạo mã QR (Hết hạn sau 60s)
const generateQR = async (req, res) => {
  try {
    const { sessionId } = req.params;

    if (!mongoose.Types.ObjectId.isValid(sessionId)) {
      return res.status(400).json({ message: 'Mã ca dạy không hợp lệ' });
    }

    const session = await Session.findOne({ _id: sessionId, ...activeFilter });
    if (!session) return res.status(404).json({ message: 'Không tìm thấy ca dạy' });
    if (String(session.instructorId) !== String(req.user._id)) return res.status(403).json({ message: 'Bạn không phụ trách ca dạy này.' });
    if (!attendanceSessions.isOpen(session)) {
      return res.status(400).json({ message: 'Ca dạy này đã kết thúc' });
    }

    const token = jwt.sign({ sessionId: session._id.toString() }, secretKey, { expiresIn: '60s' });
    res.json({ qrToken: token, sessionId: session._id });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

// 3. Kết thúc ca dạy
const endSession = async (req, res) => {
  try {
    const { sessionId } = req.params;
    const session = await Session.findOne({ _id: sessionId, ...activeFilter });
    
    if (!session) return res.status(404).json({ message: 'Không tìm thấy ca dạy' });
    if (String(session.instructorId) !== String(req.user._id)) return res.status(403).json({ message: 'Bạn không phụ trách ca dạy này.' });

    session.endTime = new Date();
    session.status = 'completed';
    
    await session.save();
    await attendanceSessions.closeSource(session);
    res.json({ message: "Đã hoàn thành ca dạy!", session });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

// 4. Lịch sử lớp đã dạy
const getTeachingHistory = async (req, res) => {
  try {
    const { instructorId } = req.params;
    const history = await Session.find({ instructorId, status: 'completed' })
      .populate('classId', 'name subject room')
      .sort({ createdAt: -1 });
    res.json(history);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

module.exports = { startSession, generateQR, endSession, getTeachingHistory };
