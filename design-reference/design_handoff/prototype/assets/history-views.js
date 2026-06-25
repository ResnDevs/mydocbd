/* Patient Medical History — three view directions */
const I = {
  rx:'<path d="M5 3v9a4 4 0 0 0 8 0V3H5zM5 8h8M14 14l6 6M20 14l-6 6"/>',
  report:'<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M9 13h6M9 17h4"/>',
  appt:'<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>',
  followup:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  scan:'<path d="M3 7V5a2 2 0 0 1 2-2h2M17 3h2a2 2 0 0 1 2 2v2M21 17v2a2 2 0 0 1-2 2h-2M7 21H5a2 2 0 0 1-2-2v-2M7 12h10"/>',
  pill:'<path d="M10.5 20.5 3.5 13.5a5 5 0 0 1 7-7l7 7a5 5 0 0 1-7 7Z"/><path d="m8.5 8.5 7 7"/>',
  pdf:'<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/>',
  img:'<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-5-5L5 21"/>',
  dx:'<path d="M11 2a2 2 0 0 0-2 2v5L3 15v4a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-4l-6-6V4a2 2 0 0 0-2-2z"/>',
  invest:'<path d="M9 2v6l-5 9a2 2 0 0 0 2 3h12a2 2 0 0 0 2-3l-5-9V2"/><path d="M7 2h10"/>',
  advice:'<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>',
  refresh:'<path d="M21 12a9 9 0 1 1-3-6.7L21 8"/><path d="M21 3v5h-5"/>',
  warn:'<path d="M12 9v4M12 17h.01M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z"/>',
  chevd:'<path d="m6 9 6 6 6-6"/>',
  x:'<path d="M18 6 6 18M6 6l12 12"/>',
};
function s(p,st){ return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${st||2}" stroke-linecap="round" stroke-linejoin="round">${p}</svg>`; }
function doc(code){ return DOC_MAP[code] || ['Dr. —','',['#ccc','#666']]; }
function docAv(code){ const d=doc(code); return `<span class="avatar-init" style="background:linear-gradient(135deg,${d[2][0]},${d[2][1]})">${code}</span>`; }
function medPill(m){ return `<span class="med-pill"><b>${m[0]}</b> · ${m[1].split(' ').slice(-1)} · ${m[2]}</span>`; }

/* ============ DIRECTION 1: UNIFIED TIMELINE ============ */
const FILTERS = [
  ['all','All','b-muted'],['rx','Prescriptions','b-blue'],['report','Reports','b-mint'],
  ['appt','Appointments','b-success'],['follow','Follow-ups','b-yellow'],['scan','Scanned Rx','b-pink'],
];
let tlFilter='all';
function renderTimeline(){
  const counts = {}; EVENTS.forEach(e=>counts[e.cat]=(counts[e.cat]||0)+1);
  const chips = FILTERS.map(f=>{
    const c = f[0]==='all'?EVENTS.length:(counts[f[0]]||0);
    return `<button class="chip ${tlFilter===f[0]?'active':''}" onclick="setTl('${f[0]}')">${f[1]} <span class="cnt">${c}</span></button>`;
  }).join('');
  const list = EVENTS.filter(e=>tlFilter==='all'||e.cat===tlFilter);
  let html='', lastMon='';
  list.forEach((e,idx)=>{
    if(e.monFull!==lastMon){ html += `<div class="tl-month"><span class="ml">${e.monFull}</span><span class="mline"></span></div>`; lastMon=e.monFull; }
    const d=doc(e.doc);
    let body = `<div class="tl-summary">${e.dx?`<b>${e.dx}</b><br>`:''}${e.summary}</div>`;
    if(e.meds) body += `<div class="tl-meds">${e.meds.map(medPill).join('')}</div>`;
    if(e.attach) body += `<div class="tl-attach">${e.attach.map((a,i)=>attachEl(e.id,i)).join('')}</div>`;
    if(e.status) body += `<div style="margin-top:10px"><span class="badge ${e.status[0]}"><i class="d"></i>${e.status[1]}</span>${e.unverified?' <span class="badge b-orange"><i class="d"></i>Unverified</span>':''}</div>`;
    let foot='';
    if(e.cat==='rx') foot = `<div class="tl-cardfoot"><a class="linkbtn" href="prescription.html">${s(I.rx)} Open prescription</a><a class="linkbtn" href="#" onclick="reuseRx(event)">${s(I.refresh)} Reuse for new Rx</a></div>`;
    html += `
    <div class="tl-row">
      <div class="tl-date"><div class="d">${e.date}</div><div class="m">${e.mon} ${e.year.slice(2)}</div></div>
      <div class="tl-rail"><div class="tl-dot" style="background:${e.color[0]};color:${e.color[1]}">${s(I[e.icon])}</div></div>
      <div class="tl-card"><div class="card">
        <div class="tl-cardtop">
          <span class="tl-type">${e.type}</span>
          <span class="tl-doc">${docAvSmall(e.doc)} ${d[0]}</span>
        </div>
        ${body}${foot}
      </div></div>
    </div>`;
  });
  if(!list.length) html = `<div class="card" style="padding:48px;text-align:center"><p class="muted">No ${tlFilter} events recorded for this patient.</p></div>`;
  return `<div class="tlfilters">${chips}</div><div class="tl">${html}</div>`;
}
function docAvSmall(code){ const d=doc(code); return `<span class="avatar-init dav" style="background:linear-gradient(135deg,${d[2][0]},${d[2][1]})">${code}</span>`; }
function setTl(f){ tlFilter=f; mount(); }
function reuseRx(e){ e.preventDefault(); location.href='prescription.html'; }

/* ============ DIRECTION 2: SPLIT DOSSIER ============ */
let dosTab='rx';
function renderDossier(){
  const rail = `
    <aside class="dos-rail">
      <div class="card dos-block">
        <h4>${s(I.dx,1.8)} Conditions</h4>
        <div class="dos-list">
          <div class="dos-chronic">Hypertension <span class="muted" style="font-weight:500">6 yrs</span></div>
          <div class="dos-chronic">Type 2 Diabetes <span class="muted" style="font-weight:500">3 yrs</span></div>
          <div class="dos-allergy">${s(I.warn)} Penicillin allergy</div>
        </div>
      </div>
      <div class="card dos-block">
        <h4>${s(I.report,1.8)} Latest vitals</h4>
        <div class="kv"><span class="k">Blood pressure</span><span class="v" style="color:var(--color-orange)">148/92</span></div>
        <div class="kv"><span class="k">Pulse</span><span class="v">82 bpm</span></div>
        <div class="kv"><span class="k">Weight / BMI</span><span class="v">78 kg · 27.4</span></div>
        <div class="kv"><span class="k">HbA1c</span><span class="v" style="color:var(--color-orange)">7.8%</span></div>
        <div class="kv"><span class="k">Recorded</span><span class="v">12 Mar 2026</span></div>
      </div>
      <div class="card dos-block">
        <h4>${s(I.followup,1.8)} Care snapshot</h4>
        <div class="kv"><span class="k">Total visits</span><span class="v">3</span></div>
        <div class="kv"><span class="k">Prescriptions</span><span class="v">${RX_LIST.length}</span></div>
        <div class="kv"><span class="k">Next follow-up</span><span class="v" style="color:var(--color-yellow)">12 Jun</span></div>
        <div class="kv"><span class="k">Primary doctor</span><span class="v">Dr. Ahmed</span></div>
      </div>
    </aside>`;

  const tabs = [
    ['rx','Prescriptions',RX_LIST.length],['report','Reports',REPORT_LIST.length],
    ['appt','Appointments',APPT_LIST.length],['med','Medicines',MED_HISTORY.length],['follow','Follow-ups',FOLLOW_LIST.length],
  ].map(t=>`<button class="dos-tab ${dosTab===t[0]?'active':''}" onclick="setDos('${t[0]}')">${t[1]} <span class="cnt">${t[2]}</span></button>`).join('');

  return `<div class="dossier">${rail}<div class="dos-main">
    <div class="dos-tabs">${tabs}</div>
    <div class="dos-panel">${dosPanel()}</div>
  </div></div>`;
}
function setDos(t){ dosTab=t; mount(); }
function dosPanel(){
  if(dosTab==='rx') return RX_LIST.map(e=>`
    <div class="card rx-card">
      <div class="rx-top">
        <div class="icon" style="background:var(--tint-primary);color:var(--color-primary)">${s(I.rx)}</div>
        <div style="flex:1"><div class="rx-title">${e.dx}</div><div class="rx-sub">${e.date} ${e.mon} ${e.year} · ${doc(e.doc)[0]} · ${doc(e.doc)[1]}</div></div>
        <a class="btn btn-ghost btn-sm" href="prescription.html">Open</a>
      </div>
      <table class="rx-meds-table">${e.meds.map(m=>`<tr><td><span class="mn">${m[0]}</span> <span class="mg">${m[1]}</span></td><td class="dose">${m[2]} · ${m[4]}</td></tr>`).join('')}</table>
    </div>`).join('');
  if(dosTab==='report') return REPORT_LIST.flatMap(e=>e.attach.map((a,i)=>`
    <div class="card rep-row">
      <div class="thumb">${s(I[a.kind])}</div>
      <div style="flex:1"><div class="rep-name">${a.n}</div><div class="rep-meta">${e.date} ${e.mon} ${e.year} · ${a.m}</div></div>
      <button class="btn btn-soft btn-sm" onclick='openAttach(${JSON.stringify(a).replace(/'/g,"&#39;")})'>View</button>
    </div>`)).join('');
  if(dosTab==='appt') return `<div class="card" style="overflow:hidden"><table style="width:100%;border-collapse:collapse">
    ${APPT_LIST.map(a=>`<tr style="border-bottom:1px solid var(--color-border)"><td style="padding:13px 16px"><b style="color:var(--color-heading)">${a.date}</b></td><td style="padding:13px 8px">${a.type}</td><td style="padding:13px 8px" class="muted">${doc(a.doc)[0]} · ${a.chamber}</td><td style="padding:13px 8px;text-align:right"><span class="badge ${a.status[0]}"><i class="d"></i>${a.status[1]}</span></td></tr>`).join('')}
  </table></div>`;
  if(dosTab==='med') return `<div class="card" style="overflow:hidden"><table style="width:100%;border-collapse:collapse">
    ${MED_HISTORY.map(m=>`<tr style="border-bottom:1px solid var(--color-border)"><td style="padding:13px 16px"><b style="color:var(--color-heading)">${m.n}</b> <span class="muted">${m.brand}</span><div style="font-size:12px" class="muted">${m.cls} · ${m.note}</div></td><td style="padding:13px 8px" class="muted">Since ${m.since}</td><td style="padding:13px 16px;text-align:right"><span class="badge ${m.status[0]}"><i class="d"></i>${m.status[1]}</span></td></tr>`).join('')}
  </table></div>`;
  if(dosTab==='follow') return `<div class="card" style="overflow:hidden"><table style="width:100%;border-collapse:collapse">
    ${FOLLOW_LIST.map(f=>`<tr style="border-bottom:1px solid var(--color-border)"><td style="padding:13px 16px"><b style="color:var(--color-heading)">${f.date}</b></td><td style="padding:13px 8px">${f.reason}</td><td style="padding:13px 8px" class="muted">${doc(f.doc)[0]}</td><td style="padding:13px 16px;text-align:right"><span class="badge ${f.status[0]}"><i class="d"></i>${f.status[1]}</span></td></tr>`).join('')}
  </table></div>`;
}

/* ============ DIRECTION 3: VISIT CHRONICLE ============ */
const VISITS = [
  {
    date:'12', mon:'Mar', year:'2026', title:'Follow-up consultation', doc:'RA', token:'A-12',
    badge:['b-success','Completed'], dx:'Essential Hypertension (uncontrolled) · Type 2 Diabetes Mellitus',
    chief:'Headache and occasional dizziness for 2 weeks.',
    meds:[['Amdocal','Amlodipine 10mg','1+0+0'],['Comet XR','Metformin 1000mg','1+0+1'],['Atova','Atorvastatin 20mg','0+0+1']],
    reports:[['Lipid Profile','Total Chol 248 ↑'],['HbA1c','7.8% ↑']],
    advice:['Low-salt diet','Home BP log','30 min walk daily'],
    follow:'12 Jun 2026',
  },
  {
    date:'15', mon:'Dec', year:'2025', title:'New diagnosis — Diabetes', doc:'SK', token:'B-08',
    badge:['b-success','Completed'], dx:'Type 2 Diabetes Mellitus — newly diagnosed',
    chief:'Excessive thirst, frequent urination, fatigue.',
    meds:[['Comet','Metformin 500mg','1+0+1'],['Neuro-B','Vitamin B complex','1+0+0']],
    reports:[['Blood Glucose','FBS 168 ↑ · 2hABF 244 ↑']],
    advice:['Sugar-free diet','SMBG twice weekly','Foot care'],
    follow:'15 Mar 2026',
  },
  {
    date:'02', mon:'Aug', year:'2025', title:'First visit — Hypertension', doc:'RA', token:'A-03',
    badge:['b-success','Completed'], dx:'Essential Hypertension — first diagnosis',
    chief:'Routine check-up, elevated BP found.',
    meds:[['Amdocal','Amlodipine 5mg','1+0+0']],
    reports:[['ECG','Normal sinus rhythm']],
    advice:['Reduce salt','Weight loss','Regular exercise'],
    follow:'02 Nov 2025',
  },
];
function renderChronicle(){
  return `<div class="chron">${VISITS.map((v,i)=>`
    <div class="card episode ${i===0?'open':''}" id="ep${i}">
      <div class="ep-head" onclick="toggleEp(${i})">
        <div class="ep-date"><div class="dd">${v.date}</div><div class="mm">${v.mon}</div><div class="yy">${v.year}</div></div>
        <div class="ep-sep"></div>
        <div class="ep-info">
          <div class="ep-title">${v.title} <span class="badge ${v.badge[0]}"><i class="d"></i>${v.badge[1]}</span></div>
          <div class="ep-dx"><b>Dx:</b> ${v.dx}</div>
          <div class="ep-tally">
            <span>${s(I.pill,2)} ${v.meds.length} medicines</span>
            <span>${s(I.report,2)} ${v.reports.length} report${v.reports.length>1?'s':''}</span>
            <span>${s(I.followup,2)} Follow-up ${v.follow}</span>
            <span>${docAvTiny(v.doc)} ${doc(v.doc)[0]}</span>
          </div>
        </div>
        <div class="ep-chev">${s(I.chevd)}</div>
      </div>
      <div class="ep-body">
        <div class="ep-grid">
          <div class="ep-sec full"><h5>${s(I.dx)} Chief complaint</h5><div style="font-size:13.5px;color:var(--color-text)">${v.chief}</div></div>
          <div class="ep-sec"><h5>${s(I.rx)} Medicines prescribed</h5><table class="rx-meds-table">${v.meds.map(m=>`<tr><td><span class="mn">${m[0]}</span> <span class="mg">${m[1]}</span></td><td class="dose">${m[2]}</td></tr>`).join('')}</table></div>
          <div class="ep-sec"><h5>${s(I.report)} Reports & findings</h5>${v.reports.map(r=>`<div style="display:flex;justify-content:space-between;padding:7px 0;border-bottom:1px solid var(--color-border);font-size:13px"><b style="color:var(--color-heading)">${r[0]}</b><span style="color:var(--color-orange)">${r[1]}</span></div>`).join('')}</div>
          <div class="ep-sec"><h5>${s(I.advice)} Advice given</h5><div style="display:flex;flex-wrap:wrap;gap:6px">${v.advice.map(a=>`<span class="med-pill">${a}</span>`).join('')}</div></div>
          <div class="ep-sec"><h5>${s(I.followup)} Visit details</h5><div class="kv"><span class="k">Token</span><span class="v">${v.token}</span></div><div class="kv"><span class="k">Doctor</span><span class="v">${doc(v.doc)[0]}</span></div><div class="kv"><span class="k">Next follow-up</span><span class="v" style="color:var(--color-yellow)">${v.follow}</span></div></div>
        </div>
        <div style="display:flex;gap:8px;margin-top:14px"><a class="btn btn-primary btn-sm" href="prescription.html">${s(I.rx)} Reuse this prescription</a><a class="btn btn-ghost btn-sm" href="prescription.html">Open full Rx</a></div>
      </div>
    </div>`).join('')}</div>`;
}
function docAvTiny(code){ const d=doc(code); return `<span class="avatar-init" style="width:18px;height:18px;font-size:8px;background:linear-gradient(135deg,${d[2][0]},${d[2][1]})">${code}</span>`; }
function toggleEp(i){ document.getElementById('ep'+i).classList.toggle('open'); }

/* ============ ATTACHMENT (timeline) ============ */
function attachEl(eid,i){
  const e = EVENTS.find(x=>x.id===eid); const a = e.attach[i];
  return `<div class="attach" onclick='openAttach(${JSON.stringify(a).replace(/'/g,"&#39;")})'>
    <div class="thumb">${s(I[a.kind])}</div>
    <div><div class="an">${a.n}</div><div class="am">${a.m}</div></div>
  </div>`;
}
function openAttach(a){
  document.getElementById('modalBox').innerHTML = `
    <div class="modal-h">${s(I[a.kind],2)}<h3 style="margin-left:4px">${a.n}</h3><button class="modal-x" onclick="closeModal()">${s(I.x)}</button></div>
    <div class="modal-body">
      <div class="doc-preview">${s(I[a.kind],1.2)}</div>
      <h4 style="font-size:13px;text-transform:uppercase;letter-spacing:.05em;color:var(--color-muted);margin-bottom:8px">Findings</h4>
      <p style="font-size:14px;color:var(--color-text);line-height:1.6">${a.findings}</p>
      <div style="display:flex;gap:8px;margin-top:18px"><button class="btn btn-primary btn-sm">Download</button><button class="btn btn-ghost btn-sm">Attach to new Rx</button></div>
    </div>`;
  document.getElementById('modal').classList.add('show');
}
function closeModal(){ document.getElementById('modal').classList.remove('show'); }
document.addEventListener('keydown',e=>{ if(e.key==='Escape') closeModal(); });

/* ============ VIEW MOUNT / SWITCH ============ */
let view='timeline';
function mount(){
  const m = document.getElementById('viewmount');
  m.innerHTML = view==='timeline'?renderTimeline():view==='dossier'?renderDossier():renderChronicle();
  m.classList.remove('pagefade'); void m.offsetWidth; m.classList.add('pagefade');
}
document.getElementById('seg').addEventListener('click',e=>{
  const b=e.target.closest('.seg-btn'); if(!b) return;
  document.querySelectorAll('.seg-btn').forEach(x=>x.classList.remove('active'));
  b.classList.add('active'); view=b.dataset.v;
  document.getElementById('vnum').textContent = view==='timeline'?'1':view==='dossier'?'2':'3';
  mount();
});
mount();
