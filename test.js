// Run with: node test.js
const assert = require('assert');
const zlib = require('zlib');
const W = require('./parse.js');
const makeSample = require('./sample.js');

// Builds a small zip in memory so the zip reader is tested against real deflate data.
function zip(files) {
  const parts = [], dir = [];
  let at = 0;
  for (const [name, text, stored] of files) {
    const n = Buffer.from(name), raw = Buffer.from(text), body = stored ? raw : zlib.deflateRawSync(raw);
    const h = Buffer.alloc(30);
    h.writeUInt32LE(0x04034b50, 0); h.writeUInt16LE(stored ? 0 : 8, 8);
    h.writeUInt32LE(body.length, 18); h.writeUInt32LE(raw.length, 22); h.writeUInt16LE(n.length, 26);
    const c = Buffer.alloc(46);
    c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(stored ? 0 : 8, 10);
    c.writeUInt32LE(body.length, 20); c.writeUInt32LE(raw.length, 24); c.writeUInt16LE(n.length, 28); c.writeUInt32LE(at, 42);
    parts.push(h, n, body); dir.push(c, n);
    at += 30 + n.length + body.length;
  }
  const d = Buffer.concat(dir), e = Buffer.alloc(22);
  e.writeUInt32LE(0x06054b50, 0); e.writeUInt16LE(files.length, 8); e.writeUInt16LE(files.length, 10);
  e.writeUInt32LE(d.length, 12); e.writeUInt32LE(at, 16);
  return new File([Buffer.concat([...parts, d, e])], 'TikTok_Data.zip');
}
const L = i => `https://www.tiktokv.com/share/video/${i}/`;
const json = o => new File([JSON.stringify(o)], 'user_data_tiktok.json');

(async () => {
  const sample = makeSample(2026, Date.UTC(2026, 11, 29));
  const viaZip = await W.readFile(zip([['TikTok/user_data_tiktok.json', JSON.stringify(sample)]]));
  const viaJson = await W.readFile(json(sample));
  assert.deepStrictEqual(viaZip, viaJson);
  assert.strictEqual(viaJson.watch.length, sample['Your Activity']['Watch History'].VideoList.length);
  assert.strictEqual(viaJson.like.length, sample['Likes and Favorites']['Like List'].ItemFavoriteList.length);
  const s = W.compute(viaJson, 2026);
  assert.strictEqual(s.hours.reduce((a, b) => a + b), s.videos);
  assert.strictEqual(s.days.reduce((a, b) => a + b), s.videos);
  assert.ok(!s.topTags.some(t => t[0] === '#fyp'));
  s.topTags.forEach(([, n], i) => assert.strictEqual(s.tagRace[i][11], n));
  console.log({ videos: s.videos, hours: +s.watchHours.toFixed(1), topDay: s.topDay, streak: s.streak, longest: s.longest.count, type: s.type, friend: s.topFriend });

  // Older layout, hand-checked numbers: gaps 20s, 40s, then a break. Typical = 40s, so 20+40+40+40 = 140s.
  const old = W.compute(await W.readFile(json({
    Activity: {
      'Video Browsing History': { VideoList: [
        { Date: '2025-06-10 12:00:00', VideoLink: L(1) }, { Date: '2025-06-10 12:00:20', VideoLink: L(1) },
        { Date: '2025-06-10 12:00:20', VideoLink: L(1) }, // duplicate
        { Date: '2025-06-10 12:01:00', VideoLink: L(1) }, { Date: '2025-06-11 12:00:00', VideoLink: L(2) }] },
      'Like List': { ItemFavoriteList: [{ Date: '2025-06-10 12:00:05', Link: L(1) }] },
      'Favorite Sounds': { FavoriteSoundList: [{ Date: '2025-06-10 12:00:05', Link: 'x' }] },
      'Follower List': { FansList: [{ Date: '2025-06-10 12:00:05', UserName: 'a' }] }
    },
    Video: { Videos: { VideoList: [{ Date: '2025-06-10 12:00:00', Link: 'x', Likes: '4' }] } }
  })), 2025);
  assert.strictEqual(old.videos, 4);
  assert.strictEqual(Math.round(old.watchHours * 3600), 140);
  assert.strictEqual(old.sessions, 2);
  assert.strictEqual(old.streak, 2);
  assert.deepStrictEqual(old.rewatch, { link: L(1), count: 3 });
  assert.strictEqual(old.likes, 1); assert.strictEqual(old.likeEvery, 4); assert.strictEqual(old.posts, 1);
  assert.strictEqual(old.partial, true);

  // Text export
  const txt = await W.readFile(zip([
    ['Your Activity/Watch History.txt', `Date: 2025-01-02 10:00:00 UTC\nLink: ${L(1)}\n\nDate: 2025-01-02 10:00:30 UTC\nLink: ${L(2)}\n\n`],
    ['Your Activity/Searches.txt', 'Date: 2025-01-02 10:00:00 UTC\nSearch Term: hello: world\n\n', true],
    ['Direct Messages/Direct Messages.txt', '>>> Chat History with ama:\n2025-01-02 10:00:00 UTC ama: hi\n']
  ]));
  assert.deepStrictEqual([txt.watch.length, txt.search[0].text, txt.chat[0].with], [2, 'hello: world', 'ama']);

  // Wrong files explain themselves
  const fails = (f, re) => assert.rejects(W.readFile(f), e => e instanceof W.ExportError && re.test(e.message));
  await fails(json({ hello: 1 }), /does not look like/);
  await fails(new File(['{"Activity": {'], 'a.json'), /cut off/);
  await fails(json({ Activity: { 'Like List': { ItemFavoriteList: [{ Date: '2025-01-01 00:00:00', Link: 'x' }] } } }), /no watch history/);
  await fails(zip([['index.html', '<p>']]), /HTML format/);
  await fails(new File(['PK broken'], 'a.zip'), /incomplete/);
  console.log('All tests passed');
})().catch(e => { console.error(e); process.exit(1); });
