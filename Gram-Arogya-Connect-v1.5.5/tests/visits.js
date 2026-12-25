'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const queue = require('../src/controllers/queueController');
const Appointment = require('../src/models/Appointment');
const {indiaClock, validDate, availableSlots,validateAppointment} = require('../src/validators/appointmentValidator');
const {dispatch} = require('../src/controllers/sosController');
const {nearby} = require('../src/controllers/facilityController');

const tomorrow = indiaClock(Date.now()+86400000).slice(0,10);
const body = {facility:'Example PHC',slot:'14:00',date:tomorrow,dependentName:'Test child'};
const req = {body,user:{patientId:'p',name:'Parent'},app:{get:()=>null},query:body};
function response() {
  return {code:200,status(n){this.code=n;return this;},json(payload){this.payload=payload;}};
}

test('India dates cross midnight, reject invalid days and exclude elapsed slots',() => {
  const now = Date.parse('2026-01-31T18:31:00Z');
  assert.equal(indiaClock(now),'2026-02-01T00:01');
  assert.equal(validDate('2026-01-31',now),false);
  assert.equal(validDate('2026-02-08',now),false);
  assert.equal(validDate('2026-02-07',now),true);
  assert.equal(validDate('2026-02-29',Date.parse('2026-02-27')),false);
  assert.deepEqual(availableSlots('2026-02-01',Date.parse('2026-02-01T11:30Z')),['18:30']);
  const res = response();
  validateAppointment({body:{...body,date:null}},res,assert.fail);
  assert.equal(res.code,400);
});

test('visit pass retains selected date and member, QR contains token only',async t => {
  const res = response();
  t.mock.method(Appointment,'create',async booking => ({...booking,status:'confirmed'}));
  await queue.bookAppointment(req,res,assert.fail);
  assert.equal(res.code,201);
  const data = res.payload.data;
  assert.equal(data.date,tomorrow);
  assert.equal(data.dependentName,'Test child');
  assert.equal(data.qrSvg,require('../src/utils/qrSvg').toSvg(data.tokenNumber));
  assert.equal(data.patientId,undefined);
});

test('queue excludes occupied slots and other patients’ identifiers',async t => {
  t.mock.method(Appointment,'find',query => {
    assert.equal(query.date,tomorrow);
    assert.equal(query.facilityKey,'example phc');
    return {select(){return this;},sort(){return this;},lean(){return [{slot:'09:00',patientId:'other'},{slot:'11:30',patientId:'p'}];}};
  });
  const res = response();
  await queue.getQueue(req,res,assert.fail);
  assert.equal(res.payload.data.queuePosition,2);
  assert.equal(res.payload.data.available.includes('09:00'),false);
  assert.equal(JSON.stringify(res.payload).includes('other'),false);
});

test('concurrent slot collision is 409 and cancellation is scoped to patient',async t => {
  t.mock.method(Appointment,'create',async () => {throw Object.assign(new Error(),{code:11000});});
  const res = response();
  await queue.bookAppointment(req,res,assert.fail);
  assert.equal(res.code,409);
  t.mock.method(Appointment,'findOneAndUpdate',async query => {
    assert.deepEqual(query,{patientId:'p',tokenNumber:'test',status:'confirmed'});
    return null;
  });
  await queue.cancelAppointment({...req,params:{tokenNumber:'test'}},res,assert.fail);
  assert.equal(res.code,404);
});

test('nearby results sort by distance without external requests',async t => {
  t.mock.method(global,'fetch',async () => ({ok:true,json:async()=>({elements:[1,0].map(lat=>({id:lat,type:'node',tags:{name:'Clinic'},lat,lon:0}))})}));
  const res = response();
  await nearby({query:{lat:'0',lng:'0'}},res);
  assert.equal(res.payload.data[0].distanceKm,0);
  assert.ok(res.payload.data[1].distanceKm > 110);
});

test('no dispatch integration never returns a success or ETA',() => {
  const res = response();
  dispatch(req,res);
  assert.equal(res.code,503);
  assert.equal(res.payload.success,false);
});