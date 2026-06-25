/* Patient desktop portal — renderer. Reuses PATIENT, MEDS, HISTORY, DOCTORS, ALERTS, AI_QA, LANG, t() from patient-data.js */
const DI = {
  home:'<path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V21h14V9.5"/><path d="M9.5 21v-6h5v6"/>',
  pill:'<path d="M10.5 20.5 3.5 13.5a5 5 0 0 1 7-7l7 7a5 5 0 0 1-7 7Z"/><path d="m8.5 8.5 7 7"/>',
  history:'<path d="M3 3v5h5"/><path d="M3.05 13A9 9 0 1 0 6 5.3L3 8"/><path d="M12 7v5l3 2"/>',
  appt:'<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>',
  profile:'<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
  report:'<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M9 13h6M9 17h4"/>',
  rx:'<path d="M5 3v9a4 4 0 0 0 8 0V3H5zM5 8h8M14 14l6 6M20 14l-6 6"/>',
  scan:'<path d="M3 7V5a2 2 0 0 1 2-2h2M17 3h2a2 2 0 0 1 2 2v2M21 17v2a2 2 0 0 1-2 2h-2M7 21H5a2 2 0 0 1-2-2v-2M7 12h10"/>',
  ai:'<path d="M12 2a3 3 0 0 1 3 3v1h1a3 3 0 0 1 3 3 3 3 0 0 1 0 6 3 3 0 0 1-3 3h-1v-2M9 6V5a3 3 0 0 1 3-3M9 6H8a3 3 0 0 0-3 3 3 3 0 0 0 0 6 3 3 0 0 0 3 3h1v-2"/><circle cx="9.5" cy="11" r="1"/><circle cx="14.5" cy="11" r="1"/>',
  followup:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  bell:'<path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.7 21a2 2 0 0 1-3.4 0"/>',
  check:'<path d="M20 6 9 17l-5-5"/>',
  chev:'<path d="m9 18 6-6-6-6"/>',
  shield:'<path d="M12 2 4 5v6c0 5 3.4 8.5 8 10 4.6-1.5 8-5 8-10V5z"/><path d="M9 12l2 2 4-4"/>',
  send:'<path d="m22 2-7 20-4-9-9-4Z"/><path d="M22 2 11 13"/>',
  x:'<path d="M18 6 6 18M6 6l12 12"/>',
  phone:'<path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2 4.2 2 2 0 0 1 4 2h3a2 2 0 0 1 2 1.7c.1 1 .4 1.9.7 2.8a2 2 0 0 1-.4 2.1L8 9.9a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.8.7A2 2 0 0 1 22 16.9Z"/>',
  loc:'<path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="3"/>',
};
function di(p,w){ return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"${w?` style="width:${w}px;height:${w}px"`:''}>${p}</svg>`; }
let pscreen='home', taken={};
const bn = ()=> LANG==='bn' ? ' style="font-family:var(--font-bn)"' : '';

const NAV=[['home','home','Home','হোম'],['medicines','pill','Medicines','ওষুধ'],['history','history','History','ইতিহাস'],['appointments','appt','Appointments','অ্যাপয়েন্টমেন্ট'],['profile','profile','Profile','প্রোফাইল']];
const TITLES={home:['Home','হোম'],medicines:['My Medicines','আমার ওষুধ'],history:['Medical History','চিকিৎসা ইতিহাস'],appointments:['Appointments','অ্যাপয়েন্টমেন্ট'],profile:['My Profile','আমার প্রোফাইল']};

function renderSidebar(){
  document.getElementById('pdNav').innerHTML = NAV.map(n=>`<button class="pd-link ${pscreen===n[0]?'on':''}" onclick="pgo('${n[0]}')">${di(DI[n[1]])}<span${bn()}>${t(n[2],n[3])}</span></button>`).join('');
  document.getElementById('pdDocName').textContent = t(PATIENT.name, PATIENT.nameBn);
  document.getElementById('pdDocName').setAttribute('style', LANG==='bn'?'font-family:var(--font-bn)':'');
}
function pgo(s){ pscreen=s; render(); document.querySelector('.pd-content').scrollTop=0; window.scrollTo(0,0); }

function topbar(){
  const lang = `<div class="pd-seg"><button class="${LANG==='en'?'on':''}" onclick="setPLang('en')">EN</button><button class="${LANG==='bn'?'on':''}" onclick="setPLang('bn')" style="font-family:var(--font-bn)">বাংলা</button></div>`;
  document.getElementById('pdTitle').textContent = t(TITLES[pscreen][0], TITLES[pscreen][1]);
  document.getElementById('pdTitle').setAttribute('style', LANG==='bn'?'font-family:var(--font-bn)':'');
  document.getElementById('pdTop').querySelector('.tools').innerHTML = lang + `<button class="pd-iconbtn" onclick="ccToast(t('No new alerts right now','এই মুহূর্তে নতুন কোনো সতর্কতা নেই'))" aria-label="Notifications"><span class="dot"></span>${di(DI.bell)}</button>`;
}
function setPLang(l){ LANG=l; render(); }

/* ---- HOME ---- */
function homeScreen(){
  return `
  <div class="pd-hero">
    <div class="pav"${bn()}>${PATIENT.init}</div>
    <div>
      <div class="hi"${bn()}>${t('Good morning','শুভ সকাল')}</div>
      <div class="nm"${bn()}>${t(PATIENT.name, PATIENT.nameBn)}</div>
      <div class="meta">${PATIENT.age}y · ${PATIENT.sex} · ${t('Blood','রক্ত')} ${PATIENT.blood} · ${PATIENT.id}</div>
    </div>
    <div class="right">
      <div class="hi" style="color:#A9AEC9;font-size:12px">${t('Next appointment','পরবর্তী অ্যাপয়েন্টমেন্ট')}</div>
      <div style="font-size:16px;font-weight:700;margin-top:3px">12 Jun 2026 · 12:00 PM</div>
      <div style="font-size:12.5px;color:#A9AEC9;margin-top:2px">Dr. Rezaul Ahmed · Dhanmondi</div>
    </div>
  </div>

  <div class="pd-grid3">
    ${qstat('pill','var(--tint-blue)','#2563A8', MEDS.length, t('Active medicines','সক্রিয় ওষুধ'))}
    ${qstat('report','var(--tint-yellow)','#8A7515','3', t('Reports on file','রিপোর্ট'))}
    ${qstat('followup','var(--tint-orange)','#C2410C','1', t('Upcoming follow-up','আসন্ন ফলো-আপ'))}
  </div>

  <div class="pd-grid2">
    <section class="pcard">
      <div class="pcard-h"><h3${bn()}>${t("Today's medicines",'আজকের ওষুধ')}</h3><a onclick="pgo('medicines')"${bn()}>${t('See all','সব দেখুন')}</a></div>
      <div class="pcard-b">${MEDS.map((m,i)=>pmed(m,i)).join('')}</div>
    </section>
    <section class="pcard">
      <div class="pcard-h"><h3${bn()}>${t('Recent activity','সাম্প্রতিক কার্যকলাপ')}</h3><a onclick="pgo('history')"${bn()}>${t('All','সব')}</a></div>
      <div class="pcard-b" style="padding-top:14px"><div class="ptl">${HISTORY.slice(0,3).map(pTl).join('')}</div></div>
    </section>
  </div>`;
}
function qstat(icon,bg,fg,val,label){ return `<div class="pcard qstat"><div class="ic" style="background:${bg};color:${fg}">${di(DI[icon])}</div><div class="v">${val}</div><div class="l"${bn()}>${label}</div></div>`; }
function pmed(m,i){ const key=m.name+i, isT=taken[key];
  return `<div class="pmed"><div class="pic" style="background:${m.color[0]};color:${m.color[1]}">${di(DI.pill)}</div>
    <div style="flex:1;min-width:0"><div class="nm">${m.name} <span style="font-weight:500;color:var(--color-muted);font-size:12.5px">${m.gen.split(' ').slice(-1)}</span></div><div class="wh"${bn()}>${t(m.whenEn,m.whenBn)}</div></div>
    <button class="ptake ${isT?'taken':''}" onclick="ptoggle('${key}')" aria-label="Mark taken">${di(DI.check)}</button></div>`;
}
function ptoggle(key){ taken[key]=!taken[key]; if(taken[key]) ccToast(t('Marked as taken','খাওয়া হয়েছে')); render(); }
function pTl(h){ return `<div class="ptl-item"><div class="ptl-rail"><div class="ptl-dot" style="background:${h.color[0]};color:${h.color[1]}">${di(DI[h.icon])}</div></div>
  <div class="ptl-card"><div class="ptl-top"><span class="ptl-type">${t(h.type,h.typeBn)}</span><span class="ptl-date">${h.date}</span></div><div class="ptl-title">${h.title}</div><div class="ptl-desc"${bn()}>${t(h.desc,h.descBn)}</div></div></div>`; }

/* ---- MEDICINES ---- */
function medsScreen(){
  const groups=[['morning',t('Morning','সকাল'),'var(--tint-yellow)','#8A7515'],['noon',t('Noon','দুপুর'),'var(--tint-blue)','#2563A8'],['night',t('Night','রাত'),'var(--tint-primary)','var(--color-primary)']];
  const total=MEDS.length, done=Object.values(taken).filter(Boolean).length;
  return `<div class="section-sub"${bn()}>${t(done+' of '+total+' doses taken today','আজ '+total+'টির মধ্যে '+done+'টি ডোজ নেওয়া হয়েছে')}</div>
  ${groups.map(g=>{ const list=MEDS.map((m,i)=>[m,i]).filter(x=>x[0].time===g[0]); if(!list.length) return '';
    return `<section class="pcard" style="margin-bottom:16px"><div class="pcard-h"><div class="ic" style="width:30px;height:30px;border-radius:8px;display:grid;place-items:center;background:${g[2]};color:${g[3]}">${di(DI.pill,16)}</div><h3${bn()}>${g[1]}</h3></div><div class="pcard-b">${list.map(x=>pmed(x[0],x[1])).join('')}</div></section>`;
  }).join('')}`;
}

/* ---- HISTORY ---- */
let histFilter='all';
function historyScreen(){
  const filters=[['all',t('All','সব')],['rx',t('Prescriptions','প্রেসক্রিপশন')],['report',t('Reports','রিপোর্ট')],['appt',t('Visits','ভিজিট')],['scan',t('Scanned','স্ক্যান')]];
  const rows=HISTORY.filter(h=>histFilter==='all'||h.cat===histFilter);
  return `<div class="pfilter">${filters.map(f=>`<button class="chip ${histFilter===f[0]?'active':''}" onclick="setHist('${f[0]}')"${bn()}>${f[1]}</button>`).join('')}</div>
    <section class="pcard"><div class="pcard-b" style="padding:18px">${rows.length? `<div class="ptl">${rows.map(pTl).join('')}</div>` : ccStateHTML({title:t('Nothing here yet','এখনও কিছু নেই'),message:t('Records in this category will appear here.','এই বিভাগের রেকর্ড এখানে দেখা যাবে।')})}</div></section>`;
}
function setHist(f){ histFilter=f; render(); }

/* ---- APPOINTMENTS ---- */
function apptScreen(){
  return `<section class="pcard" style="margin-bottom:18px"><div class="pcard-h"><h3${bn()}>${t('Upcoming','আসন্ন')}</h3></div>
    <div class="pcard-b" style="padding:18px"><div style="display:flex;align-items:center;gap:14px">
      <div class="pdoc" style="border:none;padding:0;flex:1"><div class="av" style="background:linear-gradient(135deg,#8CB9F3,#252B60)">RA</div>
      <div><div class="nm">Dr. Rezaul Ahmed</div><div class="sp"${bn()}>${t('Cardiology · Dhanmondi Chamber','হৃদরোগ · ধানমন্ডি চেম্বার')}</div>
      <div style="margin-top:8px;display:flex;gap:8px;flex-wrap:wrap"><span class="badge b-blue"><i class="d"></i>12 Jun 2026</span><span class="badge b-mint"><i class="d"></i>12:00 PM</span></div></div></div>
      <div style="display:flex;flex-direction:column;gap:8px"><button class="btn btn-ghost btn-sm" onclick="ccToast(t('Reschedule requested','পুনঃনির্ধারণের অনুরোধ পাঠানো হয়েছে'))"${bn()}>${t('Reschedule','সময় পরিবর্তন')}</button></div>
    </div></div></section>

    <div class="section-title"${bn()}>${t('Book a new appointment','নতুন অ্যাপয়েন্টমেন্ট বুক করুন')}</div>
    <div class="section-sub"${bn()}>${t('Choose a doctor to request a visit.','ভিজিটের জন্য একজন ডাক্তার নির্বাচন করুন।')}</div>
    <section class="pcard"><div class="pcard-b" style="padding:6px 18px">${DOCTORS.map(d=>`<div class="pdoc"><div class="av" style="background:linear-gradient(135deg,${d.color[0]},${d.color[1]})">${d.init}</div>
      <div style="flex:1"><div class="nm">${d.name}</div><div class="sp"${bn()}>${t(d.spec,d.specBn)} · ${d.chamber}</div><div class="sp">${d.days} · ${d.fee}</div></div>
      <button class="btn btn-primary btn-sm" onclick="ccToast(t('Appointment requested with '+d.name,d.name+' এর সাথে অনুরোধ পাঠানো হয়েছে'))"${bn()}>${t('Book','বুক')}</button></div>`).join('')}</div></section>`;
}

/* ---- PROFILE ---- */
function profileScreen(){
  const rows=[[t('Full name','পুরো নাম'),t(PATIENT.name,PATIENT.nameBn)],[t('Patient ID','রোগী আইডি'),PATIENT.id],[t('Age / Sex','বয়স / লিঙ্গ'),PATIENT.age+'y · '+PATIENT.sex],[t('Blood group','রক্তের গ্রুপ'),PATIENT.blood],[t('Phone','ফোন'),PATIENT.phone],[t('Conditions','রোগ'),t('Hypertension, Type 2 Diabetes','উচ্চ রক্তচাপ, টাইপ ২ ডায়াবেটিস')],[t('Allergies','অ্যালার্জি'),t('Penicillin','পেনিসিলিন')]];
  return `<div class="pd-grid2">
    <section class="pcard"><div class="pcard-h"><h3${bn()}>${t('Personal details','ব্যক্তিগত তথ্য')}</h3></div><div class="pcard-b" style="padding:8px 18px 14px">
      ${rows.map(r=>`<div style="display:flex;justify-content:space-between;padding:11px 0;border-bottom:1px solid var(--color-border);font-size:13.5px"><span class="muted"${bn()}>${r[0]}</span><span style="font-weight:600;color:var(--color-heading)"${/[\u0980-\u09FF]/.test(r[1])?' class="bn" style="font-family:var(--font-bn)"':''}>${r[1]}</span></div>`).join('')}
    </div></section>
    <section class="pcard"><div class="pcard-h"><h3${bn()}>${t('Settings','সেটিংস')}</h3></div><div class="pcard-b" style="padding:14px 18px">
      <div style="display:flex;align-items:center;justify-content:space-between;padding:8px 0"><span style="font-size:13.5px"${bn()}>${t('Language','ভাষা')}</span><div class="pd-seg"><button class="${LANG==='en'?'on':''}" onclick="setPLang('en')">EN</button><button class="${LANG==='bn'?'on':''}" onclick="setPLang('bn')" style="font-family:var(--font-bn)">বাংলা</button></div></div>
      <a class="btn btn-ghost" style="width:100%;margin-top:12px" href="login.html"${bn()}>${t('Log out','লগ আউট')}</a>
      <a class="btn btn-soft" style="width:100%;margin-top:8px" href="patient.html"${bn()}>${t('Open mobile app','মোবাইল অ্যাপ খুলুন')}</a>
    </div></section>
  </div>`;
}

/* ---- AI CHAT (slide-in) ---- */
function openPChat(){ document.getElementById('pchatBg').classList.add('show'); document.getElementById('pchat').classList.add('show'); renderPChatSugg(); }
function closePChat(){ document.getElementById('pchatBg').classList.remove('show'); document.getElementById('pchat').classList.remove('show'); }
function renderPChatSugg(){ document.getElementById('pchatSugg').innerHTML = AI_QA[LANG].map((qa,i)=>`<button onclick="pAsk(${i})"${bn()}>${qa.q}</button>`).join(''); }
function pAsk(i){ const qa=AI_QA[LANG][i]; pPush('me',qa.q); document.getElementById('pchatSugg').style.display='none'; setTimeout(()=>pPush('ai',qa.a,qa.src),350); }
function pPush(who,text,src){ const b=document.getElementById('pchatBody'); b.insertAdjacentHTML('beforeend',`<div class="pbub ${who}"${bn()}>${text}${src?`<span class="src">${di(DI.shield,12)} ${src}</span>`:''}</div>`); b.scrollTop=b.scrollHeight; }
function pSend(){ const inp=document.getElementById('pchatInput'); const v=inp.value.trim(); if(!v)return; inp.value=''; document.getElementById('pchatSugg').style.display='none'; pPush('me',v); setTimeout(()=>pPush('ai',t('For anything about your treatment, please confirm with Dr. Ahmed. You can also tap a question above.','চিকিৎসা সংক্রান্ত বিষয়ে ডা. আহমেদের সাথে নিশ্চিত হোন। উপরের প্রশ্নেও ট্যাপ করতে পারেন।')),350); }

/* ---- main render ---- */
function render(){
  renderSidebar(); topbar();
  const map={home:homeScreen,medicines:medsScreen,history:historyScreen,appointments:apptScreen,profile:profileScreen};
  const el=document.getElementById('pdContent');
  el.innerHTML=(map[pscreen]||homeScreen)();
  el.classList.remove('pagefade'); void el.offsetWidth; el.classList.add('pagefade');
  // AI launcher label
  const fab=document.getElementById('pchatFab'); if(fab) fab.querySelector('span').textContent=t('Ask AI','এআই জিজ্ঞাসা');
}
render();
