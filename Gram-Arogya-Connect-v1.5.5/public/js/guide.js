'use strict';

// Button IDs are stable across languages. Only typed or dictated text uses the router.
const guideLabels = {
  menu: ['Main menu','मुख्य मेन्यू','मुख्य मेनू'],
  visits: ['Visits','मुलाकातें','भेटी'],
  book: ['Book a visit','PHC अपॉइंटमेंट लें','भेट बुक करा'],
  pass: ['Visit QR','टोकन QR','भेटीचा QR'],
  cancel: ['Cancel visit','मुलाकात रद्द करें','भेट रद्द करा'],
  phc: ['Find care','केंद्र खोजें','केंद्र शोधा'],
  records: ['Health records','स्वास्थ्य रिकॉर्ड','आरोग्य नोंदी'],
  share: ['Doctor QR','डॉक्टर का QR','डॉक्टरांसाठी QR'],
  revoke: ['Revoke links','लिंक रद्द करें','लिंक रद्द करा'],
  offline: ['Offline passport','ऑफ़लाइन पासपोर्ट','ऑफलाइन पासपोर्ट'],
  reminders: ['Reminders','दवा की याद','औषध आठवण'],
  family: ['Family','परिवार','कुटुंब'],
  notes: ['Visit notes','डॉक्टर के लिए नोट','भेटीच्या नोंदी'],
  emergency: ['Emergency','आपातकाल','आपत्कालीन मदत']
};

function guideChoices(ids) {
  const chips = $('.suggestion-chips');
  const canShare = currentUser?.role === 'patient' && !activeDependentName();
  const available = id => {
    if (id === 'share' || id === 'revoke') return canShare;
    return id !== 'family' || currentUser?.role === 'patient';
  };
  chips.replaceChildren(...[...ids,'emergency'].filter(available).map(id => {
    const b = document.createElement('button');
    b.type = 'button';
    b.dataset.intent = id;
    b.textContent = tr(...guideLabels[id]);
    b.onclick = () => {
      appendChat(b.textContent,'user');
      guideReply(id);
    };
    return b;
  }));
}

function greetAssistant() {
  guideReply('menu',false);
}

function answerAssistant(message) {
  const hello = /^(menu|main menu|मुख्य मेन्यू|मुख्य मेनू|hello|hi|namaste|नमस्ते|नमस्कार|हैलो|हॅलो)[.!?।\s]*$/i.test(message.trim());
  guideReply(hello ? 'menu' : Sunita.route(message));
}

function guideReply(id, speak = true) {
  const phrases = SunitaPhrases.texts[state.language];
  const main = ['visits','phc','records','reminders','family'];
  const visits = ['book','pass','cancel','notes','menu'];
  const records = ['share','revoke','offline','menu'];
  let choices = ['menu'], open = null, response;
  const next = nextVisit && [nextVisit.facility,nextVisit.date,nextVisit.slot].join(' · ');
  switch (id) {
    case 'menu':
      response = phrases.greeting;
      choices = main;
      break;
    case 'visits':
      response = next || tr('What would you like to do with your visits?','मुलाकात के लिए क्या करना है?','भेटीबद्दल काय करायचे आहे?');
      choices = visits;
      open = 'appointments';
      break;
    case 'book':
      response = phrases.booking;
      open = 'appointments';
      choices = ['phc','visits','menu'];
      break;
    case 'pass':
      response = tr('Open your saved visit to show its QR at the facility desk.','केंद्र पर QR दिखाने के लिए अपनी सहेजी हुई मुलाकात खोलें।','केंद्रावर QR दाखवण्यासाठी तुमची जतन केलेली भेट उघडा.');
      open = 'appointments';
      choices = ['visits','menu'];
      break;
    case 'cancel':
      response = tr('Find the correct visit pass. Select Cancel visit and confirm. Nothing has been cancelled here.','सही टोकन चुनें। मुलाकात रद्द करने का विकल्प चुनकर पुष्टि करें। अभी कुछ रद्द नहीं हुआ है।','योग्य पास निवडा. भेट रद्द करण्याचा पर्याय निवडून पुष्टी करा. अजून कोणतीही भेट रद्द झालेली नाही.');
      open = 'appointments';
      choices = ['visits','menu'];
      break;
    case 'phc':
      response = tr('Choose a listed centre, search nearby or type the facility name.','सूची से केंद्र चुनें, आस-पास खोजें या केंद्र का नाम लिखें।','यादीतून केंद्र निवडा, जवळ शोधा किंवा केंद्राचे नाव लिहा.');
      open = 'location';
      choices = ['book','menu'];
      break;
    case 'records':
      response = currentUser?.role === 'patient' && !activeDependentName() ? phrases.records :
        tr('Open the health summary for this profile.','इस प्रोफ़ाइल का स्वास्थ्य सारांश खोलें।','या प्रोफाइलचा आरोग्य सारांश उघडा.');
      choices = records;
      open = 'records';
      break;
    case 'share':
    case 'revoke':
      choices = ['records','menu'];
      if (currentUser?.role !== 'patient' || activeDependentName()) {
        response = tr('Doctor links are available only for the main patient profile.','डॉक्टर लिंक केवल मुख्य मरीज की प्रोफ़ाइल में उपलब्ध हैं।','डॉक्टर लिंक फक्त मुख्य रुग्णाच्या प्रोफाइलसाठी उपलब्ध आहेत.');
        break;
      }
      response = id === 'share'
        ? tr('Save your profile, then choose Create doctor QR in Records. Anyone with the link can see your saved profile until it expires or you revoke it.','प्रोफ़ाइल सहेजें और रिकॉर्ड में डॉक्टर का QR बनाएँ। लिंक रद्द होने या अवधि खत्म होने तक लिंक वाला कोई भी व्यक्ति प्रोफ़ाइल देख सकता है।','प्रोफाइल जतन करून नोंदींमध्ये डॉक्टरांसाठी QR तयार करा. मुदत संपेपर्यंत किंवा लिंक रद्द करेपर्यंत लिंक असलेली कोणतीही व्यक्ती प्रोफाइल पाहू शकते.')
        : tr('In Records, check your active links and select Revoke all doctor links.','रिकॉर्ड में सक्रिय लिंक देखें और सभी डॉक्टर लिंक रद्द करने का विकल्प चुनें।','नोंदींमध्ये सक्रिय लिंक तपासा आणि सर्व डॉक्टर लिंक रद्द करण्याचा पर्याय निवडा.');
      open = 'records';
      break;
    case 'offline':
      response = tr('Save an offline passport in Records. Use its separate passphrase on the login screen on this device.','रिकॉर्ड में ऑफ़लाइन पासपोर्ट सहेजें। इसी डिवाइस की लॉगिन स्क्रीन पर उसका अलग पासफ़्रेज़ डालें।','नोंदींमध्ये ऑफलाइन पासपोर्ट जतन करा. याच उपकरणाच्या लॉगिन स्क्रीनवर त्याचा वेगळा पासफ्रेज वापरा.');
      open = 'records';
      choices = ['records','menu'];
      break;
    case 'reminders':
      response = daily().map(r => r.time+' '+r.name).join('\n') || phrases.reminders;
      open = 'medicines';
      choices = ['family','menu'];
      break;
    case 'family':
      response = tr('Use Family in the patient account to add or switch members.','सदस्य जोड़ने या बदलने के लिए मरीज के खाते में परिवार खोलें।','सदस्य जोडण्यासाठी किंवा बदलण्यासाठी रुग्णाच्या खात्यात कुटुंब उघडा.');
      if (currentUser?.role === 'patient') open = 'family';
      break;
    case 'medical':
      response = phrases.fallback;
      choices = ['notes','phc','menu'];
      break;
    case 'notes':
      response = tr('Write down questions to show your clinician. Nobody monitors these notes.','डॉक्टर को दिखाने के लिए सवाल लिखें। इन नोट्स की कोई निगरानी नहीं करता।','डॉक्टरांना दाखवण्यासाठी प्रश्न लिहा. या नोंदींवर कोणीही लक्ष ठेवत नाही.');
      open = 'triage';
      break;
    case 'emergency':
      response = tr('Call 112 now for emergency help. This chat cannot send an ambulance or contact anyone.','आपातकालीन मदद के लिए अभी 112 पर कॉल करें। यह चैट एम्बुलेंस नहीं भेज सकती और किसी से संपर्क नहीं कर सकती।','आपत्कालीन मदतीसाठी आता 112 वर कॉल करा. ही चॅट रुग्णवाहिका पाठवू शकत नाही किंवा कोणाशी संपर्क साधू शकत नाही.');
      open = 'sos';
      break;
    default:
      response = tr('I didn’t understand. Choose a task below. I can only help with this app.','मुझे समझ नहीं आया। नीचे एक काम चुनें। मैं केवल ऐप में मदद कर सकती हूँ।','मला समजले नाही. खाली एक पर्याय निवडा. मी फक्त ॲप वापरण्यास मदत करू शकते.');
      choices = main;
  }
  appendChat(response,'guide');
  guideChoices(choices);
  if (open) {
    const b = document.createElement('button');
    b.type = 'button';
    b.dataset.open = id;
    b.className = 'care-row';
    b.textContent = (open === 'sos' ? tr('Emergency calls · 112 / 108','आपातकालीन कॉल · 112 / 108','आपत्कालीन कॉल · 112 / 108') :
      viewMeta[open] ? translate(viewMeta[open][1]) : tr(...guideLabels[id])) + ' →';
    b.onclick = () => {
      closeOverlay('assistant');
      if (open === 'family') return family();
      if (open === 'location' || open === 'sos') return openModal(open);
      navigate(open);
      if (id === 'pass' || id === 'cancel') $('.visit-pass')?.scrollIntoView({block:'center'});
    };
    $('#chat-log').append(b);
  }
  const log = $('#chat-log');
  log.scrollTop = log.scrollHeight;
  if (speak) window.SunitaVoice?.reply();
}
