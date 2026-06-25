/* Shared notifications dropdown — wired into each portal shell.
   Usage: call mountNotifs(buttonEl, items) where items = [{cat,text,meta,unread,href}].
   cat ∈ rx|report|appt|queue|followup|billing|staff|security|system */
(function () {
  const NC = {
    rx:['var(--tint-primary)','var(--color-primary)','<path d=\'M5 3v9a4 4 0 0 0 8 0V3H5z\'/>'],
    report:['var(--tint-blue)','#2563A8','<path d=\'M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M17 8l-5-5-5 5M12 3v12\'/>'],
    appt:['var(--tint-mint)','#3F7A68','<rect x=\'3\' y=\'4\' width=\'18\' height=\'18\' rx=\'2\'/><path d=\'M16 2v4M8 2v4M3 10h18\'/>'],
    queue:['var(--tint-yellow)','#8A7515','<path d=\'M8 6h13M8 12h13M8 18h13\'/><circle cx=\'3.5\' cy=\'6\' r=\'1.5\'/><circle cx=\'3.5\' cy=\'12\' r=\'1.5\'/><circle cx=\'3.5\' cy=\'18\' r=\'1.5\'/>'],
    followup:['var(--tint-orange)','#C2410C','<circle cx=\'12\' cy=\'12\' r=\'9\'/><path d=\'M12 7v5l3 2\'/>'],
    billing:['var(--tint-yellow)','#8A7515','<rect x=\'2\' y=\'5\' width=\'20\' height=\'14\' rx=\'2\'/><path d=\'M2 10h20\'/>'],
    staff:['var(--tint-mint)','#3F7A68','<path d=\'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2\'/><circle cx=\'9\' cy=\'7\' r=\'4\'/>'],
    security:['var(--tint-pink)','#8a3556','<path d=\'M12 2 4 5v6c0 5 3.4 8.5 8 10 4.6-1.5 8-5 8-10V5z\'/>'],
    system:['var(--color-surface)','var(--color-muted)','<circle cx=\'12\' cy=\'12\' r=\'9\'/><path d=\'M12 8h.01M11 12h1v4h1\'/>'],
  };
  function gi(c){ const k=NC[c]||NC.system; return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round">${k[2]}</svg>`; }

  window.mountNotifs = function (btn, items) {
    if (!btn) return;
    // wrap button so the panel can anchor to it
    const wrap = document.createElement('div');
    wrap.className = 'notif-wrap';
    btn.parentNode.insertBefore(wrap, btn);
    wrap.appendChild(btn);

    const panel = document.createElement('div');
    panel.className = 'notif-panel';
    wrap.appendChild(panel);

    function render() {
      const unread = items.filter(i => i.unread).length;
      btn.querySelector('.dot') && (btn.querySelector('.dot').style.display = unread ? 'block' : 'none');
      panel.innerHTML = `
        <div class="notif-h">
          <h4>Notifications</h4>
          ${unread ? `<span class="badge b-orange"><i class="d"></i>${unread} new</span>` : ''}
          <button class="mark">Mark all read</button>
        </div>
        <div class="notif-list">
          ${items.length ? items.map((n, i) => `
            <a class="notif-item ${n.unread ? 'unread' : ''}" href="${n.href || '#'}" data-i="${i}">
              <div class="notif-ic" style="background:${(NC[n.cat]||NC.system)[0]};color:${(NC[n.cat]||NC.system)[1]}">${gi(n.cat)}</div>
              <div class="notif-tx"><div class="t">${n.text}</div><div class="m">${n.meta}</div></div>
              ${n.unread ? '<span class="notif-unreaddot"></span>' : ''}
            </a>`).join('') : '<div class="notif-empty">You\'re all caught up 🎉</div>'}
        </div>
        <div class="notif-foot"><a href="#" data-all>View all activity</a></div>`;
      panel.querySelector('.mark').addEventListener('click', e => { e.stopPropagation(); items.forEach(i => i.unread = false); render(); });
      panel.querySelector('[data-all]').addEventListener('click', e => e.preventDefault());
      panel.querySelectorAll('.notif-item').forEach(el => el.addEventListener('click', () => { items[+el.dataset.i].unread = false; }));
    }
    render();

    btn.addEventListener('click', e => {
      e.stopPropagation();
      document.querySelectorAll('.notif-panel.show').forEach(p => p !== panel && p.classList.remove('show'));
      panel.classList.toggle('show');
    });
    panel.addEventListener('click', e => e.stopPropagation());
    document.addEventListener('click', () => panel.classList.remove('show'));
    document.addEventListener('keydown', e => { if (e.key === 'Escape') panel.classList.remove('show'); });
  };
})();
