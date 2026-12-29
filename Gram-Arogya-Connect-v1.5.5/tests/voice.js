'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const source = fs.readFileSync(path.join(__dirname, '../public/js/voice.js'), 'utf8');

function setup({support = true, allow = true, local = true} = {}) {
  const nodes = {};
  function $(id) {
    return nodes[id] ||= {
      value:'', parentElement:{}, classList:{toggle(){}},
      setAttribute(){}, focus(){}, querySelector: selector => $(id+' '+selector)
    };
  }
  const window = {addEventListener(){}, confirm: () => allow};
  const audio = {calls:0};
  if (support) {
    window.webkitSpeechRecognition = class {
      start(){ audio.mic = this; }
      abort(){ this.aborted = true; }
    };
    window.speechSynthesis = {
      getVoices: () => [{lang:'hi-IN', localService:local}],
      speak(line){ audio.line = line; audio.calls++; },
      cancel(){ audio.cancelled = true; }
    };
    window.SpeechSynthesisUtterance = class {constructor(text){this.text = text;}};
  }
  vm.runInNewContext(source, {
    window, document:{addEventListener(){}}, SpeechSynthesisUtterance:window.SpeechSynthesisUtterance,
    $, $$: () => [{textContent:'अपना सारांश देखें।',lang:'hi-IN'}], tr:en=>en,
    languageConfig:{hi:{locale:'hi-IN'}},state:{language:'hi'}
  });
  window.SunitaVoice.init();
  return {audio,voice:window.SunitaVoice,input:$('#chat-input'),mic:$('#voice-dictate'),
    read:$('#voice-read'),automatic:$('#voice-controls input'),status:$('#voice-controls small')};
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
