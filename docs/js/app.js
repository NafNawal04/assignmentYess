/* AssignmentYess — interactions */
(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const CFG = window.AY_CONFIG || {};
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const isLocal = ['localhost', '127.0.0.1'].includes(location.hostname) && location.port === '8000';
  const API = (CFG.API_BASE || (isLocal ? location.origin : '')).replace(/\/$/, '');
  const DEMO = !API;

  const SERVICES = {
    proofreading: { name: 'Assignment proofreading & feedback', price: 10 },
    webapp: { name: 'Academic websites & apps help', price: 25 },
    thesis: { name: 'Thesis & research help', price: 25 },
  };
  const MAX_FILES = 10, MAX_MB = 20;

  Pip.mount();
  $('#year').textContent = new Date().getFullYear();

  /* ---------------- toasts ---------------- */
  const BADGE = { done: 'Done', wait: 'Wait', oops: 'Oops', info: 'Tip' };
  const POSE = { done: 'celebrate', wait: 'thinking', oops: 'oops', info: 'pointing' };
  function toast({ type = 'info', title, msg = '', life = 4200 } = {}) {
    const el = document.createElement('div');
    el.className = `toast toast--${type}`;
    el.setAttribute('role', type === 'oops' ? 'alert' : 'status');
    const render = (t, ti, m) => {
      el.className = `toast toast--${t}`;
      el.innerHTML = `<span class="toast__pip">${Pip.svg(POSE[t])}</span>
        <div><p class="toast__title"><span class="toast__badge">${BADGE[t]}</span>${ti}</p>${m ? `<p class="toast__msg">${m}</p>` : ''}</div>
        <button class="toast__x" aria-label="Dismiss">×</button>${t === 'wait' || life ? '<span class="toast__bar"></span>' : ''}`;
      el.style.setProperty('--life', life + 'ms');
      el.querySelector('.toast__x').onclick = close;
    };
    let timer;
    const close = () => {
      clearTimeout(timer);
      el.classList.add('is-leaving');
      setTimeout(() => el.remove(), 400);
    };
    const arm = (t, l) => { clearTimeout(timer); if (t !== 'wait' && l) timer = setTimeout(close, l); };
    render(type, title, msg);
    $('#toasts').prepend(el);
    arm(type, life);
    return {
      update({ type: t = type, title: ti = title, msg: m = msg, life: l = 4200 }) {
        type = t; title = ti; msg = m; life = l;
        render(t, ti, m);
        el.classList.remove('is-swap'); void el.offsetWidth; el.classList.add('is-swap');
        arm(t, l);
      },
      close,
    };
  }
  window.ayToast = toast;

  /* ---------------- confetti ---------------- */
  const cvs = $('#confetti'), ctx = cvs.getContext('2d');
  let parts = [], raf = 0;
  function confetti(x = innerWidth / 2, y = innerHeight / 2.4, n = 140) {
    if (reduce) return;
    cvs.width = innerWidth * devicePixelRatio; cvs.height = innerHeight * devicePixelRatio;
    ctx.setTransform(devicePixelRatio, 0, 0, devicePixelRatio, 0, 0);
    const colors = ['#F03B34', '#141414', '#E1E2E5', '#B1302B', '#ffd447', '#ffffff'];
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, s = 6 + Math.random() * 10;
      parts.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 7, r: 5 + Math.random() * 6, c: colors[i % colors.length], rot: Math.random() * 6, vr: (Math.random() - .5) * .4, life: 0, shape: i % 3 });
    }
    if (!raf) tick();
  }
  function tick() {
    ctx.clearRect(0, 0, innerWidth, innerHeight);
    parts = parts.filter(p => p.life < 160 && p.y < innerHeight + 40);
    for (const p of parts) {
      p.life++; p.vy += .32; p.vx *= .985; p.x += p.vx; p.y += p.vy; p.rot += p.vr;
      ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot); ctx.globalAlpha = Math.min(1, (160 - p.life) / 40);
      ctx.fillStyle = p.c; ctx.strokeStyle = '#141414'; ctx.lineWidth = 1.5;
      if (p.shape === 0) { ctx.fillRect(-p.r / 2, -p.r, p.r, p.r * 2); ctx.strokeRect(-p.r / 2, -p.r, p.r, p.r * 2); }
      else if (p.shape === 1) { ctx.beginPath(); ctx.arc(0, 0, p.r / 1.6, 0, 7); ctx.fill(); ctx.stroke(); }
      else { ctx.beginPath(); ctx.moveTo(0, -p.r); ctx.lineTo(p.r, p.r); ctx.lineTo(-p.r, p.r); ctx.closePath(); ctx.fill(); ctx.stroke(); }
      ctx.restore();
    }
    raf = parts.length ? requestAnimationFrame(tick) : (ctx.clearRect(0, 0, innerWidth, innerHeight), 0);
  }

  /* ---------------- modal ---------------- */
  const modal = $('#modal');
  function openModal({ pose = 'celebrate', title, msg, code }) {
    $('#modalPip').innerHTML = Pip.svg(pose);
    $('#modalTitle').textContent = title;
    $('#modalMsg').textContent = msg;
    $('#modalCodeWrap').hidden = !code;
    if (code) $('#modalCode').textContent = code;
    modal.showModal();
  }
  $('#modalClose').onclick = () => modal.close();
  $('#modalTrack').onclick = () => {
    const code = $('#modalCode').textContent;
    modal.close();
    $('#trackForm [name=code]').value = code;
    setTimeout(() => $('#trackForm [name=last4]').focus({ preventScroll: true }), 700);
  };
  modal.addEventListener('click', e => { if (e.target === modal) modal.close(); });
  $('#copyCode').onclick = async () => {
    try { await navigator.clipboard.writeText($('#modalCode').textContent); $('#copyCode').textContent = 'Copied!'; }
    catch { $('#copyCode').textContent = 'Select & copy'; }
    setTimeout(() => ($('#copyCode').textContent = 'Copy'), 1600);
  };

  /* ---------------- navbar ---------------- */
  const nav = $('#nav'), links = $('.nav__links'), pill = $('.nav__pill'), burger = $('.burger');
  const navLinks = $$('[data-nav]');
  function movePill(a) {
    if (!a) { links.classList.remove('has-pill'); return; }
    links.classList.add('has-pill');
    pill.style.setProperty('--x', a.offsetLeft + 'px');
    pill.style.setProperty('--w', a.offsetWidth + 'px');
  }
  let active = null;
  navLinks.forEach(a => {
    a.addEventListener('mouseenter', () => movePill(a));
    a.addEventListener('click', () => { nav.classList.remove('is-open'); burger.setAttribute('aria-expanded', 'false'); });
  });
  links.addEventListener('mouseleave', () => movePill(active));
  burger.onclick = () => {
    const open = nav.classList.toggle('is-open');
    burger.setAttribute('aria-expanded', open);
  };
  const sectionIO = new IntersectionObserver(entries => {
    entries.forEach(e => {
      if (!e.isIntersecting) return;
      active = navLinks.find(a => a.getAttribute('href') === '#' + e.target.id) || null;
      navLinks.forEach(a => a.classList.toggle('is-active', a === active));
      movePill(active);
    });
  }, { rootMargin: '-45% 0px -50% 0px' });
  ['home', 'services', 'how', 'track', 'faq'].forEach(id => sectionIO.observe(document.getElementById(id)));

  /* ---------------- scroll effects ---------------- */
  const tl = $('.timeline'), fill = $('.timeline__fill'), sp = $('.scroll-progress');
  let ticking = false;
  function onScroll() {
    ticking = false;
    const y = scrollY;
    nav.classList.toggle('is-scrolled', y > 30);
    sp.style.setProperty('--sp', y / (document.documentElement.scrollHeight - innerHeight || 1));
    const r = tl.getBoundingClientRect();
    const p = Math.min(1, Math.max(0, (innerHeight * .6 - r.top) / r.height));
    fill.style.setProperty('--tp', p);
  }
  addEventListener('scroll', () => { if (!ticking) { ticking = true; requestAnimationFrame(onScroll); } }, { passive: true });
  onScroll();

  const revealIO = new IntersectionObserver(entries => entries.forEach(e => {
    if (e.isIntersecting) { e.target.classList.add('is-in'); revealIO.unobserve(e.target); }
  }), { threshold: .15, rootMargin: '0px 0px -40px 0px' });
  $$('[data-reveal]').forEach(el => revealIO.observe(el));

  /* ---------------- pointer effects ---------------- */
  const glow = $('.cursor-glow');
  let mx = innerWidth / 2, my = innerHeight / 2;
  addEventListener('pointermove', e => {
    mx = e.clientX; my = e.clientY;
    glow.style.setProperty('--cx', mx + 'px'); glow.style.setProperty('--cy', my + 'px');
    followEyes();
  }, { passive: true });

  function followEyes() {
    $$('[data-follow] .pip-pupils').forEach(g => {
      const r = g.closest('svg').getBoundingClientRect();
      const cx = r.left + r.width / 2, cy = r.top + r.height * .4;
      const a = Math.atan2(my - cy, mx - cx), d = Math.min(1, Math.hypot(mx - cx, my - cy) / 300);
      g.style.transform = `translate(${Math.cos(a) * 4 * d}px, ${Math.sin(a) * 4 * d}px)`;
    });
  }

  $$('.spot').forEach(c => c.addEventListener('pointermove', e => {
    const r = c.getBoundingClientRect();
    c.style.setProperty('--sx', e.clientX - r.left + 'px');
    c.style.setProperty('--sy', e.clientY - r.top + 'px');
  }));

  if (!reduce && matchMedia('(hover: hover)').matches) {
    $$('[data-magnetic]').forEach(b => {
      b.addEventListener('pointermove', e => {
        const r = b.getBoundingClientRect();
        b.style.setProperty('--mx', (e.clientX - r.left - r.width / 2) * .18 + 'px');
        b.style.setProperty('--my', (e.clientY - r.top - r.height / 2) * .25 + 'px');
      });
      b.addEventListener('pointerleave', () => { b.style.setProperty('--mx', '0px'); b.style.setProperty('--my', '0px'); });
    });
    $$('.tilt').forEach(c => {
      c.addEventListener('pointermove', e => {
        const r = c.getBoundingClientRect();
        c.style.setProperty('--ry', ((e.clientX - r.left) / r.width - .5) * 10 + 'deg');
        c.style.setProperty('--rx', -((e.clientY - r.top) / r.height - .5) * 10 + 'deg');
      });
      c.addEventListener('pointerleave', () => { c.style.setProperty('--rx', '0deg'); c.style.setProperty('--ry', '0deg'); });
    });
  }

  /* ---------------- hero speech bubble ---------------- */
  const LINES = [
    ['Hi! I\'m Pip 👋', 'hello'],
    ['Drop your draft, I\'ll get it checked', 'pointing'],
    ['Grammar, referencing, structure…', 'thinking'],
    ['Pay only when you\'re happy ❤', 'love'],
    ['Your assignments, handled together!', 'celebrate'],
  ];
  const bubble = $('#heroBubble'), heroPip = $('#heroPip');
  let li = 0;
  if (!reduce) setInterval(() => {
    if (document.hidden) return;
    li = (li + 1) % LINES.length;
    bubble.classList.add('is-out');
    heroPip.classList.add('is-swap');
    setTimeout(() => {
      bubble.textContent = LINES[li][0];
      heroPip.innerHTML = Pip.svg(LINES[li][1]);
      bubble.classList.remove('is-out');
      heroPip.classList.remove('is-swap');
      followEyes();
    }, 320);
  }, 3400);
  heroPip.addEventListener('click', () => {
    const r = heroPip.getBoundingClientRect();
    heroPip.innerHTML = Pip.svg('celebrate');
    confetti(r.left + r.width / 2, r.top + r.height / 3, 60);
  });

  /* ---------------- floating buddy ---------------- */
  const TIPS = [
    'Include your marking rubric so we can check your draft against it 📋',
    'Add your referencing style (APA, Harvard…) in the notes ✍️',
    'Double-check your WhatsApp country code!',
    'No advance payment. You only pay after the preview 💸',
    'Already submitted? Track your order below 🔎',
  ];
  let ti = -1, tipTimer;
  const buddyBubble = $('#buddyBubble');
  $('#buddy').onclick = () => {
    ti = (ti + 1) % TIPS.length;
    buddyBubble.classList.add('is-hidden');
    setTimeout(() => { buddyBubble.textContent = TIPS[ti]; buddyBubble.classList.remove('is-hidden'); }, 200);
    $('.buddy__pip').innerHTML = Pip.svg('pointing');
    clearTimeout(tipTimer);
    tipTimer = setTimeout(() => { buddyBubble.classList.add('is-hidden'); $('.buddy__pip').innerHTML = Pip.svg('idle'); }, 6000);
  };
  setTimeout(() => buddyBubble.classList.add('is-hidden'), 7000);

  const baseTitle = document.title;
  document.addEventListener('visibilitychange', () => {
    document.title = document.hidden ? 'Pip is napping… come back! 💤' : baseTitle;
  });

  /* ---------------- order forms ---------------- */
  const COUNTRIES = [
    ['BD', '+880'], ['IN', '+91'], ['PK', '+92'], ['NP', '+977'], ['LK', '+94'], ['MY', '+60'], ['SG', '+65'],
    ['AE', '+971'], ['SA', '+966'], ['QA', '+974'], ['AU', '+61'], ['NZ', '+64'], ['UK', '+44'], ['IE', '+353'],
    ['US', '+1'], ['CA', '+1'], ['DE', '+49'], ['FR', '+33'], ['NG', '+234'], ['KE', '+254'], ['PH', '+63'], ['ID', '+62'],
  ];
  const today = new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  const fmtSize = b => b < 1024 * 1024 ? Math.max(1, Math.round(b / 1024)) + ' KB' : (b / 1048576).toFixed(1) + ' MB';
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const shake = el => { el.classList.remove('is-shake'); void el.offsetWidth; el.classList.add('is-shake'); };

  $$('form.order').forEach(form => {
    const files = [];
    const drop = $('[data-drop]', form), input = $('input[type=file]', form), list = $('.files', form);
    const sel = $('select[name=whatsapp_country]', form);
    sel.innerHTML = COUNTRIES.map(([c, d]) => `<option value="${d}" ${d === (CFG.DEFAULT_COUNTRY || '+880') && c !== 'CA' ? 'selected' : ''}>${c} ${d}</option>`).join('');
    $('input[name=deadline]', form).min = today;

    function renderFiles() {
      list.innerHTML = files.map((f, i) => {
        const ext = (f.name.split('.').pop() || 'file').slice(0, 4);
        return `<li class="file"><span class="file__ext">${esc(ext)}</span><span class="file__name" title="${esc(f.name)}">${esc(f.name)}</span><span class="file__size">${fmtSize(f.size)}</span><button type="button" class="file__x" data-i="${i}" aria-label="Remove ${esc(f.name)}">×</button></li>`;
      }).join('');
    }
    function addFiles(fl) {
      let added = 0;
      for (const f of fl) {
        if (files.length >= MAX_FILES) { toast({ type: 'oops', title: 'That\'s a lot of files!', msg: `Up to ${MAX_FILES} files per order. Try zipping them.` }); break; }
        if (f.size > MAX_MB * 1048576) { toast({ type: 'oops', title: 'File too big', msg: `${esc(f.name)} is over ${MAX_MB} MB.` }); continue; }
        if (files.some(x => x.name === f.name && x.size === f.size)) continue;
        files.push(f); added++;
      }
      renderFiles();
      if (added) toast({ type: 'done', title: `${added} file${added > 1 ? 's' : ''} added`, msg: 'Looking good! Add more or fill in your details.', life: 2400 });
    }
    input.addEventListener('change', () => { addFiles(input.files); input.value = ''; });
    ['dragenter', 'dragover'].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.add('is-over'); }));
    ['dragleave', 'dragend'].forEach(ev => drop.addEventListener(ev, e => { if (!drop.contains(e.relatedTarget)) drop.classList.remove('is-over'); }));
    drop.addEventListener('drop', e => { e.preventDefault(); drop.classList.remove('is-over'); addFiles(e.dataTransfer.files); });
    list.addEventListener('click', e => {
      const b = e.target.closest('.file__x'); if (!b) return;
      const li = b.closest('.file'); li.classList.add('is-leaving');
      setTimeout(() => { files.splice(+b.dataset.i, 1); renderFiles(); }, 280);
    });

    form.addEventListener('submit', async e => {
      e.preventDefault();
      const service = form.dataset.service;
      const phoneEl = $('input[name=whatsapp]', form), dateEl = $('input[name=deadline]', form);
      const digits = phoneEl.value.replace(/\D/g, '');
      if (!files.length) { shake(drop); return toast({ type: 'oops', title: 'No files yet', msg: 'Drop your draft, brief or class materials first.' }); }
      if (digits.length < 6 || digits.length > 15) { shake(phoneEl.closest('.field')); phoneEl.focus(); return toast({ type: 'oops', title: 'Check your WhatsApp', msg: 'Enter a valid number so your helper can reach you.' }); }
      if (!dateEl.value || dateEl.value < today) { shake(dateEl.closest('.field')); dateEl.focus(); return toast({ type: 'oops', title: 'Pick a deadline', msg: 'Choose today or a future date.' }); }

      const fd = new FormData(form);
      fd.delete('files');
      fd.set('service', service);
      fd.set('whatsapp', digits);
      files.forEach(f => fd.append('files', f, f.name));

      const btn = $('.submit', form), label = $('.submit__label', btn), orig = label.textContent;
      btn.classList.add('is-loading');
      const t = toast({ type: 'wait', title: 'Hang tight…', msg: 'Pip is uploading your files.' });
      const setP = p => { btn.style.setProperty('--p', p); label.textContent = `Uploading… ${Math.round(p * 100)}%`; };

      try {
        const res = DEMO ? await fakeUpload(setP, service) : await upload(fd, setP);
        label.textContent = 'Sent!';
        t.update({ type: 'done', title: 'Done! Order received', msg: `Order ${res.code}. A helper will WhatsApp you soon.`, life: 6000 });
        const r = btn.getBoundingClientRect();
        confetti(r.left + r.width / 2, r.top);
        openModal({
          pose: 'celebrate', title: 'Yess! Got it 🎉', code: res.code,
          msg: `Your ${SERVICES[service].name.toLowerCase()} request is in. No payment needed now.${DEMO ? ' (Demo mode: connect the backend in js/config.js to save real orders.)' : ''}`,
        });
        files.length = 0; renderFiles(); form.reset(); sel.value = CFG.DEFAULT_COUNTRY || '+880';
      } catch (err) {
        t.update({ type: 'oops', title: 'Oops, that didn\'t send', msg: esc(err.message || 'Please try again in a moment.'), life: 7000 });
      } finally {
        btn.classList.remove('is-loading'); btn.style.setProperty('--p', 0);
        setTimeout(() => (label.textContent = orig), 1400);
      }
    });
  });

  function upload(fd, onProgress) {
    return new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open('POST', API + '/api/orders');
      xhr.upload.onprogress = e => e.lengthComputable && onProgress(e.loaded / e.total * .95);
      xhr.onload = () => {
        let body = {}; try { body = JSON.parse(xhr.responseText); } catch {}
        if (xhr.status >= 200 && xhr.status < 300) { onProgress(1); resolve(body); }
        else reject(new Error(typeof body.detail === 'string' ? body.detail : 'Server error (' + xhr.status + ')'));
      };
      xhr.onerror = () => reject(new Error('Could not reach the server. Check your connection.'));
      xhr.send(fd);
    });
  }
  function fakeUpload(onProgress, service) {
    return new Promise(resolve => {
      let p = 0;
      const iv = setInterval(() => {
        p = Math.min(1, p + .06 + Math.random() * .08); onProgress(p);
        if (p >= 1) { clearInterval(iv); setTimeout(() => resolve({ code: 'AY-' + Math.random().toString(36).slice(2, 8).toUpperCase(), service, status: 'received' }), 250); }
      }, 110);
    });
  }

  /* ---------------- track order ---------------- */
  const STATUS = [
    ['received', 'Received', 'thinking', 'We\'ve got your files. A helper will message you on WhatsApp soon.'],
    ['verified', 'Verified', 'pointing', 'Scope and deadline confirmed on WhatsApp.'],
    ['in_progress', 'In progress', 'thinking', 'Your helper is reviewing your work and writing feedback.'],
    ['preview_ready', 'Preview ready', 'hello', 'Have a look at the preview. Happy with it? Tap “Pay now”.'],
    ['paid', 'Paid', 'love', 'Thank you! Your full report is being finalised.'],
    ['completed', 'Completed', 'celebrate', 'All done! Download your full feedback report.'],
  ];
  const trackForm = $('#trackForm'), out = $('#trackResult'), trackPip = $('#trackPip');

  trackForm.addEventListener('submit', async e => {
    e.preventDefault();
    const code = trackForm.code.value.trim().toUpperCase();
    const last4 = trackForm.last4.value.replace(/\D/g, '');
    if (!/^AY-[A-Z0-9]{6}$/.test(code)) { shake(trackForm.code.closest('.field')); return toast({ type: 'oops', title: 'Check the order code', msg: 'It looks like AY-7K2QXM.' }); }
    if (last4.length !== 4) { shake(trackForm.last4.closest('.field')); return toast({ type: 'oops', title: 'Need 4 digits', msg: 'The last 4 digits of your WhatsApp number.' }); }

    trackPip.innerHTML = Pip.svg('thinking');
    const t = toast({ type: 'wait', title: 'Looking it up…', msg: 'Pip is checking your order.' });
    try {
      const o = DEMO ? await demoOrder(code) : await fetch(`${API}/api/orders/${encodeURIComponent(code)}?last4=${last4}`).then(async r => {
        const b = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(b.detail || 'Order not found');
        return b;
      });
      t.update({ type: 'done', title: 'Found it!', msg: `${o.code} · ${labelOf(o.status)}`, life: 3000 });
      showStatus(o);
    } catch (err) {
      trackPip.innerHTML = Pip.svg('oops');
      t.update({ type: 'oops', title: 'Couldn\'t find that order', msg: esc(err.message), life: 6000 });
    }
  });
  const labelOf = s => (STATUS.find(x => x[0] === s) || [, s === 'cancelled' ? 'Cancelled' : s])[1];

  function showStatus(o) {
    const idx = STATUS.findIndex(s => s[0] === o.status);
    const st = STATUS[idx] || ['cancelled', 'Cancelled', 'oops', 'This order was cancelled. Message us on WhatsApp if that\'s a mistake.'];
    const svc = SERVICES[o.service] || { name: o.service, price: o.price_usd };
    const payHref = o.payment_link || (CFG.BUSINESS_WHATSAPP ? `https://wa.me/${CFG.BUSINESS_WHATSAPP}?text=${encodeURIComponent(`Hi! I'd like to pay for order ${o.code}.`)}` : '');
    const actions = [];
    if (o.preview_url) actions.push(`<a class="btn btn--ghost" href="${esc(o.preview_url)}" target="_blank" rel="noopener">👀 View preview</a>`);
    if (o.status === 'preview_ready' && (payHref || DEMO)) actions.push(`<a class="btn btn--red" href="${esc(payHref || '#track')}" ${payHref ? 'target="_blank" rel="noopener"' : ''} data-pay>Pay now · $${esc(o.price_usd ?? svc.price)} →</a>`);
    if (o.final_url) actions.push(`<a class="btn btn--ink" href="${esc(o.final_url)}" target="_blank" rel="noopener">⬇ Download full report</a>`);

    const html = `<div class="status">
        <span class="status__pip">${Pip.svg(st[2])}</span>
        <div>
          <h3>${st[1]}</h3>
          <div class="status__meta"><span class="tag tag--red">${esc(o.code)}</span><span class="tag">${esc(svc.name)}</span><span class="tag">Due ${esc(o.deadline)}</span></div>
          <p class="muted">${st[3]}</p>
          ${actions.length ? `<div class="status__actions" style="margin-top:1rem">${actions.join('')}</div>` : ''}
        </div>
        <ol class="stepper">${STATUS.map((s, i) => `<li class="${i < idx || (i === idx && i === STATUS.length - 1) ? 'is-done' : i === idx ? 'is-now' : ''}"><span>${s[1]}</span></li>`).join('')}</ol>
      </div>`;
    const swap = () => { out.hidden = false; out.innerHTML = html; trackPip.innerHTML = Pip.svg(st[2]); };
    document.startViewTransition && !reduce ? document.startViewTransition(swap) : swap();
    if (o.status === 'completed') setTimeout(() => confetti(innerWidth / 2, innerHeight / 3), 300);
    const pay = $('[data-pay]', out);
    if (pay) pay.addEventListener('click', () => toast({ type: 'wait', title: 'Opening payment…', msg: 'Once payment is confirmed, your download unlocks here.', life: 5000 }));
  }

  function demoOrder(code) {
    return new Promise(r => setTimeout(() => r({
      code, service: 'proofreading', price_usd: 10, status: 'preview_ready',
      deadline: new Date(Date.now() + 4 * 864e5).toISOString().slice(0, 10), preview_url: null, final_url: null, payment_link: null,
    }), 900));
  }

  if (DEMO) setTimeout(() => toast({ type: 'info', title: 'Demo mode', msg: 'Forms work but nothing is saved until the backend URL is set in js/config.js.', life: 6500 }), 2200);
})();
