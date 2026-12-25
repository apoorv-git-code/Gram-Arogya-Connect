'use strict';

// Run from a trusted server terminal after verifying the worker's identity.
require('dotenv').config();
const { randomUUID } = require('node:crypto');
const { mongoose } = require('../src/config/db');
const User = require('../src/models/User');

async function main([command, workerId, patientId]) {
  const assigning = ['assign', 'unassign'].includes(command);
  if (!workerId || (assigning ? !patientId : !['verify', 'revoke'].includes(command))) {
    throw new Error('Usage: node scripts/asha.js verify|revoke WORKER_PID or assign|unassign WORKER_PID PATIENT_PID');
  }
  await mongoose.connect(process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/gram_arogya_connect_v15', { serverSelectionTimeoutMS: 5000 });
  const worker = { role: 'asha', patientId: workerId };
  if (!assigning) {
    const result = await User.updateOne(worker, { $set: { ashaVerified: command === 'verify', sessionTokenHash: null, sessionExpiresAt: null } });
    if (!result.matchedCount) throw new Error('Worker account not found.');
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

main(process.argv.slice(2)).catch(error => {
  console.error(error.message);
  process.exitCode = 1;
}).finally(() => mongoose.disconnect());
