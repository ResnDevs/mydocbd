// MyDocBD client presentation (see README.md). node build.js  ->  presentation/MyDocBD-Presentation.pptx
const path = require('path');
const fs = require('fs');
const pptxgen = require('pptxgenjs');
// Writes THEME's colours into the deck; optional (APPLY_THEME=path/to/apply_theme.js).
const applyTheme = process.env.APPLY_THEME ? require(process.env.APPLY_THEME).applyTheme : async () => {};

const SHOTS = path.resolve(process.env.SHOTS ?? path.join(__dirname, '../../presentation/work/shots'));
const shot = (id) => path.join(SHOTS, `${id}.png`);
// MyDocBD logo, its halo, and the "Product of ResnDevs" chip (node brand.js).
const brand = (f) => path.join(__dirname, 'brand', f);
// Chip is 582x176 px; on every layout, bottom right, left of the slide number.
const CHIP = { w: 1.55, h: (1.55 * 176) / 582 };
const chipObj = () => ({ image: { path: brand('resndevs-chip.png'), x: 12.25 - CHIP.w, y: 7.15 - CHIP.h + 0.1, w: CHIP.w, h: CHIP.h } });
const OUT = path.resolve(process.env.OUT ?? path.join(__dirname, '../../presentation/MyDocBD-Presentation.pptx'));

const THEME = {
  name: 'MyDocBD',
  headFontFace: 'Cambria',
  bodyFontFace: 'Calibri',
  colors: {
    dk1: '1B2140', lt1: 'FFFFFF', dk2: '1E2A5E', lt2: 'EEF2FA',
    accent1: '1E2A5E', accent2: '0E9F9A', accent3: 'E04F5F', accent4: 'F2B544', accent5: '5B6BB5', accent6: '8CB9F3',
    hlink: '0E9F9A', folHlink: '5B6BB5',
  },
};
const HEX = THEME.colors;

const pres = new pptxgen();
pres.layout = 'LAYOUT_WIDE'; // 13.333 x 7.5
pres.title = 'MyDocBD — Product presentation';
pres.author = 'ResnDevs';
pres.company = 'MyDocBD';
pres.theme = { headFontFace: THEME.headFontFace, bodyFontFace: THEME.bodyFontFace };
const C = pres.SchemeColor;

// ── Layouts ────────────────────────────────────────────────────────────────
pres.defineSlideMaster({
  title: 'DARK',
  background: { color: HEX.dk2 },
  objects: [chipObj()],
  slideNumber: { x: 12.4, y: 7.0, w: 0.6, h: 0.3, color: 'AEB8DE', fontSize: 10 },
});
pres.defineSlideMaster({
  title: 'CONTENT',
  background: { color: 'FFFFFF' },
  objects: [
    { placeholder: { options: { name: 'title', type: 'title', x: 0.6, y: 0.35, w: 12.1, h: 0.8, fontSize: 32, bold: true, color: C.text2, valign: 'middle', margin: 0 }, text: '' } },
    { image: { path: brand('mydocbd-logo.png'), x: 0.52, y: 6.93, w: 0.44, h: 0.44 } },
    { text: { text: 'MyDocBD', options: { x: 0.95, y: 7.0, w: 3, h: 0.3, fontSize: 11, bold: true, color: '5B6BB5', margin: 0 } } },
    chipObj(),
  ],
  slideNumber: { x: 12.4, y: 7.0, w: 0.6, h: 0.3, color: '8A93B8', fontSize: 10 },
});
pres.defineSlideMaster({
  title: 'SECTION',
  background: { color: HEX.lt2 },
  objects: [chipObj()],
  slideNumber: { x: 12.4, y: 7.0, w: 0.6, h: 0.3, color: '8A93B8', fontSize: 10 },
});

const text = (slide, t, o) => slide.addText(t, { isTextBox: true, margin: 0, ...o });
const shadow = () => ({ type: 'outer', color: '1B2140', opacity: 0.18, blur: 12, offset: 4, angle: 90 });
function picture(slide, id, x, y, w, name) {
  // Screenshots are 1440x900 (16:10).
  const h = (w * 900) / 1440;
  slide.addShape(pres.shapes.ROUNDED_RECTANGLE, { x: x - 0.06, y: y - 0.06, w: w + 0.12, h: h + 0.12, rectRadius: 0.12, fill: { color: 'FFFFFF' }, line: { color: 'D9DFEE', width: 0.75 }, shadow: shadow(), objectName: `${name} frame` });
  slide.addImage({ path: shot(id), x, y, w, h, altText: name, objectName: name });
  return h;
}
function bullets(slide, items, x, y, w, h, size = 16) {
  slide.addText(
    items.map((t, i) => ({ text: t, options: { bullet: { indent: 18 }, breakLine: i < items.length - 1, paraSpaceAfter: 8 } })),
    { isTextBox: true, x, y, w, h, fontSize: size, color: C.text1, valign: 'top', margin: 0 },
  );
}
function chip(slide, label, x, y, color) {
  slide.addShape(pres.shapes.ROUNDED_RECTANGLE, { x, y, w: 0.18 + label.length * 0.085, h: 0.34, rectRadius: 0.17, fill: { color }, line: { type: 'none' } });
  text(slide, label, { x, y, w: 0.18 + label.length * 0.085, h: 0.34, fontSize: 11, bold: true, color: 'FFFFFF', align: 'center', valign: 'middle' });
}

// A module slide: title, role chip, Bangla line, bullets, screenshot.
function moduleSlide({ section, title, bn, role, roleColor = HEX.accent2, points, id, flip = false, notes }) {
  const s = pres.addSlide({ masterName: 'CONTENT', sectionTitle: section });
  s.addText(title, { placeholder: 'title' });
  const imgW = 7.4;
  const imgX = flip ? 0.6 : 13.333 - 0.6 - imgW;
  const txtX = flip ? 0.6 + imgW + 0.45 : 0.6;
  const txtW = 13.333 - 1.2 - imgW - 0.45;
  chip(s, role, txtX, 1.45, roleColor);
  text(s, bn, { x: txtX, y: 1.95, w: txtW, h: 0.5, fontSize: 15, color: '5B6BB5' });
  bullets(s, points, txtX, 2.6, txtW, 4.1, 15);
  picture(s, id, imgX, 1.55, imgW, `${title} screenshot`);
  if (notes) s.addNotes(notes);
  return s;
}

// ── 1. Title ───────────────────────────────────────────────────────────────
pres.addSection({ title: 'Introduction' });
{
  const s = pres.addSlide({ masterName: 'DARK', sectionTitle: 'Introduction' });
  s.addShape(pres.shapes.OVAL, { x: 8.6, y: -1.4, w: 6.4, h: 6.4, fill: { color: '2B3A8C', transparency: 35 }, line: { type: 'none' } });
  s.addShape(pres.shapes.OVAL, { x: 10.4, y: 3.9, w: 4.2, h: 4.2, fill: { color: '0E9F9A', transparency: 55 }, line: { type: 'none' } });
  s.addImage({ path: brand('mydocbd-glow.png'), x: 0.15, y: 0.45, w: 2.3, h: 2.3, altText: '', objectName: 'logo halo' });
  s.addImage({ path: brand('mydocbd-logo.png'), x: 0.6, y: 0.9, w: 1.4, h: 1.4, altText: 'MyDocBD logo', objectName: 'MyDocBD logo' });
  text(s, 'MyDocBD', { x: 0.8, y: 2.2, w: 9, h: 1.25, fontSize: 60, bold: true, color: 'FFFFFF', fontFace: 'Cambria' });
  text(s, 'One patient record, connected across every role of care', { x: 0.8, y: 3.45, w: 9.5, h: 0.6, fontSize: 24, italic: true, color: 'CFE0FF', fontFace: 'Cambria' });
  text(s, 'একটি রোগী রেকর্ড, সেবার প্রতিটি ধাপে যুক্ত', { x: 0.8, y: 4.1, w: 9.5, h: 0.5, fontSize: 20, color: 'AEB8DE' });
  text(s, 'Clinic, hospital and diagnostic-centre management with a patient app · Product presentation, November 2026', { x: 0.8, y: 5.6, w: 9.5, h: 0.6, fontSize: 14, color: 'AEB8DE' });
  s.addNotes('Welcome. MyDocBD is one connected platform for doctors\' chambers, clinics, hospitals and diagnostic centres in Bangladesh, with an app for patients. This deck walks through every role and every module; the accompanying video shows each one live.');
}

// ── 2. Who it is for ───────────────────────────────────────────────────────
{
  const s = pres.addSlide({ masterName: 'CONTENT', sectionTitle: 'Introduction' });
  s.addText('Built for everyone in the care journey', { placeholder: 'title' });
  const cards = [
    ['Doctors', 'Live queue, prescriptions in seconds, full history, lab and imaging orders, AI assistant', 'ডাক্তার', HEX.accent2],
    ['Hospital owners', 'Bed board, admissions, theatre, ICU, finance, HR and every branch in one place', 'হাসপাতাল মালিক', HEX.accent5],
    ['Diagnostic centres', 'Full lab system: samples, results, verification, release, quality control, radiology', 'ডায়াগনস্টিক সেন্টার', HEX.accent3],
    ['Patients', 'Prescriptions, reports, reminders and bookings on their phone, in Bangla or English', 'রোগী', 'C98A10'],
  ];
  cards.forEach(([h, body, bn, col], i) => {
    const x = 0.6 + i * 3.08;
    s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x, y: 1.55, w: 2.85, h: 4.9, rectRadius: 0.15, fill: { color: HEX.lt2 }, line: { type: 'none' }, objectName: `${h} card` });
    s.addShape(pres.shapes.OVAL, { x: x + 0.3, y: 1.85, w: 0.8, h: 0.8, fill: { color: col }, line: { type: 'none' } });
    text(s, String(i + 1), { x: x + 0.3, y: 1.85, w: 0.8, h: 0.8, fontSize: 24, bold: true, color: 'FFFFFF', align: 'center', valign: 'middle' });
    text(s, h, { x: x + 0.3, y: 2.9, w: 2.4, h: 0.5, fontSize: 18, bold: true, color: C.text2, fontFace: 'Cambria' });
    text(s, bn, { x: x + 0.3, y: 3.4, w: 2.3, h: 0.4, fontSize: 14, color: '5B6BB5' });
    text(s, body, { x: x + 0.3, y: 3.95, w: 2.3, h: 2.3, fontSize: 15, color: C.text1, valign: 'top' });
  });
  s.addNotes('Four audiences, one platform. Each sees their own portal, built around their own work, while the record underneath stays the same.');
}

// ── 3. At a glance ─────────────────────────────────────────────────────────
{
  const s = pres.addSlide({ masterName: 'DARK', sectionTitle: 'Introduction' });
  text(s, 'MyDocBD at a glance', { x: 0.8, y: 0.5, w: 11, h: 0.8, fontSize: 34, bold: true, color: 'FFFFFF', fontFace: 'Cambria' });
  const stats = [
    ['7', 'portals', 'Platform · Owner · Admin · Doctor · Desk · Lab · Patient'],
    ['21', 'modules', 'From the chamber queue to the operation theatre'],
    ['90', 'ready-made job roles', 'Built from 146 fine-grained permissions'],
    ['643', 'API endpoints', 'Web, patient app and native Android share one backend'],
    // 208 unit + 819 database tests at commit 2ef25ee. CI is switched off ([skip ci]),
    // so "before every release" was not true and is not claimed.
    ['1,027', 'automated tests', 'Run against a real database'],
    ['452 / 452', 'isolation proven', 'Every endpoint touching clinic data, tested across clinics'],
  ];
  stats.forEach(([n, label, sub], i) => {
    const col = i % 3, row = Math.floor(i / 3);
    const x = 0.8 + col * 4.05, y = 1.65 + row * 2.6;
    s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x, y, w: 3.75, h: 2.25, rectRadius: 0.15, fill: { color: '2B3A8C', transparency: 20 }, line: { type: 'none' }, objectName: `${label} stat` });
    text(s, n, { x: x + 0.3, y: y + 0.2, w: 3.2, h: 0.95, fontSize: n.length > 4 ? 40 : 48, bold: true, color: '8CE3DE', fontFace: 'Cambria' });
    text(s, label, { x: x + 0.3, y: y + 1.12, w: 3.2, h: 0.4, fontSize: 17, bold: true, color: 'FFFFFF' });
    text(s, sub, { x: x + 0.3, y: y + 1.52, w: 3.2, h: 0.6, fontSize: 12, color: 'AEB8DE', valign: 'top' });
  });
  s.addNotes('The numbers behind the product. Seven portals and twenty-one modules on one backend of six hundred and forty-three endpoints. Ninety ready-made job roles. More than a thousand automated tests, and every endpoint that touches a clinic\'s data is proven not to leak to another clinic.');
}

// ── 4. Seven portals ───────────────────────────────────────────────────────
pres.addSection({ title: 'Roles and portals' });
{
  const s = pres.addSlide({ masterName: 'CONTENT', sectionTitle: 'Roles and portals' });
  s.addText('Seven portals, each built around one kind of work', { placeholder: 'title' });
  const portals = [
    ['Platform owner', 'Clinics, plans, payments, SMS, flags, backups', HEX.accent1],
    ['Hospital owner', 'Branches, beds, admissions, doctors, billing', HEX.accent5],
    ['Clinic admin', 'Staff, roles, patients, analytics, audit', HEX.accent2],
    ['Doctor', 'Queue, records, prescriptions, orders, AI', '0B7D79'],
    ['Front desk & staff', 'Reception, billing, pharmacy, wards, theatre, stores', 'C98A10'],
    ['Laboratory', 'Worklist, results, verification, release, QC', HEX.accent3],
    ['Patient', 'Medicines, reports, bookings, reminders', '7A57B8'],
  ];
  portals.forEach(([h, b, col], i) => {
    const col4 = i % 4, row = Math.floor(i / 4);
    const x = 0.6 + col4 * 3.08 + (row === 1 ? 1.54 : 0), y = 1.6 + row * 2.6;
    s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x, y, w: 2.85, h: 2.3, rectRadius: 0.15, fill: { color: HEX.lt2 }, line: { type: 'none' }, objectName: `${h} portal` });
    s.addShape(pres.shapes.OVAL, { x: x + 0.25, y: y + 0.25, w: 0.62, h: 0.62, fill: { color: col }, line: { type: 'none' } });
    text(s, String(i + 1), { x: x + 0.25, y: y + 0.25, w: 0.62, h: 0.62, fontSize: 18, bold: true, color: 'FFFFFF', align: 'center', valign: 'middle' });
    text(s, h, { x: x + 0.25, y: y + 1.0, w: 2.4, h: 0.45, fontSize: 18, bold: true, color: C.text2, fontFace: 'Cambria' });
    text(s, b, { x: x + 0.25, y: y + 1.45, w: 2.4, h: 0.75, fontSize: 13, color: C.text1, valign: 'top' });
  });
  s.addNotes('Seven portals. Access inside each is by job role: a cashier sees billing, a pathologist sees verification and release, a nurse sees her wards. Nobody can grant themselves more authority than they already hold.');
}

// ── 5. Demo logins ─────────────────────────────────────────────────────────
{
  const s = pres.addSlide({ masterName: 'CONTENT', sectionTitle: 'Roles and portals' });
  s.addText('Try every role: demo logins', { placeholder: 'title' });
  const rows = [
    ['Platform owner', '01701077793', 'Owner (hospital)', '01710000001'],
    ['Clinic administrator', '01710000003', 'Doctor', '01711042309'],
    ['Solo-chamber doctor', '01710000007', 'Front desk', '01816552091'],
    ['Cashier & billing', '01720000002', 'Staff nurse (ICU)', '01720000003'],
    ['Pharmacist & stores', '01720000004', 'Lab technologist', '01720000005'],
    ['Pathologist', '01720000006', 'Radiology technician', '01720000007'],
    ['Accountant / CFO', '01720000008', 'HR manager', '01720000009'],
    ['Biomedical engineer', '01720000010', 'Blood bank officer', '01720000011'],
    ['Procurement', '01720000012', 'Quality & infection control', '01720000013'],
    ['OT nurse', '01720000014', 'Patient', '01710000005'],
  ];
  const head = { bold: true, color: 'FFFFFF', fill: { color: HEX.dk2 } };
  const data = [[{ text: 'Role', options: head }, { text: 'Phone', options: head }, { text: 'Role', options: head }, { text: 'Phone', options: head }]];
  rows.forEach((r, i) => data.push(r.map((c) => ({ text: c, options: { fill: { color: i % 2 ? 'FFFFFF' : HEX.lt2 }, color: HEX.dk1 } }))));
  s.addTable(data, { x: 0.6, y: 1.45, w: 12.1, colW: [3.6, 2.45, 3.6, 2.45], fontSize: 13, rowH: 0.42, border: { type: 'solid', color: 'D9DFEE', pt: 0.5 }, valign: 'middle' });
  text(s, 'Password for every demo account: demo1234 · demo clinic "Popular Diagnostics" · demo data only, no real patients', { x: 0.6, y: 6.4, w: 12.1, h: 0.4, fontSize: 13, italic: true, color: '5B6BB5' });
  s.addNotes('These are the dummy accounts used in the video, one for every kind of job. They exist only on the demonstration copy, with invented patients.');
}

// ── 6..: Modules ───────────────────────────────────────────────────────────
pres.addSection({ title: 'Clinical' });
moduleSlide({ section: 'Clinical', title: 'The doctor\'s day', bn: 'ডাক্তারের একটি দিন', role: 'Doctor', id: '04-doctor-01',
  points: ['Live queue shared with the front desk', 'Today\'s schedule, follow-ups and messages', 'Practice analytics: completion, no-shows, revenue', 'Several chambers, each with its own hours'],
  notes: 'The doctor\'s dashboard opens on today: the live queue, the schedule and what needs attention.' });
moduleSlide({ section: 'Clinical', title: 'One complete patient record', bn: 'একজন রোগী, একটি সম্পূর্ণ রেকর্ড', role: 'Doctor', id: '04-doctor-04', flip: true,
  points: ['Visits, prescriptions, lab results, imaging, vitals', 'Clinical notes: draft, signed, amended, never overwritten', 'Records shared between clinics with the patient\'s consent', 'Duplicates found by similar name and merged safely'],
  notes: 'Every patient has one record. Notes and prescriptions are signed and never edited; a correction is a new amended version that names the original.' });
moduleSlide({ section: 'Clinical', title: 'Prescriptions in seconds', bn: 'কয়েক সেকেন্ডে প্রেসক্রিপশন', role: 'Doctor', id: '04-doctor-05',
  points: ['Search 20,000+ Bangladeshi brands and generics', 'Dose, timing and duration in a few taps', 'Printed with the doctor\'s signature and stamp, or sent to the patient\'s phone', 'Goes straight to the pharmacy queue'],
  notes: 'Prescriptions are written in seconds from a database of over twenty thousand brands, printed or sent to the phone, and appear in the pharmacy queue.' });
moduleSlide({ section: 'Clinical', title: 'AI clinical assistant', bn: 'এআই ক্লিনিক্যাল সহকারী', role: 'Doctor', id: '04-doctor-12', flip: true,
  points: ['Summarises a patient\'s record', 'Drafts follow-up messages', 'Explains conditions in English or Bangla', 'Supports the doctor; never decides'],
  notes: 'The AI assistant saves time on summaries and messages. It supports the doctor and never makes the clinical decision.' });
moduleSlide({ section: 'Clinical', title: 'Front desk and reception', bn: 'ফ্রন্ট ডেস্ক ও অভ্যর্থনা', role: 'Front desk', roleColor: 'C98A10', id: '06-desk-03',
  points: ['Register with an instant duplicate warning', 'Tokens, printed tickets and the reception queue', 'Appointment requests approved or declined', 'Outside reports uploaded; text read automatically'],
  notes: 'Every visit starts at the desk: registration with a duplicate check, a token, and the queue the doctor sees.' });

pres.addSection({ title: 'Diagnostics' });
moduleSlide({ section: 'Diagnostics', title: 'Diagnostic laboratory (LIS)', bn: 'ডায়াগনস্টিক ল্যাবরেটরি', role: 'Lab', roleColor: HEX.accent3, id: '09-lab-01',
  points: ['Accession, bench, verification, release', 'Results checked against reference ranges', 'Pathologist verifies; released reports are versioned', 'Quality-control lots and runs recorded'],
  notes: 'A full laboratory information system: every sample tracked through its stages, results verified by a pathologist, and released reports versioned rather than overwritten.' });
moduleSlide({ section: 'Diagnostics', title: 'Results the patient can trust', bn: 'নির্ভরযোগ্য ফলাফল', role: 'Pathologist', roleColor: HEX.accent3, id: '09-lab-02', flip: true,
  points: ['Abnormal values flagged automatically', 'Entered by one person, verified by another', 'A correction becomes a new version, never an overwrite', 'Released straight to the doctor and the patient app'],
  notes: 'Separation of duties is enforced: the person who enters a result cannot verify it.' });
moduleSlide({ section: 'Diagnostics', title: 'Radiology and imaging', bn: 'রেডিওলজি ও ইমেজিং', role: 'Radiology', roleColor: HEX.accent5, id: '10-radiology-01',
  points: ['X-ray, ultrasound, CT, MRI, ECG, mammography', 'Technician performs and attaches images', 'Radiologist reports from templates and signs', 'Built-in viewer: zoom, contrast, rotate'],
  notes: 'Imaging follows order, perform, report, sign. The patient sees only the signed report, with images in the built-in viewer.' });

pres.addSection({ title: 'Hospital' });
moduleSlide({ section: 'Hospital', title: 'Beds and admissions', bn: 'বেড ও ভর্তি', role: 'Owner', roleColor: HEX.accent5, id: '02-owner-02',
  points: ['Live bed board across every ward', 'Admit, move and discharge in one click', 'One bed per patient, enforced by the system', 'Departments, wards and beds set up in minutes'],
  notes: 'The owner and ward staff see every bed live. The system will not let a patient hold two beds or a bed hold two patients.' });
moduleSlide({ section: 'Hospital', title: 'Critical care and NEWS2', bn: 'ক্রিটিক্যাল কেয়ার ও NEWS2', role: 'Nurse', roleColor: '0B7D79', id: '11-wards-02', flip: true,
  points: ['Observations scored with NEWS2, sickest first', 'Fluid balance, ventilator and infusion charts', 'Escalation to the admitting and on-call doctor', 'Repeated, by SMS where switched on, until answered'],
  notes: 'An early-warning score on every set of observations, with escalation that keeps paging until a clinician answers.' });
moduleSlide({ section: 'Hospital', title: 'Operation theatre', bn: 'অপারেশন থিয়েটার', role: 'OT nurse', roleColor: '0B7D79', id: '12-theatre-02',
  points: ['No double booking of a theatre or a surgeon', 'Pre-op assessment gates the WHO safety checklist', 'Anaesthetic record, theatre stock, implant register', 'Recovery room scoring and utilisation reports'],
  notes: 'The WHO surgical safety checklist is enforced in order; an item answered no stops the operation.' });
moduleSlide({ section: 'Hospital', title: 'Blood bank', bn: 'ব্লাড ব্যাংক', role: 'Blood bank', roleColor: HEX.accent3, id: '13-blood-01', flip: true,
  points: ['Donation to transfusion, every unit tracked', 'Group rules for red cells, plasma and platelets', 'Released by two people', 'Cold chain logs and haemovigilance reports'],
  notes: 'Blood is screened, matched and released by two people, with compatibility rules for every component and a full cold-chain record.' });

pres.addSection({ title: 'Business' });
moduleSlide({ section: 'Business', title: 'Billing, cash and credit', bn: 'বিলিং, ক্যাশ ও ক্রেডিট', role: 'Cashier', roleColor: 'C98A10', id: '07-billing-01',
  points: ['Cash, bKash, Nagad, Rocket and card', 'Cash shifts counted at the close; shortfalls recorded', 'Numbered credit notes with refunds', 'Large credits and discounts need a second approval'],
  notes: 'Money is always calculated by the server. Every payment belongs to a cashier\'s shift, and the drawer is counted at the close.' });
moduleSlide({ section: 'Business', title: 'Pharmacy and stock', bn: 'ফার্মেসি ও মজুদ', role: 'Pharmacist', roleColor: '0B7D79', id: '08-pharmacy-01', flip: true,
  points: ['Dispense by quantity, first expiry first', 'Every stock movement on a ledger that must add up', 'Controlled-drug register no one person can change', 'Transfers, returns and expiry write-off'],
  notes: 'Stock only changes through the ledger. Controlled drugs move only through a count that someone else approves.' });
moduleSlide({ section: 'Business', title: 'Purchasing', bn: 'ক্রয়', role: 'Procurement', roleColor: HEX.accent5, id: '14-procurement-03',
  points: ['Requisitions approved by someone else', 'Sealed tenders and supplier quotations', 'Contracts cap prices; goods inspected on arrival', 'Supplier performance: fill rate, on time, returns'],
  notes: 'Purchasing from requisition to payment, with separation of duties at every step.' });
moduleSlide({ section: 'Business', title: 'Accounts and finance', bn: 'হিসাব ও অর্থ', role: 'Accountant', roleColor: HEX.accent1, id: '15-finance-02', flip: true,
  points: ['General ledger with balanced journals and period close', 'Income statement and balance sheet', 'Budgets, cost centres and bank reconciliation', 'Receivables and payables aged automatically'],
  notes: 'Billing, payroll and purchasing all post to a real general ledger.' });
moduleSlide({ section: 'Business', title: 'People and payroll', bn: 'কর্মী ও বেতন', role: 'HR', roleColor: HEX.accent5, id: '16-hr-02',
  points: ['Attendance, leave and shift rosters', 'Payroll with payslips and a bank transfer file', 'Income tax withheld, yearly tax certificate', 'Staff loans repaid through payroll; gratuity accrued'],
  notes: 'Payroll follows Bangladeshi practice: tax withholding, provident fund, loans and gratuity.' });
moduleSlide({ section: 'Business', title: 'Equipment and facilities', bn: 'যন্ত্রপাতি ও স্থাপনা', role: 'Engineer', roleColor: '0B7D79', id: '17-facility-01', flip: true,
  points: ['Every machine on a service schedule', 'Faults, repairs and spare parts from stock', 'Maintenance contracts and facility work orders', 'Incidents reported by anyone, reviewed by quality'],
  notes: 'Equipment and facilities are maintained on schedule, with incidents reported and reviewed.' });

pres.addSection({ title: 'Platform' });
moduleSlide({ section: 'Platform', title: 'Roles and access by job', bn: 'পদ অনুযায়ী প্রবেশাধিকার', role: 'Admin', roleColor: HEX.accent2, id: '03-admin-03',
  points: ['90 ready-made roles from cashier to surgeon', '146 permissions; clinics make their own roles', 'Nobody can raise their own authority', 'Every change of access in the audit log'],
  notes: 'Access is granted by job. A clinic administrator staffs the facility but can never confer platform authority or raise their own.' });
{
  const s = pres.addSlide({ masterName: 'CONTENT', sectionTitle: 'Platform' });
  s.addText('The patient\'s app', { placeholder: 'title' });
  const pw = 3.0, ph = (pw * 900) / 430;
  s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x: 8.9, y: 1.25, w: pw + 0.3, h: Math.min(ph + 0.3, 5.75), rectRadius: 0.3, fill: { color: HEX.dk2 }, line: { type: 'none' }, shadow: shadow(), objectName: 'phone frame' });
  s.addImage({ path: shot('21-mobile-01'), x: 9.05, y: 1.4, w: pw, h: Math.min(ph, 5.45), sizing: { type: 'cover', w: pw, h: Math.min(ph, 5.45) }, altText: 'Patient app on a phone', objectName: 'phone screenshot' });
  chip(s, 'Patient', 0.6, 1.45, '7A57B8');
  text(s, 'রোগীর হাতের মুঠোয়', { x: 0.6, y: 1.95, w: 7.5, h: 0.5, fontSize: 15, color: '5B6BB5' });
  bullets(s, ['Today\'s medicines with reminders', 'Every prescription and released report', 'Book and reschedule appointments', 'Record blood pressure and sugar; request refills', 'Vaccines, care plan and secure messages', 'Installs on any phone; native Android app too', 'Bangla or English, chosen by the patient'], 0.6, 2.6, 7.6, 4.2, 16);
  s.addNotes('Patients carry their record on their phone, in Bangla or English. They see only signed reports and their own data.');
}
moduleSlide({ section: 'Platform', title: 'Run as a service for many clinics', bn: 'অনেক ক্লিনিকের জন্য একটি প্ল্যাটফর্ম', role: 'Platform owner', roleColor: HEX.accent1, id: '01-platform-01',
  points: ['Each clinic a separate, isolated tenant', 'Plans, subscriptions and online payments', 'SMS, email, push and feature flags', 'Status checks, backups and restore'],
  notes: 'The platform owner runs MyDocBD for many clinics at once, each completely isolated from the others.' });

// ── Trust ──────────────────────────────────────────────────────────────────
pres.addSection({ title: 'Why MyDocBD' });
{
  const s = pres.addSlide({ masterName: 'SECTION', sectionTitle: 'Why MyDocBD' });
  text(s, 'Built to be trusted', { x: 0.8, y: 0.55, w: 11, h: 0.8, fontSize: 34, bold: true, color: HEX.dk2, fontFace: 'Cambria' });
  const items = [
    ['Each clinic\'s data stays its own', 'All 452 endpoints that touch clinic data are tested against a second clinic.'],
    ['Money and stock always add up', '56 integrity rules check that payments, stock, ledger and payroll agree.'],
    ['Nothing clinical is overwritten', 'Prescriptions, notes and lab reports are amended as new versions with a reason.'],
    ['Two people for what matters', 'Blood release, controlled drugs, large credits, requisitions and verification.'],
    ['Every action is on record', 'An audit log of releases, refunds, merges and changes of access.'],
    ['Secure sign-in', 'Phone or email login, two-factor authentication, per-job permissions.'],
  ];
  items.forEach(([h, b], i) => {
    const col = i % 2, row = Math.floor(i / 2);
    const x = 0.8 + col * 6.05, y = 1.65 + row * 1.7;
    s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x, y, w: 5.75, h: 1.45, rectRadius: 0.12, fill: { color: 'FFFFFF' }, line: { type: 'none' }, shadow: shadow(), objectName: `${h} card` });
    s.addShape(pres.shapes.OVAL, { x: x + 0.25, y: y + 0.38, w: 0.66, h: 0.66, fill: { color: HEX.accent2 }, line: { type: 'none' } });
    text(s, '✓', { x: x + 0.25, y: y + 0.38, w: 0.66, h: 0.66, fontSize: 20, bold: true, color: 'FFFFFF', align: 'center', valign: 'middle' });
    text(s, h, { x: x + 1.15, y: y + 0.2, w: 4.4, h: 0.45, fontSize: 17, bold: true, color: HEX.dk2 });
    text(s, b, { x: x + 1.15, y: y + 0.65, w: 4.4, h: 0.7, fontSize: 13, color: HEX.dk1, valign: 'top' });
  });
  s.addNotes('Healthcare data needs trust. These are the guarantees built into the platform and checked by automated tests.');
}
{
  const s = pres.addSlide({ masterName: 'CONTENT', sectionTitle: 'Why MyDocBD' });
  s.addText('What each partner gains', { placeholder: 'title' });
  const cols = [
    ['For doctors', ['Shorter consultations: history and prescription on one screen', 'No lost prescriptions or files', 'Follow-ups that actually come back', 'Works in one chamber or many'], HEX.accent2],
    ['For hospital owners', ['Every bed, ward, theatre and branch live', 'Revenue, cash and stock that reconcile', 'Payroll, HR and purchasing in the same system', 'Clear accountability through roles and audit'], HEX.accent5],
    ['For diagnostic centres', ['Full LIS with verification and release', 'Quality control on record', 'Reports straight to doctors and patients', 'Radiology with templates and a viewer'], HEX.accent3],
  ];
  cols.forEach(([h, pts, col], i) => {
    const x = 0.6 + i * 4.1;
    s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x, y: 1.5, w: 3.85, h: 5.1, rectRadius: 0.15, fill: { color: HEX.lt2 }, line: { type: 'none' }, objectName: `${h} column` });
    s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x: x + 0.3, y: 1.8, w: 3.25, h: 0.6, rectRadius: 0.3, fill: { color: col }, line: { type: 'none' } });
    text(s, h, { x: x + 0.3, y: 1.8, w: 3.25, h: 0.6, fontSize: 17, bold: true, color: 'FFFFFF', align: 'center', valign: 'middle' });
    bullets(s, pts, x + 0.35, 2.7, 3.2, 3.7, 15);
  });
  s.addNotes('The same platform pays off differently for each partner: time for doctors, control for hospital owners, and a complete lab system for diagnostic centres.');
}
{
  const s = pres.addSlide({ masterName: 'CONTENT', sectionTitle: 'Why MyDocBD' });
  s.addText('Getting started', { placeholder: 'title' });
  const steps = [
    ['1', 'Demo', 'See your own workflow on the demo clinic with the logins in this deck'],
    ['2', 'Set up in a day', 'Branches, doctors, staff and roles; price list and wards'],
    ['3', 'Train', 'Each role learns only its own portal'],
    ['4', 'Go live', 'Patients get the app; records build from the first visit'],
  ];
  s.addShape(pres.shapes.LINE, { x: 1.2, y: 2.75, w: 10.9, h: 0, line: { color: 'C9D2EA', width: 2 } });
  steps.forEach(([n, h, b], i) => {
    const x = 0.6 + i * 3.08;
    s.addShape(pres.shapes.OVAL, { x: x + 0.3, y: 2.25, w: 1.0, h: 1.0, fill: { color: i === 3 ? HEX.accent2 : HEX.dk2 }, line: { color: 'FFFFFF', width: 3 } });
    text(s, n, { x: x + 0.3, y: 2.25, w: 1.0, h: 1.0, fontSize: 28, bold: true, color: 'FFFFFF', align: 'center', valign: 'middle', fontFace: 'Cambria' });
    text(s, h, { x: x + 0.3, y: 3.55, w: 2.6, h: 0.5, fontSize: 20, bold: true, color: HEX.dk2, fontFace: 'Cambria' });
    text(s, b, { x: x + 0.3, y: 4.1, w: 2.6, h: 1.4, fontSize: 15, color: HEX.dk1, valign: 'top' });
  });
  text(s, 'Web for every role · patient app on any phone · native Android app for patients and staff', { x: 0.6, y: 6.0, w: 12.1, h: 0.45, fontSize: 15, italic: true, color: '5B6BB5' });
  s.addNotes('From demo to go-live: a day to set up, short role-based training, and patients on the app from their first visit.');
}
{
  const s = pres.addSlide({ masterName: 'DARK', sectionTitle: 'Why MyDocBD' });
  s.addShape(pres.shapes.OVAL, { x: -2.0, y: 5.6, w: 4.2, h: 4.2, fill: { color: '0E9F9A', transparency: 60 }, line: { type: 'none' } });
  s.addShape(pres.shapes.OVAL, { x: 9.4, y: -2.0, w: 6, h: 6, fill: { color: '2B3A8C', transparency: 30 }, line: { type: 'none' } });
  s.addImage({ path: brand('mydocbd-glow.png'), x: 5.67, y: 0.0, w: 2.0, h: 2.0, altText: '', objectName: 'logo halo' });
  s.addImage({ path: brand('mydocbd-logo.png'), x: 6.07, y: 0.4, w: 1.2, h: 1.2, altText: 'MyDocBD logo', objectName: 'MyDocBD logo' });
  text(s, 'Thank you', { x: 0.8, y: 2.2, w: 11.7, h: 1.2, fontSize: 60, bold: true, color: 'FFFFFF', align: 'center', fontFace: 'Cambria' });
  text(s, 'ধন্যবাদ', { x: 0.8, y: 3.4, w: 11.7, h: 0.7, fontSize: 30, color: 'CFE0FF', align: 'center' });
  text(s, 'MyDocBD · One patient record, connected across every role of care', { x: 0.8, y: 4.5, w: 11.7, h: 0.5, fontSize: 18, italic: true, color: 'AEB8DE', align: 'center', fontFace: 'Cambria' });
  text(s, 'mydocbd.resndevs.com', { x: 0.8, y: 5.2, w: 11.7, h: 0.4, fontSize: 16, color: '8CE3DE', align: 'center' });
  s.addNotes('Thank you. Questions, and a live demo on your own workflow.');
}

(async () => {
  for (const f of fs.readdirSync(SHOTS)) void f;
  await pres.writeFile({ fileName: OUT });
  await applyTheme(OUT, THEME);
  console.log('wrote', OUT);
})();
