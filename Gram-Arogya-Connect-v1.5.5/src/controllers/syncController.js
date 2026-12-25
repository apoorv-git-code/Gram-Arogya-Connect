'use strict';

const crypto = require('node:crypto');
const { AshaSyncRecord, buildEncryptedDoc, toPlainRecord } = require('../models/AshaSyncRecord');
const { assignments } = require('./ashaController');
const offlineQueue = require('../utils/offlineQueue');

async function persist(doc) {
  await AshaSyncRecord.updateOne({ clientRecordId: doc.clientRecordId }, { $setOnInsert: doc }, { upsert: true });
}
// Drain pre-upgrade encrypted records. New clients retain visits until Mongo acknowledges them.
offlineQueue.registerSaver('ashaSyncRecord', persist);

async function syncAshaRecords(req, res, next) {
  try {
    const workerId = req.user.patientId;
    const roster = new Map((await assignments(workerId)).map(u => [u.assignmentId, u.patientId]));
    const accepted = [];
    const rejected = [];
    for (const { assignmentId, clientRecordId, visitDate } of req.body.records) {
      const patientId = roster.get(assignmentId);
      if (!patientId) {
        rejected.push(clientRecordId);
        continue;
      }
      await persist(buildEncryptedDoc({
        workerId, patientId, assignmentId, visitDate, clientRecordId: [workerId, assignmentId, clientRecordId].join(':'),
        deviceId: 'web', syncId: crypto.randomUUID(), receivedAt: new Date().toISOString()
      }));
      accepted.push(clientRecordId);
    }
    return res.json({ success: true, data: { accepted, rejected, recordsSyncedNow: accepted.length } });
  } catch (error) { next(error); }
}

async function getSyncHistory(req, res, next) {
  try {
    const workerId = req.user.patientId;
    const ids = (await assignments(workerId)).map(u => u.assignmentId);
    const docs = await AshaSyncRecord.find({ workerId, assignmentId: { $in: ids } }).sort({ createdAt: -1 }).limit(200).lean();
    const records = docs.map(toPlainRecord).filter(Boolean);
    res.json({ success: true, data: { totalRecordsSynced: records.length, records } });
  } catch (error) { next(error); }
}

module.exports = { syncAshaRecords, getSyncHistory };
