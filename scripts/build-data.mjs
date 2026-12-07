// Builds public/data/cards.json (songs and albums) and public/covers/*.jpg from Deezer's public API.
// No API key needed. Run: node scripts/build-data.mjs
// Edit SETS below to change which artists make up each genre set.
import { mkdir, writeFile, readFile, access, readdir, unlink } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'public');
const CACHE = path.join(ROOT, '.cache');
// Songs are the only cards you pull. An album is completed by collecting every one of its
// songs. Every playable song on the album is included, in the original tracklist order.
const ALBUMS_PER_ARTIST = 5;

export const SETS = [
  { key: 'pop', name: 'Pop', color: '#ff5fa2', artists: ['Taylor Swift', 'Michael Jackson', 'Madonna', 'Dua Lipa', 'Billie Eilish', 'Ariana Grande', 'Harry Styles', 'Olivia Rodrigo', 'Lady Gaga', 'Ed Sheeran', 'Sabrina Carpenter', 'Chappell Roan', 'ABBA', 'Whitney Houston', 'Rihanna', 'Britney Spears', 'Katy Perry', 'Bruno Mars', 'Charli xcx', 'Tate McRae', 'Elton John', 'Mariah Carey', 'Justin Bieber', 'Doja Cat', 'Miley Cyrus', 'Gracie Abrams', 'Lizzo', 'Adele', 'Cher', 'Kylie Minogue'] },
  { key: 'hiphop', name: 'Hip-Hop', color: '#ffb020', artists: ['Kendrick Lamar', 'Drake', 'Kanye West', 'Eminem', 'Nas', 'Outkast', 'Missy Elliott', 'Tyler, The Creator', 'Travis Scott', 'Nicki Minaj', 'JAY-Z', 'A Tribe Called Quest', 'Doechii', 'J. Cole', 'The Notorious B.I.G.', '2Pac', 'Lauryn Hill', 'Kid Cudi', 'Lil Wayne', 'Megan Thee Stallion', 'Snoop Dogg', 'Dr. Dre', 'Run-DMC', 'Wu-Tang Clan', 'Public Enemy', 'Mac Miller', 'Childish Gambino', 'Cardi B', 'Future', '21 Savage'] },
  { key: 'rock', name: 'Rock', color: '#ff4b2b', artists: ['The Beatles', 'Queen', 'Led Zeppelin', 'Pink Floyd', 'Nirvana', 'Fleetwood Mac', 'The Rolling Stones', 'David Bowie', 'AC/DC', 'Foo Fighters', 'Red Hot Chili Peppers', 'Arctic Monkeys', 'The Who', "Guns N' Roses", 'The Doors', 'Oasis', 'U2', 'Bruce Springsteen', 'The Killers', 'The Black Keys', 'The Beach Boys', 'The Jimi Hendrix Experience', 'Jimi Hendrix', 'Eagles', 'Aerosmith', 'Bon Jovi', 'Muse', 'Coldplay', 'Creedence Clearwater Revival', 'Dire Straits', 'The Police'] },
  { key: 'rnb', name: 'R&B and Soul', color: '#c77dff', artists: ['Beyoncé', 'Frank Ocean', 'SZA', 'Stevie Wonder', 'Marvin Gaye', 'Aretha Franklin', 'Prince', 'Usher', 'Alicia Keys', 'The Weeknd', 'Erykah Badu', "D'Angelo", 'Janet Jackson', 'Daniel Caesar', 'Otis Redding', 'Al Green', 'Sade', 'Brent Faiyaz', 'H.E.R.', 'Victoria Monét', 'Sam Cooke', 'Ray Charles', 'Luther Vandross', 'Mary J. Blige', 'TLC', "Destiny's Child", 'Anderson .Paak', 'Solange', 'Bill Withers', 'Curtis Mayfield'] },
  { key: 'electronic', name: 'Electronic', color: '#2ee6d6', artists: ['Daft Punk', 'Fred again..', 'Calvin Harris', 'The Chemical Brothers', 'Aphex Twin', 'Disclosure', 'Kraftwerk', 'Avicii', 'Justice', 'Skrillex', 'Massive Attack', 'Fatboy Slim', 'Caribou', 'KAYTRANADA', 'deadmau5', 'The Prodigy', 'Moby', 'Four Tet', 'Swedish House Mafia', 'Jamie xx', 'Depeche Mode', 'Eric Prydz', 'Bonobo', 'Flume', 'Peggy Gou', 'Underworld', 'Röyksopp', 'Air', 'Burial', 'Overmono'] },
  { key: 'indie', name: 'Indie and Alternative', color: '#7cc4ff', artists: ['Radiohead', 'Arcade Fire', 'Phoebe Bridgers', 'Tame Impala', 'The Strokes', 'Lana Del Rey', 'Vampire Weekend', 'The Smiths', 'Mitski', 'Bon Iver', 'Florence + The Machine', 'Gorillaz', 'Lorde', 'The National', 'Pixies', 'The Cure', 'Beach House', 'The 1975', 'boygenius', 'Clairo', 'R.E.M.', 'Talking Heads', 'Joy Division', 'Sonic Youth', 'Weezer', 'Modest Mouse', 'LCD Soundsystem', 'Yeah Yeah Yeahs', 'Wet Leg', 'Big Thief'] },
  { key: 'country', name: 'Country and Folk', color: '#e8c872', artists: ['Johnny Cash', 'Dolly Parton', 'Kacey Musgraves', 'Chris Stapleton', 'Zach Bryan', 'Shania Twain', 'Willie Nelson', 'Morgan Wallen', 'Luke Combs', 'Joni Mitchell', 'Bob Dylan', 'Simon & Garfunkel', 'Noah Kahan', 'Brandi Carlile', 'Merle Haggard', 'Fleet Foxes', 'Tyler Childers', 'Lainey Wilson', 'The Chicks', 'Sturgill Simpson', 'Patsy Cline', 'Hank Williams', 'Emmylou Harris', 'John Prine', 'Waylon Jennings', 'Reba McEntire', 'George Strait', 'Jason Isbell', 'Carrie Underwood', 'Neil Young'] },
  { key: 'heavy', name: 'Metal and Punk', color: '#b8c0cc', artists: ['Metallica', 'Black Sabbath', 'Iron Maiden', 'Slipknot', 'System Of A Down', 'Linkin Park', 'Green Day', 'Ramones', 'Rage Against The Machine', 'Tool', 'Ghost', 'Bring Me The Horizon', 'Paramore', 'My Chemical Romance', 'Megadeth', 'Judas Priest', 'Motörhead', 'blink-182', 'The Offspring', 'Deftones', 'Slayer', 'Pantera', 'Korn', 'Avenged Sevenfold', 'Gojira', 'Sex Pistols', 'The Clash', 'Misfits', 'Bad Religion', 'Sleep Token'] },
  { key: 'latin', name: 'Latin', color: '#ff7849', artists: ['Bad Bunny', 'Shakira', 'Karol G', 'J Balvin', 'ROSALÍA', 'Daddy Yankee', 'Peso Pluma', 'Feid', 'Selena', 'Rauw Alejandro', 'Ricky Martin', 'Juanes', 'Marc Anthony', 'Gloria Estefan', 'Maluma', 'Ozuna', 'Anitta', 'Wisin & Yandel', 'Don Omar', 'Romeo Santos', 'Aventura', 'Juan Gabriel', 'Vicente Fernández', 'Luis Miguel', 'Carlos Vives', 'Natanael Cano', 'Grupo Frontera', 'Becky G', 'Celia Cruz', 'Calle 13'] },
  { key: 'kpop', name: 'K-Pop', color: '#8f9bff', artists: ['BTS', 'BLACKPINK', 'TWICE', 'Stray Kids', 'NewJeans', 'SEVENTEEN', 'aespa', 'IVE', 'LE SSERAFIM', 'i-dle', 'EXO', 'BIGBANG', 'Red Velvet', 'ENHYPEN', 'NCT 127', 'TOMORROW X TOGETHER', 'ATEEZ', 'ITZY', 'SHINee', "Girls' Generation", 'MAMAMOO', 'MONSTA X', 'ZEROBASEONE', 'BABYMONSTER', 'ILLIT', 'KISS OF LIFE', 'Jung Kook', 'JENNIE', 'IU', 'PSY'] },
  { key: 'jazz', name: 'Jazz', color: '#f2e3c6', artists: ['Miles Davis', 'John Coltrane', 'Louis Armstrong', 'Ella Fitzgerald', 'Nina Simone', 'Billie Holiday', 'Duke Ellington', 'The Dave Brubeck Quartet', 'Herbie Hancock', 'Thelonious Monk', 'Chet Baker', 'Norah Jones', 'Kamasi Washington', 'Frank Sinatra', 'Charles Mingus', 'Sonny Rollins', 'Art Blakey & The Jazz Messengers', 'Bill Evans', 'Cannonball Adderley', 'Wes Montgomery', 'Stan Getz', 'Dizzy Gillespie', 'Charlie Parker', 'Sarah Vaughan', 'Count Basie', 'Ornette Coleman', 'Wayne Shorter', 'Esperanza Spalding', 'Robert Glasper', 'Diana Krall'] },
  { key: 'reggae', name: 'Reggae and Dancehall', color: '#3ecf6e', artists: ['Bob Marley & The Wailers', 'Peter Tosh', 'Jimmy Cliff', 'Toots & The Maytals', 'Burning Spear', 'Damian Marley', 'Sean Paul', 'Shaggy', 'UB40', 'Steel Pulse', 'Chronixx', 'Koffee', 'Protoje', 'Gregory Isaacs', 'Dennis Brown', 'Lee "Scratch" Perry', 'Black Uhuru', 'Third World', 'Inner Circle', 'Ziggy Marley', 'Beenie Man', 'Buju Banton', 'Shabba Ranks', 'Vybz Kartel', 'Popcaan', 'Spice', 'Stephen Marley', 'Alborosie', 'Skip Marley', 'Jah Cure'] },
];

// Deezer allows 50 requests per 5 seconds; stay well under it.
let last = 0;
async function throttle() {
  const wait = last + 130 - Date.now();
  if (wait > 0) await new Promise(r => setTimeout(r, wait));
  last = Date.now();
}

async function exists(p) { try { await access(p); return true; } catch { return false; } }

async function api(url) {
  const file = path.join(CACHE, createHash('sha1').update(url).digest('hex') + '.json');
  if (await exists(file)) return JSON.parse(await readFile(file, 'utf8'));
  for (let attempt = 0; attempt < 5; attempt++) {
    await throttle();
    try {
      const res = await fetch('https://api.deezer.com' + url);
      const json = await res.json();
      if (json.error) {
        if (json.error.code === 4) { await new Promise(r => setTimeout(r, 2000 * (attempt + 1))); continue; } // quota
        throw new Error(`${url}: ${json.error.message}`);
      }
      await writeFile(file, JSON.stringify(json));
      return json;
    } catch (e) {
      if (attempt === 4) throw e;
      await new Promise(r => setTimeout(r, 1000 * (attempt + 1)));
    }
  }
}

async function download(url, file, tries = 4) {
  if (await exists(file)) return;
  for (let attempt = 0; attempt < tries; attempt++) {
    try {
      const res = await fetch(url, { headers: { 'User-Agent': MB_UA } });
      if (res.status === 404) { const e = new Error(`404 ${url}`); e.missing = true; throw e; }
      if (!res.ok) throw new Error(`${res.status} ${url}`);
      await writeFile(file, Buffer.from(await res.arrayBuffer()));
      return;
    } catch (e) {
      if (e.missing || attempt === tries - 1) throw e;
      await new Promise(r => setTimeout(r, 1000 * (attempt + 1)));
    }
  }
}

const norm = s => s.toLowerCase().normalize('NFD').replace(/[^a-z0-9]/g, '');
const year = d => Number((d || '').slice(0, 4)) || null;
const cleanTitle = s => s
  .replace(/\s*[([][^)\]]*(remaster|deluxe|expanded|anniversary|edition|bonus|version)[^)\]]*[)\]]/gi, '')
  .replace(/\s+-\s+[^-]*(remaster|deluxe|edition|soundtrack album)[^-]*$/i, '')
  .replace(/\s+(\d+(st|nd|rd|th)\s+)?(anniversary|deluxe|expanded|super deluxe)(\s+edition)?$/i, '')
  .replace(/\s+[-–]\s+the\s+\d+(st|nd|rd|th)\s+(mini\s+)?album(\s+repackage)?$/i, '')
  .replace(/:\s*the [^:]*edition$/i, '')
  .replace(/\s*[-–]\s*$/, '')
  .trim();
const songKey = s => norm(s
  .replace(/\s*[([](feat|ft|with|featuring)\.?\s[^)\]]*[)\]]/gi, '')
  .replace(/\s*[([][^)\]]*(remaster|version|mono|stereo|edit|mix)[^)\]]*[)\]]/gi, '')
  .replace(/\s+-\s+[^-]*(remaster|version|mono|stereo|edit|mix|live)[^-]*$/i, ''));
// "Parts 1–5", "(Pts. 1-5)" and "Part 1-5" all become "pt15".
const partKey = s => songKey(s.replace(/\b(parts?|pts?)\b\.?/gi, 'pt'));
const strict = s => s.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[’‘`]/g, "'").replace(/[“”]/g, '"')
  .replace(/[‐‑–—]/g, '-').replace(/…/g, '...').replace(/\s+/g, ' ').trim();
const OTHER_SCRIPT = /[\u0400-\u04FF\u0590-\u06FF\u0E00-\u0E7F\u1100-\u11FF\u3000-\u9FFF\uAC00-\uD7AF\uFF00-\uFFEF]/;
const NOT_STUDIO = ['Compilation', 'Live', 'Remix', 'DJ-mix', 'Demo'];
// Deluxe editions: Deezer notes each extra's version ("B-Side", "Live At The BBC", "Demo"),
// and bonus discs come after disc 1.
const EXTRA = /\b(demos?|live|b-sides?|remix(es)?|mix|instrumental|acoustic|alternate|alt|rough|sessions?|rehearsals?|outtakes?|takes?|version|edit|mono|radio|bbc|karaoke|a ?cappella|commentary|interview|single|early|unreleased|bonus|work ?tape|home recording)\b/i;
const KEEP_VERSION = /\b(album|lp|original|main) (version|mix)\b|\w['’]s version|remaster/i;
const extra = t => { const v = t.title_version || t.title.slice((t.title_short || '').length); return EXTRA.test(v) && !KEEP_VERSION.test(v); };
// Hidden tracks MusicBrainz leaves off the original tracklist, added after its last track.
// (Abbey Road's Her Majesty is already on it.) Keyed by set artist and album title.
const HIDDEN = { 'Nirvana|Nevermind': ['Endless, Nameless'] };
const DELUXE = /deluxe|expanded|anniversary|super|legacy|collector|edition|remaster|bonus|special|reissue|complete/i;
// Artists Deezer files under one page (set name -> Deezer name). Both get albums from that page,
// and each keeps only the albums MusicBrainz credits to it by name.
const SHARED = { 'The Jimi Hendrix Experience': 'Jimi Hendrix' };
const shared = name => name in SHARED || Object.values(SHARED).includes(name);
const COMPILATION = new RegExp([
  /greatest|\bbest\b|lo mejor|\bhits\b|\bgold\b|anthology|collection|essentials?\b|this is it|ultimate|playlist|number ones|#1'?s/,
  /\b(19|20)\d\d\s*[-–]\s*(19|20)\d\d\b|\bsingles\b|songs for|master tapes|studio albums|leyenda|special edition/,
  /\blive\b|unplugged|\bcomplete\b|concert|at newport|by bus|last time out|christmas|remix|\bnjwmx\b/,
].map(r => r.source).join('|'), 'i');

async function artistCards(name, set, seen) {
  const dzName = SHARED[name] || name;
  const found = (await api(`/search/artist?q=${encodeURIComponent(dzName)}&limit=5`)).data;
  const artist = found.find(a => norm(a.name) === norm(dzName)) || found[0];
  if (!artist) { console.warn(`  ! no artist for ${name}`); return { albums: [], songs: [] }; }
  const top = (await api(`/artist/${artist.id}/top?limit=25`)).data.filter(t => t.readable !== false && t.artist.id === artist.id);

  // Albums: distinct studio albums/EPs behind the artist's top tracks, plus their catalogue as fallback.
  const candidateIds = [...new Set(top.map(t => t.album.id))];
  const catalogue = (await api(`/artist/${artist.id}/albums?limit=60`)).data
    .filter(a => a.record_type === 'album').sort((a, b) => (b.fans || 0) - (a.fans || 0)).map(a => a.id);
  for (const id of catalogue) if (!candidateIds.includes(id)) candidateIds.push(id);
  // Look at candidates 12 at a time, most-followed first, until there are enough studio albums.
  const titles = new Set();
  async function window(ids) {
    const picked = [];
    for (const id of ids) {
      const a = await api(`/album/${id}`);
      if (!['album', 'ep'].includes(a.record_type) || a.artist.id !== artist.id) continue;
      if (COMPILATION.test(a.title) || (a.tracks?.data || []).length < 3) continue;
      if (norm(a.title).startsWith(norm(artist.name)) && /\s[-–]\s/.test(a.title)) continue; // "Artist - Title" reissue packs
      const t = norm(cleanTitle(a.title));
      if (titles.has(t)) continue;
      titles.add(t);
      picked.push(a);
    }
    return picked.sort((a, b) => b.fans - a.fans);
  }

  // A song belongs to one album only. Skip albums that mostly repeat songs from a bigger one
  // (soundtracks, reissue packs), then give each song to its earliest album.
  const keyOf = t => songKey(t.title_short || t.title);
  const playable = a => [...a.tracks.data].filter(t => t.readable !== false).sort((x, y) => (y.rank || 0) - (x.rank || 0));
  const kept = [], keptTitles = new Set();
  for (let from = 0; from < Math.min(candidateIds.length, 48) && kept.length < ALBUMS_PER_ARTIST; from += 12) {
    for (const a of await window(candidateIds.slice(from, from + 12))) {
      if (kept.length >= ALBUMS_PER_ARTIST) break;
      const top = playable(a).slice(0, 8).map(keyOf);
      if (top.filter(k => keptTitles.has(k)).length > top.length / 2) continue;
      // MusicBrainz knows which releases are compilations, live albums or remix albums.
      try { a.rg = await releaseGroup({ title: cleanTitle(a.title), artist: name, dzArtist: shared(name) ? null : artist.name }); }
      catch (e) { console.warn(`  ! MusicBrainz ${a.title}: ${e.message}`); a.rg = null; }
      if (shared(name) && !a.rg) continue;
      if (a.rg && (a.rg['secondary-types'] || []).some(t => NOT_STUDIO.includes(t))) continue;
      kept.push(a); top.forEach(k => keptTitles.add(k));
    }
  }
  kept.sort((a, b) => (a.release_date || '').localeCompare(b.release_date || ''));

  const albums = [], songs = [];
  const songTitles = new Set();
  for (const a of kept) {
    if (seen.has('a' + a.id)) continue;
    seen.add('a' + a.id);
    // The tracks endpoint has every track (the album endpoint lists at most 25) and disc numbers.
    a.tracks.data = (await api(`/album/${a.id}/tracks?limit=300`)).data;
    if (DELUXE.test(a.title) && a.tracks.data.some(t => t.disk_number > 1)) a.tracks.data = a.tracks.data.filter(t => t.disk_number === 1);
    // Every playable song in album order, one version of each title across the artist.
    const chosen = [];
    a.tracks.data.forEach((t, i) => {
      const key = keyOf(t);
      if (t.readable === false || extra(t) || songTitles.has(key) || seen.has('t' + t.id)) return;
      songTitles.add(key); seen.add('t' + t.id);
      chosen.push(Object.assign(t, { position: i + 1 }));
    });
    if (chosen.length < 2) continue;
    const album = {
      id: 'a' + a.id, kind: 'album', title: cleanTitle(a.title), artist: name, dzArtist: artist.name, set: set.key,
      year: year(a.release_date), duration: a.duration, tracks: a.nb_tracks, dzTracks: a.tracks.data.length, pop: a.fans,
      cover: a.md5_image, coverUrl: a.cover_medium, link: a.link, label: a.label,
      songs: chosen.map(t => 't' + t.id), rg: a.rg,
    };
    albums.push(album);
    for (const t of chosen) songs.push({
      id: 't' + t.id, kind: 'track', title: t.title_short || t.title, artist: name, set: set.key,
      album: album.id, albumTitle: album.title, track: t.position, duration: t.duration, pop: t.rank || 0,
      cover: a.md5_image, link: t.link, explicit: !!t.explicit_lyrics,
    });
  }
  return { albums, songs };
}

// Deezer often lists the reissue date (A Night at the Opera shows 2005), so look up the
// original year on MusicBrainz. Its rules ask for at most one request a second and a
// User-Agent that identifies the app; set MB_CONTACT to your email or site.
const MB_UA = `CrateDig/1.0 (${process.env.MB_CONTACT || 'fan game data builder'})`;
let mbLast = 0;
async function mb(pathAndQuery) {
  const file = path.join(CACHE, 'mb-' + createHash('sha1').update(pathAndQuery).digest('hex') + '.json');
  if (await exists(file)) return JSON.parse(await readFile(file, 'utf8'));
  // MusicBrainz answers 503 when it is busy: back off a little longer each time.
  for (let attempt = 0; ; attempt++) {
    const wait = mbLast + 1100 - Date.now();
    if (wait > 0) await new Promise(r => setTimeout(r, wait));
    mbLast = Date.now();
    try {
      const res = await fetch('https://musicbrainz.org/ws/2/' + pathAndQuery, { headers: { 'User-Agent': MB_UA, Accept: 'application/json' } });
      if (res.status === 503 && attempt < 8) { await new Promise(r => setTimeout(r, 3000 * (attempt + 1))); continue; }
      if (!res.ok) throw new Error(`MusicBrainz ${res.status}`);
      const json = await res.json();
      await writeFile(file, JSON.stringify(json));
      return json;
    } catch (e) { if (attempt >= 8) throw e; }
  }
}
const quote = s => '"' + s.replace(/["\\]/g, ' ') + '"';
const loose = s => norm(s.replace(/[’‘]/g, "'").replace(/\s*[([].*?[)\]]/g, ''));
// MusicBrainz: the album's release group gives its canonical title, original release
// date and cover art; one of its official releases gives the original track titles.
async function releaseGroup(a) {
  const names = [a.artist, a.dzArtist].filter(Boolean).map(norm);
  const artistOk = credit => (credit || []).some(x => names.includes(norm(x.name)) || names.includes(norm(x.artist?.name || '')));
  const rank = r => (strict(r.title) === strict(a.title) ? 0 : 4) + (['Album', 'EP'].includes(r['primary-type']) ? 0 : 2) + ((r['secondary-types'] || []).length ? 1 : 0);
  const best = list => list.sort((x, y) => rank(x) - rank(y) || (x['first-release-date'] || '9999').localeCompare(y['first-release-date'] || '9999'))[0];
  const search = async (artist, limit) => {
    const q = `releasegroup:${quote(a.title)} AND artist:${quote(artist)}`;
    const res = await mb(`release-group/?fmt=json&limit=${limit}&query=${encodeURIComponent(q)}`);
    // MusicBrainz brackets titles an album never officially had, like [Led Zeppelin IV].
    for (const r of res['release-groups'] || []) r.title = r.title.replace(/^\[(.+)\]$/, '$1');
    return (res['release-groups'] || []).filter(r => r.score >= 90 && loose(r.title) === loose(a.title) && artistOk(r['artist-credit']));
  };
  for (const artist of [...new Set([a.artist, a.dzArtist].filter(Boolean))]) {
    let found = await search(artist, 10);
    if (!found.length) continue;
    // A common title (an album named after the band, say) can bury the real album under
    // compilations and one-off releases. If the best match looks like one, search wider.
    const top = best(found);
    if ((top['secondary-types'] || []).length || (top.count || 0) < 3) {
      const ids = new Set(found.map(r => r.id));
      found = found.concat((await search(artist, 100)).filter(r => !ids.has(r.id)));
    }
    return best(found);
  }
  return null;
}
async function releaseTracks(rg) {
  // Among the earliest year's official releases, take the edition with the most common track
  // count: that skips promos and singles pressed the same year, and later bonus-track reissues.
  const res = await mb(`release?release-group=${rg.id}&status=official&inc=media&fmt=json&limit=100`);
  const latin = r => (r['text-representation']?.script || 'Latn') === 'Latn';
  const count = r => (r.media || []).reduce((n, m) => n + (m['track-count'] || 0), 0);
  let rels = (res.releases || []).filter(r => r.date && count(r));
  if (rels.some(latin)) rels = rels.filter(latin);
  const first = rels.map(r => r.date.slice(0, 4)).sort()[0];
  const pool = rels.filter(r => r.date.startsWith(first));
  const freq = new Map();
  pool.forEach(r => freq.set(count(r), (freq.get(count(r)) || 0) + 1));
  const mode = [...freq].sort((x, y) => y[1] - x[1] || x[0] - y[0])[0]?.[0];
  const plain = r => loose(r.title) === loose(rg.title) && !r.disambiguation ? 0 : 1;
  pool.sort((x, y) => (count(x) !== mode) - (count(y) !== mode) || plain(x) - plain(y) || x.date.localeCompare(y.date));
  const rel = pool[0] || (rg.releases || [])[0];
  if (!rel) return [];
  const full = await mb(`release/${rel.id}?fmt=json&inc=recordings`);
  return (full.media || []).flatMap(m => m.tracks || []).map(t => t.title);
}

// Map a value to 1..99 by its rank among the others.
function percentiles(list, get, invert = false) {
  const sorted = list.map(get).sort((a, b) => a - b);
  return list.map(c => {
    const v = get(c);
    let lo = 0, hi = sorted.length;
    while (lo < hi) { const m = (lo + hi) >> 1; if (sorted[m] < v) lo = m + 1; else hi = m; }
    const p = Math.round(1 + 98 * lo / Math.max(1, sorted.length - 1));
    return invert ? 100 - p : p;
  });
}

// Rarity by popularity rank: bottom 45% Demo, then Hit 27%, Gold 17%, Platinum 8%, Diamond 3%.
const CUTS = [0.45, 0.72, 0.89, 0.97];

function score(group, popOf) {
  const hype = percentiles(group, popOf);
  const len = percentiles(group, c => c.duration);
  const legacy = percentiles(group, c => c.year || 2025, true);
  const order = [...group].sort((a, b) => popOf(a) - popOf(b));
  const rar = new Map(order.map((c, i) => [c, CUTS.filter(x => i / order.length >= x).length]));
  group.forEach((c, i) => Object.assign(c, { hype: hype[i], length: len[i], legacy: legacy[i], rarity: rar.get(c) }));
}

async function main() {
  await mkdir(CACHE, { recursive: true });
  await mkdir(path.join(OUT, 'data'), { recursive: true });
  await mkdir(path.join(OUT, 'covers'), { recursive: true });
  const seen = new Set();
  const albums = [], songs = [];
  for (const set of SETS) {
    console.log(`${set.name}`);
    for (const name of set.artists) {
      try {
        const got = await artistCards(name, set, seen);
        console.log(`  ${name}: ${got.albums.length} albums, ${got.songs.length} songs`);
        albums.push(...got.albums); songs.push(...got.songs);
      } catch (e) { console.warn(`  ! ${name}: ${e.message}`); }
    }
  }
  console.log('Matching albums to MusicBrainz…');
  const byId = new Map(albums.map(a => [a.id, a]));
  const songById = new Map(songs.map(s => [s.id, s]));
  const dropped = new Set();
  let matched = 0, done = 0, retitled = 0, ordered = 0;
  for (const a of albums) {
    a.report = { dzTitle: a.title, dzYear: a.year, dzTracks: a.dzTracks, songs: a.songs.length };
    try {
      const rg = a.rg;
      if (rg) {
        matched++;
        a.mbid = rg.id;
        if (strict(rg.title).replace(/[^a-z0-9]/g, '') === strict(a.title).replace(/[^a-z0-9]/g, '')) a.title = rg.title;
        const y = year(rg['first-release-date']);
        if (y && y > 1900) a.year = y;
        // Keep the songs that are on the original release, in its order and with its titles.
        // Skip this when few titles match (for example a tracklist in another script).
        const tracks = [...await releaseTracks(rg)];
        for (const t of HIDDEN[`${a.artist}|${a.title}`] || []) if (tracks.length && !tracks.some(x => loose(x) === loose(t))) tracks.push(t);
        // A hidden track can share an entry with the one before it ("F.O.D. / All by Myself" on
        // Dookie). When Deezer lists the parts as separate songs, so does the tracklist.
        const dzKeys = new Set(a.songs.map(id => songKey(songById.get(id).title)));
        for (let i = tracks.length - 1; i >= 0; i--) {
          const parts = tracks[i].split(' / ');
          if (parts.length > 1 && !dzKeys.has(songKey(tracks[i])) && parts.every(p => dzKeys.has(songKey(p)))) tracks.splice(i, 1, ...parts);
        }
        Object.assign(a.report, { mbTitle: rg.title, mbYear: rg['first-release-date'], mbTypes: [rg['primary-type'], ...(rg['secondary-types'] || [])], mbTracks: tracks.length, mbReleases: rg.count });
        // Match on the song key first, then on the looser title when that is unambiguous.
        const byKey = new Map(), byPart = new Map(), byLoose = new Map();
        tracks.forEach((t, i) => {
          if (!byKey.has(songKey(t))) byKey.set(songKey(t), i);
          if (!byPart.has(partKey(t))) byPart.set(partKey(t), i);
          byLoose.set(loose(t), [...(byLoose.get(loose(t)) || []), i]);
        });
        const mine = a.songs.map(id => songById.get(id));
        const used = new Set(), pos = new Map();
        for (const s of mine) {
          let i = byKey.get(songKey(s.title));
          if (i === undefined || used.has(i)) i = byPart.get(partKey(s.title));
          // Same loose title more than once (Part 1, Part 2): take them in tracklist order.
          if (i === undefined || used.has(i)) i = (byLoose.get(loose(s.title)) || []).find(j => !used.has(j));
          if (i !== undefined && !used.has(i)) { used.add(i); pos.set(s, i); }
        }
        const hits = mine.filter(s => pos.has(s));
        // Enough of the shorter list has to match: a deluxe edition can have far more songs than the original.
        if (tracks.length && hits.length >= Math.max(2, Math.min(mine.length, tracks.length) / 2)) {
          a.tracks = tracks.length;
          for (const s of hits) {
            const t = tracks[pos.get(s)];
            // Keep Deezer's title when MusicBrainz only has it in another script.
            if (t !== s.title && !(OTHER_SCRIPT.test(t) && !OTHER_SCRIPT.test(s.title))) { s.title = t; retitled++; }
            s.track = pos.get(s) + 1;
          }
          // Songs MusicBrainz could not place are bonus tracks when Deezer's edition is longer
          // than the original; otherwise keep them at their Deezer position.
          for (const s of mine) {
            if (pos.has(s)) continue;
            const j = s.track - 1;
            if (a.dzTracks <= tracks.length && j >= 0 && !used.has(j)) { used.add(j); hits.push(s); }
            else dropped.add(s.id);
          }
          a.songs = hits.sort((x, y) => x.track - y.track).map(s => s.id);
          ordered++;
          a.report.ordered = true;
          a.report.mbMissing = tracks.filter((t, i) => !used.has(i));
          a.report.dropped = mine.filter(s => dropped.has(s.id)).map(s => s.title);
        }
      }
    } catch (e) { console.warn(`  ! ${a.artist} – ${a.title}: ${e.message}`); }
    if (++done % 50 === 0) console.log(`  ${done}/${albums.length}`);
  }
  console.log(`  matched ${matched} of ${albums.length} albums; ${ordered} use the original tracklist, ${retitled} song titles updated, ${dropped.size} bonus or alternate tracks left out`);
  if (dropped.size) songs.splice(0, songs.length, ...songs.filter(s => !dropped.has(s.id)));
  for (const s of songs) { const a = byId.get(s.album); Object.assign(s, { year: a.year, albumTitle: a.title }); }

  // Song rarity follows Deezer's play rank; album rarity follows fan count.
  score(songs, c => c.pop);
  score(albums, c => c.pop);
  // Number within each set, rarest first.
  const outSongs = [], outAlbums = [];
  for (const set of SETS) {
    const number = (list, out) => list.filter(c => c.set === set.key).sort((a, b) => b.rarity - a.rarity || b.pop - a.pop)
      .forEach((c, i) => { c.no = i + 1; out.push(c); });
    number(songs, outSongs); number(albums, outAlbums);
  }

  console.log(`Downloading ${albums.length} covers…`);
  const keep = new Set();
  let original = 0, artFails = 0;
  for (const a of outAlbums) {
    let got = false;
    const miss = path.join(CACHE, `caa-miss-${a.mbid}`);
    if (a.mbid && artFails < 8 && !(await exists(miss))) {
      const file = 'mb-' + a.mbid;
      try {
        await download(`https://coverartarchive.org/release-group/${a.mbid}/front-250`, path.join(OUT, 'covers', file + '.jpg'), 2);
        a.cover = file; got = true; original++; artFails = 0;
      } catch (e) {
        if (e.missing) await writeFile(miss, '');
        else if (++artFails === 8) console.warn(`  ! Cover Art Archive unreachable (${e.message}); using Deezer covers for the rest`);
      }
    } else if (a.mbid && await exists(path.join(OUT, 'covers', `mb-${a.mbid}.jpg`))) { a.cover = 'mb-' + a.mbid; got = true; original++; }
    if (!got) {
      const u = a.coverUrl && a.coverUrl.includes(a.cover) ? a.coverUrl : `https://cdn-images.dzcdn.net/images/cover/${a.cover}/250x250-000000-80-0-0.jpg`;
      try { await download(u, path.join(OUT, 'covers', a.cover + '.jpg')); } catch (e) { console.warn(`  ! cover ${a.cover}: ${e.message}`); }
    }
    keep.add(a.cover + '.jpg');
    delete a.coverUrl; delete a.dzArtist; delete a.rg; delete a.dzTracks;
  }
  // A side file for checking the matches by hand; the game does not use it.
  await writeFile(path.join(CACHE, 'albums-report.json'), JSON.stringify(outAlbums.map(a => ({
    id: a.id, artist: a.artist, title: a.title, year: a.year, mbid: a.mbid, cover: a.cover.startsWith('mb-') ? 'caa' : 'deezer', ...a.report,
    final: a.songs.length, titles: a.songs.map(id => songById.get(id)?.title),
  }))));
  for (const a of outAlbums) delete a.report;
  for (const s of outSongs) s.cover = byId.get(s.album).cover;
  console.log(`  ${original} original covers from the Cover Art Archive, ${outAlbums.length - original} from Deezer`);
  for (const f of await readdir(path.join(OUT, 'covers'))) if (!keep.has(f)) await unlink(path.join(OUT, 'covers', f));

  const data = {
    source: 'Deezer API, MusicBrainz and the Cover Art Archive', built: new Date().toISOString().slice(0, 10),
    sets: SETS.map(({ key, name, color }) => ({ key, name, color, size: outSongs.filter(c => c.set === key).length, albums: outAlbums.filter(c => c.set === key).length })),
    // Songs leave out what their album already says; game.js fills it back in at load.
    cards: outSongs.map(c => {
      const a = byId.get(c.album), o = { ...c };
      delete o.kind; delete o.link;
      if (!o.explicit) delete o.explicit;
      for (const [k, ak] of [['artist', 'artist'], ['set', 'set'], ['albumTitle', 'title'], ['cover', 'cover'], ['year', 'year']]) if (o[k] === a[ak]) delete o[k];
      return o;
    }),
    albums: outAlbums,
  };
  await writeFile(path.join(OUT, 'data', 'cards.json'), JSON.stringify(data));
  const count = r => outSongs.filter(c => c.rarity === r).length;
  console.log(`Done: ${outSongs.length} songs across ${outAlbums.length} albums. Song rarity: ${[0, 1, 2, 3, 4].map(count).join(' / ')}`);
}

main().catch(e => { console.error(e); process.exit(1); });
