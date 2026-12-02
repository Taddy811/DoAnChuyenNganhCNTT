const {test}=require('node:test');
const assert=require('node:assert/strict');
const express=require('express');
const mongoose=require('mongoose');
const {MongoMemoryServer}=require('mongodb-memory-server');
const User=require('../models/User'), Class=require('../models/Class'), Session=require('../models/Session'), AttendanceSession=require('../models/AttendanceSession');
const {issueToken}=require('../middleware/auth');
const {schoolDate}=require('../utils/dataSecurity');
test('instructor QR start/end, session synchronization and name/username/account membership', {timeout:90000}, async()=>{
  process.env.FACE_ENCRYPTION_KEY=require('crypto').randomBytes(32).toString('hex');
  const db=await MongoMemoryServer.create();let server;
  try {
    await mongoose.connect(db.getUri());await AttendanceSession.init();
    const make=(name,role='student')=>User.create({name,username:name.toLowerCase(),email:name+'@test.invalid',password:'test-password',role});
    const [student,byUsername,byId,outsider,teacher,otherTeacher]=await Promise.all([make('Student'),make('Username'),make('Account'),make('Outsider'),make('Teacher','instructor'),make('OtherTeacher','instructor')]);
    const cls=await Class.create({name:'Shared session class',subject:'Test',major:'Test',instructor:teacher.name,students:[student.name,byUsername.username,String(byId._id)]});
    const app=express();app.use(express.json());app.use('/api/instructor',require('../routes/instructorRoutes'));app.use('/api/student',require('../routes/studentRoutes'));
    app.use('/api/attendance', require('../routes/attendanceRoutes'));
    app.use('/api/user', require('../routes/userRoutes'));
    server=app.listen(0,'127.0.0.1');await new Promise(r=>server.on('listening',r));const base='http://127.0.0.1:'+server.address().port;
    const call=(url,user,body,method=body?'POST':'GET')=>fetch(base+url,{method,headers:{Authorization:'Bearer '+issueToken(user),'Content-Type':'application/json'},...(body?{body:JSON.stringify(body)}:{})});
    const open=async()=>{const r=await call('/api/instructor/start',teacher,{classId:cls._id,instructorId:teacher._id});assert.equal(r.status,201);return r.json();};
    const first=await open();
    const current = () => AttendanceSession.findOne({ classId: cls._id, date: schoolDate() });
    assert.equal(String((await current()).sourceSessionId), first._id);
    const qr=await (await call('/api/instructor/qr/'+first._id,teacher)).json();
    const qrBody={token:qr.qrToken,locationConsent:true,location:{latitude:10.8,longitude:106.7,accuracy:10,timestamp:Date.now()}};
    assert.equal((await call('/api/student/scan-qr',outsider,qrBody)).status,403);
    for (const user of [student,byUsername,byId]) {
      assert.equal((await call('/api/student/scan-qr',user,qrBody)).status,200);
    }
    assert.equal((await call('/api/student/scan-qr',byId,qrBody)).status,409);

    const checkedIn = await call('/api/instructor/end/' + first._id, teacher, {}, 'PUT');
    assert.equal(checkedIn.status, 200);
    const savedSession = await Session.collection.findOne({ _id: new mongoose.Types.ObjectId(first._id) });
    assert.equal(savedSession.status, 'completed');
    assert(savedSession.startTime instanceof Date);
    assert(savedSession.endTime instanceof Date);
    assert.equal(savedSession.salaryEarned, undefined);
    assert.equal(savedSession.duration, undefined);
    const manual = await call('/api/attendance', teacher, {
      classId: String(cls._id), className: cls.name, date: '01/01/2020',
      instructor: teacher.name, instructorId: teacher._id,
      records: [{ studentName: student.name, status: 'Có mặt' }],
    });
    assert.equal(manual.status, 200);
    assert.equal((await call('/api/instructor/history/' + teacher._id, teacher)).status, 200);
    assert.equal((await call('/api/instructor/salary-history/' + teacher._id, teacher)).status, 404);
    assert.equal((await call('/api/user/instructor/history/' + teacher._id, teacher)).status, 404);
    assert.equal(await mongoose.connection.db.listCollections({ name: 'salaryhistories' }).hasNext(), false);
    const history = await (await call('/api/attendance', teacher)).json();
    assert(history.some(row => row.date === '01/01/2020' && row.studentName === student.name));
    const qrRow = history.find(row => row.method === 'qr' && row.studentId === String(student._id));
    for (const user of [student, teacher]) {
      const response = await call('/api/attendance/' + qrRow._id + '/details', user);
      assert.equal(response.status, 200);
      const detail = await response.json();
      assert.equal(detail.location.latitude, qrBody.location.latitude);
      assert.equal(detail.location.longitude, qrBody.location.longitude);
    }

    const second=await open();
    assert.equal(String((await current()).sourceSessionId), second._id);
    assert.equal((await call('/api/instructor/end/'+second._id,otherTeacher,{},'PUT')).status,403);
    assert.equal((await call('/api/instructor/end/'+second._id,teacher,{},'PUT')).status,200);
    assert((await current()).closedAt instanceof Date);
    assert.equal((await call('/api/instructor/qr/'+second._id,teacher)).status,400);

    const legacy=await Session.create({classId:cls._id,instructorId:teacher._id,source:'qr',date:schoolDate(),startTime:new Date(),status:'ongoing'});
    assert.equal((await call('/api/instructor/qr/'+legacy._id,teacher)).status,200);
    legacy.startTime=new Date(Date.now()-3*60*60000);await legacy.save();
    assert.equal((await call('/api/instructor/qr/'+legacy._id,teacher)).status,400,'Missing expiry cannot keep a stale QR session alive forever');
  } finally {if(server)await new Promise(r=>server.close(r));await mongoose.disconnect();await db.stop();}
});

