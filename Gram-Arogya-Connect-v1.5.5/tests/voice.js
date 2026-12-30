'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const source = fs.readFileSync(path.join(__dirname, '../public/js/voice.js'), 'utf8');

function setup({support = true, allow = true, local = true, path, fail, voices} = {}) {
  const nodes = {};
  function $(id) {
    return nodes[id] ||= {
      value:'', parentElement:{}, classList:{toggle(name,on){ this[name]=on; }},
      setAttribute(){}, focus(){}, querySelector: selector => $(id+' '+selector)
    };
  }
  const window = {addEventListener(){}, confirm: () => allow};
  const audio = {calls:0};
  if (path) {
    window.location = new URL('https://example.test/');
    window.SunitaPhrases = {clip(locale,text) {audio.match = {locale,text};return path;}};
    window.Audio = class {
      play(){ audio.player = this;return fail ? Promise.reject(Error('unavailable')) : Promise.resolve(); }
      pause(){ this.paused = true; }
      removeAttribute(key){ delete this[key]; }
      load(){}
    };
  }
  if (support) {
    window.webkitSpeechRecognition = class {
      start(){ audio.mic = this; }
      abort(){ this.aborted = true; }
    };
    window.speechSynthesis = {
      getVoices: () => voices || [{lang:'hi-IN', localService:local}],
      speak(line){ audio.line = line; audio.calls++; },
      cancel(){ audio.cancelled = true; }
    };
    window.SpeechSynthesisUtterance = class {constructor(text){this.text = text;}};
  }
  vm.runInNewContext(source, {
    window, URL, document:{addEventListener(){}}, SpeechSynthesisUtterance:window.SpeechSynthesisUtterance,
    $, $$: () => [{textContent:'अपना सारांश देखें।',lang:'hi-IN'}], tr:en=>en,
    languageConfig:{hi:{locale:'hi-IN'}},state:{language:'hi'}
  });
  window.SunitaVoice.init();
  return {audio,voice:window.SunitaVoice,input:$('#chat-input'),mic:$('#voice-dictate'),
    read:$('#voice-read'),automatic:$('#voice-controls input'),status:$('#voice-controls small'),
    speed:$('#voice-speed'),drawer:$('#assistant-drawer')};
}

test('dictation appends to a draft and ignores results after stop', () => {
  const {audio, input, mic, voice} = setup();
  input.value = 'मेरे';
  mic.onclick();
  assert.equal(audio.mic.lang,'hi-IN');
  audio.mic.onresult({results:[[{transcript:'रिकॉर्ड'}]]});
  audio.mic.onend();
  assert.equal(input.value,'मेरे रिकॉर्ड');
  assert.equal(input.readOnly,false);
  mic.onclick();
  voice.stop();
  assert.equal(audio.mic.aborted,true);
  audio.mic.onresult({results:[[{transcript:'late'}]]});
  assert.equal(input.value,'मेरे रिकॉर्ड');
});

test('declining, losing network or missing speech support leaves typing available', () => {
  const denied = setup({allow:false});
  denied.mic.onclick();
  assert.equal(denied.audio.mic,undefined);
  const offline = setup();
  offline.mic.onclick();
  offline.audio.mic.onerror({error:'network'});
  offline.audio.mic.onend();
  assert.match(offline.status.textContent,/offline/);
  assert.equal(offline.input.readOnly,false);
  const fallback = setup({support:false});
  assert.ok(fallback.mic.disabled && fallback.read.disabled);
});

test('read aloud requires opt-in and stops when the chat closes', () => {
  const {voice, automatic, audio} = setup();
  voice.reply();
  assert.equal(audio.calls,0);
  automatic.checked = true;
  voice.reply();
  assert.equal(audio.line.lang,'hi-IN');
  assert.equal(audio.line.text,'अपना सारांश देखें।');
  assert.equal(audio.line.rate,1.2);
  voice.stop();
  assert.ok(audio.cancelled);
  assert.equal(automatic.checked,false);
});

test('private replies are never sent to a remote voice', () => {
  const {audio,read,status} = setup({local:false});
  read.onclick();
  assert.equal(audio.calls,0);
  assert.match(status.textContent,/No voice/);
});

test('known phrases play locally without speech synthesis, at the selected speed', () => {
  const {audio,read,drawer,speed} = setup({support:false,path:'/audio/hi/records.mp3'});
  assert.equal(read.disabled,false);
  read.onclick();
  assert.deepEqual(audio.match,{locale:'hi-IN',text:'अपना सारांश देखें।'});
  assert.equal(audio.player.src,'https://example.test/audio/hi/records.mp3');
  assert.equal(speed.value,'1.2');
  assert.equal(audio.player.playbackRate,1.2);
  assert.ok(drawer.classList['is-speaking']);
  speed.value = '0.8';
  speed.onchange();
  assert.equal(audio.player.playbackRate,0.8);
  audio.player.onended();
  assert.equal(drawer.classList['is-speaking'],false);
  assert.equal(audio.calls,0);
});

test('failed clips use the local India voice once, honoring the selected rate', async () => {
  const {audio,read,speed} = setup({path:'/missing.mp3',fail:true,voices:[
    {lang:'hi-IN',localService:false},{lang:'hi',localService:true},{lang:'hi_IN',localService:true}
  ]});
  speed.value = '0.8';
  speed.onchange();
  read.onclick();
  audio.player.onerror();
  await Promise.resolve();
  assert.equal(audio.calls,1);
  assert.equal(audio.line.voice.lang,'hi_IN');
  assert.equal(audio.line.rate,0.8);
});

test('cancelled audio cannot trigger a delayed fallback or interrupt the next reply', async () => {
  const {audio,voice,read} = setup({path:'/greeting.mp3',fail:true});
  read.onclick();
  const previous = audio.player;
  const stale = previous.onerror;
  read.onclick();
  assert.ok(previous.paused);
  read.onclick();
  stale();
  assert.equal(audio.calls,0);
  voice.stop();
  await Promise.resolve();
  assert.ok(audio.player.paused);
  assert.equal(audio.calls,0);
});

test('same-origin object URLs support custom recordings through control refreshes', () => {
  const path = 'blob:https://example.test/1234';
  const {audio,read,voice} = setup({path});
  read.onclick();
  assert.equal(audio.player.src,path);
  voice.init();
  assert.ok(audio.player.paused);
  read.onclick();
  assert.equal(audio.player.src,path);
});

test('a remote clip URL is never requested', () => {
  for (const path of ['//other.test/clip.mp3','blob:https://other.test/1234']) {
    const {audio,read} = setup({path});
    read.onclick();
    assert.equal(audio.player,undefined);
    assert.equal(audio.calls,1);
  }
});
