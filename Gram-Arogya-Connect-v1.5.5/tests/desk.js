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
