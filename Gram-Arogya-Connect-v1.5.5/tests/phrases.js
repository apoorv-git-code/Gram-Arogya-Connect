'use strict';

const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function load(ctx, file) {
  const src = fs.readFileSync(path.join(__dirname,'../public/js',file),'utf8');
  vm.runInContext(src, ctx, {filename:file});
}

test('worker-safe catalog resolves only installed exact phrases in the right language', () => {
  const ctx = vm.createContext({});
  load(ctx,'phrases.js');
  const {texts, urls} = ctx.SunitaPhrases;
  for (const url of urls) {
    assert.ok(fs.existsSync(path.join(__dirname,'../public',url)), 'Missing bundled clip '+url);
  }
  const catalog = ctx.createSunitaPhrases(['hi/greeting', 'mr/records', '../private']);
  assert.deepEqual([...catalog.urls], ['/audio/sunita/hi/greeting.mp3', '/audio/sunita/mr/records.mp3']);
  assert.equal(catalog.clip('hi-IN', texts.hi.greeting),catalog.urls[0]);
  assert.equal(catalog.clip('mr', texts.mr.records),catalog.urls[1]);
  assert.equal(catalog.clip('hi', texts.hi.greeting+'!'),null);
  assert.equal(catalog.clip('mr', texts.hi.greeting),null);
  assert.equal(catalog.clip('en', texts.en.greeting),null);
  for (const [lang, phrases] of Object.entries(texts)) {
    for (const [id, text] of Object.entries(phrases)) {
      assert.equal(catalog.id(lang+'-IN', text),id);
      assert.equal(ctx.SunitaPhrases.clip(lang+'-IN', text), '/audio/sunita/'+lang+'/'+id+'.wav');
    }
  }
});

test('translated suggestions select matching phrases and private replies stay dynamic', () => {
  const messages = [];
  const ctx = vm.createContext({
    currentUser:{role:'patient'}, window:{}, state:{language:'en'}, viewMeta:{appointments:[],medicines:[],records:[],triage:[]},
    translate:text=>text, appendChat:text=>messages.push(text),
    document:{createElement:()=>({dataset:{}})}, $:()=>({append(){},replaceChildren(){}})
  });
  load(ctx,'phrases.js');
  load(ctx,'care.js');
  load(ctx,'sunita.js');
  load(ctx,'guide.js');
  const prompts = {
    en:['Book a PHC visit','Medicine reminder','Health records','Hello'],
    hi:['PHC अपॉइंटमेंट लें','दवा की याद','स्वास्थ्य रिकॉर्ड','नमस्ते'],
    mr:['PHC भेट बुक करा','औषध आठवण','आरोग्य नोंदी','नमस्कार']
  };
  for (const [lang, [booking, reminders, records, greeting]] of Object.entries(prompts)) {
    ctx.state.language = lang;
    const phrases = ctx.SunitaPhrases.texts[lang];
    ctx.greetAssistant();
    assert.equal(messages.pop(), phrases.greeting);
    for (const [id, query] of Object.entries({booking, reminders, records, greeting, fallback:'Should I double my dose?'})) {
      ctx.answerAssistant(query);
      assert.equal(messages.pop(), phrases[id]);
    }
  }
  vm.runInContext(`
    nextVisit = {facility:'Private Clinic',date:'2030-12-10',slot:'12:00'};
    household = {active:0, people:[{reminders:[{name:'Example',time:'17:00'}]}]};
  `,ctx);
  ctx.answerAssistant('माझी अपॉइंटमेंट कधी आहे?');
  ctx.answerAssistant('औषध आठवण');
  assert.deepEqual(messages,['Private Clinic · 2030-12-10 · 12:00','17:00 Example']);
  for (const message of messages) assert.equal(ctx.SunitaPhrases.id('mr',message),null);
});

test('loopback auditions persist by language and exact phrase, and can be removed', async () => {
  const entries = new Map();
  const cache = {
    put: async (key, value) => entries.set(key, value),
    match: async key => entries.get(key)?.clone(),
    delete: async key => entries.delete(key)
  };
  function browser(hostname) {
    const ctx = vm.createContext({location:{hostname}, caches:{open: async()=>cache}, URL, Response, Blob});
    ctx.window = ctx;
    load(ctx,'phrases.js');
    load(ctx,'local-audio.js');
    return ctx;
  }
  const local = browser('127.0.0.1');
  const line = local.SunitaPhrases.texts.mr.greeting;
  const fixture = new Blob(['test']);
  await assert.rejects(local.localAuditions.set('mr','private',fixture));
  await local.localAuditions.set('mr',line,fixture);
  assert.equal(local.SunitaPhrases.clip('hi',line),null);
  assert.match(local.SunitaPhrases.clip('mr-IN',line),/^blob:/);
  const fresh = browser('127.0.0.1');
  await fresh.localAuditions.ready;
  assert.match(fresh.SunitaPhrases.clip('mr-IN',line),/^blob:/);
  assert.equal(browser('example.test').localAuditions,undefined);
  await fresh.localAuditions.set('mr',line,null);
  assert.equal(fresh.SunitaPhrases.clip('mr-IN',line),browser('example.test').SunitaPhrases.clip('mr-IN',line));
  await local.localAuditions.set('mr',line,null);
});
