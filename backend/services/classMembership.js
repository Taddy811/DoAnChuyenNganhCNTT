const User = require('../models/User');
const { fail } = require('../utils/dataSecurity');

function membershipKeys(user) {
  return [String(user._id), user.username, user.name].filter(Boolean);
}

async function requireMember(cls, user) {
  const members = Array.isArray(cls.students) ? cls.students : [];
  if (members.includes(String(user._id))) return;
  const keys = [user.username, user.name].filter(key => key && members.includes(key));
  if (!keys.length) throw fail('Bạn không thuộc danh sách sinh viên của lớp này!', 403);
  if (await User.exists({ _id: { $ne: user._id }, $or: [{ name: { $in: keys } }, { username: { $in: keys } }] })) {
    throw fail('Thông tin sinh viên trong lớp chưa định danh duy nhất. Nhờ Admin kiểm tra.', 409);
  }
}
module.exports = { membershipKeys, requireMember };
