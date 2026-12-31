'use strict';

// Usage: node scripts/build-osm-facilities.js health_facilities.geojson YYYY-MM-DD
// Use the HDX dataset date, not the download date. See README for attribution.
const fs = require('node:fs');
const path = require('node:path');
const {gzipSync} = require('node:zlib');

const clean = value => typeof value === 'string' ? value.replace(/\s+/g,' ').trim() : '';
const place = value => clean(value).normalize('NFD').replace(/[\u0300-\u036f]/g,'').normalize('NFC');

function buildRows(features) {
  const labels = new Map();
  for (const {properties:p} of features) {
    if (p?.adm0_pcode !== 'IND') continue;
    const category = [p.healthcare,p.amenity].find(tag => tag === 'hospital' || tag === 'clinic');
    if (!category) continue;
    const facility = clean(p.name_en) || clean(p.name) || clean(p.name_hi);
    if (!/\p{L}/u.test(facility) || /^(unnamed|unknown|n\/a|hospital|clinic|null|yes)$/i.test(facility)) continue;
    const places = [p.addr_city || p.adm3_name,p.adm2_name,p.adm1_name].map(place).filter(Boolean);
    if (!places.length) continue;
    const unique = places.filter((v,i) => places.findIndex(s => s.toLowerCase() === v.toLowerCase()) === i);
    const name = [facility,...unique].join(', ');
    if (name.length > 200) continue;
    const type = category === 'hospital' ? 'Hospital' : 'Clinic';
    const operator = clean(p.operator_type).toLowerCase();
    const ownership = ['private','private_non_profit','private_for_profit'].includes(operator) ? 'Private' :
      ['public','government'].includes(operator) ? 'Public' : '';
    const key = name.toLowerCase();
    const prior = labels.get(key);
    if (!prior) labels.set(key,{name,type,ownership});
    else if (ownership && prior.ownership !== ownership) {
      // Suppress conflicting ownership tags, even if another duplicate follows.
      prior.ownership = prior.ownership === '' ? ownership : null;
    }
  }
  const rows = [...labels.values()];
  for (const row of rows) if (!row.ownership) delete row.ownership;
  return rows.sort((a,b) => a.name.localeCompare(b.name,'en'));
}

if (require.main === module) {
  const [input,date] = process.argv.slice(2);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || new Date(date).toISOString().slice(0,10) !== date)
    throw Error('Provide the HDX dataset date as YYYY-MM-DD');
  const rows = buildRows(JSON.parse(fs.readFileSync(input,'utf8')).features);
  if (rows.length < 20000 || !['Clinic','Hospital'].every(type =>
    rows.some(r => r.type === type && r.ownership === 'Private'))) throw Error('Incomplete India extract');
  const index = {source:'OpenStreetMap',year:Number(date.slice(0,4)),date,
    attribution:'© OpenStreetMap contributors via HOT/HDX',license:'https://opendatacommons.org/licenses/odbl/1-0/',rows};
  const bytes = gzipSync(JSON.stringify(index),{level:9});
  fs.writeFileSync(path.join(__dirname,'../src/data/facilities-extra.json.gz'),bytes);
  console.log(rows.length,'facility labels,',bytes.length,'bytes');
}
module.exports = {buildRows};
