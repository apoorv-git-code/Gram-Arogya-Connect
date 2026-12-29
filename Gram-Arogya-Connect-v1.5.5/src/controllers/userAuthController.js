'use strict';
const crypto = require('crypto');
const User = require('../models/User');
const { isDbConnected } = require('../config/db');
const scrypt = (password,salt)=>new Promise((resolve,reject)=>crypto.scrypt(password,salt,64,(e,k)=>e?reject(e):resolve(k.toString('hex'))));
const tokenHash = token => crypto.createHash('sha256').update(token).digest('hex');
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
function cookie(req,name){ const raw=req.headers.cookie||''; const item=raw.split(';').map(v=>v.trim()).find(v=>v.startsWith(name+'=')); return item?decodeURIComponent(item.slice(name.length+1)):null; }
function publicUser(u){return {id:u._id,name:u.name,loginId:u.loginId,patientId:u.patientId,role:u.role||'patient',ashaVerified:u.role==='asha' && u.ashaVerified===true,ashaApplication:u.role==='asha'?u.ashaApplication:undefined,location:u.location||null,selectedPhc:u.selectedPhc||null};}
// Only a valid cookie can recover the key used to wrap this browser's local vault key.
function sessionResponse(user, token) {
  const wrappingKey = crypto.createHmac('sha256', token).update('gac-family-wrap-v1').digest('base64');
  return {success:true, data:publicUser(user), wrappingKey};
}
async function register(req,res,next){try{if(!isDbConnected())return res.status(503).json({success:false,message:'Database is temporarily unavailable. Please try again shortly.'}); const {name,loginId,password,location=null,role='patient'}=req.body||{}; if(!['patient','asha'].includes(role))return res.status(400).json({success:false,message:'Choose Patient or ASHA worker.'}); if(!name||!loginId||typeof password!=='string'||password.length<8)return res.status(400).json({success:false,message:'Name, email, and a password of at least 8 characters are required.'}); const id=String(loginId).trim().toLowerCase(); if(!EMAIL_RE.test(id))return res.status(400).json({success:false,message:'Enter a valid email address, for example name@example.com.'}); if(await User.exists({loginId:id}))return res.status(409).json({success:false,message:'An account already exists for this phone/email.'}); const salt=crypto.randomBytes(16).toString('hex'); const passwordHash=await scrypt(password,salt); const user=await User.create({name:String(name).trim(),loginId:id,passwordHash,passwordSalt:salt,patientId:`PID-GAC-${crypto.randomBytes(5).toString('hex').toUpperCase()}`,role,location:location||undefined}); return res.status(201).json({success:true,data:publicUser(user)});}catch(e){next(e)}}
async function login(req,res,next) {
  try {
    if (!isDbConnected()) return res.status(503).json({success:false,message:'Database is temporarily unavailable.'});
    const {loginId,password} = req.body || {};
    const id = String(loginId || '').trim().toLowerCase();
    if (!EMAIL_RE.test(id)) return res.status(400).json({success:false,message:'Enter a valid email address, for example name@example.com.'});
    const user = await User.findOne({loginId:id});
    const deny = () => res.status(401).json({success:false,message:'Incorrect login details.'});
    if (!user) return deny();
    const hash = await scrypt(String(password || ''), user.passwordSalt);
    if (!crypto.timingSafeEqual(Buffer.from(hash,'hex'), Buffer.from(user.passwordHash,'hex'))) return deny();
    const token = crypto.randomBytes(32).toString('hex');
    // Keep the server session valid while the browser is open. The cookie itself is a
    // browser-session cookie, so a normal refresh keeps the login but fully closing
    // the browser removes the cookie and requires login next time.
    const maxAge = 60*60*24;
    // A concurrent reset must invalidate even a sign-in already checking the old password.
    const sessionUser = await User.findOneAndUpdate(
      {_id:user._id, passwordHash:user.passwordHash},
      {$set:{sessionTokenHash:tokenHash(token), sessionExpiresAt:new Date(Date.now()+maxAge*1000)}},
      {new:true}
    );
    if (!sessionUser) return deny();
    const secure = process.env.NODE_ENV==='production' ? '; Secure' : '';
    res.setHeader('Set-Cookie','gac_session='+token+'; HttpOnly; SameSite=Strict; Path=/'+secure);
    return res.json(sessionResponse(sessionUser,token));
  } catch (error) { next(error); }
}
async function requireAuth(req,res,next){try{if(!isDbConnected())return res.status(503).json({success:false,message:'Database unavailable.'}); const token=cookie(req,'gac_session'); if(!token)return res.status(401).json({success:false,message:'Login required.'}); const user=await User.findOne({sessionTokenHash:tokenHash(token),sessionExpiresAt:{$gt:new Date()}}); if(!user)return res.status(401).json({success:false,message:'Session expired. Please log in again.'}); req.user=user; next();}catch(e){next(e)}}
async function me(req,res){res.json(sessionResponse(req.user,cookie(req,'gac_session')))}
async function logout(req,res,next) {
  try {
    await User.updateOne({_id:req.user._id,sessionTokenHash:req.user.sessionTokenHash},
      {$set:{sessionTokenHash:null,sessionExpiresAt:null}});
    res.setHeader('Set-Cookie','gac_session=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0');
    res.json({success:true});
  } catch (error) { next(error); }
}
async function saveLocation(req,res,next){try{const {lat,lng,accuracy,selectedPhc}=req.body||{}; const hasLocation=Number.isFinite(lat)&&Number.isFinite(lng); if((lat!==undefined||lng!==undefined)&&(!hasLocation||lat<-90||lat>90||lng<-180||lng>180))return res.status(400).json({success:false,message:'Invalid location.'}); if(hasLocation) req.user.location={lat,lng,accuracy:Number(accuracy)||null,updatedAt:new Date()}; if (selectedPhc) {
    const name = typeof selectedPhc.name === 'string' && selectedPhc.name.trim();
    const id = selectedPhc.id || '';
    const partner = require('./partnerController').partners().find(p => p.id === id && p.name === name);
    if (!partner && (!name || name.length > 200 || (id && (typeof id !== 'string' || !/^google-[\w-]{1,255}$/.test(id))))) {
      return res.status(400).json({success:false,message:'Choose a valid facility.'});
    }
    req.user.selectedPhc = id ? {id,name} : {name};
  }
   await req.user.save();res.json({success:true,data:publicUser(req.user)});}catch(e){next(e)}}
module.exports={scrypt,register,login,requireAuth,me,logout,saveLocation};
