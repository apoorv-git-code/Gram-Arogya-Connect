'use strict';

const assert = require('node:assert/strict');
const crypto = require('node:crypto');
process.env.ENCRYPTION_KEY = crypto.randomBytes(32).toString('hex');
const db = require('../src/config/db');
db.isDbConnected = () => true;
const User = require('../src/models/User');
const { Profile, toPlainProfile } = require('../src/models/Profile');
const { AshaSyncRecord, toPlainRecord } = require('../src/models/AshaSyncRecord');
const asha = require('../src/controllers/ashaController');
const { review } = require('../scripts/asha');
const sync = require('../src/controllers/syncController');
const profiles = require('../src/controllers/authController');
const userAuth = require('../src/controllers/userAuthController');
const { validateSyncBatch } = require('../src/validators/syncValidator');
const router = require('../src/routes/api');

async function call(handler, user, body = {}) {
  const response = {
    statusCode: 200,
    status(code) { this.statusCode = code; return this; },
    json(payload) { this.payload = payload; },
    setHeader() {}
  };
  await handler({ user, body }, response, error => {
    if (error) throw error;
    response.allowed = true;
  });
  return response;
}

async function test() {
  for (const layer of router.stack.filter(item => ['/sync/asha', '/asha/patients'].includes(item.route?.path))) {
    const [auth, access] = layer.route.stack;
    assert.equal(auth.handle, userAuth.requireAuth);
    assert.equal(access.handle, asha.requireAsha);
  }
  const user = { role: 'asha', patientId: 'worker-1', ashaVerified: true };
  assert.equal((await call(asha.requireAsha, user)).allowed, true);
  for (const denied of [null, { ...user, ashaVerified: false }, { ...user, role: 'patient' }]) {
    assert.equal((await call(asha.requireAsha, denied)).statusCode, 403);
  }

  User.exists = async () => false;
  User.create = async data => ({ ...data, save: async () => {} });
  const registration = await call(userAuth.register, null, {
    name: 'Test', password: 'test-password', loginId: 'asha@example.com', role: 'asha',
    ashaVerified: true, assignedWorkerId: 'worker-1'
  });
  assert.equal(registration.payload.data.ashaVerified, false);

  const applicant = { ...user, _id: '1', ashaVerified: false };
  const codes = { staffCode: 'as-42', facilityCode: 'phc-07', status: 'verified', ashaVerified: true };
  assert.equal((await call(asha.apply, user, codes)).statusCode, 403);
  assert.equal((await call(asha.apply, { ...applicant, role: 'patient' }, codes)).statusCode, 403);
  assert.equal((await call(asha.apply, applicant, { ...codes, staffCode: {} })).statusCode, 400);
  let update;
  User.updateOne = async (filter, changes) => {
    assert.equal(filter._id, applicant._id);
    assert.equal(filter.role, 'asha');
    assert.deepEqual(filter['ashaApplication.status'], { $in: [null, 'rejected', 'revoked'] });
    update = changes;
    return { matchedCount: 1 };
  };
  const application = (await call(asha.apply, applicant, codes)).payload.data;
  assert.deepEqual(update, { $set: { ashaApplication: application } });
  assert.equal(application.status, 'pending');
  assert.equal(application.staffCode, 'AS-42');
  assert.equal(application.facilityCode, 'PHC-07');
  assert.match(application.reference, /^[A-F0-9]{12}$/);
  User.updateOne = async () => ({ matchedCount: 0 });
  assert.equal((await call(asha.apply, applicant, codes)).statusCode, 409);
  User.findOne = filter => ({ select() { return this; }, async lean() {
    return filter.ashaVerified || filter['ashaApplication.reference'] === application.reference
      ? { ashaApplication: application } : null;
  } });
  await assert.rejects(review('verify', user.patientId, 'lead', 'BAD'), /REFERENCE/);
  User.exists = async () => true;
  await assert.rejects(review('verify', user.patientId, 'lead', application.reference), /assignments/);
  User.exists = async () => false;
  for (const action of ['verify', 'reject', 'revoke']) {
    User.updateOne = async (filter, changes) => {
      assert.equal(filter['ashaApplication.reference'], application.reference);
      assert.equal(filter.ashaVerified, action === 'revoke');
      if (action !== 'revoke') assert.equal(filter['ashaApplication.status'], 'pending');
      assert.equal(changes.$set.ashaVerified, action === 'verify');
      assert.equal(changes.$set.sessionTokenHash, null);
      assert.equal(changes.$push.ashaReviews.reviewer, 'lead');
      return { matchedCount: 1 };
    };
    await review(action, user.patientId, 'lead', application.reference);
  }

  const assignmentId = crypto.randomUUID();
  const patient = { name: 'Patient', patientId: 'patient-2', assignmentId };
  const records = new Map();
  const query = rows => ({ sort() { return this; }, limit() { return this; }, select() { return this; }, async lean() { return rows; } });
  User.find = filter => {
    assert.equal(filter.assignedWorkerId, user.patientId);
    assert.equal(filter.role, 'patient');
    return query([patient]);
  };
  AshaSyncRecord.updateOne = async (filter, update) => {
    if (!records.has(filter.clientRecordId)) records.set(filter.clientRecordId, update.$setOnInsert);
  };
  AshaSyncRecord.find = filter => {
    assert.deepEqual(filter, { workerId: user.patientId, assignmentId: { $in: [assignmentId] } });
    return query([...records.values()]);
  };
  Profile.aggregate = async pipeline => {
    assert.deepEqual(pipeline[0].$match.patientId.$in, [patient.patientId]);
    return [];
  };
  const visit = {
    clientRecordId: crypto.randomUUID(), assignmentId, visitDate: new Date().toISOString(),
    patientId: 'other', workerId: 'other', patientName: 'extra'
  };
  const other = { ...visit, clientRecordId: crypto.randomUUID(), assignmentId: crypto.randomUUID() };
  const body = { records: [visit, other] };
  assert.equal((await call(validateSyncBatch, user, body)).allowed, true);
  assert.equal((await call(validateSyncBatch, user, { records: [{}] })).statusCode, 400);
  for (let attempt = 0; attempt < 2; attempt++) {
    const result = (await call(sync.syncAshaRecords, user, body)).payload.data;
    assert.deepEqual(result.accepted, [visit.clientRecordId]);
    assert.deepEqual(result.rejected, [other.clientRecordId]);
  }
  assert.equal(records.size, 1);
  const document = [...records.values()][0];
  assert.equal(document.workerId, user.patientId);
  assert.equal(toPlainRecord(document).patientId, patient.patientId);
  assert.equal(toPlainRecord(document).patientName, undefined);
  assert.equal((await call(asha.patients, user)).payload.data[0].lastVisit, visit.visitDate);
  assert.equal((await call(sync.getSyncHistory, user)).payload.data.records.length, 1);

  const saved = [];
  Profile.updateOne = async (_, update) => saved.push(toPlainProfile(update.$setOnInsert));
  Profile.findOne = () => query(null);
  const input = { patientId: 'other', clientRecordId: 'chosen', ashaVerified: true, conditions: 'One, Two', abhaId: '12345678901234' };
  await call(profiles.saveProfile, patient, input);
  await call(profiles.saveProfileBatch, patient, { profiles: [input] });
  assert.equal(saved.length, 2);
  for (const profile of saved) {
    assert.equal(profile.patientId, patient.patientId);
    assert.equal(profile.ashaVerified, undefined);
    assert.equal(profile.abhaId, undefined);
    assert.equal(profile.abhaIdMasked, '91-XXXX-XXXX-1234');
    assert.deepEqual(profile.chronicConditions, ['One', 'Two']);
    assert.notEqual(profile.clientRecordId, input.clientRecordId);
  }
  console.log('Worker access, assignment, visit sync, and profile isolation tests passed.');
}

test().catch(error => { console.error(error); process.exitCode = 1; });
