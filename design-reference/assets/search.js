/* Shared command palette / global search — wired into each portal shell.
   Usage: mountSearch(searchbarEl, { patients:[{n,sub,href,av}], pages:[{t,m,href,icon}] })
   Opens on click, on "/" key, or Cmd/Ctrl-K. Arrow keys + Enter to navigate. */
(function () {
  const I = {
    search:'<circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/>',
    patient:'<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
    page:'<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h18M9 21V9"/>',
  };
  function gi(p){ return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round">${p}</svg>`; }
  function ini(n){ return n.replace('Dr. ','').split(' ').filter(x=>/[A-Za-z\u0980-\u09FF]/.test(x[0])).slice(-2).map(x=>x[0]).join(''); }

  window.mountSearch = function (bar, data) {
    if (!bar) return;
    const realInput = bar.querySelector('input');
    if (realInput) realInput.readOnly = true;

    const bg = document.createElement('div');
    bg.className = 'cmdk-bg';
    bg.innerHTML = `
      <div class="cmdk" role="dialog">
        <div class="cmdk-in">${gi(I.search)}<input id="cmdkInput" placeholder="Search patients, pages, actions…" autocomplete="off" /><kbd>esc</kbd></div>
        <div class="cmdk-results" id="cmdkResults"></div>
        <div class="cmdk-foot"><span><kbd>↑</kbd><kbd>↓</kbd> navigate</span><span><kbd>↵</kbd> open</span><span><kbd>esc</kbd> close</span></div>
      </div>`;
    document.body.appendChild(bg);
    const input = bg.querySelector('#cmdkInput');
    const results = bg.querySelector('#cmdkResults');
    let flat = [], sel = 0;

    function build(q) {
      q = q.trim().toLowerCase();
      const pats = (data.patients||[]).filter(p => !q || (p.n+' '+(p.sub||'')).toLowerCase().includes(q));
      const pages = (data.pages||[]).filter(p => !q || (p.t+' '+(p.m||'')).toLowerCase().includes(q));
      flat = []; let html = '';
      if (pats.length) {
        html += `<div class="cmdk-group">Patients</div>`;
        pats.slice(0,5).forEach(p => {
          const idx = flat.length; flat.push(p.href);
          html += `<div class="cmdk-item" data-i="${idx}"><div class="cmdk-ic av" style="background:linear-gradient(135deg,${(p.av||['#8CB9F3','#252B60'])[0]},${(p.av||['#8CB9F3','#252B60'])[1]})">${ini(p.n)}</div><div class="cmdk-tx"><div class="t">${p.n}</div><div class="m">${p.sub||''}</div></div><span class="go">Open</span></div>`;
        });
      }
      if (pages.length) {
        html += `<div class="cmdk-group">Pages &amp; actions</div>`;
        pages.forEach(p => {
          const idx = flat.length; flat.push(p.href);
          html += `<div class="cmdk-item" data-i="${idx}"><div class="cmdk-ic">${gi(p.icon||I.page)}</div><div class="cmdk-tx"><div class="t">${p.t}</div><div class="m">${p.m||''}</div></div><span class="go">Go</span></div>`;
        });
      }
      results.innerHTML = html || `<div class="cmdk-empty">No results for “${q}”.</div>`;
      sel = 0; paint();
      results.querySelectorAll('.cmdk-item').forEach(el => {
        el.addEventListener('mouseenter', () => { sel = +el.dataset.i; paint(); });
        el.addEventListener('click', () => go(+el.dataset.i));
      });
    }
    function paint() {
      results.querySelectorAll('.cmdk-item').forEach(el => el.classList.toggle('sel', +el.dataset.i === sel));
      const cur = results.querySelector('.cmdk-item.sel');
      if (cur) cur.scrollIntoView({ block:'nearest' });
    }
    function go(i) { if (flat[i]) location.href = flat[i]; }

    function open() { bg.classList.add('show'); input.value=''; build(''); setTimeout(()=>input.focus(),30); }
    function close() { bg.classList.remove('show'); }

    bar.addEventListener('click', open);
    input.addEventListener('input', () => build(input.value));
    input.addEventListener('keydown', e => {
      if (e.key === 'ArrowDown') { e.preventDefault(); sel = Math.min(sel+1, flat.length-1); paint(); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); sel = Math.max(sel-1, 0); paint(); }
      else if (e.key === 'Enter') { e.preventDefault(); go(sel); }
    });
    bg.addEventListener('click', e => { if (e.target === bg) close(); });
    document.addEventListener('keydown', e => {
      if ((e.key === '/' || ((e.metaKey||e.ctrlKey) && e.key.toLowerCase()==='k')) && !bg.classList.contains('show')) {
        const tag = (document.activeElement && document.activeElement.tagName) || '';
        if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
        e.preventDefault(); open();
      } else if (e.key === 'Escape') close();
    });
  };
})();
