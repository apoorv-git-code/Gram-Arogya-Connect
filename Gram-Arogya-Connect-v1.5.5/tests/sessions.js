'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const db = require('../src/config/db');
db.isDbConnected = () => true;
const User = require('../src/models/User');
const auth = require('../src/controllers/userAuthController');

function response() {
  return {
    statusCode:200,
    status(code) { this.statusCode = code; return this; },
    setHeader(name, value) { this[name] = value; },
    json(payload) { this.payload = payload; }
  };
}

test('login, session lookup, logout and a concurrent password reset', async () => {
  const user = {_id:'1',loginId:'demo@example.com',patientId:'p1',passwordSalt:'salt',passwordHash:await auth.scrypt('demo-password','salt')};
  User.findOne = async filter => filter.loginId === user.loginId ||
    (filter.sessionTokenHash === user.sessionTokenHash && user.sessionExpiresAt > filter.sessionExpiresAt.$gt) ? user : null;
  User.findOneAndUpdate = async (filter, update) => {
    assert.equal(filter.passwordHash, user.passwordHash);
    return Object.assign(user,update.$set);
  };
  User.updateOne = async (filter, update) => {
    assert.equal(filter.sessionTokenHash,user.sessionTokenHash);
    Object.assign(user,update.$set);
  };
  const fail = err => { throw err; };
  const login = response();
  const body = {loginId:'demo@example.com',password:'demo-password'};
  await auth.login({body},login,fail);
  assert.match(login['Set-Cookie'], /HttpOnly; SameSite=Strict; Path=\/$/);
  assert.doesNotMatch(login['Set-Cookie'], /Max-Age|Expires=/);
  const req = { headers:{cookie:login['Set-Cookie'].split(';')[0]} };
  const me = response();
  await auth.requireAuth(req,me,() => auth.me(req,me));
  assert.ok(me.payload.wrappingKey);
  assert.equal(me.payload.wrappingKey,login.payload.wrappingKey);
  assert.equal(me.payload.data.passwordHash, undefined);
  await auth.logout(req,response(),fail);
  const denied = response();
  await auth.requireAuth(req,denied,fail);
  assert.equal(denied.statusCode,401);
  User.findOneAndUpdate = async () => null;
  const reset = response();
  await auth.login({body},reset,fail);
  assert.equal(reset.statusCode,401);
  assert.equal(reset['Set-Cookie'], undefined);
});

test('refresh restores encrypted reminders, while failed offline logout blocks auto-login', async () => {
  const values = new Map();
  const store = {getItem:key => values.get(key) ?? null,setItem:(k,v)=>values.set(k,v),removeItem:key=>values.delete(key)};
  const data = {patientId:'p1',role:'patient',name:'Demo'};
  const wrappingKey = Buffer.alloc(32,1).toString('base64');
  const calls = [];
  const fetch = async url => {
    calls.push(url);
    if (url.endsWith('/logout')) throw Error('offline');
    return {ok:true,json:async () => ({data,wrappingKey})};
  };
  function page() {
    const elements = {};
    const document = {
      addEventListener(){}, body:{style:{}}, querySelectorAll:()=>[],
      querySelector:key => elements[key] ||= {addEventListener(){}}
    };
    const context = vm.createContext({fetch,document,window:{addEventListener(){}},navigator:{},
      localStorage:store,sessionStorage:store,crypto,TextEncoder,TextDecoder,btoa,atob,AbortSignal,
      history:{replaceState(){}},location:{hash:'#medicines',reload(){}},WorkerRounds:{reset(){}}});
    const run = source => vm.runInContext(source,context);
    for (const file of ['app.js','care.js']) run(fs.readFileSync(path.join(__dirname,'../public/js',file),'utf8'));
    run('applyRoleUI = loadServerProfile = updateProfileUI = applyUserLocation = refreshMember = () => {}');
    run('function initRealtimeQueue(){} function fetchQueue(){} navigate = view => window.view = view');
    return run;
  }
  const first = page();
  await first("enterAccount(" + JSON.stringify({data,wrappingKey}) + ",'demo-password')");
  assert.equal(await first("daily().push({name:'Example'}); saveHousehold()"),true);
  assert.doesNotMatch([...values.values()].join(''),/demo-password|Example/);
  const second = page();
  await second('initAccount()');
  assert.equal(second('daily()[0].name'),'Example');
  assert.equal(second('window.view'),'medicines');
  await second('logout()');
  assert.ok(!values.has('gac-wrapped-key'));
  const third = page();
  await third('initAccount()');
  assert.equal(third('currentUser'),null);
  assert.deepEqual(calls,['/api/v1/auth/me','/api/v1/auth/logout','/api/v1/auth/logout']);
});
