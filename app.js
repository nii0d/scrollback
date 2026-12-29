{
  const $ = id => document.getElementById(id);
  const { readFile, parseFiles, years, compute, ExportError } = window.Wrapped;
  const C = { ink: 'currentColor', hi: '#ffffff' }; // charts take their slide's accent; the winner is white
  const SHAPE = { guess: 'arcs', dial: 'rings', week: 'rays', likes: 'rings', race: 'arcs', rank: 'rays', again: 'rings', type: 'arcs', card: 'arcs' };
  const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const WEEK = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

  const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
  const num = n => Math.round(n).toLocaleString('en');
  const many = (n, one, more = one + 's') => `${num(n)} ${n === 1 ? one : more}`;
  const hour = h => `${h % 12 || 12}${h < 12 ? 'am' : 'pm'}`;
  const clockTime = t => { const d = new Date(t), h = d.getHours(); return `${h % 12 || 12}:${String(d.getMinutes()).padStart(2, '0')}${h < 12 ? 'am' : 'pm'}`; };
  const day = (t, zone) => new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', timeZone: zone });
  const length = ms => {
    const m = Math.max(1, Math.round(ms / 6e4));
    return m < 60 ? many(m, 'minute') : `${Math.floor(m / 60)}h ${m % 60}m`;
  };
  const hoursText = h => (h < 10 ? (Math.round(h * 10) / 10).toString() : num(h));
  // kind and v let the number count up; see COUNT in motion.js
  const big = (t, kind = '', v = 0) => `<span class="big" data-kind="${kind}" data-v="${v}" data-t="${esc(t)}" style="--n:${Math.max(3, String(t).length + (String(t).match(/[mw]/g) || []).length * .5)}">${esc(t)}</span>`;
  const word = t => `<span class="word" data-t="${esc(t)}" style="--w:${Math.max(...String(t).split(' ').map(x => x.length))}">${esc(t)}</span>`;
  const svg = (w, h, body, label) => `<svg viewBox="0 0 ${w} ${h}" ${label ? `role="img" aria-label="${esc(label)}"` : ''}>${body}</svg>`;
  const tiktokLink = (url, text) => /^https:\/\/(www\.)?tiktok(v)?\.com\//.test(url) ? `<a href="${esc(url)}" target="_blank" rel="noopener">${text}</a>` : '';

  // ---------- pictures ----------

  // Rows of upright video tiles
  function tiles(count, colour, columns) {
    const cols = columns || Math.max(4, Math.ceil(Math.sqrt(count * 1.7)));
    const rows = Math.ceil(count / cols);
    let b = '';
    for (let i = 0; i < count; i++) b += `<rect class="tile" x="${(i % cols) * 10}" y="${Math.floor(i / cols) * 16}" width="8" height="14" rx="1.8" fill="${colour(i)}"/>`;
    return svg(cols * 10 - 2, rows * 16 - 2, b);
  }

  function heat(s) {
    const top = Math.max(...s.days);
    let b = '', star = '';
    const cols = Array(31).fill('');
    for (let m = 0; m < 12; m++) {
      b += `<text x="0" y="${m * 21 + 13}" font-size="11">${MONTHS[m].slice(0, 3)}</text>`;
      const len = new Date(s.year, m + 1, 0).getDate();
      for (let d = 0; d < len; d++) {
        const v = s.days[m * 31 + d];
        const best = m === s.topDay.month && d + 1 === s.topDay.date;
        const r = `<rect ${best ? 'class="best"' : ''} x="${32 + d * 10}" y="${m * 21}" width="8" height="18" rx="2" fill="${best ? C.hi : C.ink}" ${best ? `stroke="${C.hi}" stroke-width="1"` : `opacity="${v ? (.2 + .8 * Math.sqrt(v / top)).toFixed(2) : .07}"`}/>`;
        if (best) star = r; else cols[d] += r;
      }
    }
    b += cols.map(c => `<g class="col">${c}</g>`).join('') + star;
    return svg(342, 251, b, `Every day of ${s.year}, darker where more videos were watched`);
  }

  // A 24-hour dial, midnight at the top
  function dial(s, fill = C.ink) {
    const top = Math.max(...s.hours);
    const at = (a, r) => `${(150 + r * Math.sin(a)).toFixed(1)} ${(150 - r * Math.cos(a)).toFixed(1)}`;
    let b = '';
    s.hours.forEach((v, h) => {
      const a = h / 24 * 2 * Math.PI, z = a + 2 * Math.PI / 24 - .035, r = 44 + 78 * v / top;
      b += `<path class="hr${h === s.topHour ? ' top' : ''}" d="M${at(a, 40)}L${at(a, r)}A${r} ${r} 0 0 1 ${at(z, r)}L${at(z, 40)}A40 40 0 0 0 ${at(a, 40)}Z" fill="${h === s.topHour ? C.hi : fill}"/>`;
    });
    [[150, 16, '12am'], [282, 154, '6am'], [150, 295, '12pm'], [18, 154, '6pm']].forEach(([x, y, t]) => { b += `<text x="${x}" y="${y}" font-size="12" text-anchor="middle">${t}</text>`; });
    b += `<path class="hand" data-h="${s.topHour}" d="M150 150V24" stroke="${C.ink}" stroke-width="5" stroke-linecap="round"/>`;
    return svg(300, 300, b, `Videos by hour of the day, busiest at ${hour(s.topHour)}`);
  }

  // One disc per full day spent watching, plus a slice for the rest
  function discs(hours) {
    const unit = hours >= 24 ? 24 : 1, total = hours / unit, n = Math.max(1, Math.ceil(total));
    const cols = Math.ceil(Math.sqrt(n));
    let b = '';
    for (let i = 0; i < n; i++) {
      const x = (i % cols) * 24 + 11, y = Math.floor(i / cols) * 24 + 11, part = Math.min(1, total - i);
      b += `<g class="disc"><circle cx="${x}" cy="${y}" r="10" fill="${C.ink}" opacity=".14"/>`;
      if (part >= .999) b += `<circle cx="${x}" cy="${y}" r="10" fill="${C.ink}"/>`;
      else {
        const a = part * 2 * Math.PI;
        b += `<path d="M${x} ${y}V${y - 10}A10 10 0 ${part > .5 ? 1 : 0} 1 ${(x + 10 * Math.sin(a)).toFixed(2)} ${(y - 10 * Math.cos(a)).toFixed(2)}Z" fill="${C.ink}"/>`;
      }
      b += '</g>';
    }
    return svg(cols * 24 - 2, Math.ceil(n / cols) * 24 - 2, b);
  }

  function week(s) {
    const top = Math.max(...s.weekdays);
    return svg(300, 260, [1, 2, 3, 4, 5, 6, 0].map((d, i) => {
      const h = Math.max(4, 210 * s.weekdays[d] / top);
      return `<rect class="bar${d === s.topWeekday ? ' top' : ''}" x="${i * 43 + 2}" y="${225 - h}" width="38" height="${h}" rx="7" fill="${d === s.topWeekday ? C.hi : C.ink}"/><text x="${i * 43 + 21}" y="248" font-size="13" text-anchor="middle">${WEEK[d].slice(0, 3)}</text>`;
    }).join(''), `Videos by day of the week, most on ${WEEK[s.topWeekday]}`);
  }

  // The longest session as a barcode: one line for every video, wrapped onto rows
  function barcode(l) {
    const rows = 5, span = Math.max(1, l.end - l.start);
    let b = '';
    const lines = Array(rows).fill('').map((_, r) => `<rect x="0" y="${r * 52}" width="300" height="44" rx="4" fill="${C.ink}" opacity=".14"/>`);
    for (const t of l.times) {
      const p = Math.min(.9999, (t - l.start) / span) * rows, r = Math.floor(p);
      lines[r] += `<rect x="${((p - r) * 298.5).toFixed(1)}" y="${r * 52}" width="1.5" height="44" fill="${C.ink}"/>`;
    }
    b += lines.map(x => `<g class="line">${x}</g>`).join('');
    b += `<text x="0" y="272" font-size="13">${clockTime(l.start)}</text><text x="300" y="272" font-size="13" text-anchor="end">${clockTime(l.end)}</text>`;
    return svg(300, 278, b, `${l.count} videos between ${clockTime(l.start)} and ${clockTime(l.end)}`);
  }

  const rank = (list, unit) => `<ol class="rank">${list.map(([t, c], i) => `<li style="--i:${i}"><b>${esc(t)}</b><span>${many(c, unit)}</span></li>`).join('')}</ol>`;

  // Hashtags as bars that race through the year (see race in motion.js)
  function race(s) {
    const top = s.topTags[0][1], used = s.tagRace.map(c => c.findIndex(n => n > 0));
    return `<div class="racebox"><p class="month">Whole year</p><ol class="race" data-first="${Math.min(...used)}" data-last="${new Date(s.last).getMonth()}">${s.topTags.map(([t, n], i) =>
      `<li data-c="${JSON.stringify(s.tagRace[i])}"><i style="width:${n / top * 100}%"></i><b>${esc(t)}</b><em>${num(n)}</em></li>`).join('')}</ol></div>`;
  }

  // ---------- slides ----------

  function build(s, sample) {
    const out = [];
    const add = (kind, colour, copy, art) => out.push({ kind, colour, copy, art });
    const soFar = s.year === new Date().getFullYear() ? ' so far' : '';

    add('opener', 'coral', `<h2>Your year on TikTok${soFar} ${big(s.year, 'year', s.year)}</h2>
      <p>${sample ? 'This is invented sample data. ' : ''}${s.partial ? `TikTok's file only goes back to ${day(s.first)}, so this covers the time since then. ` : ''}Swipe up to start.</p>`, heatPoster(s));

    const per = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000].find(p => s.videos / p <= 240) || 10000;
    add('tiles', 'lilac', `<h2>You watched ${big(num(s.videos), 'num', s.videos)} ${s.videos === 1 ? 'video' : 'videos'}</h2>
      <p>${per > 1 ? `Each tile is ${per} videos. ` : ''}That is ${many(s.videos / Math.max(1, s.activeDays), 'video')} on every day you opened the app.</p>`,
      tiles(Math.ceil(s.videos / per), () => C.ink));

    const h = s.watchHours, days = h / 24;
    const amounts = [...new Set([h * .45, h, h * 1.9].map(hoursText))];
    const order = s.videos % 3;
    const options = amounts.slice(order).concat(amounts.slice(0, order));
    add('guess', 'lime', `<div class="ask"><h2>How many hours do you think that took?</h2><p>Pick one to see the answer.</p></div>
      <div class="answer" data-real="${hoursText(h)}" hidden><h2><span class="verdict"></span> You watched for about ${big(hoursText(h), h < 10 ? 'dec' : 'num', h)} hours</h2>
      <p>${days >= 1 ? `That is ${days.toFixed(1)} full days, one disc for each. ` : 'Each disc is one hour. '}TikTok does not record watch time, so this is estimated from the gaps between videos.</p></div>`,
      `<div class="ask guess">${options.map(o => `<button type="button" data-guess="${o}">${o} hours</button>`).join('')}</div><div class="answer" hidden style="width:100%;height:100%">${discs(h).replace('<svg', '<svg style="width:100%;height:100%"')}</div>`);

    add('heat', 'coral', `<h2>Your biggest day was ${word(`${s.topDay.date} ${MONTHS[s.topDay.month]}`)}</h2>
      <p>${many(s.topDay.count, 'video')} in one day. ${s.streak > 1 ? `Your longest streak ran ${s.streak} days, from ${day(s.streakStart, 'UTC')} to ${day(s.streakEnd, 'UTC')}. ` : ''}${s.daysCovered > s.activeDays ? `You took ${many(s.daysCovered - s.activeDays, 'day')} off.` : 'You never took a day off.'}</p>`, heat(s));

    add('dial', 'lilac', `<h2>Your scroll hour is ${big(hour(s.topHour), 'hour', s.topHour)}</h2>
      <p>${s.nightShare >= .1 ? `${Math.round(s.nightShare * 100)}% of your videos played between midnight and 5am.` : `Only ${Math.round(s.nightShare * 100)}% of your videos played between midnight and 5am. Good sleeper.`}</p>`, dial(s));

    add('week', 'lime', `<h2>You belong to TikTok on ${word(WEEK[s.topWeekday] + 's')}</h2>
      <p>${num(s.weekdays[s.topWeekday])} of your videos played on a ${WEEK[s.topWeekday]}.</p>`, week(s));

    if (s.longest.count >= 10) add('barcode', 'ice', `<h2>Your longest sitting lasted ${big(length(s.longest.ms), 'mins', s.longest.ms / 6e4)}</h2>
      <p>On ${day(s.longest.start)} you watched ${num(s.longest.count)} videos without a ten-minute break. Each line is one of them.</p>`, barcode(s.longest));

    if (s.likes) add('likes', 'coral', s.likeEvery
      ? `<h2>You liked 1 in every ${big(num(s.likeEvery), 'num', s.likeEvery)} videos</h2><p>${many(s.likes, 'like')} in total${s.faves ? `, and ${many(s.faves, 'video')} saved to favourites` : ''}. ${tiktokLink(s.firstLike.link, 'Open the first one you liked')}</p>`
      : `<h2>You liked ${big(num(s.likes), 'num', s.likes)} videos</h2><p>${tiktokLink(s.firstLike.link, 'Open the first one you liked')}</p>`,
      tiles(Math.min(200, s.likeEvery || s.likes), i => i === 0 ? C.hi : C.ink));

    if (s.topTags.length >= 3) add('race', 'lilac', `<h2>Your feed kept bringing you ${word(s.topTags[0][0])}</h2>
      <p>These are the hashtags that came up most in the captions of videos you watched.</p>`, race(s));

    if (s.searches >= 3) add('rank', 'lime', `<h2>You searched ${big(num(s.searches), 'num', s.searches)} times</h2>
      <p>${s.uniqueSearches < s.searches ? `For ${many(s.uniqueSearches, 'different thing')}. You came back to these the most.` : 'Never for the same thing twice.'}</p>`, rank(s.topSearches, 'time'));

    if (s.rewatch) add('again', 'ice', `<h2>One video got you ${big(num(s.rewatch.count), 'num', s.rewatch.count)} times</h2>
      <p>No other video came round as often. ${tiktokLink(s.rewatch.link, 'Watch it again')}</p>`, tiles(Math.min(200, s.rewatch.count), () => C.ink));

    const facts = [
      [s.topFriend && s.topFriend[0], 'was your most active chat'],
      [s.messages, s.messages === 1 ? 'message sent and received' : 'messages sent and received'],
      [s.shares, s.shares === 1 ? 'video shared' : 'videos shared'],
      [s.comments, s.comments === 1 ? 'comment left' : 'comments left'],
      [s.topEmoji && s.topEmoji[0], s.topEmoji && `used ${many(s.topEmoji[1], 'time')} in comments`],
      [s.followed, s.followed === 1 ? 'new account followed' : 'new accounts followed'],
      [s.posts, s.posts === 1 ? 'video posted' : 'videos posted']
    ].filter(f => f[0]);
    if (facts.length >= 2) add('facts', 'coral', '<h2>You did not scroll alone</h2>',
      `<dl class="facts">${facts.map(([v, t]) => `<div><dt>${t}</dt><dd data-v="${typeof v === 'number' ? v : 0}" style="overflow-wrap:anywhere">${typeof v === 'number' ? num(v) : esc(v)}</dd></div>`).join('')}</dl>`);

    add('type', 'lime', `<h2>That makes you ${word(s.type.name.replace(/^The/, 'the'))}</h2><p>${esc(s.type.why)}</p>`, dial(s));

    add('card', 'lilac', `<h2>Show your friends</h2><p>The card has your totals only. No searches, names or links.</p>
      <div class="actions"><button type="button" class="button" id="save" disabled>Save card</button><button type="button" class="link" id="again">Back to the start</button></div><p id="saved" role="status"></p>`,
      '<img id="card" width="1080" height="1920" alt="Your share card">');
    return out;
  }

  // Opening picture: twelve months as bars of tiles
  function heatPoster(s) {
    const m = Array.from({ length: 12 }, (_, i) => s.days.slice(i * 31, i * 31 + 31).reduce((a, b) => a + b, 0));
    const top = Math.max(...m);
    let b = '';
    m.forEach((v, i) => {
      const n = v ? Math.max(1, Math.round(12 * v / top)) : 0;
      for (let k = 0; k < n; k++) b += `<rect class="drop" data-m="${i}" data-k="${k}" x="${i * 25}" y="${(11 - k) * 21}" width="21" height="18" rx="4" fill="${C.ink}"/>`;
      b += `<text x="${i * 25 + 10.5}" y="268" font-size="12" text-anchor="middle">${MONTHS[i][0]}</text>`;
    });
    return svg(296, 272, b, 'Videos watched each month');
  }

  // ---------- share card ----------

  async function drawCard(s, cv) {
    const g = cv.getContext('2d');
    try { await Promise.all([document.fonts.load('900 100px Anybody'), document.fonts.load('700 40px Anybody')]); } catch (e) { /* falls back to Arial */ }
    const text = (t, x, y, size, weight = 900, stretch = 'normal', max = 920) => {
      if ('fontStretch' in g) g.fontStretch = stretch;
      do { g.font = `${weight} ${size}px Anybody, Arial, sans-serif`; size -= 2; } while (g.measureText(t).width > max && size > 20);
      g.fillText(t, x, y);
    };
    const ACCENT = '#aeaaf9', INK = '#141414';
    g.fillStyle = INK; g.fillRect(0, 0, 1080, 1920);
    const glow = window.Flow.still(540, 960, { palette: 'lilac', shape: 'arcs' });
    if (glow) { g.imageSmoothingQuality = 'high'; g.drawImage(glow, 0, 0, 1080, 1920); }
    g.textAlign = 'center';
    g.fillStyle = ACCENT;
    text(`My TikTok year, ${s.year}`, 540, 385, 50, 800, 'expanded');
    text(s.type.name, 540, 495, 104, 900, 'expanded');

    // The dial, as on the slide
    const top = Math.max(...s.hours);
    s.hours.forEach((v, h) => {
      const a = h / 24 * 2 * Math.PI - Math.PI / 2, z = a + 2 * Math.PI / 24 - .035;
      g.fillStyle = h === s.topHour ? '#ffffff' : ACCENT;
      g.beginPath(); g.arc(540, 800, 95 + 165 * v / top, a, z); g.arc(540, 800, 86, z, a, true); g.fill();
    });

    [[num(s.videos), 'videos watched'], [`${hoursText(s.watchHours)} h`, 'watched, estimated'],
     [hour(s.topHour), 'busiest hour'], [`${s.topDay.date} ${MONTHS[s.topDay.month].slice(0, 3)}`, 'biggest day'],
     [many(s.streak, 'day'), 'longest streak'], [length(s.longest.ms).replace(' minutes', ' min'), 'longest sitting']
    ].forEach(([v, l], i) => {
      const x = 300 + (i % 2) * 480, y = 1170 + Math.floor(i / 2) * 165;
      g.fillStyle = ACCENT; text(v, x, y, 84, 900, 'normal', 430);
      g.fillStyle = '#ffffff'; text(l, x, y + 52, 34, 600, 'normal', 430);
    });
    g.fillStyle = INK;
    g.fillStyle = ACCENT; text('Made with Scrollback', 540, 1640, 32, 700);
  }

  // The card is shown as an image, so pressing and holding it also saves it on phones.
  let card = null;
  async function makeCard(s) {
    const cv = document.createElement('canvas');
    cv.width = 1080; cv.height = 1920;
    await drawCard(s, cv);
    const blob = await new Promise(r => cv.toBlob(r, 'image/png'));
    if (!blob || !data || !$('card') || +$('year').value !== s.year) return;
    if (card) URL.revokeObjectURL(card.url);
    card = { file: new File([blob], `my-tiktok-year-${s.year}.png`, { type: 'image/png' }), url: URL.createObjectURL(blob) };
    $('card').src = card.url;
    $('save').disabled = false;
    if (canShare()) $('save').textContent = 'Share card';
  }

  const touch = matchMedia('(pointer: coarse)');
  const canShare = () => !window.claude && touch.matches && !!navigator.canShare && navigator.canShare({ files: [card.file] });

  // The file is ready before the tap: phones only open the share sheet straight from one.
  async function saveCard() {
    const say = t => { const el = $('saved'); if (el) el.textContent = t; };
    if (canShare()) {
      try { await navigator.share({ files: [card.file] }); } catch (e) {
        if (e.name !== 'AbortError') say('Sharing did not open. Press and hold the card to save it.');
      }
      return;
    }
    if (window.claude && window.claude.use) {
      const dl = await window.claude.use('downloads');
      if (!dl) return say('Saving is not available here. Take a screenshot of the card instead.');
      try { await dl.save({ filename: card.file.name, data: card.file }); say('Card saved.'); } catch (e) { say('The card was not saved. Try again, or take a screenshot.'); }
      return;
    }
    const a = document.createElement('a');
    a.href = card.url; a.download = card.file.name; a.click();
    say(touch.matches ? 'Check your downloads. If it is not there, press and hold the card to save it.' : 'Card saved to your downloads.');
  }

  // ---------- running the story ----------

  const box = $('slides');
  let lastSlide = 0, data = null, isSample = false, watcher = null, opener = null;
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  const index = () => Math.round(box.scrollTop / (box.clientHeight || 1));
  const go = i => box.scrollTo({ top: i * box.clientHeight, behavior: still.matches ? 'auto' : 'smooth' });

  function update() {
    const n = box.children.length, i = index();
    $('progress').style.height = (i + 1) / n * 100 + '%';
    $('prev').disabled = i <= 0;
    $('next').disabled = i >= n - 1;
  }

  function show(year) {
    const s = compute(data, year);
    box.innerHTML = build(s, isSample).map(x =>
      `<section class="slide is-${x.kind}" data-kind="${x.kind}" data-colour="${x.colour}" style="--a:var(--${x.colour})">${x.kind === 'card' ? `<div class="bits" aria-hidden="true">${'<i></i>'.repeat(28)}</div>` : ''}<div class="in"><div class="copy">${x.copy}</div><div class="art">${x.art}</div></div></section>`).join('');
    box.scrollTop = 0; lastSlide = 0; lastHeight = box.clientHeight;
    if (watcher) watcher.disconnect();
    const slides = [...box.children];
    slides.forEach(Motion.split);
    window.Flow.story(box, slides.map(x => ({ palette: x.dataset.colour, shape: SHAPE[x.dataset.kind] || 'flow', lift: x.dataset.kind === 'opener' ? .42 : 0 })));
    slides.slice(0, 2).forEach(x => Motion.arm(x));
    // Play a slide when it fills the screen, keep its neighbours on their first frame, and rewind it once it has gone
    watcher = new IntersectionObserver(es => es.forEach(e => {
      const x = e.target, i = slides.indexOf(x);
      if (e.intersectionRatio >= .55) {
        Motion.play(x);
        for (const y of [slides[i - 1], slides[i + 1]]) if (y && !Motion.armed(y)) Motion.arm(y);
      } else if (!e.isIntersecting && Motion.armed(x)) Motion.arm(x);
    }), { root: box, threshold: [0, .55] });
    for (const el of box.children) watcher.observe(el);
    $('save').onclick = saveCard;
    $('again').onclick = () => go(0);
    makeCard(s);
    update();
  }

  function open(d, sample) {
    data = d; isSample = sample; opener = document.activeElement;
    const ys = years(d);
    $('year').innerHTML = ys.map(y => `<option>${y.year}</option>`).join('');
    $('yearbox').hidden = ys.length < 2;
    $('home').hidden = true; $('story').hidden = false;
    document.documentElement.classList.add('open');
    // Lets the phone's back button close the story instead of leaving the site
    if (!window.claude && !(history.state && history.state.story)) history.pushState({ story: 1 }, '');
    // In early January the new year is nearly empty, so start on the one just finished.
    const start = ys.length > 1 && ys[0].count < ys[1].count * .1 ? ys[1].year : ys[0].year;
    $('year').value = start;
    show(start);
    box.focus();
  }

  function leave() {
    if (history.state && history.state.story) history.back(); else close();
  }

  function close() {
    document.documentElement.classList.remove('open');
    $('story').hidden = true; $('home').hidden = false;
    window.Flow.home();
    box.innerHTML = ''; data = null; $('file').value = '';
    if (opener) opener.focus();
  }

  function status(t, bad) { $('status').textContent = t; $('status').className = bad ? 'bad' : ''; }

  async function load(file) {
    if (!file) return;
    status('Reading your file…');
    await new Promise(r => setTimeout(r, 60)); // let the message appear before the heavy work
    try {
      const d = await readFile(file);
      status('');
      open(d, false);
    } catch (e) {
      console.error(e);
      status(e instanceof ExportError ? e.message : 'This file could not be opened. Check it is the zip or .json from TikTok, then try again.', true);
      $('file').value = '';
    }
  }

  let lastHeight = 0;
  // Turning the phone, or its address bar sliding away, changes the height. Stay on the same slide.
  box.addEventListener('scroll', () => {
    if (box.clientHeight !== lastHeight) return;
    lastSlide = index(); update();
  }, { passive: true });
  new ResizeObserver(() => {
    if ($('story').hidden || !box.clientHeight || box.clientHeight === lastHeight) return;
    lastHeight = box.clientHeight;
    box.scrollTo({ top: lastSlide * lastHeight, behavior: 'instant' });
    update();
  }).observe(box);
  box.addEventListener('click', e => {
    const b = e.target.closest('[data-guess]');
    if (!b) return;
    const slide = b.closest('.slide'), real = slide.querySelector('[data-real]').dataset.real;
    const n = x => +x.replace(/,/g, '');
    slide.querySelector('.verdict').textContent = b.dataset.guess === real ? 'Exactly right.' : n(b.dataset.guess) < n(real) ? 'More than that.' : 'Less than that.';
    slide.querySelectorAll('.ask').forEach(x => { x.hidden = true; });
    slide.querySelectorAll('.answer').forEach(x => { x.hidden = false; });
    const h = slide.querySelector('.answer h2');
    h.setAttribute('aria-label', `${slide.querySelector('.verdict').textContent} You watched for about ${real} hours`);
    Motion.arm(slide, { quick: true });
    Motion.play(slide);
    box.focus();
  });
  $('next').onclick = () => go(index() + 1);
  $('prev').onclick = () => go(index() - 1);
  $('close').onclick = leave;
  addEventListener('popstate', () => { if (!$('story').hidden) close(); });
  if (history.state && history.state.story) history.replaceState(null, '');
  $('year').onchange = e => show(+e.target.value);
  addEventListener('keydown', e => {
    if ($('story').hidden || e.target.tagName === 'SELECT') return;
    if (e.key === 'Escape') return leave();
    const onButton = /^(BUTTON|A)$/.test(e.target.tagName);
    const step = { ArrowDown: 1, ArrowRight: 1, PageDown: 1, ArrowUp: -1, ArrowLeft: -1, PageUp: -1 }[e.key] || (e.key === ' ' && !onButton ? 1 : 0);
    if (step) { e.preventDefault(); go(index() + step); }
  });

  const sampleData = () => parseFiles([{ name: 'sample.json', text: JSON.stringify(window.makeSample(new Date().getFullYear() - (new Date().getMonth() < 2 ? 1 : 0))) }]);
  $('sample').onclick = () => open(sampleData(), true);
  $('file').onchange = e => load(e.target.files[0]);
  addEventListener('dragover', e => { e.preventDefault(); document.body.classList.add('dragging'); });
  addEventListener('dragleave', e => { if (!e.relatedTarget) document.body.classList.remove('dragging'); });
  addEventListener('drop', e => {
    e.preventDefault(); document.body.classList.remove('dragging');
    if ($('story').hidden) load(e.dataTransfer.files[0]);
  });

  // The home picture is made of real slides, with fixed numbers so the page opens fast on phones
  const s = {
    hours: [16, 9, 2, 1, 1, 1, 2, 7, 3, 2, 2, 3, 8, 9, 3, 2, 3, 7, 4, 5, 9, 15, 24, 21], topHour: 22,
    weekdays: [30, 22, 21, 18, 20, 27, 26], topWeekday: 0,
    longest: { ms: 9720e3, count: 170, start: new Date(2026, 7, 15, 21, 39).getTime(), end: new Date(2026, 7, 16, 0, 21).getTime() }
  };
  let t = s.longest.start;
  s.longest.times = Array.from({ length: 170 }, (_, i) => { const x = t; t += 6e3 + (i * i * 7919) % 102e3; return x; });
  $('feed').innerHTML = [
    ['lime', 'You belong to TikTok on ' + WEEK[s.topWeekday] + 's', week(s)],
    ['lilac', 'Your scroll hour is ' + hour(s.topHour), dial(s)],
    ['ice', 'Your longest sitting lasted ' + length(s.longest.ms), barcode(s.longest)]
  ].map(([c, t, a]) => `<div style="--a:var(--${c})"><b>${t}</b>${a}</div>`).join('');
}
