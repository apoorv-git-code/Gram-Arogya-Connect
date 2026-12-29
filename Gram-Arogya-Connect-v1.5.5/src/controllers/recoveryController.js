'use strict';

const crypto = require('node:crypto');
const rateLimit = require('express-rate-limit');
const User = require('../models/User');
const db = require('../config/db');
const { scrypt } = require('./userAuthController');

const lifetime = 10 * 60 * 1000;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const demoKey = crypto.randomBytes(32);
const limiter = max => rateLimit({
  windowMs: lifetime, max, standardHeaders: true, legacyHeaders: false,
  message: { success:false, message:'Too many attempts. Try again in ten minutes.' }
});

function settings() {
  const env = process.env;
  if (env.NODE_ENV === 'development' && env.RESET_DEMO_CONSOLE === 'true') {
    return { demo:true, key:demoKey };
  }
  const validKey = /^[a-f0-9]{64}$/i.test(env.RESET_HMAC_KEY || '');
  if (!validKey) return null;
  if (env.RESEND_API_KEY && env.RESET_FROM_EMAIL) {
    return { provider:'resend', apiKey:env.RESEND_API_KEY, from:env.RESET_FROM_EMAIL, key:Buffer.from(env.RESET_HMAC_KEY,'hex') };
  }
  const url = env.RESET_WEBHOOK_URL;
  if (!URL.canParse(url) || new URL(url).protocol !== 'https:' || !env.RESET_WEBHOOK_TOKEN) return null;
  return { provider:'webhook', url, token:env.RESET_WEBHOOK_TOKEN, key:Buffer.from(env.RESET_HMAC_KEY,'hex') };
}

function digest(key, loginId, code) {
  return crypto.createHmac('sha256',key).update(JSON.stringify([loginId,code])).digest('hex');
}

function account(body) {
  const id = body?.loginId;
  return typeof id === 'string' && id.length <= 254 ? id.trim().toLowerCase() : '';
}

async function deliver(config, loginId, code) {
  if (config.demo) {
    console.info('[local demo] Password reset code', code);
    return;
  }
  const isResend = config.provider === 'resend';
  const result = await fetch(isResend ? 'https://api.resend.com/emails' : config.url, {
    method:'POST', redirect:'error', signal:AbortSignal.timeout(8000),
    headers:{ 'Content-Type':'application/json', Authorization:'Bearer '+(isResend ? config.apiKey : config.token) },
    body:JSON.stringify(isResend ? {
      from:config.from, to:[loginId], subject:'Gram Arogya Connect password reset code',
      text:`Your Gram Arogya Connect password reset code is ${code}. It expires in 10 minutes. If you did not request this, you can ignore this email.`
    } : { loginId, code, expiresInSeconds:lifetime/1000 })
  });
  await result.body?.cancel();
  if (!result.ok) throw new Error('Delivery rejected');
}

function unavailable(res) {
  return res.status(503).json({ success:false, message:'Password recovery is unavailable.' });
}

async function issueCode(config, loginId) {
  const now = Date.now();
  const code = String(crypto.randomInt(100000000)).padStart(8,'0');
  const recovery = {
    digest:digest(config.key,loginId,code), attempts:0,
    issuedAt:new Date(now), expiresAt:new Date(now+lifetime)
  };
  const result = await User.updateOne({
    loginId, $or:[{'recovery.issuedAt':null},{'recovery.issuedAt':{$lte:new Date(now-60000)}}]
  }, { $set:{ recovery } });
  if (result.modifiedCount) await deliver(config,loginId,code);
}

function requestCode(req,res) {
  const config = settings();
  if (!config || !db.isDbConnected()) return unavailable(res);
  const loginId = account(req.body);
  if (!loginId || !EMAIL_RE.test(loginId)) return res.status(400).json({success:false,message:'Enter a valid email address, for example name@example.com.'});
  // Respond before doing the account lookup so provider latency cannot reveal membership.
  res.status(202).json({ success:true, demo:Boolean(config.demo) });
  issueCode(config,loginId).catch(()=>console.error('[recovery] Could not issue or deliver a reset code.'));
}

async function resetPassword(req,res,next) {
  const config = settings();
  if (!config || !db.isDbConnected()) return unavailable(res);
  const loginId = account(req.body);
  const {code,password} = req.body || {};
  const invalid = () => res.status(400).json({ success:false, message:'Invalid or expired code.' });
  if (!loginId || !EMAIL_RE.test(loginId) || typeof code !== 'string' || !/^\d{8}$/.test(code)) return invalid();
  if (typeof password !== 'string' || password.length < 8 || password.length > 256) {
    return res.status(400).json({ success:false, message:'Use 8 to 256 characters.' });
  }
  try {
    // Reserve an attempt atomically, even across multiple server instances.
    const user = await User.findOneAndUpdate({
      loginId, 'recovery.expiresAt':{$gt:new Date()}, 'recovery.attempts':{$lt:5}
    }, { $inc:{'recovery.attempts':1} }, { projection:{'recovery.digest':1,'recovery.issuedAt':1} });
    const expected = digest(config.key,loginId,code);
    if (!user || !crypto.timingSafeEqual(Buffer.from(user.recovery.digest),Buffer.from(expected))) return invalid();

    const passwordSalt = crypto.randomBytes(16).toString('hex');
    const passwordHash = await scrypt(password,passwordSalt);
    // Consume only this issuance. Concurrent resets, resends and expiry cannot reuse it.
    const result = await User.updateOne({
      _id:user._id, 'recovery.digest':expected, 'recovery.issuedAt':user.recovery.issuedAt,
      'recovery.expiresAt':{$gt:new Date()}
    }, {
      $set:{passwordHash,passwordSalt,sessionTokenHash:null,sessionExpiresAt:null},
      $unset:{recovery:1}
    });
    if (!result.modifiedCount) return invalid();
    return res.json({ success:true });
  } catch (error) { next(error); }
}

module.exports = { requestCode, resetPassword, requestLimit:limiter(6), resetLimit:limiter(15) };
