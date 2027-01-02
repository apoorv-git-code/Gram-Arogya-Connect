'use strict';

const {test} = require('node:test');
const assert = require('node:assert/strict');
const {nearby,suggestions} = require('../src/controllers/facilityController');

const partner = {id:'partner-health',name:'Example PHC'};
process.env.FACILITY_PARTNERS = JSON.stringify([{...partner,keyHash:'a'.repeat(64)}]);
const response = {json:body => body.data};
const request = sessionTokenHash => ({
  user:{sessionTokenHash,selectedPhc:{name:'Private entry'}},
  query:{lat:'18.5',lng:'73.9'}
});
const hospital = id => ({type:'node',id,lat:18.5,lon:73.9,tags:{name:'Clinic '+id}});

test('directory serves only public names from partners and this session’s nearby search',async t => {
  const elements = [hospital(1),hospital(1),{...hospital(2),tags:{'name:mr':'दवाखाना'}},
    {...hospital(3),tags:{}}];
  const fetch = t.mock.method(global,'fetch',async () => ({ok:true,json:async()=>({elements})}));
  const a = request('first');
  assert.deepEqual(suggestions(a,response),[partner]);
  await nearby(a,response);
  assert.deepEqual(suggestions(a,response),[partner,
    {id:'osm-node-1',name:'Clinic 1'},{id:'osm-node-2',name:'दवाखाना'}]);
  assert.deepEqual(suggestions(request('second'),response),[partner]);
  assert.equal(fetch.mock.callCount(),1);
});

test('bad entries cannot hide valid nearby facilities or fill the picker with duplicates',async t => {
  const elements = [
    null, hospital(-1), {...hospital(1),lon:433.9}, {...hospital(2),lat:18.8},
    {...hospital(3),lat:18.6}, {...hospital(3),tags:{name:'  ','name:hi':' अस्पताल '}},
    ...Array.from({length:10},()=>hospital(4)),
    {...hospital(4),type:'way',center:{lat:18.55,lon:73.9}}
  ];
  t.mock.method(global,'fetch',async () => ({ok:true,json:async()=>({elements})}));
  const req = request('mixed');
  const rows = await nearby(req,response);
  assert.deepEqual(rows.map(row=>row.id),['osm-node-3','osm-node-4','osm-way-4']);
  assert.equal(rows[0].name,'अस्पताल');
  assert.deepEqual(suggestions(req,response),[partner,...rows.map(({id,name})=>({id,name}))]);
});

test('nearby suggestions are bounded, replaced by a new search and expire',async t => {
  let now = 1000;
  t.mock.method(Date,'now',()=>now);
  let elements = Array.from({length:110},(_,i)=>hospital(i+1));
  t.mock.method(global,'fetch',async () => ({ok:true,json:async()=>({elements})}));
  const req = request('another');
  assert.equal((await nearby(req,response)).length,8);
  assert.equal(suggestions(req,response).length,101);
  elements = [hospital(999)];
  await nearby(req,response);
  assert.deepEqual(suggestions(req,response),[partner,{id:'osm-node-999',name:'Clinic 999'}]);
  now += 30 * 60 * 1000;
  assert.deepEqual(suggestions(req,response),[partner]);
});

test('the oldest session directory is evicted at capacity',async t => {
  t.mock.method(global,'fetch',async () => ({ok:true,json:async()=>({elements:[hospital(11)]})}));
  for (let i = 0; i <= 256; i++) await nearby(request('session-'+i),response);
  assert.deepEqual(suggestions(request('session-0'),response),[partner]);
  assert.equal(suggestions(request('session-256'),response).length,2);
});

test('bundled index contains distinct, selectable labels only', () => {
  const file = require('node:path').join(__dirname,'../src/data/facilities-india.json.gz');
  const labels = JSON.parse(require('node:zlib').gunzipSync(require('node:fs').readFileSync(file)));
  assert.ok(labels.length > 20000);
  assert.equal(new Set(labels).size,labels.length);
  assert.ok(labels.every(name => typeof name === 'string' && name.trim() && name.length <= 200));
});

test('OSM builder only labels explicit operators and excludes unrelated or unlocated entries', () => {
  const {buildRows} = require('../scripts/build-osm-facilities');
  const feature = overrides => ({properties:{adm0_pcode:'IND',name:'Sample',adm1_name:'Karnātaka',
    adm2_name:'Bangalore',amenity:'clinic',...overrides}});
  const rows = buildRows([feature({}),feature({operator_type:'private'}),
    feature({name:'General',healthcare:'hospital',operator_type:'government'}),
    feature({name:'Private Road'}),feature({amenity:'pharmacy',name:'Chemist'}),
    feature({adm1_name:null,adm2_name:null,name:'Unknown area'})]);
  assert.deepEqual(rows,[
    {name:'General, Bangalore, Karnataka',type:'Hospital',ownership:'Public'},
    {name:'Private Road, Bangalore, Karnataka',type:'Clinic'},
    {name:'Sample, Bangalore, Karnataka',type:'Clinic',ownership:'Private'}
  ]);
  const conflict = buildRows(['private','government','private'].map(operator_type => feature({operator_type})));
  assert.equal(conflict[0].ownership,undefined);
});

test('downloadable OSM index has unique selectable names and private hospitals and clinics', () => {
  const file = require('node:path').join(__dirname,'../src/data/facilities-extra.json.gz');
  const {source,year,rows} = JSON.parse(require('node:zlib').gunzipSync(require('node:fs').readFileSync(file)));
  assert.equal(source,'OpenStreetMap');
  assert.ok(year >= 2026 && rows.length > 60000);
  assert.equal(new Set(rows.map(row => row.name.toLowerCase())).size,rows.length);
  assert.ok(rows.every(row => row.name.trim() && row.name.length <= 200 &&
    Object.keys(row).every(key => ['name','type','ownership'].includes(key))));
  for (const type of ['Clinic','Hospital']) {
    assert.ok(rows.some(row => row.ownership === 'Private' && row.type === type));
  }
});
