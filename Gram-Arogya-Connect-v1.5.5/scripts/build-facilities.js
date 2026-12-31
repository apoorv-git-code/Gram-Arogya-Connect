'use strict';

// Build the optional name-only search index from NIC HealthGIS GeoJSON.
// See README for the exact release, data licence and limitations.
const fs = require('node:fs');
const path = require('node:path');
const {gzipSync} = require('node:zlib');
const {features} = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
const states = {
  UTTARPRADESH:'Uttar Pradesh', TAMILNADU:'Tamil Nadu', CHATTISGARH:'Chhattisgarh',
  ORISSA:'Odisha', PONDICHERRY:'Puducherry', 'DADAR & NAGAR HAVELI':'Dadra & Nagar Haveli'
};
const clean = text => typeof text === 'string' ? text.trim().replace(/\s+/g,' ') : '';
const names = new Set();
for (const {properties:p} of features) {
  if (!['PHC','CHC','DHO','THO'].includes(p.type)) continue;
  let name = clean(p.name);
  const district = clean(p.district);
  const state = clean(p.state);
  if (!name || !district || !state || !/\p{L}/u.test(name)) continue;
  if (['PHC','CHC'].includes(p.type) && !/\b[pc]\.?\s*h\.?\s*c\b|health cent|hospital/i.test(name)) {
    name = p.type + ' ' + name;
  }
  const label = [name,district,states[state] || state.toLowerCase().replace(/\b[a-z]/g,c=>c.toUpperCase())].join(', ');
  if (label.length <= 200) names.add(label);
}
if (!names.size) throw Error('No usable facilities in this file');
const bytes = gzipSync(JSON.stringify([...names].sort()),{level:9});
fs.mkdirSync(path.join(__dirname,'../src/data'),{recursive:true});
fs.writeFileSync(path.join(__dirname,'../src/data/facilities-india.json.gz'),bytes);
console.log(names.size,'facility labels,',bytes.length,'bytes');
