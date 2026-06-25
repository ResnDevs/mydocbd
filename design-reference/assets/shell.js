/* Shared Doctor Portal shell: sidebar + topbar. Usage:
   <div class="app">
     <aside class="sidebar" id="sidebar"></aside>
     <div class="main">
       <header class="topbar" id="topbar" data-title="Dashboard"></header>
       <main class="content"> ...page... </main>
     </div>
   </div>
   <script src="assets/shell.js"></script>
   Set <body data-page="dashboard"> to mark active nav. */

const ICON = {
  dashboard: '<path d="M3 13h8V3H3zM13 21h8V3h-8zM3 21h8v-6H3z"/>',
  queue: '<path d="M8 6h13M8 12h13M8 18h13"/><circle cx="3.5" cy="6" r="1.5"/><circle cx="3.5" cy="12" r="1.5"/><circle cx="3.5" cy="18" r="1.5"/>',
  patients: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/>',
  appts: '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>',
  rx: '<path d="M5 3v9a4 4 0 0 0 8 0V3H5zM5 8h8M14 14l6 6M20 14l-6 6"/>',
  drug: '<path d="M10.5 20.5 3.5 13.5a5 5 0 0 1 7-7l7 7a5 5 0 0 1-7 7Z"/><path d="m8.5 8.5 7 7"/>',
  analytics: '<path d="M3 3v18h18"/><path d="M7 15l3-4 3 2 4-6"/>',
  ai: '<path d="M12 2a3 3 0 0 1 3 3v1h1a3 3 0 0 1 3 3 3 3 0 0 1 0 6 3 3 0 0 1-3 3h-1v-2M9 6V5a3 3 0 0 1 3-3M9 6H8a3 3 0 0 0-3 3 3 3 0 0 0 0 6 3 3 0 0 0 3 3h1v-2"/><circle cx="9.5" cy="11" r="1"/><circle cx="14.5" cy="11" r="1"/>',
  followup: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  profile: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1Z"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/>',
  bell: '<path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.7 21a2 2 0 0 1-3.4 0"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  help: '<circle cx="12" cy="12" r="9"/><path d="M9.1 9a3 3 0 0 1 5.8 1c0 2-3 3-3 3"/><path d="M12 17h.01"/>',
  chevron: '<path d="m9 18 6-6-6-6"/>',
};
function svg(p, cls) { return `<svg class="${cls||''}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round">${p}</svg>`; }

const NAV = [
  { sec: 'Clinic' },
  { id: 'dashboard', label: 'Dashboard', icon: 'dashboard', href: 'dashboard.html' },
  { id: 'queue', label: 'Queue', icon: 'queue', href: 'queue.html', badge: '7' },
  { id: 'patients', label: 'Patients', icon: 'patients', href: 'patients.html' },
  { id: 'appointments', label: 'Appointments', icon: 'appts', href: 'appointments.html' },
  { sec: 'Care' },
  { id: 'prescription', label: 'Prescription', icon: 'rx', href: 'prescription.html' },
  { id: 'drug', label: 'Drug Search', icon: 'drug', href: 'drug-search.html' },
  { id: 'followup', label: 'Follow-up Center', icon: 'followup', href: 'follow-up.html', badge: '4' },
  { id: 'analytics', label: 'Analytics', icon: 'analytics', href: 'analytics.html' },
  { id: 'assistants', label: 'My Assistants', icon: 'patients', href: 'doctor-assistants.html' },
  { id: 'ai', label: 'AI Chat', icon: 'ai', href: 'doctor-ai.html' },
  { sec: 'Account' },
  { id: 'profile', label: 'Profile', icon: 'profile', href: 'profile.html' },
  { id: 'settings', label: 'Settings', icon: 'settings', href: 'doctor-settings.html' },
  { id: 'billing', label: 'Subscription', icon: 'rx', href: 'billing-doctor.html' },
  { id: 'help', label: 'Help & FAQ', icon: 'help', href: 'faq.html' },
  { sec: 'Switch portal' },
  { id: 'home', label: 'All portals', icon: 'dashboard', href: 'index.html' },
];

function renderSidebar() {
  const active = document.body.dataset.page;
  const sb = document.getElementById('sidebar');
  if (!sb) return;
  let nav = '';
  for (const item of NAV) {
    if (item.sec) { nav += `<div class="sb-section">${item.sec}</div>`; continue; }
    const is = item.id === active ? ' active' : '';
    const badge = item.badge ? `<span class="sb-badge">${item.badge}</span>` : '';
    nav += `<a class="sb-link${is}" href="${item.href}">${svg(ICON[item.icon])}<span>${item.label}</span>${badge}</a>`;
  }
  sb.innerHTML = `
    <div class="sb-brand">
      <div class="sb-logo">C</div>
      <div>
        <div class="sb-brand-name">Connected Care</div>
        <div class="sb-brand-sub">Doctor Portal</div>
      </div>
    </div>
    <nav class="sb-nav">${nav}</nav>
    <div class="sb-foot">
      <a class="sb-doc" href="dashboard.html">
        <div class="sb-avatar avatar-init" style="background:linear-gradient(135deg,#8CB9F3,#252B60)">RA</div>
        <div style="min-width:0">
          <div class="sb-doc-name">Dr. Rezaul Ahmed</div>
          <div class="sb-doc-role">Cardiology · BMDC ✓</div>
        </div>
      </a>
    </div>`;
}

function renderTopbar() {
  const tb = document.getElementById('topbar');
  if (!tb) return;
  const title = tb.dataset.title || '';
  const crumbHtml = tb.dataset.crumb
    ? tb.dataset.crumb.split('>').map((s, i, a) => i === a.length - 1 ? `<b>${s.trim()}</b>` : `${s.trim()} <span>${svg(ICON.chevron)}</span>`).join(' ')
    : `<b>${title}</b>`;
  tb.innerHTML = `
    <div class="crumb"><span style="opacity:.6">Doctor Portal</span> ${svg(ICON.chevron,'')} ${crumbHtml}</div>
    <label class="searchbar" id="globalSearch">
      ${svg(ICON.search)}
      <input placeholder="Search patient by name, phone, ID, token…" />
      <kbd>/</kbd>
    </label>
    <div class="top-actions">
      <a class="btn btn-primary btn-sm" href="prescription.html">${svg(ICON.plus)} New Prescription</a>
      <a class="icon-btn" href="faq.html" title="Help & FAQ">${svg(ICON.help)}</a>
      <button class="icon-btn" id="notifBtn" title="Notifications"><span class="dot"></span>${svg(ICON.bell)}</button>
      <div id="profileMount"></div>
    </div>`;
  // crude crumb chevrons styling
  tb.querySelectorAll('.crumb svg').forEach(s => { s.style.width='14px'; s.style.height='14px'; s.style.opacity='.5'; });
  if (window.mountProfileMenu) mountProfileMenu('profileMount', { name:'Dr. Rezaul Ahmed', email:'rezaul.ahmed@clinic.bd', grad:'linear-gradient(135deg,#8CB9F3,#252B60)' }, [
    { icon:'profile', label:'Profile', href:'profile.html' },
    { icon:'settings', label:'Settings', href:'doctor-settings.html' },
    { icon:'billing', label:'Subscription & Billing', href:'billing-doctor.html' },
    { sep:true },
    { icon:'logout', label:'Log out', href:'login.html', danger:true },
  ]);
}

const DOC_NOTIFS = [
  { cat:'report', text:'New <b>ECG + Troponin</b> uploaded for Md. Shahidul Islam', meta:'18 min ago · by reception', unread:true, href:'patient-history.html' },
  { cat:'appt', text:'<b>Shirin Sultana</b> requested an appointment', meta:'2 hours ago · 12:15 PM slot', unread:true, href:'appointments.html' },
  { cat:'followup', text:'<b>4 follow-ups</b> are overdue this week', meta:'Today · needs attention', unread:true, href:'follow-up.html' },
  { cat:'report', text:'Lipid Profile uploaded for Tanvir Hasan', meta:'1 hour ago', unread:false, href:'patient-history.html' },
  { cat:'system', text:'Your weekly patient summary is ready', meta:'Yesterday', unread:false, href:'analytics.html' },
];
function initNotifs(){
  if (window.mountNotifs) { mountNotifs(document.getElementById('notifBtn'), DOC_NOTIFS); return; }
  const s = document.createElement('script'); s.src = 'assets/notifications.js';
  s.onload = () => mountNotifs(document.getElementById('notifBtn'), DOC_NOTIFS);
  document.head.appendChild(s);
}

renderSidebar();
renderTopbar();
initNotifs();
const DOC_SEARCH = {
  patients: [
    { n:'Md. Shahidul Islam', sub:'52y M · P-1042 · Hypertension, T2DM', href:'patient-history.html', av:['#8CB9F3','#252B60'] },
    { n:'Rokeya Begum', sub:'61y F · P-0987 · Ischemic Heart Disease', href:'patient-history.html', av:['#E6C3CC','#8a3556'] },
    { n:'Tanvir Hasan', sub:'34y M · P-1101 · Dyslipidemia', href:'patient-history.html', av:['#A6CCC1','#3F7A68'] },
    { n:'Abdul Karim', sub:'68y M · P-0455 · Post-MI', href:'patient-history.html', av:['#EDD768','#C2410C'] },
    { n:'Nasrin Akter', sub:'29y F · P-1220 · Palpitation', href:'patient-history.html', av:['#EDD768','#8A7515'] },
    { n:'Momtaz Begum', sub:'57y F · P-0712 · Type 2 Diabetes', href:'patient-history.html', av:['#8CB9F3','#252B60'] },
  ],
  pages: [
    { t:'Dashboard', m:'Today\'s overview', href:'dashboard.html' },
    { t:'Live Queue', m:'Call & manage waiting patients', href:'queue.html' },
    { t:'All Patients', m:'Searchable patient list', href:'patients.html' },
    { t:'New Prescription', m:'Open the Rx builder', href:'prescription.html' },
    { t:'Appointments', m:'Week calendar & requests', href:'appointments.html' },
    { t:'Drug Search', m:'Bangladesh medicine database', href:'drug-search.html' },
    { t:'Follow-up Center', m:'Overdue & upcoming reviews', href:'follow-up.html' },
    { t:'Analytics', m:'Practice statistics', href:'analytics.html' },
    { t:'AI Assistant', m:'Clinical record lookups', href:'doctor-ai.html' },
    { t:'My Profile', m:'Credentials & schedule', href:'profile.html' },
    { t:'Settings', m:'Account & preferences', href:'doctor-settings.html' },
  ],
};
function initSearch(){
  const go = () => mountSearch(document.getElementById('globalSearch'), DOC_SEARCH);
  if (window.mountSearch) return go();
  const s = document.createElement('script'); s.src='assets/search.js'; s.onload = go; document.head.appendChild(s);
}
initSearch();
window.ICON = ICON; window.svgIcon = svg;
