'use strict';

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function isValidVisitRecordShape(record) {
  return record && typeof record.assignmentId === 'string' && uuid.test(record.assignmentId)
    && typeof record.clientRecordId === 'string' && uuid.test(record.clientRecordId)
    && typeof record.visitDate === 'string' && Number.isFinite(Date.parse(record.visitDate))
    && new Date(record.visitDate).toISOString() === record.visitDate;
}

function validateSyncBatch(req, res, next) {
  const records = req.body?.records;
  if (!Array.isArray(records) || !records.length || records.length > 100 || !records.every(isValidVisitRecordShape)) {
    return res.status(400).json({ success: false, message: 'Send 1–100 visits with assignment and record UUIDs and ISO timestamps.' });
  }
  next();
}

module.exports = { validateSyncBatch, isValidVisitRecordShape };
