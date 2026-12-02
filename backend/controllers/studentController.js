const jwt = require('jsonwebtoken');
const Session = require('../models/Session');
const { requireMember } = require('../services/classMembership');
const mongoose = require('mongoose');
const { activeFilter } = require('../utils/softDelete');

const attendanceSessions = require('../services/attendanceSessions');
const { schoolDate } = require('../utils/dataSecurity');
const { gps, record } = require('../services/attendanceEvidence');
const secretKey = require('../utils/qrKey')(); // Phải khớp với khóa bên file instructor

exports.scanQRCode = async (req, res) => {
  try {
    const { token } = req.body;
    const studentName = req.user.name;

    if (!token || !studentName) {
      return res.status(400).json({ message: 'Thiếu thông tin điểm danh!' });
    }

    // 1. Giải mã QR
    const decoded = jwt.verify(token, secretKey);

    if (!mongoose.Types.ObjectId.isValid(decoded.sessionId)) {
      return res.status(400).json({ message: 'Mã QR không hợp lệ!' });
    }

    // 2. Tìm ca học hiện tại
    const session = await Session.findOne({ _id: decoded.sessionId, ...activeFilter }).populate('classId');
    if (!session) return res.status(404).json({ message: 'Ca dạy không tồn tại!' });
    if (!attendanceSessions.isOpen(session)) return res.status(400).json({ message: 'Ca dạy này đã kết thúc!' });

    const cls = session.classId;
    if (!cls) return res.status(404).json({ message: 'Lớp học của ca dạy không còn tồn tại!' });
    if (cls.isDeleted || cls.status === 'deleted') return res.status(404).json({ message: 'Lớp học không còn hoạt động!' });

    await requireMember(cls, req.user);

    // 3. Format ngày chuẩn (DD/MM/YYYY)
    const dateStr = schoolDate(session.startTime);

    if (req.body.locationConsent !== true) return res.status(400).json({ message: 'Bạn cần đồng ý lưu GPS để điểm danh.' });
    const location = gps(req.body.location);
    await record(cls, dateStr, req.user, location, { lessonSessionId: session._id });

    res.status(200).json({ message: '✅ Điểm danh thành công!', className: cls.name });
  } catch (error) {
    if (error.code === 11000) return res.status(409).json({ message: 'Bạn đã điểm danh buổi này' });
    if (error.name === 'TokenExpiredError') {
      return res.status(400).json({ message: '❌ Mã QR đã quá 60 giây! Vui lòng xin Giảng viên mã mới.' });
    }
    res.status(error.status || 500).json({ message: error.status ? error.message : 'Mã QR không hợp lệ hoặc dịch vụ GPS chưa sẵn sàng.' });
  }
};
