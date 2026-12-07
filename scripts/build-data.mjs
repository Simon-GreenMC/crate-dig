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
// songs that is in the game, so raising SONGS_PER_ALBUM makes albums bigger to complete.
const ALBUMS_PER_ARTIST = 3;
const SONGS_PER_ALBUM = 8;

export const SETS = [
  { key: 'pop', name: 'Pop', color: '#ff5fa2', artists: ['Taylor Swift', 'Michael Jackson', 'Madonna', 'Dua Lipa', 'Billie Eilish', 'Ariana Grande', 'Harry Styles', 'Olivia Rodrigo', 'Lady Gaga', 'Ed Sheeran', 'Sabrina Carpenter', 'Chappell Roan', 'ABBA', 'Whitney Houston', 'Rihanna', 'Britney Spears', 'Katy Perry', 'Bruno Mars', 'Charli xcx', 'Tate McRae'] },
  { key: 'hiphop', name: 'Hip-Hop', color: '#ffb020', artists: ['Kendrick Lamar', 'Drake', 'Kanye West', 'Eminem', 'Nas', 'Outkast', 'Missy Elliott', 'Tyler, The Creator', 'Travis Scott', 'Nicki Minaj', 'JAY-Z', 'A Tribe Called Quest', 'Doechii', 'J. Cole', 'The Notorious B.I.G.', '2Pac', 'Lauryn Hill', 'Kid Cudi', 'Lil Wayne', 'Megan Thee Stallion'] },
  { key: 'rock', name: 'Rock', color: '#ff4b2b', artists: ['The Beatles', 'Queen', 'Led Zeppelin', 'Pink Floyd', 'Nirvana', 'Fleetwood Mac', 'The Rolling Stones', 'David Bowie', 'AC/DC', 'Foo Fighters', 'Red Hot Chili Peppers', 'Arctic Monkeys', 'The Who', "Guns N' Roses", 'The Doors', 'Oasis', 'U2', 'Bruce Springsteen', 'The Killers', 'The Black Keys'] },
  { key: 'rnb', name: 'R&B and Soul', color: '#c77dff', artists: ['Beyoncé', 'Frank Ocean', 'SZA', 'Stevie Wonder', 'Marvin Gaye', 'Aretha Franklin', 'Prince', 'Usher', 'Alicia Keys', 'The Weeknd', 'Erykah Badu', "D'Angelo", 'Janet Jackson', 'Daniel Caesar', 'Otis Redding', 'Al Green', 'Sade', 'Brent Faiyaz', 'H.E.R.', 'Victoria Monét'] },
  { key: 'electronic', name: 'Electronic', color: '#2ee6d6', artists: ['Daft Punk', 'Fred again..', 'Calvin Harris', 'The Chemical Brothers', 'Aphex Twin', 'Disclosure', 'Kraftwerk', 'Avicii', 'Justice', 'Skrillex', 'Massive Attack', 'Fatboy Slim', 'Caribou', 'KAYTRANADA', 'deadmau5', 'The Prodigy', 'Moby', 'Four Tet', 'Swedish House Mafia', 'Jamie xx'] },
  { key: 'indie', name: 'Indie and Alternative', color: '#7cc4ff', artists: ['Radiohead', 'Arcade Fire', 'Phoebe Bridgers', 'Tame Impala', 'The Strokes', 'Lana Del Rey', 'Vampire Weekend', 'The Smiths', 'Mitski', 'Bon Iver', 'Florence + The Machine', 'Gorillaz', 'Lorde', 'The National', 'Pixies', 'The Cure', 'Beach House', 'The 1975', 'boygenius', 'Clairo'] },
  { key: 'country', name: 'Country and Folk', color: '#e8c872', artists: ['Johnny Cash', 'Dolly Parton', 'Kacey Musgraves', 'Chris Stapleton', 'Zach Bryan', 'Shania Twain', 'Willie Nelson', 'Morgan Wallen', 'Luke Combs', 'Joni Mitchell', 'Bob Dylan', 'Simon & Garfunkel', 'Noah Kahan', 'Brandi Carlile', 'Merle Haggard', 'Fleet Foxes', 'Tyler Childers', 'Lainey Wilson', 'The Chicks', 'Sturgill Simpson'] },
  { key: 'heavy', name: 'Metal and Punk', color: '#b8c0cc', artists: ['Metallica', 'Black Sabbath', 'Iron Maiden', 'Slipknot', 'System Of A Down', 'Linkin Park', 'Green Day', 'Ramones', 'Rage Against The Machine', 'Tool', 'Ghost', 'Bring Me The Horizon', 'Paramore', 'My Chemical Romance', 'Megadeth', 'Judas Priest', 'Motörhead', 'blink-182', 'The Offspring', 'Deftones'] },
  { key: 'latin', name: 'Latin', color: '#ff7849', artists: ['Bad Bunny', 'Shakira', 'Karol G', 'J Balvin', 'ROSALÍA', 'Daddy Yankee', 'Peso Pluma', 'Feid', 'Selena', 'Rauw Alejandro', 'Ricky Martin', 'Juanes', 'Marc Anthony', 'Gloria Estefan'] },
  { key: 'kpop', name: 'K-Pop', color: '#8f9bff', artists: ['BTS', 'BLACKPINK', 'TWICE', 'Stray Kids', 'NewJeans', 'SEVENTEEN', 'aespa', 'IVE', 'LE SSERAFIM', 'i-dle', 'EXO', 'BIGBANG', 'Red Velvet', 'ENHYPEN'] },
  { key: 'jazz', name: 'Jazz', color: '#f2e3c6', artists: ['Miles Davis', 'John Coltrane', 'Louis Armstrong', 'Ella Fitzgerald', 'Nina Simone', 'Billie Holiday', 'Duke Ellington', 'The Dave Brubeck Quartet', 'Herbie Hancock', 'Thelonious Monk', 'Chet Baker', 'Norah Jones', 'Kamasi Washington', 'Frank Sinatra'] },
  { key: 'reggae', name: 'Reggae and Dancehall', color: '#3ecf6e', artists: ['Bob Marley & The Wailers', 'Peter Tosh', 'Jimmy Cliff', 'Toots & The Maytals', 'Burning Spear', 'Damian Marley', 'Sean Paul', 'Shaggy', 'UB40', 'Steel Pulse', 'Chronixx', 'Koffee', 'Protoje', 'Gregory Isaacs'] },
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
const COMPILATION = new RegExp([
  /greatest|\bbest\b|lo mejor|\bhits\b|\bgold\b|anthology|collection|essentials?\b|this is it|ultimate|playlist|number ones|#1'?s/,
  /\b(19|20)\d\d\s*[-–]\s*(19|20)\d\d\b|\bsingles\b|songs for|master tapes|studio albums|leyenda|special edition/,
  /\blive\b|unplugged|\bcomplete\b|concert|at newport|by bus|last time out|christmas|remix|\bnjwmx\b/,
].map(r => r.source).join('|'), 'i');

async function artistCards(name, set, seen) {
  const found = (await api(`/search/artist?q=${encodeURIComponent(name)}&limit=5`)).data;
  const artist = found.find(a => norm(a.name) === norm(name)) || found[0];
  if (!artist) { console.warn(`  ! no artist for ${name}`); return { albums: [], songs: [] }; }
  const top = (await api(`/artist/${artist.id}/top?limit=25`)).data.filter(t => t.readable !== false && t.artist.id === artist.id);

  // Albums: distinct studio albums/EPs behind the artist's top tracks, plus their catalogue as fallback.
  const candidateIds = [...new Set(top.map(t => t.album.id))];
  const catalogue = (await api(`/artist/${artist.id}/albums?limit=60`)).data
    .filter(a => a.record_type === 'album').sort((a, b) => (b.fans || 0) - (a.fans || 0)).map(a => a.id);
  for (const id of catalogue) if (!candidateIds.includes(id)) candidateIds.push(id);
  const picked = [];
  const titles = new Set();
  for (const id of candidateIds.slice(0, 12)) {
    const a = await api(`/album/${id}`);
    if (!['album', 'ep'].includes(a.record_type) || a.artist.id !== artist.id) continue;
    if (COMPILATION.test(a.title) || (a.tracks?.data || []).length < 3) continue;
    if (norm(a.title).startsWith(norm(artist.name)) && /\s[-–]\s/.test(a.title)) continue; // "Artist - Title" reissue packs
    const t = norm(cleanTitle(a.title));
    if (titles.has(t)) continue;
    titles.add(t);
    picked.push(a);
  }
  picked.sort((a, b) => b.fans - a.fans);

  // A song belongs to one album only. Skip albums that mostly repeat songs from a bigger one
  // (soundtracks, reissue packs), then give each song to its earliest album.
  const keyOf = t => norm((t.title_short || t.title).replace(/\s*[([].*$/, ''));
  const playable = a => [...a.tracks.data].filter(t => t.readable !== false).sort((x, y) => (y.rank || 0) - (x.rank || 0));
  const kept = [], keptTitles = new Set();
  for (const a of picked) {
    if (kept.length >= ALBUMS_PER_ARTIST) break;
    const top = playable(a).slice(0, SONGS_PER_ALBUM).map(keyOf);
    if (top.filter(k => keptTitles.has(k)).length > top.length / 2) continue;
    kept.push(a); top.forEach(k => keptTitles.add(k));
  }
  kept.sort((a, b) => (a.release_date || '').localeCompare(b.release_date || ''));

  const albums = [], songs = [];
  const songTitles = new Set();
  for (const a of kept) {
    if (seen.has('a' + a.id)) continue;
    seen.add('a' + a.id);
    // The album's most-played songs, one version of each title across the artist.
    const chosen = [];
    for (const t of playable(a)) {
      const key = keyOf(t);
      if (songTitles.has(key) || seen.has('t' + t.id)) continue;
      songTitles.add(key); seen.add('t' + t.id);
      chosen.push(t);
      if (chosen.length >= SONGS_PER_ALBUM) break;
    }
    if (chosen.length < 2) continue;
    const album = {
      id: 'a' + a.id, kind: 'album', title: cleanTitle(a.title), artist: name, dzArtist: artist.name, set: set.key,
      year: year(a.release_date), duration: a.duration, tracks: a.nb_tracks, pop: a.fans,
      cover: a.md5_image, coverUrl: a.cover_medium, link: a.link, label: a.label,
      songs: chosen.map(t => 't' + t.id),
    };
    albums.push(album);
    for (const t of chosen) songs.push({
      id: 't' + t.id, kind: 'track', title: t.title_short || t.title, artist: name, set: set.key,
      album: album.id, albumTitle: album.title, duration: t.duration, pop: t.rank || 0,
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
  for (let attempt = 0; attempt < 4; attempt++) {
    const wait = mbLast + 1100 - Date.now();
    if (wait > 0) await new Promise(r => setTimeout(r, wait));
    mbLast = Date.now();
    try {
      const res = await fetch('https://musicbrainz.org/ws/2/' + pathAndQuery, { headers: { 'User-Agent': MB_UA, Accept: 'application/json' } });
      if (res.status === 503) { await new Promise(r => setTimeout(r, 3000)); continue; }
      if (!res.ok) throw new Error(`MusicBrainz ${res.status}`);
      const json = await res.json();
      await writeFile(file, JSON.stringify(json));
      return json;
    } catch (e) { if (attempt === 3) throw e; }
  }
}
const quote = s => '"' + s.replace(/["\\]/g, ' ') + '"';
const loose = s => norm(s.replace(/[’‘]/g, "'").replace(/\s*[([].*?[)\]]/g, ''));
// MusicBrainz: the album's release group gives its canonical title, original release
// date and cover art; one of its official releases gives the original track titles.
async function releaseGroup(a) {
  const names = [a.artist, a.dzArtist].filter(Boolean).map(norm);
  const artistOk = credit => (credit || []).some(x => names.includes(norm(x.name)) || names.includes(norm(x.artist?.name || '')));
  const found = [];
  for (const artist of [...new Set([a.artist, a.dzArtist].filter(Boolean))]) {
    const q = `releasegroup:${quote(a.title)} AND artist:${quote(artist)}`;
    const res = await mb(`release-group/?fmt=json&limit=10&query=${encodeURIComponent(q)}`);
    found.push(...(res['release-groups'] || []).filter(r => r.score >= 90 && loose(r.title) === loose(a.title) && artistOk(r['artist-credit'])));
    if (found.length) break;
  }
  if (!found.length) return null;
  const rank = r => (['Album', 'EP'].includes(r['primary-type']) ? 0 : 2) + ((r['secondary-types'] || []).length ? 1 : 0);
  found.sort((x, y) => rank(x) - rank(y) || (x['first-release-date'] || '9999').localeCompare(y['first-release-date'] || '9999'));
  return found[0];
}
async function releaseTracks(rg) {
  const rel = (rg.releases || []).find(r => r.status === 'Official') || (rg.releases || [])[0];
  if (!rel) return [];
  const res = await mb(`release/${rel.id}?fmt=json&inc=recordings`);
  return (res.media || []).flatMap(m => m.tracks || []).map(t => t.title);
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
  let matched = 0, done = 0, retitled = 0;
  for (const a of albums) {
    try {
      const rg = await releaseGroup(a);
      if (rg) {
        matched++;
        a.mbid = rg.id;
        a.title = rg.title;
        const y = year(rg['first-release-date']);
        if (y && y > 1900) a.year = y;
        const tracks = await releaseTracks(rg);
        const byTitle = new Map(tracks.map(t => [loose(t), t]));
        for (const id of a.songs) {
          const s = songs.find(x => x.id === id);
          const t = byTitle.get(loose(s.title));
          if (t && t !== s.title) { s.title = t; retitled++; }
        }
      }
    } catch (e) { console.warn(`  ! ${a.artist} – ${a.title}: ${e.message}`); }
    if (++done % 50 === 0) console.log(`  ${done}/${albums.length}`);
  }
  console.log(`  matched ${matched} of ${albums.length} albums, ${retitled} song titles updated`);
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
    delete a.coverUrl; delete a.dzArtist;
  }
  for (const s of outSongs) s.cover = byId.get(s.album).cover;
  console.log(`  ${original} original covers from the Cover Art Archive, ${outAlbums.length - original} from Deezer`);
  for (const f of await readdir(path.join(OUT, 'covers'))) if (!keep.has(f)) await unlink(path.join(OUT, 'covers', f));

  const data = {
    source: 'Deezer API, MusicBrainz and the Cover Art Archive', built: new Date().toISOString().slice(0, 10),
    sets: SETS.map(({ key, name, color }) => ({ key, name, color, size: outSongs.filter(c => c.set === key).length, albums: outAlbums.filter(c => c.set === key).length })),
    cards: outSongs,
    albums: outAlbums,
  };
  await writeFile(path.join(OUT, 'data', 'cards.json'), JSON.stringify(data));
  const count = r => outSongs.filter(c => c.rarity === r).length;
  console.log(`Done: ${outSongs.length} songs across ${outAlbums.length} albums. Song rarity: ${[0, 1, 2, 3, 4].map(count).join(' / ')}`);
}

main().catch(e => { console.error(e); process.exit(1); });
