/* Connected Care — shared UX primitives: accessible toast, confirm dialog, skeleton/state helpers.
   Load on any page: <script src="assets/ux.js"></script>
   API:
     ccToast('Saved', 'ok'|'err')                       -> announced via aria-live
     ccConfirm({title, message, confirm, danger}) -> Promise<bool>
     ccStateHTML({icon, title, message, actions})        -> empty/error markup string
*/
(function () {
  // ---- toast host (aria-live) ----
  let host = document.querySelector('.cc-toasts');
  if (!host) {
    host = document.createElement('div');
    host.className = 'cc-toasts';
    host.setAttribute('role', 'status');
    host.setAttribute('aria-live', 'polite');
    host.setAttribute('aria-atomic', 'true');
    document.addEventListener('DOMContentLoaded', () => document.body.appendChild(host));
    if (document.body) document.body.appendChild(host);
  }
  const CHECK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg>';
  const WARN = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M12 9v4M12 17h.01M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z"/></svg>';
  window.ccToast = function (msg, kind) {
    if (!host.isConnected && document.body) document.body.appendChild(host);
    const t = document.createElement('div');
    t.className = 'cc-toast ' + (kind === 'err' ? 'err' : 'ok');
    t.innerHTML = (kind === 'err' ? WARN : CHECK) + '<span>' + msg + '</span>';
    host.appendChild(t);
    requestAnimationFrame(() => t.classList.add('in'));
    setTimeout(() => { t.classList.remove('in'); setTimeout(() => t.remove(), 250); }, 2600);
  };

  // ---- confirm dialog (focus-trapped, Esc/click-out, returns focus) ----
  window.ccConfirm = function (opts) {
    opts = opts || {};
    const title = opts.title || 'Are you sure?';
    const message = opts.message || '';
    const confirmLabel = opts.confirm || 'Confirm';
    const cancelLabel = opts.cancel || 'Cancel';
    const danger = !!opts.danger;
    const trigger = document.activeElement;
    return new Promise((resolve) => {
      const bg = document.createElement('div');
      bg.className = 'cc-confirm-bg';
      const icon = danger
        ? '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2m2 0v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/></svg>'
        : '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><path d="M12 9v4M12 17h.01M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z"/></svg>';
      bg.innerHTML =
        '<div class="cc-confirm ' + (danger ? 'danger' : '') + '" role="dialog" aria-modal="true" aria-labelledby="ccTitle">' +
          '<div class="cc-confirm-body"><div class="ic">' + icon + '</div>' +
            '<div><h3 id="ccTitle">' + title + '</h3><p>' + message + '</p></div></div>' +
          '<div class="cc-confirm-f">' +
            '<button class="btn btn-ghost btn-sm" data-cc="cancel">' + cancelLabel + '</button>' +
            '<button class="btn ' + (danger ? 'btn-cta' : 'btn-primary') + ' btn-sm" data-cc="ok">' + confirmLabel + '</button>' +
          '</div>' +
        '</div>';
      document.body.appendChild(bg);
      requestAnimationFrame(() => bg.classList.add('show'));
      const okBtn = bg.querySelector('[data-cc="ok"]');
      const cancelBtn = bg.querySelector('[data-cc="cancel"]');
      const focusables = [cancelBtn, okBtn];
      okBtn.focus();
      function close(val) {
        bg.classList.remove('show');
        setTimeout(() => bg.remove(), 180);
        document.removeEventListener('keydown', onKey);
        if (trigger && trigger.focus) trigger.focus();
        resolve(val);
      }
      function onKey(e) {
        if (e.key === 'Escape') close(false);
        else if (e.key === 'Tab') { // simple focus trap
          e.preventDefault();
          const i = focusables.indexOf(document.activeElement);
          const next = e.shiftKey ? (i <= 0 ? focusables.length - 1 : i - 1) : (i >= focusables.length - 1 ? 0 : i + 1);
          focusables[next].focus();
        } else if (e.key === 'Enter') { close(true); }
      }
      okBtn.addEventListener('click', () => close(true));
      cancelBtn.addEventListener('click', () => close(false));
      bg.addEventListener('click', (e) => { if (e.target === bg) close(false); });
      document.addEventListener('keydown', onKey);
    });
  };

  // ---- generic modal enhancer: scroll-lock + focus-trap + return focus ----
  // Auto-applies to any page modal using .modal-bg.show / .cmodal-bg.show — no per-page wiring needed.
  (function () {
    const SEL = '.modal-bg.show, .cmodal-bg.show';
    let lastFocus = null, trap = null, active = null;
    function focusables(c) {
      return [...c.querySelectorAll('a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])')]
        .filter(e => e.offsetParent !== null);
    }
    function activate(modal) {
      active = modal;
      document.body.classList.add('cc-modal-open');
      lastFocus = document.activeElement;
      const f = focusables(modal); if (f.length) setTimeout(() => f[0].focus(), 30);
      trap = function (e) {
        if (e.key !== 'Tab') return;
        const els = focusables(modal); if (!els.length) return;
        const first = els[0], last = els[els.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      };
      document.addEventListener('keydown', trap);
    }
    function deactivate() {
      document.body.classList.remove('cc-modal-open');
      if (trap) { document.removeEventListener('keydown', trap); trap = null; }
      if (lastFocus && lastFocus.focus) { try { lastFocus.focus(); } catch (e) {} }
      lastFocus = null; active = null;
    }
    const mo = new MutationObserver(() => {
      const open = document.querySelector(SEL);
      if (open && open !== active) { if (active) deactivate(); activate(open); }
      else if (!open && active) deactivate();
    });
    function start() { mo.observe(document.body, { attributes: true, subtree: true, attributeFilter: ['class'] }); }
    if (document.body) start(); else document.addEventListener('DOMContentLoaded', start);
  })();

  // ---- profile dropdown (shared across portals) ----
  window.mountProfileMenu = function (mountId, user, links) {
    const wrap = document.getElementById(mountId);
    if (!wrap) return;
    const init = user.init || (user.name || '?').split(' ').filter(w=>/[A-Za-z\u0980-\u09FF]/.test(w[0])).slice(-2).map(w=>w[0]).join('');
    const grad = user.grad || 'linear-gradient(135deg,#8CB9F3,#252B60)';
    const ic = {
      profile:'<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
      settings:'<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-2.9 1.2V21a2 2 0 0 1-4 0v-.1a1.7 1.7 0 0 0-2.9-1.2l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0-1.2-2.9H3a2 2 0 0 1 0-4h.1a1.7 1.7 0 0 0 1.2-2.9l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.9.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 0 1 4 0v.1a1.7 1.7 0 0 0 2.9 1.2l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.9V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 0 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1Z"/>',
      billing:'<rect x="2" y="5" width="20" height="14" rx="2"/><path d="M2 10h20"/>',
      logout:'<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/>',
    };
    const items = links.map(l => l.sep
      ? '<div class="sep"></div>'
      : `<a href="${l.href}"${l.danger?' class="danger"':''}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round">${ic[l.icon]||ic.profile}</svg>${l.label}</a>`).join('');
    wrap.classList.add('tb-profile');
    wrap.innerHTML =
      `<button class="tb-prof-btn" aria-haspopup="true" aria-expanded="false"><span class="av" style="background:${grad}">${init}</span><span class="nm">${user.name}</span><svg class="cv" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="m6 9 6 6 6-6"/></svg></button>` +
      `<div class="tb-prof-menu" role="menu"><div class="tb-prof-head"><span class="av" style="background:${grad}">${init}</span><div><div class="nm">${user.name}</div><div class="em">${user.email||''}</div></div></div><nav>${items}</nav></div>`;
    const btn = wrap.querySelector('.tb-prof-btn');
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const open = wrap.classList.toggle('open');
      btn.setAttribute('aria-expanded', open);
      document.querySelectorAll('.tb-profile.open').forEach(p => { if (p !== wrap) p.classList.remove('open'); });
    });
    document.addEventListener('click', () => wrap.classList.remove('open'));
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') wrap.classList.remove('open'); });
  };

  // ---- state markup helper ----
  window.ccStateHTML = function (o) {
    o = o || {};
    const cls = o.kind === 'err' ? 'state err' : 'state';
    const ic = o.icon || '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><circle cx="12" cy="12" r="9"/><path d="M9.5 9a2.5 2.5 0 0 1 5 .5c0 1.5-2.5 2-2.5 2"/><path d="M12 17h.01"/></svg>';
    return '<div class="' + cls + '"><div class="ic">' + ic + '</div><h3>' + (o.title || 'Nothing here') + '</h3>' +
      (o.message ? '<p>' + o.message + '</p>' : '') +
      (o.actions ? '<div class="actions">' + o.actions + '</div>' : '') + '</div>';
  };
})();
