'use strict';

const {partners} = require('./partnerController');

// The set of facilities hints at the area searched. Never share it across sessions.
const nearbyNames = new Map();
const maxSessions = 256;
const lifetimeMs = 30 * 60 * 1000;
const searchRadiusKm = 25;

function rememberDirectory(session, facilities) {
  if (!session) return;
  const rows = facilities.slice(0,100).map(({id,name}) => ({id,name}));
  nearbyNames.delete(session);
  if (!rows.length) return;
  if (nearbyNames.size >= maxSessions) nearbyNames.delete(nearbyNames.keys().next().value);
  nearbyNames.set(session,{rows,expires:Date.now()+lifetimeMs});
}

function suggestions(req,res) {
  const session = req.user.sessionTokenHash;
  const cached = nearbyNames.get(session);
  const data = partners().map(({id,name}) => ({id,name}));
  if (cached && cached.expires > Date.now()) data.push(...cached.rows);
  else nearbyNames.delete(session);
  return res.json({data});
}

function haversine(a,b) {
  const r = x => x * Math.PI / 180;
  const h = Math.sin(r(b.lat-a.lat)/2)**2 + Math.cos(r(a.lat))*Math.cos(r(b.lat))*Math.sin(r(b.lng-a.lng)/2)**2;
  return 12742 * Math.asin(Math.min(1, Math.sqrt(h)));
}

function coordinate(value) {
  return typeof value === 'string' && value.trim() ? Number(value) : NaN;
}

async function nearby(req,res) {
  const lat = coordinate(req.query.lat);
  const lng = coordinate(req.query.lng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat)>90 || Math.abs(lng)>180) {
    return res.status(400).json({success:false,message:'Please provide valid coordinates.'});
  }
  // Send only approximate coordinates to the public Overpass service.
  const area = '(around:' + searchRadiusKm * 1000 + ',' + lat.toFixed(3) + ',' + lng.toFixed(3) + ')';
  const query = '[out:json][timeout:8];(' +
    'nwr["amenity"~"^(clinic|hospital)$"]' + area + ';' +
    'nwr["healthcare"~"^(centre|clinic|hospital)$"]' + area + ';' +
    ');out center 100;';
  try {
    const response = await fetch('https://overpass-api.de/api/interpreter',{
      method:'POST',
      headers:{'User-Agent':'Gram-Arogya-Connect/2.0'},
      body:new URLSearchParams({data:query}),
      signal:AbortSignal.timeout(10000)
    });
    if (!response.ok) throw new Error('Directory unavailable');
    const {elements,remark} = await response.json();
    if (remark || !Array.isArray(elements)) throw new Error('Incomplete directory response');
    const byId = new Map();
    for (const entry of elements) {
      if (!entry || !['node','way','relation'].includes(entry.type) ||
          !Number.isSafeInteger(entry.id) || entry.id <= 0) continue;
      const point = entry.center || entry;
      if (!Number.isFinite(point.lat) || Math.abs(point.lat)>90 ||
          !Number.isFinite(point.lon) || Math.abs(point.lon)>180) continue;
      const name = ['name','name:en','name:hi','name:mr']
        .map(key => entry.tags?.[key])
        .find(value => typeof value === 'string' && value.trim() && value.trim().length <= 200);
      if (!name) continue;
      const facility = {id:'osm-' + entry.type + '-' + entry.id,name:name.trim(),lat:point.lat,lng:point.lon};
      facility.distanceKm = haversine({lat,lng},facility);
      if (facility.distanceKm > searchRadiusKm) continue;
      const previous = byId.get(facility.id);
      if (!previous || facility.distanceKm < previous.distanceKm) byId.set(facility.id,facility);
    }
    const data = [...byId.values()].sort((a,b)=>a.distanceKm-b.distanceKm);
    rememberDirectory(req.user?.sessionTokenHash,data);
    return res.json({success:true,data:data.slice(0,8)});
  } catch {
    return res.status(502).json({success:false,message:'Nearby facility lookup is temporarily unavailable.',data:[]});
  }
}
module.exports={nearby,suggestions};
