'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const desk = require('../src/controllers/partnerController');
const Appointment = require('../src/models/Appointment');
const queue = require('../src/controllers/queueController');
const key = crypto.randomBytes(32).toString('hex');
const partner = {id:'partner-one',name:'Test PHC'};
process.env.FACILITY_PARTNERS = JSON.stringify([{...partner,keyHash:crypto.createHash('sha256').update(key).digest('hex')}]);
process.env.ENCRYPTION_KEY = crypto.randomBytes(32).toString('hex');
const tokenNumber = 'GAC-1234567890ABCDEF';
function response() {
  return {status(n){this.code=n;return this;},json(body){this.body=body;}};
}
test('directory contains no keys and a patient cookie cannot authorize a desk',()=>{
  const res = response();
  desk.directory({},res);
  assert.deepEqual(res.body.data,[partner]);
  desk.authorize({get:()=>undefined},res,assert.fail);
  assert.equal(res.code,401);
  const req = {get:()=> 'Bearer '+key};
  desk.authorize(req,res,()=>{});
  assert.equal(req.partner.id,partner.id);
});
test('manual names cannot route a visit to a partner',async t=>{
  const res = response();
  const req = {app:{get:()=>null},body:{facility:partner.name},user:{selectedPhc:{name:partner.name}}};
  t.mock.method(Appointment,'create',async data=>({...data,tokenNumber,linkedAt:new Date(),hospitalRef:'hidden'}));
  await queue.bookAppointment(req,res,assert.fail);
  assert.equal(res.body.data.partner,false);
  req.user.selectedPhc = partner;
  await queue.bookAppointment(req,res,assert.fail);
  assert.equal(res.body.data.partner,true);
  assert.equal(res.body.data.hospitalRef,undefined);
});
test('link requires consent, scopes the active visit, encrypts the ID and prevents overwrites',async t=>{
  const body = {tokenNumber,recordId:'OPD-1042'};
  const req = {partner,method:'PUT',body,app:{get:()=>null}};
  const res = response();
  await desk.visit(req,res,assert.fail);
  assert.equal(res.code,400);
  body.consent = true;
  let linked;
  t.mock.method(Appointment,'findOneAndUpdate',async (query,update)=>{
    assert.equal(query.partnerId,partner.id);
    assert.equal(query.status,'confirmed');
    assert.equal(query.tokenNumber,tokenNumber);
    assert.ok(query.date.$gte);
    assert.equal(query.linkedAt,null);
    if (linked) return null;
    linked = update.$set;
    assert.ok(!JSON.stringify(linked).includes(body.recordId));
    return {...linked,patientName:'Parent',dependentName:'Child',patientId:'private'};
  });
  await desk.visit(req,res,assert.fail);
  assert.equal(res.body.data.recordId,body.recordId);
  assert.equal(res.body.data.name,'Child');
  assert.equal(res.body.data.patientId,undefined);
  await desk.visit(req,res,assert.fail);
  assert.equal(res.code,409);
});

test('weekly desk schedule is scoped and contains no identifiers or pass tokens',async t=>{
  const res = response();
  t.mock.method(Appointment,'find',query=>{
    assert.equal(query.partnerId,partner.id);
    assert.equal(query.status,'confirmed');
    assert.equal(query.date.$in.length,7);
    const [date] = query.date.$in;
    return {select(fields) {
      assert.equal(fields,'date slot linkedAt checkedInAt -_id');
      return {lean:async()=>[{date,slot:'09:00',patientName:'Private',tokenNumber,linkedAt:new Date()}]};
    }};
  });
  await desk.schedule({partner,query:{partnerId:'partner-two'}},res,assert.fail);
  const {data} = res.body;
  assert.equal(data.facility,partner.name);
  assert.equal(data.dates[0],data.now.slice(0,10));
  assert.equal(data.dates.length,7);
  assert.deepEqual(data.visits,[{date:data.dates[0],slot:'09:00',linked:true,checkedIn:false}]);
});

test('check-in requires a valid token and updates only a confirmed visit today once',async t=>{
  const res = response();
  const emit = t.mock.fn();
  const req = {partner,body:{tokenNumber:'other'},app:{get:()=>({emit})}};
  await desk.checkIn(req,res,assert.fail);
  assert.equal(res.code,400);
  req.body.tokenNumber = tokenNumber;
  let arrived;
  t.mock.method(Appointment,'findOneAndUpdate',async (query,update)=>{
    assert.deepEqual(query,{partnerId:partner.id,tokenNumber,status:'confirmed',checkedInAt:null,
      date:require('../src/validators/appointmentValidator').indiaClock().slice(0,10)});
    if (arrived) return null;
    arrived = update.$set.checkedInAt;
    return {checkedInAt:arrived,patientName:'Private'};
  });
  await desk.checkIn(req,res,assert.fail);
  assert.ok(arrived instanceof Date);
  assert.deepEqual(emit.mock.calls[0].arguments,['queue:update',{refresh:true,passes:true}]);
  assert.deepEqual(res.body.data,{checkedInAt:arrived});
  await desk.checkIn(req,res,assert.fail);
  assert.equal(res.code,409);
});
