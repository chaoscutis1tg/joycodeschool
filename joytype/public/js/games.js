// Game SDK đơn giản: mỗi game nhận ctx {stage, lesson, player, typer, end, ui} và trả về
// { mode: 'key'|'text', start, key(k), text(v), next(), destroy }.
import { keySeq, wordMatcher, nextChar, NFC, strip } from './engine.js';
import { SCENE, sprite, esc, CHAR, ICON, spriteHTML, setAnim, preloadSprites } from './art.js';
import { sfx } from './sound.js';

const PRAISE = ['Giỏi quá!', 'Tuyệt!', 'Siêu ghê!', 'Đúng rồi!', 'Quá đỉnh!', 'Cừ lắm!'];
const rand = a => a[Math.floor(Math.random() * a.length)];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

function burst(stage, x, y, cols) {
  for (let i = 0; i < 12; i++) {
    const p = document.createElement('i'); p.className = 'pt';
    const a = Math.random() * 6.28, d = 4 + Math.random() * 8;
    p.style.cssText = `left:${x}%;top:${y}%;background:${cols[i % cols.length]};--dx:${Math.cos(a) * d}cqw;--dy:${Math.sin(a) * d}cqw`;
    stage.appendChild(p); setTimeout(() => p.remove(), 750);
  }
}
function say(stage, t, x, y) {
  const e = document.createElement('div'); e.className = 'say'; e.textContent = t; e.style.left = x + '%'; e.style.top = y + '%';
  stage.appendChild(e); setTimeout(() => e.remove(), 1000);
}
const restart = (el, cls) => { el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); };
const label = c => c === ' ' ? '<span class="sp">Space</span>' : esc(c);

/* G01 – Phiêu lưu Đảo Phím: Joy chạy trên đảo, nhảy lên thu thập bong bóng chữ đúng. */
function adventure(ctx) {
  const { stage, lesson, typer, ui } = ctx; const text = lesson.text;
  stage.innerHTML = SCENE.adventure() + `<div class="ground" id="gr"></div>
    <div class="strip" id="strip" style="--iw:12cqw;bottom:34%">${[...text].map(c => `<div class="it bub"><span>${label(c)}</span></div>`).join('')}<div class="it boss"><span>${sprite.mushroom()}</span></div></div>
    <div class="actor" id="hero" style="left:4cqw;bottom:15%;width:22cqw">${spriteHTML(ctx.player.character, 'run', 'sprite-actor', 'style="position:relative;width:100%"')}</div>
    <div class="counter" id="cnt">${ICON.star(1)} 0</div>`;
  const strip = stage.querySelector('#strip'), hero = stage.querySelector('#hero'), gr = stage.querySelector('#gr'), items = strip.children;
  const body = hero.querySelector('.spr'); preloadSprites(ctx.player.character);
  let got = 0;
  const place = () => {
    strip.style.transform = `translateX(calc(${-seq.pos} * var(--iw)))`;
    gr.style.backgroundPositionX = `calc(${-seq.pos} * 12cqw)`;
    [...items].forEach((e, i) => e.classList.toggle('cur', i === seq.pos));
    ui.line(seq.pos);
  };
  const seq = keySeq(text, typer, {
    ok(i) {
      items[i].classList.add('got'); sfx('ok');
      if (text[i] !== ' ') { got++; stage.querySelector('#cnt').innerHTML = `${ICON.star(1)} ${got}`; }
      restart(hero, 'jump'); setAnim(body, 'jump', { fps: 20, then: 'run' }); burst(stage, 30, 52, ['#ffd23f', '#fff', '#ff8fb8']);
      if (got && got % 8 === 0 && text[i] !== ' ') say(stage, rand(PRAISE), 18, 30);
      place(); ui.prog(seq.pos / text.length);
    },
    err(p) { sfx('err'); restart(items[p], 'bad'); restart(hero, 'oops'); setAnim(body, 'fail', { fps: 14, then: 'run' }); },
    done() {
      setTimeout(() => setAnim(body, 'success'), 500);
      const boss = items[items.length - 1];
      setTimeout(() => { restart(hero, 'jump'); boss.classList.add('squash'); sfx('pop'); burst(stage, 32, 70, ['#ff4040', '#fff', '#ffd23f']); say(stage, 'Hạ gục nấm!', 30, 40); }, 250);
      setTimeout(() => { sfx('win'); ctx.end({ won: true, msg: 'Bạn đã thu thập hết chữ và hạ gục chú nấm!' }); }, 1300);
    },
  });
  place();
  return { mode: 'key', key: k => seq.press(k), next: () => text[seq.pos] };
}

/* G02 – Ếch nhảy lá sen theo ký tự. */
function frog(ctx) {
  const { stage, lesson, typer, ui } = ctx; const text = lesson.text;
  stage.innerHTML = SCENE.pond() + `<div class="counter" id="cnt">Lá sen: 0</div>
    <div class="strip" id="strip" style="--iw:13cqw;bottom:22%">${[...text].map(c => `<div class="it pad"><span>${label(c === ' ' ? ' ' : c.toUpperCase())}</span></div>`).join('')}</div>
    <div class="actor" id="hero" style="--iw:13cqw;left:25cqw;bottom:27%;width:11cqw">${sprite.frog()}</div>
    ${spriteHTML(ctx.player.character, 'idle', 'sprite-actor', 'id="buddy" style="left:1cqw;top:8%;width:19cqw"')}`;
  const strip = stage.querySelector('#strip'), hero = stage.querySelector('#hero'), items = strip.children; let got = 0;
  const buddy = stage.querySelector('#buddy'); preloadSprites(ctx.player.character);
  const place = () => { strip.style.transform = `translateX(calc(${-seq.pos} * var(--iw)))`; [...items].forEach((e, i) => e.classList.toggle('cur', i === seq.pos)); ui.line(seq.pos); };
  const seq = keySeq(text, typer, {
    ok(i) {
      items[i].classList.add('got'); sfx('ok');
      if (text[i] !== ' ') { got++; stage.querySelector('#cnt').textContent = 'Lá sen: ' + got; }
      restart(hero, 'frogj'); burst(stage, 31, 60, ['#b4f2ff', '#fff', '#8be27a']);
      if (got && got % 8 === 0 && text[i] !== ' ') { say(stage, rand(PRAISE), 22, 30); setAnim(buddy, 'success', { then: 'idle' }); }
      place(); ui.prog(seq.pos / text.length);
    },
    err(p) { sfx('err'); restart(items[p], 'bad'); restart(hero, 'oops'); setAnim(buddy, 'fail', { fps: 14, then: 'idle' }); },
    done() { sfx('win'); setAnim(buddy, 'success'); say(stage, 'Về đích rồi!', 40, 30); setTimeout(() => ctx.end({ won: true }), 1000); },
  });
  place();
  return { mode: 'key', key: k => seq.press(k), next: () => text[seq.pos] };
}

/* G03 – Xưởng Robot: gõ đúng chuỗi để lắp từng bộ phận cho robot. */
function robot(ctx) {
  const { stage, lesson, typer, ui } = ctx; const text = lesson.text; const chunks = []; let s = 0;
  text.split(' ').forEach(g => { chunks.push([s, s + g.length]); s += g.length + 1; });
  let parts = 0, robots = 0;
  stage.innerHTML = SCENE.factory() + `<div class="rscreen"><div class="rlab">Gõ đúng chuỗi để lắp robot</div><div class="rchunk" id="rch"></div></div>
    <div class="robot" id="rob">${sprite.robot()}</div>${spriteHTML('botty', 'action', 'sprite-actor', 'id="bot" style="right:1cqw;bottom:12%;width:27cqw"')}<div class="counter" id="rc">Robot: 0</div><div class="belt"></div>`;
  const rob = stage.querySelector('#rob'), bot = stage.querySelector('#bot'); preloadSprites('botty');
  const draw = () => {
    const p = seq.pos; let ci = chunks.findIndex(([, b]) => p < b); if (ci < 0) ci = chunks.length - 1;
    const [a, b] = chunks[ci]; let h = '';
    for (let i = a; i < b; i++) h += `<span class="${i < p ? 'd' : i === p ? 'c' : ''}">${esc(text[i].toUpperCase())}</span>`;
    if (p === b && b < text.length) h += '<span class="s">Space</span>';
    stage.querySelector('#rch').innerHTML = h; ui.line(p);
  };
  const seq = keySeq(text, typer, {
    ok(i) {
      sfx('ok');
      if (chunks.find(([, b]) => b - 1 === i)) {
        parts++; rob.querySelector(`[data-p="${parts}"]`)?.classList.add('on'); sfx('pop'); burst(stage, 50, 55, ['#7fe8ff', '#ffd23f', '#7fe3b5']);
        if (parts >= 6) {
          robots++; stage.querySelector('#rc').textContent = 'Robot: ' + robots; restart(rob, 'dance'); setAnim(bot, 'success', { then: 'action' }); say(stage, 'Robot hoàn thành!', 38, 40); parts = 0;
          setTimeout(() => { rob.classList.remove('dance'); if (seq.pos < text.length) rob.querySelectorAll('.rp').forEach(x => x.classList.remove('on')); }, 900);
        }
      }
      draw(); ui.prog(seq.pos / text.length);
    },
    err() { sfx('err'); restart(stage.querySelector('.rscreen'), 'shake'); setAnim(bot, 'interact', { fps: 10, then: 'action' }); },
    done() { sfx('win'); setAnim(bot, 'success'); setTimeout(() => ctx.end({ won: robots > 0, msg: robots ? `Bạn đã lắp xong ${robots} robot!` : 'Hoàn thành dây chuyền!' }), 800); },
  });
  draw();
  return { mode: 'key', key: k => seq.press(k), next: () => text[seq.pos] };
}

/* G04 – Đua xe gõ phím: mỗi từ đúng giúp xe tiến lên, đua với Bot. */
function race(ctx) {
  const { stage, lesson, typer, ui, input } = ctx; const words = lesson.words;
  const total = words.reduce((s, w) => s + w.length + 1, 0), m = wordMatcher(typer), rcps = lesson.target_wpm * 0.9 * 5 / 60;
  let wi = 0, doneC = 0, rival = 0, raf = 0, last = 0, rivalDone = false, over = false;
  stage.innerHTML = SCENE.race() + `<div class="passage" id="pass">${words.map((w, i) => `<span data-i="${i}">${esc(w)}</span>`).join(' ')}</div>
    <div class="road" id="road"><div class="dash"></div><div class="flag"></div>
    <div class="car rival" id="rv">${sprite.car('#8b5cff', CHAR.botty.head)}<em>Botty</em></div>
    <div class="car me" id="mc">${sprite.car('#ff4f5e', CHAR[ctx.player.character]?.head)}<em>${esc(ctx.player.nickname)}</em></div></div>`;
  const sp = [...stage.querySelectorAll('#pass span')], pass = stage.querySelector('#pass'), me = stage.querySelector('#mc'), rv = stage.querySelector('#rv');
  const pos = (el, f) => { el.style.left = (1 + clamp(f, 0, 1) * 78) + '%'; };
  const mark = err => { sp.forEach((s, i) => { s.className = i < wi ? 'd' : i === wi ? ('c' + (err ? ' e' : '')) : ''; }); const c = sp[wi]; if (c) pass.scrollTop = Math.max(0, c.offsetTop - pass.clientHeight * 0.3); };
  const loop = ts => {
    if (!last) last = ts; const dt = Math.min(0.1, (ts - last) / 1000); last = ts;
    if (!ctx.paused() && !rivalDone && !over) { rival += rcps * dt; pos(rv, rival / total); if (rival >= total) { rivalDone = true; ui.toast('Botty đã về đích, cố lên về nốt nào!'); } }
    raf = requestAnimationFrame(loop);
  };
  pos(me, 0); pos(rv, 0); mark();
  return {
    mode: 'text',
    start() { stage.querySelector('#road').classList.add('go'); raf = requestAnimationFrame(loop); },
    destroy() { cancelAnimationFrame(raf); },
    next: () => nextChar(words[wi], input.value),
    text(v) {
      if (over || wi >= words.length) return;
      const r = m(v, words[wi]);
      if (r === 'done') {
        doneC += words[wi].length + 1; wi++; input.value = ''; input.classList.remove('err'); sfx('ok');
        pos(me, doneC / total); ui.prog(wi / words.length); mark();
        if (wi >= words.length) {
          over = true; cancelAnimationFrame(raf); stage.querySelector('#road').classList.remove('go');
          const won = !rivalDone; if (won) { say(stage, 'Về nhất!', 40, 45); sfx('win'); } else sfx('lose');
          setTimeout(() => ctx.end({ won, msg: won ? 'Bạn thắng cuộc đua!' : 'Botty về trước, lần sau nhanh hơn nhé!' }), 900);
        }
      } else {
        if (r === 'err') sfx('err');
        input.classList.toggle('err', r === 'err'); mark(r === 'err');
      }
    },
  };
}

/* G05 – Chiến đấu vũ trụ: gõ đúng từ để bắn hạ thiên thạch người ngoài hành tinh. */
const ALC = ['#7fe3b5', '#ff8fc8', '#ffbe6b', '#8fd0ff', '#c9b6ff'];
function space(ctx) {
  const { stage, lesson, typer, ui, input, player } = ctx;
  let queue = lesson.words.slice().sort(() => Math.random() - 0.5);
  while (queue.length < 8) queue = queue.concat(lesson.words);
  queue = queue.slice(0, Math.max(8, lesson.words.length));
  const total = queue.length, mul = { kids: 0.8, student: 1, pro: 1.4 }[player.mode] || 1;
  const interval = clamp(3800 - lesson.world_id * 280, 1600, 4200) / mul, fall = clamp(16 - lesson.world_id, 9, 15) / mul;
  let en = [], hearts = 5, cleared = 0, raf = 0, last = 0, spawnT = 0, bad = false, over = false, ai = 0;
  stage.innerHTML = SCENE.space() + `<div class="hearts" id="hearts"></div><div class="counter" id="sc">Hạ gục: 0/${total}</div>
    <svg class="fx" id="fx" viewBox="0 0 100 56.25" preserveAspectRatio="none"></svg><div class="rocket" id="can">${sprite.rocket()}</div>
    ${spriteHTML(player.character, 'idle', 'sprite-actor', 'id="buddy" style="left:1cqw;bottom:0;width:20cqw"')}`;
  const hd = () => { stage.querySelector('#hearts').innerHTML = Array.from({ length: 5 }, (_, i) => ICON.heart(i < hearts)).join(''); }; hd();
  const can = stage.querySelector('#can'), buddy = stage.querySelector('#buddy'); preloadSprites(player.character);
  const spawn = () => {
    if (!queue.length || en.length >= 4) return;
    const w = queue.shift(); let x = 12 + Math.random() * 76;
    for (let t = 0; t < 6 && en.some(e => Math.abs(e.x - x) < 16 && e.y < 20); t++) x = 12 + Math.random() * 76;
    const el = document.createElement('div'); el.className = 'al'; el.style.left = x + '%'; el.style.top = '-14%';
    el.innerHTML = sprite.alien(ALC[ai % 5], ai) + '<div class="wl"><b></b><span></span></div>'; ai++;
    el.querySelector('span').textContent = w; stage.appendChild(el); en.push({ w, x, y: -14, el });
  };
  const kill = e => {
    en = en.filter(x => x !== e);
    const fx = stage.querySelector('#fx'); const ln = document.createElementNS('http://www.w3.org/2000/svg', 'line');
    [['x1', 50], ['y1', 46], ['x2', e.x], ['y2', (e.y + 8) * 0.5625], ['stroke', '#7fe8ff'], ['stroke-width', '0.9'], ['stroke-linecap', 'round']].forEach(([k, v]) => ln.setAttribute(k, v));
    fx.appendChild(ln); setTimeout(() => ln.remove(), 180);
    can.style.transform = `translateX(-50%) rotate(${clamp((e.x - 50) * 1.1, -55, 55)}deg)`;
    e.el.classList.add('boom'); burst(stage, e.x, e.y + 6, ['#ffd23f', '#ff8fc8', '#7fe3ff']); setTimeout(() => e.el.remove(), 360);
    setAnim(buddy, 'action', { fps: 18, then: 'idle' });
    cleared++; stage.querySelector('#sc').textContent = `Hạ gục: ${cleared}/${total}`; ui.prog(cleared / total); sfx('pop');
    if (cleared % 5 === 0) say(stage, rand(PRAISE), e.x - 6, Math.max(5, e.y));
  };
  const finish = won => {
    if (over) return; over = true; cancelAnimationFrame(raf);
    if (won) { sfx('win'); setAnim(buddy, 'success'); say(stage, 'Vũ trụ an toàn!', 36, 40); } else { sfx('lose'); setAnim(buddy, 'fail'); say(stage, 'Hết tim rồi!', 38, 40); }
    setTimeout(() => ctx.end({ won, fail: !won, msg: won ? 'Bạn đã bảo vệ vũ trụ!' : 'Hết tim rồi. Thử lại chậm hơn một chút nhé!' }), 900);
  };
  const miss = e => { en = en.filter(x => x !== e); e.el.remove(); queue.push(e.w); hearts--; hd(); sfx('err'); setAnim(buddy, 'fail', { fps: 12, then: 'idle' }); restart(stage, 'hurt'); if (hearts <= 0) finish(false); };
  const loop = ts => {
    if (!last) last = ts; const dt = Math.min(0.05, (ts - last) / 1000); last = ts;
    if (!ctx.paused() && !over) {
      spawnT -= dt * 1000; if (spawnT <= 0) { spawn(); spawnT = interval; }
      en.forEach(e => { e.y += (90 / fall) * dt; e.el.style.top = e.y + '%'; });
      en.filter(e => e.y >= 70).forEach(miss);
      if (!over && !queue.length && !en.length) finish(true);
    }
    raf = requestAnimationFrame(loop);
  };
  const lowest = list => list.slice().sort((a, b) => b.y - a.y)[0];
  const target = () => { const v = strip(NFC(input.value)); return lowest(en.filter(e => strip(e.w).startsWith(v))) || lowest(en); };
  return {
    mode: 'text',
    start() { raf = requestAnimationFrame(loop); },
    destroy() { cancelAnimationFrame(raf); over = true; },
    next: () => { const t = target(); return t ? nextChar(t.w, input.value) : null; },
    text(raw) {
      if (over) return;
      const v = NFC(raw); typer.tick();
      const hit = en.find(e => NFC(e.w) === v || (/\s$/.test(v) && NFC(e.w) === v.trimEnd()));
      if (hit) {
        typer.hit(hit.w.length + 1); [...hit.w].forEach(c => typer.mark(c, true)); bad = false;
        input.value = ''; input.classList.remove('err');
        en.forEach(e => { e.el.querySelector('b').textContent = ''; e.el.querySelector('span').textContent = e.w; });
        kill(hit); return;
      }
      const sv = strip(v); const c = v ? en.filter(e => strip(e.w).startsWith(sv)) : [];
      en.forEach(e => { const ok = c.includes(e); e.el.querySelector('b').textContent = ok ? e.w.slice(0, v.length) : ''; e.el.querySelector('span').textContent = ok ? e.w.slice(v.length) : e.w; });
      if (!v || c.length) { bad = false; input.classList.remove('err'); return; }
      if (!bad) {
        bad = true; typer.miss();
        const t = lowest(en); if (t) { const st = strip(t.w); let i = 0; while (i < sv.length && sv[i] === st[i]) i++; typer.mark(t.w[i] || '', false); ui.flash(t.w[i]); }
        sfx('err');
      }
      input.classList.add('err');
    },
  };
}

export const GAMES = { g1: adventure, g2: frog, g3: robot, g4: race, g5: space };
