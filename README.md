# Crate Dig

A trading card gacha game made from real songs. Open genre or decade crates, flip song cards and hear a 30-second preview, collect every song on an album to unlock its album card, browse artist pages with every album's tracklist, fill collections like the Rolling Stone 500 and each decade, sell or trade in duplicates, play Chart Clash against a rival, and name songs from a clip in Needle Drop.

## Play locally

Requires Node 18 or newer. There are no dependencies to install.

```bash
npm start
```

Then open http://localhost:5173.

### Hosting on GitHub Pages

`.github/workflows/pages.yml` publishes `public/` to GitHub Pages on every push to `main`. Turn it on once under **Settings > Pages > Build and deployment > Source: GitHub Actions**. The game will then be at `https://<your-username>.github.io/crate-dig/`.

The `public/` folder is a plain static site. Previews only play when it is served from a real web address (localhost, GitHub Pages and so on). They don't play inside sandboxed embeds that block outside scripts and media, such as a claude.ai artifact. You can host it anywhere, for example GitHub Pages, Netlify or Cloudflare Pages. Player saves live in the browser's localStorage. The Save and restore dialog lets players copy a save code to another device.

Some hosts cap how many files a site may have; a claude.ai artifact allows 512. `python3 scripts/build-artifact.py` (needs Pillow) writes `dist-artifact/`, which packs the album covers into a few sprite sheets so the whole game fits in about 15 files.

## How cards are made

`scripts/build-data.mjs` pulls data from the [Deezer API](https://developers.deezer.com/api), which is free and needs no key. It writes `public/data/cards.json` (sets and albums) and the songs in parts of 15,000 (`public/data/songs-0.json` and on, which `cards.json` lists, so no file passes the artifact's 32 MiB limit), and downloads cover art into `public/covers/`. The game calls no API at runtime except to fetch a preview when you play one.

```bash
npm run build:data
```

If you are behind a proxy on Node 22.21 or newer, run `NODE_USE_ENV_PROXY=1 npm run build:data`. Responses are cached in `.cache/`. Delete that folder to fetch fresh numbers.

- **MusicBrainz metadata**: Deezer often lists reissues, for example *A Night at the Opera* as a 2005 remaster. The build matches each album to its [MusicBrainz](https://musicbrainz.org/doc/MusicBrainz_API) release group and uses its official title and original release date, takes song titles from an official release's tracklist, and downloads the release group's front cover from the [Cover Art Archive](https://coverartarchive.org). Albums MusicBrainz can't match keep Deezer's data and cover. The first run takes a while, because MusicBrainz allows one request a second. Set `MB_CONTACT` to your email or website so MusicBrainz can identify your requests. The build needs network access to `musicbrainz.org`, `coverartarchive.org` and `*.archive.org`, where the art is stored.
- **Sets**: 25 genre sets: Pop, Hip-Hop, Rock, Blues and Rock 'n' Roll, R&B and Soul, Electronic, Indie and Alternative, Country and Folk, Metal and Punk, Latin, K-Pop, Jazz, Reggae and Dancehall, Afrobeats, J-Pop, J-Rock and Metal, Bollywood and Desi, Gospel and Christian, Disco and Funk, Brazilian, French, C-Pop, Middle Eastern, German and Italian, with 30 to 60 artists each, plus Classical, Anime, Video Games, Musicals, Holiday and Soundtracks. Each has its own crate. A soundtrack is credited to Soundtrack, each song shows its performer, and it is in the Soundtracks set as well as the genre set `scripts/lists/soundtracks.json` gives it, so it comes out of both crates. Anime holds the anime soundtracks in `scripts/lists/anime.json`, in whatever style their music is (Ghibli scores, FLCL's rock, Cowboy Bebop's jazz), and that file's theme songs too: a theme like Paranoid Android (Ergo Proxy) stays on its own album in its own set and is also in Anime, and its page names the show. Video Games works the same way with `scripts/lists/games.json`: game scores (Minecraft, Undertale, Hades, Halo, The Last of Us), the League of Legends and VALORANT anthems, and theme songs such as Simple And Clean (Kingdom Hearts), which stay on their own albums and name their game. Musicals holds the stage and film musicals in `scripts/lists/musicals.json` (Hamilton, Les Misérables, Wicked, Hadestown, The Wizard of Oz, Frozen), credited to Soundtrack with each song's singers. French holds chanson, variété and pop française (Édith Piaf, Serge Gainsbourg, Jacques Brel, Mylène Farmer, Stromae, Angèle) as its own set, and French artists who belong to another genre are in their genre's set and in French too (`FRENCH_TOO` in the build script): Indochine and Téléphone in Rock, Daft Punk and Justice in Electronic, MC Solaar, IAM and PNL in Hip-Hop, Phoenix in Indie, Gojira in Metal. C-Pop (Jay Chou, Teresa Teng, Faye Wong, G.E.M.), Middle Eastern (Fairuz, Umm Kulthum, Amr Diab, Tarkan, Googoosh), German (Nena, Herbert Grönemeyer, Die Ärzte, CAN, Apache 207) and Italian (Mina, Lucio Battisti, Vasco Rossi, Laura Pausini, Sfera Ebbasta) work the same way, with `ALSO_IN` in the build script adding artists from other sets: Rammstein and Kraftwerk are in German too, Måneskin in Italian. Classical holds the recordings in `scripts/lists/classical.json`, from Glenn Gould's Goldberg Variations and Karajan's Beethoven to Einaudi, Max Richter and Ólafur Arnalds, each credited to its performer. Holiday holds the Christmas albums and singles in `scripts/lists/holiday.json`, each credited to its own artist, and that file's songs too (Fairytale of New York stays on its album in its own set and is also in Holiday); any other album with Christmas in its title is in Holiday as well as its own set. Edit the `SETS` list at the top of the build script to change the artists. `scripts/lists/more-artists.json` adds several hundred more well-known artists to the genre sets, each pinned to its Deezer id; build with `CORE_ONLY=1` to leave them out (and the extra albums below), for a quicker build.
- **Rolling Stone lists**: `scripts/lists/` holds Rolling Stone's 500 Greatest Albums of All Time and 500 Greatest Songs of All Time, as published on rollingstone.com. Every listed album is in the game with all its songs, live albums and compilations included, and the list's year steers the MusicBrainz match to the original release. Every listed song comes with the album it first came out on, or its single when it was not on a studio album within a year. Artists the lists bring in get their listed albums, topped up to three with their most popular studio albums, and a set from Deezer's genre tag. The build writes what it could not find to `.cache/lists-report.json`.
- **Best-selling albums**: `scripts/lists/best-selling.json` holds Wikipedia's [List of best-selling albums](https://en.wikipedia.org/wiki/List_of_best-selling_albums), without greatest hits and other compilations. Albums that sold 30 million copies or more are Diamond album cards; albums that sold 20 to 29 million, and each year's best seller worldwide since 2001, are at least Platinum. Albums not already in the game are added with all their songs.
- **Albums Deezer does not have**: a listed album or song missing from Deezer is built from its MusicBrainz tracklist. Songs Deezer has keep their preview; the others have no preview, Deezer link or play rank.
- **Big compilations**: compilations listed under `capCompilations` in `scripts/lists/overrides.json` (a 71-song Fats Domino box, Waylon Jennings' Nashville Rebel and others) keep only their 30 most-played songs, plus any song from the 500 greatest songs list.
- **Not on Deezer**: a list entry with `apple` (an album's collectionId) comes from Apple's free [iTunes Search API](https://performance-partners.apple.com/search-api) instead, with Apple's previews and Apple Music links (Selfish Plant Managers' Dragged Away). Other albums Deezer doesn't have are built from MusicBrainz's tracklist (`mbid` in `overrides.json` or in a list entry): All Killer No Filler!, Back to Mono, Proud Mary: The Best of Ike and Tina Turner, Carole & Tuesday's Vocal Collection Vol. 1. Songs Deezer has keep their preview and link; the rest are in the game without either. Requested albums and singles not covered elsewhere (Rush's full discography with its live albums, Indochine, PSY, The Amazing Digital Circus) are in `scripts/lists/requests.json`. A listed album's track Deezer can't play borrows another release's playable recording when there is one (PSY's Gangnam Style EP).
- **Live albums**: songs from a live album say (Live) in their titles.
- **Songs and albums**: for each artist, the build takes every studio album and EP they have on Deezer, albums first and EPs after (`FULL_SETS=pop,rock` limits that to some sets, to build a few at a time; `FULL_SETS=none` turns it off, and then an artist gets up to 5 of their most-followed albums, `ALBUMS_PER_ARTIST`, or 7 with 2 million Deezer fans and 10 with 5 million), skipping compilations, live albums and reissue packs. Every playable song on each album is a card. When MusicBrainz knows the album, the songs follow its original tracklist, and bonus tracks from later editions are left out. A song that is on two of an artist's albums only counts for the earlier one. To keep the file small, a song leaves out the artist, set, album title, cover and year it shares with its album, and the game fills them back in when it loads. Only songs come out of crates. An album is complete when you own all of its songs.
- **Billboard and Grammy lists**: `scripts/lists/billboard-no1.json` holds every Billboard Hot 100 No. 1 from 1958 to 2026, and `grammy-aoty.json` every Grammy Album of the Year winner, both from Wikipedia. A No. 1 hit already in the game is at least Platinum, and Diamond after 10 weeks at No. 1. Album of the Year winners are added with all their songs and are at least Platinum.
- **Rarity**: songs are ranked by Deezer's play rank, and albums by Deezer fan count. The bottom 50% are Demo, then 27% Hit, 15% Gold, 6.5% Platinum, and the top 1.5% Diamond. Every song on Rolling Stone's 500 Greatest Songs of All Time is Diamond and always comes out foil. Best-selling albums are raised as described above.
- **Stats** (1–99, a percentile within the card type):
  - **Hype** measures popularity.
  - **Length** measures running time.
  - **Legacy** is higher the older the release.

## Game rules

| Thing | Value |
| --- | --- |
| Starting coins | 150 |
| Crate price | 100 coins |
| Crates | One for each genre set, one for each decade (before 1960, then the 1960s to the 2020s), and a mixed crate. Same price and odds for all, except the featured crate |
| Opening at once | 1, 5, 10 or as many crates as you can pay for (up to 100), dealt as one pack. Platinum crates go first, then free crates, then coins |
| Featured crate | One genre crate a week, changing every Monday at 00:00 UTC (the card counts down to it), the same for everyone: half price, and its fifth card is Gold or better |
| Crate rewards | Finding 10%, 25%, 50%, 75% and 100% of a genre crate's songs earns 1, 2, 3, 5 and 10 Platinum crates for it. A Platinum crate opens that crate free with a Platinum or better fifth card. A finished crate gets a gold sleeve |
| Free crates | Up to 10, one refills every minute |
| Pull odds per card | Demo 60%, Hit 27.5%, Gold 9.5%, Platinum 2.4%, Diamond 0.6% |
| Guarantees | Fifth card is Hit or better. After 14 crates in a row without a Platinum or Diamond, the 15th has one. |
| Foil chance | 1 in 24. Foils sell for 3× |
| Sell values | Demo 5, Hit 12, Gold 30, Platinum 90, Diamond 300 |
| Album completion bonus | Paid once per album: Demo 50, Hit 80, Gold 120, Platinum 200, Diamond 400 |
| Chart Clash | 5 rounds, each on a random stat. A win pays 60 coins and a draw 20 |
| Daily goals | Three a day, the same for everyone on a date. Each pays 40 coins; all three add a free crate and extend the streak, and every 7th day in a row pays 250 coins |
| Collections | In the binder: Rolling Stone 500 Songs, Rolling Stone 500 Albums, Best-Selling Albums, Billboard No. 1 Hits, Grammy Albums of the Year, and a page per decade. Song collections pay 150, 300, 600 and 1,500 coins at 25%, 50%, 75% and 100%; album collections, which count complete albums, pay 250, 500, 1,000 and 2,500 |
| Trade-ins | Pick 5 of your duplicates for a random song you don't have yet from a set or decade you choose, or 8 for a missing song you name on an album page. The new song's rarity is the average rarity of the duplicates, rounded down (five Diamonds get a Diamond; four Diamonds and a Demo get a Platinum), and the picker shows it before you trade. A named song needs duplicates that average its rarity or better |
| Foil crafting | 3 regular copies of a song make one foil copy, on the song's page or for every eligible song at once under Duplicates |
| Achievements | In All your stats: tiers for songs collected, albums and artists completed, crates opened, Diamonds pulled, foils, Chart Clash wins, Needle Drop answers, goal streaks, crates sampled, trades and foils made. Each tier pays coins once, from 100 to 6,000 |
| Needle Drop | 5 clips a round, 20 seconds each, four choices. A right answer pays 6 coins (Hits: Gold and better songs) or 12 (Deep cuts: any song), half as much again within 5 seconds, 2 more for a song you own, and 25 for five out of five. Needs previews, so it works on the hosted site |

All of these are constants at the top of `public/game.js`.

## Previews

When a card flips, the game asks Deezer's API for the song's current 30-second clip and plays it. The flip screen has a Sound on/off toggle, and the game remembers it. Card details have a Play button. Deezer's API sends no CORS headers, so the lookup uses its JSONP option (`output=jsonp`), which loads a script from `api.deezer.com`. Clip links expire after a while, so the game looks them up fresh each visit instead of storing them.

## Why Deezer and not Spotify

Spotify's Web API needs a registered developer app with a client ID and secret. New apps in development mode are limited to a small allowlist of users and have lost access to several endpoints and fields since late 2024. The data is also only reachable through a server that holds the secret. Deezer's public catalogue API gives the same kind of album and track data, plus popularity numbers, with no key. The build script keeps all provider-specific code in `artistCards()`, so a Spotify version of that function can replace it.

## Credits

Album titles, release years and track names come from MusicBrainz (CC0). Original cover art comes from the Cover Art Archive, and popularity, previews and the remaining covers come from Deezer. This is a fan project and is not affiliated with Deezer, Spotify, or any artist or label. Cover art belongs to its rights holders. Before you publish the game, check Deezer's API terms for your use.
