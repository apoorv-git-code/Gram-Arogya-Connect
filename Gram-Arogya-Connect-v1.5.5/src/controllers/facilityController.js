'use strict';

function haversine(a,b) {
  const r = x => x * Math.PI / 180;
  const h = Math.sin(r(b.lat-a.lat)/2)**2 + Math.cos(r(a.lat))*Math.cos(r(b.lat))*Math.sin(r(b.lng-a.lng)/2)**2;
  return 12742 * Math.asin(Math.min(1, Math.sqrt(h)));
}

async function searchPlaces(operation, body, key) {
  const response = await fetch('https://places.googleapis.com/v1/places:' + operation, {
    method:'POST',
    headers:{
      'Content-Type':'application/json',
      'X-Goog-Api-Key':key,
      'X-Goog-FieldMask':'places.id,places.displayName,places.location'
    },
    body:JSON.stringify(body),
    signal:AbortSignal.timeout(9000)
  });
  if (!response.ok) throw new Error('Google Places request failed');
  const {places = []} = await response.json();
  return places.filter(p => p.id && p.displayName?.text && Number.isFinite(p.location?.latitude)
    && Number.isFinite(p.location?.longitude)).map(p => ({
      id:'google-' + p.id, name:p.displayName.text, lat:p.location.latitude, lng:p.location.longitude
    }));
}

function coordinate(value) {
  return typeof value === 'string' && value.trim() ? Number(value) : NaN;
}

async function nearby(req,res) {
  const key = process.env.GOOGLE_MAPS_SERVER_KEY?.trim();
  if (!key) return res.status(503).json({
    success:false, message:'Google Places search is unavailable. The server needs GOOGLE_MAPS_SERVER_KEY.', data:[]
  });
  const q = String(req.query.q || '').trim();
  if (q && (q.length < 2 || q.length > 100)) return res.status(400).json({success:false,message:'Enter a village or town.'});
  try {
    let origin;
    if (q) {
      [origin] = await searchPlaces('searchText',{textQuery:q + ', India', regionCode:'IN',pageSize:1},key);
      if (!origin) return res.json({success:true,data:[]});
    } else {
      origin = {lat:coordinate(req.query.lat),lng:coordinate(req.query.lng)};
    }
    const {lat,lng} = origin;
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat)>90 || Math.abs(lng)>180) {
      return res.status(400).json({success:false,message:'Choose a place or use your device location.'});
    }
    const facilities = await searchPlaces('searchNearby',{
      includedTypes:['hospital','medical_center','medical_clinic','doctor'],
      maxResultCount:12, rankPreference:'DISTANCE',
      locationRestriction:{circle:{center:{latitude:lat,longitude:lng},radius:25000}}
    },key);
    const data = facilities.map(p => ({...p,distanceKm:haversine(origin,p)}))
      .sort((a,b)=>a.distanceKm-b.distanceKm);
    return res.json({success:true,data,place:origin.name});
  } catch {
    return res.status(502).json({success:false,message:'Google Places search failed. Try again later.',data:[]});
  }
}
module.exports={nearby};
