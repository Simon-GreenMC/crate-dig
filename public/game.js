{
const RAR = ['Demo', 'Hit', 'Gold', 'Platinum', 'Diamond'];
const WEIGHTS = [60, 27.5, 9.5, 2.4, 0.6];
const SELL = [5, 12, 30, 90, 300];
const ALBUM_BONUS = [50, 80, 120, 200, 400];
const PACK_PRICE = 100, FREE_MAX = 10, FREE_EVERY = 60e3, FOIL = 1 / 24, PITY = 15, START_COINS = 150;
const SHORT = { pop: 'Pop', hiphop: 'Hip-Hop', rock: 'Rock', blues: 'Blues', rnb: 'R&B', electronic: 'Electro', indie: 'Alt', country: 'Country', heavy: 'Heavy', latin: 'Latin', kpop: 'K-Pop', jazz: 'Jazz', reggae: 'Reggae', afro: 'Afro', jpop: 'J-Pop', jrock: 'J-Rock', anime: 'Anime', games: 'Games', musicals: 'Musicals', classical: 'Classical', holiday: 'Holiday', desi: 'Desi', gospel: 'Gospel', disco: 'Disco', brazil: 'Brazil', french: 'French', cpop: 'C-Pop', mideast: 'Mid-East', german: 'German', italian: 'Italian', soundtrack: 'OST' };
// A card is in its own set and any it is also in (a soundtrack is in Soundtracks and its genre).
// A key is a genre set, or a decade (dec1960 for the 1960s, dec0 for everything before 1960).
const inDecade = (c, from) => !!c.year && (from ? c.year >= from && c.year < from + 10 : c.year < 1960);
const inSet = (c, key) => !key || key === 'all' || (key.startsWith('dec') ? inDecade(c, +key.slice(3)) : c.set === key || (c.also || []).includes(key));
const DECADES = [['dec0', 'Before 1960', '#c9a66b'], ['dec1960', '1960s', '#ff8c42'], ['dec1970', '1970s', '#e9c46a'], ['dec1980', '1980s', '#ff4ecd'],
  ['dec1990', '1990s', '#4cc9f0'], ['dec2000', '2000s', '#9b5de5'], ['dec2010', '2010s', '#00e0b8'], ['dec2020', '2020s', '#ff6b6b']].map(([key, name, color]) => ({ key, name, color }));
const STATS = { hype: 'Hype', length: 'Length', legacy: 'Legacy' };
const KEY = 'crate-dig-save-v1';
const PAGE = 48;

const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pad = n => String(n).padStart(3, '0');
const rand = a => a[Math.floor(Math.random() * a.length)];
const shuffle = a => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const fmt = n => n.toLocaleString('en-US');
// Search ignores accents, case and typographic punctuation (’ ‐ … and so on).
const fold = s => String(s ?? '').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[’‘`]/g, "'").replace(/[“”]/g, '"').replace(/[‐‑–—]/g, '-').replace(/…/g, '...');
const mmss = s => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
const hm = s => s >= 3600 ? `${Math.floor(s / 3600)} h ${Math.round(s % 3600 / 60)} min` : `${Math.round(s / 60)} min`;

let CARDS = [], BY_ID = {}, ALBUMS = [], ALBUM = {}, SETS = {}, SET_LIST = [], POOL = {}, ARTISTS = [], ARTIST = {};
let S;

// ---------- save ----------
const fresh = () => ({ v: 1, since: new Date().getFullYear(), coins: START_COINS, owned: {}, claimed: {}, free: FREE_MAX, freeAt: Date.now(), opened: 0, pity: 0, seq: 0, clash: { w: 0, l: 0, d: 0 }, drop: { rounds: 0, right: 0, best: 0 } });
function load() { try { const s = JSON.parse(localStorage.getItem(KEY)); if (s && s.v === 1) return { ...fresh(), ...s }; } catch {} return fresh(); }
function save() { S.savedAt = Date.now(); try { localStorage.setItem(KEY, JSON.stringify(S)); } catch {} cloudQueue(); scheduleRewards(); }

// ---------- cloud save ----------
// Opened as a Claude artifact by someone signed in, the save also goes to that person's private
// storage there, so it follows them to other devices. The hosted site has no server, so it only
// keeps the save in the browser (and the save code).
const CLOUD = { doc: null, timer: 0, busy: false, again: false, last: '', at: 0, loadedAt: 0 };
const plural = (n, w) => `${fmt(n)} ${w}${n === 1 ? '' : 's'}`;
const withTimeout = (p, ms) => Promise.race([p, new Promise((_, no) => setTimeout(() => no(new Error('timeout')), ms))]);
async function cloudInit() {
  if (!window.claude?.use) return;
  const [db, user] = await Promise.all([claude.use('db'), claude.use('user')]);
  if (!db || !user) return;
  const id = await user.id().catch(() => null);
  if (!id) return;
  const doc = db.collection('data/users/' + id).doc('save');
  // Only a read from the server counts: a cached "nothing there" doesn't mean nothing is stored.
  let snap = null;
  for (let i = 0; i < 2 && !(snap && !snap.metadata?.fromCache); i++) {
    try { snap = await withTimeout(doc.get(), 10000); } catch { snap = null; }
    if (snap?.metadata?.fromCache) await new Promise(r => setTimeout(r, 3000));
  }
  if (!snap || snap.metadata?.fromCache) return;
  CLOUD.doc = doc;
  const remote = snap.exists ? snap.data() : null;
  let r = null;
  try { r = remote?.save ? JSON.parse(remote.save) : null; } catch {}
  // Compare with this device's save as it was when the page opened: small saves since then
  // (today's goals, a free crate refilling) don't make it the newer one.
  const empty = !S.opened && !distinct().length, same = r && JSON.stringify(r.owned) === JSON.stringify(S.owned);
  if (r?.v === 1 && !same && empty && (r.opened || Object.keys(r.owned || {}).length)) {
    CLOUD.last = remote.save; adoptSave(r); toast(`Loaded your cloud save: ${fmt(remote.songs || 0)} songs.`); return;
  }
  if (r?.v === 1 && (remote.savedAt || 0) > CLOUD.loadedAt) {
    CLOUD.last = remote.save;
    if (same) adoptSave(r); else offerCloud(r, remote);
    return;
  }
  cloudPush();
}
function adoptSave(r) { S = { ...fresh(), ...r }; save(); renderWallet(); route(); }
function offerCloud(r, remote) {
  const ov = $('#cloud');
  ov.hidden = false;
  $('#cloud-body').innerHTML = `<h2>Pick a save</h2>
    <p>Your cloud save from ${esc(new Date(remote.savedAt).toLocaleString())} has ${plural(remote.songs || 0, 'song')} and ${fmt(r.coins || 0)} coins.
      This device has ${plural(distinct().length, 'song')} and ${fmt(S.coins)} coins. Which one do you want to keep playing?</p>
    <div class="row"><button class="btn" id="cloud-use">Use the cloud save</button><button class="btn ghost" id="cloud-keep">Keep this device's</button></div>
    <p class="fine">The one you don't pick is replaced. You can copy this device's save code first from Save and restore.</p>`;
  $('#cloud-use').onclick = () => { ov.hidden = true; adoptSave(r); toast('Loaded your cloud save.'); };
  $('#cloud-keep').onclick = () => { ov.hidden = true; cloudPush(); toast('Kept this device. It is now your cloud save.'); };
  $('#cloud-use').focus();
}
function cloudQueue() {
  if (!CLOUD.doc || !$('#cloud')?.hidden) return;
  clearTimeout(CLOUD.timer);
  CLOUD.timer = setTimeout(cloudPush, 3000);
}
async function cloudPush() {
  if (!CLOUD.doc || !$('#cloud').hidden) return;
  clearTimeout(CLOUD.timer);
  if (CLOUD.busy) { CLOUD.again = true; return; }
  const body = JSON.stringify(S);
  if (body === CLOUD.last) return;
  CLOUD.busy = true;
  try {
    await CLOUD.doc.set({ save: body, savedAt: S.savedAt || Date.now(), songs: distinct().length, coins: S.coins });
    CLOUD.last = body; CLOUD.at = Date.now();
  } catch {}
  CLOUD.busy = false;
  if (CLOUD.again) { CLOUD.again = false; cloudPush(); }
}
addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') cloudPush(); });
const owned = id => S.owned[id];
const copies = o => o ? o.n + o.f : 0;
const distinct = () => Object.keys(S.owned).filter(id => BY_ID[id] && copies(S.owned[id]) > 0);
const progress = a => ({ have: a.songs.filter(id => copies(owned(id))).length, total: a.songs.length });
const complete = a => { const p = progress(a); return p.have === p.total; };
const albumsDone = () => ALBUMS.filter(complete);

function tickFree() {
  if (S.free >= FREE_MAX) { S.freeAt = Date.now(); return; }
  const gained = Math.floor((Date.now() - S.freeAt) / FREE_EVERY);
  if (gained > 0) {
    S.free = Math.min(FREE_MAX, S.free + gained);
    S.freeAt = S.free >= FREE_MAX ? Date.now() : S.freeAt + gained * FREE_EVERY;
    save();
    if ($('#view-dig').hidden === false) renderCrates();
  }
}

function toast(msg) {
  const t = $('#toast');
  t.textContent = msg; t.classList.add('on');
  // Longer messages stay up longer; a tap dismisses one.
  clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('on'), Math.min(5000, 1800 + msg.length * 35));
  t.onclick = () => t.classList.remove('on');
}

function renderWallet() {
  tickFree();
  if (shownFeat && !$('#view-dig').hidden) {
    if (featuredKey() !== shownFeat) renderCrates();
    else { const l = $('.feat-left'); if (l) l.textContent = featuredLeft(); }
  }
  $('#coins').textContent = fmt(S.coins);
  const f = $('#free');
  const left = FREE_EVERY - (Date.now() - S.freeAt);
  const clock = mmss(Math.max(0, Math.ceil(left / 1000)));
  f.classList.toggle('ready', S.free > 0);
  f.textContent = S.free > 0 ? `${S.free} free crate${S.free > 1 ? 's' : ''}${S.free < FREE_MAX ? ' · +1 in ' + clock : ''}` : `Next free crate ${clock}`;
}

// ---------- card face ----------
// Covers are single files, except in builds that pack them into sprite sheets
// (data.atlas, made by scripts/build-artifact.py for hosts with a file limit).
let ATLAS = null;
function coverImg(md5, attrs = '') {
  // An album with no cover art anywhere gets a plain sleeve.
  if (!md5) return `<img src="data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7" alt=""${attrs} class="nocover">`;
  const at = ATLAS && ATLAS.map[md5];
  if (!at) return `<img src="covers/${esc(md5)}.jpg" alt=""${attrs}>`;
  const n = ATLAS.grid, x = at[1] % n, y = Math.floor(at[1] / n), pct = v => (v / (n - 1) * 100).toFixed(4) + '%';
  return `<img src="covers/blank.png" alt=""${attrs} style="background:url(covers/sheet-${at[0]}.${ATLAS.ext || 'jpg'}) ${pct(x)} ${pct(y)}/${n * 100}% ${n * 100}%">`;
}

function cardHTML(c, { foil = false, badge = '', locked = false } = {}) {
  const set = SETS[c.set], album = c.kind === 'album';
  let lock = '';
  if (locked) {
    const p = progress(c);
    lock = `<div class="lock"><b>${p.have} of ${p.total}</b><span>songs found</span><div class="bar"><i style="width:${(p.have / p.total * 100).toFixed(0)}%"></i></div></div>`;
  }
  return `<div class="card r${c.rarity} ${c.kind}${foil ? ' foil' : ''}${locked ? ' locked' : ''}" data-id="${esc(c.id)}">
  <div class="frame">
    <span class="kind">${c.kind === 'album' ? 'Album' : 'Song'}</span>${foil ? '<span class="foiltag">Foil</span>' : ''}
    <div class="art">${coverImg(c.cover, ' loading="lazy" decoding="async"')}</div>
    <div class="info">
      <div class="ttl">${esc(c.title)}</div>
      <div class="who">${esc(c.artist)}${c.year ? ' · ' + esc(c.year) : ''}</div>
      <div class="stats"><span><b>${esc(c.hype)}</b>Hype</span><span><b>${esc(c.length)}</b>Length</span><span><b>${esc(c.legacy)}</b>Legacy</span></div>
      <div class="meta"><span>${esc(SHORT[c.set] || set.name)}${album ? ' album' : ''} ${pad(c.no)}/${pad(album ? set.albums : set.size)}</span><span class="cert"><i></i>${RAR[c.rarity]}</span></div>
    </div>
  </div><div class="shine"></div>${lock}${badge}</div>`;
}

function sleeveHTML(key) {
  if (isCollector(key)) return collectorSleeve(key);
  const mixed = key === 'all';
  const name = mixed ? 'Mixed crate' : `${SETS[key].name} crate`;
  const covers = mixed
    ? SET_LIST.slice(0, 4).map(s => topAlbums(s.key)[0])
    : topAlbums(key).filter(function (a) { const who = a.artist === 'Soundtrack' ? a.id : a.artist; return !this.has(who) && this.add(who); }, new Set()).slice(0, 4);
  return `<div class="sleeve" style="--c:${mixed ? 'var(--hot)' : esc(SETS[key].color)}"><div class="crimp"></div>
    <div class="mosaic">${covers.filter(Boolean).map(c => coverImg(c.cover)).join('')}</div>
    <div class="name">${esc(name)}</div></div>`;
}
const topAlbums = key => ALBUMS.filter(a => inSet(a, key)).sort((a, b) => b.pop - a.pop);

// ---------- previews ----------
// Previews stream from Deezer: the track lookup goes through JSONP (Deezer's API sends no CORS
// headers) and the returned clip URL plays in an <audio> element. Songs from Apple (ap) look
// theirs up the same way on Apple's iTunes Search API. Clip URLs expire, so they
// are only kept for this visit.
const player = new Audio();
player.preload = 'auto';
const clipUrls = {};
let jsonpN = 0, previewsBlocked = false, nowPlaying = null;
// An album plays its most-played song, which the build lists first.
// A song's Deezer track id: its own id, or dz for songs on albums built from MusicBrainz.
// Songs from Apple are 'ap' and their Apple track id. Songs neither has (ids starting with m) have none.
const previewTrack = c => c.kind === 'track' ? (c.ap ? 'ap' + c.ap : c.dz || (c.id[0] === 't' ? c.id.slice(1) : ''))
  : (c.songs || []).map(id => BY_ID[id] && previewTrack(BY_ID[id])).find(Boolean) || '';
function clipFor(c) {
  const id = previewTrack(c);
  if (!id) return Promise.reject(new Error('No preview for this card'));
  if (previewsBlocked) return Promise.reject(new Error('blocked'));
  return clipUrls[id] || (clipUrls[id] = new Promise((resolve, reject) => {
    const cb = `dzPreview${++jsonpN}`, s = document.createElement('script');
    const done = () => { clearTimeout(timer); delete window[cb]; s.remove(); };
    const timer = setTimeout(() => { done(); delete clipUrls[id]; reject(new Error('timeout')); }, 8000);
    const apple = id.startsWith('ap');
    window[cb] = d => { done(); const url = apple ? d?.results?.[0]?.previewUrl : d?.preview; url ? resolve(url) : reject(new Error('No preview for this card')); };
    s.onerror = () => { done(); delete clipUrls[id]; previewsBlocked = true; reject(new Error('blocked')); };
    s.src = apple ? `https://itunes.apple.com/lookup?id=${encodeURIComponent(id.slice(2))}&callback=${cb}`
      : `https://api.deezer.com/track/${encodeURIComponent(id)}?output=jsonp&callback=${cb}`;
    document.head.append(s);
  }));
}
const listenOn = url => /apple\.com/.test(url) ? 'Listen on Apple Music' : 'Listen on Deezer';
function previewError(e) {
  if (e.message === 'blocked') {
    if (!previewError.told) toast('Previews need the game hosted as a website, so they are off here.');
    previewError.told = true;
  } else if (e.name !== 'AbortError') {
    toast(e.message === 'timeout' ? "The preview didn't load. Try again." : e.message === 'No preview for this card' ? e.message : "Couldn't play this preview.");
  }
}
async function playPreview(c) {
  stopPreview();
  nowPlaying = c.id;
  syncPlayers();
  try {
    const url = await clipFor(c);
    if (nowPlaying !== c.id) return;
    player.src = url;
    await player.play();
  } catch (e) {
    if (nowPlaying === c.id) { nowPlaying = null; syncPlayers(); }
    previewError(e);
  }
}
function stopPreview() { player.pause(); player.removeAttribute('src'); player.load(); nowPlaying = null; syncPlayers(); }
function syncPlayers() {
  document.querySelectorAll('[data-preview]').forEach(b => {
    const on = b.dataset.preview === nowPlaying;
    b.setAttribute('aria-pressed', on);
    b.disabled = previewsBlocked;
    b.querySelector('span').textContent = previewsBlocked ? 'Previews need the hosted game' : on ? 'Stop preview' : 'Play 30-second preview';
  });
  document.querySelectorAll('.tilt .card').forEach(c => c.classList.toggle('playing', c.dataset.id === nowPlaying));
}
player.addEventListener('timeupdate', () => {
  const pct = player.duration ? player.currentTime / player.duration * 100 : 0;
  document.querySelectorAll('.pbar i').forEach(i => { i.style.width = pct + '%'; });
});
player.addEventListener('ended', () => { nowPlaying = null; syncPlayers(); });
const SPEAKER = on => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9h4l5-4v14l-5-4H4z" fill="currentColor"/>${on
  ? '<path d="M16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>'
  : '<path d="M16.5 9.5l5 5m0-5l-5 5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>'}</svg>`;
function soundButton() {
  const on = !S.muted;
  return `<button class="btn ghost small sound" id="sound" aria-pressed="${on}">${SPEAKER(on)}<span>${on ? 'Sound on' : 'Sound off'}</span></button>`;
}
// Fast open skips the tear and turns every card over at once.
const fastButton = () => `<button class="btn ghost small" id="fast" aria-pressed="${!!S.fast}">Fast open</button>`;

// ---------- Christmas ----------
// From 18 December to 1 January by the player's own calendar, every year: the Holiday crate is
// half price, any crate opened may hold a present, there's a present under the tree each day,
// one daily goal is festive and it snows (unless you turn the snow off).
const xmasOn = (d = new Date()) => (d.getMonth() === 11 && d.getDate() >= 18) || (d.getMonth() === 0 && d.getDate() === 1);
const isXmasDay = (d = new Date()) => d.getMonth() === 11 && d.getDate() === 25;
const PRESENT_ODDS = 1 / 8, GIFT = { coins: 150, plat: 1 }, XMAS_GIFT = { coins: 500, plat: 3 };
// Opens one present from a crate: coins, a free crate or a Holiday Platinum crate.
function unwrap() {
  const r = Math.random();
  (S.stats ||= {}).presents = (S.stats.presents || 0) + 1;
  if (r < 0.5) { const coins = 100 + 50 * Math.floor(Math.random() * 4); S.coins += coins; return { coins }; }
  if (r < 0.8 || !SETS.holiday) { S.free++; return { free: 1 }; }
  (S.plat ||= {}).holiday = platOf('holiday') + 1; return { plat: 1 };
}
function giftText(list) {
  const sum = k => list.reduce((n, g) => n + (g[k] || 0), 0), coins = sum('coins'), free = sum('free'), plat = sum('plat');
  const parts = [coins ? `${fmt(coins)} coins` : '', free ? (free > 1 ? `${free} free crates` : 'a free crate') : '', plat ? (plat > 1 ? `${plat} Holiday Platinum crates` : 'a Holiday Platinum crate') : ''].filter(Boolean);
  return parts.length > 1 ? `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}` : parts[0] || '';
}
function renderXmas() {
  const on = xmasOn() && !!SETS.holiday, el = $('#xmas');
  document.body.classList.toggle('snow', on && !S.noSnow);
  if (!el) return;
  el.hidden = !on;
  if (!on) { el.innerHTML = ''; return; }
  const got = S.xmasGift === today(), xday = isXmasDay(), gift = xday ? XMAS_GIFT : GIFT;
  el.innerHTML = `<div class="xmas-card"><div class="xmas-text"><p class="eyebrow">Christmas at the record store · until 1 January</p><h2>${xday ? 'Merry Christmas!' : 'Happy holidays'}</h2>
      <p>The Holiday crate is half price, any crate you open might have a present inside, and there's a present under the tree every day${xday ? ', a bigger one today' : ''}.</p></div>
    <div class="row"><button class="btn" id="xmas-gift" ${got ? 'disabled' : ''}>${got ? 'Opened. Another one tomorrow' : xday ? 'Open your Christmas present' : "Open today's present"}</button>
      <button class="btn ghost small" data-crate="holiday">Dig the Holiday crate</button>
      <button class="btn ghost small" id="snow" aria-pressed="${!S.noSnow}">Snow ${S.noSnow ? 'off' : 'on'}</button></div></div>`;
  $('#xmas-gift').onclick = () => {
    if (S.xmasGift === today()) return;
    S.xmasGift = today();
    S.coins += gift.coins; (S.plat ||= {}).holiday = platOf('holiday') + gift.plat;
    save(); renderWallet(); renderCrates(); renderXmas();
    toast(`Under the tree: ${giftText([gift])}.`);
  };
  $('#snow').onclick = () => { S.noSnow = !S.noSnow; save(); renderXmas(); };
}

// ---------- daily goals ----------
// Three goals a day, the same for everyone on a given date. Each pays coins; all three add a
// free crate and keep the streak going, and every seventh day in a row pays a bonus. A fourth,
// harder bonus goal pays more but isn't needed for the streak.
const GOAL_PAY = 40, BONUS_PAY = 150, STREAK_EVERY = 7, STREAK_PAY = 250;
const today = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const yesterday = () => { const d = new Date(); d.setDate(d.getDate() - 1); return today(d); };
const decadeOf = c => c.year ? Math.floor(c.year / 10) * 10 : 0;
const decadeName = d => d ? `${d}s` : 'years before 1960';
// A new song for an album you already had a song from.
const startedAlbum = c => { const a = ALBUM[c.album]; return !!a && a.songs.some(id => id !== c.id && copies(owned(id))); };
// on: what moves the goal (see track); pre: an arg picked for the day; needs: false where it can't be done.
const GOALS = {
  crates: { n: 3, text: () => 'Open 3 crates', on: 'crate' },
  newset: { n: 2, text: g => `Find 2 new ${SETS[g.arg].name} songs`, on: 'new', match: (g, c) => inSet(c, g.arg), pre: 'set' },
  decade: { n: 1, text: g => `Find a new song from the ${decadeName(g.arg)}`, on: 'new', match: (g, c) => decadeOf(c) === g.arg, pre: 'decade' },
  gold: { n: 1, text: () => 'Pull a Gold or better card', on: 'pull', match: (g, p) => p.card.rarity >= 2 },
  foil: { n: 1, text: () => 'Pull a foil card', on: 'pull', match: (g, p) => p.foil },
  clash: { n: 1, text: () => 'Win a Chart Clash', on: 'clashwin' },
  drop: { n: 4, text: () => 'Name 4 songs in Needle Drop', on: 'dropright', needs: () => !ATLAS },
  sell: { n: 5, text: () => 'Sell 5 duplicates', on: 'sell' },
  newany: { n: 8, text: () => 'Find 8 new songs', on: 'new' },
  hitplus: { n: 3, text: () => 'Find 3 new Hit or better songs', on: 'new', match: (g, c) => c.rarity >= 1 },
  albumfill: { n: 3, text: () => "Find 3 new songs for albums you've started", on: 'new', match: (g, c) => startedAlbum(c) },
  setcrate: { n: 2, text: g => `Open 2 ${SETS[g.arg].name} crates`, on: 'crate', match: (g, x) => x.key === g.arg, pre: 'set' },
  deccrate: { n: 1, text: g => `Open a ${DECADES.find(d => d.key === g.arg).name} crate`, on: 'crate', match: (g, x) => x.key === g.arg, pre: 'deccrate' },
  mixed: { n: 1, text: () => 'Open a Mixed crate', on: 'crate', match: (g, x) => x.key === 'all' },
  featured: { n: 1, text: () => "Open this week's featured crate", on: 'crate', match: (g, x) => x.key === featuredKey() },
  bulk: { n: 1, text: () => 'Open 5 or more crates at once', on: 'crate', match: (g, x) => x.n >= 5, count: () => 1 },
  spend: { n: 300, text: () => 'Spend 300 coins on crates', on: 'spend' },
  clashplay: { n: 2, text: () => 'Play 2 Chart Clash games', on: 'clashend' },
  dropround: { n: 1, text: () => 'Play a round of Needle Drop', on: 'dropround', needs: () => !ATLAS },
  cover: { n: 4, text: () => 'Name 4 album covers in Cover Quiz', on: 'coverright' },
  coverround: { n: 1, text: () => 'Play a round of Cover Quiz', on: 'coverround' },
  trade: { n: 1, text: () => 'Trade in duplicates', on: 'trade' },
  // Christmas only (see xmasOn): one of the three goals each day of the event.
  xmas: { n: 2, text: () => 'Open 2 Holiday crates', on: 'crate', match: (g, x) => x.key === 'holiday', needs: () => false },
};
const BONUS_GOALS = {
  plat: { n: 1, text: () => 'Pull a Platinum or better card', on: 'pull', match: (g, p) => p.card.rarity >= 3 },
  newlots: { n: 25, text: () => 'Find 25 new songs', on: 'new' },
  album: { n: 1, text: () => 'Complete an album', on: 'albumdone' },
  crates10: { n: 10, text: () => 'Open 10 crates', on: 'crate' },
  clash3: { n: 3, text: () => 'Win 3 Chart Clash games', on: 'clashwin' },
  foils2: { n: 2, text: () => 'Pull 2 foil cards', on: 'pull', match: (g, p) => p.foil },
  drop4: { n: 1, text: () => 'Name 4 or more songs in one Needle Drop round', on: 'dropround', match: (g, x) => x >= 4, count: () => 1, needs: () => !ATLAS },
  collector: { n: 1, text: () => 'Open a Collector crate', on: 'crate', match: (g, x) => isCollector(x.key) },
  cover4: { n: 1, text: () => 'Name 4 or more covers in one Cover Quiz round', on: 'coverround', match: (g, x) => x >= 4, count: () => 1 },
  oldie: { n: 1, text: () => 'Find a new song from before 1960', on: 'new', match: (g, c) => !!c.year && c.year < 1960 },
};
const goalDef = g => (g.bonus ? BONUS_GOALS : GOALS)[g.k];
function seeded(str) { let h = 2166136261; for (const ch of str) h = Math.imul(h ^ ch.charCodeAt(0), 16777619); return () => ((h = Math.imul(h ^ (h >>> 15), 2246822507) ^ Math.imul(h ^ (h >>> 13), 3266489909)) >>> 0) / 4294967296; }
function goalArg(t, pick) {
  if (t.pre === 'set') return pick(SET_LIST.filter(s => s.size > 400)).key;
  if (t.pre === 'decade') return pick([...new Set(CARDS.map(decadeOf))].filter(d => d >= 1950 && CARDS.filter(c => decadeOf(c) === d).length > 500));
  if (t.pre === 'deccrate') return pick(DECADES.filter(d => POOL[d.key])).key;
  return null;
}
function rollGoals(day) {
  const r = seeded(day), pick = a => a[Math.floor(r() * a.length)];
  const kinds = Object.keys(GOALS).filter(k => !GOALS[k].needs || GOALS[k].needs());
  const chosen = xmasOn(new Date(day + 'T12:00')) && SETS.holiday ? ['xmas'] : [];
  while (chosen.length < 3) { const k = pick(kinds); if (!chosen.includes(k)) chosen.push(k); }
  return chosen.map(k => ({ k, arg: goalArg(GOALS[k], pick), have: 0, paid: false }));
}
function rollBonus(day) {
  const r = seeded('bonus ' + day), kinds = Object.keys(BONUS_GOALS).filter(k => !BONUS_GOALS[k].needs || BONUS_GOALS[k].needs());
  return { k: kinds[Math.floor(r() * kinds.length)], bonus: true, arg: null, have: 0, paid: false };
}
function dailyNow() {
  const day = today();
  if (S.daily?.day === day) { if (!S.daily.extra) { S.daily.extra = rollBonus(day); save(); } return S.daily; }
  const keep = S.daily?.lastDone === yesterday() || S.daily?.lastDone === day;
  S.daily = { day, goals: rollGoals(day), extra: rollBonus(day), streak: keep ? S.daily.streak : 0, lastDone: S.daily?.lastDone || null };
  save();
  return S.daily;
}
// Report something that happened; goals that count it move along and pay when they fill.
function track(on, x, n = 1) {
  tallyYear(on, x, n);
  const d = dailyNow();
  let moved = false;
  for (const g of [...d.goals, d.extra]) {
    const t = goalDef(g);
    if (!t || g.paid || t.on !== on || (t.match && !t.match(g, x))) continue;
    g.have = Math.min(t.n, g.have + (t.count ? t.count(n) : n)); moved = true;
    if (g.have === t.n) {
      g.paid = true; const pay = g.bonus ? BONUS_PAY : GOAL_PAY; S.coins += pay;
      toast(`${g.bonus ? 'Bonus goal' : 'Goal'} done: ${t.text(g)}. +${pay} coins`);
    }
  }
  if (moved && d.goals.every(g => g.paid) && d.lastDone !== d.day) {
    d.streak = d.lastDone === yesterday() ? d.streak + 1 : 1;
    (S.stats ||= {}).bestStreak = Math.max(S.stats.bestStreak || 0, d.streak);
    d.lastDone = d.day;
    S.free++;
    const bonus = d.streak % STREAK_EVERY === 0;
    if (bonus) S.coins += STREAK_PAY;
    setTimeout(() => toast(`All three goals done: a free crate${bonus ? ` and ${STREAK_PAY} coins for a ${d.streak}-day streak` : ''}. Streak: ${d.streak} day${d.streak > 1 ? 's' : ''}.`), 2700);
  }
  if (moved) { save(); renderWallet(); if (!$('#view-dig').hidden && $('#pack').hidden) renderGoals(); }
}
function renderGoals() {
  const d = dailyNow(), allDone = d.lastDone === d.day;
  const streak = allDone || d.lastDone === yesterday() ? d.streak : 0;
  const toNext = STREAK_EVERY - (streak % STREAK_EVERY);
  const goal = g => {
    const t = goalDef(g);
    if (!t) return '';
    const pay = g.bonus ? BONUS_PAY : GOAL_PAY;
    return `<div class="goal${g.paid ? ' done' : ''}${g.bonus ? ' bonus' : ''}">${g.bonus ? '<span class="eyebrow">Bonus</span>' : ''}<b>${esc(t.text(g))}</b><div class="bar"><i style="width:${(g.have / t.n * 100).toFixed(0)}%"></i></div>
        <small>${g.paid ? 'Done' : `${fmt(g.have)} of ${fmt(t.n)}`} · +${pay} coins</small></div>`;
  };
  $('#goals').innerHTML = `<div class="goals-head"><h2>Today's goals</h2>
      <p class="streak"><b>${streak}</b> day streak · ${allDone ? 'done for today, back tomorrow' : `finish the first three for a free crate`}${streak ? ` · ${toNext} more day${toNext > 1 ? 's' : ''} to the ${STREAK_PAY}-coin bonus` : ''}</p></div>
    <div class="goal-row">${d.goals.map(goal).join('')}${goal(d.extra)}</div>`;
}

// ---------- dig ----------
function renderDig() {
  renderXmas();
  renderGoals();
  renderChase();
  $('#tally').innerHTML = [['Songs', `${fmt(distinct().length)}<small>of ${fmt(CARDS.length)}</small>`], ['Albums complete', `${fmt(albumsDone().length)}<small>of ${fmt(ALBUMS.length)}</small>`], ['Crates opened', fmt(S.opened)]]
    .map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('');
  renderCrates();
  const total = WEIGHTS.reduce((a, b) => a + b);
  $('#odds').innerHTML = RAR.map((r, i) => `<div style="--rc:var(--r${i})"><b>${r}</b><span>${(WEIGHTS[i] / total * 100).toFixed(1)}% a card · sells for ${SELL[i]}</span></div>`).join('');
}
// The album you're chasing, pinned above the crates with a way into its crate. It lets go once
// the album is complete.
function renderChase() {
  const a = ALBUM[S.chase], el = $('#chase');
  if (S.chase && (!a || complete(a))) { S.chase = null; save(); }
  el.hidden = !S.chase;
  if (!S.chase) { el.innerHTML = ''; return; }
  const p = progress(a), left = p.total - p.have;
  el.innerHTML = `<div class="chase-card" style="--c:${esc(SETS[a.set].color)}">
    <button class="cover" data-open="${esc(a.id)}" aria-label="Open ${esc(a.title)}">${coverImg(a.cover, ' decoding="async"')}</button>
    <div class="chase-body"><p class="eyebrow">Chasing</p><h2><button class="link" data-open="${esc(a.id)}">${esc(a.title)}</button></h2>
      <p class="sub">${esc(a.artist)} · ${p.have} of ${p.total} songs · ${left} to go · pays ${ALBUM_BONUS[a.rarity]} coins</p>
      <div class="bar"><i style="width:${(p.have / p.total * 100).toFixed(1)}%"></i></div>
      <div class="row"><button class="btn small" data-crate="${esc(a.set)}">Dig the ${esc(SETS[a.set].name)} crate</button><button class="btn ghost small" data-chase="${esc(a.id)}">Stop chasing</button></div></div></div>`;
}
// ---------- crate economy ----------
// This week's featured crate: half price, and its fifth card is Gold or better. It changes at
// Monday 00:00 UTC, the same crate for everyone that week, worked out from the clock alone.
const FEATURED_MIN = 2, DAY = 864e5;
const weekNo = (t = Date.now()) => Math.floor((t / DAY + 3) / 7); // weeks since a Monday
const weekEnds = (w = weekNo()) => (7 * w + 4) * DAY;              // next Monday 00:00 UTC
// The rotation order is fixed, so shipping a new crate never swaps a week's pick part way
// through: a new crate gets a starting week here (any week after the current one) and joins then.
const FEATURE_ROTA = [['pop'], ['hiphop'], ['rock'], ['blues'], ['rnb'], ['electronic'], ['indie'], ['country'], ['heavy'],
  ['latin'], ['kpop'], ['jazz'], ['reggae'], ['afro'], ['jpop'], ['jrock'], ['desi'], ['gospel'], ['disco'], ['brazil'],
  ['french', 2972], // from Mon 14 Dec 2026
  ['cpop', 2973], ['mideast', 2973], ['german', 2973], ['italian', 2973], // from Mon 21 Dec 2026
  ['classical'], ['anime'], ['games'], ['musicals'], ['holiday'], ['soundtrack']];
function featuredKey(w = weekNo()) {
  // Holiday only in weeks that start in December, so the list never changes mid-week.
  const december = new Date(weekEnds(w) - 7 * DAY).getUTCMonth() === 11;
  const keys = FEATURE_ROTA.filter(([k, from = 0]) => SETS[k] && w >= from && (k !== 'holiday' || december)).map(([k]) => k);
  // Spread the sets across the weeks so neighbours don't repeat (a fixed stride through the list).
  return keys[(w * 7) % keys.length];
}
// "3 days 4 hours", "5 hours 12 min", "8 min"
function untilText(ms) {
  const m = Math.max(1, Math.ceil(ms / 6e4)), d = Math.floor(m / 1440), h = Math.floor(m % 1440 / 60), mm = m % 60;
  const u = (n, w) => `${n} ${w}${n === 1 || w === 'min' ? '' : 's'}`;
  return d ? `${u(d, 'day')}${h ? ' ' + u(h, 'hour') : ''}` : h ? `${u(h, 'hour')}${mm ? ' ' + u(mm, 'min') : ''}` : u(mm, 'min');
}
function featuredLeft() {
  const end = weekEnds();
  const when = new Date(end).toLocaleString(undefined, { weekday: 'short', hour: 'numeric', minute: '2-digit' });
  return `Changes in ${untilText(end - Date.now())} (${when})`;
}
const priceOf = key => isCollector(key) ? COLLECTOR_PRICE : key === featuredKey() || (key === 'holiday' && xmasOn()) ? PACK_PRICE / 2 : PACK_PRICE;
// Platinum crates: rewards for collecting a genre crate. Each opens that crate free with a
// Platinum or better fifth card. Milestones at 10%, 25%, 50%, 75% and all of the crate; the last
// one also gilds the crate's sleeve.
const CRATE_STEPS = [[0.1, 1], [0.25, 2], [0.5, 3], [0.75, 5], [1, 10]];
const platOf = key => (S.plat || {})[key] || 0;
// Opening several crates at once: 1, 5, 10 or as many as you can pay for, up to MAX_BULK, dealt
// as one big pack. Platinum crates go first, then free crates, then coins.
const MAX_BULK = 100, BULK_OPTS = [1, 5, 10, 'max'];
const canOpen = (key = 'all') => Math.min(MAX_BULK, platOf(key) + (isCollector(key) ? 0 : S.free) + Math.floor(S.coins / priceOf(key)));
const bulkCount = key => Math.max(1, Math.min(S.bulk === 'max' ? MAX_BULK : S.bulk || 1, canOpen(key)));
function payPlan(key, n) {
  const plat = Math.min(platOf(key), n), free = isCollector(key) ? 0 : Math.min(S.free, n - plat);
  return { plat, free, coins: (n - plat - free) * priceOf(key) };
}
function costText(n, key = 'all') {
  const { plat, free, coins } = payPlan(key, n);
  return [plat ? `${plat} Platinum` : '', free ? (free === n ? 'Free' : `${free} free`) : '', coins ? `${fmt(coins)} coins` : ''].filter(Boolean).join(' + ');
}
// How much of each crate you have, counted in one pass.
function crateCounts() {
  const keys = ['all', ...SET_LIST.map(s => s.key), ...DECADES.map(d => d.key)], have = {}, total = {};
  for (const k of keys) { have[k] = 0; total[k] = POOL[k] ? POOL[k].reduce((n, l) => n + l.length, 0) : 0; }
  for (const id of distinct()) { const c = BY_ID[id]; for (const k of keys) if (inSet(c, k)) have[k]++; }
  return { have, total };
}
// Pays any crate milestones reached; returns the messages.
function payCrateSteps(counts = crateCounts()) {
  const msgs = [];
  for (const s of SET_LIST) {
    const have = counts.have[s.key], total = counts.total[s.key];
    const reached = CRATE_STEPS.filter(([f]) => total && have >= Math.ceil(total * f)).length;
    const paid = (S.crateSteps ||= {})[s.key] || 0;
    if (reached <= paid) continue;
    let gift = 0;
    for (let i = paid; i < reached; i++) gift += CRATE_STEPS[i][1];
    S.crateSteps[s.key] = reached;
    (S.plat ||= {})[s.key] = platOf(s.key) + gift;
    msgs.push(`${s.name} crate ${CRATE_STEPS[reached - 1][0] * 100}% found: ${gift} Platinum crate${gift > 1 ? 's' : ''}${reached === CRATE_STEPS.length ? ' and a gold sleeve' : ''}`);
  }
  return msgs;
}
let shownFeat = null;
function renderCrates() {
  const tab = ['decade', 'collector'].includes(S.crateTab) ? S.crateTab : 'genre', ref = tab === 'collector' ? Object.keys(CPOOL)[0] || 'all' : 'all';
  const counts = crateCounts(), feat = featuredKey(), room = canOpen(ref), n = bulkCount(ref);
  $('#bulk').innerHTML = BULK_OPTS.map(o => `<button data-bulk="${o}" aria-pressed="${(S.bulk || 1) === o}">${o === 'max' ? `Max${room > 1 ? ` (${room})` : ''}` : o}</button>`).join('');
  $('#bulk-cost').textContent = room ? `${n > 1 ? `Opens ${n} crates as one pack` : 'Opens one crate'} · ${costText(n, ref)}` : `Not enough coins for ${tab === 'collector' ? 'a Collector crate' : 'a crate'}`;
  $('#featured').innerHTML = SETS[feat] ? `<button class="feat-card" data-crate="${esc(feat)}" style="--c:${esc(SETS[feat].color)}"><span class="eyebrow">Featured this week</span>
    <b>${esc(SETS[feat].name)} crate</b><span>Half price (${PACK_PRICE / 2} coins) and the fifth card is ${RAR[FEATURED_MIN]} or better.</span><small class="feat-left">${featuredLeft()}</small></button>` : '';
  shownFeat = feat;
  // A tile says what opening it costs, how much of it you've found and how far to its next reward.
  const crate = key => {
    const k = bulkCount(key), plat = platOf(key), plan = payPlan(key, k);
    const price = plan.plat === k ? `${k > 1 ? `×${k} ` : ''}Platinum` : k > 1 ? `×${k}${plan.coins ? '' : ' free'}`
      : plan.free ? 'Free' : `${priceOf(key)} coins`;
    const have = counts.have[key], total = counts.total[key];
    const genre = !!SETS[key] && !key.startsWith('dec') && key !== 'all';
    const steps = genre ? (S.crateSteps || {})[key] || 0 : 0, next = genre && CRATE_STEPS[steps];
    const gold = genre && steps === CRATE_STEPS.length;
    const flags = [key === feat ? '<span class="flag feat">Featured · half price</span>' : key === 'holiday' && xmasOn() ? '<span class="flag xmas">Christmas · half price</span>' : '', plat ? `<span class="flag plat">${plat} Platinum crate${plat > 1 ? 's' : ''}</span>` : ''].join('');
    return `<button class="crate${key === 'all' ? ' mixed' : ''}${gold ? ' gold' : ''}" data-crate="${esc(key)}">${sleeveHTML(key)}${flags ? `<div class="flags">${flags}</div>` : ''}
      <div class="price"><span>${price}</span><span>${fmt(have)}/${fmt(total)} found</span></div>
      ${genre ? `<div class="bar steps" title="${next ? `${fmt(Math.ceil(total * next[0]) - have)} more for ${next[1]} Platinum crate${next[1] > 1 ? 's' : ''}` : 'Every reward collected'}">${CRATE_STEPS.slice(0, -1).map(([f]) => `<span style="left:${f * 100}%"></span>`).join('')}<i style="width:${(total ? have / total * 100 : 0).toFixed(1)}%"></i></div>
      <small class="next">${next ? `${fmt(Math.ceil(total * next[0]) - have)} more for ${next[1]} Platinum crate${next[1] > 1 ? 's' : ''}` : 'Complete · gold sleeve'}</small>` : ''}</button>`;
  };
  document.querySelectorAll('[data-crates]').forEach(b => b.setAttribute('aria-pressed', b.dataset.crates === tab));
  if (tab === 'collector') {
    $('#featured').innerHTML = `<div class="coll-note"><b>Collector crates</b><span>${COLLECTOR_PRICE} coins each, coins only. Each card has a 1 in 2 chance of coming from the crate's collection when the collection has songs of the rarity it rolled, picked from songs you don't have yet where possible (songs on its albums, for an album collection). The fifth card is ${RAR[COLLECTOR_MIN]} or better, and half the time it's a song from the collection you don't have yet, whatever its rarity. The rest come from the Mixed crate.</span></div>`;
    $('#crates').innerHTML = Object.keys(CPOOL).map(collectorTile).join('');
    return;
  }
  $('#crates').innerHTML = crate('all') + (tab === 'decade' ? DECADES.map(d => crate(d.key)) : SET_LIST.map(s => crate(s.key))).join('');
}

// ---------- collector crates ----------
// One for each collection except the decades (which have crates of their own): twice the price
// of a crate, paid in coins only. Each of the first four cards has a COLLECTOR_ODDS chance of
// coming from the collection when it has songs of the rarity the card rolled, picked from songs
// you don't have yet where there are any (songs on its albums, for an album collection). The
// fifth card is Gold or better, and with the same chance it's a song from the collection you
// don't have yet, whatever rarities the collection holds (so the Rolling Stone songs, all of
// them Diamond, can turn up). Only missing songs come that way, so it can't make duplicates.
const COLLECTOR_PRICE = PACK_PRICE * 2, COLLECTOR_ODDS = 0.5, COLLECTOR_MIN = 2;
const isCollector = key => String(key).startsWith('coll:');
const collOf = key => COLL[key.slice(5)];
const crateColor = key => isCollector(key) ? collOf(key).color : key === 'all' ? 'var(--hot)' : SETS[key].color;
let CPOOL = {};
function buildCollectorPools() {
  CPOOL = {};
  for (const c of COLLS) {
    if (c.key.startsWith('dec')) continue;
    const songs = new Set(c.kind === 'albums' ? c.items.flatMap(a => a.songs.map(id => BY_ID[id]).filter(Boolean)) : c.items);
    const pool = [[], [], [], [], []];
    for (const x of songs) pool[x.rarity].push(x);
    CPOOL['coll:' + c.key] = pool;
  }
}
function weighted(w) {
  let t = Math.random() * w.reduce((a, b) => a + b);
  for (let i = 0; i < w.length; i++) if ((t -= w[i]) < 0) return i;
  return w.length - 1;
}
// taken: songs already dealt in this opening, which count as found when picking.
function rollCollector(key, taken) {
  const cp = CPOOL[key], used = new Set(), out = [];
  const isNew = c => !used.has(c.id) && !taken.has(c.id) && !copies(owned(c.id));
  for (let i = 0; i < 5; i++) {
    const min = i === 4 ? Math.max(COLLECTOR_MIN, S.pity >= PITY - 1 ? 3 : 1) : 0;
    let card = null, coll = false;
    if (Math.random() < COLLECTOR_ODDS) {
      if (i === 4) {
        const miss = cp.map(l => l.filter(isNew));
        let w = miss.map((l, r) => r >= min && l.length ? WEIGHTS[r] : 0);
        if (!w.some(Boolean) && min < 3) w = miss.map(l => l.length ? 1 : 0).map((x, r) => x * WEIGHTS[r]);
        if (w.some(Boolean)) card = rand(miss[weighted(w)]);
      } else {
        const list = (cp[rollRarity(0)] || []).filter(c => !used.has(c.id)), miss = list.filter(isNew);
        card = miss.length ? rand(miss) : list.length ? rand(list) : null;
      }
      coll = !!card;
    }
    if (!card) card = pickFrom(POOL.all, rollRarity(min), used);
    used.add(card.id); taken.add(card.id);
    out.push({ card, foil: !!card.foil || Math.random() < FOIL, coll });
  }
  S.pity = out.some(p => p.card.rarity >= 3) ? 0 : S.pity + 1;
  return out.sort((a, b) => a.card.rarity - b.card.rarity || a.foil - b.foil);
}
function collectorSleeve(key) {
  const c = collOf(key), covers = [];
  for (const x of c.items) { if (x.cover && !covers.includes(x.cover)) covers.push(x.cover); if (covers.length === 4) break; }
  return `<div class="sleeve collector" style="--c:${esc(c.color)}"><div class="crimp"></div>
    <div class="mosaic">${covers.map(m => coverImg(m)).join('')}</div>
    <div class="name"><small>Collector crate</small>${esc(c.name)}</div></div>`;
}
function collectorTile(key) {
  const c = collOf(key), st = collState(c), k = bulkCount(key);
  const missing = CPOOL[key].flat().filter(x => !copies(owned(x.id))).length;
  const price = k > 1 ? `×${k} · ${fmt(k * COLLECTOR_PRICE)} coins` : `${COLLECTOR_PRICE} coins`;
  return `<button class="crate collector" data-crate="${esc(key)}">${sleeveHTML(key)}
    <div class="price"><span>${price}</span><span>${fmt(st.have)}/${fmt(st.total)}${c.kind === 'albums' ? ' albums' : ''}</span></div>
    <small class="next">${missing ? `${fmt(missing)} song${missing > 1 ? 's' : ''} still to find` : 'Every song found'}</small></button>`;
}

function rollRarity(min) {
  const w = WEIGHTS.map((x, i) => i < min ? 0 : x);
  let t = Math.random() * w.reduce((a, b) => a + b);
  for (let i = 0; i < w.length; i++) if ((t -= w[i]) < 0) return i;
  return w.length - 1;
}
function pickFrom(pool, r, used) {
  for (const d of [0, 1, -1, 2, -2, 3, -3, 4, -4]) {
    const list = (pool[r + d] || []).filter(c => !used.has(c.id));
    if (list.length) return rand(list);
  }
}
// floor: the lowest rarity for the fifth card (Hit, Gold in the featured crate, Platinum in a
// Platinum crate, and Platinum when the pity count runs out).
function rollPack(key, floor = 1) {
  const pool = POOL[key], used = new Set(), out = [];
  for (let i = 0; i < 5; i++) {
    const min = i === 4 ? Math.max(floor, S.pity >= PITY - 1 ? 3 : 1) : 0;
    const card = pickFrom(pool, rollRarity(min), used);
    used.add(card.id);
    // Some songs always come out foil.
    out.push({ card, foil: !!card.foil || Math.random() < FOIL });
  }
  S.pity = out.some(p => p.card.rarity >= 3) ? 0 : S.pity + 1;
  return out.sort((a, b) => a.card.rarity - b.card.rarity || a.foil - b.foil);
}

function openCrate(key, want = bulkCount(key)) {
  tickFree();
  const n = Math.min(want, canOpen(key));
  if (n < 1) { toast('Not enough coins. Sell duplicates or win a Clash.'); return; }
  const plan = payPlan(key, n), feat = key === featuredKey();
  if (plan.plat) S.plat[key] -= plan.plat;
  if (plan.free) { if (S.free >= FREE_MAX) S.freeAt = Date.now(); S.free -= plan.free; }
  S.coins -= plan.coins;
  if (plan.coins) track('spend', null, plan.coins);
  // Each crate is rolled on its own (the fifth card and the pity count work per crate), then
  // they're dealt together, rarest last.
  const taken = new Set();
  const pulls = Array.from({ length: n }, (_, i) => isCollector(key) ? rollCollector(key, taken) : rollPack(key, i < plan.plat ? 3 : feat ? FEATURED_MIN : 1)).flat();
  if (isCollector(key)) (S.stats ||= {}).collector = (S.stats.collector || 0) + n;
  if (n > 1) pulls.sort((a, b) => a.card.rarity - b.card.rarity || a.foil - b.foil);
  for (const p of pulls) {
    const o = S.owned[p.card.id] || (S.owned[p.card.id] = { n: 0, f: 0, at: 0 });
    p.isNew = copies(o) === 0;
    p.foil ? o.f++ : o.n++;
    o.at = ++S.seq;
    if (p.isNew) o.got = o.at;
    p.count = copies(o);
  }
  // Pay the bonus the first time each album is completed, and tag the pull that finished it.
  for (const aid of new Set(pulls.map(p => p.card.album))) {
    const a = ALBUM[aid];
    if (!a || S.claimed[aid] || !complete(a)) continue;
    S.claimed[aid] = 1;
    S.coins += ALBUM_BONUS[a.rarity];
    const last = pulls.filter(p => p.card.album === aid && p.isNew).pop();
    if (last) last.completes = a;
  }
  S.opened += n;
  const st = S.stats ||= {};
  st.pulls ||= [0, 0, 0, 0, 0];
  for (const p of pulls) { st.pulls[p.card.rarity]++; if (p.foil) st.foils = (st.foils || 0) + 1; }
  save(); renderWallet();
  // Goals count each card when it's flipped, and the crate once every card is showing.
  showPack(key, pulls, n);
}

function showPack(key, pulls, crates = 1) {
  const ov = $('#pack'), bulk = crates > 1;
  let opened = 0;
  ov.hidden = false;
  ov.innerHTML = `<div class="pack-top">${fastButton()}${soundButton()}</div><div class="pack-stage"><p class="pack-hint" aria-live="polite">Tap the crate to tear it open</p>
    ${bulk ? `<p class="pack-count">${crates} crates · ${pulls.length} cards</p>` : ''}<button class="bigpack${bulk ? ' stack' : ''}" style="--c:${esc(crateColor(key))}" aria-label="Tear the crate open">${sleeveHTML(key)}</button></div>`;
  const hint = ov.querySelector('.pack-hint');
  const pack = ov.querySelector('.bigpack');
  pack.focus();
  ov.querySelector('#fast').addEventListener('click', e => {
    S.fast = !S.fast; save(); e.currentTarget.setAttribute('aria-pressed', S.fast);
    if (S.fast && ov.contains(pack)) pack.click();
  });
  pack.addEventListener('click', () => {
    if (pack.classList.contains('charge')) return;
    // The crate shakes and glows in the colour of the rarest card inside, with light rays behind it
    // for a Platinum or Diamond, before it tears open.
    const best = Math.max(...pulls.map(p => p.card.rarity)), calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const stage = ov.querySelector('.pack-stage');
    stage.style.setProperty('--glow', `var(--r${best})`);
    pack.classList.add('charge');
    if (best >= 3) stage.classList.add('rays');
    if (best === 4) hint.textContent = 'Something special in this one…';
    // Look up the clips now so each one can start the moment its card flips.
    // (A big pack looks up only the rarest card's clip, which plays at the end.)
    if (!S.muted) (bulk ? pulls.slice(-1) : pulls).forEach(p => clipFor(p.card).catch(() => {}));
    if (S.fast) { deal(); $('#reveal-all').click(); return; }
    setTimeout(() => { pack.classList.add('torn'); setTimeout(deal, calm ? 0 : 850); }, calm ? 0 : best >= 3 ? 900 : 450);
  });
  if (S.fast) pack.click();
  function deal() {
    hint.textContent = 'Tap each card to flip it';
    pack.remove();
    const stage = ov.querySelector('.pack-stage');
    // A big pack puts the buttons above its cards, and its cards deal in quickly.
    const summary = '<div class="summary"><button class="btn ghost" id="reveal-all">Reveal all</button></div>';
    stage.insertAdjacentHTML('beforeend', `${bulk ? summary : ''}<div class="hand${bulk ? ' bulk' : ''}">${pulls.map((p, i) => `<button class="flip g${p.card.rarity}" style="--i:${bulk ? (Math.min(i, 40) * 0.2).toFixed(1) : i}" aria-label="Flip card ${i + 1}">
      <div class="in"><div class="back">Crate Dig</div><div class="face">${cardHTML(p.card, { foil: p.foil, badge: (p.isNew ? '<span class="badge">New</span>' : `<span class="badge dup">×${p.count}</span>`) + (p.coll ? '<span class="cbadge">Collection</span>' : '') })}</div></div></button>`).join('')}</div>
      ${bulk ? '' : summary}`);
    stage.querySelectorAll('.flip').forEach((b, i) => b.addEventListener('click', () => flip(b, pulls[i])));
    $('#reveal-all').addEventListener('click', () => {
      const flips = [...stage.querySelectorAll('.flip')];
      const step = Math.min(S.fast ? 60 : 160, 4000 / flips.length);
      // A big pack's auto-reveal plays no clips on the way; the rarest card plays when it's done.
      flips.filter(b => !b.classList.contains('open')).forEach((b, n) => setTimeout(() => flip(b, pulls[flips.indexOf(b)], bulk), n * step));
    });
  }
  function flip(b, p, quiet) {
    if (b.classList.contains('open')) { if (opened === pulls.length) openDetail(p.card.id); return; }
    b.classList.add('open');
    if (!S.muted && !quiet && previewTrack(p.card)) playPreview(p.card);
    b.setAttribute('aria-label', `${p.card.title} by ${p.card.artist}, ${RAR[p.card.rarity]}${p.foil ? ' foil' : ''}`);
    if (p.card.rarity >= 3) {
      if (p.card.rarity === 4) { b.classList.add('big'); banner(p.foil ? 'Diamond foil!' : 'Diamond!'); }
      burst(b, p.card.rarity === 4 ? 22 : 12, p.card.rarity === 4);
    }
    if (p.card.rarity === 4 || (p.foil && p.card.rarity >= 2)) {
      const f = document.createElement('div'); f.className = 'flash'; document.body.append(f); setTimeout(() => f.remove(), 950);
    }
    if (p.card.rarity >= 3) hint.textContent = `${RAR[p.card.rarity]} pull: ${p.card.title}`;
    if (p.completes) {
      hint.textContent = `That completes ${p.completes.title}! +${ALBUM_BONUS[p.completes.rarity]} coins`;
      if (p.card.rarity < 4) { const f = document.createElement('div'); f.className = 'flash'; document.body.append(f); setTimeout(() => f.remove(), 950); }
    }
    track('pull', p); if (p.isNew) track('new', p.card); if (p.completes) track('albumdone', p.completes);
    if (++opened === pulls.length) finish();
  }
  function finish() {
    track('crate', { key, n: crates }, crates);
    if (xmasOn()) {
      const got = [];
      for (let i = 0; i < crates; i++) if (Math.random() < PRESENT_ODDS) got.push(unwrap());
      if (got.length) {
        save(); renderWallet();
        hint.insertAdjacentHTML('afterend', `<p class="present-note"><b>${got.length > 1 ? `${got.length} presents` : 'A present'} in the crate!</b> ${esc(giftText(got))}</p>`);
      }
    }
    const fresh = pulls.filter(p => p.isNew).length;
    const done = pulls.filter(p => p.completes).map(p => p.completes);
    const plural = (k, w) => `${k} ${w}${k > 1 ? 's' : ''}`;
    // A big pack sums up what came out of it.
    const tally = bulk ? [fresh ? plural(fresh, 'new song') : 'no new songs', ...[4, 3].map(r => [r, pulls.filter(p => p.card.rarity === r).length]).filter(([, k]) => k).map(([r, k]) => `${k} ${RAR[r]}`),
      ...(pulls.some(p => p.foil) ? [plural(pulls.filter(p => p.foil).length, 'foil')] : [])].join(' · ') : '';
    hint.textContent = done.length ? `Album${done.length > 1 ? 's' : ''} complete: ${done.map(a => a.title).join(', ')}${bulk ? ` · ${tally}` : ''}`
      : bulk ? `${crates} crates: ${tally}` : fresh ? `${fresh} new song${fresh > 1 ? 's' : ''} for your binder` : 'All repeats this time. Sell the spares in your binder.';
    if (isCollector(key)) { const k = pulls.filter(p => p.coll).length, kn = pulls.filter(p => p.coll && p.isNew).length; hint.textContent += ` · ${k} from ${collOf(key).name}${k ? `, ${kn} new` : ''}`; }
    if (bulk && !S.muted) { const top = pulls[pulls.length - 1]; if (previewTrack(top.card)) playPreview(top.card); }
    if (done.length) ov.querySelector(bulk ? '.hand' : '.pack-stage').insertAdjacentHTML(bulk ? 'beforebegin' : 'beforeend', `<div class="unlocks"><h2>Album unlocked</h2>
      <div class="unlock-row">${done.map(a => `<button class="unlock" data-open="${esc(a.id)}" aria-label="${esc(a.title)} album, +${ALBUM_BONUS[a.rarity]} coins">${cardHTML(a)}<span>+${ALBUM_BONUS[a.rarity]} coins</span></button>`).join('')}</div></div>`);
    const more = bulkCount(key), canAgain = canOpen(key) > 0;
    ov.querySelector('.summary').innerHTML = `<button class="btn" id="again" ${canAgain ? '' : 'disabled'}>Dig ${more > 1 ? `${more} more` : 'another'} (${canAgain ? costText(more, key).replace(/^Free$/, 'free') : priceOf(key) + ' coins'})</button>
      <button class="btn ghost" id="done">Done</button>`;
    $('#again').addEventListener('click', () => openCrate(key));
    $('#done').addEventListener('click', closePack);
    $('#again').focus();
  }
}
// Sparks that fly out from a card, rainbow for a Diamond.
function burst(el, n, rainbow) {
  const r = el.getBoundingClientRect(), box = document.createElement('div');
  box.className = 'burst';
  box.style.cssText = `left:${r.left + r.width / 2}px;top:${r.top + r.height / 2}px`;
  box.innerHTML = Array.from({ length: n }, (_, i) => `<i style="--a:${(i / n * 360 + Math.random() * 12).toFixed(0)}deg;--d:${(r.width * (0.7 + Math.random() * 0.6)).toFixed(0)}px;--c:${rainbow ? `hsl(${(i / n * 360).toFixed(0)} 95% 70%)` : 'var(--r3)'}"></i>`).join('');
  document.body.append(box);
  setTimeout(() => box.remove(), 1100);
}
function banner(text) {
  const b = document.createElement('div');
  b.className = 'banner'; b.textContent = text; b.setAttribute('aria-hidden', 'true');
  document.body.append(b);
  setTimeout(() => b.remove(), 1700);
}
function closePack() { stopPreview(); $('#pack').hidden = true; $('#pack').innerHTML = ''; route(); }

// ---------- binder ----------
const B = { page: 0, list: [], view: 'songs' };
const OWN_OPTS = {
  songs: [['own', 'Owned'], ['', 'Owned and missing'], ['miss', 'Missing'], ['dupe', 'Duplicates'], ['new', 'New since last visit']],
  albums: [['', 'All albums'], ['done', 'Complete'], ['part', 'In progress'], ['none', 'Not started']],
  artists: [['', 'All artists'], ['part', 'Started'], ['none', 'Not started'], ['badge', 'With a badge'], ['done', 'Every album complete']],
  colls: [],
};
const SORT_OPTS = {
  songs: [['no', 'Set number'], ['rar', 'Rarity'], ['new', 'Recently pulled'], ['az', 'Title A to Z'], ['year', 'Oldest first']],
  albums: [['no', 'Set number'], ['rar', 'Rarity'], ['prog', 'Closest to complete'], ['az', 'Title A to Z'], ['year', 'Oldest first']],
  artists: [['no', 'Genre'], ['az', 'Name A to Z'], ['prog', 'Most collected'], ['year', 'Earliest album first']],
  colls: [],
};
function setView(view, keepMenus) {
  B.view = view;
  document.querySelectorAll('[data-view]').forEach(b => b.setAttribute('aria-pressed', b.dataset.view === view));
  if (!keepMenus) {
    $('#f-own').innerHTML = OWN_OPTS[view].map(([v, t]) => `<option value="${v}">${t}</option>`).join('');
    $('#f-sort').innerHTML = SORT_OPTS[view].map(([v, t]) => `<option value="${v}">${t}</option>`).join('');
  }
  $('#q').placeholder = { songs: 'Search songs you own', albums: 'Search albums', artists: 'Search artists', colls: '' }[view];
  if (view === 'colls') B.coll = null;
  $('#f-rar').closest('label').style.display = view === 'artists' ? 'none' : '';
  renderBinder();
}
function setChips() {
  const cur = $('#f-set').value, albums = B.view === 'albums';
  if (B.view === 'artists') {
    const chip = (key, name, color) => {
      const pool = ARTISTS.filter(r => inSet(r, key));
      const got = pool.filter(r => artistProgress(r).have).length;
      return `<button class="set" style="--c:${esc(color)}" data-set="${esc(key)}" aria-pressed="${cur === key}"><b>${esc(name)}</b><small>${got} of ${pool.length} artists started</small><div class="bar"><i style="width:${(got / pool.length * 100).toFixed(1)}%"></i></div></button>`;
    };
    $('#sets').innerHTML = chip('', 'All sets', 'var(--hot)') + SET_LIST.map(s => chip(s.key, s.name, s.color)).join('');
    return;
  }
  const chip = (key, name, color) => {
    const pool = (albums ? ALBUMS : CARDS).filter(c => inSet(c, key));
    const got = pool.filter(c => albums ? complete(c) : copies(owned(c.id))).length;
    return `<button class="set" style="--c:${esc(color)}" data-set="${esc(key)}" aria-pressed="${cur === key}"><b>${esc(name)}</b><small>${got} of ${pool.length}${albums ? ' complete' : ''}</small><div class="bar"><i style="width:${(got / pool.length * 100).toFixed(1)}%"></i></div></button>`;
  };
  $('#sets').innerHTML = chip('', 'All sets', 'var(--hot)') + SET_LIST.map(s => chip(s.key, s.name, s.color)).join('');
}
// A performer on a soundtrack or various-artists album has just their own songs from it.
const artistAlbumSongs = (r, a) => r.only?.[a.id] || a.songs;
const artistSongs = r => r.albums.flatMap(a => artistAlbumSongs(r, a));
const artistAlbumDone = (r, a) => r.only?.[a.id] ? r.only[a.id].every(id => copies(owned(id))) : complete(a);
const artistProgress = r => { const ids = artistSongs(r); return { have: ids.filter(id => copies(owned(id))).length, total: ids.length }; };
// Artist badges: Bronze, Silver, Gold and Platinum for a quarter, half, three quarters and all of
// an artist's songs. Each pays coins once, more for artists with more songs. Artists with only a
// few songs (most guests on someone else's album) don't have badges.
const BADGES = [[0.25, 'Bronze', 1], [0.5, 'Silver', 2], [0.75, 'Gold', 3], [1, 'Platinum', 6]], BADGE_MIN = 8;
const badgePay = (i, total) => Math.max(25, Math.round(total * BADGES[i][2] / 5) * 5);
const badgeNeed = (i, total) => Math.ceil(total * BADGES[i][0]);
const badgeOf = (r, p = artistProgress(r)) => p.total < BADGE_MIN ? -1 : BADGES.filter((b, i) => p.have >= badgeNeed(i, p.total)).length - 1;
const badgeChip = t => t >= 0 ? `<span class="abadge b${t}">${BADGES[t][1]}</span>` : '';
// Pays any badges reached since the last check; returns how many and the coins.
function payBadges() {
  const paid = S.badges ||= {};
  let n = 0, coins = 0, top = null;
  for (const r of ARTISTS) {
    const p = artistProgress(r), t = badgeOf(r, p), had = paid[r.id] ?? -1;
    if (t <= had) continue;
    for (let i = had + 1; i <= t; i++) { coins += badgePay(i, p.total); n++; }
    paid[r.id] = t; top = { r, t };
  }
  S.coins += coins;
  return n ? { n, coins, top } : null;
}
const badgeCount = (min = 0) => Object.values(S.badges || {}).filter(t => t >= min).length;
function artistTile(r) {
  const p = artistProgress(r), done = r.albums.filter(a => artistAlbumDone(r, a)).length;
  return `<button class="artist-tile" data-artist="${esc(r.id)}" style="--c:${esc(SETS[r.set].color)}">
    <div class="stack">${r.albums.slice(0, 3).map(a => coverImg(a.cover, ' loading="lazy" decoding="async"')).join('')}</div>
    <b>${esc(r.name)}${badgeChip(badgeOf(r, p))}</b><small>${esc(SETS[r.set].name)} · ${r.albums.length} album${r.albums.length > 1 ? 's' : ''}</small>
    <small>${p.have} of ${p.total} song${p.total > 1 ? 's' : ''}${done ? ` · ${done} complete` : ''}</small>
    <div class="bar"><i style="width:${(p.have / p.total * 100).toFixed(1)}%"></i></div></button>`;
}
function renderArtists(q, set, own, sort) {
  const setIdx = Object.fromEntries(SET_LIST.map((s, i) => [s.key, i]));
  const pct = r => { const p = artistProgress(r); return p.have / p.total; };
  const list = ARTISTS.filter(r => {
    if (!inSet(r, set)) return false;
    const p = artistProgress(r);
    if (own === 'part' && !p.have) return false;
    if (own === 'none' && p.have) return false;
    if (own === 'done' && !r.albums.every(a => artistAlbumDone(r, a))) return false;
    if (own === 'badge' && badgeOf(r, p) < 0) return false;
    return !q || fold(r.name).includes(q);
  });
  const sorts = {
    no: (a, b) => setIdx[a.set] - setIdx[b.set] || a.name.localeCompare(b.name),
    az: (a, b) => a.name.localeCompare(b.name),
    prog: (a, b) => pct(b) - pct(a) || a.name.localeCompare(b.name),
    year: (a, b) => (a.albums[0].year || 9999) - (b.albums[0].year || 9999) || a.name.localeCompare(b.name),
  };
  list.sort(sorts[sort] || sorts.no);
  B.list = list;
  $('#b-count').textContent = list.length ? `${fmt(list.length)} artists. Open one to see every album and song in tracklist order.` : '';
  $('#grid').innerHTML = list.length ? list.map(artistTile).join('') : `<div class="empty"><p>Nothing matches these filters.</p></div>`;
  $('#pager').innerHTML = '';
}
// The binder's view, set, rarity, filter and sort come back after a reload.
const VIEW_KEY = 'crate-dig-binder-v1';
function rememberView() {
  try { localStorage.setItem(VIEW_KEY, JSON.stringify({ view: B.view, set: $('#f-set').value, rar: $('#f-rar').value, own: $('#f-own').value, sort: $('#f-sort').value })); } catch { }
}
function restoreView() {
  let v = {};
  try { v = JSON.parse(localStorage.getItem(VIEW_KEY)) || {}; } catch { }
  const view = SORT_OPTS[v.view] ? v.view : 'songs';
  B.view = view;
  document.querySelectorAll('[data-view]').forEach(b => b.setAttribute('aria-pressed', b.dataset.view === view));
  $('#f-own').innerHTML = OWN_OPTS[view].map(([x, t]) => `<option value="${x}">${t}</option>`).join('');
  $('#f-sort').innerHTML = SORT_OPTS[view].map(([x, t]) => `<option value="${x}">${t}</option>`).join('');
  // A value the menus no longer offer (a set taken out of the game) falls back to the first option.
  for (const [id, val] of [['#f-set', v.set], ['#f-rar', v.rar], ['#f-own', v.own], ['#f-sort', v.sort]]) {
    const el = $(id); if (val != null && [...el.options].some(o => o.value === val)) el.value = val;
  }
  setView(view, true);
}
// Songs that came in since the binder was last opened from another tab wear a New badge.
const isNewSong = id => { const o = S.owned[id]; return !!o && copies(o) > 0 && (o.got || 0) > (B.newSince ?? Infinity); };
function renderBinder(keepPage) {
  if (!keepPage) B.page = 0;
  rememberView();
  $('#view-binder').classList.toggle('in-colls', B.view === 'colls');
  $('.seg [data-view="colls"]').dataset.claim = collsToClaim() || '';
  if (B.view === 'colls') { renderCollections(); return renderSellButton(); }
  setChips();
  if (B.view === 'artists') {
    renderArtists(fold($('#q').value.trim()), $('#f-set').value, $('#f-own').value, $('#f-sort').value);
    return renderSellButton();
  }
  const albums = B.view === 'albums';
  const q = fold($('#q').value.trim()), set = $('#f-set').value, rar = $('#f-rar').value, own = $('#f-own').value, sort = $('#f-sort').value;
  const setIdx = Object.fromEntries(SET_LIST.map((s, i) => [s.key, i]));
  const pct = a => { const p = progress(a); return p.have / p.total; };
  let list = (albums ? ALBUMS : CARDS).filter(c => {
    if (!inSet(c, set)) return false;
    if (rar !== '' && c.rarity !== +rar) return false;
    if (albums) {
      const p = progress(c);
      if (own === 'done' && p.have < p.total) return false;
      if (own === 'part' && (p.have === 0 || p.have === p.total)) return false;
      if (own === 'none' && p.have > 0) return false;
      return !q || fold(c.title + ' ' + c.artist).includes(q);
    }
    const o = copies(owned(c.id));
    if (own === 'own' && !o) return false;
    if (own === 'miss' && o) return false;
    if (own === 'dupe' && o < 2) return false;
    if (own === 'new' && !isNewSong(c.id)) return false;
    return !q || (o && fold(c.title + ' ' + c.artist + ' ' + c.albumTitle).includes(q));
  });
  const bySet = (a, b) => setIdx[a.set] - setIdx[b.set] || a.no - b.no;
  const sorts = {
    no: bySet,
    rar: (a, b) => b.rarity - a.rarity || b.pop - a.pop,
    new: (a, b) => (owned(b.id)?.at || 0) - (owned(a.id)?.at || 0) || bySet(a, b),
    prog: (a, b) => (pct(a) === 1) - (pct(b) === 1) || pct(b) - pct(a) || bySet(a, b),
    az: albums ? (a, b) => a.title.localeCompare(b.title) : (a, b) => (copies(owned(b.id)) > 0) - (copies(owned(a.id)) > 0) || a.title.localeCompare(b.title),
    year: (a, b) => (a.year || 9999) - (b.year || 9999) || bySet(a, b),
  };
  list.sort(sorts[sort] || bySet);
  B.list = list;
  const pages = Math.max(1, Math.ceil(list.length / PAGE));
  B.page = Math.min(B.page, pages - 1);
  const slice = list.slice(B.page * PAGE, (B.page + 1) * PAGE);
  if (albums) {
    const done = list.filter(complete).length;
    $('#b-count').textContent = list.length ? `${fmt(list.length)} albums, ${fmt(done)} complete. Collect every song on an album to unlock its card.` : '';
  } else {
    const have = list.filter(c => copies(owned(c.id))).length;
    const inSetTotal = POOL[set || 'all'].reduce((n, l) => n + l.length, 0);
    $('#b-count').textContent = !list.length ? ''
      : own === 'own' ? `${fmt(have)} of ${fmt(inSetTotal)} songs collected. Show missing ones too from Filter and sort.`
      : `${fmt(list.length)} songs, ${fmt(have)} collected${q ? '. Search only looks through songs you own.' : ''}`;
  }
  $('#grid').innerHTML = slice.length ? slice.map(c => {
    if (albums) return cardHTML(c, { locked: !complete(c) });
    const o = owned(c.id);
    if (!copies(o)) return `<div class="slot"><div><b>${pad(c.no)}</b>${esc(SHORT[c.set])} song<br>${RAR[c.rarity]}</div></div>`;
    return cardHTML(c, { foil: o.f > 0, badge: isNewSong(c.id) ? '<span class="badge">New</span>' : copies(o) > 1 ? `<span class="badge dup">×${copies(o)}</span>` : '' });
  }).join('') : !albums && own === 'own' && !q && rar === ''
    ? `<div class="empty"><h2>No songs here yet</h2><p>Songs you pull from crates show up here.</p><a class="btn" href="#dig">Dig a crate</a></div>`
    : `<div class="empty"><p>Nothing matches these filters.</p></div>`;
  $('#pager').innerHTML = pages > 1 ? `<button class="btn ghost small" data-page="-1" ${B.page ? '' : 'disabled'}>Previous</button>
    <span>Page ${B.page + 1} of ${pages}</span><button class="btn ghost small" data-page="1" ${B.page < pages - 1 ? '' : 'disabled'}>Next</button>` : '';
  renderSellButton();
}
function renderSellButton() {
  renderTradeButton();
  const d = dupes();
  const db = $('#dupes-btn');
  db.textContent = d.count ? `Duplicates · ${fmt(d.count)}` : 'Duplicates';
  db.hidden = B.view === 'artists';
  $('#dupes-sum').textContent = d.count ? `You have ${fmt(d.count)} spare cop${d.count > 1 ? 'ies' : 'y'}, worth ${fmt(d.value)} coins if you sell them.` : 'No spare copies yet. Pull a song you already have and the extra copy shows up here.';
  const fn = ['#f-rar', '#f-own', '#f-sort'].filter(id => $(id).selectedIndex > 0).length;
  $('#filter-btn').textContent = fn ? `Filter and sort · ${fn}` : 'Filter and sort';
  const cr = craftable().length, cb = $('#craft-all');
  cb.textContent = cr ? `Make ${fmt(cr)} foil${cr > 1 ? 's' : ''}` : 'Make foils';
  cb.disabled = !cr;
  const btn = $('#sell-dupes');
  btn.dataset.armed = '';
  btn.textContent = d.count ? `Sell all for ${fmt(d.value)} coins` : "Nothing to sell";
  btn.disabled = !d.count;
}
function dupes() {
  let count = 0, value = 0;
  for (const id of distinct()) {
    const o = S.owned[id], r = BY_ID[id].rarity;
    const n = o.f > 0 ? o.n : o.n - 1, f = o.f > 0 ? o.f - 1 : 0;
    count += n + f; value += n * SELL[r] + f * SELL[r] * 3;
  }
  return { count, value };
}
function sellDupes() {
  const btn = $('#sell-dupes');
  if (!btn.dataset.armed) {
    btn.dataset.armed = '1'; btn.textContent = 'Tap again to confirm';
    setTimeout(() => { if (btn.dataset.armed) renderBinder(true); }, 4000);
    return;
  }
  const { count, value } = dupes();
  for (const id of distinct()) { const o = S.owned[id]; if (o.f > 0) { o.n = 0; o.f = 1; } else o.n = 1; }
  S.coins += value; save(); renderWallet(); renderBinder(true);
  toast(`Sold ${count} duplicates for ${fmt(value)} coins`);
  track('sell', null, count);
}

// ---------- trade-ins ----------
// Spare copies (every copy past the first) can be traded for a song you don't have. You pick
// which spares go: TRADE_SET of them get a random missing song from a set you choose, and
// TRADE_SONG get a missing song you name on an album page. The song's rarity is the average
// rarity of the spares, rounded down, so five Diamonds always get a Diamond.
const TRADE_SET = 5, TRADE_SONG = 8;
function spares() {
  const out = [];
  for (const id of distinct()) {
    const o = S.owned[id], r = BY_ID[id].rarity;
    const n = o.f > 0 ? o.n : o.n - 1, f = o.f > 0 ? o.f - 1 : 0;
    for (let i = 0; i < n; i++) out.push({ id, foil: false, v: SELL[r] });
    for (let i = 0; i < f; i++) out.push({ id, foil: true, v: SELL[r] * 3 });
  }
  return out.sort((a, b) => a.v - b.v);
}
// Spares grouped by song and finish, rarest first.
function spareGroups() {
  const g = new Map();
  for (const x of spares()) { const k = x.id + (x.foil ? '*' : ''); g.has(k) ? g.get(k).n++ : g.set(k, { k, id: x.id, foil: x.foil, n: 1 }); }
  return [...g.values()].sort((a, b) => BY_ID[b.id].rarity - BY_ID[a.id].rarity || b.foil - a.foil || BY_ID[a.id].title.localeCompare(BY_ID[b.id].title));
}
function giveCard(card) {
  const o = S.owned[card.id] || (S.owned[card.id] = { n: 0, f: 0, at: 0 });
  const first = !copies(o);
  o.n++; o.at = ++S.seq;
  if (first) o.got = o.at;
  const a = ALBUM[card.album];
  let bonus = 0;
  if (a && !S.claimed[a.id] && complete(a)) { S.claimed[a.id] = 1; bonus = ALBUM_BONUS[a.rarity]; S.coins += bonus; }
  save(); renderWallet();
  track('new', card);
  if (bonus) track('albumdone', a);
  toast(bonus ? `${card.title} completes ${a.title}! +${bonus} coins` : `Traded for ${card.title}`);
}
const T = { pick: [], key: '', target: null, rar: '', q: '' };
const tradeNeed = () => T.target ? TRADE_SONG : TRADE_SET;
const tradeRarity = () => T.pick.length ? Math.floor(T.pick.reduce((n, k) => n + BY_ID[k.replace('*', '')].rarity, 0) / T.pick.length) : null;
function openTrade(targetId) {
  Object.assign(T, { pick: [], target: targetId ? BY_ID[targetId] : null, rar: '', q: '' });
  if (!targetId) T.key = $('#f-set').value || T.key || '';
  $('#tradein').hidden = false;
  renderTrade();
  $('#tradein .sheet').scrollTop = 0;
}
function renderTrade() {
  const need = tradeNeed(), groups = spareGroups(), total = groups.reduce((n, g) => n + g.n, 0);
  const used = k => T.pick.filter(x => x === k).length;
  const full = T.pick.length >= need, r = full ? tradeRarity() : null;
  const missing = rr => (POOL[T.key || 'all'][rr] || []).filter(c => !copies(owned(c.id))).length;
  let result = '', ok = false;
  if (T.target) {
    const want = T.target.rarity;
    result = !full ? `Pick ${need - T.pick.length} more. Their average rarity must be ${RAR[want]} or better.`
      : r >= want ? (ok = true, `You'll get <b>${esc(T.target.title)}</b>, a ${RAR[want]} song.`)
      : `These average out to ${RAR[r]}. This song is ${RAR[want]}, so swap in rarer duplicates.`;
  } else {
    const where = T.key ? `${SETS[T.key].name} ` : '';
    result = !full ? `Pick ${need - T.pick.length} more.${T.pick.length ? ` So far they average out to ${RAR[tradeRarity()]}.` : ''}`
      : missing(r) ? (ok = true, `You'll get a <b class="rar-word r${r}">${RAR[r]}</b> ${esc(where)}song you don't have yet.`)
      : `You already have every ${RAR[r]} ${esc(where)}song. Pick another set or other duplicates.`;
  }
  const list = groups.filter(g => (T.rar === '' || BY_ID[g.id].rarity === +T.rar) && (!T.q || fold(BY_ID[g.id].title + ' ' + BY_ID[g.id].artist).includes(T.q)));
  const chip = (v, label) => `<button data-trade-rar="${v}" aria-pressed="${T.rar === v}">${label}</button>`;
  $('#tradein .sheet').innerHTML = `<h2>Trade in duplicates</h2>
    <p>${T.target ? `Pick ${need} duplicates for <b>${esc(T.target.title)}</b> by ${esc(T.target.artist)}.` : `Pick ${need} duplicates for a song you don't have yet.`}
      You get the average rarity of what you trade, rounded down: five Diamonds always get a Diamond.</p>
    ${T.target ? '' : `<label class="trade-set">From <select id="trade-set"><option value="">Any set</option>${SET_LIST.map(x => `<option value="${esc(x.key)}">${esc(x.name)}</option>`).join('')}
      <optgroup label="Decades">${DECADES.map(x => `<option value="${esc(x.key)}">${esc(x.name)}</option>`).join('')}</optgroup></select></label>`}
    <div class="trade-tray">${Array.from({ length: need }, (_, i) => {
      const k = T.pick[i];
      if (!k) return `<div class="tslot"></div>`;
      const c = BY_ID[k.replace('*', '')];
      return `<button class="tslot full r${c.rarity}" data-trade-drop="${i}" title="Take out ${esc(c.title)}">${coverImg(c.cover)}<span>${RAR[c.rarity]}${k.endsWith('*') ? ' foil' : ''}</span></button>`;
    }).join('')}</div>
    <p class="trade-result${ok ? ' ok' : ''}" aria-live="polite">${result}</p>
    <div class="row"><button class="btn" id="trade-go" ${ok ? '' : 'disabled'}>Trade</button>
      <button class="btn ghost" id="trade-fill" ${total >= need ? '' : 'disabled'}>Fill with my lowest duplicates</button>
      ${T.pick.length ? '<button class="btn ghost" id="trade-clear">Clear</button>' : ''}<button class="btn ghost" data-close>Close</button></div>
    <div class="trade-filters"><input id="trade-q" type="search" placeholder="Search your duplicates" aria-label="Search your duplicates" value="${esc(T.q)}">
      <div class="seg small" role="group" aria-label="Rarity">${chip('', 'All')}${RAR.map((x, i) => chip(String(i), x)).join('')}</div></div>
    <p class="fine">${fmt(total)} duplicate${total === 1 ? '' : 's'} to trade. Tap one to add it.</p>
    <ul class="spares">${list.slice(0, 150).map(g => {
      const c = BY_ID[g.id], left = g.n - used(g.k);
      return `<li><button data-trade-add="${esc(g.k)}" ${left && !full ? '' : 'disabled'}>${coverImg(c.cover, ' loading="lazy"')}<span class="t"><b>${esc(c.title)}</b><small>${esc(c.artist)}</small></span>
        <span class="rar r${c.rarity}">${RAR[c.rarity]}${g.foil ? ' foil' : ''}</span><span class="n">×${left}</span></button></li>`;
    }).join('') || '<li class="fine">No duplicates here.</li>'}</ul>
    ${list.length > 150 ? `<p class="fine">Showing 150 of ${fmt(list.length)}. Search or pick a rarity to narrow it down.</p>` : ''}`;
  const sel = $('#trade-set'); if (sel) { sel.value = T.key; sel.onchange = () => { T.key = sel.value; renderTrade(); }; }
  const q = $('#trade-q'); q.oninput = () => { T.q = fold(q.value.trim()); renderTrade(); const n = $('#trade-q'); n.focus(); n.setSelectionRange(n.value.length, n.value.length); };
  $('#trade-go').onclick = doTrade;
  $('#trade-fill').onclick = () => {
    const pool = spares().map(x => x.id + (x.foil ? '*' : '')), rest = [...T.pick];
    for (const k of pool) { const i = rest.indexOf(k); if (i >= 0) rest.splice(i, 1); else if (T.pick.length < need) T.pick.push(k); }
    renderTrade();
  };
  if ($('#trade-clear')) $('#trade-clear').onclick = () => { T.pick = []; renderTrade(); };
}
function doTrade() {
  const r = tradeRarity();
  let card = T.target;
  if (!card) {
    const list = (POOL[T.key || 'all'][r] || []).filter(c => !copies(owned(c.id)));
    if (!list.length) return;
    card = rand(list);
  }
  for (const k of T.pick) { const o = S.owned[k.replace('*', '')]; k.endsWith('*') ? o.f-- : o.n--; }
  T.pick = [];
  (S.stats ||= {}).trades = (S.stats.trades || 0) + 1;
  track('trade');
  $('#tradein').hidden = true;
  giveCard(card);
  if (!$('#view-binder').hidden) renderBinder(true);
  openDetail(T.target ? card.album : card.id);
}
function renderTradeButton() {
  const btn = $('#trade'), n = spares().length;
  btn.textContent = 'Trade in duplicates';
  btn.disabled = n < TRADE_SET;
  btn.title = n < TRADE_SET ? `You need ${TRADE_SET} duplicates. You have ${n}.` : '';
}

// ---------- collections ----------
// Lists that cut across the sets. Each pays coins at a quarter, half, three quarters and all
// of the way; claim them from the collection's tile. Album collections count complete albums.
const COLL_STEPS = [0.25, 0.5, 0.75, 1];
const COLL_PAY = { songs: [150, 300, 600, 1500], albums: [250, 500, 1000, 2500] };
let COLLS = [], COLL = {};
function buildCollections() {
  const decade = (from, to, name) => ({ key: 'dec' + from, name, kind: 'songs', color: SETS['dec' + from].color,
    blurb: `Every song in the game released ${from < 1950 ? 'before 1960' : `from ${from} to ${to}`}.`,
    items: CARDS.filter(c => inDecade(c, from)).sort((a, b) => a.year - b.year || b.pop - a.pop) });
  COLLS = [
    { key: 'rs-songs', name: 'Rolling Stone 500 Songs', kind: 'songs', color: '#e8213a', num: c => c.rs,
      blurb: "Rolling Stone's 500 Greatest Songs of All Time. Every one is a Diamond foil.", items: CARDS.filter(c => c.rs).sort((a, b) => a.rs - b.rs) },
    { key: 'rs-albums', name: 'Rolling Stone 500 Albums', kind: 'albums', color: '#e8213a', num: a => a.rs,
      blurb: "Rolling Stone's 500 Greatest Albums of All Time. An album counts once you've found every song on it.", items: ALBUMS.filter(a => a.rs).sort((a, b) => a.rs - b.rs) },
    { key: 'sold', name: 'Best-Selling Albums', kind: 'albums', color: 'var(--r4)',
      blurb: 'The best-selling albums ever: Diamond for 30 million copies or more, Platinum for 20 million or more. An album counts once you\'ve found every song on it.',
      items: ALBUMS.filter(a => a.sold).sort((a, b) => b.sold - a.sold || (a.year || 0) - (b.year || 0)) },
    { key: 'no1', name: 'Billboard No. 1 Hits', kind: 'songs', color: 'var(--r3)',
      blurb: 'Songs in the game that reached No. 1 on the Billboard Hot 100, oldest first. Each is at least Platinum, and Diamond after 10 weeks at No. 1.',
      items: CARDS.filter(c => c.no1).sort((a, b) => (a.year || 0) - (b.year || 0) || b.no1 - a.no1) },
    { key: 'aoty', name: 'Grammy Albums of the Year', kind: 'albums', color: 'var(--gold)', num: a => a.aoty,
      blurb: 'Every Grammy Album of the Year winner in the game, by the year it won. Each is at least Platinum. An album counts once you\'ve found every song on it.',
      items: ALBUMS.filter(a => a.aoty).sort((a, b) => a.aoty - b.aoty) },
    { key: 'roty', name: 'Grammy Records of the Year', kind: 'songs', color: '#f4a259',
      blurb: 'Every Grammy Record of the Year winner in the game, by the year it won. Each is at least Platinum.',
      items: CARDS.filter(c => c.roty).sort((a, b) => a.roty - b.roty) },
    { key: 'oscar', name: 'Oscar-Winning Songs', kind: 'songs', color: '#e0b84f',
      blurb: 'Songs that won the Academy Award for Best Original Song, by the year of the film. Each is at least Gold.',
      items: CARDS.filter(c => c.oscar).sort((a, b) => a.oscar - b.oscar) },
    { key: 'esc', name: 'Eurovision Winners', kind: 'songs', color: '#4f8dff',
      blurb: 'Songs that won the Eurovision Song Contest, by the year they won. Each is at least Gold.',
      items: CARDS.filter(c => c.esc).sort((a, b) => a.esc - b.esc) },
    { key: 'uk', name: 'UK No. 1 Singles', kind: 'songs', color: '#e5383b',
      blurb: 'Songs in the game that reached No. 1 on the UK Singles Chart, oldest first. Each is at least Gold, and Platinum after 5 weeks at No. 1.',
      items: CARDS.filter(c => c.uk).sort((a, b) => (a.year || 0) - (b.year || 0) || b.uk - a.uk) },
    { key: 'mercury', name: 'Mercury Prize Winners', kind: 'albums', color: '#b388ff',
      blurb: 'Every Mercury Prize winner in the game, the award for the best album from the UK or Ireland, by the year it won. Each is at least Gold. An album counts once you\'ve found every song on it.',
      items: ALBUMS.filter(a => a.mercury).sort((a, b) => a.mercury - b.mercury) },
    decade(0, 1959, 'Before 1960'),
    ...[1960, 1970, 1980, 1990, 2000, 2010, 2020].map(y => decade(y, y + 9, `The ${y}s`)),
  ].filter(c => c.items.length);
  COLLS.forEach(c => { COLL[c.key] = c; });
}
const collHave = c => c.items.filter(x => c.kind === 'albums' ? complete(x) : copies(owned(x.id))).length;
// How many steps are reached, and how many are paid.
function collState(c) {
  const have = collHave(c), total = c.items.length;
  const reached = COLL_STEPS.filter(f => have >= Math.ceil(total * f)).length;
  return { have, total, reached, paid: (S.colls || {})[c.key] || 0 };
}
function claimColl(key) {
  const c = COLL[key], st = collState(c);
  if (st.paid >= st.reached) return;
  let pay = 0;
  for (let i = st.paid; i < st.reached; i++) pay += COLL_PAY[c.kind][i];
  (S.colls ||= {})[key] = st.reached;
  S.coins += pay; save(); renderWallet(); renderBinder(true);
  toast(st.reached === 4 ? `${c.name} complete! +${fmt(pay)} coins` : `${c.name}: ${COLL_STEPS[st.reached - 1] * 100}% collected. +${fmt(pay)} coins`);
}
const collsToClaim = () => COLLS.filter(c => { const st = collState(c); return st.reached > st.paid; }).length;
function collTile(c) {
  const st = collState(c), pays = COLL_PAY[c.kind];
  const next = st.paid < st.reached ? null : st.reached < 4 ? Math.ceil(st.total * COLL_STEPS[st.reached]) : null;
  const claim = st.paid < st.reached ? pays.slice(st.paid, st.reached).reduce((a, b) => a + b) : 0;
  return `<div class="coll-tile" style="--c:${c.color}">
    <button class="coll-open" data-coll="${esc(c.key)}"><b>${esc(c.name)}</b>
      <small>${fmt(st.have)} of ${fmt(st.total)} ${c.kind === 'albums' ? 'albums complete' : 'songs'}</small>
      <div class="bar steps">${COLL_STEPS.slice(0, 3).map(f => `<span style="left:${f * 100}%"></span>`).join('')}<i style="width:${(st.have / st.total * 100).toFixed(1)}%"></i></div>
      <small class="coll-next">${st.paid === 4 ? 'Complete. Every reward paid' : next ? `${fmt(next - st.have)} more for +${fmt(pays[st.reached])} coins` : ''}</small></button>
    ${claim ? `<button class="btn small" data-claim="${esc(c.key)}">Claim ${fmt(claim)} coins</button>` : ''}</div>`;
}
function renderCollections() {
  const c = COLL[B.coll];
  $('#trade').hidden = true;
  if (!c) {
    B.list = [];
    const n = collsToClaim();
    $('#b-count').textContent = `Lists that cut across the sets. Each pays coins at 25%, 50%, 75% and 100%.${n ? ` ${n} reward${n > 1 ? 's' : ''} to claim.` : ''}`;
    $('#grid').innerHTML = `<div class="colls">${COLLS.map(collTile).join('')}</div>`;
    $('#pager').innerHTML = '';
    return;
  }
  const st = collState(c), albums = c.kind === 'albums';
  const list = c.items;
  B.list = list;
  const pages = Math.max(1, Math.ceil(list.length / PAGE));
  B.page = Math.min(B.page, pages - 1);
  const slice = list.slice(B.page * PAGE, (B.page + 1) * PAGE);
  $('#b-count').innerHTML = `<button class="btn ghost small" data-coll="">All collections</button> <b>${esc(c.name)}</b>: ${fmt(st.have)} of ${fmt(st.total)}${albums ? ' complete' : ''}. ${esc(c.blurb)}`;
  $('#grid').innerHTML = `${st.reached > st.paid ? `<div class="colls">${collTile(c)}</div>` : ''}` + slice.map(x => {
    if (albums) return cardHTML(x, { locked: !complete(x) });
    const o = owned(x.id), no = c.num ? `No. ${c.num(x)}` : x.year;
    if (!copies(o)) return `<div class="slot"><div><b>${c.num ? pad(c.num(x)) : esc(x.year)}</b>${esc(SHORT[x.set])} song<br>${RAR[x.rarity]}</div></div>`;
    return cardHTML(x, { foil: o.f > 0, badge: `<span class="badge">${esc(no)}</span>` });
  }).join('');
  $('#pager').innerHTML = pages > 1 ? `<button class="btn ghost small" data-page="-1" ${B.page ? '' : 'disabled'}>Previous</button>
    <span>Page ${B.page + 1} of ${pages}</span><button class="btn ghost small" data-page="1" ${B.page < pages - 1 ? '' : 'disabled'}>Next</button>` : '';
}

// ---------- detail ----------
let detailId = null, detailBack = null;
function detailShell(c, cardOpts, body) {
  const ov = $('#detail');
  ov.hidden = false;
  const preview = previewTrack(c) ? `<div class="preview"><button class="btn ghost" data-preview="${esc(c.id)}" aria-pressed="false">${SPEAKER(true)}<span>Play 30-second preview</span></button><div class="pbar" aria-hidden="true"><i></i></div></div>` : '';
  ov.innerHTML = `<div class="detail"><div class="tilt">${cardHTML(c, cardOpts)}</div><div>${body}
    ${preview}</div></div>`;
  const tilt = ov.querySelector('.tilt'), card = tilt.querySelector('.card');
  tilt.addEventListener('pointermove', e => {
    const r = card.getBoundingClientRect(), x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
    card.style.setProperty('--ry', `${(x - .5) * 24}deg`); card.style.setProperty('--rx', `${(.5 - y) * 24}deg`);
    card.style.setProperty('--mx', `${x * 100}%`); card.style.setProperty('--my', `${y * 100}%`); card.style.setProperty('--px', x * 100);
  });
  tilt.addEventListener('pointerleave', () => { card.style.setProperty('--rx', '0deg'); card.style.setProperty('--ry', '0deg'); });
  ov.querySelector('[data-preview]')?.addEventListener('click', () => nowPlaying === c.id ? stopPreview() : playPreview(c));
  syncPlayers();
  ov.querySelector('[data-close]').focus();
}
// The lists a song or album is on, for its detail page.
function honours(c) {
  const h = [];
  if (c.rs) h.push(`Rolling Stone 500 ${c.kind === 'album' ? 'Albums' : 'Songs'}, no. ${c.rs}`);
  if (c.no1) h.push(`Billboard Hot 100 No. 1, ${c.no1} week${c.no1 > 1 ? 's' : ''}`);
  if (c.aoty) h.push(`Grammy Album of the Year, ${c.aoty}`);
  if (c.uk) h.push(`UK Singles Chart No. 1, ${c.uk} week${c.uk > 1 ? 's' : ''}`);
  if (c.roty) h.push(`Grammy Record of the Year, ${c.roty}`);
  if (c.oscar) h.push(`Academy Award for Best Original Song, ${c.oscar}`);
  if (c.esc) h.push(`Eurovision Song Contest winner, ${c.esc}`);
  if (c.mercury) h.push(`Mercury Prize, ${c.mercury}`);
  if (c.sold) h.push(`Best-selling albums, ${c.sold === 4 ? '30 million copies or more' : '20 million copies or more'}`);
  return h.length ? ['On the lists', h.map(esc).join('<br>')] : null;
}
const factsHTML = facts => `<dl class="facts">${facts.filter(Boolean).map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('')}</dl>`;
function openDetail(id) {
  if (nowPlaying && nowPlaying !== id) stopPreview();
  if (ARTIST[id]) return openArtist(id);
  if (ALBUM[id]) return openAlbum(id);
  const c = BY_ID[id], o = owned(id);
  if (!c || !copies(o)) return;
  detailId = id;
  const a = ALBUM[c.album], p = progress(a);
  const value = SELL[c.rarity], last = copies(o) === 1;
  const breaks = last && complete(a);
  detailShell(c, { foil: o.f > 0 }, `<h2>${esc(c.title)}</h2><p class="sub">${RAR[c.rarity]} song · ${esc(SETS[c.set].name)} no. ${pad(c.no)}</p>
    ${factsHTML([
      ['Artist', `<button class="link" data-artist="${esc('artist:' + c.artist)}">${esc(c.artist)}</button>`],
      ['Album', `<button class="link" data-open="${esc(a.id)}">${esc(a.title)}</button> <span class="dim">${p.have} of ${p.total} songs</span>`],
      c.track ? ['Track', `${c.track} of ${a.tracks || a.songs.length}`] : null,
      ['Released', esc(c.year || 'Unknown')],
      c.anime ? ['Anime theme', esc(c.anime)] : null,
      c.game ? ['Game theme', esc(c.game)] : null,
      ['Length', mmss(c.duration)],
      c.link && !c.ap ? ['Deezer rank', fmt(c.pop)] : null,
      ['In your binder', `${copies(o)} cop${copies(o) > 1 ? 'ies' : 'y'}${o.f ? `, ${o.f} foil` : ''}`],
      honours(c),
    ])}
    <div class="row">${c.link ? `<a class="btn" href="${esc(c.link)}" target="_blank" rel="noopener">${listenOn(c.link)}</a>` : ''}
    ${o.n >= FOIL_CRAFT ? `<button class="btn ghost" id="craft-one" title="Turns ${FOIL_CRAFT} regular copies into one foil copy">Make a foil (uses ${FOIL_CRAFT} copies)</button>` : ''}
    <button class="btn ghost" id="sell-one">${last ? 'Sell your last copy' : 'Sell one'} (+${o.n ? value : value * 3})</button>
    <button class="btn ghost" data-close>Close</button></div>`);
  $('#craft-one')?.addEventListener('click', () => {
    craftFoil(o, 1); save(); toast(`${c.title} is now foil`);
    if (!$('#view-binder').hidden) renderBinder(true);
    openDetail(id);
  });
  $('#sell-one').addEventListener('click', e => {
    const b = e.currentTarget;
    if (last && !b.dataset.armed) { b.dataset.armed = '1'; b.textContent = breaks ? `Tap again: this breaks ${a.title}` : 'Tap again to sell it'; return; }
    const earned = o.n ? value : value * 3;
    if (o.n) o.n--; else o.f--;
    S.coins += earned;
    if (!last) track('sell');
    if (!copies(o)) delete S.owned[id];
    save(); renderWallet(); toast(`Sold for ${fmt(earned)} coins`);
    if (copies(S.owned[id])) openDetail(id); else closeDetail();
  });
}
function openAlbum(id) {
  const a = ALBUM[id], p = progress(a), done = p.have === p.total;
  detailId = id;
  const songs = a.songs.map(sid => BY_ID[sid]).filter(Boolean);
  detailShell(a, { locked: !done }, `<h2>${esc(a.title)}</h2><p class="sub">${RAR[a.rarity]} album · ${esc(SETS[a.set].name)} album no. ${pad(a.no)}</p>
    <p class="${done ? 'got' : 'dim'}">${done ? `Complete. You collected all ${p.total} songs.` : `${p.have} of ${p.total} songs found. Completing it pays ${ALBUM_BONUS[a.rarity]} coins.`}</p>
    ${tracklistHTML(songs)}
    ${factsHTML([
      ['Artist', `<button class="link" data-artist="${esc('artist:' + a.artist)}">${esc(a.artist)}</button>`],
      ['Released', esc(a.year || 'Unknown')],
      ['On the record', `${a.tracks} tracks, ${hm(a.duration)}`],
      a.pop ? ['Deezer fans', fmt(a.pop)] : null,
      a.label ? ['Label', esc(a.label)] : null,
      honours(a),
    ])}
    <div class="row">${a.link ? `<a class="btn" href="${esc(a.link)}" target="_blank" rel="noopener">${listenOn(a.link)}</a>` : ''}
    ${done ? '' : `<button class="btn ghost" data-chase="${esc(a.id)}" aria-pressed="${S.chase === a.id}">${S.chase === a.id ? 'Stop chasing' : 'Chase this album'}</button>`}
    <button class="btn ghost" data-close>Close</button></div>`);
}
function tracklistHTML(songs) {
  const spareCount = spares().length;
  return `<ol class="tracklist">${songs.map(c => {
    const o = owned(c.id), have = copies(o) > 0;
    const title = have ? `<button class="link" data-open="${esc(c.id)}">${esc(c.title)}</button>` : `<span class="dim">${esc(c.title)}</span>`;
    const tag = have ? (copies(o) > 1 ? `×${copies(o)}` : 'Owned') + (o.f ? ' · foil' : '')
      : `<button class="trade" data-trade="${esc(c.id)}" ${spareCount >= TRADE_SONG ? '' : 'disabled'} title="Trade ${TRADE_SONG} duplicates averaging ${RAR[c.rarity]} or better for this song${spareCount >= TRADE_SONG ? '' : `. You have ${spareCount}.`}">Trade</button>`;
    return `<li class="${have ? 'have' : 'miss'}"><span class="no">${c.track || ''}</span>${title}<span class="len">${mmss(c.duration)}</span><span class="own">${tag}</span><span class="rar r${c.rarity}">${RAR[c.rarity]}</span></li>`;
  }).join('')}</ol>`;
}
function badgeRow(r, p) {
  if (p.total < BADGE_MIN) return '';
  const t = badgeOf(r, p), next = BADGES[t + 1];
  return `<div class="badge-row">${BADGES.map(([, name], i) => `<span class="abadge b${i}${i <= t ? '' : ' off'}" title="${name}: ${fmt(badgeNeed(i, p.total))} songs, +${fmt(badgePay(i, p.total))} coins">${name}</span>`).join('')}
    <small>${next ? `${fmt(badgeNeed(t + 1, p.total) - p.have)} more song${badgeNeed(t + 1, p.total) - p.have > 1 ? 's' : ''} for ${next[1]} · +${fmt(badgePay(t + 1, p.total))} coins` : 'Every badge earned'}</small></div>`;
}
function openArtist(id) {
  const r = ARTIST[id];
  if (!r) return;
  detailBack = null;
  if (nowPlaying) stopPreview();
  detailId = id;
  const p = artistProgress(r), set = SETS[r.set];
  const ov = $('#detail');
  ov.hidden = false;
  ov.innerHTML = `<div class="artist-page" style="--c:${esc(set.color)}">
    <div class="artist-head"><div><p class="eyebrow">${esc(set.name)}</p><h2>${esc(r.name)}</h2>
      <p class="sub">${r.albums.length} album${r.albums.length > 1 ? 's' : ''} · ${p.have} of ${p.total} songs collected</p>
      <div class="bar"><i style="width:${(p.have / p.total * 100).toFixed(1)}%"></i></div>${badgeRow(r, p)}</div>
      <button class="btn ghost" data-close>Close</button></div>
    ${r.albums.map(a => {
      const guest = r.only?.[a.id], songs = artistAlbumSongs(r, a).map(sid => BY_ID[sid]).filter(Boolean);
      const ap = guest ? { have: guest.filter(id => copies(owned(id))).length, total: guest.length } : progress(a);
      return `<section class="artist-album">
        <button class="cover" data-open="${esc(a.id)}" aria-label="Open ${esc(a.title)}">${coverImg(a.cover, ' loading="lazy" decoding="async"')}</button>
        <div><h3><button class="link" data-open="${esc(a.id)}">${esc(a.title)}</button></h3>
          <p class="sub">${esc(a.year || 'Unknown year')} · ${guest ? `On ${a.artist === 'Soundtrack' ? 'a soundtrack' : `a ${esc(a.artist)} album`}` : `${RAR[a.rarity]} album`} · ${ap.have} of ${ap.total} song${ap.total > 1 ? 's' : ''}${artistAlbumDone(r, a) ? ' · complete' : ''}</p>
          ${tracklistHTML(songs)}</div></section>`;
    }).join('')}</div>`;
  ov.querySelector('[data-close]').focus();
}
function closeDetail() {
  if (detailBack) { const back = detailBack; detailBack = null; return openArtist(back); } if (nowPlaying === detailId || $('#pack').hidden) stopPreview(); $('#detail').hidden = true; $('#detail').innerHTML = ''; detailId = null; if (!$('#pack').hidden) return; route(true); }
function stepDetail(d) {
  const ids = B.list.filter(c => c.kind !== 'track' || copies(owned(c.id))).map(c => c.id);
  const i = ids.indexOf(detailId);
  if (i >= 0 && ids[i + d]) openDetail(ids[i + d]);
}

// ---------- clash ----------
let C = null;
function renderClash() {
  const r = S.clash;
  $('#record').textContent = `${r.w} W · ${r.l} L · ${r.d} D`;
  const el = $('#clash');
  if (!C) {
    const n = distinct().length;
    el.innerHTML = n < 5
      ? `<div class="empty"><h2>You need five different cards</h2><p>You have ${n}. Dig a few crates and come back.</p><a class="btn" href="#dig">Go digging</a></div>`
      : `<div class="empty"><h2>Ready when you are</h2><p>You'll be dealt five random cards from your binder. The rival gets cards of the same rarity.</p><button class="btn" id="deal">Deal a hand</button></div>`;
    $('#deal')?.addEventListener('click', dealClash);
    return;
  }
  const stat = C.stats[C.round];
  const pips = C.results.map(x => `<i class="${x}"></i>`).join('') + '<i></i>'.repeat(5 - C.results.length);
  const mine = C.play ? cardHTML(C.play.card, { foil: C.play.foil }) : `<div class="slot"><div>Pick a card<br>from your hand</div></div>`;
  const theirs = C.rplay ? cardHTML(C.rplay.card, { foil: C.rplay.foil }) : `<div class="back" style="aspect-ratio:5/7">Rival</div>`;
  const over = C.results.length === 5;
  let verdict = '';
  if (C.play) {
    const a = C.play.card[stat], b = C.rplay.card[stat];
    verdict = `<p class="result"><b>${a} vs ${b}</b>: ${a > b ? 'you take the round' : a < b ? 'the rival takes it' : 'a tie'}.</p>`;
  }
  el.innerHTML = `<div class="stat-call">Round ${Math.min(C.round + 1, 5)} of 5 · <b>${STATS[stat]}</b></div>
    <div class="pips" aria-label="Rounds">${pips}</div>
    <div class="arena"><div class="side"><small>You</small><div>${mine}</div></div><div class="vs">vs</div><div class="side"><small>Rival</small><div>${theirs}</div></div></div>
    ${verdict}
    <div class="row" style="justify-content:center;margin-bottom:22px">${C.play ? (over ? '' : '<button class="btn" id="next-round">Next round</button>') : ''}${over ? endClash() : ''}</div>
    <div class="myhand">${C.hand.map((p, i) => `<button data-play="${i}" class="${p.used ? 'used' : ''}" ${p.used || C.play ? 'disabled' : ''} aria-label="Play ${esc(p.card.title)}, ${STATS[stat]} ${p.card[stat]}">${cardHTML(p.card, { foil: p.foil })}</button>`).join('')}</div>`;
  $('#next-round')?.addEventListener('click', () => { C.round++; C.play = C.rplay = null; renderClash(); });
  $('#again-clash')?.addEventListener('click', dealClash);
}
function dealClash() {
  const hand = shuffle(distinct()).slice(0, 5).map(id => ({ card: BY_ID[id], foil: S.owned[id].f > 0 }));
  const used = new Set(hand.map(p => p.card.id));
  const rival = hand.map(p => { const c = pickFrom(POOL.all, p.card.rarity, used); used.add(c.id); return { card: c, foil: !!c.foil || Math.random() < FOIL }; });
  C = { hand, rival, round: 0, results: [], play: null, rplay: null, stats: Array.from({ length: 5 }, () => rand(Object.keys(STATS))), paid: false };
  renderClash();
}
function playCard(i) {
  if (!C || C.play || C.hand[i].used) return;
  const stat = C.stats[C.round];
  C.hand[i].used = true; C.play = C.hand[i];
  const left = C.rival.filter(p => !p.used);
  const pick = Math.random() < 0.5 ? left.reduce((a, b) => b.card[stat] > a.card[stat] ? b : a) : rand(left);
  pick.used = true; C.rplay = pick;
  const a = C.play.card[stat], b = pick.card[stat];
  C.results.push(a > b ? 'w' : a < b ? 'l' : 'd');
  renderClash();
}
function endClash() {
  const w = C.results.filter(x => x === 'w').length, l = C.results.filter(x => x === 'l').length;
  const out = w > l ? 'w' : w < l ? 'l' : 'd';
  if (!C.paid) {
    C.paid = true; S.clash[out]++;
    track('clashend');
    if (out === 'w') track('clashwin');
    S.coins += out === 'w' ? 60 : out === 'd' ? 20 : 0;
    save(); renderWallet();
    $('#record').textContent = `${S.clash.w} W · ${S.clash.l} L · ${S.clash.d} D`;
  }
  const msg = out === 'w' ? `You won ${w} to ${l}. +60 coins.` : out === 'd' ? `A draw, ${w} to ${l}. +20 coins.` : `The rival won ${l} to ${w}.`;
  return `<p class="result" style="width:100%"><b>${msg}</b></p><button class="btn" id="again-clash">Deal again</button>`;
}

// ---------- needle drop ----------
// A clip plays and you name the song from four choices. Hits mode uses Gold and better songs;
// deep cuts use any song in the crate and pay double. A quick answer pays half as much again,
// a song already in your binder pays a little extra, and five out of five pays a bonus.
const DROP_ROUND = 5, DROP_PAY = { hits: 6, deep: 12 }, DROP_OWNED = 2, DROP_FAST = 5, DROP_TIME = 20, DROP_PERFECT = 25;
let D = null;
const dropPick = { key: 'all', mode: 'hits' };
const dropCounts = {};
const playable = c => c.link && previewTrack(c);
const dropPool = (key, mode) => CARDS.filter(c => inSet(c, key) && playable(c) && (mode === 'deep' || c.rarity >= 2));
function dropCount(key, mode) { const k = key + '/' + mode; return dropCounts[k] ??= dropPool(key, mode).length; }
function dropQuestion(answer, pool) {
  const near = (c, span) => Math.abs((c.year || 0) - (answer.year || 0)) <= span;
  const choices = [answer], titles = new Set([fold(answer.title)]), artists = new Set([answer.artist]);
  for (const span of [6, 15, 999]) for (const c of shuffle(pool.filter(c => near(c, span))).slice(0, 60)) {
    if (choices.length === 4) break;
    if (titles.has(fold(c.title)) || artists.has(c.artist)) continue;
    choices.push(c); titles.add(fold(c.title)); artists.add(c.artist);
  }
  return { card: answer, choices: shuffle(choices) };
}
function startDrop() {
  const pool = dropPool(dropPick.key, dropPick.mode);
  if (pool.length < 20) return toast('Not enough songs with previews in this crate.');
  const answers = [], artists = new Set();
  for (const c of shuffle(pool)) { if (answers.length === DROP_ROUND + 4) break; if (!artists.has(c.artist)) { answers.push(c); artists.add(c.artist); } }
  // A few spares stand in for clips Deezer can't play.
  D = { ...dropPick, pool, spares: answers.slice(DROP_ROUND), qs: answers.slice(0, DROP_ROUND).map(c => dropQuestion(c, pool)), i: 0, right: 0, coins: 0, picked: null, t0: 0, fast: false };
  playDrop();
}
async function playDrop() {
  const q = D.qs[D.i], round = D;
  stopPreview(); clearInterval(D.timer);
  D.picked = null; D.t0 = 0; D.loading = true;
  renderDrop();
  // Fetch the next clip's address while this one plays.
  const next = D.qs[D.i + 1]; if (next) clipFor(next.card).catch(() => {});
  try {
    const url = await clipFor(q.card);
    if (D !== round || D.qs[D.i] !== q) return;
    player.src = url; nowPlaying = q.card.id;
    await player.play();
    D.loading = false; D.t0 = performance.now();
    D.timer = setInterval(tickDrop, 100);
    renderDrop();
  } catch (e) {
    if (D !== round) return;
    if (e.message === 'blocked') { D = null; renderDrop(); return previewError(e); }
    if (e.name === 'NotAllowedError') { D.loading = false; D.needTap = true; return renderDrop(); }
    // No clip for this song: swap in a spare and try again.
    const spare = D.spares.shift();
    if (!spare) { D = null; renderDrop(); return toast("Deezer isn't answering. Try again in a moment."); }
    D.qs[D.i] = dropQuestion(spare, D.pool);
    playDrop();
  }
}
function tickDrop() {
  if (!D || !D.t0 || D.picked) return;
  const left = DROP_TIME - (performance.now() - D.t0) / 1000;
  const bar = $('#drop .dtimer i'); if (bar) bar.style.width = Math.max(0, left / DROP_TIME * 100) + '%';
  if (left <= 0) answerDrop(-1);
}
function answerDrop(n) {
  if (!D || D.picked || !D.t0) return;
  clearInterval(D.timer);
  const q = D.qs[D.i], c = q.choices[n], right = c === q.card;
  const secs = (performance.now() - D.t0) / 1000;
  D.picked = { n, right, fast: right && secs <= DROP_FAST, owned: !!copies(owned(q.card.id)) };
  q.got = right ? 'w' : 'l';
  if (right) {
    const pay = Math.round(DROP_PAY[D.mode] * (D.picked.fast ? 1.5 : 1)) + (D.picked.owned ? DROP_OWNED : 0);
    D.picked.pay = pay; D.right++; D.coins += pay; S.coins += pay;
    track('dropright');
  }
  if (D.i === DROP_ROUND - 1) {
    S.drop.rounds++; S.drop.right += D.right; S.drop.best = Math.max(S.drop.best, D.right);
    if (D.right === DROP_ROUND) { S.coins += DROP_PERFECT; D.coins += DROP_PERFECT; D.perfect = true; }
    track('dropround', D.right);
  }
  save(); renderWallet(); renderDrop();
}
function renderDrop() {
  const r = S.drop;
  $('#drop-record').textContent = r.rounds ? `Best ${r.best} of ${DROP_ROUND} · ${fmt(r.right)} named` : '';
  const el = $('#drop');
  if (!D) {
    const { key, mode } = dropPick;
    const chip = (k, name, color) => `<button class="set" style="--c:${esc(color)}" data-drop-set="${esc(k)}" aria-pressed="${k === key}"><b>${esc(name)}</b><small>${fmt(dropCount(k, mode))} songs</small></button>`;
    el.innerHTML = `<div class="drop-setup">
      <h2>Pick a crate</h2>
      <div class="sets">${chip('all', 'All sets', 'var(--hot)')}${SET_LIST.map(s => chip(s.key, s.name, s.color)).join('')}</div>
      <div class="seg" role="group" aria-label="Difficulty"><button data-drop-mode="hits" aria-pressed="${mode === 'hits'}">Hits</button><button data-drop-mode="deep" aria-pressed="${mode === 'deep'}">Deep cuts</button></div>
      <p class="fine">${mode === 'hits' ? `Gold, Platinum and Diamond songs only. ${DROP_PAY.hits} coins` : `Any song in the crate, however obscure. ${DROP_PAY.deep} coins`} for each song you name, half as much again if you answer within ${DROP_FAST} seconds, ${DROP_OWNED} more if it's already in your binder, and ${DROP_PERFECT} for five out of five. You have ${DROP_TIME} seconds a clip. Sound plays even when crates are muted.</p>
      ${previewsBlocked ? `<p class="result">Needle Drop needs Deezer's previews, which this page can't reach. Play it on <a href="https://simon-greenmc.github.io/crate-dig/#drop" target="_blank" rel="noopener">the hosted game</a>.</p>` : ''}
      <button class="btn" id="drop-start" ${previewsBlocked ? 'disabled' : ''}>Drop the needle</button></div>`;
    $('#drop-start').addEventListener('click', startDrop);
    return;
  }
  const q = D.qs[D.i], p = D.picked, last = D.i === DROP_ROUND - 1;
  const pips = D.qs.map((x, i) => `<i class="${i < D.i || (i === D.i && p) ? x.got : ''}"></i>`).join('');
  const color = D.key === 'all' ? 'var(--hot)' : SETS[D.key].color;
  const verdict = !p ? '' : p.right
    ? `<p class="result got"><b>Right!</b> +${p.pay} coins${p.fast ? ' · quick answer' : ''}${p.owned ? ' · in your binder' : ''}</p>`
    : `<p class="result"><b>${p.n < 0 ? "Time's up." : 'Not this time.'}</b> It was ${esc(q.card.title)} by ${esc(q.card.artist)}.</p>`;
  const reveal = !p ? '' : `<div class="drop-reveal">${cardHTML(q.card, { badge: copies(owned(q.card.id)) ? '<span class="badge dup">Yours</span>' : '' })}</div>`;
  const end = p && last ? `<div class="empty drop-end"><h2>${D.right} of ${DROP_ROUND}${D.perfect ? ', a perfect round' : ''}</h2>
      <p>You earned ${fmt(D.coins)} coins${D.perfect ? `, including the ${DROP_PERFECT}-coin bonus` : ''}.</p>
      <div class="row" style="justify-content:center"><button class="btn" id="drop-again">Play again</button><button class="btn ghost" id="drop-change">Change crate</button></div></div>` : '';
  el.innerHTML = `<div class="drop-stage" style="--c:${esc(color)}">
    <div class="stat-call">Clip ${D.i + 1} of ${DROP_ROUND} · <b>${D.key === 'all' ? 'All sets' : esc(SETS[D.key].name)}</b></div>
    <div class="pips" aria-label="Clips">${pips}</div>
    <div class="drop-deck"><div class="vinyl${D.t0 && !p ? ' spin' : ''}" aria-hidden="true"><i></i></div>
      <div class="dtimer" aria-hidden="true"><i style="width:${p ? 0 : 100}%"></i></div>
      <p class="fine" aria-live="polite">${D.needTap ? 'Your browser held back the sound.' : D.loading ? 'Cueing up the record…' : p ? '' : 'Which song is this?'}</p>
      ${D.needTap ? '<button class="btn" id="drop-retry">Play the clip</button>' : ''}</div>
    <div class="choices">${q.choices.map((c, i) => {
      const cls = p ? (c === q.card ? 'right' : i === p.n ? 'wrong' : 'dim') : '';
      return `<button class="choice ${cls}" data-choice="${i}" ${p || !D.t0 ? 'disabled' : ''}><b>${esc(c.title)}</b><span>${esc(c.artist)}</span></button>`;
    }).join('')}</div>
    ${verdict}
    ${p && !last ? '<div class="row" style="justify-content:center"><button class="btn" id="drop-next">Next clip</button></div>' : ''}
    ${end}${reveal}</div>`;
  el.querySelectorAll('[data-choice]').forEach(b => b.addEventListener('click', () => answerDrop(+b.dataset.choice)));
  $('#drop-next')?.addEventListener('click', () => { D.i++; playDrop(); });
  $('#drop-retry')?.addEventListener('click', () => { D.needTap = false; playDrop(); });
  $('#drop-again')?.addEventListener('click', startDrop);
  $('#drop-change')?.addEventListener('click', () => { stopPreview(); D = null; renderDrop(); });
  (p ? $('#drop-next') || $('#drop-again') : null)?.focus();
}
function leaveDrop() { if (!D) return; clearInterval(D.timer); stopPreview(); D = null; }

// ---------- cover quiz ----------
// An album cover comes slowly into focus and you name the album from four choices. The sooner you
// answer, the more it pays. It needs no previews, so it plays in builds that can't reach Deezer.
const COVER_ROUND = 5, COVER_TIME = 15, COVER_PAY = { hits: 5, deep: 10 }, COVER_OWNED = 2, COVER_PERFECT = 25;
const COVER_BLUR = 28;
const coverMult = secs => secs <= 4 ? 2 : secs <= 8 ? 1.5 : 1;
let Q = null, quizGame = null;
const coverCounts = {};
function coverPool(key, mode) {
  const seen = new Set();
  return ALBUMS.filter(a => a.cover && inSet(a, key) && (mode === 'deep' || (a.rarity >= 2 && a.tracks >= 4)) && !seen.has(a.cover) && seen.add(a.cover));
}
function coverCount(key, mode) { const k = key + '/' + mode; return coverCounts[k] ??= coverPool(key, mode).length; }
function startCover() {
  const pool = coverPool(dropPick.key, dropPick.mode);
  if (pool.length < 12) return toast('Not enough albums in this crate. Try Deep cuts or another crate.');
  const answers = [], artists = new Set();
  for (const a of shuffle(pool)) { if (answers.length === COVER_ROUND) break; if (!artists.has(a.artist)) { answers.push(a); artists.add(a.artist); } }
  Q = { ...dropPick, pool, qs: answers.map(a => dropQuestion(a, pool)), i: 0, right: 0, coins: 0, picked: null, t0: 0 };
  showCover();
}
function showCover() {
  clearInterval(Q.timer);
  Q.picked = null; Q.t0 = performance.now();
  renderCover();
  Q.timer = setInterval(tickCover, 100);
}
function tickCover() {
  if (!Q || !Q.t0 || Q.picked) return;
  const left = COVER_TIME - (performance.now() - Q.t0) / 1000;
  const bar = $('#drop .dtimer i'); if (bar) bar.style.width = Math.max(0, left / COVER_TIME * 100) + '%';
  // The blur lifts over most of the time, so the last few seconds show the cover clearly.
  $('#drop .cover-art')?.style.setProperty('--b', (COVER_BLUR * Math.max(0, 1 - (COVER_TIME - left) / (COVER_TIME * 0.85))).toFixed(1) + 'px');
  const tag = $('#drop .cover-pay'); if (tag) tag.textContent = `Worth ${Math.round(COVER_PAY[Q.mode] * coverMult(COVER_TIME - left))} coins now`;
  if (left <= 0) answerCover(-1);
}
function answerCover(n) {
  if (!Q || Q.picked || !Q.t0) return;
  clearInterval(Q.timer);
  const q = Q.qs[Q.i], right = q.choices[n] === q.card, secs = (performance.now() - Q.t0) / 1000;
  Q.picked = { n, right, mult: coverMult(secs), owned: complete(q.card) };
  q.got = right ? 'w' : 'l';
  if (right) {
    const pay = Math.round(COVER_PAY[Q.mode] * Q.picked.mult) + (Q.picked.owned ? COVER_OWNED : 0);
    Q.picked.pay = pay; Q.right++; Q.coins += pay; S.coins += pay;
    track('coverright');
  }
  if (Q.i === COVER_ROUND - 1) {
    const r = S.cover ||= { rounds: 0, right: 0, best: 0 };
    r.rounds++; r.right += Q.right; r.best = Math.max(r.best, Q.right);
    if (Q.right === COVER_ROUND) { S.coins += COVER_PERFECT; Q.coins += COVER_PERFECT; Q.perfect = true; }
    track('coverround', Q.right);
  }
  save(); renderWallet(); renderCover();
}
function renderCover() {
  const r = S.cover || { rounds: 0, right: 0, best: 0 };
  $('#drop-record').textContent = r.rounds ? `Best ${r.best} of ${COVER_ROUND} · ${fmt(r.right)} named` : '';
  const el = $('#drop');
  if (!Q) {
    const { key, mode } = dropPick;
    const chip = (k, name, color) => `<button class="set" style="--c:${esc(color)}" data-drop-set="${esc(k)}" aria-pressed="${k === key}"><b>${esc(name)}</b><small>${fmt(coverCount(k, mode))} albums</small></button>`;
    el.innerHTML = `<div class="drop-setup">
      <h2>Pick a crate</h2>
      <div class="sets">${chip('all', 'All sets', 'var(--hot)')}${SET_LIST.map(s => chip(s.key, s.name, s.color)).join('')}</div>
      <div class="seg" role="group" aria-label="Difficulty"><button data-drop-mode="hits" aria-pressed="${mode === 'hits'}">Hits</button><button data-drop-mode="deep" aria-pressed="${mode === 'deep'}">Deep cuts</button></div>
      <p class="fine">${mode === 'hits' ? `Gold, Platinum and Diamond albums only. ${COVER_PAY.hits} coins` : `Any album or single in the crate. ${COVER_PAY.deep} coins`} for each cover you name, double if you get it within 4 seconds and half as much again within 8, ${COVER_OWNED} more if you've completed the album, and ${COVER_PERFECT} for five out of five. Each cover takes ${COVER_TIME} seconds to come into focus.</p>
      <button class="btn" id="cover-start">Show the first cover</button></div>`;
    $('#cover-start').addEventListener('click', startCover);
    return;
  }
  const q = Q.qs[Q.i], p = Q.picked, last = Q.i === COVER_ROUND - 1;
  const pips = Q.qs.map((x, i) => `<i class="${i < Q.i || (i === Q.i && p) ? x.got : ''}"></i>`).join('');
  const color = Q.key === 'all' ? 'var(--hot)' : SETS[Q.key].color;
  const verdict = !p ? '' : p.right
    ? `<p class="result got"><b>Right!</b> +${p.pay} coins${p.mult > 1 ? ` · ${p.mult === 2 ? 'double for a quick answer' : 'half again for a quick answer'}` : ''}${p.owned ? ' · album complete' : ''}</p>`
    : `<p class="result"><b>${p.n < 0 ? "Time's up." : 'Not this time.'}</b> It was ${esc(q.card.title)} by ${esc(q.card.artist)}.</p>`;
  const end = p && last ? `<div class="empty drop-end"><h2>${Q.right} of ${COVER_ROUND}${Q.perfect ? ', a perfect round' : ''}</h2>
      <p>You earned ${fmt(Q.coins)} coins${Q.perfect ? `, including the ${COVER_PERFECT}-coin bonus` : ''}.</p>
      <div class="row" style="justify-content:center"><button class="btn" id="cover-again">Play again</button><button class="btn ghost" id="cover-change">Change crate</button></div></div>` : '';
  el.innerHTML = `<div class="drop-stage" style="--c:${esc(color)}">
    <div class="stat-call">Cover ${Q.i + 1} of ${COVER_ROUND} · <b>${Q.key === 'all' ? 'All sets' : esc(SETS[Q.key].name)}</b></div>
    <div class="pips" aria-label="Covers">${pips}</div>
    <div class="drop-deck cover-deck"><div class="cover-art${p ? ' done' : ''}" style="--b:${COVER_BLUR}px">${coverImg(q.card.cover)}</div>
      <div class="dtimer" aria-hidden="true"><i style="width:${p ? 0 : 100}%"></i></div>
      <p class="fine cover-pay" aria-live="off">${p ? '' : `Worth ${COVER_PAY[Q.mode] * 2} coins now`}</p></div>
    <p class="fine" aria-live="polite">${p ? '' : 'Which album is this?'}</p>
    <div class="choices cover-choices">${q.choices.map((c, i) => {
      const cls = p ? (c === q.card ? 'right' : i === p.n ? 'wrong' : 'dim') : '';
      return `<button class="choice ${cls}" data-cover-choice="${i}" ${p ? 'disabled' : ''}><b>${esc(c.title)}</b><span>${esc(c.artist)}${c.year ? ' · ' + esc(c.year) : ''}</span></button>`;
    }).join('')}</div>
    ${verdict}
    ${p && !last ? '<div class="row" style="justify-content:center"><button class="btn" id="cover-next">Next cover</button></div>' : ''}
    ${end}</div>`;
  el.querySelectorAll('[data-cover-choice]').forEach(b => b.addEventListener('click', () => answerCover(+b.dataset.coverChoice)));
  $('#cover-next')?.addEventListener('click', () => { Q.i++; showCover(); });
  $('#cover-again')?.addEventListener('click', startCover);
  $('#cover-change')?.addEventListener('click', () => { Q = null; renderCover(); });
  (p ? $('#cover-next') || $('#cover-again') : null)?.focus();
}
function leaveCover() { if (!Q) return; clearInterval(Q.timer); Q = null; }
// Needle Drop and Cover Quiz share a tab. Builds without previews start on Cover Quiz.
const QUIZ_TEXT = {
  drop: ['Needle Drop', 'A clip starts playing. Name the song from four choices before the needle lifts. Five clips a round, coins for every right answer, extra for a quick one, and a bonus for a perfect round.'],
  cover: ['Cover Quiz', 'An album cover slowly comes into focus. Name the album from four choices: the sooner you know it, the more it pays. Five covers a round, and a bonus for a perfect round.'],
};
function renderQuiz() {
  quizGame ??= ATLAS ? 'cover' : 'drop';
  $('#quiz-title').textContent = QUIZ_TEXT[quizGame][0];
  $('#quiz-blurb').textContent = QUIZ_TEXT[quizGame][1];
  document.querySelectorAll('[data-quiz]').forEach(b => b.setAttribute('aria-pressed', b.dataset.quiz === quizGame));
  quizGame === 'cover' ? renderCover() : renderDrop();
}

// ---------- year in review ----------
// From 1 December to 14 January the Dig page offers a look back at the year; Your stats has it all
// year. A save that began in the year under review counts everything it has done (every save that
// existed before reviews began started in 2026, the game's first year); later years use the counts
// kept in S.yr as the year goes. The last page is a picture to save or share.
const REVIEW_GIFT = 200, REVIEW_MIN = 5;
const reviewYear = (d = new Date()) => d.getMonth() === 0 ? d.getFullYear() - 1 : d.getFullYear();
const reviewSeason = (d = new Date()) => d.getMonth() === 11 || (d.getMonth() === 0 && d.getDate() <= 14);
const reviewReady = () => S.opened >= REVIEW_MIN;
function yearTally() {
  const y = new Date().getFullYear();
  return (S.yr ||= {})[y] ||= { crates: 0, new: 0, pulls: [0, 0, 0, 0, 0], foils: 0, best: null, artists: {}, sets: {}, decades: {}, clash: 0, drop: 0, cover: 0 };
}
const pullScore = (c, foil) => c.rarity * 4 + (foil ? 2 : 0) + (c.rs ? 1 : 0);
function tallyYear(on, x, n) {
  const t = yearTally();
  if (on === 'crate') t.crates += n;
  else if (on === 'pull') {
    t.pulls[x.card.rarity]++; if (x.foil) t.foils++;
    const b = t.best && BY_ID[t.best.id];
    if (!b || pullScore(x.card, x.foil) > pullScore(b, t.best.foil) || (pullScore(x.card, x.foil) === pullScore(b, t.best.foil) && x.card.pop < b.pop)) t.best = { id: x.card.id, foil: !!x.foil };
  } else if (on === 'new') {
    t.new++; t.artists[x.artist] = (t.artists[x.artist] || 0) + 1; t.sets[x.set] = (t.sets[x.set] || 0) + 1;
    const d = decadeOf(x); if (d) t.decades[d] = (t.decades[d] || 0) + 1;
  } else if (on === 'clashwin') t.clash++;
  else if (on === 'dropright') t.drop++;
  else if (on === 'coverright') t.cover++;
}
const topOf = counts => Object.entries(counts).sort((a, b) => b[1] - a[1])[0] || null;
function reviewData(y) {
  const whole = (S.since || y) >= y, st = S.stats || {};
  let d;
  if (whole) {
    const ids = distinct(), artists = {}, sets = {}, decades = {};
    let best = null;
    for (const id of ids) {
      const c = BY_ID[id], o = S.owned[id];
      if (c.artist && !/^various/i.test(c.artist)) artists[c.artist] = (artists[c.artist] || 0) + 1;
      sets[c.set] = (sets[c.set] || 0) + 1;
      const dec = decadeOf(c); if (dec) decades[dec] = (decades[dec] || 0) + 1;
      const s = pullScore(c, o.f > 0);
      if (!best || s > best.s || (s === best.s && c.pop < BY_ID[best.id].pop)) best = { id, foil: o.f > 0, s };
    }
    d = { crates: S.opened, new: ids.length, pulls: st.pulls || [0, 0, 0, 0, 0], foils: st.foils || 0, best, artists, sets, decades,
      clash: S.clash.w, drop: S.drop?.right || 0, cover: S.cover?.right || 0, albums: albumsDone().length };
  } else d = { ...(S.yr || {})[y] || yearTally(), albums: null };
  const artist = topOf(d.artists), set = topOf(d.sets), decade = topOf(d.decades);
  const cards = d.pulls.reduce((a, b) => a + b, 0);
  return { y, whole, ...d, cards, artist, set, decade, best: d.best && BY_ID[d.best.id] ? { card: BY_ID[d.best.id], foil: d.best.foil } : null,
    streak: st.bestStreak || 0, badges: badgeCount(), done: !reviewSeason() && y === new Date().getFullYear() };
}
let RV = null;
function openReview() {
  const y = reviewYear(), d = reviewData(y);
  RV = { d, i: 0, img: null };
  $('#stats').hidden = true;
  const ov = $('#review-show');
  ov.hidden = false;
  renderReviewPage();
}
function reviewPages(d) {
  const yr = d.done ? `${d.y} so far` : d.y;
  const rar = d.pulls.map((n, i) => n ? `<span class="rpill r${i}">${fmt(n)} ${RAR[i]}</span>` : '').join('');
  const artistAlbums = d.artist ? ALBUMS.filter(a => a.artist === d.artist[0] && a.cover).map(a => [a, progress(a).have]).filter(([, h]) => h).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([a]) => a) : [];
  const artistRec = d.artist && ARTISTS.find(r => r.name === d.artist[0]);
  const badge = artistRec && (S.badges || {})[artistRec.id];
  const pages = [
    { c: 'var(--hot)', h: `<p class="eyebrow">Crate Dig</p><h2>Your ${yr} in crates</h2><p>A look back at what you dug up${d.done ? ' this year so far' : ' this year'}.</p>` },
    { c: '#3fd6bf', h: `<p class="eyebrow">Crates opened</p><div class="big">${fmt(d.crates)}</div><p>That's ${fmt(d.cards)} cards${d.foils ? `, ${fmt(d.foils)} of them foil` : ''}.</p><div class="rpills">${rar}</div>` },
    { c: '#f2c14e', h: `<p class="eyebrow">Songs found</p><div class="big">${fmt(d.new)}</div><p>${d.whole ? `${pct(d.new, CARDS.length)} of every song in the game${d.albums ? `, and ${fmt(d.albums)} album${d.albums > 1 ? 's' : ''} complete` : ''}.` : 'New to your binder this year.'}</p>` },
  ];
  if (d.artist) pages.push({ c: '#c77dff', h: `<p class="eyebrow">Your most-collected artist</p><h2 class="name">${esc(d.artist[0])}</h2><p>${fmt(d.artist[1])} song${d.artist[1] > 1 ? 's' : ''}${badge != null ? ` and a ${BADGES[badge][1]} badge` : ''}.</p>
      <div class="rcovers">${artistAlbums.map(a => coverImg(a.cover)).join('')}</div>` });
  if (d.set) pages.push({ c: SETS[d.set[0]]?.color || '#ff7ad9', h: `<p class="eyebrow">Your crate of choice</p><h2 class="name">${esc(SETS[d.set[0]]?.name || d.set[0])}</h2><p>${fmt(d.set[1])} songs from it.</p>
      ${d.decade ? `<p class="eyebrow" style="margin-top:28px">Your decade</p><h2 class="name">${esc(decadeName(+d.decade[0]))}</h2><p>${fmt(d.decade[1])} songs from it.</p>` : ''}` });
  if (d.best) pages.push({ c: `var(--r${d.best.card.rarity})`, h: `<p class="eyebrow">Your rarest find</p><div class="rcard">${cardHTML(d.best.card, { foil: d.best.foil })}</div><p>${fmt(d.pulls[4])} Diamond${d.pulls[4] === 1 ? '' : 's'} pulled${d.whole ? ' since stats began' : ' this year'}.</p>` });
  const tile = (k, v) => `<div><dt>${k}</dt><dd>${v}</dd></div>`;
  pages.push({ c: '#ff4ecd', h: `<p class="eyebrow">Away from the crates</p><dl class="rtiles">
      ${tile('Chart Clash wins', fmt(d.clash))}${ATLAS ? '' : tile('Needle Drop songs named', fmt(d.drop))}${tile('Covers named', fmt(d.cover))}${tile('Best goal streak', `${fmt(d.streak)} day${d.streak === 1 ? '' : 's'}`)}${tile('Artist badges', fmt(d.badges))}</dl>` });
  pages.push({ c: 'var(--gold)', share: true, h: `<p class="eyebrow">That was ${yr}</p><div class="rshot"><p class="fine">Drawing your picture…</p></div>
      <p class="rgift" hidden></p>
      <div class="row" style="justify-content:center"><a class="btn" id="review-save" download="crate-dig-${d.y}.png" hidden>Save picture</a><button class="btn ghost" id="review-share" hidden>Share</button><button class="btn ghost" data-review-close>Done</button></div>` });
  return pages;
}
function renderReviewPage() {
  const ov = $('#review-show'), pages = RV.pages ||= reviewPages(RV.d), p = pages[RV.i], last = RV.i === pages.length - 1;
  ov.innerHTML = `<div class="review" style="--c:${esc(p.c)}">
    <div class="rbars">${pages.map((_, i) => `<i class="${i < RV.i ? 'done' : i === RV.i ? 'on' : ''}"></i>`).join('')}</div>
    <button class="btn ghost small rclose" data-review-close aria-label="Close">Close</button>
    <div class="rpage" aria-live="polite">${p.h}</div>
    ${last ? '' : `<div class="rnav">${RV.i ? '<button class="btn ghost" data-review-step="-1">Back</button>' : ''}<button class="btn" data-review-step="1">${RV.i ? 'Next' : "Let's go"}</button></div>`}</div>`;
  ov.querySelector('[data-review-step="1"]')?.focus();
  if (last) finishReview();
}
async function finishReview() {
  const d = RV.d, ov = $('#review-show');
  if (!d.done && !(S.reviewed || {})[d.y]) {
    (S.reviewed ||= {})[d.y] = 1; S.coins += REVIEW_GIFT; save(); renderWallet(); renderReview();
    const g = ov.querySelector('.rgift'); g.hidden = false; g.textContent = `A thank-you from the record store: ${REVIEW_GIFT} coins.`;
  }
  try {
    const canvas = RV.img || (RV.img = await reviewPicture(d));
    if ($('#review-show').hidden || RV?.d !== d) return;
    const url = canvas.toDataURL('image/png');
    ov.querySelector('.rshot').innerHTML = `<img src="${url}" alt="Your ${d.y} in Crate Dig: ${fmt(d.crates)} crates opened, ${fmt(d.new)} songs found${d.artist ? `, top artist ${esc(d.artist[0])}` : ''}.">`;
    const a = $('#review-save'); a.href = url; a.hidden = false;
    canvas.toBlob(blob => {
      const file = blob && new File([blob], `crate-dig-${d.y}.png`, { type: 'image/png' });
      if (!file || !navigator.canShare?.({ files: [file] })) return;
      const b = $('#review-share'); if (!b) return;
      b.hidden = false;
      b.onclick = () => navigator.share({ files: [file], title: `My ${d.y} in Crate Dig` }).catch(() => {});
    });
  } catch { ov.querySelector('.rshot').innerHTML = '<p class="fine">Your picture couldn\'t be drawn here.</p>'; }
}
function loadImage(src) {
  return new Promise((ok, no) => { const im = new Image(); im.onload = () => ok(im); im.onerror = no; im.src = src; });
}
// A cover as an image and the square of it to draw: a single file, or one cell of a sprite sheet.
async function coverSource(md5) {
  const at = ATLAS && ATLAS.map[md5];
  if (!at) { const im = await loadImage(`covers/${md5}.jpg`); return [im, 0, 0, im.naturalWidth, im.naturalHeight]; }
  const im = await loadImage(`covers/sheet-${at[0]}.${ATLAS.ext || 'jpg'}`), n = ATLAS.grid, cell = im.naturalWidth / n;
  return [im, (at[1] % n) * cell, Math.floor(at[1] / n) * cell, cell, cell];
}
async function reviewPicture(d) {
  const W = 1080, H = 1350, cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const x = cv.getContext('2d'), css = getComputedStyle(document.documentElement), v = k => css.getPropertyValue(k).trim();
  await Promise.all(['64px "Archivo Black"', '800 30px Archivo', '400 30px Archivo'].map(f => document.fonts?.load(f).catch(() => {})));
  const D = '"Archivo Black", "Arial Black", sans-serif', F = 'Archivo, system-ui, sans-serif';
  const fit = (text, font, size, maxW) => { let s = size; do { x.font = font.replace('#', s); } while (x.measureText(text).width > maxW && (s -= 2) > 18); return s; };
  const clip = (text, maxW) => { if (x.measureText(text).width <= maxW) return text; while (text && x.measureText(text + '…').width > maxW) text = text.slice(0, -1); return text + '…'; };
  const g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#2b1839'); g.addColorStop(1, '#120914');
  x.fillStyle = g; x.fillRect(0, 0, W, H);
  // A record in the corner.
  x.save(); x.translate(W - 120, 150);
  for (let r = 300, i = 0; r > 70; r -= 22, i++) { x.beginPath(); x.arc(0, 0, r, 0, 7); x.fillStyle = i % 2 ? '#1d1226' : '#0b0610'; x.fill(); }
  x.beginPath(); x.arc(0, 0, 70, 0, 7); x.fillStyle = v('--hot') || '#ff4b2b'; x.fill(); x.restore();
  x.textBaseline = 'alphabetic'; x.fillStyle = v('--hot') || '#ff4b2b'; x.font = `800 30px ${F}`;
  x.fillText('CRATE DIG', 72, 120);
  x.fillStyle = '#f7f0e6'; fit(`My ${d.done ? d.y + ' so far' : d.y}`, `#px ${D}`, 104, W - 144); x.fillText(`My ${d.done ? d.y + ' so far' : d.y}`, 72, 230);
  x.font = `90px ${D}`; x.fillText('in crates', 72, 330);
  const tiles = [['Crates opened', fmt(d.crates)], ['Songs found', fmt(d.new)], d.albums != null ? ['Albums complete', fmt(d.albums)] : ['Cards pulled', fmt(d.cards)],
    ['Top artist', d.artist ? d.artist[0] : '—'], ['Top crate', d.set ? SETS[d.set[0]]?.name || d.set[0] : '—'], ['Top decade', d.decade ? decadeName(+d.decade[0]) : '—']];
  tiles.forEach(([k, val], i) => {
    const cx = 72 + (i % 2) * 480, cy = 420 + Math.floor(i / 2) * 150;
    x.fillStyle = '#2b1839'; x.beginPath(); x.roundRect(cx, cy, 456, 128, 22); x.fill();
    x.fillStyle = '#bcaac8'; x.font = `400 26px ${F}`; x.fillText(k, cx + 26, cy + 44);
    x.fillStyle = '#f7f0e6'; const s = fit(val, `#px ${D}`, 50, 404); x.font = `${s}px ${D}`; x.fillText(clip(val, 404), cx + 26, cy + 102);
  });
  if (d.best) {
    const c = d.best.card, top = 900, col = v(`--r${c.rarity}`) || '#fff';
    x.fillStyle = '#bcaac8'; x.font = `400 26px ${F}`; x.fillText('Rarest find', 72, top);
    try {
      const [im, sx, sy, sw, sh] = await coverSource(ALBUM[c.album]?.cover || c.cover);
      x.save(); x.beginPath(); x.roundRect(72, top + 24, 300, 300, 18); x.clip(); x.drawImage(im, sx, sy, sw, sh, 72, top + 24, 300, 300); x.restore();
    } catch { x.fillStyle = '#2b1839'; x.fillRect(72, top + 24, 300, 300); }
    x.strokeStyle = col; x.lineWidth = 6; x.beginPath(); x.roundRect(72, top + 24, 300, 300, 18); x.stroke();
    x.fillStyle = col; x.font = `800 30px ${F}`; x.fillText(`${RAR[c.rarity]}${d.best.foil ? ' foil' : ''}`.toUpperCase(), 410, top + 80);
    x.fillStyle = '#f7f0e6'; const s = fit(c.title, `#px ${D}`, 52, W - 482); x.font = `${s}px ${D}`; x.fillText(clip(c.title, W - 482), 410, top + 150);
    x.fillStyle = '#bcaac8'; x.font = `400 32px ${F}`; x.fillText(clip(`${c.artist}${c.year ? ' · ' + c.year : ''}`, W - 482), 410, top + 200);
  }
  x.fillStyle = '#bcaac8'; x.font = `400 26px ${F}`; x.fillText('simon-greenmc.github.io/crate-dig', 72, H - 60);
  return cv;
}
function renderReview() {
  const el = $('#review'); if (!el) return;
  const on = reviewSeason() && reviewReady();
  el.hidden = !on;
  if (!on) { el.innerHTML = ''; return; }
  const y = reviewYear(), seen = (S.reviewed || {})[y];
  el.innerHTML = `<div class="review-card"><div><p class="eyebrow">Year in review</p><h2>Your ${y} in crates</h2>
      <p>Your top artist, your rarest find and the rest of your year, with a picture to share${seen ? '' : `, and ${REVIEW_GIFT} coins for watching`}.</p></div>
    <button class="btn" data-review-open>${seen ? 'Watch it again' : 'Watch your year'}</button></div>`;
}

// ---------- save dialog ----------
function openSave() {
  const ov = $('#save'); ov.hidden = false;
  $('#save-code').value = btoa(unescape(encodeURIComponent(JSON.stringify(S))));
  $('#save-msg').textContent = CLOUD.doc ? `Cloud save is on for your Claude account${CLOUD.at ? `, last saved at ${new Date(CLOUD.at).toLocaleTimeString()}` : ''}.` : '';
  $('#copy-save').focus();
}

// ---------- stats ----------
const pct = (a, b) => b ? `${(a / b * 100).toFixed(a && a < b && a / b < 0.001 ? 2 : 1)}%` : '0%';
const statBar = (label, have, total, color) => `<div class="stat-bar" style="--c:${color}"><span>${label}</span><b>${fmt(have)} <small>of ${fmt(total)}</small></b>
  <div class="bar"><i style="width:${(total ? have / total * 100 : 0).toFixed(1)}%"></i></div></div>`;
function openStats() {
  const ids = distinct(), st = S.stats || {}, pulls = st.pulls || [0, 0, 0, 0, 0];
  const allCopies = ids.reduce((n, id) => n + copies(S.owned[id]), 0);
  const foils = ids.filter(id => S.owned[id].f > 0).length;
  const started = ARTISTS.filter(r => artistProgress(r).have).length;
  const allDone = ARTISTS.filter(r => r.albums.every(a => artistAlbumDone(r, a))).length;
  const games = S.clash.w + S.clash.l + S.clash.d;
  const d = S.daily || {}, streak = d.lastDone === today() || d.lastDone === yesterday() ? d.streak || 0 : 0;
  const claimed = Object.values(S.colls || {}).reduce((a, b) => a + b, 0);
  const tile = (k, v, sub = '') => `<div><dt>${k}</dt><dd>${v}${sub ? `<small>${sub}</small>` : ''}</dd></div>`;
  $('#stats-body').innerHTML = `<div class="stats-head"><h2>Your stats</h2>${reviewReady() ? `<button class="btn small" data-review-open>Your ${reviewYear()}${reviewSeason() ? '' : ' so far'} in review</button>` : ''}</div>
    <dl class="tally stats-tally">
      ${tile('Songs', fmt(ids.length), `${pct(ids.length, CARDS.length)} of ${fmt(CARDS.length)}`)}
      ${tile('Albums complete', fmt(albumsDone().length), `of ${fmt(ALBUMS.length)}`)}
      ${tile('Artists', fmt(started), `started, ${fmt(allDone)} with every album`)}
      ${tile('Artist badges', fmt(badgeCount()), BADGES.map(([, name], i) => `${fmt(Object.values(S.badges || {}).filter(t => t === i).length)} ${name}`).join(', '))}
      ${tile('Crates opened', fmt(S.opened))}
      ${tile('Cards held', fmt(allCopies), `${fmt(allCopies - ids.length)} duplicates`)}
      ${tile('Foil songs', fmt(foils))}
      ${tile('Chart Clash', `${S.clash.w}–${S.clash.l}–${S.clash.d}`, games ? `won ${pct(S.clash.w, games)}` : 'no games yet')}
      ${tile('Needle Drop', fmt(S.drop?.right || 0), `right in ${fmt(S.drop?.rounds || 0)} rounds, best ${S.drop?.best || 0} of 5`)}
      ${tile('Cover Quiz', fmt(S.cover?.right || 0), `right in ${fmt(S.cover?.rounds || 0)} rounds, best ${S.cover?.best || 0} of 5`)}
      ${tile('Goal streak', fmt(streak), `days, best ${fmt(Math.max(st.bestStreak || 0, streak))}`)}
      ${tile('Collection rewards', fmt(claimed), `of ${fmt(COLLS.length * 4)} claimed`)}
    </dl>
    <h3>By rarity</h3>
    <div class="stat-bars">${RAR.map((r, i) => statBar(r, ids.filter(id => BY_ID[id].rarity === i).length, POOL.all[i].length, `var(--r${i})`)).join('')}</div>
    <p class="fine">Pulled from crates since stats began: ${RAR.map((r, i) => `${fmt(pulls[i])} ${r}`).join(', ')}${st.foils ? `, ${fmt(st.foils)} foil` : ''}.</p>
    ${achievementsHTML()}
    <h3>By set</h3>
    <div class="stat-bars">${SET_LIST.map(s => statBar(esc(s.name), CARDS.filter(c => inSet(c, s.key) && copies(owned(c.id))).length, s.size, esc(s.color))).join('')}</div>
    <div class="row"><button class="btn ghost" data-close>Close</button></div>`;
  $('#stats').hidden = false;
  $('#stats [data-close]').focus();
}

// ---------- foil crafting ----------
// FOIL_CRAFT regular copies of a song make one foil copy of it.
const FOIL_CRAFT = 3;
function craftFoil(o, times) {
  const k = Math.min(times, Math.floor(o.n / FOIL_CRAFT));
  o.n -= k * FOIL_CRAFT; o.f += k;
  (S.stats ||= {}).crafted = (S.stats.crafted || 0) + k;
  return k;
}
// Songs with no foil yet and enough regular copies to make one.
const craftable = () => distinct().filter(id => !S.owned[id].f && S.owned[id].n >= FOIL_CRAFT);
function craftAll() {
  const ids = craftable();
  for (const id of ids) craftFoil(S.owned[id], 1);
  save(); renderBinder(true); $('#dupes').hidden = true;
  toast(ids.length ? `Made ${ids.length} foil${ids.length > 1 ? 's' : ''}` : 'No song has three regular copies and no foil yet');
}

// ---------- achievements ----------
// Long-term goals. Each pays coins once, the moment it's reached.
const NUMERALS = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'];
const ACH_TIERS = (key, name, text, get, steps) => steps.map(([n, pay], i) => ({ key: `${key}${n}`, group: key, name: steps.length > 1 ? `${name} ${NUMERALS[i]}` : name, text: text(n), n, pay, get }));
const genresHad = () => { const c = crateCounts(); return SET_LIST.filter(s => c.have[s.key] > 0).length; };
const artistsDone = () => ARTISTS.filter(r => r.albums.length && r.albums.every(a => artistAlbumDone(r, a))).length;
const ownedCards = () => distinct().map(id => BY_ID[id]);
const ownedWhere = test => ownedCards().filter(test).length;
const albumsWhere = test => ALBUMS.filter(a => test(a) && complete(a)).length;
// Built at boot, once the sets are known.
let ACHS = [];
const buildAchs = () => ACHS = [
  ...ACH_TIERS('songs', 'Crate Digger', n => `Collect ${fmt(n)} different songs`, () => distinct().length, [[100, 100], [500, 250], [1000, 500], [2500, 1000], [5000, 2500], [10000, 5000], [25000, 10000], [50000, 20000], [100000, 50000]]),
  ...ACH_TIERS('albums', 'Completist', n => `Complete ${fmt(n)} album${n > 1 ? 's' : ''}`, () => albumsDone().length, [[1, 100], [10, 300], [25, 600], [50, 1200], [100, 2500], [250, 6000], [500, 12000], [1000, 25000]]),
  ...ACH_TIERS('crates', 'Regular', n => `Open ${fmt(n)} crates`, () => S.opened, [[10, 100], [100, 400], [500, 1500], [1000, 3000], [2500, 6000], [5000, 12000]]),
  ...ACH_TIERS('diamonds', 'Diamond Hands', n => `Pull ${fmt(n)} Diamond card${n > 1 ? 's' : ''}`, () => (S.stats?.pulls || [])[4] || 0, [[1, 200], [10, 800], [50, 3000], [250, 8000], [1000, 25000]]),
  ...ACH_TIERS('diamondset', 'Diamond Collection', n => `Own ${fmt(n)} different Diamond songs`, () => ownedWhere(c => c.rarity === 4), [[10, 300], [50, 1000], [250, 4000], [1000, 15000]]),
  ...ACH_TIERS('platinum', 'Platinum Shelf', n => `Own ${fmt(n)} different Platinum songs`, () => ownedWhere(c => c.rarity === 3), [[25, 200], [100, 600], [500, 2500], [2500, 10000]]),
  ...ACH_TIERS('foils', 'Shiny', n => `Own ${fmt(n)} foil songs`, () => distinct().filter(id => S.owned[id].f > 0).length, [[10, 150], [50, 500], [200, 2000], [1000, 6000]]),
  ...ACH_TIERS('goldrec', 'Gold Record', n => `Complete ${n} album${n > 1 ? 's' : ''} with every song in foil`, () => albumsWhere(a => a.songs.every(id => owned(id)?.f > 0)), [[1, 500], [10, 3000], [50, 12000]]),
  ...ACH_TIERS('no1s', 'Number One Fan', n => `Own ${fmt(n)} Billboard No. 1 hit${n > 1 ? 's' : ''}`, () => ownedWhere(c => c.no1), [[1, 100], [25, 600], [100, 2500], [300, 8000]]),
  ...ACH_TIERS('rssongs', 'Rolling Stone', n => `Own ${n} of Rolling Stone's 500 Greatest Songs`, () => ownedWhere(c => c.rs), [[1, 100], [25, 500], [100, 2000], [250, 5000], [500, 15000]]),
  ...ACH_TIERS('rsalbums', 'Hall of Fame', n => `Complete ${n} of Rolling Stone's 500 Greatest Albums`, () => albumsWhere(a => a.rs), [[1, 300], [10, 1500], [50, 6000], [100, 12000]]),
  ...ACH_TIERS('covers', 'Judged by the Cover', n => `Name ${fmt(n)} album cover${n > 1 ? 's' : ''} in Cover Quiz`, () => S.cover?.right || 0, [[1, 100], [50, 600], [250, 2500], [1000, 8000]]),
  ...ACH_TIERS('awards', 'Award Season', n => `Own ${fmt(n)} song${n > 1 ? 's' : ''} that won a Grammy Record of the Year, an Oscar or Eurovision`, () => ownedWhere(c => c.roty || c.oscar || c.esc), [[1, 100], [25, 800], [75, 3000], [150, 8000]]),
  ...ACH_TIERS('ukno1', 'Top of the Charts', n => `Own ${fmt(n)} UK No. 1 single${n > 1 ? 's' : ''}`, () => ownedWhere(c => c.uk), [[1, 100], [50, 800], [200, 3000], [500, 8000]]),
  ...ACH_TIERS('mercury', 'Mercury Rising', n => `Complete ${n} Mercury Prize winner${n > 1 ? 's' : ''}`, () => albumsWhere(a => a.mercury), [[1, 300], [10, 2000], [25, 6000]]),
  ...ACH_TIERS('aoty', 'And the Grammy Goes To', n => `Complete ${n} Grammy Album${n > 1 ? 's' : ''} of the Year`, () => albumsWhere(a => a.aoty), [[1, 300], [10, 2000], [25, 6000]]),
  ...ACH_TIERS('oldies', 'Golden Oldies', n => `Own ${fmt(n)} songs released before 1960`, () => ownedWhere(c => c.year && c.year < 1960), [[10, 150], [100, 800], [500, 3000]]),
  ...ACH_TIERS('decades', 'Time Traveller', n => n >= DECADES.length ? 'Own a song from every decade' : `Own songs from ${n} different decades`, () => { const c = crateCounts(); return DECADES.filter(d => c.have[d.key] > 0).length; }, [[4, 200], [DECADES.length, 800]]),
  ...ACH_TIERS('live', 'Front Row', n => `Own ${fmt(n)} songs from live albums`, () => ownedWhere(c => ALBUM[c.album]?.live), [[10, 150], [100, 800], [500, 3000]]),
  ...ACH_TIERS('names', 'Name Dropper', n => `Own songs by ${fmt(n)} different artists`, () => new Set(ownedCards().map(c => c.artist)).size, [[50, 200], [250, 800], [1000, 3000], [5000, 12000]]),
  ...ACH_TIERS('specialist', 'Specialist', n => `Own ${fmt(n)} songs from a single crate`, () => { const c = crateCounts(); return Math.max(0, ...SET_LIST.map(s => c.have[s.key] || 0)); }, [[250, 300], [1000, 1200], [5000, 5000], [10000, 12000]]),
  ...ACH_TIERS('clash', 'Chart Topper', n => `Win ${fmt(n)} Chart Clash game${n > 1 ? 's' : ''}`, () => S.clash.w, [[1, 100], [10, 400], [50, 1500], [250, 5000]]),
  ...ACH_TIERS('drop', 'Golden Ears', n => `Name ${fmt(n)} songs right in Needle Drop`, () => S.drop?.right || 0, [[10, 150], [100, 600], [500, 2500], [2000, 8000]]),
  ...ACH_TIERS('perfect', 'Perfect Pitch', () => 'Name all 5 songs right in one Needle Drop round', () => S.drop?.best || 0, [[5, 500]]),
  ...ACH_TIERS('streak', 'Every Day', n => `Finish every daily goal ${n} days running`, () => S.stats?.bestStreak || 0, [[3, 200], [7, 600], [30, 3000], [100, 10000]]),
  ...ACH_TIERS('fanclub', 'Fan Club', n => `Earn ${n} Gold or Platinum artist badge${n > 1 ? 's' : ''}`, () => badgeCount(2), [[1, 200], [10, 1000], [50, 4000], [200, 12000]]),
  ...ACH_TIERS('artists', 'Discography', n => `Complete every album of ${n} artist${n > 1 ? 's' : ''}`, artistsDone, [[1, 300], [10, 1500], [50, 6000], [100, 12000], [250, 25000]]),
  ...ACH_TIERS('genres', 'Eclectic', n => n >= SET_LIST.length ? 'Own a song from every crate' : `Own songs from ${n} different crates`, genresHad, [[10, 200], [SET_LIST.length, 800]]),
  ...ACH_TIERS('colls', 'Curator', n => `Claim ${n} collection reward${n > 1 ? 's' : ''}`, () => Object.values(S.colls || {}).reduce((a, b) => a + b, 0), [[1, 100], [10, 600], [25, 2000]]),
  ...ACH_TIERS('rich', 'High Roller', n => `Have ${fmt(n)} coins at once`, () => S.coins, [[10000, 500], [100000, 3000], [1000000, 20000]]),
  ...ACH_TIERS('trades', 'Wheeler-Dealer', n => `Trade in duplicates ${n} time${n > 1 ? 's' : ''}`, () => S.stats?.trades || 0, [[1, 100], [25, 600], [100, 1500], [500, 5000]]),
  ...ACH_TIERS('presents', "Season's Greetings", n => `Open ${n} present${n > 1 ? 's' : ''} found in crates at Christmas`, () => S.stats?.presents || 0, [[1, 100], [10, 400], [30, 1200]]),
  ...ACH_TIERS('collector', "Collector's Edition", n => `Open ${n} Collector crate${n > 1 ? 's' : ''}`, () => S.stats?.collector || 0, [[1, 100], [25, 800], [100, 2500], [500, 8000]]),
  ...ACH_TIERS('crafted', 'Polisher', n => `Make ${n} foil${n > 1 ? 's' : ''} from duplicates`, () => S.stats?.crafted || 0, [[1, 100], [25, 600], [100, 1500], [500, 5000]]),
];
// Achievements and crate milestones are checked a moment after the save changes, and not while a
// crate is being opened, so nothing gives away a card before it flips.
let rewardTimer = null;
function scheduleRewards() { clearTimeout(rewardTimer); rewardTimer = setTimeout(checkRewards, 500); }
function checkRewards() {
  if (!ARTISTS.length || !$('#pack').hidden) return;
  const got = [];
  const done = S.ach ||= {};
  // Achievements counting things you already had when they arrived are paid too.
  const cache = new Map();
  for (const a of ACHS) {
    if (done[a.key]) continue;
    if (!cache.has(a.group)) cache.set(a.group, a.get());
    if (cache.get(a.group) >= a.n) { done[a.key] = Date.now(); S.coins += a.pay; got.push(a); }
  }
  const steps = payCrateSteps(), badges = payBadges();
  if (badges) { for (const a of ACHS) if (!done[a.key] && a.group === 'fanclub' && a.get() >= a.n) { done[a.key] = Date.now(); S.coins += a.pay; got.push(a); } }
  if (!got.length && !steps.length && !badges) return;
  S.savedAt = Date.now(); try { localStorage.setItem(KEY, JSON.stringify(S)); } catch {} cloudQueue();
  renderWallet();
  const pay = got.reduce((n, a) => n + a.pay, 0);
  const msg = [got.length === 1 ? `Achievement: ${got[0].name}. +${fmt(pay)} coins` : got.length > 3 ? `${got.length} achievements. +${fmt(pay)} coins` : got.length ? `${got.length} achievements: ${got.map(a => a.name).join(', ')}. +${fmt(pay)} coins` : '', ...steps,
    badges ? (badges.n === 1 ? `${BADGES[badges.top.t][1]} badge for ${badges.top.r.name}. +${fmt(badges.coins)} coins` : `${badges.n} artist badges. +${fmt(badges.coins)} coins`) : ''].filter(Boolean).join(' · ');
  toast(msg);
  if (!$('#view-dig').hidden) renderCrates();
}
function achievementsHTML() {
  const done = S.ach || {}, groups = [...new Set(ACHS.map(a => a.group))];
  const total = ACHS.length, got = ACHS.filter(a => done[a.key]).length;
  return `<h3>Achievements <small class="dim">${got} of ${total}</small></h3><div class="achs">${groups.map(g => {
    const tiers = ACHS.filter(a => a.group === g), next = tiers.find(a => !done[a.key]), have = tiers[0].get();
    const shown = next || tiers[tiers.length - 1], count = tiers.filter(a => done[a.key]).length;
    return `<div class="ach${next ? '' : ' done'}"><b>${esc(shown.name)}</b><span>${esc(shown.text)}</span>
      <div class="bar"><i style="width:${Math.min(100, have / shown.n * 100).toFixed(1)}%"></i></div>
      <small>${next ? `${fmt(Math.min(have, next.n))} of ${fmt(next.n)} · +${fmt(next.pay)} coins` : 'All done'} · ${count} of ${tiers.length}</small></div>`;
  }).join('')}</div>`;
}

// ---------- routing ----------
function route(keepPage) {
  const tab = ['dig', 'binder', 'clash', 'drop'].includes(location.hash.slice(1)) ? location.hash.slice(1) : 'dig';
  if (tab !== 'drop') { leaveDrop(); leaveCover(); }
  renderXmas(); renderReview();
  document.querySelectorAll('.view').forEach(v => v.hidden = v.id !== 'view-' + tab);
  document.querySelectorAll('.tabs a').forEach(a => a.dataset.tab === tab ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
  if (tab === 'dig') renderDig();
  scheduleRewards();
  if (tab === 'binder' && B.tab !== 'binder') { B.newSince = S.binderSeen ?? S.seq; S.binderSeen = S.seq; save(); }
  B.tab = tab;
  if (tab === 'binder') renderBinder(keepPage === true);
  if (tab === 'clash') renderClash();
  if (tab === 'drop') renderQuiz();
}

// ---------- boot ----------
let loadedBytes = 0;
async function getJSON(url) {
  const res = await fetch(url);
  if (!res.ok || !res.body) throw new Error(`Couldn't load ${url} (${res.status})`);
  const reader = res.body.getReader(), chunks = [];
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value); loadedBytes += value.length;
    $('#loading').textContent = `Loading the record store… ${(loadedBytes / 1048576).toFixed(1)} MB`;
  }
  return new Response(new Blob(chunks)).json();
}

async function boot() {
  const data = await getJSON('data/cards.json');
  // The songs come in parts (data/songs-0.json and on), loaded side by side.
  if (data.parts) data.cards = (await Promise.all(data.parts.map(getJSON))).flat();
  ALBUMS = data.albums;
  ALBUMS.forEach(a => { ALBUM[a.id] = a; });
  CARDS = data.cards;
  // Songs only carry what differs from their album.
  CARDS.forEach(c => {
    const a = ALBUM[c.album];
    c.kind = 'track';
    if (c.link === undefined) c.link = previewTrack(c) ? 'https://www.deezer.com/track/' + previewTrack(c) : null;
    c.explicit = !!c.explicit;
    c.artist ??= a.artist; c.set ??= a.set; c.also ??= a.also; c.albumTitle ??= a.title; c.cover ??= a.cover; c.year ??= a.year;
    BY_ID[c.id] = c;
  });
  SET_LIST = data.sets;
  ATLAS = data.atlas || null;
  SET_LIST.forEach(s => { SETS[s.key] = s; });
  DECADES.forEach(d => { SETS[d.key] = d; });
  // Artists, each with their albums oldest first and songs in tracklist order.
  const artistFor = (name, a) => { const id = 'artist:' + name; if (!ARTIST[id]) ARTISTS.push(ARTIST[id] = { id, kind: 'artist', name, set: a.set, also: [], albums: [] }); return ARTIST[id]; };
  for (const a of ALBUMS) {
    a.songs.sort((x, y) => (BY_ID[x]?.track || 0) - (BY_ID[y]?.track || 0));
    const r = artistFor(a.artist, a);
    r.albums.push(a);
    for (const k of a.also || []) if (!r.also.includes(k)) r.also.push(k);
  }
  // Performers on soundtracks and various-artists albums are artists too, with just their own
  // songs there. A shared credit ("Zac Efron & Vanessa Hudgens") counts for each performer
  // named in it who is a performer of their own (the credit keeps its own entry as well when
  // some names in it are not, and a band's name is never split).
  const guests = CARDS.filter(c => c.artist !== ALBUM[c.album].artist), bands = new Set(ARTISTS.map(r => r.name)), known = new Set([...bands, ...guests.map(c => c.artist)]);
  const performers = credit => {
    const parts = credit.split(/\s*(?:,|&|\/|\bfeat\.?|\bx\b)\s*/i).filter(Boolean);
    if (bands.has(credit) || parts.length < 2) return [credit];
    const named = parts.filter(p => known.has(p));
    return named.length === parts.length ? named : [credit, ...named];
  };
  for (const c of guests) {
    const a = ALBUM[c.album], names = performers(c.artist).filter(n => n !== a.artist);
    for (const name of names) {
      const r = artistFor(name, a);
      r.only ??= {};
      if (!r.only[a.id]) { if (r.albums.includes(a)) continue; r.only[a.id] = []; r.albums.push(a); }
      r.only[a.id].push(c.id);
      for (const k of [a.set, ...(a.also || [])]) if (k !== r.set && !r.also.includes(k)) r.also.push(k);
    }
    // The song's Artist link goes to the first performer in a shared credit.
    if (names.length && !ARTIST['artist:' + c.artist]) ARTIST['artist:' + c.artist] = ARTIST['artist:' + names[0]];
  }
  for (const r of ARTISTS) for (const ids of Object.values(r.only || {})) ids.sort((x, y) => BY_ID[x].track - BY_ID[y].track);
  ARTISTS.forEach(r => r.albums.sort((x, y) => (x.year || 9999) - (y.year || 9999)));
  buildCollections();
  buildCollectorPools();
  buildAchs();
  for (const key of ['all', ...SET_LIST.map(s => s.key), ...DECADES.map(d => d.key)]) {
    POOL[key] = [[], [], [], [], []];
    CARDS.filter(c => inSet(c, key)).forEach(c => POOL[key][c.rarity].push(c));
  }
  S = load();
  CLOUD.loadedAt = S.savedAt || 0;
  // Forget cards from older builds that are no longer in the game.
  for (const id of Object.keys(S.owned)) if (!BY_ID[id]) delete S.owned[id];
  S.claimed = S.claimed || {};
  // The year this save began, for the year in review. Saves from before reviews began are from 2026.
  S.since ??= S.opened || Object.keys(S.owned).length ? Math.min(2026, new Date().getFullYear()) : new Date().getFullYear();
  $('#built').textContent = `${fmt(CARDS.length)} songs on ${fmt(ALBUMS.length)} albums, data from ${data.built}.`;
  $('#f-set').innerHTML = '<option value="">All sets</option>' + SET_LIST.map(s => `<option value="${esc(s.key)}">${esc(s.name)}</option>`).join('');
  $('#f-rar').innerHTML += RAR.map((r, i) => `<option value="${i}">${r}</option>`).join('');
  $('#loading').remove();
  restoreView();
  renderWallet();
  setInterval(renderWallet, 1000);
  route();
  cloudInit().catch(() => {});
}

// events
addEventListener('hashchange', () => route());
document.addEventListener('click', e => {
  const t = e.target;
  if (t.closest('#sound')) {
    S.muted = !S.muted; save();
    if (S.muted) stopPreview();
    $('#sound').outerHTML = soundButton();
    return $('#sound').focus();
  }
  const crate = t.closest('[data-crate]'); if (crate) return openCrate(crate.dataset.crate);
  const chase = t.closest('[data-chase]');
  if (chase) {
    const id = chase.dataset.chase;
    S.chase = S.chase === id ? null : id; save();
    toast(S.chase ? `Chasing ${ALBUM[id].title}. It's pinned on the Dig page.` : 'Stopped chasing.');
    if (detailId === id) openAlbum(id);
    return renderChase();
  }
  const ctab = t.closest('[data-crates]'); if (ctab) { S.crateTab = ctab.dataset.crates; save(); return renderCrates(); }
  const bk = t.closest('[data-bulk]'); if (bk) { S.bulk = bk.dataset.bulk === 'max' ? 'max' : +bk.dataset.bulk; save(); return renderCrates(); }
  const dset = t.closest('[data-drop-set]'); if (dset) { dropPick.key = dset.dataset.dropSet; return renderQuiz(); }
  const dmode = t.closest('[data-drop-mode]'); if (dmode) { dropPick.mode = dmode.dataset.dropMode; return renderQuiz(); }
  const quiz = t.closest('[data-quiz]'); if (quiz) { if (quiz.dataset.quiz !== quizGame) { leaveDrop(); leaveCover(); quizGame = quiz.dataset.quiz; } return renderQuiz(); }
  if (t.closest('[data-review-open]')) return openReview();
  if (t.closest('[data-review-close]')) { $('#review-show').hidden = true; RV = null; return; }
  const rstep = t.closest('[data-review-step]'); if (rstep && RV) { RV.i = Math.max(0, Math.min(RV.pages.length - 1, RV.i + +rstep.dataset.reviewStep)); return renderReviewPage(); }
  const set = t.closest('[data-set]'); if (set) { $('#f-set').value = set.dataset.set; return renderBinder(); }
  const pg = t.closest('[data-page]'); if (pg) { B.page += +pg.dataset.page; renderBinder(true); return $('#view-binder').scrollIntoView({ behavior: 'smooth' }); }
  const play = t.closest('[data-play]'); if (play) return playCard(+play.dataset.play);
  const trade = t.closest('[data-trade]'); if (trade) return openTrade(trade.dataset.trade);
  const tadd = t.closest('[data-trade-add]'); if (tadd) { if (T.pick.length < tradeNeed()) T.pick.push(tadd.dataset.tradeAdd); return renderTrade(); }
  const tdrop = t.closest('[data-trade-drop]'); if (tdrop) { T.pick.splice(+tdrop.dataset.tradeDrop, 1); return renderTrade(); }
  const trar = t.closest('[data-trade-rar]'); if (trar) { T.rar = trar.dataset.tradeRar; return renderTrade(); }
  if (t.closest('[data-close]')) { const ov = t.closest('.overlay'); if (ov?.id === 'detail') return closeDetail(); if (ov) ov.hidden = true; return; }
  const view = t.closest('[data-view]'); if (view) return setView(view.dataset.view);
  const claim = t.closest('[data-claim]'); if (claim) return claimColl(claim.dataset.claim);
  const coll = t.closest('[data-coll]'); if (coll) { B.coll = coll.dataset.coll || null; renderBinder(); return $('#view-binder').scrollIntoView({ behavior: 'smooth' }); }
  const open = t.closest('[data-open]');
  if (open) { if (detailId?.startsWith('artist:')) detailBack = detailId; return openDetail(open.dataset.open); }
  const artist = t.closest('[data-artist]'); if (artist) return openArtist(artist.dataset.artist);
  const card = t.closest('#grid .card'); if (card) return openDetail(card.dataset.id);
  if (t.classList.contains('overlay') && t.id === 'detail') return closeDetail();
  if (t.classList.contains('overlay') && t.id === 'save') return (t.hidden = true);
  if (t.classList.contains('overlay') && (t.id === 'stats' || t.id === 'rules' || t.id === 'dupes')) return (t.hidden = true);
  if (t.classList.contains('overlay') && t.id === 'tradein') return (t.hidden = true);
});
document.addEventListener('keydown', e => {
  if (!$('#tradein').hidden) { if (e.key === 'Escape') $('#tradein').hidden = true; return; }
  if (!$('#detail').hidden) {
    if (e.key === 'Escape') closeDetail();
    if (e.key === 'ArrowRight') stepDetail(1);
    if (e.key === 'ArrowLeft') stepDetail(-1);
    return;
  }
  if (e.key === 'Escape' && !$('#save').hidden) $('#save').hidden = true;
  if (!$('#review-show').hidden && RV) {
    if (e.key === 'Escape') { $('#review-show').hidden = true; RV = null; return; }
    if ((e.key === 'ArrowRight' || e.key === 'ArrowLeft') && !e.target.closest('input')) {
      RV.i = Math.max(0, Math.min(RV.pages.length - 1, RV.i + (e.key === 'ArrowRight' ? 1 : -1))); return renderReviewPage();
    }
  }
  if (e.key === 'Escape' && !$('#stats').hidden) $('#stats').hidden = true;
  if (e.key === 'Escape' && !$('#rules').hidden) $('#rules').hidden = true;
  if (e.key === 'Escape' && !$('#dupes').hidden) $('#dupes').hidden = true;
  if (e.key === 'Escape' && !$('#pack').hidden && $('#done')) closePack();
  // In a crate: Space flips the next card (or tears the crate open), R reveals the rest, D digs another.
  if (!$('#pack').hidden && !e.ctrlKey && !e.metaKey && !e.altKey) {
    const onButton = e.target.closest?.('button, a, input, select, textarea');
    const key = e.key.toLowerCase();
    if (key === ' ' && !onButton) {
      const next = $('#pack .bigpack') || $('#pack .flip:not(.open)');
      if (next) { e.preventDefault(); next.click(); }
    }
    if (key === 'r' && $('#reveal-all')) $('#reveal-all').click();
    if (key === 'd' && $('#again') && !$('#again').disabled) $('#again').click();
  }
});
['#q', '#f-set', '#f-rar', '#f-own', '#f-sort'].forEach(s => $(s).addEventListener('input', () => renderBinder()));
$('#sell-dupes').addEventListener('click', sellDupes);
$('#trade').addEventListener('click', () => { $('#dupes').hidden = true; openTrade(); });
$('#craft-all').addEventListener('click', craftAll);
$('#dupes-btn').addEventListener('click', () => { renderSellButton(); $('#dupes').hidden = false; $('#trade').focus(); });
$('#filter-btn').addEventListener('click', () => {
  const panel = $('#filter-panel'); panel.hidden = !panel.hidden;
  $('#filter-btn').setAttribute('aria-expanded', !panel.hidden);
});
$('#filter-reset').addEventListener('click', () => { ['#f-rar', '#f-own', '#f-sort'].forEach(id => { $(id).selectedIndex = 0; }); renderBinder(); });
$('#open-save').addEventListener('click', openSave);
// Back to top shows once the page is scrolled a couple of screens down.
addEventListener('scroll', () => { $('#to-top').hidden = scrollY < innerHeight * 2; }, { passive: true });
$('#to-top').addEventListener('click', () => { scrollTo({ top: 0, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); $('#to-top').hidden = true; });
$('#open-stats').addEventListener('click', openStats);
$('#open-rules').addEventListener('click', () => { $('#rules').hidden = false; $('#rules [data-close]').focus(); });
$('#copy-save').addEventListener('click', async () => {
  try { await navigator.clipboard.writeText($('#save-code').value); $('#save-msg').textContent = 'Copied.'; }
  catch { $('#save-code').select(); $('#save-msg').textContent = "Couldn't reach the clipboard. The code is selected, so copy it from the box."; }
});
$('#load-save').addEventListener('click', () => {
  try {
    const s = JSON.parse(decodeURIComponent(escape(atob($('#save-code').value.trim()))));
    if (s?.v !== 1 || typeof s.owned !== 'object') throw 0;
    S = { ...fresh(), ...s }; save(); renderWallet(); route();
    $('#save-msg').textContent = `Loaded: ${distinct().length} cards and ${fmt(S.coins)} coins.`;
  } catch { $('#save-msg').textContent = "That doesn't look like a Crate Dig save code."; }
});
$('#reset-save').addEventListener('click', e => {
  if (!e.target.dataset.armed) { e.target.dataset.armed = '1'; e.target.textContent = 'Tap again to erase everything'; return; }
  e.target.dataset.armed = ''; e.target.textContent = 'Start over';
  S = fresh(); save(); C = null; renderWallet(); route();
  $('#save-code').value = btoa(JSON.stringify(S));
  $('#save-msg').textContent = `Fresh start: ${START_COINS} coins and ${FREE_MAX} free crates.`;
});
document.addEventListener('error', e => { if (e.target.tagName === 'IMG') e.target.style.visibility = 'hidden'; }, true);

// Install on a phone's home screen: the hosted game registers a service worker (the artifact copy can't).
if ('serviceWorker' in navigator && /^https:|^http:\/\/localhost/.test(location.href) && window.top === window) navigator.serviceWorker.register('sw.js').catch(() => {});
boot().catch(err => { $('#loading').textContent = `Something went wrong loading the cards: ${err.message}`; });
}
