// Slide animations. The page is complete without this file: every slide's normal state is its
// finished state, and each scene only plays towards it. Skipped when the person prefers less motion.
//
//   Motion.arm(slide)    hold the slide on its first frame, ready to play
//   Motion.play(slide)   run it
//   Motion.clear(slide)  drop everything and show the finished slide
(function () {
  'use strict';
  const OUT = 'cubic-bezier(.16,1,.3,1)';    // fast, then settles
  const POP = 'cubic-bezier(.34,1.56,.64,1)'; // overshoots a little
  const IN_OUT = 'cubic-bezier(.76,0,.24,1)';
  const COLOURS = { pink: '#ff6b98', aqua: '#74e4df', lemon: '#ffe45c', white: '#ffffff' };
  const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const TYPES = ['the night shift', 'the early scroller', 'the weekend binger', 'the heart giver', 'the investigator', 'the comment section', 'the fast thumb', 'the daily regular', 'the silent watcher', 'the steady scroller'];

  const still = matchMedia('(prefers-reduced-motion: reduce)');
  const usable = () => !still.matches && 'animate' in Element.prototype;
  const slow = p => 1 - (1 - p) ** 3;
  const comma = n => Math.round(n).toLocaleString('en');
  const scenes = new WeakMap();

  // How each kind of big value looks part-way through counting
  const COUNT = {
    num: (v, p) => comma(v * p),
    dec: (v, p) => (v * p).toFixed(1),
    year: (v, p) => String(Math.round(v - 12 * (1 - p))),
    hour: (v, p) => { const h = Math.round(v * p); return `${h % 12 || 12}${h < 12 ? 'am' : 'pm'}`; },
    mins: (v, p) => { const m = Math.max(1, Math.round(v * p)); return m < 60 ? `${m} min` : `${Math.floor(m / 60)}h ${m % 60}m`; }
  };

  // Wrap each word of a heading so it can rise out of its own line
  function split(root) {
    for (const h of root.querySelectorAll('h2')) {
      h.setAttribute('aria-label', h.textContent.replace(/\s+/g, ' ').trim());
      for (const n of [...h.childNodes]) {
        if (n.nodeType !== 3) continue;
        const f = document.createDocumentFragment();
        for (const part of n.textContent.split(/(\s+)/)) {
          if (!part.trim()) { f.append(part); continue; }
          const w = document.createElement('span'), i = document.createElement('span');
          w.className = 'w'; i.textContent = part; w.append(i); f.append(w);
        }
        n.replaceWith(f);
      }
    }
  }

  function scene(slide) {
    const anims = [], ticks = [];
    let end = 0, raf = 0, clock = null;
    const s = {
      state: 'armed',
      all: q => [...slide.querySelectorAll(q)].filter(e => !e.closest('[hidden]')),
      move(el, frames, delay, duration, easing = OUT) {
        const a = el.animate(frames, { delay, duration, easing, fill: 'backwards' });
        a.pause(); anims.push(a); end = Math.max(end, delay + duration);
      },
      loop(el, frames, delay, duration, easing = 'ease-in-out') {
        const a = el.animate(frames, { delay, duration, easing, iterations: Infinity });
        a.pause(); anims.push(a);
      },
      tween(delay, duration, fn) { ticks.push({ delay, duration, fn, p: 0 }); fn(0); end = Math.max(end, delay + duration); },
      ready() { clock = slide.animate([], { duration: end + 50 }); clock.pause(); anims.push(clock); },
      play() {
        s.state = 'played';
        anims.forEach(a => a.play());
        const tick = () => {
          const t = +clock.currentTime || 0;
          for (const k of ticks) {
            const p = Math.min(1, Math.max(0, (t - k.delay) / k.duration));
            if (p !== k.p) { k.p = p; k.fn(p); }
          }
          if (clock.playState !== 'finished') raf = requestAnimationFrame(tick);
        };
        tick();
      },
      clear() { cancelAnimationFrame(raf); anims.forEach(a => a.cancel()); ticks.forEach(k => k.fn(1)); }
    };
    return s;
  }

  // ---------- shared beats ----------

  // Rings of colour drain into a corner and uncover the slide
  function rings(s, slide) {
    const others = Object.keys(COLOURS).filter(c => c !== slide.dataset.colour);
    const n = [...slide.parentNode.children].indexOf(slide);
    const at = ['100% 100%', '0% 100%', '50% 50%', '100% 0%', '0% 0%'][n % 5];
    s.all('.rings i').forEach((el, i) => {
      el.style.background = COLOURS[others[(i + n) % 3]];
      s.move(el, [{ clipPath: `circle(150% at ${at})` }, { clipPath: `circle(0% at ${at})` }], 240 - i * 120, 900, IN_OUT);
    });
  }

  // Words rise in turn; the big value stretches from narrow to wide while it counts
  function words(s, start, hold = 0) {
    let t = start;
    for (const el of s.all('h2 .w > span, h2 .big, h2 .word')) {
      if (el.classList.contains('big')) {
        t += 80;
        s.move(el, [{ fontStretch: '50%', opacity: 0, transform: 'translateY(35%)' }, { opacity: 1, transform: 'none', offset: .25 }, { fontStretch: '150%' }], t, 1500);
        const f = COUNT[el.dataset.kind], v = +el.dataset.v, final = el.dataset.t;
        if (f) s.tween(t, 1500, p => { el.textContent = p === 1 ? final : f(v, slow(p)); });
        t += 260;
      } else if (el.classList.contains('word')) {
        t = Math.max(t + 80, hold);
        s.move(el, [{ transform: 'scale(.2) rotate(-8deg)', opacity: 0 }, { opacity: 1, offset: .3 }, { transform: 'none' }], t, 750, POP);
        t += 250;
      } else {
        s.move(el, [{ transform: 'translateY(115%)' }, { transform: 'none' }], t, 700);
        t += 65;
      }
    }
    s.all('.copy p, .copy .actions').forEach((p, i) => s.move(p, [{ opacity: 0, transform: 'translateY(16px)' }, { opacity: 1, transform: 'none' }], t + 250 + i * 120, 600));
    return t;
  }

  const popIn = [{ transform: 'scale(0)' }, { transform: 'none' }];

  // ---------- one picture per slide ----------

  const PICTURES = {
    // Blocks fall into place month by month, then a wave keeps running through them
    opener(s, t) {
      for (const r of s.all('.drop')) {
        const m = +r.dataset.m, k = +r.dataset.k;
        s.move(r, [{ transform: 'translateY(-300px)' }, { transform: 'none' }], t + m * 55 + k * 45, 620, 'cubic-bezier(.3,1.3,.6,1)');
        s.loop(r, [{ transform: 'none' }, { transform: 'translateY(-5px)', offset: .12 }, { transform: 'none', offset: .24 }, { transform: 'none' }], t + 1900 + m * 90, 2600);
      }
    },
    // Tiles fill the screen as the number climbs
    tiles(s, t) {
      const r = s.all('.tile'), gap = Math.min(110, 1300 / r.length);
      r.forEach((e, i) => s.move(e, popIn, t + i * gap, 380, POP));
    },
    // A single video keeps coming back round
    again(s, t) {
      const r = s.all('.tile'), gap = Math.min(110, 1500 / r.length);
      r.forEach((e, i) => s.move(e, [{ transform: 'translateY(60px) rotate(25deg) scale(.4)', opacity: 0 }, { opacity: 1, offset: .3 }, { transform: 'none' }], t + i * gap, 620, POP));
    },
    // Every tile lands, then the one you liked beats
    likes(s, t) {
      const r = s.all('.tile'), gap = Math.min(80, 1100 / r.length), liked = r.shift();
      r.forEach((e, i) => s.move(e, popIn, t + i * gap, 380, POP));
      const late = t + r.length * gap + 250;
      s.move(liked, [{ transform: 'scale(0) rotate(-90deg)' }, { transform: 'none' }], late, 700, POP);
      s.loop(liked, [{ transform: 'none' }, { transform: 'scale(1.16)', offset: .12 }, { transform: 'none', offset: .24 }, { transform: 'scale(1.1)', offset: .36 }, { transform: 'none', offset: .5 }, { transform: 'none' }], late + 800, 1500);
    },
    guess(s, t) {
      s.all('.guess button').forEach((b, i) => {
        s.move(b, [{ transform: `translateX(${i % 2 ? '' : '-'}120vw) rotate(${i % 2 ? 8 : -8}deg)` }, { transform: 'none' }], t + i * 130, 800, 'cubic-bezier(.2,1.25,.4,1)');
      });
      s.all('.disc').forEach((d, i, a) => s.move(d, popIn, 250 + i * Math.min(170, 1400 / a.length), 500, POP));
    },
    // The year fills in from the left, then your biggest day jumps out
    heat(s, t) {
      s.all('.col').forEach((g, i) => s.move(g, [{ opacity: 0, transform: 'translateY(-14px)' }, { opacity: 1, transform: 'none' }], t + i * 32, 420));
      for (const b of s.all('.best')) {
        s.move(b, [{ transform: 'scale(0)' }, { transform: 'scale(3.4)', offset: .55 }, { transform: 'none' }], t + 1250, 900, 'ease-out');
        s.loop(b, [{ transform: 'none' }, { transform: 'scale(1.7)' }, { transform: 'none' }], t + 2300, 1300);
      }
    },
    // A hand sweeps round the day and pulls the hours out behind it
    dial(s, t, slide) {
      const hrs = s.all('.hr'), sweep = 1500;
      hrs.forEach((e, i) => s.move(e, popIn, t + i / 24 * sweep, 550, POP));
      for (const h of s.all('.hand')) {
        const to = 360 + (+h.dataset.h + .5) * 15;
        s.move(h, [{ transform: 'rotate(0deg)', opacity: 1 }, { transform: `rotate(${to}deg)`, opacity: 1, offset: .88 }, { transform: `rotate(${to}deg)`, opacity: 0 }], t, sweep + 500, 'cubic-bezier(.4,0,.3,1)');
      }
      for (const e of s.all('.hr.top')) s.loop(e, [{ transform: 'none' }, { transform: 'scale(1.09)' }, { transform: 'none' }], t + sweep + 700, 1200);
    },
    // Every day shoots up together; the winner keeps bouncing
    week(s, t) {
      s.all('.bar').forEach((b, i) => {
        s.move(b, [{ transform: 'scaleY(0)' }, { transform: 'none' }], t + i * 90, 800, POP);
        if (b.classList.contains('top')) s.loop(b, [{ transform: 'none' }, { transform: 'scale(.95,1.05)', offset: .2 }, { transform: 'scale(1.04,.97)', offset: .4 }, { transform: 'none', offset: .6 }, { transform: 'none' }], t + 1700, 1500);
      });
    },
    // The sitting plays back line by line
    barcode(s, t) {
      s.all('.cover').forEach((c, i) => s.move(c, [{ transform: 'none' }, { transform: 'scaleX(0)' }], t + i * 330, 380, 'linear'));
    },
    // Hashtags overtake each other through the year. The title waits for the winner.
    race(s, t) {
      const list = s.all('.race')[0];
      if (!list) return;
      const rows = [...list.children], series = rows.map(r => JSON.parse(r.dataset.c));
      const bars = rows.map(r => r.querySelector('i')), counts = rows.map(r => r.querySelector('em'));
      const label = s.all('.month')[0], last = +list.dataset.last, first = +list.dataset.first;
      rows.forEach((r, i) => s.move(bars[i], [{ opacity: 0 }, { opacity: 1 }], t, 300));
      s.move(list, [{ opacity: 0 }, { opacity: 1 }], t - 200, 300);
      s.tween(t, 3400, p => {
        const m = first + p * (last + 1 - first), a = Math.floor(m), f = m - a;
        const v = series.map(c => { const x = a ? c[Math.min(11, a - 1)] : 0, y = c[Math.min(11, a)]; return x + (y - x) * f; });
        const top = Math.max(1, ...v), k = top * .02;
        v.forEach((x, i) => {
          // How many rivals are ahead, blended so rows glide past each other instead of jumping
          let place = 0;
          v.forEach((y, j) => { if (j !== i) place += 1 / (1 + Math.exp((x - y) / k)); });
          rows[i].style.transform = p === 1 ? '' : `translateY(${((place - i) * 100).toFixed(1)}%)`;
          bars[i].style.width = `${(Math.max(.04, x / top) * 100).toFixed(1)}%`;
          counts[i].textContent = comma(x);
        });
        if (label) label.textContent = p === 1 ? 'Whole year' : MONTHS[Math.min(last, a)];
      });
    },
    // Counts down to your top search
    rank(s, t) {
      s.all('.rank li').forEach((li, i, a) => s.move(li, [{ transform: 'translateX(110%)', opacity: 0 }, { opacity: 1, offset: .2 }, { transform: 'none' }], t + (a.length - 1 - i) * 330 + (i ? 0 : 250), i ? 650 : 900, i ? OUT : POP));
    },
    facts(s, t) {
      s.all('.facts div').forEach((d, i) => {
        s.move(d, [{ transform: `translateX(${i % 2 ? '' : '-'}110%)` }, { transform: 'none' }], t + i * 140, 800);
        const dd = d.querySelector('dd'), v = +dd.dataset.v;
        if (v) s.tween(t + i * 140, 1200, p => { dd.textContent = comma(v * slow(p)); });
      });
    },
    // Names flick past like a slot machine, slowing down until yours lands
    type(s, t, slide) {
      const w = s.all('.word')[0], mine = w.dataset.t, from = TYPES.indexOf(mine);
      let last = -1;
      w.style.height = ''; w.textContent = mine;
      const h = w.offsetHeight;
      s.tween(500, 2300, p => {
        const i = Math.floor(slow(p) * 16);
        if (p === 1) { w.textContent = mine; w.style.height = ''; w.style.overflow = ''; last = -1; return; }
        if (i === last) return;
        last = i; w.style.height = h + 'px'; w.style.overflow = 'hidden';
        w.textContent = TYPES[(Math.max(0, from) + 1 + i) % TYPES.length];
      });
      s.move(w, [{ transform: 'none' }, { transform: 'scale(1.14) rotate(-2deg)', offset: .35 }, { transform: 'none' }], 2800, 600, 'ease-out');
      s.all('.copy p').forEach(p => s.move(p, [{ opacity: 0 }, { opacity: 1 }], 3100, 500));
      PICTURES.dial(s, 1300, slide);
    },
    // The card spins in under a shower of tiles
    card(s, t) {
      const img = s.all('#card')[0];
      s.move(img, [{ transform: 'perspective(1400px) translateY(120%) rotateY(-200deg) rotate(-12deg)' }, { transform: 'perspective(1400px) rotateY(0deg)' }], t, 1300);
      s.loop(img, [{ transform: 'none' }, { transform: 'translateY(-7px) rotate(1.2deg)' }, { transform: 'none' }], t + 1500, 3600);
      s.all('.bits i').forEach((b, i) => {
        const x = (i * 37) % 100, turn = (i % 2 ? 1 : -1) * (300 + i * 23 % 400);
        b.style.left = x + '%'; b.style.background = ['#2b0b3f', COLOURS.pink, COLOURS.lemon, COLOURS.white][i % 4];
        s.move(b, [{ transform: 'translateY(-8vh)', opacity: 1 }, { transform: `translate(${(i * 53) % 90 - 45}px, 108vh) rotate(${turn}deg)`, opacity: 1 }], t + 500 + (i * 71) % 900, 1900 + (i * 97) % 1300, 'cubic-bezier(.3,.2,.7,1)');
      });
    }
  };

  // ---------- public ----------

  function clear(slide) {
    const s = scenes.get(slide);
    if (s) { scenes.delete(slide); s.clear(); }
  }

  function arm(slide, opts = {}) {
    clear(slide);
    if (!usable()) return;
    const s = scene(slide), kind = slide.dataset.kind, quick = opts.quick;
    scenes.set(slide, s);
    if (!quick) rings(s, slide);
    const start = quick ? 0 : 480;
    if (kind === 'type') {
      s.all('h2 .w > span').forEach((e, i) => s.move(e, [{ transform: 'translateY(115%)' }, { transform: 'none' }], 300 + i * 65, 600));
    } else words(s, start, kind === 'race' ? 4300 : 0);
    if (PICTURES[kind]) PICTURES[kind](s, start + 220, slide);
    s.ready();
  }

  function play(slide, opts) {
    const s = scenes.get(slide);
    if (s && s.state === 'played') return;
    if (!s) arm(slide, opts);
    if (scenes.has(slide)) scenes.get(slide).play();
  }

  // If a browser trips over a scene, show the finished slide instead of a half-built one
  const safe = f => (slide, opts) => { try { f(slide, opts); } catch (e) { console.error(e); clear(slide); } };

  window.Motion = { split, arm: safe(arm), play: safe(play), clear, armed: slide => scenes.has(slide) };
})();
