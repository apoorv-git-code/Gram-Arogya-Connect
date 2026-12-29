'use strict';
const crypto = require('node:crypto');
const Appointment = require('../models/Appointment');
const {indiaClock} = require('../validators/appointmentValidator');
const {encryptField,decryptField} = require('../utils/encryption');

function partners() {
  const rows = JSON.parse(process.env.FACILITY_PARTNERS || '[]');
  if (!Array.isArray(rows) || rows.some(p => !p || typeof p.id !== 'string' ||
      !/^partner-[a-z0-9-]{1,64}$/.test(p.id) || typeof p.name !== 'string' ||
      !p.name.trim() || p.name !== p.name.trim() || p.name.length > 200 ||
      typeof p.keyHash !== 'string' || !/^[a-f0-9]{64}$/.test(p.keyHash)) ||
      ['id','keyHash'].some(k => new Set(rows.map(p => p[k])).size !== rows.length)) {
    throw new Error('Invalid facility configuration');
  }
  return rows;
}

function directory(req,res) {
  res.json({data:partners().map(({id,name}) => ({id,name}))});
}

function authorize(req,res,next) {
  const key = /^Bearer ([a-f0-9]{64})$/.exec(req.get('Authorization') || '')?.[1];
  if (key) {
    const digest = crypto.createHash('sha256').update(key).digest();
    req.partner = partners().find(p => crypto.timingSafeEqual(digest,Buffer.from(p.keyHash,'hex')));
  }
  if (!req.partner) return res.status(401).json({message:'Check your facility key.'});
  next();
}

async function visit(req,res,next) {
  try {
    const {tokenNumber,recordId,consent} = req.body || {};
    if (typeof tokenNumber !== 'string' || !/^GAC-[A-F0-9]{16}$/.test(tokenNumber))
      return res.status(400).json({message:'Enter the visit pass token.'});
    const query = {tokenNumber,partnerId:req.partner.id,status:'confirmed',date:{$gte:indiaClock().slice(0,10)}};
    let row;
    if (req.method === 'PUT') {
      if (consent !== true || typeof recordId !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9._/-]{0,63}$/.test(recordId))
        return res.status(400).json({message:'Confirm identity and consent and enter a valid hospital record number.'});
      if (!/^[a-f0-9]{64}$/i.test(process.env.ENCRYPTION_KEY || ''))
        return res.status(503).json({message:'A stable encryption key is required.'});
      row = await Appointment.findOneAndUpdate({...query,linkedAt:null},
        {$set:{hospitalRef:encryptField(recordId),linkedAt:new Date()}},{new:true});
      if (!row) return res.status(409).json({message:'Pass unavailable or already linked. Check the pass again.'});
      req.app.get('io')?.emit('queue:update',{refresh:true,passes:true});
    } else {
      row = await Appointment.findOne(query);
    }
    if (!row) return res.status(404).json({message:'No active pass for this facility.'});
    const reference = row.linkedAt ? decryptField(row.hospitalRef) : null;
    if (row.linkedAt && !reference) return res.status(503).json({message:'Record reference unavailable.'});
    res.json({data:{facility:req.partner.name,name:row.dependentName || row.patientName,
      date:row.date,slot:row.slot,linkedAt:row.linkedAt || null,recordId:reference}});
  } catch (error) {next(error);}
}
module.exports = {partners,directory,authorize,visit};
