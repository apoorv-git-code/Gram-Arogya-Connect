'use strict';

const User = require('../models/User');
const { randomBytes } = require('node:crypto');
const { Profile, toPlainProfile } = require('../models/Profile');
const { AshaSyncRecord, toPlainRecord } = require('../models/AshaSyncRecord');

function requireAsha(req, res, next) {
  if (req.user?.role !== 'asha' || req.user.ashaVerified !== true || !req.user.patientId) {
    return res.status(403).json({ success: false, message: 'Verified ASHA worker access required.' });
  }
  next();
}

async function apply(req, res, next) {
  if (req.user?.role !== 'asha' || req.user.ashaVerified) {
    return res.status(403).json({ success: false, message: 'Only unverified ASHA workers may apply.' });
  }
  const code = value => typeof value === 'string' && /^[A-Za-z0-9][A-Za-z0-9./_-]{1,39}$/.test(value.trim())
    ? value.trim().toUpperCase() : null;
  const staffCode = code(req.body?.staffCode);
  const facilityCode = code(req.body?.facilityCode);
  if (!staffCode || !facilityCode) {
    return res.status(400).json({ success: false, message: 'Enter valid staff and facility codes.' });
  }
  const application = {
    staffCode, facilityCode, status: 'pending',
    reference: randomBytes(6).toString('hex').toUpperCase(), submittedAt: new Date()
  };
  try {
    const result = await User.updateOne({
      _id: req.user._id, role: 'asha', ashaVerified: { $ne: true },
      'ashaApplication.status': { $in: [null, 'rejected', 'revoked'] }
    }, { $set: { ashaApplication: application } });
    if (!result.matchedCount) return res.status(409).json({ success: false, message: 'Check your current application before applying again.' });
    res.status(201).json({ success: true, data: application });
  } catch (error) { next(error); }
}

async function assignments(workerId) {
  return User.find({ role: 'patient', assignedWorkerId: workerId, assignmentId: { $exists: true } })
    .select('name patientId assignmentId selectedPhc').sort({ name: 1 }).lean();
}

async function patients(req, res, next) {
  try {
    const workerId = req.user.patientId;
    const users = await assignments(workerId);
    const [profiles, visits] = await Promise.all([
      Profile.aggregate([
        { $match: { patientId: { $in: users.map(u => u.patientId) } } },
        { $sort: { createdAt: -1 } },
        { $group: { _id: '$patientId', latest: { $first: '$$ROOT' } } }
      ]),
      AshaSyncRecord.find({ workerId, assignmentId: { $in: users.map(u => u.assignmentId) } }).lean()
    ]);
    const details = new Map(profiles.map(item => [item._id, toPlainProfile(item.latest)]));
    const latest = new Map();
    for (const doc of visits) {
      const visit = toPlainRecord(doc);
      if (visit && visit.visitDate > (latest.get(doc.assignmentId) || '')) latest.set(doc.assignmentId, visit.visitDate);
    }
    const data = users.map(u => {
      const profile = details.get(u.patientId);
      return {
        assignmentId: u.assignmentId, patientId: u.patientId, name: profile?.name || u.name,
        village: profile?.village || '', bloodGroup: profile?.bloodGroup || '',
        conditions: profile?.chronicConditions || profile?.conditions || [], allergies: profile?.allergies || [],
        primaryHealthCenter: profile?.primaryHealthCenter || u.selectedPhc?.name || '',
        age: profile?.age ?? null, lastVisit: latest.get(u.assignmentId) || null
      };
    });
    res.json({ success: true, data });
  } catch (error) { next(error); }
}

module.exports = { requireAsha, patients, assignments, apply };
