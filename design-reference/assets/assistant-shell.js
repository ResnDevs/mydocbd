/* Assistant Portal shell: sidebar + topbar. Mirrors doctor shell with reception nav. */
const A_ICON = {
  dashboard: '<path d="M3 13h8V3H3zM13 21h8V3h-8zM3 21h8v-6H3z"/>',
  register: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M19 8v6M22 11h-6"/>',
  queue: '<path d="M8 6h13M8 12h13M8 18h13"/><circle cx="3.5" cy="6" r="1.5"/><circle cx="3.5" cy="12" r="1.5"/><circle cx="3.5" cy="18" r="1.5"/>',
  appts: '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>',
  upload: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M17 8l-5-5-5 5M12 3v12"/>',
  patients: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/>',
  billing: '<rect x="2" y="5" width="20" height="14" rx="2"/><path d="M2 10h20"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1Z"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/>',
  bell: '<path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.7 21a2 2 0 0 1-3.4 0"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  help: '<circle cx="12" cy="12" r="9"/><path d="M9.1 9a3 3 0 0 1 5.8 1c0 2-3 3-3 3"/><path d="M12 17h.01"/>',
  chevron: '<path d="m9 18 6-6-6-6"/>',
};
function asvg(p, cls) { return `<svg class="${cls||''}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round">${p}</svg>`; }

const A_NAV = [
  { sec: 'Reception' },
  { id: 'dashboard', label: 'Dashboard', icon: 'dashboard', href: 'assistant.html' },
  { id: 'register', label: 'Register Patient', icon: 'register', href: 'assistant-register.html' },
  { id: 'queue', label: 'Queue', icon: 'queue', href: 'assistant-queue.html', badge: '7' },
  { id: 'appointments', label: 'Appointments', icon: 'appts', href: 'assistant-appointments.html', badge: '3' },
  { sec: 'Records' },
  { id: 'upload', label: 'Upload Reports', icon: 'upload', href: 'assistant-upload.html' },
  { id: 'patients', label: 'Patient Directory', icon: 'patients', href: 'assistant-patients.html' },
  { id: 'billing', label: 'Billing', icon: 'billing', href: 'assistant-billing.html' },
  { sec: 'Account' },
  { id: 'settings', label: 'Settings', icon: 'settings', href: 'assistant-settings.html' },
  { id: 'help', label: 'Help & FAQ', icon: 'help', href: 'faq.html' },
  { sec: 'Switch portal' },
  { id: 'home', label: 'All portals', icon: 'dashboard', href: 'index.html' },
];

function aRenderSidebar() {
  const active = document.body.dataset.page;
  const sb = document.getElementById('sidebar');
  if (!sb) return;
  let nav = '';
  for (const item of A_NAV) {
    if (item.sec) { nav += `<div class="sb-section">${item.sec}</div>`; continue; }
    const is = item.id === active ? ' active' : '';
    const badge = item.badge ? `<span class="sb-badge">${item.badge}</span>` : '';
    nav += `<a class="sb-link${is}" href="${item.href}">${asvg(A_ICON[item.icon])}<span>${item.label}</span>${badge}</a>`;
  }
  sb.innerHTML = `
    <div class="sb-brand">
      <div class="sb-logo" style="background:linear-gradient(135deg,#A6CCC1,#3F7A68)">C</div>
      <div>
        <div class="sb-brand-name">Connected Care</div>
        <div class="sb-brand-sub">Assistant Portal</div>
      </div>
    </div>
    <nav class="sb-nav">${nav}</nav>
    <div class="sb-foot">
      <a class="sb-doc" href="assistant.html">
        <div class="sb-avatar avatar-init" style="background:linear-gradient(135deg,#A6CCC1,#3F7A68)">NA</div>
        <div style="min-width:0">
          <div class="sb-doc-name">Nusrat Ara</div>
          <div class="sb-doc-role">Reception · Dr. Ahmed</div>
        </div>
      </a>
    </div>`;
}

function aRenderTopbar() {
  const tb = document.getElementById('topbar');
  if (!tb) return;
  const title = tb.dataset.title || '';
  const crumbHtml = tb.dataset.crumb
    ? tb.dataset.crumb.split('>').map((s, i, a) => i === a.length - 1 ? `<b>${s.trim()}</b>` : `${s.trim()}`).join(' › ')
    : `<b>${title}</b>`;
  tb.innerHTML = `
    <div class="crumb"><span style="opacity:.6">Assistant Portal</span> <span style="opacity:.4">›</span> ${crumbHtml}</div>
    <label class="searchbar" id="globalSearch">
      ${asvg(A_ICON.search)}
      <input placeholder="Search patient by name, phone or ID…" />
      <kbd>/</kbd>
    </label>
    <div class="top-actions">
      <a class="btn btn-primary btn-sm" href="assistant-register.html">${asvg(A_ICON.plus)} Register Patient</a>
      <a class="icon-btn" href="faq.html" title="Help & FAQ">${asvg(A_ICON.help)}</a>
      <button class="icon-btn" id="notifBtn" title="Notifications"><span class="dot"></span>${asvg(A_ICON.bell)}</button>
      <div id="profileMount"></div>
    </div>`;
  tb.querySelectorAll('.searchbar > svg').forEach(s => { s.style.width='18px'; s.style.height='18px'; });
  if (window.mountProfileMenu) mountProfileMenu('profileMount', { name:'Nusrat Ara', email:'nusrat.ara@clinic.bd', grad:'linear-gradient(135deg,#A6CCC1,#3F7A68)' }, [
    { icon:'profile', label:'Profile', href:'assistant-settings.html' },
    { icon:'settings', label:'Settings', href:'assistant-settings.html' },
    { icon:'billing', label:'Billing', href:'assistant-billing.html' },
    { sep:true },
    { icon:'logout', label:'Log out', href:'login.html', danger:true },
  ]);
}

const A_NOTIFS = [
  { cat:'appt', text:'<b>3 appointment requests</b> awaiting confirmation', meta:'Today · from patient app', unread:true, href:'assistant-appointments.html' },
  { cat:'queue', text:'<b>Tanvir Hasan</b> has arrived for his 10:00 visit', meta:'5 min ago · check in', unread:true, href:'assistant-queue.html' },
  { cat:'report', text:'Reminder: upload ECG for Md. Shahidul Islam', meta:'Token A-12 · in consultation', unread:true, href:'assistant-upload.html' },
  { cat:'billing', text:'2 invoices still pending payment', meta:'Today · ৳2,200', unread:false, href:'assistant-billing.html' },
];
function aInitNotifs(){
  if (window.mountNotifs) { mountNotifs(document.getElementById('notifBtn'), A_NOTIFS); return; }
  const s = document.createElement('script'); s.src = 'assets/notifications.js';
  s.onload = () => mountNotifs(document.getElementById('notifBtn'), A_NOTIFS);
  document.head.appendChild(s);
}

aRenderSidebar();
aRenderTopbar();
aInitNotifs();
const A_SEARCH = {
  patients: [
    { n:'Md. Shahidul Islam', sub:'52y M · P-1042 · token A-12', href:'patient-history.html', av:['#8CB9F3','#252B60'] },
    { n:'Rokeya Begum', sub:'61y F · P-0987', href:'patient-history.html', av:['#E6C3CC','#8a3556'] },
    { n:'Tanvir Hasan', sub:'34y M · P-1101 · arrived', href:'assistant-queue.html', av:['#A6CCC1','#3F7A68'] },
    { n:'Farhana Yasmin', sub:'41y F · new patient', href:'assistant-register.html', av:['#E6C3CC','#8a3556'] },
  ],
  pages: [
    { t:'Dashboard', m:'Today\'s desk overview', href:'assistant.html' },
    { t:'Register Patient', m:'Search-or-create', href:'assistant-register.html' },
    { t:'Queue Management', m:'Check-in & tokens', href:'assistant-queue.html' },
    { t:'Appointment Requests', m:'Confirm or decline', href:'assistant-appointments.html' },
    { t:'Upload Reports', m:'Attach lab & imaging', href:'assistant-upload.html' },
    { t:'Patient Directory', m:'Look up any patient', href:'assistant-patients.html' },
    { t:'Billing', m:'Collect fees & receipts', href:'assistant-billing.html' },
    { t:'Settings', m:'Desk preferences', href:'assistant-settings.html' },
  ],
};
(function(){ const go=()=>mountSearch(document.getElementById('globalSearch'),A_SEARCH); if(window.mountSearch)return go(); const s=document.createElement('script'); s.src='assets/search.js'; s.onload=go; document.head.appendChild(s); })();
window.A_ICON = A_ICON; window.asvgIcon = asvg;
