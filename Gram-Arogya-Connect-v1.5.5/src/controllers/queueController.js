'use strict';

const crypto = require('node:crypto');
const Appointment = require('../models/Appointment');
const {toSvg} = require('../utils/qrSvg');
const {validDate, availableSlots, indiaClock} = require('../validators/appointmentValidator');

function partnerId(req,name) {
  return require('./partnerController').partners().find(p => p.id === req.user.selectedPhc?.id &&
    p.name === name && req.user.selectedPhc.name === name)?.id;
}

function facilityKey(req, name) {
  const partner = partnerId(req,name);
  if (partner) return 'PARTNER:' + partner;
  const selected = req.user.selectedPhc;
  // Preserve the identifiers of existing bookings across the provider change.
  return selected?.name === name && /^(?:google-[\w-]{1,255}|osm-(node|way|relation)-\d+)$/.test(selected.id)
    ? selected.id : name.toLowerCase().replace(/\s+/g, ' ');
}

function pass({facility, date, slot, dependentName, tokenNumber, status, partnerId, linkedAt, checkedInAt}) {
  return {facility, date, slot, dependentName, tokenNumber, status, partner:Boolean(partnerId), linkedAt, checkedInAt, qrSvg:toSvg(tokenNumber)};
}

async function getQueue(req,res,next) {
  try {
    const facility = String(req.query.facility || req.user.selectedPhc?.name || '').trim();
    const date = req.query.date || indiaClock().slice(0,10);
    if (!facility) return res.json({success:true,data:getSnapshot()});
    if (facility.length > 200 || !validDate(date)) return res.status(400).json({success:false,message:'Check facility and date.'});
    let dependentName;
    try {
      dependentName = decodeURIComponent(req.headers?.['x-visit-member'] || '').trim();
    } catch {
      return res.status(400).json({success:false,message:'Check the family member name.'});
    }
    if (dependentName.length > 100) return res.status(400).json({success:false,message:'Check the family member name.'});
    // Match both unique booking constraints without counting visits elsewhere in this queue.
    const key = facilityKey(req,facility);
    const patientId = req.user.patientId;
    const rows = await Appointment.find({date,status:'confirmed',$or:[
      {facilityKey:key},{patientId,dependentName}
    ]}).select('slot patientId dependentName facilityKey').sort({slot:1}).lean();
    const remaining = availableSlots(date);
    const upcoming = rows.filter(row => row.facilityKey === key && remaining.includes(row.slot));
    const position = upcoming.findIndex(row => row.patientId === patientId && (row.dependentName || '') === dependentName);
    res.json({success:true,data:{
      facility,date,totalInQueue:upcoming.length,
      queuePosition:position < 0 ? null : position + 1,
      available:remaining.filter(slot => !rows.some(row => row.slot === slot))
    }});
  } catch (error) {next(error);}
}

async function listAppointments(req,res,next) {
  try {
    const rows = await Appointment.find({patientId:req.user.patientId,status:'confirmed',date:{$gte:indiaClock().slice(0,10)}})
      .sort({date:1,slot:1}).lean();
    res.json({success:true,data:rows.map(pass)});
  } catch (error) {next(error);}
}

function notify(req) {
  // Connected browsers refetch only their own authenticated queue.
  req.app.get('io')?.emit('queue:update',{refresh:true});
}

async function bookAppointment(req,res,next) {
  try {
    const {facility,date,slot,dependentName} = req.body;
    const booking = await Appointment.create({
      patientId:req.user.patientId, patientName:req.user.name, dependentName,
      facility,partnerId:partnerId(req,facility),facilityKey:facilityKey(req,facility),date,slot,
      tokenNumber:'GAC-' + crypto.randomBytes(8).toString('hex').toUpperCase()
    });
    notify(req);
    res.status(201).json({success:true,data:pass(booking)});
  } catch (error) {
    if (error.code === 11000) return res.status(409).json({success:false,message:'This time is already booked. Please select another time.'});
    next(error);
  }
}

async function cancelAppointment(req,res,next) {
  try {
    const row = await Appointment.findOneAndUpdate({
      patientId:req.user.patientId,tokenNumber:req.params.tokenNumber,status:'confirmed',checkedInAt:null
    },{$set:{status:'cancelled'}},{new:true});
    if (!row) return res.status(404).json({success:false,message:'No active visit found.'});
    notify(req);
    res.json({success:true,data:{tokenNumber:row.tokenNumber,status:row.status}});
  } catch (error) { next(error); }
}

function getSnapshot() {return {facility:null,totalInQueue:0,queuePosition:null,available:[]};}
module.exports={getQueue,listAppointments,bookAppointment,cancelAppointment,getSnapshot};
