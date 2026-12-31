'use strict';

// Local navigation only. Never interpret the returned ID as permission to act.
globalThis.Sunita = (() => {
  function normalize(text) {
    return text.normalize('NFKC').toLowerCase()
      .replace(/[’'\u200c\u200d\u093c]/gu, '')
      .replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ').trim();
  }

  function route(input) {
    if (typeof input !== 'string') return 'unknown';
    // Whole words and phrases, including Devanagari vowel marks. JS \b is ASCII-centric.
    const text = ' ' + normalize(input) + ' ';
    const has = (...groups) => groups.some(group =>
      group.split('|').some(phrase => text.includes(' ' + phrase + ' '))
    );

    // Escape routes take priority even when the message includes an app task.
    // These are examples, not a triage system. Always offer emergency help in the UI.
    if (has(
      'emergency|emergencies|urgent|help now|sos|s o s|ambulance|112|108|११२|१०८|accident',
      'unconscious|unresponsive|overdose|overdosed|suicide|suicidal|kill myself|self harm|choking',
      'took too many|took too much|आवश्यकता से अधिक गोलियां|बहुत सारी गोलियां खा ली|खूप गोळ्या घेतल्या',
      'heart attack|stroke|chest pain|chest hurts|heavy bleeding|severe bleeding|bleeding heavily',
      'breathless|shortness of breath|cant breathe|cannot breathe|can t breathe|not breathing',
      'trouble breathing|difficulty breathing|difficulty in breathing|breathing problem',
      'आपातकाल|आपातकालीन|आपातस्थिति|आपात स्थिति|आपत्कालीन|आपत्काल|आपत्काळ|आणीबाणी|इमरजेंसी|इमर्जन्सी',
      'एम्बुलेंस|एंबुलेंस|अँब्युलन्स|रुग्णवाहिका|दुर्घटना|अपघात|बेहोश|बेशुद्ध|आत्महत्या|तातडीची मदत|तुरंत मदद',
      'सीने में दर्द|छाती में दर्द|छातीत दुखत|छातीत दुखते|छातीत दुखतंय|सांस|साँस|श्वास',
      'saans|sans nahi|shwas|seene mein dard|seene me dard|chhati me dard|behosh|turant madad'
    )) return 'emergency';

    const medicine = has(
      'medicine|medicines|medication|medications|pill|pills|tablet|tablets|meds',
      'दवा|दवाई|दवाइयां|दवाइयाँ|गोली|गोलियां|गोलियाँ|औषध|औषधे|औषधाची|औषधांची|गोळी|गोळ्या',
      'dawa|dawai|davai|dava|goli|aushadh|aushadhachi'
    );
    const note = has('note|notes|नोट|नोट्स|भेटीची तयारी|मुलाकात की तैयारी|भेटीच्या नोंदी|भेटीची नोंद');
    if (has(
      'dose|doses|dosage|mg|side effect|side effects|diagnose|diagnosis|treatment|medical advice|prescribe',
      'pain|fever|cough|dizzy|vomiting|bp|pregnant|headache|sick|blood pressure',
      'खुराक|डोस|डोज|मात्रा|इलाज|उपचार|दर्द|बुखार|खांसी|ताप|दुखत|दुखते|सल्ला|चिकित्सा सलाह',
      'bukhar|bukhaar|dard|khurak|ilaj'
    )) return 'medical';
    if (!note && has('symptoms|symptom|लक्षण|लक्षणे')) return 'medical';
    if (medicine && has(
      'take|took|double|missed|stop|skip|which|how much|how many|safe|extra|increase|decrease',
      'mix|combine|change|switch|interaction|interactions|instead|recommend|together',
      'लेनी|लेना|लूं|लूँ|कितनी|कौन|कितना|दोगुनी|दुगनी|बदल|बदलूं|बदलूँ|सुरक्षित|साथ|एकत्र',
      'घेऊ|घ्यावी|घ्यायची|किती|कोणते|कोणती|दुप्पट|बदलू',
      'kitni|kitna|kaunsi|kaun|konsi|lu|loon|lena|leni|kiti|gheu|badal|sath|saath'
    )) return 'medical';

    const visit = has(
      'visit|visits|appointment|appointments|booking|bookings|मुलाकात|मुलाकातें|भेट|भेटी|भेटीचा|भेटीची',
      'अपॉइंटमेंट|अपॉईंटमेंट|अपॉइंटमेण्ट|अपॉइंटमेंट्स|अपाइंटमेंट|अपॉइंटमेन्ट|mulakat|mulaqat|bhet'
    );
    const book = has(
      'book|schedule appointment|schedule an appointment|schedule a visit|make an appointment|new appointment|new visit',
      'बुक|अपॉइंटमेंट लें|अपॉइंटमेंट लेना|मुलाकात तय|भेट ठरवा|मिलना है|भेटायचे आहे',
      'milna hai|appointment lena hai|appointment chahiye|appointment ghyaychi'
    );
    const cancel = has('cancel|cancelation|cancellation|रद्द|कैंसल|कॅन्सल|radd|rad');
    const qr = has('qr|q r|क्यूआर|क्यू आर');
    const record = has('record|records|report|reports|health summary|रिकॉर्ड|रिकार्ड|रिपोर्ट|अहवाल|नोंद|नोंदी|रेकॉर्ड|सारांश');
    const link = has('link|links|sharing|access|लिंक|लिंक्स|साझा|शेअर|प्रवेश');
    const share = has('share|sharing|send report|साझा|शेयर|शेअर') || (qr && (record || has('doctor|डॉक्टर|डॉक्टरांसाठी')));
    const revoke = has('revoke|unshare|निरस्त|revocation') ||
      ((link || share || record) && (cancel || has('stop|remove|delete|disable|बंद|हटाएं|हटाएँ|रोकें|थांबवा|काढा|band|hatao')));
    const offline = has('offline|passport|ऑफलाइन|पासपोर्ट');
    const pass = has('token|tokens|pass|टोकन|पास दिखाएं|पास दिखाएँ|भेटीचा पास|का पास') || (qr && !share && !link && !offline);
    const phc = has('phc|p h c|hospital|clinic|centre|center|facility|location|पीएचसी|पी एच सी|अस्पताल|अस्पतालों|रुग्णालय|दवाखाना|केंद्र|केन्द्र|kendra|aspatal');

    // Resolve related words together, but ask for clarification on unrelated tasks.
    const choices = [];
    if (revoke) choices.push('revoke');
    else if (share || link) choices.push('share');
    else if (offline) choices.push('offline');
    else if (record && !note) choices.push('records');

    const reminder = has('reminder|reminders|remind|रिमाइंडर|रिमाइंडर्स|दवा की याद|दवाई की याद|याद दिलाना|आठवण|आठवणी|athavan');
    // Only display private schedules for an explicit reminder or timing request.
    if (medicine && !reminder && !has('time|times|schedule|समय|वेळ|टाइम|waqt|samay|vel')) return 'medical';
    if (medicine || reminder) choices.push('reminders');
    if (has('family|dependent|dependents|member|members|परिवार|सदस्य|कुटुंब|कुटुंबाची|कुटुंबातील|कुटुंबीय|parivar|parivaar|kutumb')) choices.push('family');
    if (note) choices.push('notes');
    else if (cancel && !revoke && (visit || pass || book)) choices.push('cancel');
    else if (pass) choices.push('pass');
    else if (book) choices.push('book');
    else if (visit) choices.push('visits');
    else if (phc) choices.push('phc');
    return choices.length === 1 ? choices[0] : 'unknown';
  }

  return Object.freeze({ route });
})();
