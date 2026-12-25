'use strict';

const headers = {'User-Agent':'Gram-Arogya-Connect/2.0.0 (facility search)'};
const cache = new Map();
let lastSearch = 0;
function haversine(a,b) {
  const r = x => x * Math.PI / 180;
  const h = Math.sin(r(b.lat-a.lat)/2)**2 + Math.cos(r(a.lat))*Math.cos(r(b.lat))*Math.sin(r(b.lng-a.lng)/2)**2;
  return 12742 * Math.asin(Math.min(1, Math.sqrt(h)));
}

// Only submitted place names are geocoded. Never send a patient's identity or address.
async function findPlace(q) {
  const key = q.toLowerCase();
  if (cache.has(key)) return cache.get(key);
  if (Date.now() - lastSearch < 1100) throw new Error('Retry later');
  lastSearch = Date.now();
  const params = new URLSearchParams({q,countrycodes:'in',format:'jsonv2',limit:'1'});
  const response = await fetch('https://nominatim.openstreetmap.org/search?' + params, {headers,signal:AbortSignal.timeout(6500)});
  if (!response.ok) throw new Error('Search unavailable');
  const [place] = await response.json();
  if (!place) return null;
  const origin = {lat:Number(place.lat),lng:Number(place.lon),label:place.display_name};
  if (cache.size >= 150) cache.delete(cache.keys().next().value);
  cache.set(key,origin);
  return origin;
}

async function nearby(req,res) {
  try {
    const q = String(req.query.q || '').trim();
    if (q && (q.length < 2 || q.length > 100)) return res.status(400).json({success:false,message:'Enter a village or town.'});
    const origin = q ? await findPlace(q) : {lat:parseFloat(req.query.lat),lng:parseFloat(req.query.lng)};
    if (!origin) return res.json({success:true,data:[]});
    const {lat,lng} = origin;
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat)>90 || Math.abs(lng)>180) {
      return res.status(400).json({success:false,message:'Choose a place or use your device location.'});
    }
    const around = '(around:25000,' + lat + ',' + lng + ')';
    const query = '[out:json][timeout:8];(nwr[amenity~"^(clinic|hospital|doctors)$"]' + around +
      ';nwr[healthcare~"^(centre|clinic|hospital)$"]' + around + ';);out center 200;';
    const response = await fetch('https://overpass-api.de/api/interpreter',{
      method:'POST',headers:{...headers,'Content-Type':'application/x-www-form-urlencoded'},
      body:'data='+encodeURIComponent(query),signal:AbortSignal.timeout(10000)
    });
    if (!response.ok) throw new Error('Facility directory unavailable');
    const {elements} = await response.json();
    const facilities = (elements || []).map(e => {
      const p = e.center || e;
      const name = e.tags?.name || e.tags?.['name:en'] || e.tags?.['name:hi'];
      if (!name || !Number.isFinite(p.lat) || !Number.isFinite(p.lon)) return null;
      const facility = {id:'osm-'+e.type+'-'+e.id,name,lat:p.lat,lng:p.lon};
      return {...facility,distanceKm:haversine(origin,facility)};
    }).filter(Boolean).sort((a,b)=>a.distanceKm-b.distanceKm).slice(0,12);
    res.json({success:true,data:facilities,place:origin.label});
  } catch {
    res.status(502).json({success:false,message:'Directory unavailable. Try again or enter a facility name.',data:[]});
  }
}
module.exports={nearby};