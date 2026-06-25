/* Admin Portal shell: sidebar + topbar. */
const AD_ICON = {
  dashboard: '<path d="M3 13h8V3H3zM13 21h8V3h-8zM3 21h8v-6H3z"/>',
  doctors: '<path d="M5 3v9a4 4 0 0 0 8 0V3H5zM5 8h8M14 14l6 6M20 14l-6 6"/>',
  staff: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/>',
  chambers: '<path d="M3 21h18M5 21V7l8-4 8 4v14M9 9h.01M9 13h.01M9 17h.01M15 9h.01M15 13h.01M15 17h.01"/>',
  billing: '<rect x="2" y="5" width="20" height="14" rx="2"/><path d="M2 10h20M6 15h4"/>',
  analytics: '<path d="M3 3v18h18"/><path d="M7 15l3-4 3 2 4-6"/>',
  audit: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M9 13h6M9 17h4"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1Z"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/>',
  bell: '<path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.7 21a2 2 0 0 1-3.4 0"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  help: '<circle cx="12" cy="12" r="9"/><path d="M9.1 9a3 3 0 0 1 5.8 1c0 2-3 3-3 3"/><path d="M12 17h.01"/>',
};
function adsvg(p, cls) { return `<svg class="${cls||''}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round">${p}</svg>`; }

const AD_NAV = [
  { sec: 'Overview' },
  { id: 'dashboard', label: 'Dashboard', icon: 'dashboard', href: 'admin.html' },
  { id: 'analytics', label: 'Analytics', icon: 'analytics', href: 'admin-analytics.html' },
  { id: 'billing', label: 'Billing & Revenue', icon: 'billing', href: 'admin-billing.html' },
  { sec: 'Manage' },
  { id: 'doctors', label: 'Doctors', icon: 'doctors', href: 'admin-doctors.html', badge: '6' },
  { id: 'staff', label: 'Staff & Roles', icon: 'staff', href: 'admin-staff.html' },
  { id: 'chambers', label: 'Chambers', icon: 'chambers', href: 'admin-chambers.html' },
  { sec: 'System' },
  { id: 'audit', label: 'Audit Log', icon: 'audit', href: 'admin-audit.html' },
  { id: 'settings', label: 'Settings', icon: 'settings', href: 'admin-settings.html' },
  { id: 'help', label: 'Help & FAQ', icon: 'help', href: 'faq.html' },
];

function adRenderSidebar() {
  const active = document.body.dataset.page;
  const sb = document.getElementById('sidebar');
  if (!sb) return;
  let nav = '';
  for (const item of AD_NAV) {
    if (item.sec) { nav += `<div class="sb-section">${item.sec}</div>`; continue; }
    const is = item.id === active ? ' active' : '';
    const badge = item.badge ? `<span class="sb-badge">${item.badge}</span>` : '';
    nav += `<a class="sb-link${is}" href="${item.href}">${adsvg(AD_ICON[item.icon])}<span>${item.label}</span>${badge}</a>`;
  }
  sb.innerHTML = `
    <div class="sb-brand">
      <div class="sb-logo" style="background:linear-gradient(135deg,#EDD768,#C9AE2E)">C</div>
      <div>
        <div class="sb-brand-name">Connected Care</div>
        <div class="sb-brand-sub">Admin Console</div>
      </div>
    </div>
    <nav class="sb-nav">${nav}</nav>
    <div class="sb-foot">
      <a class="sb-doc" href="admin.html">
        <div class="sb-avatar avatar-init" style="background:linear-gradient(135deg,#EDD768,#8A7515)">MR</div>
        <div style="min-width:0">
          <div class="sb-doc-name">Mahfuz Rahman</div>
          <div class="sb-doc-role">Clinic Administrator</div>
        </div>
      </a>
    </div>`;
}
function adRenderTopbar() {
  const tb = document.getElementById('topbar');
  if (!tb) return;
  const title = tb.dataset.title || '';
  const crumbHtml = tb.dataset.crumb ? tb.dataset.crumb : `<b>${title}</b>`;
  tb.innerHTML = `
    <div class="crumb"><span style="opacity:.6">Admin Console</span> <span style="opacity:.4">›</span> <b>${title}</b></div>
    <label class="searchbar" id="globalSearch">${adsvg(AD_ICON.search)}<input placeholder="Search doctors, staff, chambers…" /><kbd>/</kbd></label>
    <div class="top-actions">
      <a class="btn btn-primary btn-sm" href="admin-doctors.html">${adsvg(AD_ICON.plus)} Add Doctor</a>
      <a class="icon-btn" href="faq.html" title="Help & FAQ">${adsvg(AD_ICON.help)}</a>
      <button class="icon-btn" id="notifBtn" title="Notifications"><span class="dot"></span>${adsvg(AD_ICON.bell)}</button>
      <div id="profileMount"></div>
    </div>`;
  tb.querySelectorAll('.searchbar > svg').forEach(s => { s.style.width='18px'; s.style.height='18px'; });
  if (window.mountProfileMenu) mountProfileMenu('profileMount', { name:'Mahfuz Rahman', email:'mahfuz.rahman@clinic.bd', grad:'linear-gradient(135deg,#EDD768,#8A7515)' }, [
    { icon:'profile', label:'Profile', href:'admin-settings.html' },
    { icon:'settings', label:'Settings', href:'admin-settings.html' },
    { icon:'billing', label:'Subscription & Billing', href:'admin-billing.html' },
    { sep:true },
    { icon:'logout', label:'Log out', href:'login.html', danger:true },
  ]);
}
adRenderSidebar();
adRenderTopbar();
const AD_NOTIFS = [
  { cat:'staff', text:'<b>Dr. Farzana Kabir</b> accepted her invite', meta:'Today · Agrabad branch', unread:true, href:'admin-doctors.html' },
  { cat:'security', text:'Failed login attempt blocked', meta:'Yesterday 21:03 · IP 45.66.x', unread:true, href:'admin-audit.html' },
  { cat:'billing', text:'Monthly revenue crossed <b>৳40L</b>', meta:'This month · ▲ 9%', unread:true, href:'admin-billing.html' },
  { cat:'staff', text:'Dr. Sadia Karim logged in from a new device', meta:'Yesterday', unread:false, href:'admin-audit.html' },
];
(function(){
  function go(){ mountNotifs(document.getElementById('notifBtn'), AD_NOTIFS); }
  if (window.mountNotifs) return go();
  const s = document.createElement('script'); s.src = 'assets/notifications.js'; s.onload = go; document.head.appendChild(s);
})();

const AD_SEARCH = {
  patients: [
    { n:'Dr. Rezaul Ahmed', sub:'Cardiology · Dhanmondi · 486 patients', href:'admin-doctors.html', av:['#8CB9F3','#252B60'] },
    { n:'Dr. Sadia Karim', sub:'Endocrinology · Dhanmondi', href:'admin-doctors.html', av:['#A6CCC1','#3F7A68'] },
    { n:'Dr. Mahbub Hasan', sub:'Internal Medicine · Uttara', href:'admin-doctors.html', av:['#E6C3CC','#8a3556'] },
    { n:'Nusrat Ara', sub:'Assistant · Dhanmondi', href:'admin-staff.html', av:['#EDD768','#8A7515'] },
  ],
  pages: [
    { t:'Clinic Dashboard', m:'Group-wide overview', href:'admin.html' },
    { t:'Clinic Analytics', m:'Patient volume & diagnoses', href:'admin-analytics.html' },
    { t:'Billing & Revenue', m:'Collections across branches', href:'admin-billing.html' },
    { t:'Doctors', m:'Manage doctors & permissions', href:'admin-doctors.html' },
    { t:'Staff & Roles', m:'Access control', href:'admin-staff.html' },
    { t:'Chambers', m:'Branches & hours', href:'admin-chambers.html' },
    { t:'Audit Log', m:'Security & activity trail', href:'admin-audit.html' },
    { t:'Settings', m:'Clinic configuration', href:'admin-settings.html' },
  ],
};
(function(){ const go=()=>mountSearch(document.getElementById('globalSearch'),AD_SEARCH); if(window.mountSearch)return go(); const s=document.createElement('script'); s.src='assets/search.js'; s.onload=go; document.head.appendChild(s); })();
