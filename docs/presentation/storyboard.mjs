// The MyDocBD walkthrough: every portal, every role, every module.
// Each step: path to open, optional `before` / `during` actions, caption (en, bn) and narration (say).
const LAB_ORDER = 'cmwhqixiy009s8vsk8m0cq8fj';

export const scenes = [
  {
    id: '00-intro', who: null, tag: 'MyDocBD', kicker: 'Product walkthrough',
    title: 'MyDocBD', titleBn: 'একটি রেকর্ড, সেবার প্রতিটি ধাপে যুক্ত',
    say: 'Welcome to MyDocBD. One connected platform for doctors\' chambers, clinics, hospitals and diagnostic centres in Bangladesh. In this walkthrough we will sign in as every role and show every module.',
    steps: [
      { path: '/', en: 'The public website: one patient record, connected across every role of care', bn: 'পাবলিক ওয়েবসাইট: সব ধরনের সেবায় যুক্ত একটি রোগী রেকর্ড', say: 'This is the public website. Patients and clinics learn about the platform, book a demo, or get started in a day.', during: [{ scroll: 700, wait: 1500 }, { scroll: 900, wait: 1500 }] },
      { path: '/portals', en: 'Seven portals, one login system: platform, owner, admin, doctor, desk, lab and patient', bn: 'সাতটি পোর্টাল, একটি লগইন: প্ল্যাটফর্ম, মালিক, অ্যাডমিন, ডাক্তার, ডেস্ক, ল্যাব ও রোগী', say: 'Every person reaches their own portal from the same sign-in. Each portal shows only what that role is allowed to see and do.' },
      { path: '/blood', en: '"Need blood? Knock us": a public emergency donor search', bn: '"রক্ত লাগবে?": জরুরি রক্তদাতা খোঁজার পাবলিক সেবা', say: 'The public blood service lets anyone search for donors by blood group and area in an emergency, and send a request to the blood team.' },
      { path: '/login', en: 'Sign in by phone or email, with optional two-factor authentication', bn: 'ফোন বা ইমেইল দিয়ে লগইন, চাইলে টু-ফ্যাক্টর নিরাপত্তা', say: 'Staff and patients sign in with their phone number or email. Two-factor authentication can be required for sensitive roles.' },
    ],
  },
  {
    id: '01-platform', who: 'platform', tag: 'Platform owner', kicker: 'Role 1 of 7 · Platform owner',
    title: 'Platform control centre', titleBn: 'প্ল্যাটফর্ম নিয়ন্ত্রণ কেন্দ্র', login: '01701077793',
    say: 'First, the platform owner: the company running MyDocBD as a service for many clinics.',
    steps: [
      { path: '/backend', en: 'Control centre: organisations, users, subscriptions and live API activity', bn: 'নিয়ন্ত্রণ কেন্দ্র: প্রতিষ্ঠান, ব্যবহারকারী, সাবস্ক্রিপশন ও লাইভ কার্যক্রম', say: 'The control centre shows every organisation on the platform, its users, subscriptions and live activity.' },
      { path: '/backend/organizations', en: 'Every clinic is its own tenant; its data never mixes with another\'s', bn: 'প্রতিটি ক্লিনিক আলাদা; এক ক্লিনিকের তথ্য অন্যটির সাথে মেশে না', say: 'Each clinic or hospital is a separate tenant. Its patients, money and staff are never visible to another clinic.' },
      { path: '/backend/subscriptions', en: 'Subscription plans and pricing tiers', bn: 'সাবস্ক্রিপশন প্ল্যান ও মূল্য', say: 'Subscription plans set what each clinic pays and which features it gets.' },
      { path: '/backend/gateway', en: 'Payments: SSLCommerz, bKash, Nagad, with manual verification', bn: 'পেমেন্ট: এসএসএলকমার্জ, বিকাশ, নগদ ও ম্যানুয়াল যাচাই', say: 'Payments run through SSLCommerz, bKash and Nagad, and the owner can verify a payment by hand.' },
      { path: '/backend/sms', en: 'SMS and email gateways with message templates', bn: 'এসএমএস ও ইমেইল গেটওয়ে, বার্তার টেমপ্লেট', say: 'SMS and email gateways send appointment reminders, results and alerts, using editable templates.' },
      { path: '/backend/feature-flags', en: 'Feature flags turn capabilities on per plan or per clinic', bn: 'ফিচার ফ্ল্যাগ দিয়ে প্ল্যান বা ক্লিনিক অনুযায়ী সুবিধা চালু', say: 'Feature flags switch capabilities on or off for a plan or a single clinic.' },
      { path: '/backend/status', en: 'System status and production checklist', bn: 'সিস্টেমের অবস্থা ও প্রোডাকশন চেকলিস্ট', say: 'System status checks the database, storage, SMS and every integration before and after each release.' },
      { path: '/backend/backups', en: 'Backups, export bundles and restore', bn: 'ব্যাকআপ, এক্সপোর্ট ও রিস্টোর', say: 'Backups can be exported and restored from here.' },
      { path: '/backend/cms/content', en: 'Website and app text edited in English and Bangla, no code change', bn: 'ওয়েবসাইট ও অ্যাপের লেখা ইংরেজি ও বাংলায় সম্পাদনা, কোড ছাড়াই', say: 'All website and app text can be edited in English and Bangla without touching code.' },
    ],
  },
  {
    id: '02-owner', who: 'owner', tag: 'Hospital owner', kicker: 'Role 2 of 7 · Hospital & diagnostic centre owner',
    title: 'Owner\'s view of the hospital', titleBn: 'মালিকের চোখে হাসপাতাল', login: '01710000001',
    say: 'Next, the owner of a hospital or diagnostic centre.',
    steps: [
      { path: '/org', en: 'The group at a glance: branches, subscription and branding', bn: 'এক নজরে গ্রুপ: শাখা, সাবস্ক্রিপশন ও ব্র্যান্ডিং', say: 'The owner sees the whole group: branches, subscription and the clinic\'s own logo on every printout.' },
      { path: '/org/hospital', en: 'Live bed board: every ward, every bed, occupied or free', bn: 'লাইভ বেড বোর্ড: প্রতিটি ওয়ার্ড ও বেড, খালি না ভর্তি', say: 'The live bed board shows every ward and bed, who is in it, and lets staff admit, move or discharge.' },
      { path: '/org/admissions', en: 'Admissions: who is in, moved or discharged', bn: 'ভর্তি: কে ভর্তি, স্থানান্তর বা ছুটি', say: 'Admissions list every patient in a bed. One patient can hold only one bed at a time; the system enforces it.' },
      { path: '/org/wards', en: 'Departments, wards and beds set up in minutes', bn: 'বিভাগ, ওয়ার্ড ও বেড কয়েক মিনিটে তৈরি', say: 'Departments, wards and beds are set up here in minutes.' },
      { path: '/org/activity', en: 'Clinic activity and doctor productivity', bn: 'ক্লিনিকের কার্যক্রম ও ডাক্তারদের কাজের হিসাব', say: 'Activity shows pending requests, cancellations and each doctor\'s productivity.' },
      { path: '/org/doctors', en: 'Doctors: add, suspend, and see each one\'s seat', bn: 'ডাক্তার: যোগ, স্থগিত ও প্রত্যেকের আসন', say: 'The owner adds or suspends doctors.' },
      { path: '/org/billing', en: 'The group\'s monthly platform bill', bn: 'গ্রুপের মাসিক প্ল্যাটফর্ম বিল', say: 'And sees the group\'s monthly platform bill.' },
      { path: '/org/announcements', en: 'Announcements to all staff', bn: 'সব কর্মীদের কাছে ঘোষণা', say: 'Announcements reach every member of staff at once.' },
    ],
  },
  {
    id: '03-admin', who: 'admin', tag: 'Clinic administrator', kicker: 'Role 3 of 7 · Clinic administrator',
    title: 'Running the clinic', titleBn: 'ক্লিনিক পরিচালনা', login: '01710000003',
    say: 'The clinic administrator runs the facility day to day, and decides who can do what.',
    steps: [
      { path: '/admin', en: 'Organisation overview: volume, prescriptions, top doctors', bn: 'প্রতিষ্ঠানের সারসংক্ষেপ: রোগী, প্রেসক্রিপশন, শীর্ষ ডাক্তার', say: 'The overview shows patient volume, prescriptions by branch, top doctors and recent activity.' },
      { path: '/admin/analytics', en: 'Analytics: weekly visits and prescriptions by branch', bn: 'অ্যানালিটিক্স: সাপ্তাহিক রোগী ও শাখাভিত্তিক প্রেসক্রিপশন', say: 'Analytics break the numbers down by week and by branch.' },
      { path: '/admin/roles', en: '90 ready-made job roles, 146 permissions, and custom roles', bn: '৯০টি তৈরি পদ, ১৪৬টি অনুমতি, আর নিজের মতো পদ', say: 'Access is by job, not by a single admin switch. There are ninety ready-made roles, from cashier to surgeon, built from one hundred and forty-six permissions. A clinic can make its own roles too.', during: [{ click: 'Presets', wait: 1500 }, { scroll: 500, wait: 1200 }] },
      { path: '/admin/staff', en: 'Staff: invite people and give them their roles', bn: 'কর্মী: আমন্ত্রণ ও পদ নির্ধারণ', say: 'Staff are invited by phone and given their roles. Nobody can give themselves more authority than they already have.' },
      { path: '/admin/doctors', en: 'Doctors and their chambers', bn: 'ডাক্তার ও তাদের চেম্বার', say: 'Doctors and their chambers are managed here.' },
      { path: '/admin/patients', en: 'Patients, with possible duplicates found automatically', bn: 'রোগী; সম্ভাব্য ডুপ্লিকেট নিজে থেকেই খুঁজে বের হয়', say: 'The patient list flags possible duplicates, even when a name is spelt differently, and merges them without losing any record.' },
      { path: '/admin/patients/P-2003', en: 'One patient, one record: history, notes and documents', bn: 'একজন রোগী, একটি রেকর্ড: ইতিহাস, নোট ও কাগজপত্র', say: 'Every patient has one record, with their full history, clinical notes and documents.', during: [{ scroll: 600, wait: 1500 }] },
      { path: '/admin/audit', en: 'Audit log: who did what, and when', bn: 'অডিট লগ: কে, কী, কখন করেছে', say: 'The audit log records who did what and when: every release, refund, merge and change of access.' },
      { path: '/admin/settings', en: 'Clinic settings, billing policy and two-factor security', bn: 'ক্লিনিকের সেটিংস, বিলিং নীতি ও টু-ফ্যাক্টর নিরাপত্তা', say: 'Settings hold the clinic\'s billing policy, approval limits and security options.' },
    ],
  },
  {
    id: '04-doctor', who: 'doctor', tag: 'Doctor', kicker: 'Role 4 of 7 · Doctor',
    title: 'The doctor\'s day', titleBn: 'ডাক্তারের একটি দিন', login: '01711042309',
    say: 'Now the doctor. Here is Doctor Rezaul Ahmed\'s working day.',
    steps: [
      { path: '/app/dashboard', en: 'Today: the live queue and the schedule', bn: 'আজ: লাইভ সিরিয়াল ও সময়সূচি', say: 'The dashboard opens on today: the live queue and the day\'s schedule.' },
      { path: '/app/queue', en: 'Live queue, shared with the front desk in real time', bn: 'লাইভ সিরিয়াল, ফ্রন্ট ডেস্কের সাথে একসাথে আপডেট', say: 'The queue is shared live with the front desk. When the doctor calls the next patient, the desk sees it at once.' },
      { path: '/app/patients', en: 'Patient directory, search, import from another clinic', bn: 'রোগীর তালিকা, খোঁজা ও অন্য ক্লিনিক থেকে আনা', say: 'The patient directory searches by name, phone or ID, and can import a record a patient shares from another clinic.' },
      { path: '/app/patients/P-2003', en: 'Complete history: visits, prescriptions, labs, vitals, notes', bn: 'সম্পূর্ণ ইতিহাস: ভিজিট, প্রেসক্রিপশন, ল্যাব, ভাইটালস, নোট', say: 'Opening a patient shows the complete history: visits, prescriptions, lab results, vital signs and clinical notes.', during: [{ scroll: 700, wait: 1600 }, { scroll: 700, wait: 1600 }] },
      { path: '/app/prescribe/P-2003', en: 'Prescriptions in seconds: drug search, doses, advice, print', bn: 'কয়েক সেকেন্ডে প্রেসক্রিপশন: ওষুধ খোঁজা, ডোজ, পরামর্শ, প্রিন্ট', say: 'Writing a prescription takes seconds: search over twenty thousand Bangladeshi brands, set the dose and timing, add advice and tests, then print or send it to the patient\'s phone. A signed prescription is never edited; a correction is a new amended version.', during: [{ scroll: 500, wait: 1500 }] },
      { path: '/app/appointments', en: 'Appointments: requests, open slots and the week calendar', bn: 'অ্যাপয়েন্টমেন্ট: অনুরোধ, খালি সময় ও সাপ্তাহিক ক্যালেন্ডার', say: 'Appointments show pending requests, open slots and the week\'s calendar.' },
      { path: '/app/follow-ups', en: 'Follow-up centre: who is due back', bn: 'ফলো-আপ সেন্টার: কার আবার আসার সময়', say: 'The follow-up centre lists who is due back, so nobody is forgotten.' },
      { path: '/app/labs', en: 'Order lab tests in one tap', bn: 'এক ট্যাপে ল্যাব টেস্ট অর্ডার', say: 'Lab tests are ordered in one tap and the results come back into the record.' },
      { path: '/app/imaging', en: 'Order imaging; reports start from templates', bn: 'ইমেজিং অর্ডার; রিপোর্ট টেমপ্লেট থেকে', say: 'X-ray, ultrasound, CT and MRI are ordered the same way. Radiologists report from templates and sign.' },
      { path: '/app/drugs', en: 'Drug search: brands, generics and favourites', bn: 'ওষুধ খোঁজা: ব্র্যান্ড, জেনেরিক ও পছন্দের তালিকা', say: 'The drug database covers brands, generics, strengths and manufacturers.' },
      { path: '/app/messages', en: 'Secure messages with patients and staff', bn: 'রোগী ও কর্মীদের সাথে নিরাপদ বার্তা', say: 'Secure messages connect the doctor with patients and staff.' },
      { path: '/app/ai', en: 'AI clinical assistant, in English and Bangla', bn: 'এআই ক্লিনিক্যাল সহকারী, ইংরেজি ও বাংলায়', say: 'The AI assistant summarises a patient, drafts a follow-up message, or explains a condition, in English or Bangla. It supports the doctor; it never decides.' },
      { path: '/app/analytics', en: 'Practice analytics: completion, no-shows, revenue', bn: 'প্র্যাকটিস অ্যানালিটিক্স: সম্পন্ন, অনুপস্থিত, আয়', say: 'Practice analytics show completion and no-show rates, revenue and returning patients.' },
      { path: '/app/chambers', en: 'Chambers and weekly hours', bn: 'চেম্বার ও সাপ্তাহিক সময়', say: 'A doctor working in several chambers sets the hours for each.' },
      { path: '/app/profile', en: 'Profile: BMDC details, signature and stamp, ratings', bn: 'প্রোফাইল: বিএমডিসি তথ্য, স্বাক্ষর ও সিল, রেটিং', say: 'The profile holds the BMDC registration, the signature and stamp printed on prescriptions, and patient ratings.' },
    ],
  },
  {
    id: '05-solo', who: 'solo', tag: 'Solo doctor', kicker: 'For single-doctor chambers',
    title: 'The solo chamber console', titleBn: 'একক চেম্বারের কনসোল', login: '01710000007',
    say: 'A doctor practising alone gets a simpler console.',
    steps: [
      { path: '/app/solo', en: 'One screen: add to queue, call next, self check-in by QR', bn: 'এক স্ক্রিনে: সিরিয়ালে যোগ, পরের রোগী ডাকা, কিউআর দিয়ে নিজে চেক-ইন', say: 'One screen runs the whole chamber without an assistant: add a patient to the queue, call the next one, or let patients check themselves in with a QR code at the door.' },
    ],
  },
  {
    id: '06-desk', who: 'desk', tag: 'Front desk', kicker: 'Role 5 of 7 · Front desk & reception',
    title: 'Front desk and reception', titleBn: 'ফ্রন্ট ডেস্ক ও অভ্যর্থনা', login: '01816552091',
    say: 'The front desk is where every visit begins.',
    steps: [
      { path: '/desk', en: 'Quick actions and today\'s schedule', bn: 'দ্রুত কাজ ও আজকের সময়সূচি', say: 'The desk dashboard has quick actions and today\'s schedule.' },
      { path: '/desk/register', en: 'Register a patient, warned at once if they may already exist', bn: 'রোগী নিবন্ধন; আগে থেকে থাকলে সাথে সাথে সতর্কবার্তা', say: 'Registering a patient searches first. If someone with a similar name and phone already exists, the desk is warned before a duplicate is made.', during: [{ fill: 'Name', value: 'Rahima Begam' }] },
      { path: '/desk/queue', settle: 3500, en: 'Reception queue: tokens, check-in, printed tickets', bn: 'অভ্যর্থনার সিরিয়াল: টোকেন, চেক-ইন, প্রিন্ট টিকিট', say: 'The reception queue issues tokens, prints tickets and shows who is waiting for which doctor.' },
      { path: '/desk/appointments', en: 'Book, approve or decline appointments', bn: 'অ্যাপয়েন্টমেন্ট বুক, অনুমোদন বা বাতিল', say: 'Appointment requests from the patient app are approved or declined here, and new ones booked.' },
      { path: '/desk/upload', en: 'Upload outside reports; the doctor is notified', bn: 'বাইরের রিপোর্ট আপলোড; ডাক্তার নোটিফিকেশন পান', say: 'Reports a patient brings from outside are uploaded and the doctor is notified. Text is read from scanned reports automatically.' },
      { path: '/desk/vaccines', en: 'Vaccination due and overdue list', bn: 'টিকার নির্ধারিত ও বিলম্বিত তালিকা', say: 'The vaccination list shows who is due or overdue.' },
      { path: '/desk/patients', en: 'Patients, check-in and duplicate merge', bn: 'রোগী, চেক-ইন ও ডুপ্লিকেট একত্রীকরণ', say: 'And the desk checks patients in, and merges a duplicate when one is found.' },
    ],
  },
  {
    id: '07-billing', who: 'cashier', tag: 'Cashier & billing', kicker: 'Billing & payments',
    title: 'Billing, cash and credit', titleBn: 'বিলিং, ক্যাশ ও ক্রেডিট', login: '01720000002',
    say: 'Billing. Here is the cashier.',
    steps: [
      { path: '/desk/billing', en: 'Open a cash shift with a float; every payment lands in it', bn: 'ফ্লোট দিয়ে ক্যাশ শিফট শুরু; প্রতিটি পেমেন্ট এতে যুক্ত', say: 'A cashier opens a shift with a float. Every payment they take is attached to that shift, and at the close they count the drawer. Any shortfall is recorded, never hidden.' },
      { path: '/desk/billing', en: 'Invoices: take payment by cash, bKash, Nagad or card', bn: 'ইনভয়েস: নগদ, বিকাশ, নগদ অ্যাপ বা কার্ডে পেমেন্ট', say: 'Invoices are paid by cash, bKash, Nagad, Rocket or card. Totals are always calculated by the server, never typed in.', during: [{ scroll: 600, wait: 1500 }] },
      { path: '/desk/billing', en: 'Credit notes and refunds; large ones need approval', bn: 'ক্রেডিট নোট ও রিফান্ড; বড় অংকে অনুমোদন লাগে', say: 'A bill is reduced with a numbered credit note and a reason. If the patient already paid, the refund is made in the same step. Large credits and discounts wait for a second person to approve.', during: [{ text: 'Open', wait: 1500 }] },
    ],
  },
  {
    id: '08-pharmacy', who: 'pharmacist', tag: 'Pharmacist', kicker: 'Pharmacy & stock',
    title: 'Pharmacy and inventory', titleBn: 'ফার্মেসি ও মজুদ', login: '01720000004',
    say: 'The pharmacy and the stock behind it.',
    steps: [
      { path: '/desk/pharmacy', en: 'Pharmacy queue: prepare, mark ready, dispense by quantity', bn: 'ফার্মেসি সিরিয়াল: প্রস্তুত, রেডি, পরিমাণমতো বিতরণ', say: 'Prescriptions arrive in the pharmacy queue. Each is prepared and dispensed by quantity, first-expiry first, straight from stock.' },
      { path: '/desk/procurement', en: 'Controlled drugs: a register no one person can change', bn: 'নিয়ন্ত্রিত ওষুধ: একা কেউ বদলাতে পারে না এমন রেজিস্টার', say: 'Controlled drugs such as pethidine have their own register. Their count can only change through a stock count that someone else approves.', before: [{ click: 'Controlled drugs', wait: 1500 }] },
      { path: '/desk/procurement', en: 'Stock transfers between stores', bn: 'স্টোরের মধ্যে মজুদ স্থানান্তর', say: 'Stock moves between stores with transfers, and every movement is written to a stock ledger that must add up.', before: [{ click: 'Transfers', wait: 1500 }] },
    ],
  },
  {
    id: '09-lab', who: 'labtech', tag: 'Laboratory', kicker: 'Role 6 of 7 · Diagnostic laboratory (LIS)',
    title: 'Diagnostic laboratory', titleBn: 'ডায়াগনস্টিক ল্যাবরেটরি', login: '01720000005 · 01720000006',
    say: 'Now the diagnostic laboratory, a full laboratory information system.',
    steps: [
      { path: '/lab', en: 'Bench worklist: accession, sample, result, verify, release', bn: 'বেঞ্চ ওয়ার্কলিস্ট: নমুনা, ফলাফল, যাচাই, প্রকাশ', say: 'The bench worklist follows every sample: accessioned, on the bench, awaiting verification, awaiting release, released.', during: [{ text: 'On the bench', wait: 1300 }, { text: 'Awaiting verification', wait: 1300 }, { text: 'Released', wait: 1300 }] },
      { path: `/lab/orders/${LAB_ORDER}`, en: 'Results checked against reference ranges; flags for abnormal values', bn: 'রেফারেন্স রেঞ্জের সাথে ফলাফল যাচাই; অস্বাভাবিক মানে চিহ্ন', say: 'Results are checked against reference ranges and abnormal values are flagged. The technologist enters, a pathologist verifies, and a released report is versioned: a correction never overwrites it.', during: [{ scroll: 500, wait: 1500 }] },
      { path: '/lab/qc', en: 'Quality control: control lots and runs', bn: 'মান নিয়ন্ত্রণ: কন্ট্রোল লট ও রান', say: 'Quality control lots and runs are recorded, so the lab can show its instruments were in control.' },
    ],
  },
  {
    id: '10-radiology', who: 'radiology', tag: 'Radiology', kicker: 'Radiology & imaging',
    title: 'Radiology', titleBn: 'রেডিওলজি', login: '01720000007',
    say: 'Radiology.',
    steps: [
      { path: '/desk/imaging', en: 'Worklist: perform the study, attach images, report, sign', bn: 'ওয়ার্কলিস্ট: পরীক্ষা, ছবি সংযুক্ত, রিপোর্ট, স্বাক্ষর', say: 'The technician performs the study and attaches the images. The radiologist reports and signs. The patient sees only the signed report, with the images in a built-in viewer.', during: [{ text: 'Open', wait: 1800 }, { scroll: 500, wait: 1200 }] },
    ],
  },
  {
    id: '11-wards', who: 'nurse', tag: 'Nursing & critical care', kicker: 'Wards & critical care',
    title: 'Wards and critical care', titleBn: 'ওয়ার্ড ও ক্রিটিক্যাল কেয়ার', login: '01720000003',
    say: 'On the wards and in intensive care.',
    steps: [
      { path: '/desk/critical-care', en: 'NEWS2 early-warning board for ICU, CCU and HDU', bn: 'আইসিইউ, সিসিইউ ও এইচডিইউ-র NEWS2 সতর্কতা বোর্ড', say: 'Nurses record observations and each set is scored with the NEWS2 early-warning score. The sickest patients rise to the top of the board.' },
      { path: '/desk/critical-care', en: 'Charts: observations, fluid balance, ventilator, infusions', bn: 'চার্ট: পর্যবেক্ষণ, তরল হিসাব, ভেন্টিলেটর, ইনফিউশন', say: 'Each patient\'s chart holds observations, fluid balance, ventilator settings and infusions.', before: [{ click: 'Chart', wait: 1800 }], during: [{ scroll: 600, wait: 1500 }] },
      { path: '/desk/critical-care', en: 'Escalation: doctor and on-call paged, repeated by SMS until answered', bn: 'এসকেলেশন: ডাক্তার ও অন-কলকে জানানো; উত্তর না পাওয়া পর্যন্ত এসএমএস', say: 'When a score rises, the admitting doctor and whoever is on call are alerted. If nobody answers, the alert repeats, and where the clinic switches it on, by SMS too, until a clinician responds.' },
    ],
  },
  {
    id: '12-theatre', who: 'otnurse', tag: 'Operation theatre', kicker: 'Operation theatre',
    title: 'Operation theatre', titleBn: 'অপারেশন থিয়েটার', login: '01720000014',
    say: 'The operation theatre.',
    steps: [
      { path: '/desk/theatre', en: 'Theatre schedule: no double booking of a room or a surgeon', bn: 'থিয়েটারের সূচি: রুম বা সার্জন দুবার বুক হয় না', say: 'Operations are booked without clashes: not in the same theatre, and not with a surgeon who is already operating elsewhere.' },
      { path: '/desk/theatre', en: 'Pre-op assessment, WHO safety checklist, anaesthetic record', bn: 'অপারেশন-পূর্ব মূল্যায়ন, WHO নিরাপত্তা চেকলিস্ট, অ্যানেস্থেসিয়া রেকর্ড', say: 'Each case needs a pre-operative assessment before the WHO surgical safety checklist can begin. Sign in, time out and sign out are recorded in order, and any item answered no stops the case.', before: [{ text: 'Open', wait: 1800 }], during: [{ scroll: 500, wait: 1500 }] },
      { path: '/desk/theatre', en: 'Implant register, recovery room scoring, utilisation', bn: 'ইমপ্লান্ট রেজিস্টার, রিকভারি স্কোর, ব্যবহারের হার', say: 'Implants are registered by lot for recalls, recovery is scored on the Aldrete scale, and utilisation shows how the theatres are used.', during: [{ scroll: 1400, wait: 2000 }] },
    ],
  },
  {
    id: '13-blood', who: 'bloodbank', tag: 'Blood bank', kicker: 'Blood bank',
    title: 'Blood bank', titleBn: 'ব্লাড ব্যাংক', login: '01720000011',
    say: 'The blood bank.',
    steps: [
      { path: '/desk/blood-bank', en: 'Units from donation to transfusion; issue needs two people', bn: 'রক্তদান থেকে সঞ্চালন পর্যন্ত; ইস্যুতে দুজন লাগে', say: 'Every unit is tracked from donation to transfusion: screened, grouped, cross-matched and released by two people.' },
      { path: '/desk/blood-bank', en: 'Storage: fridges and the cold chain', bn: 'সংরক্ষণ: ফ্রিজ ও কোল্ড চেইন', say: 'Storage logs every fridge temperature, so the cold chain can be proven.', before: [{ click: 'Storage', wait: 1500 }] },
      { path: '/desk/blood-bank', en: 'Haemovigilance: transfusion reactions reported and reviewed', bn: 'হিমোভিজিল্যান্স: রক্ত সঞ্চালনের প্রতিক্রিয়া রিপোর্ট ও পর্যালোচনা', say: 'Transfusion reactions are reported and reviewed. Group compatibility rules apply to every component: red cells, plasma and platelets.', before: [{ click: 'Haemovigilance', wait: 1500 }] },
    ],
  },
  {
    id: '14-procurement', who: 'procurement', tag: 'Procurement', kicker: 'Purchasing',
    title: 'Purchasing', titleBn: 'ক্রয়', login: '01720000012',
    say: 'Purchasing.',
    steps: [
      { path: '/desk/procurement', en: 'Purchase orders, goods received and inspected', bn: 'ক্রয় আদেশ, পণ্য গ্রহণ ও পরিদর্শন', say: 'Purchase orders are drafted, issued and received, with goods inspected on arrival.' },
      { path: '/desk/procurement', en: 'Requisitions approved by someone else; sealed tenders', bn: 'অন্য কেউ অনুমোদন করে রিকুইজিশন; সিল করা টেন্ডার', say: 'A requisition is approved by someone other than whoever raised it, and quotations can be sealed until the tender closes.', before: [{ click: 'Requisitions', wait: 1500 }] },
      { path: '/desk/procurement', en: 'Supplier contracts, payables and performance', bn: 'সরবরাহকারীর চুক্তি, দেনা ও পারফরম্যান্স', say: 'Contracts cap prices, payables show what is owed, and supplier performance tracks fill rate and on-time delivery.', before: [{ click: 'Supplier performance', wait: 1500 }] },
    ],
  },
  {
    id: '15-finance', who: 'accountant', tag: 'Accounts', kicker: 'Accounting & finance',
    title: 'Accounts and finance', titleBn: 'হিসাব ও অর্থ', login: '01720000008',
    say: 'Accounts and finance.',
    steps: [
      { path: '/admin/ledger', en: 'General ledger: balanced journals, reversals, period close', bn: 'জেনারেল লেজার: ব্যালান্সড জার্নাল, রিভার্সাল, পিরিয়ড ক্লোজ', say: 'A full general ledger: journals that must balance, never edited but reversed, and periods that close.' },
      { path: '/admin/ledger', en: 'Trial balance and financial statements', bn: 'ট্রায়াল ব্যালান্স ও আর্থিক বিবরণী', say: 'The trial balance, income statement and balance sheet come straight from the books.', before: [{ click: 'Statements', wait: 1800 }] },
      { path: '/admin/ledger', en: 'Budgets, cost centres and bank reconciliation', bn: 'বাজেট, কস্ট সেন্টার ও ব্যাংক রিকনসিলিয়েশন', say: 'Budgets against actuals, profit by cost centre, and bank statements reconciled line by line.', before: [{ click: 'Bank', wait: 1800 }] },
      { path: '/admin/ledger', en: 'Receivables aged from billing', bn: 'বিলিং থেকে বকেয়া পাওনার হিসাব', say: 'Receivables are aged straight from billing.', before: [{ click: 'Receivables', wait: 1800 }] },
    ],
  },
  {
    id: '16-hr', who: 'hr', tag: 'HR & payroll', kicker: 'Human resources & payroll',
    title: 'People and payroll', titleBn: 'কর্মী ও বেতন', login: '01720000009',
    say: 'Human resources and payroll.',
    steps: [
      { path: '/admin/hr', en: 'Employees, attendance and leave', bn: 'কর্মী, হাজিরা ও ছুটি', say: 'Employees, attendance and leave, with yearly allowances.' },
      { path: '/admin/hr', en: 'Payroll: approved runs, payslips, bank transfer file', bn: 'বেতন: অনুমোদিত রান, পে-স্লিপ, ব্যাংক ফাইল', say: 'Payroll runs are approved, produce payslips and a bank transfer file, and post to the ledger.', before: [{ click: 'Payroll', wait: 1800 }] },
      { path: '/admin/hr', en: 'Income tax, loans and advances, gratuity', bn: 'আয়কর, ঋণ ও অগ্রিম, গ্র্যাচুইটি', say: 'Income tax is withheld with a yearly certificate. Staff loans are repaid through payroll, and gratuity accrues until settlement.', before: [{ click: 'Loans', wait: 1800 }] },
      { path: '/admin/hr', en: 'Shift rosters', bn: 'শিফট রোস্টার', say: 'And rosters plan every shift.', before: [{ click: 'Roster', wait: 1800 }] },
    ],
  },
  {
    id: '17-facility', who: 'engineer', tag: 'Equipment & facility', kicker: 'Equipment & facility operations',
    title: 'Equipment and facilities', titleBn: 'যন্ত্রপাতি ও স্থাপনা', login: '01720000010',
    say: 'Equipment and facilities.',
    steps: [
      { path: '/desk/equipment', en: 'Service due: every machine on its maintenance schedule', bn: 'সার্ভিস বাকি: প্রতিটি যন্ত্রের রক্ষণাবেক্ষণ সূচি', say: 'Every machine has a service schedule. Due and overdue ones show first.' },
      { path: '/desk/equipment', en: 'Faults, repairs and spare parts from stock', bn: 'ত্রুটি, মেরামত ও স্টক থেকে যন্ত্রাংশ', say: 'Faults are reported by anyone, and repairs use spare parts drawn from stock.', before: [{ click: 'Equipment', exact: true, wait: 1500 }] },
      { path: '/desk/equipment', en: 'Maintenance contracts and facility work orders', bn: 'রক্ষণাবেক্ষণ চুক্তি ও কাজের আদেশ', say: 'Maintenance contracts and facility work orders, from a leaking tap to a generator, are tracked to completion.', before: [{ click: 'Work orders', wait: 1500 }] },
    ],
  },
  {
    id: '18-quality', who: 'quality', tag: 'Quality & safety', kicker: 'Quality, incidents & audit',
    title: 'Quality and patient safety', titleBn: 'মান ও রোগীর নিরাপত্তা', login: '01720000013',
    say: 'Quality and patient safety.',
    steps: [
      { path: '/admin/incidents', en: 'Incidents reported by anyone, reviewed by quality', bn: 'যে কেউ ঘটনা জানাতে পারেন; মান বিভাগ পর্যালোচনা করে', say: 'Any member of staff can report an incident. The quality team reviews each one and records what was done.', before: [{ click: 'Review', wait: 1500 }] },
    ],
  },
  {
    id: '19-myhr', who: 'nurse', tag: 'Staff self-service', kicker: 'For every member of staff',
    title: 'Staff self-service', titleBn: 'কর্মীদের নিজস্ব সেবা', login: 'any staff login',
    say: 'Every member of staff also has their own page.',
    steps: [
      { path: '/desk/my-hr', en: 'My leave, payslips, loans, shifts and tax certificate', bn: 'আমার ছুটি, পে-স্লিপ, ঋণ, শিফট ও কর সনদ', say: 'Each person requests leave, downloads payslips and their tax certificate, and sees their loans and shifts.' },
    ],
  },
  {
    id: '20-patient', who: 'patient', tag: 'Patient', kicker: 'Role 7 of 7 · Patient',
    title: 'The patient\'s app', titleBn: 'রোগীর অ্যাপ', login: '01710000005',
    say: 'Finally, the patient.',
    steps: [
      { path: '/patient/desktop', en: 'Medicines today, prescriptions, reports and care plan', bn: 'আজকের ওষুধ, প্রেসক্রিপশন, রিপোর্ট ও কেয়ার প্ল্যান', say: 'Patients see today\'s medicines with reminders, every prescription, their reports and their care plan.' },
      { path: '/patient/desktop', en: 'Book and reschedule, vitals, refills, vaccines', bn: 'বুকিং ও সময় পরিবর্তন, ভাইটালস, রিফিল, টিকা', say: 'They book or reschedule appointments, record blood pressure and sugar, request refills and track vaccines.', during: [{ scroll: 700, wait: 1600 }, { scroll: 700, wait: 1600 }] },
    ],
  },
  {
    id: '21-mobile', who: 'patient', tag: 'Patient app', kicker: 'Mobile app & Android',
    title: 'In the patient\'s pocket', titleBn: 'রোগীর হাতের মুঠোয়', mobile: true,
    say: 'On the phone, the same record goes everywhere with the patient.',
    steps: [
      { path: '/patient', en: 'Installable app, in Bangla or English', bn: 'ইনস্টলযোগ্য অ্যাপ, বাংলা বা ইংরেজিতে', say: 'The patient app installs on any phone and works in Bangla or English. There is also a native Android app for patients and staff.', during: [{ scroll: 600, wait: 1600 }, { scroll: 600, wait: 1600 }] },
    ],
  },
  {
    id: '22-close', who: 'platform', tag: 'MyDocBD', kicker: 'Built to be trusted',
    title: 'Secure, tested, ready', titleBn: 'নিরাপদ, পরীক্ষিত, প্রস্তুত',
    say: 'Behind every screen is a platform built to be trusted.',
    steps: [
      { path: '/backend/api-map', en: '643 API endpoints; all 452 that touch clinic data proven isolated', bn: '৬৪৩টি এপিআই; ক্লিনিকের তথ্য ছোঁয় এমন ৪৫২টিই বিচ্ছিন্ন প্রমাণিত', say: 'Six hundred and forty-three endpoints. Every one of the four hundred and fifty-two that touch a clinic\'s data is proven by automated tests to keep that data to the clinic. More than eight hundred automated tests run against the system, and fifty-six integrity checks confirm that money, stock and records add up.' },
      { path: '/', en: 'MyDocBD: one record, connected across every role of care', bn: 'মাইডকবিডি: সেবার প্রতিটি ধাপে যুক্ত একটি রেকর্ড', say: 'MyDocBD. One patient record, connected across every role of care. Thank you for watching.' },
    ],
  },
];
