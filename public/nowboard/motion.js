// Scroll motion: GSAP + ScrollTrigger, with Lenis smooth scrolling on GSAP's ticker.
// Scrubbed (tied to scroll, reversible): the cards flying into the board (the one
// pinned part), the file walk-through, stacking cards, focus/finish frames.
// Triggered: cards rise in, numbers roll, headings reveal, quick add, sync.
// The page is complete static HTML first; this only adds motion on top.

(() => {
  const root = document.documentElement;
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  if (!window.gsap || !window.ScrollTrigger || !window.Lenis) {
    root.classList.remove('motion');
    return;
  }

  requestAnimationFrame(() => requestAnimationFrame(start)); // after the first paint

  function start() {
    gsap.registerPlugin(ScrollTrigger);
    const lenis = new Lenis({ anchors: true });
    lenis.on('scroll', ScrollTrigger.update);
    gsap.ticker.add((t) => lenis.raf(t * 1000));
    gsap.ticker.lagSmoothing(0);

    intro();
    fileSteps();
    stack();
    quickAdd();
    sync();
    riseIns();
    rollNumbers();
    document.fonts.ready.then(revealHeadings);
    document.addEventListener('themechange', () => requestAnimationFrame(() => ScrollTrigger.refresh()));
  }

  const theme = () => root.dataset.theme;
  const shot = (name) => `assets/${theme()}/${name}.webp`;

  /** Position of `el` inside `stage`, ignoring transforms. */
  function offsetIn(el, stage) {
    let x = 0, y = 0;
    for (let n = el; n && n !== stage; n = n.offsetParent) { x += n.offsetLeft; y += n.offsetTop; }
    return { x, y, w: el.offsetWidth, h: el.offsetHeight };
  }

  /** Real frames as a stack of images, for stop motion. Returns show(i). */
  function frameStack(box, names) {
    const keep = box.querySelector('img');
    const imgs = names.map((name) => {
      if (keep && keep.dataset.shot === name) return keep;
      const img = new Image(keep?.width, keep?.height);
      img.dataset.shot = name;
      img.src = shot(name);
      img.alt = '';
      img.decoding = 'async';
      box.append(img);
      return img;
    });
    let current = -1;
    const show = (i) => {
      if (i === current) return;
      current = i;
      imgs.forEach((img, k) => (img.style.opacity = k === i ? 1 : 0));
    };
    return { imgs, show };
  }

  // ---------- Intro: the floating cards fly into their places on the real board ----------
  function intro() {
    const stage = document.querySelector('.hero');
    const copy = stage.querySelector('.hero-copy');
    const wrap = stage.querySelector('.mac-wrap');
    const mac = stage.querySelector('.mac');
    const board = mac.querySelector('img');
    const floaters = gsap.utils.toArray('.floater').filter((f) => f.offsetParent);
    const imgs = floaters.map((f) => f.querySelector('img'));
    const tilt = (f) => parseFloat(getComputedStyle(f).getPropertyValue('--r')) || 0;

    // Pop in, in random order, with a slight overshoot; then bob gently.
    gsap.fromTo(gsap.utils.shuffle(imgs.slice()), { opacity: 0, scale: 0.3 },
      { opacity: 1, scale: 1, duration: 0.7, ease: 'back.out(1.6)', stagger: 0.08, delay: 0.3 });
    const bobs = imgs.map((img, i) => gsap.to(img, { y: gsap.utils.random(-10, -5), duration: gsap.utils.random(2.2, 3.2), ease: 'sine.inOut', repeat: -1, yoyo: true, delay: 1 + i * 0.15 }));

    // Lean away from the pointer.
    const leans = floaters.map((f) => {
      const el = f.querySelector('.lean');
      const q = (p) => gsap.quickTo(el, p, { duration: 0.8, ease: 'power3.out' });
      return { f, x: q('x'), y: q('y'), r: q('rotation') };
    });
    let calm = false; // once the cards start flying, they stop leaning and bobbing
    if (matchMedia('(pointer: fine)').matches) {
      addEventListener('pointermove', (e) => {
        if (calm) return;
        for (const l of leans) {
          const b = l.f.getBoundingClientRect();
          const dx = b.left + b.width / 2 - e.clientX, dy = b.top + b.height / 2 - e.clientY;
          const d = Math.hypot(dx, dy) || 1, push = Math.max(0, 1 - d / 480) * 30;
          l.x((dx / d) * push); l.y((dy / d) * push); l.r((dx / d) * push * 0.25);
        }
      }, { passive: true });
    }
    function setCalm(on) {
      if (on === calm) return;
      calm = on;
      bobs.forEach((b) => (on ? b.pause() : b.resume()));
      if (on) {
        gsap.to(imgs, { y: 0, duration: 0.3 });
        leans.forEach((l) => { l.x(0); l.y(0); l.r(0); });
      }
    }

    // Where everything ends, measured on every refresh (resize, theme change).
    let geo = null;
    ScrollTrigger.addEventListener('refreshInit', () => (geo = null));
    function measure() {
      if (geo) return geo;
      const L = offsetIn(wrap, stage);
      const s = Math.min(1, (innerHeight - 64) / L.h);
      const top = (innerHeight - L.h * s) / 2;
      const left = L.x + (L.w * (1 - s)) / 2;
      const rects = (window.CARD_RECTS || {})[theme()] || {};
      geo = { y: top - L.y, s, cards: new Map() };
      for (const f of floaters) {
        const r = rects[f.dataset.card], c = offsetIn(f, stage);
        if (!r) continue;
        geo.cards.set(f, { x: left + r[0] * L.w * s - c.x, y: top + r[1] * L.h * s - c.y, s: (r[2] * L.w * s) / c.w });
      }
      return geo;
    }
    const card = (f, k, fallback) => () => measure().cards.get(f)?.[k] ?? fallback;

    floaters.forEach((f) => gsap.set(f, { rotation: tilt(f) }));
    gsap.set(board, { opacity: 0.16 });

    const tl = gsap.timeline({
      defaults: { ease: 'power2.inOut' },
      scrollTrigger: {
        trigger: stage, start: 'top top', end: '+=150%', pin: true, scrub: 0.6, invalidateOnRefresh: true,
        onUpdate: (st) => setCalm(st.progress > 0.01),
      },
    });
    tl.fromTo(copy, { y: 0, opacity: 1 }, { y: -140, opacity: 0, duration: 0.3 }, 0)
      .fromTo(mac, { rotateX: 28, scale: 0.86, y: 0 }, { rotateX: 0, scale: () => measure().s, y: () => measure().y, duration: 0.4 }, 0);
    floaters.forEach((f, i) => {
      tl.fromTo(f, { x: 0, y: 0, scale: 1, rotation: tilt(f) },
        { x: card(f, 'x', 0), y: card(f, 'y', 0), scale: card(f, 's', 1), rotation: 0, duration: 0.45, ease: 'power3.inOut' }, 0.12 + i * 0.035);
    });
    tl.fromTo(board, { opacity: 0.16 }, { opacity: 1, duration: 0.15, ease: 'none' }, 0.78)
      .fromTo(floaters, { opacity: 1 }, { opacity: 0, duration: 0.07, ease: 'none' }, 0.93);
  }

  // ---------- The file, line by line: each line lights up what it becomes ----------
  function fileSteps() {
    const stage = document.querySelector('.files .stage');
    const ring = stage.querySelector('.ring');
    const caption = document.getElementById('step-text');
    // Rings on the panel shot, as % of the image (left, top, width, height).
    const steps = [
      { ring: [4, 10.6, 63, 12.8], text: 'The file name is the title.' },
      { ring: [4, 23.9, 33, 7.8], text: 'status: today puts it in Today.' },
      { ring: [4.6, 2.6, 34.5, 6.7], text: 'area: work makes it violet.' },
      { ring: [4, 31.3, 92.6, 29.2], text: 'The checklist is the checklist.' },
      { ring: [4, 60.6, 92.6, 21], text: 'Notes are just notes.' },
    ];
    const marks = steps.map((_, i) => stage.querySelector(`[data-step="${i}"]`));
    let current = -1;
    function go(i) {
      if (i === current) return;
      const first = current < 0;
      current = i;
      marks.forEach((m, k) => m.classList.toggle('on', k === i));
      const [l, t, w, h] = steps[i].ring;
      gsap.to(ring, { left: `${l}%`, top: `${t}%`, width: `${w}%`, height: `${h}%`, opacity: 1, duration: first ? 0 : 0.35, ease: 'power4.out' });
      gsap.fromTo(caption, { yPercent: 60, opacity: 0 }, { yPercent: 0, opacity: 1, duration: 0.35, ease: 'power3.out', onStart: () => (caption.textContent = steps[i].text) });
    }
    ScrollTrigger.create({
      trigger: stage, start: 'top 70%', end: 'bottom 30%',
      onUpdate: (st) => go(Math.min(steps.length - 1, Math.floor(st.progress * steps.length))),
      onEnter: () => go(0),
    });
  }

  // ---------- Stacking cards, and stop-motion frames inside them ----------
  function stack() {
    const cards = gsap.utils.toArray('.stack-card');
    const shade = () => (getComputedStyle(root).colorScheme === 'dark' ? 0.35 : 0.12);
    cards.slice(0, -1).forEach((card, i) => {
      const next = cards[i + 1];
      const st = () => ({ trigger: next, start: 'top bottom', end: () => `top ${parseFloat(getComputedStyle(next).top) + 1}px`, scrub: true, invalidateOnRefresh: true });
      gsap.fromTo(card, { scale: 1 }, { scale: 0.94, ease: 'none', scrollTrigger: st() });
      gsap.fromTo(card.querySelector('.shade'), { opacity: 0 }, { opacity: shade, ease: 'none', scrollTrigger: st() });
    });

    for (const box of document.querySelectorAll('.frames')) {
      const kind = box.dataset.frames, count = +box.dataset.count;
      const names = Array.from({ length: count }, (_, i) => `${kind}-${i}`);
      if (kind === 'finish') names.unshift('board'); // the moment before
      const { show } = frameStack(box, names);
      show(names.length - 1);
      ScrollTrigger.create({
        trigger: box, start: 'top 80%', end: 'bottom 45%',
        onUpdate: (st) => show(Math.round(st.progress * (names.length - 1))),
      });
    }
  }

  // ---------- Quick add: keys go down, the panel appears, the title types itself ----------
  function quickAdd() {
    const box = document.querySelector('.quick-frames');
    const count = +box.dataset.count;
    const { imgs, show } = frameStack(box, Array.from({ length: count }, (_, i) => `quick-${i}`));
    const key = (k) => document.querySelector(`.key[data-key="${k}"]`);
    const press = (tl, at, ...ks) => {
      tl.call(() => ks.forEach((k) => key(k).classList.add('down')), null, at);
      tl.call(() => ks.forEach((k) => key(k).classList.remove('down')), null, at + 0.22);
    };
    gsap.set(box, { opacity: 0 });

    const tl = gsap.timeline({ paused: true, repeat: -1, repeatDelay: 0.9 });
    tl.set(box, { opacity: 0, scale: 0.96 }).call(() => show(0));
    press(tl, 0.2, 'opt', 'space');
    // The panel fades in from slightly smaller, about 250 ms, no bounce (as in the app).
    tl.to(box, { opacity: 1, scale: 1, duration: 0.25, ease: 'power2.out' }, 0.32);
    for (let i = 1; i < count - 1; i++) tl.call(() => show(i), null, 0.7 + i * 0.14);
    const typed = 0.7 + (count - 1) * 0.14 + 0.35;
    press(tl, typed, 'cmd', '3');
    tl.call(() => show(count - 1), null, typed + 0.05);
    press(tl, typed + 1.1, 'enter');
    tl.to(box, { opacity: 0, scale: 0.96, duration: 0.2, ease: 'power2.in' }, typed + 1.25);

    ScrollTrigger.create({
      trigger: box, start: 'top 80%', end: 'bottom top',
      onToggle: (st) => (st.isActive ? tl.restart() : tl.pause()),
    });
    imgs.forEach((img) => (img.style.opacity = 0));
  }

  // ---------- Mac and iPhone: dots travel through iCloud; the phone unlocks ----------
  function sync() {
    const devices = document.querySelector('.devices');
    const arc = devices.querySelector('.arc');
    const path = arc.querySelector('path');
    const dots = gsap.utils.toArray('.sync-dot');
    arc.setAttribute('preserveAspectRatio', 'none');
    const len = path.getTotalLength();
    const p = { t: 0 };
    const travel = gsap.to(p, {
      t: 1, duration: 2.6, ease: 'none', repeat: -1, yoyo: true, paused: true,
      onUpdate: () => {
        if (!arc.offsetWidth) return;
        dots.forEach((dot, i) => {
          const t = gsap.utils.clamp(0, 1, p.t * 1.3 - i * 0.15);
          const pt = path.getPointAtLength(t * len);
          gsap.set(dot, { x: arc.offsetLeft + (pt.x / 300) * arc.offsetWidth, y: arc.offsetTop + (pt.y / 120) * arc.offsetHeight, opacity: Math.sin(Math.PI * t) });
        });
      },
    });
    ScrollTrigger.create({ trigger: devices, start: 'top 85%', end: 'bottom 15%', onToggle: (st) => (st.isActive ? travel.play() : travel.pause()) });

    const lock = devices.querySelector('.lock');
    ScrollTrigger.create({
      trigger: devices, start: 'top 75%',
      onEnter: () => gsap.to(lock, { yPercent: -100, duration: 0.7, ease: 'power3.inOut', delay: 1.4 }),
      onLeaveBack: () => gsap.to(lock, { yPercent: 0, duration: 0.4, overwrite: true }),
    });
  }

  // ---------- Things rise in, staggered ----------
  function riseIns() {
    const items = gsap.utils.toArray('.files .stage, .stack-cards img, .desk, .devices, .families .family, .query, .closing .cta');
    gsap.set(items, { y: 90, opacity: 0 });
    ScrollTrigger.batch(items, {
      start: 'top 88%', once: true,
      onEnter: (batch) => gsap.to(batch, { y: 0, opacity: 1, duration: 0.9, ease: 'power4.out', stagger: 0.1, overwrite: true }),
    });
  }

  // ---------- Big numbers roll into place, digit by digit ----------
  function rollNumbers() {
    for (const el of document.querySelectorAll('.roll')) {
      const text = el.textContent.trim();
      el.setAttribute('aria-label', text);
      el.innerHTML = '';
      const strips = [...text].map((ch) => {
        const digit = document.createElement('span');
        digit.className = 'digit';
        digit.setAttribute('aria-hidden', 'true');
        const strip = document.createElement('span');
        strip.className = 'strip';
        for (let n = 0; n <= 10 + +ch; n++) strip.insertAdjacentHTML('beforeend', `<span>${n % 10}</span>`);
        digit.append(strip);
        el.append(digit);
        return { strip, end: (-100 * (10 + +ch)) / (11 + +ch) };
      });
      strips.forEach(({ strip, end }) => gsap.set(strip, { yPercent: end })); // the real number, until it rolls
      ScrollTrigger.create({
        trigger: el, start: 'top 85%', once: true,
        onEnter: () => strips.forEach(({ strip, end }, i) =>
          gsap.fromTo(strip, { yPercent: 0 }, { yPercent: end, duration: 0.9, ease: 'power3.out', delay: i * 0.08 })),
      });
    }
  }

  // ---------- Headings, line by line (after the fonts load, so the lines are right) ----------
  function revealHeadings() {
    for (const h of document.querySelectorAll('section h2')) {
      if (h.getBoundingClientRect().top < innerHeight) continue;
      const original = h.innerHTML;
      h.innerHTML = h.textContent.trim().split(/\s+/).map((w) => `<span class="w">${w}</span>`).join(' ');
      const lines = [];
      let lastTop = null;
      for (const w of h.querySelectorAll('.w')) {
        if (w.offsetTop !== lastTop) { lines.push([]); lastTop = w.offsetTop; }
        lines[lines.length - 1].push(w.textContent);
      }
      h.setAttribute('aria-label', h.textContent);
      h.innerHTML = lines.map((l) => `<span class="line" aria-hidden="true"><span>${l.join(' ')}</span></span>`).join('');
      const inner = h.querySelectorAll('.line > span');
      gsap.set(inner, { yPercent: 110 });
      ScrollTrigger.create({
        trigger: h, start: 'top 88%', once: true,
        onEnter: () => gsap.to(inner, { yPercent: 0, duration: 0.8, ease: 'power4.out', stagger: 0.1,
          onComplete: () => { h.innerHTML = original; h.removeAttribute('aria-label'); } }),
      });
    }
    ScrollTrigger.refresh();
  }
})();
