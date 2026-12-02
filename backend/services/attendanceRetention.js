const Attendance = require('../models/Attendance');
async function cleanup() {
  const now = new Date();
  await Attendance.updateMany({ "faceSecond.locationExpiresAt": { $lte: now } },
    { $unset: { "faceSecond.encryptedLocation": 1, "faceSecond.locationExpiresAt": 1 } });
  await Attendance.updateMany({locationExpiresAt:{$lte:now}},{$unset:{encryptedLocation:1,locationExpiresAt:1}});
}
function startRetention(){const run=()=>cleanup().catch(()=>console.error('Không dọn được dữ liệu điểm danh hết hạn.'));run();const timer=setInterval(run,3600000);timer.unref();}
module.exports={cleanup,startRetention};
