/* Patient portal — rendering + interaction */
const PI = {
  home:'<path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V21h14V9.5"/><path d="M9.5 21v-6h5v6"/>',
  pill:'<path d="M10.5 20.5 3.5 13.5a5 5 0 0 1 7-7l7 7a5 5 0 0 1-7 7Z"/><path d="m8.5 8.5 7 7"/>',
  history:'<path d="M3 3v5h5"/><path d="M3.05 13A9 9 0 1 0 6 5.3L3 8"/><path d="M12 7v5l3 2"/>',
  appt:'<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>',
  profile:'<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
  bell:'<path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.7 21a2 2 0 0 1-3.4 0"/>',
  plus:'<path d="M12 5v14M5 12h14"/>',
  scan:'<path d="M3 7V5a2 2 0 0 1 2-2h2M17 3h2a2 2 0 0 1 2 2v2M21 17v2a2 2 0 0 1-2 2h-2M7 21H5a2 2 0 0 1-2-2v-2M7 12h10"/>',
  ai:'<path d="M12 2a3 3 0 0 1 3 3v1h1a3 3 0 0 1 3 3 3 3 0 0 1 0 6 3 3 0 0 1-3 3h-1v-2M9 6V5a3 3 0 0 1 3-3M9 6H8a3 3 0 0 0-3 3 3 3 0 0 0 0 6 3 3 0 0 0 3 3h1v-2"/><circle cx="9.5" cy="11" r="1"/><circle cx="14.5" cy="11" r="1"/>',
  report:'<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M9 13h6M9 17h4"/>',
  rx:'<path d="M5 3v9a4 4 0 0 0 8 0V3H5zM5 8h8M14 14l6 6M20 14l-6 6"/>',
  followup:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  drug:'<path d="M10.5 20.5 3.5 13.5a5 5 0 0 1 7-7l7 7a5 5 0 0 1-7 7Z"/><path d="m8.5 8.5 7 7"/>',
  check:'<path d="M20 6 9 17l-5-5"/>',
  chev:'<path d="m9 18 6-6-6-6"/>',
  sun:'<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  noon:'<circle cx="12" cy="12" r="4"/><path d="M12 3v1M12 20v1M3 12h1M20 12h1"/>',
  moon:'<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8Z"/>',
  loc:'<path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="3"/>',
  phone:'<path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2 4.2 2 2 0 0 1 4 2h3a2 2 0 0 1 2 1.7c.1 1 .4 1.9.7 2.8a2 2 0 0 1-.4 2.1L8 9.9a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.8.7A2 2 0 0 1 22 16.9Z"/>',
  x:'<path d="M18 6 6 18M6 6l12 12"/>',
  send:'<path d="m22 2-7 20-4-9-9-4Z"/><path d="M22 2 11 13"/>',
  family:'<circle cx="9" cy="7" r="3"/><path d="M3 20a6 6 0 0 1 12 0"/><circle cx="17" cy="9" r="2.5"/><path d="M15.5 14.5A5 5 0 0 1 22 19"/>',
  shield:'<path d="M12 2 4 5v6c0 5 3.4 8.5 8 10 4.6-1.5 8-5 8-10V5z"/><path d="M9 12l2 2 4-4"/>',
  globe:'<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a15 15 0 0 1 0 18 15 15 0 0 1 0-18Z"/>',
  camera:'<path d="M14.5 4h-5L8 6H4a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-4z"/><circle cx="12" cy="13" r="4"/>',
  upload:'<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M17 8l-5-5-5 5M12 3v12"/>',
  info:'<circle cx="12" cy="12" r="9"/><path d="M12 16v-4M12 8h.01"/>',
  edit:'<path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>',
  heart:'<path d="M19 14c1.5-1.5 3-3.4 3-5.5A4.5 4.5 0 0 0 12 6 4.5 4.5 0 0 0 2 8.5c0 2.1 1.5 4 3 5.5l7 7Z"/>',
  alert:'<path d="M12 9v4M12 17h.01M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z"/>',
  bag:'<path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z"/><path d="M3 6h18M16 10a4 4 0 0 1-8 0"/>',
};
function ic(p, w){ return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"${w?` style="width:${w}px;height:${w}px"`:''}>${p}</svg>`; }

let screen = 'home';
let taken = {}; // medicine taken state

/* ---------- status bar ---------- */
function renderStatus(dark){
  const sb = document.getElementById('statusbar');
  sb.className = 'statusbar' + (dark ? ' on-dark' : '');
  sb.innerHTML = `<span class="time">9:41</span>
    <span class="icons">
      <svg viewBox="0 0 24 24" fill="currentColor" stroke="none"><path d="M2 17h2v3H2zM6 13h2v7H6zM10 9h2v11h-2zM14 5h2v15h-2zM18 2h2v18h-2z" opacity=".95"/></svg>
      <svg viewBox="0 0 24 24" fill="currentColor" stroke="none"><path d="M12 4C7 4 3 7 1 10l11 11L23 10c-2-3-6-6-11-6z" opacity=".9"/></svg>
      <svg viewBox="0 0 26 24" fill="none" stroke="currentColor" stroke-width="1.6"><rect x="1" y="7" width="19" height="10" rx="2.5"/><rect x="3" y="9" width="13" height="6" rx="1" fill="currentColor" stroke="none"/><path d="M22 10v4" stroke-width="2.4"/></svg>
    </span>`;
}

/* ---------- language toggle ---------- */
function langToggle(dark){
  return `<div class="lang-toggle ${dark?'':'dark'}">
    <button class="${LANG==='en'?'on':''}" onclick="setLang('en')">EN</button>
    <button class="${LANG==='bn'?'on':''} bn" onclick="setLang('bn')">বাং</button>
  </div>`;
}
function setLang(l){ LANG=l; render(); }

/* ---------- bottom nav ---------- */
function renderNav(){
  const items = [
    ['home', PI.home, t('Home','হোম')],
    ['medicines', PI.pill, t('Medicines','ওষুধ')],
    ['__fab', null, ''],
    ['history', PI.history, t('History','ইতিহাস')],
    ['profile', PI.profile, t('Profile','প্রোফাইল')],
  ];
  document.getElementById('bottomnav').innerHTML = items.map(it=>{
    if(it[0]==='__fab') return `<div class="navfab"><button onclick="openActions()">${ic(PI.plus)}</button></div>`;
    return `<button class="navbtn ${screen===it[0]?'on':''}" onclick="go('${it[0]}')">${ic(it[1])}<span${LANG==='bn'?' class="bn"':''}>${it[2]}</span></button>`;
  }).join('');
}
function go(s){ screen=s; render(); document.getElementById('appbody').scrollTop=0; }

/* ---------- screens ---------- */
function screenHome(){
  return `
  <div class="apphead hero">
    <div class="greet-row">
      <div class="pav bn">${PATIENT.init}</div>
      <div class="greet-txt">
        <div class="hi"${LANG==='bn'?' class="hi bn"':''}>${t('Good morning','শুভ সকাল')}</div>
        <div class="nm ${LANG==='bn'?'bn':''}">${t(PATIENT.name, PATIENT.nameBn)}</div>
      </div>
      <button class="bell" onclick="openAlerts()"><span class="dot"></span>${ic(PI.bell)}</button>
    </div>
    <div style="margin-top:14px">${langToggle(true)}</div>
  </div>

  <div class="appt-hero">
    <div class="lbl ${LANG==='bn'?'bn':''}">${t('Upcoming appointment','আসন্ন অ্যাপয়েন্টমেন্ট')}</div>
    <div class="doc">Dr. Rezaul Ahmed</div>
    <div class="spec ${LANG==='bn'?'bn':''}">${t('Cardiology · Dhanmondi Chamber','হৃদরোগ · ধানমন্ডি চেম্বার')}</div>
    <div class="when">
      <span class="pill">${ic(PI.appt,15)} 12 Jun 2026</span>
      <span class="pill">${ic(PI.followup,15)} 12:00 PM</span>
    </div>
    <div class="actions">
      <button class="a1 ${LANG==='bn'?'bn':''}" onclick="go('appointments')">${t('View details','বিস্তারিত দেখুন')}</button>
      <button class="a2 ${LANG==='bn'?'bn':''}" onclick="toast(t('Reschedule requested','পুনঃনির্ধারণের অনুরোধ পাঠানো হয়েছে'))">${t('Reschedule','সময় পরিবর্তন')}</button>
    </div>
  </div>

  <div class="qgrid">
    ${qa(PI.appt,'var(--tint-blue)','#2563A8',t('Book','বুক করুন'),"go('appointments')")}
    ${qa(PI.scan,'var(--tint-pink)','#8a3556',t('Scan Rx','স্ক্যান'),"openScan()")}
    ${qa(PI.ai,'var(--tint-mint)','#3F7A68',t('Ask AI','এআই'),"openChat()")}
    ${qa(PI.report,'var(--tint-yellow)','#8A7515',t('Reports','রিপোর্ট'),"go('history')")}
  </div>

  <div class="section-h"><h3 class="${LANG==='bn'?'bn':''}">${t("Today's medicines",'আজকের ওষুধ')}</h3><a onclick="go('medicines')" class="${LANG==='bn'?'bn':''}">${t('See all','সব দেখুন')}</a></div>
  <div class="mcard">
    ${MEDS.slice(0,3).map((m,i)=>medRow(m,i)).join('')}
  </div>

  <div class="section-h"><h3 class="${LANG==='bn'?'bn':''}">${t('Latest prescription','সর্বশেষ প্রেসক্রিপশন')}</h3></div>
  <div class="mcard" style="display:flex;align-items:center;gap:13px" onclick="go('history')">
    <div class="med-pic" style="background:var(--tint-primary);color:var(--color-primary)">${ic(PI.rx,22)}</div>
    <div style="flex:1">
      <div class="med-name">Dr. Rezaul Ahmed</div>
      <div class="med-when ${LANG==='bn'?'bn':''}">${t('12 Mar 2026 · Hypertension, Diabetes','১২ মার্চ ২০২৬ · উচ্চ রক্তচাপ, ডায়াবেটিস')}</div>
    </div>
    <span style="color:var(--color-muted)">${ic(PI.chev,18)}</span>
  </div>
  <div style="height:8px"></div>`;
}
function qa(icon, bg, fg, label, onclick){
  return `<button class="qa" onclick="${onclick}"><div class="ic" style="background:${bg};color:${fg}">${ic(icon)}</div><div class="t ${LANG==='bn'?'bn':''}">${label}</div></button>`;
}
function medRow(m, i){
  const key = m.name+i;
  const isT = taken[key];
  return `<div class="med-row">
    <div class="med-pic" style="background:${m.color[0]};color:${m.color[1]}">${ic(PI.pill,22)}</div>
    <div class="med-info">
      <div class="med-name">${m.name} <span style="font-weight:500;color:var(--color-muted);font-size:13px">${m.gen.split(' ').slice(-1)}</span></div>
      <div class="med-when ${LANG==='bn'?'bn':''}">${t(m.whenEn, m.whenBn)}</div>
    </div>
    <button class="take-btn ${isT?'taken':''}" onclick="toggleTake('${key}', event)">${ic(PI.check,20)}</button>
  </div>`;
}
function toggleTake(key, e){ e.stopPropagation(); taken[key]=!taken[key]; if(taken[key]) toast(t('Marked as taken ✓','খাওয়া হয়েছে ✓')); render(); }

function screenMedicines(){
  const groups = [
    ['morning', PI.sun, ['var(--tint-yellow)','#8A7515'], t('Morning','সকাল')],
    ['noon', PI.noon, ['var(--tint-blue)','#2563A8'], t('Noon','দুপুর')],
    ['night', PI.moon, ['var(--tint-primary)','var(--color-primary)'], t('Night','রাত')],
  ];
  const takenCount = Object.values(taken).filter(Boolean).length;
  const total = MEDS.length;
  let html = `
  <div class="apphead"><div style="display:flex;align-items:center"><div style="flex:1"></div>${langToggle(false)}</div></div>
  <div class="pagetitle"><h1 class="${LANG==='bn'?'bn':''}">${t('My Medicines','আমার ওষুধ')}</h1><p class="${LANG==='bn'?'bn':''}">${t('Track your daily doses','প্রতিদিনের ডোজ ট্র্যাক করুন')}</p></div>
  <div class="mcard">
    <div class="adh">
      <svg viewBox="0 0 36 36"><circle cx="18" cy="18" r="15.9" fill="none" stroke="var(--color-surface)" stroke-width="3.5"/><circle cx="18" cy="18" r="15.9" fill="none" stroke="var(--color-success)" stroke-width="3.5" stroke-linecap="round" stroke-dasharray="${Math.round(takenCount/total*100)} 100" stroke-dashoffset="25" transform="rotate(-90 18 18)"/><text x="18" y="20" text-anchor="middle" font-size="9" font-weight="700" fill="var(--color-heading)" font-family="Inter">${takenCount}/${total}</text></svg>
      <div><div class="av ${LANG==='bn'?'bn':''}">${t("Today's adherence",'আজকের গ্রহণ')}</div><div class="at ${LANG==='bn'?'bn':''}">${takenCount===total?t('All doses taken — great job!','সব ডোজ নেওয়া হয়েছে — দারুণ!'):t(`${total-takenCount} dose(s) remaining`,`${total-takenCount}টি ডোজ বাকি`)}</div></div>
    </div>
  </div>`;
  groups.forEach(g=>{
    const list = MEDS.map((m,i)=>({m,i})).filter(x=>x.m.time===g[0]);
    if(!list.length) return;
    html += `<div class="dose-time"><div class="icn" style="background:${g[2][0]};color:${g[2][1]}">${ic(g[1],15)}</div><h4 class="${LANG==='bn'?'bn':''}">${g[3]}</h4><span class="cnt">${list.length}</span></div>
    <div class="mcard">${list.map(x=>medRow(x.m,x.i)).join('')}</div>`;
  });
  return html + '<div style="height:8px"></div>';
}

function screenHistory(){
  const filters = [['all',t('All','সব')],['rx',t('Prescriptions','প্রেসক্রিপশন')],['report',t('Reports','রিপোর্ট')],['appt',t('Visits','ভিজিট')],['scan',t('Scan Rx','স্ক্যান')]];
  const list = HISTORY.filter(h=>hfilter==='all'||h.cat===hfilter);
  return `
  <div class="apphead"><div style="display:flex;align-items:center"><div style="flex:1"></div>${langToggle(false)}</div></div>
  <div class="pagetitle"><h1 class="${LANG==='bn'?'bn':''}">${t('Health History','স্বাস্থ্য ইতিহাস')}</h1><p class="${LANG==='bn'?'bn':''}">${t('Your complete medical journey','আপনার সম্পূর্ণ চিকিৎসা যাত্রা')}</p></div>
  <div class="chipscroll">${filters.map(f=>`<button class="chip ${hfilter===f[0]?'active':''} ${LANG==='bn'?'bn':''}" onclick="setHFilter('${f[0]}')">${f[1]}</button>`).join('')}</div>
  <div class="mtl">${list.map(h=>`
    <div class="mtl-item">
      <div class="mtl-rail"><div class="mtl-dot" style="background:${h.color[0]};color:${h.color[1]}">${ic(PI[h.icon],18)}</div><div class="mtl-line"></div></div>
      <div class="mtl-body"><div class="mtl-card" onclick="toast(t('Opening record…','রেকর্ড খোলা হচ্ছে…'))">
        <div class="mtl-type ${LANG==='bn'?'bn':''}">${t(h.type,h.typeBn)}</div>
        <div class="mtl-title">${h.title}</div>
        <div class="mtl-desc ${LANG==='bn'?'bn':''}">${t(h.desc,h.descBn)}</div>
        <div class="mtl-date">${h.date}</div>
      </div></div>
    </div>`).join('')}</div>
  <div style="height:8px"></div>`;
}
let hfilter='all';
function setHFilter(f){ hfilter=f; render(); }

function screenAppointments(){
  return `
  <div class="apphead"><div style="display:flex;align-items:center"><div style="flex:1"></div>${langToggle(false)}</div></div>
  <div class="pagetitle"><h1 class="${LANG==='bn'?'bn':''}">${t('Appointments','অ্যাপয়েন্টমেন্ট')}</h1><p class="${LANG==='bn'?'bn':''}">${t('Book and manage your visits','ভিজিট বুক ও পরিচালনা করুন')}</p></div>

  <div class="section-h"><h3 class="${LANG==='bn'?'bn':''}">${t('Upcoming','আসন্ন')}</h3></div>
  <div class="mcard" style="border-left:4px solid var(--color-success)">
    <div style="display:flex;align-items:center;gap:12px">
      <div class="med-pic" style="background:var(--tint-success);color:#15803D">${ic(PI.appt,22)}</div>
      <div style="flex:1"><div class="med-name">Dr. Rezaul Ahmed</div><div class="med-when ${LANG==='bn'?'bn':''}">${t('12 Jun 2026 · 12:00 PM · Dhanmondi','১২ জুন ২০২৬ · দুপুর ১২টা · ধানমন্ডি')}</div></div>
      <span class="badge b-success"><i class="d"></i>${t('Confirmed','নিশ্চিত')}</span>
    </div>
  </div>

  <div class="section-h"><h3 class="${LANG==='bn'?'bn':''}">${t('Book a doctor','ডাক্তার বুক করুন')}</h3></div>
  ${DOCTORS.map((d,i)=>`<div class="mcard" style="padding:0"><div class="doc-card">
    <div class="dav avatar-init" style="background:linear-gradient(135deg,${d.color[0]},${d.color[1]})">${d.init}</div>
    <div style="flex:1">
      <div class="dn">${d.name}</div>
      <div class="ds ${LANG==='bn'?'bn':''}">${t(d.spec,d.specBn)}</div>
      <div class="dmeta"><span>${ic(PI.loc,13)} ${d.chamber}</span><span>${d.fee}</span></div>
    </div>
    <button class="btn btn-primary btn-sm ${LANG==='bn'?'bn':''}" onclick="openBook(${i})">${t('Book','বুক')}</button>
  </div></div>`).join('')}
  <div style="height:8px"></div>`;
}

function screenProfile(){
  const rows = [
    [PI.profile, t('Personal details','ব্যক্তিগত তথ্য'), `${PATIENT.age}y · ${PATIENT.sex} · ${PATIENT.blood}`],
    [PI.family, t('Family profiles','পরিবারের প্রোফাইল'), t('3 members','৩ জন সদস্য')],
    [PI.bell, t('Notifications','নোটিফিকেশন'), t('Medicine & appointment alerts','ওষুধ ও অ্যাপয়েন্টমেন্ট')],
    [PI.globe, t('Language','ভাষা'), t('English / বাংলা','ইংরেজি / বাংলা')],
    [PI.shield, t('Security','নিরাপত্তা'), t('PIN, trusted devices','পিন, ডিভাইস')],
  ];
  return `
  <div class="apphead hero" style="padding-bottom:26px">
    <div style="display:flex;align-items:center"><div style="flex:1"></div>${langToggle(true)}</div>
    <div style="display:flex;flex-direction:column;align-items:center;gap:8px;margin-top:8px">
      <div class="pav bn" style="width:74px;height:74px;font-size:30px">${PATIENT.init}</div>
      <div style="text-align:center"><div class="nm ${LANG==='bn'?'bn':''}" style="font-size:19px">${t(PATIENT.name,PATIENT.nameBn)}</div><div class="hi">${PATIENT.id} · ${PATIENT.phone}</div></div>
    </div>
  </div>
  <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:10px;padding:16px">
    ${pStat(PATIENT.blood, t('Blood','রক্ত'))}
    ${pStat('148/92', t('BP','রক্তচাপ'))}
    ${pStat('1', t('Allergy','অ্যালার্জি'))}
  </div>
  <div class="mcard" style="padding:0">${rows.map(r=>`
    <div class="prow" onclick="toast(t('Opening…','খোলা হচ্ছে…'))">
      <div class="pic">${ic(r[0],19)}</div>
      <div><div class="pl ${LANG==='bn'?'bn':''}">${r[1]}</div><div class="psub ${LANG==='bn'?'bn':''}">${r[2]}</div></div>
      <span class="chev">${ic(PI.chev,18)}</span>
    </div>`).join('')}</div>
  <div style="padding:0 16px 16px"><button class="btn btn-ghost ${LANG==='bn'?'bn':''}" style="width:100%" onclick="location.href='dashboard.html'">${t('Switch to Doctor Portal','ডাক্তার পোর্টালে যান')}</button></div>
  <div style="height:8px"></div>`;
}
function pStat(v, l){ return `<div class="mcard" style="margin:0;text-align:center;padding:13px 6px"><div style="font-size:20px;font-weight:700;color:var(--color-heading)">${v}</div><div class="psub ${LANG==='bn'?'bn':''}">${l}</div></div>`; }

/* ---------- sheets ---------- */
function openSheet(html){ document.getElementById('sheetContent').innerHTML=html; document.getElementById('sheet').classList.add('show'); document.getElementById('sheetBg').classList.add('show'); }
function closeSheet(){ document.getElementById('sheet').classList.remove('show'); document.getElementById('sheetBg').classList.remove('show'); }

function openActions(){
  const acts = [
    [PI.appt,'var(--tint-blue)','#2563A8',t('Book appointment','অ্যাপয়েন্টমেন্ট বুক'),"closeSheet();go('appointments')"],
    [PI.scan,'var(--tint-pink)','#8a3556',t('Scan / upload Rx','প্রেসক্রিপশন স্ক্যান'),"openScan()"],
    [PI.ai,'var(--tint-mint)','#3F7A68',t('Ask AI assistant','এআই সহকারীকে জিজ্ঞাসা'),"openChat()"],
    [PI.upload,'var(--tint-yellow)','#8A7515',t('Upload report','রিপোর্ট আপলোড'),"openScan()"],
    [PI.drug,'var(--tint-primary)','var(--color-primary)',t('Search medicine','ওষুধ খুঁজুন'),"toast(t('Drug search','ওষুধ অনুসন্ধান'))"],
  ];
  openSheet(`<div class="sheet-h"><h3 class="${LANG==='bn'?'bn':''}">${t('Quick actions','দ্রুত কাজ')}</h3><button class="x" onclick="closeSheet()">${ic(PI.x,17)}</button></div>
  <div class="sheet-body">${acts.map(a=>`<div class="prow" onclick="${a[4]}"><div class="pic" style="background:${a[1]};color:${a[2]}">${ic(a[0],19)}</div><div class="pl ${LANG==='bn'?'bn':''}">${a[3]}</div><span class="chev">${ic(PI.chev,18)}</span></div>`).join('')}</div>`);
}

function openChat(){
  const qa = AI_QA[LANG];
  openSheet(`
  <div class="sheet-h"><h3 class="${LANG==='bn'?'bn':''}">${t('AI Assistant','এআই সহকারী')}</h3><button class="x" onclick="closeSheet()">${ic(PI.x,17)}</button></div>
  <div class="chat-body" id="chatBody">
    <div class="bubble ai ${LANG==='bn'?'bn':''}">${t("Hi! I can explain your records, medicine timing, and appointments. I can't give medical advice — please ask your doctor for that. 😊","হাই! আমি আপনার রেকর্ড, ওষুধের সময় ও অ্যাপয়েন্টমেন্ট ব্যাখ্যা করতে পারি। চিকিৎসা পরামর্শের জন্য ডাক্তারের সাথে কথা বলুন। 😊")}</div>
  </div>
  <div class="chat-sugg" id="chatSugg">${qa.map((x,i)=>`<button class="${LANG==='bn'?'bn':''}" onclick="askAI(${i})">${x.q}</button>`).join('')}</div>
  <div class="ai-disclaimer ${LANG==='bn'?'bn':''}">${t('Answers come only from your own records. Not a substitute for medical advice.','উত্তরগুলো শুধু আপনার রেকর্ড থেকে। এটি চিকিৎসা পরামর্শের বিকল্প নয়।')}</div>
  <div class="chat-input"><input placeholder="${t('Type your question…','আপনার প্রশ্ন লিখুন…')}" onkeydown="if(event.key==='Enter')askFree(this)"><button onclick="askFree(this.previousElementSibling)">${ic(PI.send,19)}</button></div>`);
}
function askAI(i){
  const qa=AI_QA[LANG][i];
  const body=document.getElementById('chatBody');
  body.insertAdjacentHTML('beforeend',`<div class="bubble me ${LANG==='bn'?'bn':''}">${qa.q}</div>`);
  body.scrollTop=body.scrollHeight;
  askClaude(qa.q);
}
function askFree(inp){
  const v=inp.value.trim(); if(!v) return; inp.value='';
  const body=document.getElementById('chatBody');
  body.insertAdjacentHTML('beforeend',`<div class="bubble me ${LANG==='bn'?'bn':''}">${esc(v)}</div>`);
  body.scrollTop=body.scrollHeight;
  askClaude(v);
}
function esc(s){ return s.replace(/[&<>]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;'}[c])); }

// Patient record context — the ONLY source of truth the assistant may use
function recordContext(){
  const meds = MEDS.map(m=>`- ${m.name} (${m.gen}), ${m.time}, ${m.whenEn}`).join('\n');
  const hist = HISTORY.map(h=>`- ${h.date}: ${h.type} — ${h.title}. ${h.desc}`).join('\n');
  return `PATIENT RECORD (the only information you may use):
Name: ${PATIENT.name}, ${PATIENT.age}y ${PATIENT.sex}, blood group ${PATIENT.blood}.
Chronic conditions: Hypertension (6 yrs), Type 2 Diabetes (3 yrs).
Allergy: Penicillin.
Latest vitals (12 Mar 2026): BP 148/92, Pulse 82, BMI 27.4, HbA1c 7.8%.
Primary doctor: Dr. Rezaul Ahmed (Cardiology), Dhanmondi Chamber.
Next follow-up: 12 June 2026, 12:00 PM.
Doctor's advice: low-salt diet, home BP monitoring, 30-minute walk daily.

ACTIVE MEDICINES:
${meds}

HISTORY (newest first):
${hist}`;
}

function askClaude(question){
  const sugg=document.getElementById('chatSugg'); if(sugg) sugg.style.display='none';
  return askClaudeRun(question);
}
async function askClaudeRun(question){
  const body=document.getElementById('chatBody');
  const tid='t'+Date.now();
  body.insertAdjacentHTML('beforeend',`<div class="bubble ai typing" id="${tid}"><span></span><span></span><span></span></div>`);
  body.scrollTop=body.scrollHeight;
  const langRule = LANG==='bn'
    ? 'Reply ONLY in clear, natural Bangla (বাংলা). Medicine brand names may stay in English.'
    : 'Reply ONLY in English.';
  const prompt = `You are the in-app assistant of "Connected Care", a patient health app in Bangladesh. You are talking to the patient about THEIR OWN records below.

RULES (critical):
- Use ONLY the patient record provided. Never invent medicines, doses, dates, or results.
- You may explain, summarise and remind (medicine timing, appointments, what the doctor advised, what a past report said).
- NEVER give new medical advice, diagnoses, dose changes, or drug recommendations. For anything clinical, tell them to confirm with Dr. Rezaul Ahmed.
- If the answer is not in the record, say you don't have it and suggest they ask their doctor or the clinic.
- Be warm, brief (2-4 sentences), and clear. One emoji at most.
- ${langRule}

${recordContext()}

Patient's question: "${question}"`;
  let answer;
  try {
    answer = await window.claude.complete({ messages:[{role:'user',content:prompt}] });
  } catch(e){ answer = null; }
  document.getElementById(tid)?.remove();
  if(!answer || !answer.trim()){
    answer = t("I couldn't reach the assistant just now. For anything about your treatment, please confirm with Dr. Ahmed or the clinic.","এই মুহূর্তে সহকারীর সাথে সংযোগ করা যায়নি। চিকিৎসা সংক্রান্ত যেকোনো বিষয়ে ডা. আহমেদ বা ক্লিনিকের সাথে নিশ্চিত হোন।");
  }
  const src = t('From your own records','আপনার রেকর্ড থেকে');
  const formatted = esc(answer)
    .replace(/\*\*(.+?)\*\*/g,'<strong>$1</strong>')
    .replace(/^[\-\u2022]\s+(.*)$/gm,'<span style="display:block;padding-left:14px;text-indent:-9px">• $1</span>')
    .replace(/\n/g,'<br>');
  body.insertAdjacentHTML('beforeend',`<div class="bubble ai ${LANG==='bn'?'bn':''}">${formatted}<span class="src">${ic(PI.shield,11)} ${src}</span></div>`);
  body.scrollTop=body.scrollHeight;
}

function openScan(){
  openSheet(`
  <div class="sheet-h"><h3 class="${LANG==='bn'?'bn':''}">${t('Scan / upload prescription','প্রেসক্রিপশন স্ক্যান')}</h3><button class="x" onclick="closeSheet()">${ic(PI.x,17)}</button></div>
  <div class="sheet-body">
    <div class="scanbox"><div class="ic">${ic(PI.camera,30)}</div><h4 class="${LANG==='bn'?'bn':''}">${t('Take a photo','ছবি তুলুন')}</h4><p class="${LANG==='bn'?'bn':''}">${t('Capture your old prescription clearly','পুরোনো প্রেসক্রিপশন স্পষ্টভাবে তুলুন')}</p></div>
    <div style="display:flex;gap:10px;margin-bottom:14px">
      <button class="btn btn-primary ${LANG==='bn'?'bn':''}" style="flex:1" onclick="toast(t('Camera opening…','ক্যামেরা খুলছে…'))">${ic(PI.camera,17)} ${t('Camera','ক্যামেরা')}</button>
      <button class="btn btn-ghost ${LANG==='bn'?'bn':''}" style="flex:1" onclick="toast(t('Choose a file','ফাইল বেছে নিন'))">${ic(PI.upload,17)} ${t('Upload','আপলোড')}</button>
    </div>
    <div class="info-banner ${LANG==='bn'?'bn':''}">${ic(PI.info,17)} ${t('Scanned prescriptions are saved to your history only. They are marked unverified and never used as treatment advice.','স্ক্যান করা প্রেসক্রিপশন শুধু আপনার ইতিহাসে সংরক্ষিত হয়। এগুলো যাচাই-অযাচাইকৃত এবং কখনো চিকিৎসা পরামর্শ হিসেবে ব্যবহৃত হয় না।')}</div>
  </div>`);
}

function openBook(i){
  const d=DOCTORS[i];
  const slots=['10:00 AM','10:30 AM','11:00 AM','12:00 PM','5:00 PM','6:30 PM'];
  openSheet(`
  <div class="sheet-h"><h3 class="${LANG==='bn'?'bn':''}">${t('Book appointment','অ্যাপয়েন্টমেন্ট বুক')}</h3><button class="x" onclick="closeSheet()">${ic(PI.x,17)}</button></div>
  <div class="sheet-body">
    <div class="doc-card" style="padding:0 0 14px"><div class="dav avatar-init" style="background:linear-gradient(135deg,${d.color[0]},${d.color[1]})">${d.init}</div><div style="flex:1"><div class="dn">${d.name}</div><div class="ds ${LANG==='bn'?'bn':''}">${t(d.spec,d.specBn)} · ${d.fee}</div></div></div>
    <div class="pl ${LANG==='bn'?'bn':''}" style="margin-bottom:8px">${t('Select date','তারিখ নির্বাচন')}</div>
    <div class="chipscroll" style="padding:0 0 14px">${['Mon 02','Tue 03','Wed 04','Thu 05','Sat 07'].map((dt,j)=>`<button class="chip ${j===1?'active':''}" onclick="pick(this)">${dt}</button>`).join('')}</div>
    <div class="pl ${LANG==='bn'?'bn':''}" style="margin-bottom:8px">${t('Select time','সময় নির্বাচন')}</div>
    <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-bottom:16px">${slots.map((s,j)=>`<button class="chip" style="justify-content:center" onclick="pick(this)">${s}</button>`).join('')}</div>
    <div class="field" style="margin-bottom:16px"><label class="${LANG==='bn'?'bn':''}">${t('Reason for visit','ভিজিটের কারণ')}</label><textarea class="input" rows="2" placeholder="${t('e.g. BP follow-up, chest discomfort…','যেমন: রক্তচাপ ফলো-আপ…')}"></textarea></div>
    <button class="btn btn-primary btn-lg ${LANG==='bn'?'bn':''}" style="width:100%" onclick="confirmBook()">${t('Request appointment','অ্যাপয়েন্টমেন্ট অনুরোধ')}</button>
  </div>`);
}
function pick(el){ const sib=el.parentElement.querySelectorAll('.chip'); sib.forEach(x=>x.classList.remove('active')); el.classList.add('active'); }
function confirmBook(){ closeSheet(); toast(t('Request sent — pending doctor approval','অনুরোধ পাঠানো হয়েছে — ডাক্তারের অনুমোদনের অপেক্ষায়')); }

function openAlerts(){
  openSheet(`
  <div class="sheet-h"><h3 class="${LANG==='bn'?'bn':''}">${t('Alerts','অ্যালার্ট')}</h3><button class="x" onclick="closeSheet()">${ic(PI.x,17)}</button></div>
  <div class="sheet-body" style="padding-left:0;padding-right:0">${ALERTS.map(a=>`
    <div class="alert-row">
      <div class="alert-ic" style="background:${a.color[0]};color:${a.color[1]}">${ic(PI[a.ic],18)}</div>
      <div class="alert-txt"><div class="alert-t ${LANG==='bn'?'bn':''}">${t(a.t,a.tBn)}</div><div class="alert-d ${LANG==='bn'?'bn':''}">${t(a.d,a.dBn)}</div></div>
      <span class="alert-time">${a.time}</span>
    </div>`).join('')}</div>`);
}

/* ---------- toast ---------- */
function toast(msg){
  let el=document.getElementById('ptoast');
  if(!el){ el=document.createElement('div'); el.id='ptoast'; el.style.cssText='position:absolute;bottom:100px;left:50%;transform:translateX(-50%) translateY(12px);background:var(--color-primary-dark);color:#fff;padding:11px 18px;border-radius:12px;font-size:13px;font-weight:600;opacity:0;transition:.25s;z-index:30;max-width:80%;text-align:center;box-shadow:var(--shadow-modal)'; document.querySelector('.screen').appendChild(el); }
  el.className = LANG==='bn'?'bn':''; el.textContent=msg; requestAnimationFrame(()=>{ el.style.opacity='1'; el.style.transform='translateX(-50%) translateY(0)'; });
  clearTimeout(el._t); el._t=setTimeout(()=>{ el.style.opacity='0'; el.style.transform='translateX(-50%) translateY(12px)'; },2000);
}

/* ---------- main render ---------- */
function render(){
  const dark = (screen==='home'||screen==='profile');
  renderStatus(dark);
  const map = { home:screenHome, medicines:screenMedicines, history:screenHistory, appointments:screenAppointments, profile:screenProfile };
  document.getElementById('appbody').innerHTML = (map[screen]||screenHome)();
  renderNav();
}
render();
