(() => {
  const $ = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const fmt = s => { s = Math.max(0, Math.floor(s || 0)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
  const store = { get(k) { try { return localStorage.getItem(k); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch {} } };
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const RATES = [1, 1.25, 1.5, 0.85];
  const ICON = { play: 'M7 4.5v15l12.5-7.5z', pause: 'M6 4.5h4.3v15H6zM13.7 4.5H18v15h-4.3z' };
  const players = [];

  // Main root wanders left to right; side roots branch off it. The seed keeps each chapter's shape stable.
  function rootPaths(seed) {
    let a = seed; const rnd = () => { a = (a * 1664525 + 1013904223) >>> 0; return a / 2 ** 32; };
    const p1 = rnd() * 6, p2 = rnd() * 6;
    const y = x => 50 + 11 * Math.sin(x / 95 + p1) + 6 * Math.sin(x / 37 + p2);
    let main = `M0 ${y(0).toFixed(1)}`;
    for (let x = 8; x <= 1000; x += 8) main += `L${x} ${y(x).toFixed(1)}`;
    const side = [];
    const grow = (x, y0, dir, len, w, depth) => {
      let d = `M${x.toFixed(1)} ${y0.toFixed(1)}`, cx = x, cy = y0, slope = .9 + rnd();
      for (let i = 0; i < 6; i++) {
        cx += len / 6; cy += dir * slope * len / 11; slope *= .78; cy += (rnd() - .5) * 4;
        cy = Math.min(97, Math.max(3, cy)); d += `L${cx.toFixed(1)} ${cy.toFixed(1)}`;
        if (depth && i === 2) grow(cx, cy, rnd() < .5 ? -dir : dir, len * .55, w * .6, depth - 1);
      }
      side.push([d, w]);
    };
    for (let x = 14; x < 940; x += 15 + rnd() * 20) grow(x, y(x), rnd() < .5 ? -1 : 1, 28 + rnd() * 48, 1.1 + rnd() * .9, 1);
    return { main, side, y };
  }

  function svg(root, id) {
    const layer = cls => `<path class="${cls}" stroke-width="4" d="${root.main}"/>` + root.side.map(([d, w]) => `<path class="${cls}" stroke-width="${w.toFixed(1)}" d="${d}"/>`).join('');
    return `<svg viewBox="0 0 1000 100" preserveAspectRatio="none" aria-hidden="true"><defs><clipPath id="${id}"><rect x="-10" y="-20" width="10" height="140"/></clipPath></defs>${layer('dry')}<g clip-path="url(#${id})">${layer('wet')}</g></svg>`;
  }

  function chapter(c, n) {
    const el = $('section', 'chapter'); el.id = c.id;
    el.append($('h2', '', c.title), $('p', 'lead', c.summary));
    if (c.spoiler) el.append($('p', 'spoiler', 'Спойлер: ' + c.spoiler[0].toLowerCase() + c.spoiler.slice(1)));

    const audio = new Audio(); audio.preload = 'metadata'; audio.src = c.audio;
    const dur = () => isFinite(audio.duration) && audio.duration ? audio.duration : c.duration;
    let pos = 0;

    const player = $('div', 'player'), vein = $('div', 'vein'), root = rootPaths(77 + n * 31);
    vein.innerHTML = svg(root, 'clip-' + c.id);
    const clip = vein.querySelector('clipPath rect');
    const knots = c.scenes.map(s => {
      const k = $('span', 'knot'), x = s.t / c.duration; k.style.left = x * 100 + '%'; k.style.top = root.y(x * 1000) + '%'; vein.append(k); return k;
    });
    const head = $('span', 'head'); vein.append(head);
    const seek = $('input'); Object.assign(seek, { type: 'range', min: 0, max: Math.floor(c.duration), step: 1, value: 0 });
    seek.setAttribute('aria-label', 'Місце в записі: ' + c.title); vein.append(seek);

    const bar = $('div', 'bar ui');
    const play = $('button', 'play'); play.type = 'button';
    const back = $('button', 'skip', '−15 с'), fwd = $('button', 'skip', '+15 с'), rate = $('button', 'rate');
    back.setAttribute('aria-label', 'Назад на 15 секунд'); fwd.setAttribute('aria-label', 'Вперед на 15 секунд');
    const now = $('div', 'now'), title = $('b'), time = $('span'); now.append(title, time);
    bar.append(play, back, fwd, now, rate);
    const err = $('p', 'err ui'); err.hidden = true; err.setAttribute('role', 'alert');
    player.append(vein, bar, err);

    const links = $('div', 'links ui'), toggle = $('button'), dl = $('a', '', 'Завантажити MP3');
    toggle.type = 'button'; dl.href = c.audio; dl.download = ''; links.append(toggle, dl);
    const text = $('div', 'text'); text.id = 'text-' + c.id; text.hidden = true; toggle.setAttribute('aria-controls', text.id);

    const spans = [], notes = (c.notes || []).map(n => ({ ...n, re: new RegExp(n.match, 'i') }));
    if (notes.length) text.append($('p', 'hint ui', 'Слова з підкресленням пояснено: натисни на слово.'));
    // Splits a sentence around the first unexplained term of the scene; the note opens under the line.
    const fill = (e, tx, row, seen) => {
      let hit; for (const n of notes) { if (seen.has(n)) continue; const m = n.re.exec(tx); if (m && (!hit || m.index < hit.m.index)) hit = { n, m }; }
      if (!hit) { e.append(tx); return; }
      const { n, m } = hit, w = $('button', 'term', m[0]), box = $('p', 'note ui'); seen.add(n);
      w.type = 'button'; box.hidden = true; box.append($('b', '', n.word + ': '), n.text); w.setAttribute('aria-expanded', 'false');
      w.onclick = ev => { ev.stopPropagation(); box.hidden = !box.hidden; w.setAttribute('aria-expanded', String(!box.hidden)); };
      e.append(tx.slice(0, m.index), w); row.notes.push(box); fill(e, tx.slice(m.index + m[0].length), row, seen);
    };
    for (const s of c.scenes) {
      const seen = new Set();
      const sc = $('section', 'scene'), h = $('h3'), b = $('button', '', s.title); b.type = 'button';
      b.append($('span', '', fmt(s.t))); b.setAttribute('aria-label', `Слухати сцену «${s.title}» з ${fmt(s.t)}`);
      b.onclick = () => go(s.t, true); h.append(b); sc.append(h);
      for (const l of s.lines) {
        const row = $('div', 'line' + (l.who === 'n' ? '' : ' voice')); if (l.who !== 'n') row.append($('b', '', l.who)); row.notes = [];
        const p = $('p'); l.s.forEach(([t, tx], i) => { if (i) p.append(' '); const e = $('span', 's'); fill(e, tx, row, seen); e.dataset.t = t; spans.push({ t, e }); p.append(e); });
        row.append(p, ...row.notes); sc.append(row);
      }
      text.append(sc);
    }
    text.addEventListener('click', e => { const s = e.target.closest('.s'); if (s && !String(getSelection())) go(+s.dataset.t, true); });
    el.append(player, links, text);

    let cur = -1, follow = true;
    const back2 = $('button', 'back ui', 'До місця, де звучить'); back2.type = 'button'; back2.hidden = true; el.append(back2);
    const reveal = () => { const e = spans[cur]?.e; if (!e || text.hidden) return;
      const top = player.offsetHeight, r = e.getBoundingClientRect(); if (r.top > top + 30 && r.bottom < innerHeight * .75) return;
      scrollBy({ top: r.top - top - (innerHeight - top) * .3, behavior: calm.matches ? 'auto' : 'smooth' }); };
    const loose = () => { if (!text.hidden && !audio.paused) { follow = false; back2.hidden = false; } };
    addEventListener('wheel', loose, { passive: true }); addEventListener('touchmove', loose, { passive: true });
    back2.onclick = () => { follow = true; back2.hidden = true; reveal(); };

    function paint() {
      const d = dur(), f = Math.min(1, pos / d);
      clip.setAttribute('width', 10 + f * 1000); head.style.left = f * 100 + '%'; head.style.top = root.y(f * 1000) + '%';
      let si = 0; c.scenes.forEach((s, i) => { const on = pos >= s.t - .05; knots[i].classList.toggle('on', on); if (on) si = i; });
      title.textContent = c.scenes[si].title; time.textContent = `${fmt(pos)} з ${fmt(d)}`;
      seek.value = pos; seek.setAttribute('aria-valuetext', `${fmt(pos)} з ${fmt(d)}, ${c.scenes[si].title}`);
      let i = -1; if (pos > 0 || !audio.paused) for (let j = 0; j < spans.length && spans[j].t <= pos + .05; j++) i = j;
      if (i !== cur) { spans[cur]?.e.classList.remove('on'); cur = i; spans[cur]?.e.classList.add('on'); if (follow && !audio.paused) reveal(); }
    }
    function state() {
      const p = audio.paused; play.setAttribute('aria-label', p ? 'Слухати: ' + c.title : 'Пауза');
      play.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${p ? ICON.play : ICON.pause}"/></svg>`;
      if (p) back2.hidden = true;
      if ('mediaSession' in navigator && !p) {
        navigator.mediaSession.metadata = new MediaMetadata({ title: c.title, artist: 'Історія Path of Exile 2' });
        const set = (a, f) => { try { navigator.mediaSession.setActionHandler(a, f); } catch {} };
        set('play', start); set('pause', () => audio.pause());
        set('seekbackward', () => go(pos - 15)); set('seekforward', () => go(pos + 15)); set('seekto', e => go(e.seekTime));
      }
    }
    function start() { players.forEach(p => p !== audio && p.pause()); err.hidden = true;
      audio.play().catch(e => { if (e.name !== 'AbortError') fail(); }); }
    const fail = () => { err.hidden = false; err.textContent = 'Запис не завантажився. Перевір інтернет і натисни «Слухати» ще раз.'; };
    function go(t, run) { pos = Math.min(dur() - .2, Math.max(0, t));
      if (audio.readyState) audio.currentTime = pos; else audio.addEventListener('loadedmetadata', () => { audio.currentTime = pos; }, { once: true });
      follow = true; back2.hidden = true; paint(); if (run) start(); }

    play.onclick = () => { if (audio.paused) { if (audio.error) audio.load(); if (pos >= dur() - .5) go(0); start(); } else audio.pause(); };
    back.onclick = () => go(pos - 15); fwd.onclick = () => go(pos + 15);
    seek.oninput = () => go(+seek.value);
    seek.onkeydown = e => { const k = { ArrowLeft: -5, ArrowDown: -5, ArrowRight: 5, ArrowUp: 5 }[e.key]; if (k) { e.preventDefault(); go(pos + k); } };
    let ri = Math.max(0, RATES.indexOf(+store.get('rate')));
    const speed = () => { audio.defaultPlaybackRate = audio.playbackRate = RATES[ri]; rate.textContent = String(RATES[ri]).replace('.', ',') + '×'; rate.setAttribute('aria-label', `Швидкість ${rate.textContent}, змінити`); };
    rate.onclick = () => { ri = (ri + 1) % RATES.length; store.set('rate', RATES[ri]); speed(); }; speed();
    const open = v => { text.hidden = !v; toggle.textContent = v ? 'Сховати текст' : 'Показати текст'; toggle.setAttribute('aria-expanded', v); };
    toggle.onclick = () => open(text.hidden); open(false);

    let raf; const tick = () => { pos = audio.currentTime; paint(); raf = requestAnimationFrame(tick); };
    audio.addEventListener('play', () => { state(); cancelAnimationFrame(raf); tick(); });
    audio.addEventListener('pause', () => { cancelAnimationFrame(raf); pos = audio.currentTime; paint(); state(); store.set('pos-' + c.id, pos.toFixed(1)); });
    audio.addEventListener('ended', () => store.set('pos-' + c.id, 0));
    audio.addEventListener('timeupdate', () => { if (!audio.paused && Math.floor(audio.currentTime) % 5 === 0) store.set('pos-' + c.id, audio.currentTime.toFixed(1)); });
    audio.addEventListener('error', fail);
    players.push(audio);
    const saved = +store.get('pos-' + c.id); if (saved > 3 && saved < c.duration - 5) go(saved);
    state(); paint();
    return el;
  }

  const main = document.getElementById('chapters');
  fetch('data/chapters.json').then(r => { if (!r.ok) throw 0; return r.json(); })
    .then(d => main.replaceChildren(...d.chapters.map(chapter)))
    .catch(() => main.replaceChildren($('p', '', 'Історія не завантажилась. Перевір інтернет і онови сторінку.')));
})();
