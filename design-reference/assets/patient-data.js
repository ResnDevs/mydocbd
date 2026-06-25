/* Patient portal — data + EN/Bangla bilingual strings */
const PATIENT = { name:'Md. Shahidul Islam', nameBn:'মোঃ শহিদুল ইসলাম', init:'শ', age:52, sex:'M', blood:'B+', phone:'01711 042 309', id:'P-1042' };

// language: 'en' or 'bn'
let LANG = 'en';
function t(en, bn){ return LANG==='bn' ? bn : en; }

const MEDS = [
  { name:'Amdocal', gen:'Amlodipine 10mg', genBn:'অ্যামলোডিপিন ১০ মি.গ্রা.', time:'morning', whenEn:'After breakfast', whenBn:'নাশতার পরে', color:['var(--tint-blue)','#2563A8'] },
  { name:'Comet XR', gen:'Metformin 1000mg', genBn:'মেটফরমিন ১০০০ মি.গ্রা.', time:'morning', whenEn:'After breakfast', whenBn:'নাশতার পরে', color:['var(--tint-mint)','#3F7A68'] },
  { name:'Comet XR', gen:'Metformin 1000mg', genBn:'মেটফরমিন ১০০০ মি.গ্রা.', time:'night', whenEn:'After dinner', whenBn:'রাতের খাবারের পরে', color:['var(--tint-mint)','#3F7A68'] },
  { name:'Atova', gen:'Atorvastatin 20mg', genBn:'অ্যাটোরভাস্ট্যাটিন ২০ মি.গ্রা.', time:'night', whenEn:'At bedtime', whenBn:'ঘুমানোর আগে', color:['var(--tint-pink)','#8a3556'] },
];

const HISTORY = [
  { cat:'rx', icon:'rx', color:['var(--tint-primary)','var(--color-primary)'], type:'Prescription', typeBn:'প্রেসক্রিপশন', title:'Dr. Rezaul Ahmed', desc:'Hypertension & diabetes — 3 medicines, follow-up in 3 months.', descBn:'উচ্চ রক্তচাপ ও ডায়াবেটিস — ৩টি ওষুধ, ৩ মাস পর ফলো-আপ।', date:'12 Mar 2026' },
  { cat:'report', icon:'report', color:['var(--tint-blue)','#2563A8'], type:'Report', typeBn:'রিপোর্ট', title:'Lipid Profile + HbA1c', desc:'Uploaded at Popular Diagnostics, Dhanmondi.', descBn:'পপুলার ডায়াগনস্টিকস, ধানমন্ডিতে আপলোড করা হয়েছে।', date:'12 Mar 2026' },
  { cat:'appt', icon:'appt', color:['var(--tint-mint)','#3F7A68'], type:'Visit', typeBn:'ভিজিট', title:'Consultation — Dr. Ahmed', desc:'Dhanmondi Chamber. Token A-12.', descBn:'ধানমন্ডি চেম্বার। টোকেন এ-১২।', date:'12 Mar 2026' },
  { cat:'scan', icon:'scan', color:['var(--tint-pink)','#8a3556'], type:'Scanned Rx', typeBn:'স্ক্যান করা প্রেসক্রিপশন', title:'Old Rx — Square Hospital', desc:'You uploaded a previous prescription.', descBn:'আপনি একটি পুরোনো প্রেসক্রিপশন আপলোড করেছেন।', date:'28 Jan 2026' },
  { cat:'rx', icon:'rx', color:['var(--tint-primary)','var(--color-primary)'], type:'Prescription', typeBn:'প্রেসক্রিপশন', title:'Dr. Sadia Karim', desc:'Diabetes first diagnosis — Metformin started.', descBn:'ডায়াবেটিস প্রথম শনাক্ত — মেটফরমিন শুরু।', date:'15 Dec 2025' },
];

const DOCTORS = [
  { name:'Dr. Rezaul Ahmed', spec:'Cardiology', specBn:'হৃদরোগ বিশেষজ্ঞ', chamber:'Popular, Dhanmondi', days:'Sat–Thu', fee:'৳ 1000', init:'RA', color:['#8CB9F3','#252B60'] },
  { name:'Dr. Sadia Karim', spec:'Endocrinology', specBn:'হরমোন ও ডায়াবেটিস', chamber:'Labaid, Dhanmondi', days:'Sun, Tue, Thu', fee:'৳ 1200', init:'SK', color:['#A6CCC1','#3F7A68'] },
  { name:'Dr. Mahbub Hasan', spec:'Internal Medicine', specBn:'মেডিসিন বিশেষজ্ঞ', chamber:'Square, Panthapath', days:'Mon–Fri', fee:'৳ 900', init:'MH', color:['#E6C3CC','#8a3556'] },
];

const ALERTS = [
  { ic:'pill', color:['var(--tint-blue)','#2563A8'], t:'Time for your medicine', tBn:'ওষুধ খাওয়ার সময়', d:'Comet XR — after dinner', dBn:'কমেট এক্সআর — রাতের খাবারের পরে', time:'now' },
  { ic:'appt', color:['var(--tint-mint)','#3F7A68'], t:'Appointment confirmed', tBn:'অ্যাপয়েন্টমেন্ট নিশ্চিত', d:'Dr. Ahmed · 12 Jun, 12:00 PM', dBn:'ডা. আহমেদ · ১২ জুন, দুপুর ১২টা', time:'2h' },
  { ic:'report', color:['var(--tint-yellow)','#8A7515'], t:'New report available', tBn:'নতুন রিপোর্ট এসেছে', d:'Lipid Profile uploaded', dBn:'লিপিড প্রোফাইল আপলোড হয়েছে', time:'1d' },
  { ic:'followup', color:['var(--tint-orange)','#C2410C'], t:'Follow-up reminder', tBn:'ফলো-আপ রিমাইন্ডার', d:'Visit due 12 Jun 2026', dBn:'ভিজিটের তারিখ ১২ জুন ২০২৬', time:'1d' },
];

// AI chat canned Q&A (record-only, safe)
const AI_QA = {
  en: [
    { q:'When should I take my medicine?', a:'Today you have Comet XR (Metformin) after dinner and Atova (Atorvastatin) at bedtime. You already took your morning doses. 💊', src:'From your active prescription (12 Mar 2026)' },
    { q:'What is my next follow-up?', a:'Your next follow-up with Dr. Rezaul Ahmed is on 12 June 2026 at 12:00 PM, Dhanmondi Chamber.', src:'From your appointments' },
    { q:'What did my doctor advise?', a:'Dr. Ahmed advised: low-salt diet, home blood pressure monitoring, and a 30-minute walk daily.', src:'From your prescription advice' },
  ],
  bn: [
    { q:'আমার ওষুধ কখন খাব?', a:'আজ রাতের খাবারের পরে কমেট এক্সআর (মেটফরমিন) এবং ঘুমানোর আগে অ্যাটোভা (অ্যাটোরভাস্ট্যাটিন) খাবেন। সকালের ডোজ ইতিমধ্যে নিয়েছেন। 💊', src:'আপনার প্রেসক্রিপশন থেকে (১২ মার্চ ২০২৬)' },
    { q:'আমার পরবর্তী ফলো-আপ কবে?', a:'ডা. রেজাউল আহমেদের সাথে আপনার পরবর্তী ফলো-আপ ১২ জুন ২০২৬, দুপুর ১২টায়, ধানমন্ডি চেম্বারে।', src:'আপনার অ্যাপয়েন্টমেন্ট থেকে' },
    { q:'ডাক্তার কী পরামর্শ দিয়েছেন?', a:'ডা. আহমেদ পরামর্শ দিয়েছেন: কম লবণের খাবার, বাসায় রক্তচাপ পরিমাপ এবং প্রতিদিন ৩০ মিনিট হাঁটা।', src:'আপনার প্রেসক্রিপশনের পরামর্শ থেকে' },
  ],
};
