'use strict';

// Shared by the chat, the player and the offline worker. Never derive a URL from user input.
function createSunitaPhrases(installed, wavClips = []) {
  const texts = {
    "en": {
      "greeting": "Namaste, I’m Sunita Tai. I can show you around the app. Where shall we start?",
      "booking": "Let’s book your visit. Pick a health centre, then choose a day and time that suit you.",
      "reminders": "Let’s set a reminder. Enter the medicine name and time from your prescription.",
      "records": "Let’s open your health records. You can see your summary there, or make a QR code for your doctor.",
      "fallback": "I can’t give medical advice, but I can help you write down questions for your doctor."
    },
    "hi": {
      "greeting": "नमस्ते, मैं सुनीता ताई हूँ। बताइए, ऐप में क्या ढूँढने में आपकी मदद करूँ?",
      "booking": "चलिए, मिलने का समय तय करते हैं। पहले स्वास्थ्य केंद्र चुनिए, फिर दिन और समय।",
      "reminders": "चलिए, दवा की याद दिलाने का इंतज़ाम करते हैं। पर्चे से दवा का नाम और समय भरिए।",
      "records": "चलिए, आपका स्वास्थ्य रिकॉर्ड खोलते हैं। यहाँ आप अपने डॉक्टर के लिए क्यू आर कोड भी बना सकते हैं।",
      "fallback": "मैं डॉक्टरी सलाह नहीं दे सकती। चलिए, डॉक्टर से जो पूछना है, वो लिख लेते हैं।"
    },
    "mr": {
      "greeting": "नमस्कार, मी सुनीता ताई. सांगा, या ॲपमध्ये तुम्हाला काय शोधायला मदत करू?",
      "booking": "चला, भेट ठरवूया. आधी आरोग्य केंद्र निवडा, मग तुम्हाला सोयीचा दिवस आणि वेळ निवडा.",
      "reminders": "चला, औषधाची आठवण लावूया. चिठ्ठीवरचं औषधाचं नाव आणि वेळ भरा.",
      "records": "चला, तुमच्या आरोग्य नोंदी पाहूया. इथे डॉक्टरांसाठी क्यू आर कोडही बनवता येतो.",
      "fallback": "मी वैद्यकीय सल्ला देऊ शकत नाही. डॉक्टरांना काय विचारायचं ते आपण लिहून घेऊया."
    }
  };
  const byLocale = new Map();
  const urls = [];
  for (const [lang, phrases] of Object.entries(texts)) {
    const clips = new Map();
    for (const [id, text] of Object.entries(phrases)) {
      const key = `${lang}/${id}`;
      const extension = wavClips.includes(key) ? "wav" : installed.includes(key) ? "mp3" : null;
      const url = extension ? `/audio/sunita/${key}.${extension}` : null;
      clips.set(text, {id, url});
      if (url) urls.push(url);
    }
    byLocale.set(lang, clips);
    byLocale.set(lang + '-IN', clips);
    Object.freeze(phrases);
  }
  function id(locale, text) {
    return byLocale.get(locale)?.get(text)?.id ?? null;
  }
  function clip(locale, text) {
    return byLocale.get(locale)?.get(text)?.url ?? null;
  }
  return Object.freeze({texts:Object.freeze(texts), urls:Object.freeze(urls), id, clip});
}

// List only audio files bundled under public/audio/sunita, e.g. 'hi/greeting'.
// Bump the service worker revision when changing the list or replacing audio.
globalThis.SunitaPhrases = createSunitaPhrases([], [
  "en/greeting", "en/booking", "en/reminders", "en/records", "en/fallback",
  "hi/greeting", "hi/booking", "hi/reminders", "hi/records", "hi/fallback",
  "mr/greeting", "mr/booking", "mr/reminders", "mr/records", "mr/fallback"
]);
