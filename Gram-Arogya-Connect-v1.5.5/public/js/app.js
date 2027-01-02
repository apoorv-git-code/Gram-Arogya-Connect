'use strict';

const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];

const defaultProfile = {
  name: '', age: null, gender: '', bloodGroup: '', village: '',
  conditions: '', allergies: '', abhaIdMasked: null, primaryHealthCenter: ''
};

const state = {
  profile: { ...defaultProfile },
  selectedSymptoms: new Set(),
  selectedDate: 0,
  selectedSlot: '11:30 AM',
  doses: {},
  socket: null,
  language: localStorage.getItem('gac-language') || 'en',
  consultMode: 'video',
  mediaStream: null,
  callTimer: null,
  callSeconds: 0,
  sidebarCollapsed: localStorage.getItem('gac-sidebar-collapsed') === 'true'
};

const viewMeta = {
  home: ['GRAM AROGYA CONNECT', 'Good morning'],
  triage: ['VISIT PREPARATION', 'Visit notes'],
  teleconsult: ['VIDEO & AUDIO CARE', 'Device preview'],
  appointments: ['VISITS & LIVE QUEUE', 'Appointments'],
  medicines: ['DAILY CARE', 'Medicines'],
  records: ['PERSONAL', 'Health records'],
  worker: ['FIELD OPERATIONS', 'ASHA workspace']
};

const languageConfig = {
  en: { locale: 'en-IN', connected: 'Connected', offline: 'Low connection' },
  hi: { locale: 'hi-IN', connected: 'कनेक्टेड', offline: 'कम नेटवर्क' },
  mr: { locale: 'mr-IN', connected: 'जोडलेले', offline: 'कमी नेटवर्क' }
};

const phraseBook = {
  'Healthcare, closer to home.': ['स्वास्थ्य सेवा, अब घर के पास।', 'आरोग्यसेवा, आता घराजवळ.'],
  'Preparing Gram Arogya Connect…': ['Gram Arogya Connect तैयार हो रहा है…', 'Gram Arogya Connect तयार होत आहे…'],
  'Offline-ready': ['ऑफ़लाइन तैयार', 'ऑफलाइन तयार'],
  'Connected village care': ['जुड़ी हुई ग्रामीण स्वास्थ्य सेवा', 'जोडलेली ग्राम आरोग्यसेवा'],
  'Language': ['भाषा', 'भाषा'],
  'Home': ['मुख्य पृष्ठ', 'मुख्यपृष्ठ'],
  'Health check': ['स्वास्थ्य जाँच', 'आरोग्य तपासणी'],
  'Teleconsultation': ['टेलीपरामर्श', 'दूरस्थ सल्ला'],
  'Appointments': ['अपॉइंटमेंट', 'भेटी'],
  'Medicines': ['दवाइयाँ', 'औषधे'],
  'Health records': ['स्वास्थ्य रिकॉर्ड', 'आरोग्य नोंदी'],
  'ASHA workspace': ['आशा कार्यक्षेत्र', 'आशा कार्यक्षेत्र'],
  'Need assistance?': ['मदद चाहिए?', 'मदत हवी आहे?'],
  'Ask Sunita Tai anytime': ['सुनीता ताई से कभी भी पूछें', 'सुनीता ताईंना कधीही विचारा'],
  'ABHA linked': ['ABHA से जुड़ा', 'ABHA शी जोडलेले'],
  'GRAM AROGYA CONNECT': ['GRAM AROGYA CONNECT', 'GRAM AROGYA CONNECT'],
  'GUIDED HEALTH CHECK': ['मार्गदर्शित स्वास्थ्य जाँच', 'मार्गदर्शित आरोग्य तपासणी'],
  'Check your symptoms': ['अपने लक्षण जाँचें', 'तुमची लक्षणे तपासा'],
  'VISITS & LIVE QUEUE': ['भेट और लाइव कतार', 'भेटी आणि लाईव्ह रांग'],
  'DAILY CARE': ['दैनिक देखभाल', 'दैनिक काळजी'],
  'ABHA-LINKED': ['ABHA से जुड़ा', 'ABHA शी जोडलेले'],
  'FIELD OPERATIONS': ['क्षेत्र कार्य', 'क्षेत्रीय कामकाज'],
  'Good morning, Sunita': ['सुप्रभात, सुनीता', 'शुभ सकाळ, सुनीता'],
  'CARE PLAN · TODAY': ['आज की देखभाल योजना', 'आजची आरोग्य योजना'],
  'Your health, made simple.': ['आपका स्वास्थ्य, अब आसान।', 'तुमचे आरोग्य, आता सोपे.'],
  'Check symptoms, manage medicines, and reach your nearest care team—all in one place.': ['लक्षण जाँचें, दवाइयाँ संभालें और नज़दीकी स्वास्थ्य टीम से जुड़ें—सब एक ही जगह।', 'लक्षणे तपासा, औषधे सांभाळा आणि जवळच्या आरोग्य सेवेशी जोडा—सर्व एकाच ठिकाणी.'],
  'Start health check': ['स्वास्थ्य जाँच शुरू करें', 'आरोग्य तपासणी सुरू करा'],
  'Book a visit': ['अपॉइंटमेंट लें', 'भेट बुक करा'],
  'Care is ready': ['देखभाल तैयार है', 'सेवा तयार आहे'],
  'QUICK ACTIONS': ['त्वरित कार्य', 'जलद कृती'],
  'What would you like to do?': ['आप क्या करना चाहेंगे?', 'तुम्हाला काय करायचे आहे?'],
  'Check symptoms': ['लक्षण जाँचें', 'लक्षणे तपासा'],
  'Guided health assessment': ['मार्गदर्शित स्वास्थ्य आकलन', 'मार्गदर्शित आरोग्य मूल्यांकन'],
  'Book PHC visit': ['PHC अपॉइंटमेंट लें', 'PHC भेट बुक करा'],
  'Choose a time, skip the queue': ['समय चुनें, कतार से बचें', 'वेळ निवडा, रांग टाळा'],
  'Track medicines': ['दवाइयाँ ट्रैक करें', 'औषधांची नोंद ठेवा'],
  '2 doses remaining today': ['आज 2 खुराक बाकी हैं', 'आज 2 डोस बाकी आहेत'],
  'View records': ['रिकॉर्ड देखें', 'नोंदी पाहा'],
  'ABHA-linked health history': ['ABHA से जुड़ा स्वास्थ्य इतिहास', 'ABHA शी जोडलेला आरोग्य इतिहास'],
  'TODAY': ['आज', 'आज'],
  'Your care timeline': ['आज की देखभाल', 'आजची आरोग्य रूपरेषा'],
  'Morning BP recorded': ['सुबह का BP दर्ज हुआ', 'सकाळचा BP नोंदवला'],
  'Done': ['पूरा', 'पूर्ण'],
  'After lunch · 01:30 PM': ['दोपहर के भोजन के बाद · 01:30', 'दुपारच्या जेवणानंतर · 01:30'],
  'View': ['देखें', 'पाहा'],
  'PHC follow-up': ['PHC फॉलो-अप', 'PHC पाठपुरावा'],
  'Tomorrow · 11:30 AM': ['कल · 11:30', 'उद्या · 11:30'],
  'Upcoming': ['आगामी', 'आगामी'],
  'HEALTH SNAPSHOT': ['स्वास्थ्य सारांश', 'आरोग्य सारांश'],
  'See history': ['इतिहास देखें', 'इतिहास पाहा'],
  'Watch': ['ध्यान दें', 'लक्ष द्या'],
  'Normal': ['सामान्य', 'सामान्य'],
  'Pulse': ['नाड़ी', 'नाडी'],
  'A small reminder': ['एक छोटी याद', 'एक छोटी आठवण'],
  'Rest for five minutes before your next BP reading.': ['अगला BP मापने से पहले पाँच मिनट आराम करें।', 'पुढील BP मोजण्यापूर्वी पाच मिनिटे विश्रांती घ्या.'],
  'YOUR VILLAGE HEALTH GUIDE': ['आपकी ग्राम स्वास्थ्य मार्गदर्शक', 'तुमची ग्राम आरोग्य मार्गदर्शक'],
  'Namaste, I’m Sunita Tai.': ['नमस्ते, मैं सुनीता ताई हूँ।', 'नमस्कार, मी सुनीता ताई.'],
  'Ask me about symptoms, medicines, schemes, or your next PHC visit.': ['मुझसे लक्षण, दवाइयाँ, योजनाएँ या अगली PHC यात्रा के बारे में पूछें।', 'लक्षणे, औषधे, योजना किंवा पुढील PHC भेटीबद्दल मला विचारा.'],
  'Ask Sunita Tai': ['सुनीता ताई से पूछें', 'सुनीता ताईंना विचारा'],
  'App help only · No medical advice': ['सिर्फ़ ऐप में मदद · डॉक्टरी सलाह नहीं', 'फक्त ॲपसाठी मदत · वैद्यकीय सल्ला नाही'],
  'GUIDED CHECK': ['मार्गदर्शित जाँच', 'मार्गदर्शित तपासणी'],
  'How are you feeling today?': ['आज आप कैसा महसूस कर रहे हैं?', 'आज तुम्हाला कसे वाटत आहे?'],
  'Select everything you feel. This helps your care team understand what you need.': ['जो भी महसूस हो रहा है, उसे चुनें। इससे देखभाल टीम आपकी जरूरत समझेगी।', 'तुम्हाला जे काही जाणवते ते निवडा. यामुळे आरोग्य टीमला तुमची गरज समजेल.'],
  'Your answers stay private': ['आपके जवाब निजी रहते हैं', 'तुमची उत्तरे खाजगी राहतात'],
  'Choose your symptoms': ['अपने लक्षण चुनें', 'तुमची लक्षणे निवडा'],
  'You can select more than one': ['आप एक से अधिक चुन सकते हैं', 'तुम्ही एकापेक्षा अधिक निवडू शकता'],
  'Anything else?': ['कुछ और?', 'आणखी काही?'],
  'Check my symptoms': ['मेरे लक्षण जाँचें', 'माझी लक्षणे तपासा'],
  'DOCTOR SUPPORT': ['डॉक्टर सहायता', 'डॉक्टर मदत'],
  'A doctor is one tap away': ['डॉक्टर बस एक टैप दूर हैं', 'डॉक्टर फक्त एका टॅपवर'],
  'Connect with the PHC care team if you are unsure or worried.': ['अगर आप चिंतित या अनिश्चित हैं तो PHC टीम से जुड़ें।', 'शंका किंवा काळजी असल्यास PHC टीमशी संपर्क करा.'],
  'Talk to a doctor': ['डॉक्टर से बात करें', 'डॉक्टरांशी बोला'],
  'Available today · 8 AM–8 PM': ['आज उपलब्ध · सुबह 8–रात 8', 'आज उपलब्ध · सकाळी 8–रात्री 8'],
  'Fever': ['बुखार', 'ताप'], 'Cough': ['खाँसी', 'खोकला'], 'Headache': ['सिरदर्द', 'डोकेदुखी'],
  'Stomach pain': ['पेट दर्द', 'पोटदुखी'], 'Dizziness': ['चक्कर', 'चक्कर'], 'Weakness': ['कमजोरी', 'अशक्तपणा'],
  'Breathlessness': ['साँस फूलना', 'श्वास घेण्यास त्रास'], 'Chest pain': ['सीने में दर्द', 'छातीत दुखणे'], 'Pregnancy concern': ['गर्भावस्था चिंता', 'गर्भावस्थेची चिंता'],
  'VIDEO & AUDIO CARE': ['वीडियो और ऑडियो देखभाल', 'व्हिडिओ आणि ऑडिओ सेवा'],
  'Talk to a doctor from home.': ['घर से डॉक्टर से बात करें।', 'घरातून डॉक्टरांशी बोला.'],
  'Connect securely with a PHC doctor, share your symptom summary, and receive clear next steps.': ['PHC डॉक्टर से सुरक्षित जुड़ें, लक्षण साझा करें और आगे के स्पष्ट निर्देश पाएँ।', 'PHC डॉक्टरांशी सुरक्षितपणे जोडा, लक्षणे शेअर करा आणि पुढील स्पष्ट सूचना मिळवा.'],
  'Private consultation': ['निजी परामर्श', 'खाजगी सल्ला'],
  'Ready to connect': ['जुड़ने के लिए तैयार', 'जोडण्यासाठी तयार'],
  '⌾ Encrypted': ['⌾ सुरक्षित', '⌾ सुरक्षित'],
  'Mute': ['म्यूट', 'म्यूट'], 'Camera': ['कैमरा', 'कॅमेरा'], 'End': ['समाप्त', 'समाप्त'],
  'CONSULTATION MODE': ['परामर्श का तरीका', 'सल्ल्याचा प्रकार'],
  'How would you like to connect?': ['आप कैसे जुड़ना चाहेंगे?', 'तुम्हाला कसे जोडायचे आहे?'],
  'Video call': ['वीडियो कॉल', 'व्हिडिओ कॉल'], 'Audio only': ['केवल ऑडियो', 'फक्त ऑडिओ'],
  'Start consultation': ['परामर्श शुरू करें', 'सल्ला सुरू करा'],
  'By continuing, you consent to sharing your current profile and selected symptoms with the doctor.': ['आगे बढ़कर आप वर्तमान प्रोफ़ाइल और चुने हुए लक्षण डॉक्टर से साझा करने की सहमति देते हैं।', 'पुढे जाऊन तुम्ही सध्याची प्रोफाइल आणि निवडलेली लक्षणे डॉक्टरांशी शेअर करण्यास संमती देता.'],
  'Available now': ['अभी उपलब्ध', 'आता उपलब्ध'], 'MBBS · Family Medicine': ['MBBS · पारिवारिक चिकित्सा', 'MBBS · कौटुंबिक वैद्यक'],
  'Languages': ['भाषाएँ', 'भाषा'], 'Experience': ['अनुभव', 'अनुभव'], '12 years': ['12 वर्ष', '12 वर्षे'],
  '238 village consultations': ['238 ग्रामीण परामर्श', '238 ग्रामीण सल्ले'],
  'BEFORE YOU JOIN': ['जुड़ने से पहले', 'जोडण्यापूर्वी'], 'Device check': ['डिवाइस जाँच', 'डिव्हाइस तपासणी'], 'Check again': ['फिर जाँचें', 'पुन्हा तपासा'],
  'Network': ['नेटवर्क', 'नेटवर्क'], 'Connection looks good': ['कनेक्शन अच्छा है', 'कनेक्शन चांगले आहे'],
  'Microphone': ['माइक्रोफोन', 'मायक्रोफोन'], 'Checked when call starts': ['कॉल शुरू होने पर जाँच होगी', 'कॉल सुरू होताना तपासले जाईल'],
  'Schedule for later': ['बाद के लिए तय करें', 'नंतरची वेळ ठरवा'], 'Choose a doctor and preferred time': ['डॉक्टर और समय चुनें', 'डॉक्टर आणि वेळ निवडा'],
  'RECENT CONSULTATIONS': ['हाल के परामर्श', 'अलीकडील सल्ले'], 'Your care conversations': ['आपकी स्वास्थ्य बातचीत', 'तुमचे आरोग्य संवाद'],
  'Blood pressure follow-up': ['रक्तचाप फॉलो-अप', 'रक्तदाब पाठपुरावा'], 'Medicine review': ['दवा समीक्षा', 'औषध आढावा'], 'Summary →': ['सारांश →', 'सारांश →'],
  'PHC APPOINTMENTS': ['PHC अपॉइंटमेंट', 'PHC भेटी'], 'Plan your visit without the wait.': ['बिना प्रतीक्षा अपनी यात्रा तय करें।', 'प्रतीक्षा न करता भेटीचे नियोजन करा.'],
  'Pick your facility and preferred time. Your live token updates automatically.': ['केंद्र और समय चुनें। आपका लाइव टोकन अपने आप अपडेट होगा।', 'केंद्र आणि वेळ निवडा. तुमचे लाईव्ह टोकन आपोआप अपडेट होईल.'],
  'Healthcare facility': ['स्वास्थ्य केंद्र', 'आरोग्य केंद्र'], 'Choose a date': ['तारीख चुनें', 'तारीख निवडा'], 'Available time': ['उपलब्ध समय', 'उपलब्ध वेळ'],
  'Confirm appointment': ['अपॉइंटमेंट पक्का करें', 'भेट निश्चित करा'], 'LIVE QUEUE': ['लाइव कतार', 'लाईव्ह रांग'], 'Live': ['लाइव', 'लाईव्ह'],
  'Now serving': ['अभी सेवा में', 'सध्या सेवा'], 'People waiting': ['प्रतीक्षा में लोग', 'प्रतीक्षेत लोक'], 'Estimated wait': ['अनुमानित प्रतीक्षा', 'अंदाजे प्रतीक्षा'],
  'Queue information refreshes automatically when connected.': ['कनेक्ट होने पर कतार की जानकारी अपने आप अपडेट होती है।', 'जोडलेले असताना रांगेची माहिती आपोआप अपडेट होते.'],
  'DAILY MEDICINES': ['दैनिक दवाइयाँ', 'दैनिक औषधे'], 'Stay on track, one dose at a time.': ['एक-एक खुराक के साथ नियमित रहें।', 'प्रत्येक डोससोबत नियमित राहा.'],
  'Tap “Taken” after each dose. Your progress is saved on this device.': ['हर खुराक के बाद “लिया” दबाएँ। प्रगति इस डिवाइस पर सुरक्षित रहेगी।', 'प्रत्येक डोसनंतर “घेतले” दाबा. प्रगती या डिव्हाइसवर जतन होईल.'],
  'Today': ['आज', 'आज'], 'TODAY’S SCHEDULE': ['आज की समय-सारणी', 'आजचे वेळापत्रक'], 'LATEST PRESCRIPTION': ['नवीनतम पर्चा', 'नवीनतम प्रिस्क्रिप्शन'],
  'Wednesday, 17 September': ['बुधवार, 17 सितंबर', 'बुधवार, 17 सप्टेंबर'], 'Updated 12 September 2026': ['12 सितंबर 2026 को अपडेट', '12 सप्टेंबर 2026 रोजी अद्ययावत'],
  'View prescription': ['पर्चा देखें', 'प्रिस्क्रिप्शन पाहा'], 'Morning': ['सुबह', 'सकाळ'], 'Afternoon': ['दोपहर', 'दुपार'], 'Night': ['रात', 'रात्र'],
  'After breakfast': ['नाश्ते के बाद', 'नाश्त्यानंतर'], 'After lunch': ['दोपहर के भोजन के बाद', 'दुपारच्या जेवणानंतर'], 'After dinner': ['रात के भोजन के बाद', 'रात्रीच्या जेवणानंतर'],
  'Mark taken': ['लिया हुआ दर्ज करें', 'घेतल्याची नोंद करा'], '✓ Taken': ['✓ लिया', '✓ घेतले'],
  'ABHA HEALTH RECORDS': ['ABHA स्वास्थ्य रिकॉर्ड', 'ABHA आरोग्य नोंदी'], 'Your health story, safely together.': ['आपकी स्वास्थ्य कहानी, सुरक्षित और एक साथ।', 'तुमचा आरोग्य इतिहास, सुरक्षित आणि एकत्र.'],
  'Important information for you and your care team, even with low connectivity.': ['कम नेटवर्क में भी आपके और देखभाल टीम के लिए जरूरी जानकारी।', 'कमी नेटवर्कमध्येही तुमच्यासाठी आणि आरोग्य टीमसाठी महत्त्वाची माहिती.'],
  'Name': ['नाम', 'नाव'], 'ABHA number': ['ABHA नंबर', 'ABHA क्रमांक'], '✓ Verified': ['✓ सत्यापित', '✓ सत्यापित'],
  'Female · 34 years · B+': ['महिला · 34 वर्ष · B+', 'महिला · 34 वर्षे · B+'], 'Hypertension': ['उच्च रक्तचाप', 'उच्च रक्तदाब'], 'Sulfa drugs': ['सल्फा दवाइयाँ', 'सल्फा औषधे'],
  'None recorded': ['कोई जानकारी दर्ज नहीं', 'माहिती नोंदवलेली नाही'],
  'MEDICAL SUMMARY': ['चिकित्सा सारांश', 'वैद्यकीय सारांश'], 'Shared with your care team': ['आपकी देखभाल टीम के साथ साझा', 'आरोग्य टीमसोबत शेअर केलेले'],
  'Up to date': ['अद्यतनित', 'अद्ययावत'], 'Conditions': ['स्वास्थ्य स्थितियाँ', 'आरोग्य समस्या'], 'Allergies': ['एलर्जी', 'अॅलर्जी'], 'Blood group': ['रक्त समूह', 'रक्तगट'], 'Last visit': ['पिछली यात्रा', 'मागील भेट'],
  'RECENT ACTIVITY': ['हाल की गतिविधि', 'अलीकडील कृती'], 'Documents and consultations': ['दस्तावेज़ और परामर्श', 'कागदपत्रे आणि सल्ले'],
  'PHC prescription': ['PHC पर्चा', 'PHC प्रिस्क्रिप्शन'], 'Blood test report': ['रक्त जाँच रिपोर्ट', 'रक्त तपासणी अहवाल'], 'Outpatient consultation': ['बाह्यरोगी परामर्श', 'बाह्यरुग्ण सल्ला'],
  'View →': ['देखें →', 'पाहा →'], 'ASHA WORKSPACE': ['आशा कार्यक्षेत्र', 'आशा कार्यक्षेत्र'], 'Today’s village care list.': ['आज की ग्राम देखभाल सूची।', 'आजची ग्राम आरोग्य यादी.'],
  'Prioritised visits, risk flags, and offline records ready to sync.': ['प्राथमिक यात्राएँ, जोखिम संकेत और सिंक के लिए तैयार ऑफ़लाइन रिकॉर्ड।', 'प्राधान्य भेटी, जोखीम चिन्हे आणि सिंकसाठी तयार ऑफलाइन नोंदी.'],
  'Sync 3 records': ['3 रिकॉर्ड सिंक करें', '3 नोंदी सिंक करा'], 'Home visits': ['घर की यात्राएँ', 'गृहभेटी'], '3 completed': ['3 पूरी', '3 पूर्ण'], 'High priority': ['उच्च प्राथमिकता', 'उच्च प्राधान्य'],
  'Needs attention': ['ध्यान आवश्यक', 'लक्ष आवश्यक'], 'Offline records': ['ऑफ़लाइन रिकॉर्ड', 'ऑफलाइन नोंदी'], 'Ready to sync': ['सिंक के लिए तैयार', 'सिंकसाठी तयार'], 'Households covered': ['कवर किए घर', 'समाविष्ट कुटुंबे'], 'This month': ['इस महीने', 'या महिन्यात'],
  'PRIORITY VISITS': ['प्राथमिक यात्राएँ', 'प्राधान्य भेटी'], 'Patients needing follow-up': ['फॉलो-अप वाले मरीज', 'पाठपुरावा आवश्यक रुग्ण'], 'View all': ['सभी देखें', 'सर्व पाहा'],
  'Follow-up': ['फॉलो-अप', 'पाठपुरावा'], 'Routine': ['नियमित', 'नियमित'], 'Open': ['खोलें', 'उघडा'],
  'High-risk pregnancy · 32 weeks': ['उच्च जोखिम गर्भावस्था · 32 सप्ताह', 'उच्च जोखीम गर्भावस्था · 32 आठवडे'], 'Diabetes follow-up · Glucose due': ['मधुमेह फॉलो-अप · ग्लूकोज़ जाँच बाकी', 'मधुमेह पाठपुरावा · ग्लुकोज तपासणी बाकी'], 'Infant vaccination · Dose 2': ['शिशु टीकाकरण · खुराक 2', 'बाल लसीकरण · डोस 2'],
  'Check': ['जाँच', 'तपासणी'], 'Book a PHC visit': ['PHC अपॉइंटमेंट लें', 'PHC भेट बुक करा'],
  'Doctor': ['डॉक्टर', 'डॉक्टर'], 'Visits': ['यात्राएँ', 'भेटी'], 'Records': ['रिकॉर्ड', 'नोंदी'], 'Emergency': ['आपातकाल', 'आपत्काल'],
  'PERSONAL DETAILS': ['व्यक्तिगत विवरण', 'वैयक्तिक माहिती'], 'Your profile': ['आपकी प्रोफ़ाइल', 'तुमची प्रोफाइल'], 'Full name': ['पूरा नाम', 'पूर्ण नाव'], 'Age': ['उम्र', 'वय'], 'Village': ['गाँव', 'गाव'], 'Save profile': ['प्रोफ़ाइल सहेजें', 'प्रोफाइल जतन करा'],
  'EMERGENCY HELP': ['आपातकालीन सहायता', 'आपत्कालीन मदत'], 'Call an ambulance?': ['एम्बुलेंस बुलाएँ?', 'रुग्णवाहिका बोलवायची?'],
  'We’ll share your name and current location with the nearest emergency team.': ['हम आपका नाम और स्थान नज़दीकी आपातकालीन टीम से साझा करेंगे।', 'आम्ही तुमचे नाव आणि स्थान जवळच्या आपत्कालीन टीमसोबत शेअर करू.'],
  'Send emergency alert': ['आपातकालीन अलर्ट भेजें', 'आपत्कालीन सूचना पाठवा'], 'Cancel': ['रद्द करें', 'रद्द करा'], 'For immediate voice assistance, call 108.': ['तुरंत सहायता के लिए 108 पर कॉल करें।', 'तातडीच्या मदतीसाठी 108 वर कॉल करा.'],
  'ALERT SENT': ['अलर्ट भेजा गया', 'सूचना पाठवली'], 'Help is on the way.': ['मदद रास्ते में है।', 'मदत येत आहे.'], 'The nearest response team has been notified.': ['नज़दीकी टीम को सूचित किया गया है।', 'जवळच्या टीमला माहिती दिली आहे.'], 'Return to app': ['ऐप पर लौटें', 'अॅपवर परत या'],
  'Village health guide': ['ग्राम स्वास्थ्य मार्गदर्शक', 'ग्राम आरोग्य मार्गदर्शक'], 'My BP is high': ['मेरा BP अधिक है', 'माझा BP जास्त आहे'], 'Medicine reminder': ['दवा की याद', 'औषध आठवण'],
  'Namaste! How can I help you today? You can ask about medicines, symptoms, appointments, or government schemes.': ['नमस्ते! आज मैं आपकी कैसे मदद कर सकती हूँ? आप दवाइयों, लक्षणों, अपॉइंटमेंट या सरकारी योजनाओं के बारे में पूछ सकते हैं।', 'नमस्कार! आज मी तुमची कशी मदत करू शकते? तुम्ही औषधे, लक्षणे, भेटी किंवा सरकारी योजनांबद्दल विचारू शकता.'],
  'Saved': ['सहेजा गया', 'जतन केले'], 'Your changes were saved.': ['आपके बदलाव सहेजे गए।', 'तुमचे बदल जतन झाले.'],
  'Document ready': ['दस्तावेज़ तैयार', 'कागदपत्र तयार'], 'This demo record is available in your ABHA timeline.': ['यह डेमो रिकॉर्ड आपकी ABHA समयरेखा में उपलब्ध है।', 'ही डेमो नोंद तुमच्या ABHA आरोग्यक्रमात उपलब्ध आहे.'],
  'Visit opened': ['यात्रा खोली गई', 'भेट उघडली'], 'Patient details are ready for the ASHA worker.': ['मरीज का विवरण आशा कार्यकर्ता के लिए तैयार है।', 'रुग्णाची माहिती आशा कार्यकर्तीसाठी तयार आहे.'],
  'Select a symptom': ['एक लक्षण चुनें', 'एक लक्षण निवडा'], 'Choose at least one symptom before continuing.': ['आगे बढ़ने से पहले कम से कम एक लक्षण चुनें।', 'पुढे जाण्यापूर्वी किमान एक लक्षण निवडा.'],
  'Confirming…': ['पुष्टि हो रही है…', 'निश्चित करत आहे…'], 'Appointment confirmed': ['अपॉइंटमेंट पक्का हुआ', 'भेट निश्चित झाली'],
  'Dose recorded': ['खुराक दर्ज हुई', 'डोस नोंदवला'], 'Dose marked incomplete': ['खुराक अधूरी दर्ज हुई', 'डोस अपूर्ण म्हणून नोंदवला'],
  'Profile updated': ['प्रोफ़ाइल अपडेट हुई', 'प्रोफाइल अद्ययावत झाली'], 'Your changes were securely synced.': ['आपके बदलाव सुरक्षित रूप से सिंक हुए।', 'तुमचे बदल सुरक्षितपणे सिंक झाले.'],
  'Saved on this device': ['इस डिवाइस पर सहेजा गया', 'या डिव्हाइसवर जतन केले'], 'Changes will sync when you are connected.': ['कनेक्ट होने पर बदलाव सिंक होंगे।', 'कनेक्शन मिळाल्यावर बदल सिंक होतील.'],
  'Sending alert…': ['अलर्ट भेजा जा रहा है…', 'सूचना पाठवत आहे…'], 'Records synced': ['रिकॉर्ड सिंक हुए', 'नोंदी सिंक झाल्या'],
  'Sync complete': ['सिंक पूरा हुआ', 'सिंक पूर्ण झाले'], 'Still saved offline': ['अभी भी ऑफ़लाइन सुरक्षित', 'अजूनही ऑफलाइन जतन'], 'We’ll retry when the connection improves.': ['कनेक्शन बेहतर होने पर फिर कोशिश होगी।', 'कनेक्शन सुधारल्यावर पुन्हा प्रयत्न करू.'], 'Retry sync': ['फिर सिंक करें', 'पुन्हा सिंक करा']
};

let staticTextNodes = [];

const symptoms = [
  { id: 'fever', label: 'Fever', icon: '♨' },
  { id: 'cough', label: 'Cough', icon: '◌' },
  { id: 'headache', label: 'Headache', icon: '◉' },
  { id: 'stomach', label: 'Stomach pain', icon: '◇' },
  { id: 'dizziness', label: 'Dizziness', icon: '≈' },
  { id: 'weakness', label: 'Weakness', icon: '↘' },
  { id: 'breathing', label: 'Breathlessness', icon: '≋' },
  { id: 'chest', label: 'Chest pain', icon: '♡' },
  { id: 'maternal', label: 'Pregnancy concern', icon: '○' }
];



document.addEventListener('DOMContentLoaded', init);

function init() {
  if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
  window.scrollTo(0, 0);
  const preferredLanguage = state.language;
  state.language = 'en';
  bindSidebar();
  const ready = initAccount();
  bindNavigation();
  bindActions();
  renderDates();
  renderSlots();
  renderSymptoms();
  renderMedicines();
  updateProfileUI();
  captureStaticText();
  applyLanguage(preferredLanguage);
  initCare();
  ready.finally(runLoader);
  window.addEventListener('online', updateConnectionState);
  window.addEventListener('offline', updateConnectionState);
  window.addEventListener('hashchange', routeFromHash);
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && !event.defaultPrevented && !event.isComposing && !document.querySelector('dialog[open]')) closeAllOverlays();
  });
  window.addEventListener('pagehide', stopPreview);
  routeFromHash();
}

function runLoader() {
  $('#app-loader')?.remove();
  $('#app').setAttribute('aria-hidden','false');
}

function bindNavigation() {
  $$('[data-page]').forEach(button => button.addEventListener('click', () => navigate(button.dataset.page)));
  $$('[data-go]').forEach(button => button.addEventListener('click', () => navigate(button.dataset.go)));
  $$('[data-nav]').forEach(link => link.addEventListener('click', event => {
    event.preventDefault();
    navigate(link.dataset.nav);
  }));
}

function bindSidebar() {
  const toggle = $('#sidebar-toggle');
  if (!toggle) return;
  toggle.addEventListener('click', () => {
    state.sidebarCollapsed = !state.sidebarCollapsed;
    localStorage.setItem('gac-sidebar-collapsed', String(state.sidebarCollapsed));
    applySidebarState();
  });
  window.addEventListener('resize', applySidebarState, { passive: true });
  applySidebarState();
}

function applySidebarState() {
  const shell = $('#app');
  const toggle = $('#sidebar-toggle');
  if (!shell || !toggle) return;
  const collapsed = state.sidebarCollapsed && window.innerWidth > 900;
  shell.classList.toggle('sidebar-collapsed', collapsed);
  toggle.setAttribute('aria-expanded', String(!collapsed));
  const labels = state.language === 'hi'
    ? ['साइडबार खोलें', 'साइडबार छोटा करें']
    : state.language === 'mr'
      ? ['साइडबार उघडा', 'साइडबार लहान करा']
      : ['Expand sidebar', 'Collapse sidebar'];
  const label = collapsed ? labels[0] : labels[1];
  toggle.setAttribute('aria-label', label);
  toggle.title = label;
  const assistiveLabel = $('.sr-only', toggle);
  if (assistiveLabel) assistiveLabel.textContent = label;
}

function updateSidebarTooltips() {
  $$('.side-nav .nav-item').forEach(button => {
    const label = $('.nav-label', button);
    if (label) button.dataset.tooltip = label.textContent.trim();
  });
}

function navigate(view, updateHash = true) {
  if (updateHash) $('#toast').classList.remove('is-visible');
  if (!Object.hasOwn(viewMeta,view)) view = 'home';
  if (view === 'worker' && currentUser?.role !== 'asha') view = 'home';
  if (view === 'worker') loadAshaPatients();
  if (view !== 'teleconsult') stopPreview();
  else runDeviceCheck();
  if (view === 'home') renderToday();
  if (view === 'records') refreshShareStatus();
  $$('.page').forEach(page => page.classList.toggle('is-active', page.dataset.view === view));
  $$('[data-page]').forEach(button => button.classList.toggle('is-active', button.dataset.page === view));
  const [eyebrow, title] = viewMeta[view];
  $('#view-eyebrow').textContent = translate(eyebrow);
  $('#view-title').textContent = view === 'home' ? `${greeting()}, ${firstName(state.profile.name)}` : translate(title);
  if (updateHash && location.hash !== `#${view}`) history.pushState(null, '', `#${view}`);
  window.scrollTo({ top: 0, behavior: updateHash && !matchMedia('(prefers-reduced-motion: reduce)').matches ? 'smooth' : 'instant' });
}

function routeFromHash() {
  navigate(location.hash.replace('#', '') || 'home', false);
}

function bindActions() {
  $$('[data-action="profile"]').forEach(button => button.addEventListener('click', () => openModal('profile')));
  $$('[data-action="sos"]').forEach(button => button.addEventListener('click', () => openModal('sos')));
  $$('[data-action="assistant"]').forEach(button => button.addEventListener('click', openAssistant));
  $$('[data-action="doctor"]').forEach(button => button.addEventListener('click', () => navigate('teleconsult')));
  $$('[data-close]').forEach(button => button.addEventListener('click', () => closeOverlay(button.dataset.close)));
  $('#profile-form').addEventListener('submit', saveProfile);
  $('#assess-button').addEventListener('click', assessSymptoms);
  $('#symptom-details').addEventListener('input', () => $('#triage-result').hidden = true);
  $('#book-button').addEventListener('click', bookAppointment);
  $('#dispatch-sos').addEventListener('click', dispatchSOS);
  $('#sync-button')?.addEventListener('click', syncOfflineRecords);
  $('#facility-select').addEventListener('change', event => $('#queue-facility').textContent = event.target.value);
  $('#language-select').addEventListener('change', event => applyLanguage(event.target.value));
  $('#chat-form').addEventListener('submit', sendChat);
  $$('[data-consult-mode]').forEach(button => button.addEventListener('click', () => selectConsultMode(button.dataset.consultMode)));
  $('#start-consultation').addEventListener('click', startConsultation);
  $('#end-consultation').addEventListener('click', endConsultation);
  $('#toggle-mic').addEventListener('click', toggleMicrophone);
  $('#toggle-camera').addEventListener('click', toggleCamera);
  $('#rerun-device-check').addEventListener('click', runDeviceCheck);
  $('#schedule-consultation').addEventListener('click', () => {
    navigate('appointments');
    showToast(translate('Appointments'), translate('Choose a date'));
  });

}

let overlayTrigger;
function openModal(name) {
  overlayTrigger = document.activeElement;
  if (name === 'profile') populateProfileForm();
  if (name === 'sos') {
    $('#sos-ready').hidden = false;
    $('#sos-sent').hidden = true;
  }
  $(`#${name}-modal`).hidden = false;
  if (name === 'location') window.openPhcMap();
  document.body.style.overflow = 'hidden';
  $('#app').inert = true;
  $(`#${name}-modal .close-button`).focus({preventScroll:true});
}

function restoreOverlayFocus() {
  $('#app').inert = false;
  overlayTrigger?.focus({preventScroll:true});
  overlayTrigger = null;
}

function closeOverlay(name) {
  if (name === 'assistant') { window.SunitaVoice?.stop(); $('#assistant-drawer').hidden = true; }
  else {
    const modal = $(`#${name}-modal`);
    if (modal) modal.hidden = true;
  }
  if ($$('.modal:not([hidden])').length === 0) {
    document.body.style.overflow = '';
    restoreOverlayFocus();
  }
}

function closeAllOverlays() {
  window.SunitaVoice?.stop();
  $$('.modal').forEach(modal => modal.hidden = true);
  $('#assistant-drawer').hidden = true;
  document.body.style.overflow = '';
  restoreOverlayFocus();
}

function openAssistant() {
  overlayTrigger = document.activeElement;
  $('#assistant-drawer').hidden = false;
  $('#chat-input').focus({preventScroll:true});
}

function renderSymptoms() {
  $('#symptom-grid').innerHTML = symptoms.map(item => `
    <button class="symptom-card${state.selectedSymptoms.has(item.id) ? ' is-selected' : ''}" type="button" data-symptom="${item.id}" aria-pressed="${state.selectedSymptoms.has(item.id)}">
      <span aria-hidden="true">${item.icon}</span><strong>${translate(item.label)}</strong>
    </button>`).join('');
  $$('.symptom-card').forEach(button => button.addEventListener('click', () => {
    const id = button.dataset.symptom;
    state.selectedSymptoms.has(id) ? state.selectedSymptoms.delete(id) : state.selectedSymptoms.add(id);
    button.classList.toggle('is-selected');
    $('#triage-result').hidden = true;
    button.setAttribute('aria-pressed', String(state.selectedSymptoms.has(id)));
  }));
}

function assessSymptoms() {
  const result = $('#triage-result');
  const summary = symptoms.filter(item => state.selectedSymptoms.has(item.id)).map(item => translate(item.label)).join(', ');
  const notes = [summary, $('#symptom-details').value.trim()].filter(Boolean).join('\n');
  if (!notes) return showToast(translate('Select a symptom'),translate('Choose at least one symptom before continuing.'),'!');
  result.innerHTML = '<span class="result-icon">2</span><div><h3></h3><p></p><small></small></div><button class="btn btn--primary"></button>';
  $('h3', result).textContent = translate('My notes');
  $('small', result).textContent = translate('Show these notes to your clinician. Nothing has been sent.');
  $('button', result).textContent = translate('Book a visit');
  $('p', result).textContent = notes;
  $('button', result).onclick = () => navigate('appointments');
  result.hidden = false;
  result.scrollIntoView({block:'nearest'});
}

function selectConsultMode(mode) {
  state.consultMode = mode;
  $$('[data-consult-mode]').forEach(button => {
    const selected = button.dataset.consultMode === mode;
    button.classList.toggle('is-selected',selected);
    button.setAttribute('aria-pressed',String(selected));
  });
}

function runDeviceCheck() {
  $('#network-check').textContent = translate(navigator.onLine ? 'Online' : 'Offline');
  for (const [type,id] of [['audio','microphone'],['video','camera']]) {
    const track = state.mediaStream?.getTracks().find(t => t.kind===type && t.readyState==='live');
    $('#' + id + '-check').textContent = translate(track?.enabled ? 'On' : 'Off');
    const button = $(type === 'audio' ? '#toggle-mic' : '#toggle-camera');
    button.textContent = translate(type === 'audio' ? (track?.enabled ? 'Mute' : 'Unmute') : (track?.enabled ? 'Hide' : 'Show'));
    button.classList.toggle('is-off',!track?.enabled);
  }
}

let previewId = 0;
function stopPreview() {
  // Invalidate a pending permission request even before a stream exists.
  if (state.mediaStream || $('#start-consultation').disabled) endConsultation();
}
async function startConsultation() {
  const id = ++previewId;
  const video = state.consultMode === 'video';
  $('#start-consultation').disabled = true;
  previewStatus('Waiting for device access…');
  $('#call-controls').hidden = false;
  $('#toggle-mic').hidden = $('#toggle-camera').hidden = true;
  $$('[data-consult-mode]').forEach(button => button.disabled = true);
  try {
    const stream = await navigator.mediaDevices.getUserMedia({audio:true,video});
    if (id !== previewId) return stream.getTracks().forEach(t => t.stop());
    state.mediaStream = stream;
    stream.getTracks().forEach(t => t.onended = endConsultation);
    $('#local-video').srcObject = stream;
    $('#local-video').hidden = !video;
    $('#doctor-placeholder').hidden = video;
    $('#toggle-camera').hidden = !video;
    $('#toggle-mic').hidden = false;
    $('#call-controls').hidden = false;
    $('#start-consultation').hidden = true;
    previewStatus('Preview only');
    runDeviceCheck();
  } catch {
    if (id !== previewId) return;
    endConsultation();
    previewStatus('Device unavailable. Check browser permissions.');
  }
}

function previewStatus(message) {
  const status = $('#consult-room-status');
  status.dataset.message = message;
  status.textContent = translate(message);
}

function toggleMicrophone() {
  const track = state.mediaStream?.getAudioTracks()[0];
  if (!track) return;
  track.enabled = !track.enabled;
  runDeviceCheck();
}

function toggleCamera() {
  const track = state.mediaStream?.getVideoTracks()[0];
  if (!track) return;
  track.enabled = !track.enabled;
  runDeviceCheck();
}

function endConsultation() {
  previewId++;
  state.mediaStream?.getTracks().forEach(track => track.stop());
  state.mediaStream = null;
  $('#local-video').srcObject = null;
  $('#local-video').hidden = $('#call-controls').hidden = true;
  $('#doctor-placeholder').hidden = $('#start-consultation').hidden = $('#start-consultation').disabled = false;
  previewStatus('Preview off');
  $$('[data-consult-mode]').forEach(button => button.disabled = false);
  runDeviceCheck();
}

function populateProfileForm() {
  $('#profile-name').readOnly = Boolean(activeDependentName());
  $('#profile-name').value = state.profile.name;
  $('#profile-age').value = state.profile.age || '';
  $('#profile-blood').value = state.profile.bloodGroup || '';
  $('#profile-village').value = state.profile.village;
  $('#profile-conditions').value = state.profile.conditions;
  $('#profile-allergies').value = state.profile.allergies;
}

async function saveProfile(event) {
  event.preventDefault();
  state.profile = {
    ...state.profile,
    name: $('#profile-name').value.trim() || currentUser?.name || '',
    age: $('#profile-age').value ? Number($('#profile-age').value) : null,
    bloodGroup: $('#profile-blood').value,
    village: $('#profile-village').value.trim(),
    conditions: $('#profile-conditions').value.trim(),
    allergies: $('#profile-allergies').value.trim()
  };
  const edited = state.profile;
  edited.syncPending = 'saving';
  updateProfileUI();
  closeOverlay('profile');
  if (activeDependentName()) {
    edited.syncPending = false;
    edited.lastUpdatedAt = new Date().toISOString();
    household.people[household.active].profile = state.profile;
    edited.syncPending = !await saveHousehold();
    updateProfileUI();
    return;
  }
  const split = value => value.split(',').map(x => x.trim()).filter(Boolean);
  const {name, age, bloodGroup, village, primaryHealthCenter, conditions, allergies} = state.profile;
  const owner = household.people[0];
  const body = {name, age:age ?? undefined, bloodGroup, village, primaryHealthCenter,
    chronicConditions:split(conditions), allergies:split(allergies)};
  try {
    if (!navigator.onLine) throw Error();
    const response = await fetch('/api/v1/profile', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const result = await response.json();
    if (owner !== household?.people[0]) return;
    if (!response.ok || !result.success || response.status === 202) throw new Error('Profile sync failed');
    edited.syncPending = false;
    edited.lastUpdatedAt = result.data.lastUpdatedAt;
    if (owner.draft) {
      delete owner.draft;
      await saveHousehold();
    }
    updateProfileUI();
    showToast(translate('Profile updated'), name);
  } catch {
    if (owner !== household?.people[0]) return;
    edited.syncPending = true;
    if (vaultKey) {
      owner.draft = {name, age, bloodGroup, village, conditions, allergies};
      if (await saveHousehold()) edited.syncPending = 'draft';
    }
    updateProfileUI();
    showToast(edited.syncPending === 'draft' ? translate('Saved on this device') : translate('Profile not synced'), translate('Open profile and save again online.'), '!');
  }
}

async function ensureDoctorShareQr(force = false) {
  const box = $('#abha-share-qr');
  if (!box || activeDependentName() || !currentUser || currentUser.role !== 'patient') return;
  if (!force && box.dataset.loaded === 'true') return;
  if (box.dataset.loading === 'true') return;
  box.dataset.loading = 'true';
  const owner = currentUser;
  box.hidden = false;
  box.classList.remove('is-error');
  box.textContent = tr('Creating QR…','QR बन रहा है…','QR तयार होत आहे…');
  try {
    const response = await fetch('/api/v1/profile/share', {
      method: 'POST',
      credentials: 'same-origin',
      cache: 'no-store',
      headers: { 'Accept': 'application/json' }
    });
    const payload = await response.json();
    if (currentUser !== owner || activeDependentName()) return;
    if (!response.ok || !payload.data?.qrSvg || !payload.data?.shareUrl) {
      throw new Error(payload.message || 'QR unavailable');
    }
    box.dataset.loaded = 'true';
    box.innerHTML = payload.data.qrSvg;
    const link = document.createElement('a');
    link.className = 'qr-test-link';
    link.href = payload.data.shareUrl;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    const expiry = document.createElement('small');
    box.dataset.expires = payload.data.expiresAt;
    box.append(expiry, link);
    renderRecordCard();
    refreshShareStatus();
    box.scrollIntoView({block:'nearest'});
  } catch (error) {
    if (currentUser !== owner || activeDependentName()) return;
    box.classList.add('is-error');
    box.dataset.loaded = 'false';
    box.innerHTML = `<small>${escapeHTML(error.message || 'Try again online')}</small><button class="qr-retry" type="button">${tr('Retry','फिर प्रयास करें','पुन्हा प्रयत्न करा')}</button>`;
    const retry = box.querySelector('.qr-retry');
    if (retry) retry.addEventListener('click', () => ensureDoctorShareQr(true));
  } finally {
    box.dataset.loading = 'false';
  }
}

function updateProfileUI() {
  renderOffline();
  $$('[data-user-name]').forEach(item => item.textContent = state.profile.name);
  const initials = String(state.profile.name || currentUser?.name || '').split(/\s+/).filter(Boolean).slice(0, 2).map(part => part[0]).join('').toUpperCase();
  $$('.sidebar .avatar, .avatar-button .avatar, .health-card .avatar').forEach(item => item.textContent = initials || 'U');
  renderRecordCard();
  renderToday();
  const homeActive = $('[data-view="home"]').classList.contains('is-active');
  if (currentUser?.role === 'patient') $('#who').textContent = tr('Care for','देखभाल','काळजी') + ' · ' + state.profile.name + ' ⌄';
  if (homeActive) $('#view-title').textContent = `${greeting()}, ${firstName(state.profile.name)}`;
}

function dispatchSOS() {
  // The link opens the phone dialler. A click does not confirm a call.
  $('#sos-sent').hidden = false;
}

async function syncOfflineRecords() { return WorkerRounds.sync(); }

function sendChat(event) {
  event.preventDefault();
  const input = $('#chat-input');
  const message = input.value.trim();
  if (!message) return;
  appendChat(message, 'user');
  input.value = '';
  answerAssistant(message);
}

function appendChat(message, role) {
  const log = $('#chat-log');
  const node = document.createElement('div');
  node.className = `chat-message chat-message--${role}`;
  node.lang = languageConfig[state.language].locale;
  node.textContent = message;
  log.appendChild(node);
  log.scrollTop = log.scrollHeight;
}

function captureStaticText() {
  const roots = [$('#auth-screen'), $('#app-loader'), $('#app'), $('#profile-modal'), $('#sos-modal'), $('#location-modal'), $('#assistant-drawer'), $('#toast')].filter(Boolean);
  staticTextNodes = [];
  roots.forEach(root => {
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    let node;
    while ((node = walker.nextNode())) {
      const value = node.nodeValue;
      const trimmed = value.trim();
      if (!trimmed || ['SCRIPT', 'STYLE'].includes(node.parentElement?.tagName)) continue;
      staticTextNodes.push({ node, original: trimmed, before: value.match(/^\s*/)[0], after: value.match(/\s*$/)[0] });
    }
  });
}

function translate(text, language = state.language) {
  if (language === 'en') return text;
  const entry = phraseBook[text];
  if (!entry) return text;
  return entry[language === 'hi' ? 0 : 1];
}

function applyLanguage(language) {
  state.language = languageConfig[language] ? language : 'en';
  localStorage.setItem('gac-language', state.language);
  $('#language-select').value = state.language;
  $('#auth-language').value = state.language;
  document.documentElement.lang = state.language;
  renderThemeControls();
  staticTextNodes.forEach(item => {
    if (item.node.isConnected) item.node.nodeValue = `${item.before}${translate(item.original)}${item.after}`;
  });
  $('#symptom-details').placeholder = state.language === 'hi' ? 'उदाहरण: यह दो दिन पहले शुरू हुआ…' : state.language === 'mr' ? 'उदाहरण: हे दोन दिवसांपूर्वी सुरू झाले…' : 'For example: It started two days ago…';
  $('#chat-input').placeholder = state.language === 'hi' ? 'अपना सवाल लिखें…' : state.language === 'mr' ? 'तुमचा प्रश्न लिहा…' : 'Type your question…';
  renderSymptoms();
  if (!$('#triage-result').hidden) assessSymptoms();
  selectConsultMode(state.consultMode);
  previewStatus($('#consult-room-status').dataset.message || 'Preview off');
  renderDates();
  renderMedicines();
  refreshLabels();
  setPasswordVisibility($('#auth-password').type === 'text');
  if (currentUser) { applyUserLocation(); fetchQueue(); }
  updateConnectionState();
  updateProfileUI();
  updateSidebarTooltips();
  applySidebarState();
  navigate(location.hash.replace('#', '') || 'home', false);
}

function updateConnectionState() {
  runDeviceCheck();
  const online = navigator.onLine;
  const pill = $('#connection-pill');
  pill.classList.toggle('is-offline', !online);
  $('span', pill).textContent = online ? languageConfig[state.language].connected : tr('Offline','ऑफ़लाइन','ऑफलाइन');
  renderOffline();
}

let toastTimer;
function showToast(title, message, icon = '✓') {
  clearTimeout(toastTimer);
  $('#toast-title').textContent = title;
  $('#toast-message').textContent = message;
  $('#toast-icon').textContent = icon;
  $('#toast').classList.add('is-visible');
  toastTimer = setTimeout(() => $('#toast').classList.remove('is-visible'), 3500);
}

function greeting() {
  const hour = new Date().getHours();
  if (state.language === 'hi') return hour < 12 ? 'सुप्रभात' : hour < 17 ? 'नमस्कार' : 'शुभ संध्या';
  if (state.language === 'mr') return hour < 12 ? 'शुभ सकाळ' : hour < 17 ? 'नमस्कार' : 'शुभ संध्याकाळ';
  return hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
}

function firstName(name) { return String(name || '').trim().split(/\s+/)[0] || 'there'; }
function joinWords(words) { const joiner = state.language === 'hi' ? ' और ' : state.language === 'mr' ? ' आणि ' : ' and '; return words.length > 1 ? `${words.slice(0, -1).join(', ')}${joiner}${words.at(-1)}` : words[0] || ''; }
function escapeHTML(value) { const node = document.createElement('span'); node.textContent = String(value ?? ''); return node.innerHTML; }
function loadJSON(key, fallback) { try { return { ...fallback, ...JSON.parse(localStorage.getItem(key)) }; } catch { return { ...fallback }; } }
function saveJSON(key, value) { try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* storage is optional */ } }

// --- v1.4 account + location services ---
const phcDirectory = []; // No demo facilities: nearby PHCs come from the live facility lookup.
let authMode = 'login';
let currentUser = null;
function saveUserProfileCache() { renderToday(); renderRecordCard(); }

function applyRoleUI() {
  const worker = currentUser?.role === 'asha';
  document.body.classList.toggle('is-asha', worker);
  $$('.asha-only').forEach(el => el.hidden = !worker);
  WorkerRounds.reset();
  if (!worker && location.hash === '#worker') navigate('home');
}

async function loadAshaPatients() {
  if (currentUser?.role === 'asha') return WorkerRounds.load(currentUser, state.language);
}

async function initAccount() {
  bindAccountUI();
  const remembered = loadJSON('gac-login-hint', null);
  if (remembered?.loginId) $('#auth-login').value = remembered.loginId;
  $('#auth-remember').checked = Boolean(remembered?.loginId);
  if (navigator.onLine === false) return showAuth();
  try {
    if (localStorage.getItem('gac-logout-pending') || sessionStorage.getItem('gac-logout-pending')) {
      await finishLogout();
    } else {
      const response = await fetch('/api/v1/auth/me', {
        credentials:'same-origin', cache:'no-store', signal:AbortSignal.timeout(8000)
      });
      if (response.ok) {
        const payload = await response.json();
        if (!localStorage.getItem('gac-logout-pending')) return await enterAccount(payload);
      } else if (response.status !== 401) throw Error();
    }
  } catch {
    $('#auth-error').textContent = tr('Could not verify your session. Reconnect and refresh.', 'सत्र सत्यापित नहीं हुआ। इंटरनेट से जुड़कर फिर लोड करें।', 'सत्र तपासता आले नाही. इंटरनेट जोडून पुन्हा लोड करा.');
  }
  showAuth();
}
async function finishLogout() {
  try {
    const response = await fetch('/api/v1/auth/logout',{method:'POST',credentials:'same-origin',signal:AbortSignal.timeout(5000)});
    if (!response.ok && response.status !== 401) throw Error();
    localStorage.removeItem('gac-logout-pending');
    sessionStorage.removeItem('gac-logout-pending');
  } catch {
    localStorage.setItem('gac-logout-pending','1');
    $('#auth-error').textContent = tr('Signed out on this device. Reconnect and refresh to finish signing out on the server.', 'इस डिवाइस से लॉग आउट हुआ। सर्वर से लॉग आउट के लिए इंटरनेट जोड़कर फिर लोड करें।', 'या उपकरणातून लॉग आउट केले. सर्व्हरवरून लॉग आउट करण्यासाठी इंटरनेट जोडून पुन्हा लोड करा.');
  }
}
function lockAccount() {
  closeAllOverlays();
  $('#chat-input').value = '';
  $('#chat-log').textContent = '';
  const dialog = $('#care-dialog');
  if (dialog.open) dialog.close();
  $('#toast').hidden = true;
  stopPreview();
  state.socket?.disconnect();
  $('#app').hidden = true;
  $('#auth-screen').hidden = true;
  currentUser = household = vaultKey = null;
  WorkerRounds.reset();
}
async function logout() {
  lockAccount();
  localStorage.removeItem('gac-wrapped-key');
  localStorage.setItem('gac-logout-pending','1');
  await finishLogout();
  localStorage.setItem('gac-session-change',String(Date.now()));
  history.replaceState(null,'',location.pathname);
  location.reload();
}
async function enterAccount({data,wrappingKey}, password) {
  currentUser = data;
  state.profile = {...defaultProfile, name:currentUser.name};
  applyRoleUI();
  await loadServerProfile();
  if (currentUser !== data) return;
  await unlockHousehold(password, wrappingKey);
  if (currentUser !== data) return;
  applyUserLocation();
  updateProfileUI();
  hideAuth();
  // Core controls already work. Upgrade only the signed-in user's views.
  import('./react-ui.js').catch(() => {});
  if (data.role === 'asha') import('./asha-ui.js').catch(() => {});
  const home = data.role === 'asha' ? 'worker' : 'home';
  navigate(!password && location.hash ? location.hash.slice(1) : home);
  if (!lowData()) initRealtimeQueue();
  fetchQueue();
}
function bindAccountUI(){
  $('#profile-logout').addEventListener('click', logout);
  window.addEventListener('storage', event => {
    if (event.key === 'gac-logout-pending' && event.newValue && currentUser) lockAccount();
    if (event.key === 'gac-session-change') location.reload();
  });
  window.addEventListener('pageshow', event => { if (event.persisted) location.reload(); });
  $('#auth-form')?.addEventListener('submit', submitAuth);
  $('#auth-password-toggle').onclick = () => setPasswordVisibility($('#auth-password').type === 'password');
  $('#auth-forgot').addEventListener('click', () => setPasswordVisibility(false));
  $('#auth-switch').addEventListener('click', () => {
    setPasswordVisibility(false);
    authMode = authMode === 'login' ? 'register' : 'login';
    $('#auth-error').textContent = '';
    refreshLabels();
    $('#auth-screen').scrollTop = 0;
  });
  $('#auth-language').addEventListener('change', e => applyLanguage(e.target.value));
  $('#location-button')?.addEventListener('click',()=>openModal('location'));
  $('#detect-location')?.addEventListener('click',detectAndSuggestPhc);
}
function showAuth(){ $('#app').hidden=true; $('#auth-screen').hidden=false; document.body.style.overflow='hidden'; }
function hideAuth(){ $('#app').hidden=false; $('#auth-screen').hidden=true; document.body.style.overflow=''; }
async function submitAuth(event){
  event.preventDefault();
  if (!navigator.onLine) return renderOffline();
  const button=$('#auth-submit'); const error=$('#auth-error'); error.textContent=''; button.disabled=true;
  error.removeAttribute('data-success');
  $('#auth-switch').disabled=true;
  button.setAttribute('aria-busy','true');
  button.textContent=translate(authMode==='register'?'Creating account…':'Logging in…');
  setPasswordVisibility(false);
  const body={loginId:$('#auth-login').value.trim(),password:$('#auth-password').value,remember:$('#auth-remember').checked};
  if(authMode==='register'){ body.name=$('#auth-name').value.trim(); body.role=document.querySelector('input[name="auth-role"]:checked')?.value||'patient'; }
  try{
    const mode=authMode;
    const response=await fetch(`/api/v1/auth/${mode}`,{method:'POST',headers:{'Content-Type':'application/json'},credentials:'same-origin',body:JSON.stringify(body)});
    const payload=await response.json(); if(!response.ok)throw new Error(payload.message||'Could not continue');
    if(body.remember) saveJSON('gac-login-hint',{loginId:body.loginId}); else localStorage.removeItem('gac-login-hint');
    if(mode==='register'){
      // Registration creates the account, but app access still requires a deliberate login.
      currentUser=null; authMode='login'; refreshLabels(); $('#auth-password').value='';
      error.setAttribute('data-success','');
      error.textContent=translate('Account saved. Please log in to continue.');
      $('#auth-password').focus();
      return;
    }
    localStorage.removeItem('gac-logout-pending');
    sessionStorage.removeItem('gac-logout-pending');
    localStorage.removeItem('gac-wrapped-key');
    $('#auth-password').value = '';
    await enterAccount(payload, body.password);
    localStorage.setItem('gac-session-change',String(Date.now()));
  } catch(e){
    error.textContent=translate(e.message);
    error.scrollIntoView({block:'nearest'});
  } finally {
    button.disabled=$('#auth-switch').disabled=false;
    button.removeAttribute('aria-busy');
    button.textContent=translate(authMode==='register'?'Create account':'Log in');
  }
}
async function loadServerProfile(){try{const r=await fetch('/api/v1/profile',{credentials:'same-origin'});if(!r.ok)return;const p=await r.json();if(p.data){state.profile={...state.profile,...p.data,conditions:Array.isArray(p.data.chronicConditions)?p.data.chronicConditions.join(', '):(p.data.conditions||state.profile.conditions),allergies:Array.isArray(p.data.allergies)?p.data.allergies.join(', '):(p.data.allergies||state.profile.allergies)};updateProfileUI();}}catch{}}
function detectAndSuggestPhc() { return searchFacilities(); }
function applyUserLocation() { updateVisitFacility(currentUser?.selectedPhc); }
let shellFailed = !('serviceWorker' in navigator);
function offlineReadiness() {
  if (navigator.serviceWorker?.controller) {
    return tr('App ready to reopen offline.','ऐप ऑफ़लाइन फिर से खोलने के लिए तैयार है।','अ‍ॅप पुन्हा ऑफलाइन उघडण्यासाठी तयार आहे.');
  }
  return shellFailed
    ? tr('Reopening offline is unavailable. Reload online to try again.','ऑफ़लाइन दोबारा खोलना उपलब्ध नहीं है। ऑनलाइन पेज फिर लोड करें।','पुन्हा ऑफलाइन उघडता येत नाही. ऑनलाइन पेज पुन्हा लोड करा.')
    : tr('Preparing the app for offline use. Keep this tab open.','ऐप ऑफ़लाइन उपयोग के लिए तैयार हो रहा है। यह टैब खुला रखें।','ऑफलाइन वापरासाठी अ‍ॅप तयार होत आहे. हा टॅब उघडा ठेवा.');
}
function refreshReadiness() {
  const note = $('#offline-readiness');
  if (note) note.textContent = offlineReadiness();
}
if ('serviceWorker' in navigator) window.addEventListener('load', async () => {
  const workers = navigator.serviceWorker;
  workers.addEventListener('controllerchange', refreshReadiness);
  try {
    const registration = await workers.register('/sw.js',{updateViaCache:'none'});
    const installing = registration.installing;
    if (installing) {
      installing.addEventListener('statechange', () => {
        shellFailed = installing.state === 'redundant';
        refreshReadiness();
      });
    } else if (!registration.active && !registration.waiting) {
      shellFailed = true;
    }
  } catch {
    shellFailed = true;
  }
  refreshReadiness();
});

function setPasswordVisibility(visible) {
  const button = $('#auth-password-toggle');
  $('#auth-password').type = visible ? 'text' : 'password';
  const label = visible ? tr('Hide password','पासवर्ड छिपाएँ','पासवर्ड लपवा')
    : tr('Show password','पासवर्ड दिखाएँ','पासवर्ड दाखवा');
  button.setAttribute('aria-pressed',String(visible));
  button.setAttribute('aria-label',label);
  button.title = label;
}
