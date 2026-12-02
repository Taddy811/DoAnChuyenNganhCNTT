const path = require('node:path');
const { parseArgs } = require('node:util');
const { mongo: { MongoClient } } = require('mongoose');

const retiredCollections = ['salaryhistories', 'attendancephotos', 'faceprofiles', 'privacyrequests'];
const legacyPhoto = {
  method: { $in: [null, ''] },
  $or: [
    { consentVersion: 'attendance-photo-v1' },
    {
      photoSubmissionId: { $type: 'objectId' },
      note: 'Đã gửi ảnh điểm danh; chờ Admin xác nhận',
    },
  ],
};

const reviewFields = { photoSubmissionId: '', reviewedBy: '', reviewedAt: '', reviewReason: '' };
const sessionFields = { salaryEarned: '', duration: '' };
const anyField = fields => ({
  $or: Object.keys(fields).map(field => ({ [field]: { $exists: true } })),
});
const withoutSession = { sessionId: { $in: [null, ''] } };
const oldSessionId = { $convert: { input: '$faceSessionId', to: 'objectId', onError: null, onNull: null } };
const linkToMove = { ...withoutSession, $expr: { $ne: [oldSessionId, null] } };
const unresolvedLink = {
  ...withoutSession,
  faceSessionId: { $exists: true, $nin: [null, ''] },
  $expr: { $eq: [oldSessionId, null] },
};
const removableLink = {
  faceSessionId: { $exists: true },
  $nor: [withoutSession],
};
const emptyOldLink = { faceSessionId: { $exists: true, $in: [null, ''] } };

async function cleanDatabase(db, { expectedDatabase, apply = false, report = () => {} }) {
  if (!expectedDatabase || db.databaseName !== expectedDatabase) {
    throw new Error('Tên database không khớp với --database.');
  }

  const metadata = await db.listCollections({}, { nameOnly: true }).toArray();
  const catalog = new Map(metadata.map(({ name, type }) => [name, type]));
  if (!['attendances', 'sessions', 'users', 'classes'].some(name => catalog.has(name))) {
    throw new Error('Database không có collection chính nào của Student LMS.');
  }
  for (const name of [...retiredCollections, 'attendances', 'sessions']) {
    if (catalog.has(name) && catalog.get(name) !== 'collection') {
      throw new Error('Đối tượng MongoDB không phải collection thông thường: ' + name);
    }
  }

  const attendance = db.collection('attendances');
  const sessions = db.collection('sessions');
  const deleteGroups = { face: { method: 'face' }, photo: { method: 'photo' }, legacyPhoto };
  const survivors = { $nor: Object.values(deleteGroups) };
  const count = (collection, filter) => catalog.has(collection.collectionName) ? collection.countDocuments(filter) : 0;
  const plan = { database: db.databaseName, deleteAttendance: {}, dropCollections: {} };
  for (const [label, filter] of Object.entries(deleteGroups)) {
    plan.deleteAttendance[label] = await count(attendance, filter);
  }
  for (const name of retiredCollections) {
    plan.dropCollections[name] = { exists: catalog.has(name), documents: await count(db.collection(name), {}) };
  }
  plan.moveLegacySessionLink = await count(attendance, { $and: [survivors, linkToMove] });
  plan.clearRedundantSessionLink = await count(attendance, {
    $and: [survivors, { $or: [removableLink, emptyOldLink] }],
  });
  plan.keepUnresolvedSessionLink = await count(attendance, { $and: [survivors, unresolvedLink] });
  plan.clearReviewFields = await count(attendance, { $and: [survivors, anyField(reviewFields)] });
  plan.clearSalaryFields = await count(sessions, anyField(sessionFields));
  report('before', plan);
  if (!apply) return { plan };

  const changes = { deleteAttendance: {}, dropCollections: {} };
  for (const [label, filter] of Object.entries(deleteGroups)) {
    const deleted = catalog.has('attendances') ? (await attendance.deleteMany(filter)).deletedCount : 0;
    changes.deleteAttendance[label] = deleted;
    report('deletedAttendance', { group: label, documents: deleted });
  }

  if (catalog.has('attendances')) {
    const moved = await attendance.updateMany(linkToMove, [
      { $set: { sessionId: oldSessionId } },
      { $unset: 'faceSessionId' },
    ]);
    changes.moveLegacySessionLink = moved.modifiedCount;
    report('movedSessionLink', moved.modifiedCount);
    const cleared = await attendance.updateMany(
      { $or: [removableLink, emptyOldLink] },
      { $unset: { faceSessionId: '' } },
    );
    changes.clearRedundantSessionLink = cleared.modifiedCount;
    report('clearedRedundantSessionLink', cleared.modifiedCount);
    const cleanedReviews = await attendance.updateMany(anyField(reviewFields), { $unset: reviewFields });
    changes.clearReviewFields = cleanedReviews.modifiedCount;
    report('clearedReviewFields', cleanedReviews.modifiedCount);
  }

  if (catalog.has('sessions')) {
    const cleanedSessions = await sessions.updateMany(anyField(sessionFields), { $unset: sessionFields });
    changes.clearSalaryFields = cleanedSessions.modifiedCount;
    report('clearedSalaryFields', cleanedSessions.modifiedCount);
  }

  for (const name of retiredCollections) {
    if (!catalog.has(name)) continue;
    const collection = db.collection(name);
    const { deletedCount } = await collection.deleteMany({});
    report('deletedCollectionDocuments', { collection: name, documents: deletedCount });
    await collection.drop();
    changes.dropCollections[name] = deletedCount;
    report('droppedCollection', name);
  }
  report('complete', { database: db.databaseName, ...changes });
  return { plan, changes };
}

async function main() {
  const { values } = parseArgs({ options: { database: { type: 'string' }, apply: { type: 'boolean' } } });
  if (!values.database) throw new Error('Cần chỉ định --database <tên database>. Thêm --apply để xóa.');
  require('dotenv').config({ path: path.join(__dirname, '../.env'), quiet: true });
  if (!process.env.MONGO_URI) throw new Error('Thiếu MONGO_URI.');
  const client = new MongoClient(process.env.MONGO_URI, { serverSelectionTimeoutMS: 4000 });
  try {
    const db = client.db();
    if (db.databaseName !== values.database) throw new Error('Tên database từ MONGO_URI không khớp với --database.');
    await client.connect();
    await cleanDatabase(db, {
      expectedDatabase: values.database,
      apply: values.apply,
      report: (step, data) => console.log(JSON.stringify({ step, data })),
    });
  } finally {
    await client.close();
  }
}

if (require.main === module) {
  main().catch(error => {
    if (error.name === 'MongoServerSelectionError') {
      const code = error.cause?.code ?? (error.message.match(/\b(?:EACCES|ECONNREFUSED|ENOTFOUND)\b/) || [])[0];
      console.error('Không kết nối được MongoDB' + (code ? ' (' + code + ')' : '') + '.');
    } else if (error.name.startsWith('Mongo')) {
      console.error('MongoDB trả lỗi ' + error.name + (error.code ? ' (' + error.code + ')' : '') + '.');
    } else {
      console.error(error.message);
    }
    process.exitCode = 1;
  });
}

module.exports = { cleanDatabase };
