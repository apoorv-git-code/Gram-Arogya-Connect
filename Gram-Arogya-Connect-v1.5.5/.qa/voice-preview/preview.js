'use strict';
const $ = s => document.querySelector(s);
const $$ = s => Array.from(document.querySelectorAll(s));
const state = {language: ['en','hi','mr'].includes(location.hash.slice(1)) ? location.hash.slice(1) : 'en'};
const tr = (en,hi,mr) => ({en,hi,mr})[state.language];
const languageConfig = {en:{locale:'en-IN'},hi:{locale:'hi-IN'},mr:{locale:'mr-IN'}};
let selected = 'greeting', recorder, timer;
const line = () => SunitaPhrases.texts[state.language][selected];
const feedback = text => $('#feedback').textContent = text;
function theme(dark) {
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  $('#theme').textContent = dark ? 'Light mode' : 'Dark mode';
}
theme(localStorage.getItem('gac-theme') === 'dark');
$('#theme').onclick = () => theme(document.documentElement.dataset.theme !== 'dark');
function choices(container, items, select) {
  for (const [id,label] of Object.entries(items)) {
    const b = document.createElement('button');
    b.value = id;
    b.textContent = label;
    b.onclick = () => { select(id); feedback(''); render(); };
    $(container).append(b);
  }
}
choices('#languages',{en:'English',hi:'हिन्दी',mr:'मराठी'},lang=>{state.language=lang;history.replaceState(null,'','#'+lang)});
choices('#options',{greeting:'Welcome',booking:'Book a visit',reminders:'Medicine reminder',records:'Health records',fallback:'Questions for a doctor'},key=>selected=key);
function source() {
  const lang = state.language;
  const clip = SunitaPhrases.clip(lang,line());
  const local = window.speechSynthesis?.getVoices().some(v=>v.localService && v.lang.split(/[-_]/)[0] === lang);
  $('#source').textContent = clip ? (clip.startsWith('blob:')?'Your recording':'Installed recording') :
    local ? 'Device voice' : 'No local voice available. Try a recording below.';
  $('#remove').hidden = $('#save').hidden = !clip?.startsWith('blob:');
  $('#save').href = clip || '';
  $('#save').download = lang+'-'+selected;
  const n = Object.values(SunitaPhrases.texts[lang]).filter(text=>SunitaPhrases.clip(lang,text)).length;
  $('#count').textContent = n + ' of 5 replies have recordings in this language.';
}
function render() {
  const lang = state.language;
  for (const b of $$('#languages button')) b.setAttribute('aria-pressed', b.value===lang);
  for (const b of $$('#options button')) b.setAttribute('aria-pressed', b.value===selected);
  const msg = $('.chat-message--guide');
  msg.textContent = line();
  msg.lang = languageConfig[lang].locale;
  SunitaVoice.init();
  source();
}
window.speechSynthesis?.addEventListener('voiceschanged',source);
function lock(value){
  for(const b of $$('#languages button,#options button,#file,#remove,#voice-read')) b.disabled=value;
}
async function save(blob){
  SunitaVoice.stop();
  lock(true);
  $('#record').disabled=true;
  try {
    if (blob) {
      if (!blob.size || blob.size>5*1024*1024) throw Error('Choose a recording under 5 MB.');
      const url=URL.createObjectURL(blob);
      try {
        const media=new Audio(url);
        media.preload='metadata';
        await new Promise((resolve,reject)=>{
          media.onloadedmetadata=resolve;
          media.onerror=()=>reject(Error('This browser cannot play that file.'));
        });
      } finally {URL.revokeObjectURL(url)}
    }
    await localAuditions.set(state.language,line(),blob);
    source();
    feedback(blob?'Ready. Press the speaker button to listen.':'Recording removed.');
  } catch (e) {feedback('Could not update recording. '+e.message)}
  finally { lock(false); $('#record').disabled=false; }
}
$('#file').onchange=e=>{
  const file=e.target.files[0];
  e.target.value='';
  if (file) save(file);
};
$('#remove').onclick=()=>save(null);
$('#record').hidden=!window.MediaRecorder || !navigator.mediaDevices?.getUserMedia;
$('#record').onclick=async()=>{
  if (recorder?.state==='recording') return recorder.stop();
  SunitaVoice.stop();
  lock(true);
  $('#record').disabled=true;
  let stream;
  try {
    stream=await navigator.mediaDevices.getUserMedia({audio:true});
    const parts=[];
    recorder=new MediaRecorder(stream);
    recorder.ondataavailable=e=>parts.push(e.data);
    recorder.onstop=()=>{
      clearTimeout(timer);
      stream.getTracks().forEach(t=>t.stop());
      $('#record').textContent='Record';
      save(new Blob(parts,{type:recorder.mimeType}));
    };
    recorder.start();
    timer=setTimeout(()=>{if(recorder.state==='recording')recorder.stop()},20000);
    $('#record').textContent='Stop recording';
    feedback('Recording on this device for up to 20 seconds.');
  } catch {
    stream?.getTracks().forEach(t=>t.stop());
    feedback('Microphone unavailable. Choose an audio file instead.');
    lock(false);
  } finally {$('#record').disabled=false}
};
window.addEventListener('pagehide',()=>recorder?.stream.getTracks().forEach(t=>t.stop()));
render();
window.localAuditions?.ready.then(source).catch(()=>feedback('Browser storage is unavailable.'));
