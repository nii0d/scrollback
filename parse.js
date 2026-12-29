// Reads a TikTok data export (.zip, .json or .txt) and turns it into yearly stats.
// Nothing here touches the network. Works in the browser and in Node (for test.js).
(function (root) {
  'use strict';

  class ExportError extends Error {}

  // ---------- opening the file ----------

  async function inflate(blob) {
    if (typeof DecompressionStream === 'undefined') throw new ExportError('This browser is too old to open zips. Unzip the file first, then choose the .json inside, or update your browser.');
    const stream = blob.stream().pipeThrough(new DecompressionStream('deflate-raw'));
    return new Response(stream).text();
  }

  // Minimal zip reader: finds the central directory, then unpacks only .json and .txt entries.
  async function readZip(file) {
    const tailStart = Math.max(0, file.size - 65557);
    const tail = new DataView(await file.slice(tailStart).arrayBuffer());
    let end = -1;
    for (let i = tail.byteLength - 22; i >= 0; i--) {
      if (tail.getUint32(i, true) === 0x06054b50) { end = i; break; }
    }
    if (end < 0) throw new ExportError('This zip looks incomplete. Download it from TikTok again and retry.');
    const count = tail.getUint16(end + 10, true);
    const dirSize = tail.getUint32(end + 12, true);
    const dirStart = tail.getUint32(end + 16, true);
    if (dirStart === 0xffffffff) throw new ExportError('This zip is too large to open here. Unzip it, then drop in the .json file from inside.');

    const dir = new DataView(await file.slice(dirStart, dirStart + dirSize).arrayBuffer());
    const names = new TextDecoder();
    const out = [];
    let sawHtml = false;
    for (let i = 0, p = 0; i < count && p + 46 <= dir.byteLength; i++) {
      const flags = dir.getUint16(p + 8, true);
      const method = dir.getUint16(p + 10, true);
      const size = dir.getUint32(p + 20, true);
      const nameLen = dir.getUint16(p + 28, true);
      const skip = dir.getUint16(p + 30, true) + dir.getUint16(p + 32, true);
      const offset = dir.getUint32(p + 42, true);
      const name = names.decode(new Uint8Array(dir.buffer, p + 46, nameLen));
      p += 46 + nameLen + skip;
      if (/\.html?$/i.test(name)) sawHtml = true;
      if (!/\.(json|txt)$/i.test(name) || /__MACOSX/.test(name)) continue;
      if (flags & 1) throw new ExportError('This zip is password protected. Unzip it, then drop in the .json file from inside.');
      const head = new DataView(await file.slice(offset, offset + 30).arrayBuffer());
      const start = offset + 30 + head.getUint16(26, true) + head.getUint16(28, true);
      const body = file.slice(start, start + size);
      out.push({ name, text: method === 0 ? await body.text() : await inflate(body) });
    }
    if (!out.length) {
      throw new ExportError(sawHtml
        ? 'This export is in HTML format. Request it again from TikTok and choose JSON.'
        : 'There is no TikTok data in this zip. Look for the file TikTok calls TikTok_Data.');
    }
    return out;
  }

  async function readFile(file) {
    const magic = new Uint8Array(await file.slice(0, 2).arrayBuffer());
    const isZip = magic[0] === 0x50 && magic[1] === 0x4b;
    const files = isZip ? await readZip(file) : [{ name: file.name || 'file.json', text: await file.text() }];
    return parseFiles(files);
  }

  // ---------- understanding the contents ----------

  const empty = () => ({ watch: [], like: [], fave: [], search: [], share: [], comment: [], chat: [], follower: [], following: [], post: [], me: '' });

  // TikTok has renamed its sections several times, so match on the whole path, loosely.
  function sectionOf(path) {
    const p = path.toLowerCase();
    if (/deleted|\blive\b|shop|purchase/.test(p)) return null;
    if (/chat history|direct message/.test(p)) return /group/.test(p) ? null : 'chat';
    if (/search/.test(p)) return 'search';
    if (/share history/.test(p)) return 'share';
    if (/like list|itemfavoritelist/.test(p)) return 'like';
    if (/favou?rite ?video/.test(p)) return 'fave';
    if (/favou?rite (sound|hashtag|effect|collection|comment)/.test(p)) return null;
    if (/following/.test(p)) return 'following';
    if (/follower|fanslist/.test(p)) return 'follower';
    if (/comment/.test(p)) return 'comment';
    if (/watch history|browsing history/.test(p)) return 'watch';
    if (/\bposts?\b|\bvideos?\/|\bvideos\b/.test(p)) return 'post';
    if (/(^|\/)videolist$/.test(p)) return 'watch';
    return null;
  }

  // Export times are UTC. Date.UTC keeps them as real instants, so getHours() is local later.
  function when(s) {
    const m = /(\d{4})-(\d\d)-(\d\d)[ T](\d\d):(\d\d)(?::(\d\d))?/.exec(s || '');
    return m ? Date.UTC(+m[1], m[2] - 1, +m[3], +m[4], +m[5], +(m[6] || 0)) : NaN;
  }

  const str = v => (v == null || typeof v === 'object' ? '' : String(v).trim());

  function addItem(data, section, raw, path) {
    const o = {};
    for (const k in raw) o[k.toLowerCase().replace(/[^a-z]/g, '')] = raw[k];
    const t = when(str(o.date));
    if (Number.isNaN(t)) return;
    const link = str(o.link || o.videolink || o.videolandingpagelink || o.url);
    const item = { t };
    if (section === 'watch' || section === 'like' || section === 'fave') {
      item.link = link;
      if (section === 'watch') item.text = [str(o.posttitle || o.title), str(o.caption)].filter(Boolean).join(' ');
    } else if (section === 'search') item.text = str(o.searchterm || o.term);
    else if (section === 'share') item.text = str(o.method);
    else if (section === 'comment') item.text = str(o.comment || o.commentcontent || o.content);
    else if (section === 'chat') {
      item.from = str(o.from);
      item.with = (/chat history with (.+?):*\s*$/i.exec(path) || [])[1] || '';
    } else if (section === 'post') item.likes = parseInt(str(o.likes || o.like || o.receivedlikesnum), 10) || 0;
    data[section].push(item);
  }

  function walk(data, node, path) {
    if (Array.isArray(node)) {
      const section = sectionOf(path);
      if (section) for (const x of node) if (x && typeof x === 'object') addItem(data, section, x, path);
      return;
    }
    if (!node || typeof node !== 'object') return;
    for (const k in node) {
      if (!data.me && /^username$/i.test(k) && /profile/i.test(path)) data.me = str(node[k]);
      walk(data, node[k], path ? path + '/' + k : k);
    }
  }

  // The TXT export is one file per section, with "Key: value" lines and a blank line between records.
  function parseText(data, name, text) {
    const path = name.replace(/\.txt$/i, '').replace(/_/g, ' ');
    const section = sectionOf(path);
    if (!section) return;
    if (section === 'chat') {
      let who = '';
      for (const line of text.split(/\r?\n/)) {
        const h = /chat history with (.+?):*\s*$/i.exec(line);
        if (h) { who = h[1]; continue; }
        const m = /^(\d{4}-\d\d-\d\d \d\d:\d\d:\d\d)(?: UTC)? ([^:]+):/.exec(line);
        if (m) data.chat.push({ t: when(m[1]), from: m[2].trim(), with: who });
      }
      return;
    }
    let rec = {};
    const flush = () => { if (Object.keys(rec).length) addItem(data, section, rec, path); rec = {}; };
    for (const line of text.split(/\r?\n/)) {
      const m = /^\s*([A-Za-z][A-Za-z ()]*?):\s?(.*)$/.exec(line);
      if (!line.trim()) flush();
      else if (m) { if (/^date$/i.test(m[1]) && rec[m[1]]) flush(); rec[m[1]] = m[2]; }
    }
    flush();
  }

  function parseFiles(files) {
    const data = empty();
    let badJson = false;
    for (const f of files) {
      const text = f.text.replace(/^\uFEFF/, '');
      if (/^\s*[{[]/.test(text)) {
        try { walk(data, JSON.parse(text), ''); } catch (e) { badJson = true; }
      } else parseText(data, f.name, text);
    }
    // The same view can be listed twice; keep one of each.
    const seen = new Set();
    data.watch = data.watch.filter(w => { const k = w.t + w.link; if (seen.has(k)) return false; seen.add(k); return true; });
    for (const k in data) if (Array.isArray(data[k])) data[k].sort((a, b) => a.t - b.t);
    if (!data.watch.length) {
      if (badJson) throw new ExportError('This file is cut off or damaged. Download it from TikTok again and retry.');
      const other = data.like.length + data.search.length + data.comment.length;
      throw new ExportError(other
        ? 'This export has no watch history. Request it again from TikTok and choose All data.'
        : 'This does not look like a TikTok export. Drop in the zip from TikTok, or the .json file inside it.');
    }
    return data;
  }

  // ---------- stats ----------

  const DAY = 864e5;
  const SESSION_GAP = 10 * 60e3; // ten quiet minutes ends a session
  const MAX_VIEW = 3 * 60e3;     // never count more than three minutes for one video

  const dayKey = t => { const d = new Date(t); return d.getMonth() * 31 + d.getDate() - 1; };
  const dayNum = t => { const d = new Date(t); return Math.round(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / DAY); };

  function years(data) {
    const c = {};
    for (const w of data.watch) { const y = new Date(w.t).getFullYear(); c[y] = (c[y] || 0) + 1; }
    return Object.keys(c).map(Number).sort((a, b) => b - a).map(y => ({ year: y, count: c[y] }));
  }

  function top(list, n) {
    const c = new Map();
    for (const x of list) if (x) c.set(x, (c.get(x) || 0) + 1);
    return [...c].sort((a, b) => b[1] - a[1]).slice(0, n);
  }

  function compute(data, year) {
    const from = new Date(year, 0, 1).getTime(), to = new Date(year + 1, 0, 1).getTime();
    const inYear = list => list.filter(x => x.t >= from && x.t < to);
    const w = inYear(data.watch), n = w.length;
    const s = { year, videos: n, hours: Array(24).fill(0), weekdays: Array(7).fill(0), days: Array(372).fill(0) };

    const gaps = [];
    for (let i = 1; i < n; i++) { const g = w[i].t - w[i - 1].t; if (g > 0 && g <= MAX_VIEW) gaps.push(g); }
    gaps.sort((a, b) => a - b);
    const typical = gaps.length ? gaps[gaps.length >> 1] : 20e3;
    s.typicalSeconds = Math.round(typical / 1000);

    // Watch time is not in the export. Estimate it from the gap until the next video.
    let ms = 0, start = 0, sessionMs = 0;
    s.sessions = 0;
    s.longest = { ms: -1 };
    for (let i = 0; i < n; i++) {
      const d = new Date(w[i].t);
      s.hours[d.getHours()]++;
      s.weekdays[d.getDay()]++;
      s.days[dayKey(w[i].t)]++;
      const gap = i + 1 < n ? w[i + 1].t - w[i].t : Infinity;
      const ended = gap > SESSION_GAP;
      const view = ended ? typical : Math.min(gap, MAX_VIEW);
      ms += view; sessionMs += view;
      if (ended) {
        s.sessions++;
        if (sessionMs > s.longest.ms) s.longest = { ms: sessionMs, count: i - start + 1, start: w[start].t, end: w[i].t + typical, times: w.slice(start, i + 1).map(x => x.t) };
        start = i + 1; sessionMs = 0;
      }
    }
    s.watchHours = ms / 36e5;

    const dayList = [...new Set(w.map(x => dayNum(x.t)))];
    let run = 0, best = 0, bestEnd = 0;
    dayList.forEach((d, i) => { run = i && d === dayList[i - 1] + 1 ? run + 1 : 1; if (run > best) { best = run; bestEnd = d; } });
    s.activeDays = dayList.length;
    s.streak = best;
    s.streakStart = (bestEnd - best + 1) * DAY; // UTC midnight: format with timeZone UTC
    s.streakEnd = bestEnd * DAY;
    s.daysCovered = n ? dayNum(w[n - 1].t) - dayNum(w[0].t) + 1 : 0;
    s.first = n ? w[0].t : 0;
    s.last = n ? w[n - 1].t : 0;
    // TikTok sometimes cuts watch history short. Say so rather than implying a full year.
    s.partial = n > 0 && s.first - from > 10 * DAY && data.watch[0].t >= from;

    const bestDay = s.days.indexOf(Math.max(...s.days));
    s.topDay = { month: Math.floor(bestDay / 31), date: bestDay % 31 + 1, count: s.days[bestDay] };
    s.topHour = s.hours.indexOf(Math.max(...s.hours));
    s.topWeekday = s.weekdays.indexOf(Math.max(...s.weekdays));
    s.nightShare = n ? s.hours.slice(0, 5).reduce((a, b) => a + b, 0) / n : 0;

    // Compare like counts with watch counts over the same dates only.
    const likes = inYear(data.like);
    s.likes = likes.length;
    s.firstLike = likes[0] || null;
    const matched = likes.filter(l => l.t >= s.first && l.t <= s.last + DAY).length;
    s.likeEvery = matched ? Math.max(1, Math.round(n / matched)) : 0;
    s.faves = inYear(data.fave).length;

    const searches = inYear(data.search).map(x => x.text.toLowerCase().replace(/\s+/g, ' ')).filter(Boolean);
    s.searches = searches.length;
    s.uniqueSearches = new Set(searches).size;
    s.topSearches = top(searches, 5);

    const tags = [], tagMonths = {};
    for (const x of w) if (x.text) for (const t of new Set(x.text.toLowerCase().match(/#[\p{L}\p{N}_]+/gu) || [])) {
      if (!/^#(fyp.*|foryou.*|viral.*|xyzbca|tiktok|trending|parati|pourtoi|capcut|fy|fypシ.*)$/u.test(t)) {
        tags.push(t);
        (tagMonths[t] || (tagMonths[t] = Array(12).fill(0)))[new Date(x.t).getMonth()]++;
      }
    }
    s.topTags = top(tags, 5);
    // Running totals by month, for the hashtag race
    s.tagRace = s.topTags.map(([t]) => { let sum = 0; return tagMonths[t].map(n => (sum += n)); });

    const again = top(w.map(x => x.link), 1)[0];
    s.rewatch = again && again[1] >= 3 ? { link: again[0], count: again[1] } : null;

    const comments = inYear(data.comment);
    s.comments = comments.length;
    const emoji = [];
    for (const c of comments) for (const e of c.text.match(/\p{Extended_Pictographic}(\uFE0F|\u200D\p{Extended_Pictographic}|\p{Emoji_Modifier})*/gu) || []) emoji.push(e);
    s.topEmoji = top(emoji, 1)[0] || null;
    s.shares = inYear(data.share).length;
    const chat = inYear(data.chat);
    s.messages = chat.length;
    s.topFriend = top(chat.map(c => c.with), 1)[0] || null;
    s.followed = inYear(data.following).length;
    s.posts = inYear(data.post).length;

    s.type = typeOf(s);
    return s;
  }

  const pct = x => Math.round(x * 100) + '%';

  // Each type scores how far you are past its threshold; the strongest wins.
  function typeOf(s) {
    const n = s.videos || 1;
    const weekend = (s.weekdays[0] + s.weekdays[6]) / n;
    const morning = s.hours.slice(5, 9).reduce((a, b) => a + b, 0) / n;
    const options = [
      [s.nightShare / .2, 'The night shift', `${pct(s.nightShare)} of your videos played between midnight and 5am.`],
      [morning / .25, 'The early scroller', `${pct(morning)} of your videos played between 5 and 9am.`],
      [weekend / .42, 'The weekend binger', `${pct(weekend)} of your videos played on a Saturday or Sunday.`],
      [s.likes / n / .12, 'The heart giver', `You liked ${s.likes.toLocaleString()} videos and meant every one.`],
      [s.searches / n / .03, 'The investigator', `You searched ${s.searches.toLocaleString()} times. The feed alone was not enough.`],
      [s.shares / n / .03, 'The group chat supplier', `You shared ${s.shares.toLocaleString()} videos. Somebody had to.`],
      [s.comments / n / .02, 'The comment section', `You left ${s.comments.toLocaleString()} comments.`],
      [s.typicalSeconds ? 7 / s.typicalSeconds : 0, 'The fast thumb', `You typically gave a video ${s.typicalSeconds} seconds before moving on.`],
      [s.streak / 120, 'The daily regular', `You showed up ${s.streak} days in a row.`]
    ].sort((a, b) => b[0] - a[0]);
    if (options[0][0] >= 1) return { name: options[0][1], why: options[0][2] };
    if (n > 500 && s.likes / n < .01) return { name: 'The silent watcher', why: `${s.videos.toLocaleString()} videos seen, ${s.likes.toLocaleString()} liked. You give nothing away.` };
    return { name: 'The steady scroller', why: `You watched on ${s.activeDays} days, with no single habit taking over.` };
  }

  const api = { ExportError, readFile, parseFiles, years, compute };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Wrapped = api;
})(typeof self !== 'undefined' ? self : this);
