/* Doctor↔Assistant many-to-many mock relationships (shared by doctor & assistant portals)
   In production these come from API; here we mock localStorage-persistent state. */
const CHAMBERS = [
  { id:'c-dhanmondi',   name:'Dhanmondi Chamber',  city:'Dhaka',         address:'Popular Diagnostics, Road 2', schedule:'Sat–Thu · 6–9 PM' },
  { id:'c-gazipur',     name:'Gazipur Branch',     city:'Gazipur',       address:'Joydebpur main road',          schedule:'Fri · 10–1 PM' },
  { id:'c-narayanganj', name:'Narayanganj Branch', city:'Narayanganj',   address:'Chashara, Sadar',              schedule:'Tue · 5–8 PM' },
  { id:'c-uttara',      name:'Uttara Chamber',     city:'Dhaka',         address:'Sector 7',                     schedule:'Mon–Fri · 6–9 PM' },
  { id:'c-agrabad',     name:'Agrabad Branch',     city:'Chittagong',    address:'Commercial Area',              schedule:'Sat, Mon, Wed · 5–8 PM' },
];
const DOCTORS_DIR = [
  { id:'d-ahmed',   name:'Dr. Rezaul Ahmed',   spec:'Cardiology',         init:'RA', grad:'linear-gradient(135deg,#8CB9F3,#252B60)' },
  { id:'d-hasan',   name:'Dr. Mahbub Hasan',   spec:'Internal Medicine',  init:'MH', grad:'linear-gradient(135deg,#E6C3CC,#8a3556)' },
  { id:'d-nabila',  name:'Dr. Nabila Rahman',  spec:'Dermatology',        init:'NR', grad:'linear-gradient(135deg,#A6CCC1,#2C5749)' },
  { id:'d-sadia',   name:'Dr. Sadia Karim',    spec:'Endocrinology',      init:'SK', grad:'linear-gradient(135deg,#A6CCC1,#3F7A68)' },
];
const PERMS = [
  { key:'appts',    label:'Appointment Management',     desc:'Create, confirm, decline & reschedule appointments' },
  { key:'register', label:'Patient Registration',       desc:'Search-or-create patient records' },
  { key:'queue',    label:'Queue Management',           desc:'Check in, call & reorder the waiting queue' },
  { key:'rxdraft',  label:'Prescription Drafts',        desc:'Prepare prescription drafts for doctor review' },
  { key:'billing',  label:'Billing & Payments',         desc:'Collect fees and issue receipts' },
  { key:'reports',  label:'Report Viewing & Upload',    desc:'View and upload lab/imaging reports' },
  { key:'admin',    label:'Chamber Administration',     desc:'Edit chamber hours and settings' },
];

// Assistants in the system, with mappings to doctors+chambers+perms.
// links: array of { doctorId, chamberIds:[], perms:[], status:'active'|'pending'|'revoked' }
const ASSISTANTS = [
  { id:'a-nusrat', name:'Nusrat Ara',     email:'nusrat.ara@clinic.bd',  phone:'01711 222 330', init:'NA', grad:'linear-gradient(135deg,#A6CCC1,#3F7A68)',
    links:[ { doctorId:'d-ahmed', chamberIds:['c-dhanmondi'],            perms:['appts','register','queue','reports','billing'], status:'active' } ] },
  { id:'a-rahim',  name:'Md. Rahim Uddin', email:'rahim.u@clinic.bd',    phone:'01816 552 091', init:'RU', grad:'linear-gradient(135deg,#8CB9F3,#2563A8)',
    links:[ { doctorId:'d-ahmed',  chamberIds:['c-dhanmondi','c-gazipur'], perms:['appts','register','queue','reports'], status:'active' },
            { doctorId:'d-hasan',  chamberIds:['c-uttara'],                perms:['appts','register','queue'],            status:'active' },
            { doctorId:'d-nabila', chamberIds:['c-dhanmondi'],             perms:['appts','register'],                    status:'active' } ] },
  { id:'a-karim',  name:'Abul Karim',     email:'karim@clinic.bd',       phone:'01788 901 442', init:'AK', grad:'linear-gradient(135deg,#EDD768,#8A7515)',
    links:[ { doctorId:'d-ahmed', chamberIds:['c-narayanganj'],          perms:['appts','register','queue','billing'],  status:'active' } ] },
  { id:'a-tania',  name:'Tania Sultana',  email:'tania.s@clinic.bd',     phone:'01999 220 011', init:'TS', grad:'linear-gradient(135deg,#E6C3CC,#8a3556)',
    links:[ { doctorId:'d-ahmed', chamberIds:['c-dhanmondi','c-gazipur'], perms:['appts','register'],                    status:'pending' } ] },
];

// localStorage hydration (so changes survive page hops within the prototype)
(function () {
  try {
    const k = 'cc_relmodel_v1';
    const saved = JSON.parse(localStorage.getItem(k) || 'null');
    if (saved && saved.ASSISTANTS) { ASSISTANTS.splice(0, ASSISTANTS.length, ...saved.ASSISTANTS); }
    window.saveRelModel = () => localStorage.setItem(k, JSON.stringify({ ASSISTANTS }));
  } catch (e) { window.saveRelModel = () => {}; }
})();

function findAssistant(id) { return ASSISTANTS.find(a => a.id === id); }
function findChamber(id) { return CHAMBERS.find(c => c.id === id); }
function findDoctor(id) { return DOCTORS_DIR.find(d => d.id === id); }
function linksForDoctor(doctorId) {
  return ASSISTANTS.flatMap(a => a.links.filter(l => l.doctorId === doctorId).map(l => ({ ...l, assistant: a })));
}
function linksForAssistant(assistantId) {
  const a = findAssistant(assistantId); return a ? a.links.map(l => ({ ...l, doctor: findDoctor(l.doctorId), chambers: l.chamberIds.map(findChamber).filter(Boolean) })) : [];
}
function permLabels(keys) { return PERMS.filter(p => keys.includes(p.key)).map(p => p.label); }
