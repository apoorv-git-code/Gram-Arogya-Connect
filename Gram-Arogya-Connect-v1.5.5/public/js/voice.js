'use strict';

// Keep audio state scoped to one open conversation. Transcripts remain editable drafts.
window.SunitaVoice = (() => {
  const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  const synth = window.speechSynthesis;
  const canSpeak = !!(synth?.getVoices && window.SpeechSynthesisUtterance);
  const canPlayClips = () => !!(window.Audio && window.SunitaPhrases?.clip);
  let mic, utterance, clip, input, dictate, read, automatic, status, speed;
  let rate = 1.2;
  let consent = false;

  function render(message) {
    if (!status) return;
    const stopLabel = tr('Stop','रोकें','थांबा');
    dictate.querySelector('span').textContent = mic ? stopLabel : tr('Dictate','बोलें','बोला');
    const playing = !!(utterance || clip);
    read.querySelector('span').textContent = playing ? stopLabel : tr('Read aloud','सुनें','ऐका');
    dictate.classList.toggle('active', !!mic);
    read.classList.toggle('active', playing);
    $('#assistant-drawer').classList.toggle('is-speaking', playing);
    status.textContent = message || (!Recognition
      ? tr('No dictation here. Type your question below.','बोलकर लिखना उपलब्ध नहीं है। नीचे लिखें।','बोलून लिहिता येत नाही. खाली लिहा.')
      : read.disabled ? tr('Read aloud is unavailable here.','आवाज़ में जवाब उपलब्ध नहीं है।','आवाजात उत्तर उपलब्ध नाही.') : '');
  }

  function releaseClip() {
    const player = clip;
    clip = null;
    player.onended = player.onerror = null;
    player.pause();
    player.removeAttribute('src');
    player.load();
  }

  function cancel() {
    const previous = mic;
    mic = null;
    if (previous) {
      input.readOnly = false;
      previous.abort();
    }
    if (clip) releaseClip();
    if (utterance) {
      utterance = null;
      synth.cancel();
    }
    render();
  }

  function stop() {
    cancel();
    consent = false;
    if (automatic) automatic.checked = false;
  }

  function listen() {
    if (mic) {
      cancel();
      input.focus();
      return;
    }
    cancel();
    consent ||= window.confirm(tr(
      'Your browser may send audio to its speech service. Allow dictation while this chat is open?',
      'ब्राउज़र ऑडियो अपनी वॉइस सेवा को भेज सकता है। इस चैट के खुले रहने तक अनुमति दें?',
      'ब्राउझर त्याच्या आवाज सेवेला ऑडिओ पाठवू शकतो. ही चॅट उघडी असेपर्यंत परवानगी द्यायची?'));
    if (!consent) return;
    const initial = input.value.trim();
    const retry = tr('Could not hear you. Try again or type.','सुनाई नहीं दिया। फिर बोलें या लिखें।','ऐकू आले नाही. पुन्हा बोला किंवा लिहा.');
    const review = tr('Check your words before sending.','भेजने से पहले जाँच लें।','पाठवण्यापूर्वी तपासा.');
    try {
      const session = mic = new Recognition();
      session.lang = languageConfig[state.language].locale;
      session.interimResults = true;
      session.onresult = event => {
        if (session !== mic) return;
        const text = Array.from(event.results, result => result[0].transcript).join(' ').trim();
        input.value = [initial, text].filter(Boolean).join(' ');
        input.scrollLeft = input.scrollWidth;
      };
      session.onerror = event => {
        if (session !== mic) return;
        cancel();
        render(event.error === 'network'
          ? tr('Dictation needs a connection. You can type offline.','बोलने के लिए इंटरनेट चाहिए। ऑफलाइन लिख सकते हैं।','बोलण्यासाठी इंटरनेट हवे. ऑफलाइन लिहू शकता.')
          : ['not-allowed','service-not-allowed','audio-capture'].includes(event.error)
            ? tr('Check microphone access or type instead.','माइक्रोफ़ोन की अनुमति जाँचें या लिखें।','मायक्रोफोनची परवानगी तपासा किंवा लिहा.')
            : retry);
        input.focus();
      };
      session.onend = () => {
        if (session !== mic) return;
        mic = null;
        input.readOnly = false;
        render(input.value.trim() === initial ? retry : review);
        input.focus();
      };
      input.readOnly = true;
      render(tr('Listening…','सुन रही हूँ…','ऐकत आहे…'));
      session.start();
    } catch {
      cancel();
      render(retry);
    }
  }

  function speakLocal(locale, text) {
    const unavailable = tr('No voice available. Read the reply above.','आवाज़ उपलब्ध नहीं है। ऊपर जवाब पढ़ें।','आवाज उपलब्ध नाही. वरील उत्तर वाचा.');
    if (!canSpeak) return render(unavailable);
    try {
      // Replies can include private reminder and visit details. Never send them to a remote voice.
      const language = locale.split(/[-_]/)[0].toLowerCase();
      const local = synth.getVoices().filter(v => v.localService && v.lang.split(/[-_]/)[0].toLowerCase() === language);
      const voice = local.find(v => /[-_]IN$/i.test(v.lang)) || local.find(v => v.lang === locale) || local[0];
      if (!voice) return render(unavailable);
      const line = utterance = new SpeechSynthesisUtterance(text);
      line.lang = locale;
      line.voice = voice;
      line.rate = rate;
      line.onend = line.onerror = event => {
        if (line !== utterance) return;
        utterance = null;
        render(event.type === 'error' ? unavailable : '');
      };
      render(tr('Reading aloud…','सुना रही हूँ…','वाचत आहे…'));
      synth.speak(line);
    } catch {
      cancel();
      render(unavailable);
    }
  }

  function speak() {
    cancel();
    const last = $$('.chat-message--guide').at(-1);
    if (!last || $('#assistant-drawer').hidden) return;
    const locale = last.lang || languageConfig[state.language].locale;
    const text = last.textContent;
    const path = canPlayClips() && window.SunitaPhrases.clip(locale, text);
    if (!path) return speakLocal(locale, text);

    // A cancelled or superseded download must never restart speech in the background.
    let player;
    const fallback = () => {
      if (clip !== player) return;
      releaseClip();
      speakLocal(locale, text);
    };
    try {
      const url = new URL(path, window.location.href);
      if (url.origin !== window.location.origin || !['http:', 'https:', 'blob:'].includes(url.protocol)) {
        return speakLocal(locale, text);
      }
      player = clip = new window.Audio();
      player.onended = () => {
        if (clip !== player) return;
        releaseClip();
        render();
      };
      player.onerror = fallback;
      player.src = url.href;
      player.defaultPlaybackRate = player.playbackRate = rate;
      render(tr('Reading aloud…','सुना रही हूँ…','वाचत आहे…'));
      player.play()?.catch(fallback);
    } catch {
      if (player) fallback();
      else speakLocal(locale, text);
    }
  }

  function init() {
    stop();
    // Some browsers only start enumerating installed voices after the first call.
    if (canSpeak) synth.getVoices();
    input = $('#chat-input');
    const controls = $('#voice-controls');
    controls.innerHTML = `
      <button type="button" id="voice-dictate"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="2" width="6" height="13" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v4M9 22h6"/></svg><span></span></button>
      <button type="button" id="voice-read"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 9h4l5-4v14l-5-4H3zM16 9q3 3 0 6M19 6q6 6 0 12"/></svg><span></span></button>
      <label><input type="checkbox"><span></span></label>
      <select id="voice-speed">
        <option value="0.8">0.8×</option>
        <option value="1">1×</option>
        <option value="1.2">1.2×</option>
      </select>
      <small role="status"></small>`;
    dictate = $('#voice-dictate');
    read = $('#voice-read');
    automatic = controls.querySelector('input');
    status = controls.querySelector('small');
    controls.querySelector('label span').textContent = tr('Read each reply aloud','हर जवाब सुनाएँ','प्रत्येक उत्तर वाचा');
    dictate.disabled = !Recognition;
    read.disabled = !canSpeak && !canPlayClips();
    speed = $('#voice-speed');
    speed.setAttribute('aria-label', tr('Playback speed','आवाज़ की गति','आवाजाचा वेग'));
    speed.value = String(rate);
    speed.onchange = () => {
      rate = Number(speed.value);
      if (clip) clip.defaultPlaybackRate = clip.playbackRate = rate;
      if (utterance) speak();
    };
    speed.hidden = automatic.parentElement.hidden = read.disabled;
    automatic.onchange = () => { if (!automatic.checked && (utterance || clip)) cancel(); };
    dictate.onclick = listen;
    read.onclick = () => utterance || clip ? cancel() : speak();
    $('#chat-log').setAttribute('role', 'log');
    $('#assistant-drawer .close-button').setAttribute('aria-label', tr('Close chat','चैट बंद करें','चॅट बंद करा'));
    render();
  }

  window.addEventListener('pagehide', stop);
  document.addEventListener('visibilitychange', () => { if (document.hidden) stop(); });
  return { init, stop, reply() { if (automatic?.checked) speak(); else cancel(); } };
})();
