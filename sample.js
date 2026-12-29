// Invented data in the shape of a TikTok JSON export, for "See a sample" and for test.js.
(function (root) {
  function makeSample(year, now = Date.now()) {
    let seed = 7;
    const r = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
    const pick = a => a[Math.floor(r() * a.length)];
    const p2 = n => String(n).padStart(2, '0');
    const fmt = t => new Date(t).toISOString().slice(0, 19).replace('T', ' ');
    const tags = ['#jollof', '#jollof', '#jollof', '#afrobeats', '#afrobeats', '#studytok', '#studytok', '#football', '#catsoftiktok', '#diy', '#fyp', '#booktok'];
    const terms = ['jollof recipe', 'jollof recipe', 'how to sleep early', 'how to sleep early', 'how to sleep early', 'matrix determinant explained', 'champions league highlights', 'why is my cat staring at me', 'easy braids tutorial', 'cheap flights'];
    const notes = ['😭😭😭', 'why is this me 😭', 'the ending 💀', 'recipe please', 'I sent this to everyone 😂', '❤️'];
    const friends = ['ama.k', 'ama.k', 'ama.k', 'kofi_plays', 'thelinda'];
    const watch = [], like = [], search = [], share = [], comment = [], follow = [], chats = {};
    const loop = 'https://www.tiktokv.com/share/video/7300000000000000001/';
    const end = Math.min(new Date(year + 1, 0, 1).getTime(), now);
    for (let day = new Date(year, 0, 1); day.getTime() < end; day.setDate(day.getDate() + 1)) {
      const holiday = [6, 7, 11].includes(day.getMonth()) ? 1.7 : 1;
      const weekend = [0, 6].includes(day.getDay()) ? 1.4 : 1;
      if (r() < .07) continue;
      const sittings = 1 + Math.floor(r() * 3 * weekend);
      for (let k = 0; k < sittings; k++) {
        const hour = pick([0, 1, 7, 12, 13, 17, 20, 21, 21, 22, 22, 22, 23, 23]);
        let t = new Date(year, day.getMonth(), day.getDate(), hour, Math.floor(r() * 60), Math.floor(r() * 60)).getTime();
        const marathon = day.getMonth() === 7 && day.getDate() === 15 && k === 0;
        for (let i = marathon ? 420 : 5 + Math.floor(r() * r() * 75 * holiday); i > 0 && t < end; i--) {
          const id = '73' + String(Math.floor(r() * 1e15)).padStart(17, '0');
          const Link = r() < .002 ? loop : `https://www.tiktokv.com/share/video/${id}/`;
          watch.push({ Date: fmt(t), Link, Caption: r() < .5 ? `watch this ${pick(tags)} ${pick(tags)}` : '' });
          if (r() < .06) like.push({ date: fmt(t + 4e3), link: Link });
          if (r() < .012) search.push({ Date: fmt(t + 5e3), SearchTerm: pick(terms) });
          if (r() < .01) share.push({ Date: fmt(t + 6e3), SharedContent: 'video', Link, Method: 'chat_head' });
          if (r() < .008) comment.push({ date: fmt(t + 7e3), comment: pick(notes) });
          if (r() < .004) follow.push({ Date: fmt(t + 8e3), UserName: 'creator' + p2(i) });
          if (r() < .02) { const f = pick(friends); (chats[`Chat History with ${f}:`] ||= []).push({ Date: fmt(t + 9e3), From: f, Content: 'look at this' }); }
          t += 3e3 + r() * r() * 80e3;
        }
      }
    }
    return {
      'Profile And Settings': { 'Profile Info': { ProfileMap: { userName: 'sample' } }, Following: { Following: follow } },
      'Your Activity': { 'Watch History': { VideoList: watch }, Searches: { SearchList: search }, 'Share History': { ShareHistoryList: share } },
      'Likes and Favorites': { 'Like List': { ItemFavoriteList: like }, 'Favorite Videos': { FavoriteVideoList: null } },
      Comment: { Comments: { CommentsList: comment } },
      'Direct Message': { 'Direct Messages': { ChatHistory: chats } }
    };
  }
  if (typeof module !== 'undefined' && module.exports) module.exports = makeSample;
  else root.makeSample = makeSample;
})(typeof self !== 'undefined' ? self : this);
