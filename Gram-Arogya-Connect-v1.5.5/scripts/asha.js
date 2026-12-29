'use strict';

// Run from a trusted server terminal after verifying the worker's identity.
require('dotenv').config();
const { randomUUID } = require('node:crypto');
const { mongoose } = require('../src/config/db');
const User = require('../src/models/User');

async function review(command, workerId, reviewer, reference) {
  const revoke = command === 'revoke';
  if (!reviewer || !/^[\w.-]{2,64}$/.test(reviewer) || (!revoke && !/^[A-F0-9]{12}$/.test(reference || ''))) {
    throw new Error('Use verify|reject WORKER_PID REVIEWER_CODE REFERENCE or revoke WORKER_PID REVIEWER_CODE');
  }
  const filter = { role: 'asha', patientId: workerId, ashaVerified: revoke };
  if (!revoke) {
    filter['ashaApplication.status'] = 'pending';
    filter['ashaApplication.reference'] = reference;
  }
  const account = await User.findOne(filter).select('ashaApplication').lean();
  if (!account) throw new Error('No matching application or worker in the required state.');
  const { staffCode, facilityCode, reference: ref } = account.ashaApplication || {};
  const approved = command === 'verify';
  if (approved && await User.exists({ role: 'patient', assignedWorkerId: workerId })) {
    throw new Error('Remove previous assignments before approval, then confirm fresh consent.');
  }
  const decision = revoke ? 'revoked' : approved ? 'verified' : 'rejected';
  const result = await User.updateOne({ ...filter, 'ashaApplication.reference': ref || null }, {
    $set: { ashaVerified: approved, 'ashaApplication.status': decision, sessionTokenHash: null, sessionExpiresAt: null },
    $push: { ashaReviews: { decision, reviewer, at: new Date(), staffCode, facilityCode, reference: ref } }
  });
  if (!result.matchedCount) throw new Error('Application changed. Check the current state.');
}

async function main([command, workerId, patientId, reference]) {
  const assigning = ['assign', 'unassign'].includes(command);
  if (command !== 'pending' && (!workerId || (assigning ? !patientId : !['verify', 'reject', 'revoke'].includes(command)))) {
    throw new Error('Usage: pending, verify|reject WORKER_PID REVIEWER_CODE REFERENCE, revoke WORKER_PID REVIEWER_CODE, assign|unassign WORKER_PID PATIENT_PID');
  }
  await mongoose.connect(process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/gram_arogya_connect_v15', { serverSelectionTimeoutMS: 5000 });
  await User.init();
  if (command === 'pending') {
    const rows = await User.find({ role: 'asha', 'ashaApplication.status': 'pending' })
      .select('patientId name loginId ashaApplication').sort({ 'ashaApplication.submittedAt': 1 }).lean();
    for (const { patientId, name, loginId, ashaApplication } of rows) {
      console.log(JSON.stringify({ patientId, name, loginId, ...ashaApplication }));
    }
    if (!rows.length) console.log('No pending applications.');
    return;
  }
  const worker = { role: 'asha', patientId: workerId };
  if (!assigning) {
    await review(command, workerId, patientId, reference);
  } else {
    const target = { role: 'patient', patientId };
    if (command === 'assign') {
      if (!await User.exists({ ...worker, ashaVerified: true })) throw new Error('Verify the worker first.');
      const result = await User.updateOne({ ...target, assignedWorkerId: null }, { $set: { assignedWorkerId: workerId, assignmentId: randomUUID() } });
      if (!result.matchedCount) throw new Error('Patient missing or already assigned. Unassign before transferring.');
    } else {
      const result = await User.updateOne({ ...target, assignedWorkerId: workerId }, { $unset: { assignedWorkerId: 1, assignmentId: 1 } });
      if (!result.matchedCount) throw new Error('Assignment not found.');
    }
  }
  console.log('Updated. Sign in again to refresh access.');
}

module.exports = { review };
if (require.main === module) main(process.argv.slice(2)).catch(error => {
  console.error(error.code === 11000 ? 'This PHC and staff code already have a verified account.' : error.message);
  process.exitCode = 1;
}).finally(() => mongoose.disconnect());
