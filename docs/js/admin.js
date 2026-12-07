/* AssignmentYess admin dashboard */
(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const CFG = window.AY_CONFIG || {};
  const isLocal = ['localhost', '127.0.0.1'].includes(location.hostname) && location.port === '8000';
  const API = (CFG.API_BASE || (isLocal ? location.origin : '')).replace(/\/$/, '');
  const DEMO = !API;
  const KEY = 'ay_admin_token';

  const SERVICES = { proofreading: 'Proofreading', webapp: 'Web / app help', thesis: 'Thesis help' };
  const STATUSES = [
    ['received', 'Received (new)'], ['verified', 'Verified'], ['in_progress', 'In progress'],
    ['preview_ready', 'Preview sent'], ['paid', 'Paid'], ['completed', 'Completed'], ['cancelled', 'Cancelled'],
  ];
  const ACTIVE = ['received', 'verified', 'in_progress', 'preview_ready'];
  const CLOSED = ['completed', 'cancelled'];

  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fmtSize = b => !b ? '' : b < 1048576 ? Math.max(1, Math.round(b / 1024)) + ' KB' : (b / 1048576).toFixed(1) + ' MB';

  Pip.mount();

  /* ---------- toast (same look as the public site) ---------- */
  const BADGE = { done: 'Done', wait: 'Wait', oops: 'Oops', info: 'Info' };
  const POSE = { done: 'celebrate', wait: 'thinking', oops: 'oops', info: 'pointing' };
  function toast(type, title, msg = '', life = 3500) {
    const el = document.createElement('div');
    el.className = `toast toast--${type}`;
    el.innerHTML = `<span class="toast__pip">${Pip.svg(POSE[type])}</span>
      <div><p class="toast__title"><span class="toast__badge">${BADGE[type]}</span>${esc(title)}</p>${msg ? `<p class="toast__msg">${esc(msg)}</p>` : ''}</div>
      <button class="toast__x" aria-label="Dismiss">×</button><span class="toast__bar"></span>`;
    el.style.setProperty('--life', life + 'ms');
    const close = () => { el.classList.add('is-leaving'); setTimeout(() => el.remove(), 400); };
    el.querySelector('.toast__x').onclick = close;
    $('#toasts').prepend(el);
    if (type !== 'wait') setTimeout(close, life);
    return close;
  }

  /* ---------- api ---------- */
  const token = () => sessionStorage.getItem(KEY);
  async function api(path, opts = {}) {
    const res = await fetch(API + path, { ...opts, headers: { ...(opts.headers || {}), Authorization: 'Bearer ' + token() } });
    const body = await res.json().catch(() => ({}));
    if (res.status === 401) { logout(true); throw new Error(body.detail || 'Session expired'); }
    if (!res.ok) throw new Error(typeof body.detail === 'string' ? body.detail : 'Server error ' + res.status);
    return body;
  }

  /* ---------- login ---------- */
  const loginPip = $('#loginPip');
  loginPip.innerHTML = Pip.svg('sleeping');
  const pw = $('#loginForm [name=password]');
  pw.addEventListener('focus', () => (loginPip.innerHTML = Pip.svg('hello')));
  $('#loginForm').addEventListener('submit', async e => {
    e.preventDefault();
    const card = $('#loginForm');
    if (!pw.value) { card.classList.remove('is-shake'); void card.offsetWidth; card.classList.add('is-shake'); return; }
    loginPip.innerHTML = Pip.svg('thinking');
    try {
      let t = 'demo';
      if (!DEMO) {
        const res = await fetch(API + '/api/admin/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ password: pw.value }) });
        const body = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(body.detail || 'Login failed');
        t = body.token;
      }
      sessionStorage.setItem(KEY, t);
      pw.value = '';
      loginPip.innerHTML = Pip.svg('celebrate');
      setTimeout(showDash, 350);
    } catch (err) {
      loginPip.innerHTML = Pip.svg('oops');
      card.classList.remove('is-shake'); void card.offsetWidth; card.classList.add('is-shake');
      toast('oops', 'Can\'t log in', err.message, 5000);
    }
  });

  function logout(expired) {
    sessionStorage.removeItem(KEY);
    clearInterval(pollTimer);
    $('#dash').hidden = true; $('#login').hidden = false;
    loginPip.innerHTML = Pip.svg(expired ? 'oops' : 'sleeping');
    if (expired) toast('info', 'Please log in again', 'Your session expired.');
  }
  $('#logout').onclick = () => logout(false);

  /* ---------- state ---------- */
  let orders = [], filter = 'active', query = '', sort = 'deadline', pollTimer, lastSync = 0;
  const open = new Set();

  function showDash() {
    $('#login').hidden = true; $('#dash').hidden = false;
    $('#orders').innerHTML = '<div class="skeleton"></div><div class="skeleton"></div><div class="skeleton"></div>';
    load();
    clearInterval(pollTimer);
    pollTimer = setInterval(() => !document.hidden && load(true), 60000);
    if (DEMO) toast('info', 'Demo data', 'Set API_BASE in js/config.js to see real orders.', 6000);
  }

  async function load(quiet) {
    const sync = $('#sync');
    sync.className = 'topbar__sync is-busy'; sync.textContent = 'Syncing…';
    try {
      const prev = new Set(orders.map(o => o.code));
      orders = DEMO ? demoOrders() : (await api('/api/admin/orders')).orders;
      const fresh = lastSync ? orders.filter(o => !prev.has(o.code)) : [];
      if (fresh.length) toast('done', `${fresh.length} new order${fresh.length > 1 ? 's' : ''}!`, fresh.map(o => o.code).join(', '), 6000);
      lastSync = Date.now();
      render();
      sync.className = 'topbar__sync';
    } catch (err) {
      sync.className = 'topbar__sync is-error'; sync.textContent = 'Sync failed';
      if (!quiet) toast('oops', 'Couldn\'t load orders', err.message, 6000);
    }
  }
  $('#refresh').onclick = () => load();
  setInterval(() => {
    if (lastSync && !$('#sync').classList.contains('is-busy') && !$('#sync').classList.contains('is-error')) {
      const s = Math.round((Date.now() - lastSync) / 1000);
      $('#sync').textContent = s < 10 ? 'Synced just now' : `Synced ${s < 60 ? s + 's' : Math.floor(s / 60) + 'm'} ago`;
    }
  }, 5000);

  /* ---------- deadline maths ---------- */
  // Deadline is a date; treat it as due at the end of that day (local time).
  const dueAt = o => new Date(o.deadline + 'T23:59:59').getTime();
  function countdown(o, now = Date.now()) {
    if (CLOSED.includes(o.status)) return { cls: 'done', icon: '✓', text: o.status === 'completed' ? 'Delivered' : 'Cancelled', label: '' };
    if (o.status === 'paid') return { cls: 'good', icon: '✓', text: 'Paid', label: 'send final report' };
    let ms = dueAt(o) - now;
    const over = ms < 0; ms = Math.abs(ms);
    const d = Math.floor(ms / 864e5), h = Math.floor(ms / 36e5) % 24, m = Math.floor(ms / 6e4) % 60, s = Math.floor(ms / 1e3) % 60;
    const pad = n => String(n).padStart(2, '0');
    const t = d ? `${d}d ${pad(h)}h ${pad(m)}m` : `${pad(h)}h ${pad(m)}m ${pad(s)}s`;
    if (over) return { cls: 'crit', icon: '⚠', text: t, label: 'overdue', live: true };
    if (ms < 864e5) return { cls: 'crit', icon: '⏰', text: t, label: 'left', live: true };
    if (ms < 3 * 864e5) return { cls: 'warn', icon: '◷', text: t, label: 'left' };
    return { cls: 'good', icon: '◷', text: t, label: 'left' };
  }
  const cdHTML = o => { const c = countdown(o); return `<span class="countdown countdown--${c.cls}${c.live ? ' is-live' : ''}" data-cd="${esc(o.code)}">${c.icon} <span>${c.text}</span>${c.label ? ' ' + c.label : ''}</span>`; };
  setInterval(() => {
    const now = Date.now();
    document.querySelectorAll('[data-cd]').forEach(el => {
      const o = orders.find(x => x.code === el.dataset.cd); if (!o) return;
      const c = countdown(o, now);
      el.className = `countdown countdown--${c.cls}${c.live ? ' is-live' : ''}`;
      el.innerHTML = `${c.icon} <span>${c.text}</span>${c.label ? ' ' + c.label : ''}`;
    });
  }, 1000);

  /* ---------- filters ---------- */
  const FILTERS = [
    ['active', 'Active', o => ACTIVE.includes(o.status)],
    ['received', 'New', o => o.status === 'received'],
    ['working', 'In progress', o => ['verified', 'in_progress'].includes(o.status)],
    ['preview_ready', 'Awaiting payment', o => o.status === 'preview_ready'],
    ['paid', 'Paid', o => o.status === 'paid'],
    ['completed', 'Completed', o => o.status === 'completed'],
    ['cancelled', 'Cancelled', o => o.status === 'cancelled'],
    ['all', 'All', () => true],
    ['due24', 'Due in 24h', o => ACTIVE.includes(o.status) && dueAt(o) - Date.now() >= 0 && dueAt(o) - Date.now() < 864e5],
    ['overdue', 'Overdue', o => ACTIVE.includes(o.status) && dueAt(o) < Date.now()],
  ];
  const fnOf = id => (FILTERS.find(f => f[0] === id) || FILTERS[0])[2];

  function renderStats() {
    const count = id => orders.filter(fnOf(id)).length;
    const earned = orders.filter(o => ['paid', 'completed'].includes(o.status)).reduce((a, o) => a + Number(o.price_usd || 0), 0);
    const pending = orders.filter(o => o.status === 'preview_ready').reduce((a, o) => a + Number(o.price_usd || 0), 0);
    const tiles = [
      ['received', '★', 'New', count('received'), 'waiting for a WhatsApp check', ''],
      ['working', '✎', 'In progress', count('working'), 'verified or being worked on', ''],
      ['due24', '⏰', 'Due in 24h', count('due24'), 'active orders due today', 'warn'],
      ['overdue', '⚠', 'Overdue', count('overdue'), 'past deadline, not delivered', 'crit'],
      ['preview_ready', '$', 'Awaiting payment', '$' + pending, `${count('preview_ready')} previews sent`, ''],
      ['paid', '✓', 'Earned', '$' + earned, 'paid + completed orders', 'good'],
    ];
    $('#stats').innerHTML = tiles.map(([id, icon, label, num, hint, tone]) => `
      <button class="stat ${tone ? 'stat--' + tone : ''} ${filter === id ? 'is-active' : ''} ${tone === 'crit' && Number(num) > 0 ? 'has-items' : ''}" data-filter="${id}" type="button">
        <span class="stat__label"><span class="stat__icon">${icon}</span>${label}</span>
        <span class="stat__num">${num}</span><span class="stat__hint">${hint}</span>
      </button>`).join('');
  }

  function renderTabs() {
    $('#tabs').innerHTML = FILTERS.slice(0, 8).map(([id, label, fn]) =>
      `<button class="tab ${filter === id ? 'is-active' : ''}" data-filter="${id}" role="tab" aria-selected="${filter === id}">${label}<b>${orders.filter(fn).length}</b></button>`).join('');
  }

  document.addEventListener('click', e => {
    const f = e.target.closest('[data-filter]');
    if (f) { filter = f.dataset.filter; render(); }
  });
  $('#search').addEventListener('input', e => { query = e.target.value.trim().toLowerCase(); renderOrders(); });
  $('#sort').addEventListener('change', e => { sort = e.target.value; renderOrders(); });

  /* ---------- orders ---------- */
  function visible() {
    let list = orders.filter(fnOf(filter));
    if (query) list = list.filter(o => [o.code, o.whatsapp, o.notes, SERVICES[o.service]].join(' ').toLowerCase().includes(query));
    return list.sort(sort === 'newest'
      ? (a, b) => new Date(b.created_at) - new Date(a.created_at)
      : (a, b) => (CLOSED.includes(a.status) - CLOSED.includes(b.status)) || dueAt(a) - dueAt(b));
  }

  const ago = iso => {
    const s = (Date.now() - new Date(iso)) / 1000;
    return s < 60 ? 'just now' : s < 3600 ? Math.floor(s / 60) + 'm ago' : s < 86400 ? Math.floor(s / 3600) + 'h ago' : Math.floor(s / 86400) + 'd ago';
  };

  function renderOrders() {
    const list = visible();
    if (!list.length) {
      $('#orders').innerHTML = `<div class="empty"><div class="empty__pip">${Pip.svg('sleeping')}</div><h3>Nothing here</h3><p class="muted">${orders.length ? 'No orders match this filter.' : 'No orders yet. Pip is waiting!'}</p></div>`;
      return;
    }
    $('#orders').innerHTML = list.map((o, i) => {
      const c = countdown(o);
      const wa = String(o.whatsapp || '').replace(/\D/g, '');
      const msg = encodeURIComponent(`Hi! This is AssignmentYess about your order ${o.code}.`);
      const isOpen = open.has(o.code);
      return `<article class="order-card ${c.cls === 'crit' ? 'is-crit' : ''} ${CLOSED.includes(o.status) ? 'is-closed' : ''}" style="--i:${Math.min(i, 12)}" data-code="${esc(o.code)}">
        <div class="order-card__row">
          <div>
            <div class="oc__code">${esc(o.code)} <button class="oc__copy" data-copy="${esc(o.code)}" type="button">copy</button></div>
            <span class="oc__svc">${esc(SERVICES[o.service] || o.service)} · $${esc(o.price_usd)}</span>
            <div class="oc__sub">Ordered ${ago(o.created_at)} · ${(o.files || []).length} file${(o.files || []).length === 1 ? '' : 's'}</div>
          </div>
          <div>
            <div class="oc__label">WhatsApp</div>
            <a class="oc__wa" href="https://wa.me/${wa}?text=${msg}" target="_blank" rel="noopener"><i>WA</i>${esc(o.whatsapp)}</a>
          </div>
          <div>
            <div class="oc__label">Deadline</div>
            <div class="oc__date">${new Date(o.deadline + 'T00:00:00').toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })}</div>
            ${cdHTML(o)}
          </div>
          <div>
            <div class="oc__label">Status</div>
            <select class="status-select" data-status="${esc(o.code)}" aria-label="Status for ${esc(o.code)}">
              ${STATUSES.map(([v, l]) => `<option value="${v}" ${o.status === v ? 'selected' : ''}>${l}</option>`).join('')}
            </select>
          </div>
          <div class="oc__actions">
            <button class="icon-btn" data-more="${esc(o.code)}" aria-expanded="${isOpen}" type="button">${isOpen ? '▲ Hide' : '▼ Files & notes'}</button>
          </div>
        </div>
        <div class="order-card__more" id="more-${esc(o.code)}" ${isOpen ? '' : 'hidden'}></div>
      </article>`;
    }).join('');
    list.filter(o => open.has(o.code)).forEach(o => loadMore(o.code));
  }

  function render() { renderStats(); renderTabs(); renderOrders(); }

  // status change
  document.addEventListener('change', async e => {
    const sel = e.target.closest('[data-status]'); if (!sel) return;
    const code = sel.dataset.status, o = orders.find(x => x.code === code), prev = o.status;
    sel.classList.add('is-saving');
    try {
      if (!DEMO) await api(`/api/admin/orders/${code}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ status: sel.value }) });
      o.status = sel.value;
      toast('done', `${code} updated`, `Status → ${STATUSES.find(s => s[0] === sel.value)[1]}`, 2500);
      render();
    } catch (err) {
      sel.value = prev;
      toast('oops', 'Couldn\'t update status', err.message, 5000);
    } finally { sel.classList.remove('is-saving'); }
  });

  // copy, expand
  document.addEventListener('click', async e => {
    const cp = e.target.closest('[data-copy]');
    if (cp) { try { await navigator.clipboard.writeText(cp.dataset.copy); cp.textContent = 'copied'; setTimeout(() => (cp.textContent = 'copy'), 1200); } catch {} return; }
    const mb = e.target.closest('[data-more]');
    if (mb) {
      const code = mb.dataset.more, panel = $('#more-' + CSS.escape(code));
      const show = panel.hidden;
      panel.hidden = !show; mb.setAttribute('aria-expanded', show); mb.textContent = show ? '▲ Hide' : '▼ Files & notes';
      show ? (open.add(code), loadMore(code)) : open.delete(code);
    }
    const up = e.target.closest('[data-upload]');
    if (up) { pendingUpload = { code: up.dataset.code, kind: up.dataset.upload }; $('#reportInput').click(); }
  });

  async function loadMore(code) {
    const panel = $('#more-' + CSS.escape(code)), o = orders.find(x => x.code === code);
    panel.innerHTML = '<div class="skeleton" style="height:70px"></div>';
    try {
      const f = DEMO ? { files: (o.files || []).map(x => ({ ...x, url: '#' })), preview: o.preview_path ? { path: o.preview_path, url: '#' } : null, final: o.final_path ? { path: o.final_path, url: '#' } : null } : await api(`/api/admin/orders/${code}/files`);
      const row = (kind, label, info) => `<div class="upload-row"><div><b>${label}</b><small>${info ? `<a href="${esc(info.url)}" target="_blank" rel="noopener">${esc(info.path.split('/').pop())}</a>` : 'Not uploaded yet'}</small></div>
        <button class="icon-btn" type="button" data-upload="${kind}" data-code="${esc(code)}">⬆ ${info ? 'Replace' : 'Upload'}</button></div>`;
      panel.innerHTML = `
        <div>
          <p class="more__title">Student's files</p>
          <ul class="filelist">${(f.files || []).map(x => `<li><a href="${esc(x.url || '#')}" target="_blank" rel="noopener"><span class="file__ext">${esc((x.name.split('.').pop() || '').slice(0, 4))}</span><span class="file__name">${esc(x.name)}</span><span class="file__size">${fmtSize(x.size)}</span></a></li>`).join('') || '<li class="muted">No files</li>'}</ul>
          <p class="more__title" style="margin-top:1rem">Student's notes</p>
          <p class="more__notes">${esc(o.notes || '—')}</p>
        </div>
        <div class="uploads">
          <p class="more__title">Your reports</p>
          ${row('preview', 'Preview (student sees before paying)', f.preview)}
          ${row('final', 'Full report (unlocks when paid)', f.final)}
          <p class="muted" style="font-size:.84rem">Uploading a preview moves a new or in-progress order to “Preview sent”. Mark it “Paid” or “Completed” to unlock the full report.</p>
        </div>`;
    } catch (err) {
      panel.innerHTML = `<p class="muted">Couldn't load files: ${esc(err.message)}</p>`;
    }
  }

  // report upload
  let pendingUpload = null;
  $('#reportInput').addEventListener('change', async e => {
    const file = e.target.files[0]; e.target.value = '';
    if (!file || !pendingUpload) return;
    const { code, kind } = pendingUpload; pendingUpload = null;
    const close = toast('wait', 'Uploading…', `${kind} report for ${code}`);
    try {
      const o = orders.find(x => x.code === code);
      if (DEMO) {
        await new Promise(r => setTimeout(r, 900));
        o[kind + '_path'] = `${code}/${kind}-${file.name}`;
        if (kind === 'preview' && ['received', 'verified', 'in_progress'].includes(o.status)) o.status = 'preview_ready';
      } else {
        const fd = new FormData(); fd.append('kind', kind); fd.append('file', file);
        Object.assign(o, await api(`/api/admin/orders/${code}/report`, { method: 'POST', body: fd }));
      }
      close();
      toast('done', 'Uploaded!', `${kind === 'preview' ? 'Preview' : 'Full report'} saved for ${code}`);
      render();
    } catch (err) { close(); toast('oops', 'Upload failed', err.message, 6000); }
  });

  /* ---------- demo data ---------- */
  function demoOrders() {
    const day = n => new Date(Date.now() + n * 864e5 - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
    const ago = h => new Date(Date.now() - h * 36e5).toISOString();
    const f = (...n) => n.map(x => ({ name: x, path: 'demo/' + x, size: 180000 + x.length * 9000 }));
    return [
      { code: 'AY-7K2QXM', service: 'proofreading', price_usd: 10, whatsapp: '+8801712345678', deadline: day(0), status: 'received', notes: 'Harvard style, 2000 words. Please focus on the discussion section.', files: f('draft-v2.docx', 'brief.pdf'), created_at: ago(1) },
      { code: 'AY-P4HN8R', service: 'thesis', price_usd: 25, whatsapp: '+61412345678', deadline: day(6), status: 'in_progress', notes: 'Chapter 2 literature review feedback.', files: f('thesis-brief.pdf', 'chapter2.docx', 'rubric.pdf'), created_at: ago(30) },
      { code: 'AY-W9TB3C', service: 'webapp', price_usd: 25, whatsapp: '+447700900123', deadline: day(-1), status: 'verified', notes: '', files: f('project.zip', 'requirements.pdf'), created_at: ago(70) },
      { code: 'AY-M3ZD6K', service: 'proofreading', price_usd: 10, whatsapp: '+8801898765432', deadline: day(2), status: 'preview_ready', notes: 'APA 7th.', files: f('essay.docx'), preview_path: 'AY-M3ZD6K/preview-feedback.pdf', created_at: ago(50) },
      { code: 'AY-H6QF2V', service: 'proofreading', price_usd: 10, whatsapp: '+919812345678', deadline: day(1), status: 'paid', notes: '', files: f('report.docx', 'brief.pdf'), preview_path: 'AY-H6QF2V/preview.pdf', created_at: ago(80) },
      { code: 'AY-C8RJ4N', service: 'thesis', price_usd: 25, whatsapp: '+8801511223344', deadline: day(-4), status: 'completed', notes: '', files: f('methodology.docx'), preview_path: 'x/preview.pdf', final_path: 'x/full-report.pdf', created_at: ago(200) },
    ];
  }

  /* ---------- boot ---------- */
  if (token()) showDash();
})();
