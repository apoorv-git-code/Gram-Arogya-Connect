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
    assert.deepEqual(query.$or,[{facilityKey:'example phc'},{patientId:'p',dependentName:''}]);
    return {select(){return this;},sort(){return this;},lean(){return [
      {slot:'09:00',patientId:'other',facilityKey:'example phc'},
      {slot:'11:30',patientId:'p',facilityKey:'example phc'}
    ];}};
  });
  const res = response();
  await queue.getQueue(req,res,assert.fail);
  assert.equal(res.payload.data.queuePosition,2);
  assert.equal(res.payload.data.available.includes('09:00'),false);
  assert.equal(JSON.stringify(res.payload).includes('other'),false);
});

test('queue position belongs to the active member and conflicts elsewhere only block time',async t => {
  const dependentName = 'सुमन देवी';
  const facilityKey = 'example phc';
  t.mock.method(Appointment,'find',query => {
    assert.deepEqual(query.$or,[{facilityKey},{patientId:'p',dependentName}]);
    return {select(){return this;},sort(){return this;},lean(){return [
      {slot:'09:00',patientId:'p',facilityKey,dependentName:''},
      {slot:'11:30',patientId:'p',facilityKey:'elsewhere',dependentName},
      {slot:'14:00',patientId:'p',facilityKey,dependentName}
    ];}};
  });
  const res = response();
  await queue.getQueue({...req,headers:{'x-visit-member':encodeURIComponent(dependentName)}},res,assert.fail);
  assert.equal(res.payload.data.queuePosition,2);
  assert.equal(res.payload.data.totalInQueue,2);
  assert.deepEqual(res.payload.data.available,['15:30','17:00','18:30']);
  assert.equal(JSON.stringify(res.payload).includes(dependentName),false);
});

test('malformed or oversized member headers are rejected before queue lookup',async t => {
  t.mock.method(Appointment,'find',assert.fail);
  for (const value of ['%AA','a'.repeat(101)]) {
    const res = response();
    await queue.getQueue({...req,headers:{'x-visit-member':value}},res,assert.fail);
    assert.equal(res.code,400);
  }
});

test('concurrent slot collision is 409 and cancellation is scoped to patient',async t => {
  t.mock.method(Appointment,'create',async () => {throw Object.assign(new Error(),{code:11000});});
  const res = response();
  await queue.bookAppointment(req,res,assert.fail);
  assert.equal(res.code,409);
  t.mock.method(Appointment,'findOneAndUpdate',async query => {
    assert.deepEqual(query,{patientId:'p',tokenNumber:'test',status:'confirmed',checkedInAt:null});
    return null;
  });
  await queue.cancelAppointment({...req,params:{tokenNumber:'test'}},res,assert.fail);
  assert.equal(res.code,404);
});

test('Overpass lookup rounds coordinates, filters missing names and sorts nodes and ways',async t => {
  const mock = t.mock.method(global,'fetch',async () => ({ok:true,json:async()=>({elements:[
    {type:'node',id:1,tags:{name:'Clinic'},lat:18.6,lon:73.9},
    {type:'way',id:2,tags:{'name:mr':'दवाखाना'},center:{lat:18.5,lon:73.9}},
    {type:'node',id:3,lat:18.5,lon:73.9}
  ]})}));
  const res = response();
  await nearby({query:{lat:'18.500123',lng:'73.9'}},res);
  const [url,options] = mock.mock.calls[0].arguments;
  assert.equal(url,'https://overpass-api.de/api/interpreter');
  assert.equal(options.method,'POST');
  assert.ok(options.body.get('data').includes('(around:25000,18.500,73.900)'));
  assert.deepEqual(res.payload.data.map(f=>f.id),['osm-way-2','osm-node-1']);
  assert.equal(res.payload.data[0].name,'दवाखाना');
  assert.ok(res.payload.data[0].distanceKm < 0.02);
});

test('invalid coordinates and place text make no network calls',async t => {
  const mock = t.mock.method(global,'fetch',async () => {});
  for (const query of [{q:'Pune'},{lat:'0bad',lng:'1'},{lat:'',lng:'1'},{lat:'0',lng:'181'}]) {
    const res = response();
    await nearby({query},res);
    assert.equal(res.code,400);
  }
  assert.equal(mock.mock.calls.length,0);
});

test('directory failures do not expose provider details',async t => {
  t.mock.method(global,'fetch',async () => ({ok:false,status:429}));
  const res = response();
  await nearby({query:{lat:'0',lng:'0'}},res);
  assert.equal(res.code,502);
  assert.deepEqual(res.payload.data,[]);
});

test('directory and manual selection save only facility identity',async () => {
  const {saveLocation} = require('../src/controllers/userAuthController');
  const user = {save:async()=>{}};
  for (const selected of [{id:'osm-way-42',name:'Clinic'},{name:'Village PHC'}]) {
    const res = response();
    await saveLocation({user,body:{selectedPhc:{...selected,lat:18,lng:73}}},res,assert.fail);
    assert.equal(res.code,200);
    assert.deepEqual(res.payload.data.selectedPhc,selected);
  }
});

test('no dispatch integration never returns a success or ETA',() => {
  const res = response();
  dispatch(req,res);
  assert.equal(res.code,503);
  assert.equal(res.payload.success,false);
});
