// Builds public/data/cards.json (songs and albums) and public/covers/*.jpg from Deezer's public API.
// No API key needed. Run: node scripts/build-data.mjs
// Edit SETS below to change which artists make up each genre set.
import { mkdir, writeFile, readFile, access, readdir, unlink } from 'node:fs/promises';
import { readFileSync } from 'node:fs';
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
  { key: 'pop', name: 'Pop', color: '#ff5fa2', artists: ['Taylor Swift', 'Michael Jackson', 'Madonna', 'Dua Lipa', 'Billie Eilish', 'Ariana Grande', 'Harry Styles', 'Olivia Rodrigo', 'Lady Gaga', 'Ed Sheeran', 'Sabrina Carpenter', 'Chappell Roan', 'ABBA', 'Whitney Houston', 'Rihanna', 'Britney Spears', 'Katy Perry', 'Bruno Mars', 'Charli xcx', 'Tate McRae', 'Elton John', 'Mariah Carey', 'Justin Bieber', 'Doja Cat', 'Miley Cyrus', 'Gracie Abrams', 'Lizzo', 'Adele', 'Cher', 'Kylie Minogue', 'Christina Aguilera', 'P!nk', 'Shawn Mendes', 'Sia', '*NSYNC', 'Carpenters', 'Robbie Williams', 'Maroon 5', 'Sam Smith', 'Benson Boone', 'MIKA', '5 Seconds of Summer', 'JVKE', 'George Ezra', 'Fabio Rovazzi', 'TROY'] },
  { key: 'hiphop', name: 'Hip-Hop', color: '#ffb020', artists: ['Kendrick Lamar', 'Drake', 'Kanye West', 'Eminem', 'Nas', 'Outkast', 'Missy Elliott', 'Tyler, The Creator', 'Travis Scott', 'Nicki Minaj', 'JAY-Z', 'A Tribe Called Quest', 'Doechii', 'J. Cole', 'The Notorious B.I.G.', '2Pac', 'Lauryn Hill', 'Kid Cudi', 'Lil Wayne', 'Megan Thee Stallion', 'Snoop Dogg', 'Dr. Dre', 'Run-DMC', 'Wu-Tang Clan', 'Public Enemy', 'Mac Miller', 'Childish Gambino', 'Cardi B', 'Future', '21 Savage', 'Lil Uzi Vert', 'Playboi Carti', 'A$AP Rocky', 'Post Malone', 'Juice WRLD', 'Lil Baby', 'Young Thug', 'Run The Jewels', 'MF DOOM', 'Busta Rhymes', 'MC Solaar', 'IAM', 'Suprême NTM', 'Booba', 'PNL', 'Jul', 'Nekfeu', 'Orelsan', 'Damso', 'Ninho', 'SCH', 'Gims', 'Soprano', 'Lomepal', 'Bigflo & Oli', 'Sexion d\'Assaut', 'Diam\'s', 'Niska', 'Gazo', 'Tiakola', 'Ren', 'bbno$'] },
  { key: 'rock', name: 'Rock', color: '#ff4b2b', artists: ['The Beatles', 'Queen', 'Led Zeppelin', 'Pink Floyd', 'Nirvana', 'Fleetwood Mac', 'The Rolling Stones', 'David Bowie', 'AC/DC', 'Foo Fighters', 'Red Hot Chili Peppers', 'Arctic Monkeys', 'The Who', "Guns N' Roses", 'The Doors', 'Oasis', 'U2', 'Bruce Springsteen', 'The Killers', 'The Black Keys', 'The Beach Boys', 'The Jimi Hendrix Experience', 'Jimi Hendrix', 'Eagles', 'Aerosmith', 'Bon Jovi', 'Muse', 'Coldplay', 'Creedence Clearwater Revival', 'Dire Straits', 'The Police', 'Alice In Chains', 'Deep Purple', 'Genesis', 'ZZ Top', 'Cream', 'Heart', 'Queens of the Stone Age', 'Kings of Leon', 'Greta Van Fleet', 'Måneskin', 'Indochine', 'Noir Désir', 'Téléphone', 'Johnny Hallyday', 'Louise Attaque', 'Shaka Ponk', 'Trust', 'Saez', 'Wheatus', 'Superbus', 'Merzhin'] },
  { key: 'blues', name: "Blues and Rock 'n' Roll", color: '#4a6cf7', artists: ['Chuck Berry', 'Little Richard', 'Elvis Presley', 'Buddy Holly', 'Muddy Waters', 'B.B. King', "Howlin' Wolf", 'Bo Diddley', 'Fats Domino', 'Robert Johnson', 'Etta James', 'John Lee Hooker', 'Jerry Lee Lewis', 'The Everly Brothers', 'Stevie Ray Vaughan', 'Eric Clapton', 'Bill Haley & His Comets', 'Albert King', 'Buddy Guy', 'Gary Clark Jr.', 'Lead Belly', 'T-Bone Walker', 'Willie Dixon', 'Elmore James', 'Freddie King', 'Albert Collins', 'Koko Taylor', 'Taj Mahal', 'Joe Bonamassa', 'Christone "Kingfish" Ingram', 'Carl Perkins', 'Ritchie Valens', 'Gene Vincent', 'Wanda Jackson'] },
  { key: 'rnb', name: 'R&B and Soul', color: '#c77dff', artists: ['Beyoncé', 'Frank Ocean', 'SZA', 'Stevie Wonder', 'Marvin Gaye', 'Aretha Franklin', 'Prince', 'Usher', 'Alicia Keys', 'The Weeknd', 'Erykah Badu', "D'Angelo", 'Janet Jackson', 'Daniel Caesar', 'Otis Redding', 'Al Green', 'Sade', 'Brent Faiyaz', 'H.E.R.', 'Victoria Monét', 'Sam Cooke', 'Ray Charles', 'Luther Vandross', 'Mary J. Blige', 'TLC', "Destiny's Child", 'Anderson .Paak', 'Solange', 'Bill Withers', 'Curtis Mayfield', 'Chaka Khan', 'Lionel Richie', 'Jill Scott', 'Kehlani', 'Summer Walker', 'Jhené Aiko', 'Brandy', 'John Legend', 'Leon Bridges', 'Donny Hathaway', 'Aya Nakamura', 'Tayc', 'Dadju'] },
  { key: 'electronic', name: 'Electronic', color: '#2ee6d6', artists: ['Daft Punk', 'Fred again..', 'Calvin Harris', 'The Chemical Brothers', 'Aphex Twin', 'Disclosure', 'Kraftwerk', 'Avicii', 'Justice', 'Skrillex', 'Massive Attack', 'Fatboy Slim', 'Caribou', 'KAYTRANADA', 'deadmau5', 'The Prodigy', 'Moby', 'Four Tet', 'Swedish House Mafia', 'Jamie xx', 'Depeche Mode', 'Eric Prydz', 'Bonobo', 'Flume', 'Peggy Gou', 'Underworld', 'Röyksopp', 'Air', 'Burial', 'Overmono', 'David Guetta', 'Tiësto', 'Martin Garrix', 'Kygo', 'Marshmello', 'ODESZA', 'Porter Robinson', 'Boards of Canada', 'Jean-Michel Jarre', 'Basement Jaxx', 'Kavinsky', 'DJ Snake', 'Bob Sinclar', 'Cassius', 'Martin Solveig', 'Polo & Pan', 'Breakbot', 'Gesaffelstein', 'Vitalic', 'Laurent Garnier', 'AREA21', 'Petit Biscuit', 'Caravan Palace'] },
  { key: 'indie', name: 'Indie and Alternative', color: '#7cc4ff', artists: ['Radiohead', 'bôa', 'Arcade Fire', 'Phoebe Bridgers', 'Tame Impala', 'The Strokes', 'Lana Del Rey', 'Vampire Weekend', 'The Smiths', 'Mitski', 'Bon Iver', 'Florence + The Machine', 'Gorillaz', 'Lorde', 'The National', 'Pixies', 'The Cure', 'Beach House', 'The 1975', 'boygenius', 'Clairo', 'R.E.M.', 'Talking Heads', 'Joy Division', 'Sonic Youth', 'Weezer', 'Modest Mouse', 'LCD Soundsystem', 'Yeah Yeah Yeahs', 'Wet Leg', 'Big Thief', 'Sufjan Stevens', 'The xx', 'MGMT', 'Interpol', 'The Shins', 'Death Cab for Cutie', 'Bright Eyes', 'Japanese Breakfast', 'Fontaines D.C.', 'Mac DeMarco', 'Cigarettes After Sex', 'beabadoobee', 'Phoenix', 'M83', 'Les Rita Mitsouko', 'La Femme', 'Yelle', 'Sébastien Tellier', 'Feu! Chatterton', 'Caleb Burns', 'Witchz', 'AJR', 'BoyWithUke', 'The People\'s Thieves', 'Paris Paloma', 'Another Story'] },
  { key: 'country', name: 'Country and Folk', color: '#e8c872', artists: ['Johnny Cash', 'Dolly Parton', 'Kacey Musgraves', 'Chris Stapleton', 'Zach Bryan', 'Shania Twain', 'Willie Nelson', 'Morgan Wallen', 'Luke Combs', 'Joni Mitchell', 'Bob Dylan', 'Simon & Garfunkel', 'Noah Kahan', 'Brandi Carlile', 'Merle Haggard', 'Fleet Foxes', 'Tyler Childers', 'Lainey Wilson', 'The Chicks', 'Sturgill Simpson', 'Patsy Cline', 'Hank Williams', 'Emmylou Harris', 'John Prine', 'Waylon Jennings', 'Reba McEntire', 'George Strait', 'Jason Isbell', 'Carrie Underwood', 'Neil Young', 'Alan Jackson', 'Tim McGraw', 'Kenny Rogers', 'Randy Travis', 'Brooks & Dunn', 'Keith Urban', 'Kenny Chesney', 'Jelly Roll', 'Shaboozey', 'Alison Krauss', 'OMNIA', 'Otyken', 'Geoff Castellucci', 'Kiki Rockwell', 'Yaelokre', 'Lydia the Bard', 'Cécile Corbel'] },
  { key: 'heavy', name: 'Metal and Punk', color: '#b8c0cc', artists: ['Metallica', 'Black Sabbath', 'Iron Maiden', 'Slipknot', 'System Of A Down', 'Linkin Park', 'Green Day', 'Ramones', 'Rage Against The Machine', 'Tool', 'Ghost', 'Bring Me The Horizon', 'Paramore', 'My Chemical Romance', 'Megadeth', 'Judas Priest', 'Motörhead', 'blink-182', 'The Offspring', 'Deftones', 'Slayer', 'Pantera', 'Korn', 'Avenged Sevenfold', 'Gojira', 'Sex Pistols', 'The Clash', 'Misfits', 'Bad Religion', 'Sleep Token', 'Rammstein', 'Mastodon', 'Lamb of God', 'Disturbed', 'Evanescence', 'Nightwish', 'Sabaton', 'Sum 41', 'Rise Against', 'Dead Kennedys', 'Bad Brains', 'Turnstile', 'Alcest', 'Mass Hysteria', 'Ultra Vomit', 'Set It Off', 'We the Kings', 'Andy Black', 'Wind Rose', 'The HU', 'Les Wampas'] },
  { key: 'latin', name: 'Latin', color: '#ff7849', artists: ['Bad Bunny', 'Shakira', 'Karol G', 'J Balvin', 'ROSALÍA', 'Daddy Yankee', 'Peso Pluma', 'Feid', 'Selena', 'Rauw Alejandro', 'Ricky Martin', 'Juanes', 'Marc Anthony', 'Gloria Estefan', 'Maluma', 'Ozuna', 'Anitta', 'Wisin & Yandel', 'Don Omar', 'Romeo Santos', 'Aventura', 'Juan Gabriel', 'Vicente Fernández', 'Luis Miguel', 'Carlos Vives', 'Natanael Cano', 'Grupo Frontera', 'Becky G', 'Celia Cruz', 'Calle 13', 'Héctor Lavoe', 'Tito Puente', 'Enrique Iglesias', 'Alejandro Sanz', 'Maná', 'Soda Stereo', 'Los Tigres Del Norte', 'Myke Towers', 'Kali Uchis', 'Buena Vista Social Club'] },
  { key: 'kpop', name: 'K-Pop', color: '#8f9bff', artists: ['BTS', 'BLACKPINK', 'TWICE', 'Stray Kids', 'NewJeans', 'SEVENTEEN', 'aespa', 'IVE', 'LE SSERAFIM', 'i-dle', 'EXO', 'BIGBANG', 'Red Velvet', 'ENHYPEN', 'NCT 127', 'TOMORROW X TOGETHER', 'ATEEZ', 'ITZY', 'SHINee', "Girls' Generation", 'MAMAMOO', 'MONSTA X', 'ZEROBASEONE', 'BABYMONSTER', 'ILLIT', 'KISS OF LIFE', 'Jung Kook', 'JENNIE', 'IU', 'PSY', 'TVXQ!', 'SUPER JUNIOR', '2NE1', 'Wonder Girls', 'GOT7', 'NMIXX', 'RIIZE', 'TREASURE', 'BOYNEXTDOOR', 'DAY6', 'TAEYEON', 'ROSÉ', 'LISA', 'Jimin', 'G-DRAGON', 'Epik High', 'SUNMI', 'ONEUS'] },
  { key: 'jazz', name: 'Jazz', color: '#f2e3c6', artists: ['Miles Davis', 'John Coltrane', 'Louis Armstrong', 'Ella Fitzgerald', 'Nina Simone', 'Billie Holiday', 'Duke Ellington', 'The Dave Brubeck Quartet', 'Herbie Hancock', 'Thelonious Monk', 'Chet Baker', 'Norah Jones', 'Kamasi Washington', 'Frank Sinatra', 'Charles Mingus', 'Sonny Rollins', 'Art Blakey & The Jazz Messengers', 'Bill Evans', 'Cannonball Adderley', 'Wes Montgomery', 'Stan Getz', 'Dizzy Gillespie', 'Charlie Parker', 'Sarah Vaughan', 'Count Basie', 'Ornette Coleman', 'Wayne Shorter', 'Esperanza Spalding', 'Robert Glasper', 'Diana Krall', 'Oscar Peterson', 'Dexter Gordon', 'Django Reinhardt', 'Benny Goodman', 'Lee Morgan', 'Horace Silver', 'Chick Corea', 'Weather Report', 'Keith Jarrett', 'Pat Metheny', 'Ahmad Jamal', 'Max Roach', 'Pharoah Sanders', 'Sun Ra', 'Tony Bennett', 'Gregory Porter', 'Dinah Washington', 'Stéphane Grappelli', 'Michel Petrucciani', 'Michel Legrand', 'Ibrahim Maalouf'] },
  { key: 'reggae', name: 'Reggae and Dancehall', color: '#3ecf6e', artists: ['Bob Marley & The Wailers', 'Peter Tosh', 'Jimmy Cliff', 'Toots & The Maytals', 'Burning Spear', 'Damian Marley', 'Sean Paul', 'Shaggy', 'UB40', 'Steel Pulse', 'Chronixx', 'Koffee', 'Protoje', 'Gregory Isaacs', 'Dennis Brown', 'Lee "Scratch" Perry', 'Black Uhuru', 'Third World', 'Inner Circle', 'Ziggy Marley', 'Beenie Man', 'Buju Banton', 'Shabba Ranks', 'Vybz Kartel', 'Popcaan', 'Spice', 'Stephen Marley', 'Alborosie', 'Skip Marley', 'Jah Cure', 'Desmond Dekker', 'Culture', 'The Abyssinians', 'King Tubby', 'Barrington Levy', 'Yellowman', 'Mavado', 'Shenseea', 'Tarrus Riley', 'Max Romeo', 'Naâman', 'Babylon Circus'] },
  { key: 'afro', name: 'Afrobeats', color: '#ffd60a', artists: ['Burna Boy', 'Wizkid', 'Davido', 'Tems', 'Rema', 'Fela Kuti', 'King Sunny Adé', 'Asake', 'Ayra Starr', 'Tiwa Savage', 'Tyla', 'CKay', 'Fireboy DML', 'Omah Lay', 'Olamide', 'Yemi Alade', 'Mr Eazi', 'Kizz Daniel', 'P-Square', '2Baba', 'Angélique Kidjo', "Youssou N'Dour", 'Miriam Makeba', 'Hugh Masekela', 'Tony Allen', 'Ebo Taylor', 'Black Coffee', 'Diamond Platnumz', 'Sarkodie', 'Amaarae', 'Black Sherif', 'Adekunle Gold', 'Joeboy', 'Shallipopi', 'Kabza De Small', 'Uncle Waffles', 'Salif Keita', 'Ali Farka Touré', 'Mulatu Astatke', 'Tinariwen'] },
  { key: 'jpop', name: 'J-Pop', color: '#ff8fd8', artists: ['YOASOBI', 'Kenshi Yonezu', 'Hikaru Utada', 'Ado', 'Official HIGE DANdism', 'Mrs. GREEN APPLE', 'LiSA', 'Fujii Kaze', 'Aimer', 'Perfume', 'Mariya Takeuchi', 'Miki Matsubara', 'Anri', 'Taeko Onuki', 'Yellow Magic Orchestra', 'Ryuichi Sakamoto', 'Haruomi Hosono', 'Vaundy', 'Creepy Nuts', 'Eve', 'Ikimonogakari', 'Gen Hoshino', 'Kyary Pamyu Pamyu', 'Aimyon', 'Yorushika', 'ZUTOMAYO', 'Yuuri', 'imase', 'ATARASHII GAKKO!', 'SEKAI NO OWARI', 'Lilas Ikuta', 'Kana Nishino', 'Sheena Ringo', 'Takayan', 'SKY-HI', 'Yoh Kamiyama', 'Vickeblanka'] },
  { key: 'jrock', name: 'J-Rock and Metal', color: '#c1121f', artists: ['ONE OK ROCK', 'BABYMETAL', 'X JAPAN', "L'Arc~en~Ciel", 'RADWIMPS', 'King Gnu', 'Dir en grey', 'ASIAN KUNG-FU GENERATION', 'MAN WITH A MISSION', 'BAND-MAID', 'Maximum the Hormone', 'SiM', 'Crossfaith', 'coldrain', 'UVERworld', "B'z", 'the GazettE', 'FLOW', 'LUNA SEA', 'Boris', 'MONO', 'Number Girl', 'the pillows', 'BUMP OF CHICKEN', 'Sakanaction', 'Spitz', 'MY FIRST STORY', 'Hanabie.', 'Survive Said The Prophet', 'KANA-BOON', 'back number', 'Hitsujibungaku', 'Ling tosite sigure', 'Tricot', 'ELLEGARDEN', 'Gesu no Kiwami Otome.', 'Tokyo Jihen', 'Fishmans', 'TK from Ling tosite sigure', 'Elephant Kashimashi', 'frederic'] },
  { key: 'desi', name: 'Bollywood and Desi', color: '#e0115f', artists: ['A.R. Rahman', 'Salim-Sulaiman', 'Lata Mangeshkar', 'Asha Bhosle', 'Kishore Kumar', 'Mohammed Rafi', 'Shreya Ghoshal', 'Diljit Dosanjh', 'AP Dhillon', 'Sidhu Moose Wala', 'Karan Aujla', 'Nusrat Fateh Ali Khan', 'Atif Aslam', 'Anirudh Ravichander', 'Pritam', 'Badshah', 'Vishal-Shekhar', 'Shankar-Ehsaan-Loy', 'Sachin-Jigar', 'Lucky Ali', 'Seedhe Maut', 'R.D. Burman', 'Ravi Shankar', 'Shubh', 'Prateek Kuhad', 'DIVINE', 'Ilaiyaraaja', 'Alka Yagnik', 'KK', 'Hanumankind'] },
  { key: 'gospel', name: 'Gospel and Christian', color: '#9d4edd', artists: ['Mahalia Jackson', 'Sister Rosetta Tharpe', 'Kirk Franklin', 'CeCe Winans', 'The Clark Sisters', 'Yolanda Adams', 'Shirley Caesar', 'Andraé Crouch', 'Maverick City Music', 'Elevation Worship', 'Hillsong Worship', 'Lauren Daigle', 'for KING & COUNTRY', 'Tasha Cobbs Leonard', 'Marvin Sapp', 'Fred Hammond', 'Donnie McClurkin', 'Tye Tribbett', 'Hezekiah Walker', 'The Blind Boys Of Alabama', 'Bethel Music', 'Chris Tomlin', 'MercyMe', 'Hillsong UNITED', 'Phil Wickham', 'Brandon Lake', 'TobyMac', 'The Edwin Hawkins Singers', 'Sunday Service Choir', 'Mary Mary'] },
  { key: 'disco', name: 'Disco and Funk', color: '#d946ef', artists: ['Bee Gees', 'Donna Summer', 'Chic', 'Earth, Wind & Fire', 'Kool & The Gang', 'Gloria Gaynor', 'Sister Sledge', 'Village People', 'Parliament', 'Funkadelic', 'Rick James', 'Zapp', 'Cameo', 'The Gap Band', 'Ohio Players', 'KC & The Sunshine Band', 'Boney M.', 'Sylvester', 'Bootsy Collins', 'Commodores', 'Average White Band', 'Tower of Power', 'The Meters', 'War', 'Rose Royce', 'Teena Marie', 'Shalamar', 'Jamiroquai', 'Vulfpeck', 'Chromeo', 'Cerrone', 'L\'Impératrice'] },
  { key: 'brazil', name: 'Brazilian', color: '#009c3b', artists: ['Caetano Veloso', 'Gilberto Gil', 'Antônio Carlos Jobim', 'João Gilberto', 'Elis Regina', 'Tim Maia', 'Chico Buarque', 'Milton Nascimento', 'Gal Costa', 'Os Mutantes', 'Jorge Ben Jor', 'Marisa Monte', 'Seu Jorge', 'Astrud Gilberto', 'Sérgio Mendes', 'Djavan', 'Maria Bethânia', 'Rita Lee', 'Ivete Sangalo', 'Ludmilla', 'Pabllo Vittar', 'Marília Mendonça', 'Henrique & Juliano', 'Gusttavo Lima', "Racionais MC's", 'Emicida', 'Legião Urbana', 'Cazuza', 'Vinicius de Moraes', 'Luiz Gonzaga'] },
  // French chanson, variété and pop française. French artists in other sets are in this crate
  // too (FRENCH_TOO below), so Indochine is in Rock and French.
  { key: 'french', name: 'French', color: '#2b59c3', artists: ['Édith Piaf', 'Serge Gainsbourg', 'Jacques Brel', 'Charles Aznavour', 'Georges Brassens', 'Françoise Hardy', 'Jane Birkin', 'Barbara', 'Juliette Gréco', 'Yves Montand', 'Charles Trenet', 'Léo Ferré', 'Dalida', 'Joe Dassin', 'Claude François', 'France Gall', 'Sylvie Vartan', 'Michel Polnareff', 'Michel Sardou', 'Jean-Jacques Goldman', 'Daniel Balavoine', 'Michel Berger', 'Alain Souchon', 'Francis Cabrel', 'Renaud', 'Alain Bashung', 'Étienne Daho', 'Mylène Farmer', 'Vanessa Paradis', 'Patrick Bruel', 'Calogero', 'Benjamin Biolay', 'Zaz', 'Indila', 'Stromae', 'Christine and the Queens', 'Angèle', 'Louane', 'Vianney', 'Julien Doré', 'Clara Luciani', 'Pomme', 'Juliette Armanet', 'Slimane', 'Kendji Girac', 'Amir', '-M-', 'Alexis HK', 'Philippe Katerine', 'TeddyBear', 'Sam Sauvage', 'Jacques Dutronc', 'Gilbert Bécaud', 'Boby Lapointe', 'Jain', 'Lenni Kim', 'Les Stentors', 'Joyce Jonathan', 'ANDREI', 'Suzane', 'Solann', 'Loïc Nottet', 'Boostee', 'Nuit Incolore', 'Marc Lavoine', 'Arcadian'] },
  // Mandopop, Cantopop and Taiwanese pop.
  { key: 'cpop', name: 'C-Pop', color: '#de2910', artists: ['Jay Chou', 'Teresa Teng', 'Faye Wong', 'Eason Chan', 'JJ Lin', 'Jacky Cheung', 'Leslie Cheung', 'Anita Mui', 'Andy Lau', 'Leon Lai', 'Aaron Kwok', 'G.E.M.', 'Jolin Tsai', 'Mayday', 'S.H.E', 'Stefanie Sun', 'Fish Leong', 'Wang Leehom', 'David Tao', 'Khalil Fong', 'Hebe Tien', 'Joker Xue', 'Jackson Wang', 'Lay Zhang', 'Tanya Chua', 'Sodagreen', 'Hins Cheung', 'Sam Hui', 'Sandy Lam', 'Coco Lee', 'Karen Mok', 'Elva Hsiao', 'Rainie Yang', 'Show Lo', 'F.I.R.', 'Accusefive', 'Cui Jian', 'Li Ronghao', 'Mao Buyi', 'Zhou Shen', 'Tia Ray', 'A-Lin', 'Eric Chou', 'Crowd Lu', 'Deserts Xuan', 'Leo Ku', 'Kay Tse', 'Joey Yung'] },
  // Arabic, Turkish, Persian and Israeli music, classic and current.
  { key: 'mideast', name: 'Middle Eastern', color: '#14b8a6', artists: ['Fairuz', 'Abdel Halim Hafez', 'Mohammed Abdel Wahab', 'Warda', 'Amr Diab', 'Nancy Ajram', 'Elissa', 'Haifa Wehbe', 'Kadim Al Sahir', 'Mohamed Mounir', 'Khaled', 'Cheb Mami', 'Rachid Taha', 'Souad Massi', 'Saad Lamjarred', 'Mohammed Assaf', 'Wegz', 'Marwan Pablo', 'Cairokee', "Mashrou' Leila", 'Tamer Hosny', 'Sherine', 'Assala', 'Ragheb Alama', 'Wael Kfoury', 'Najwa Karam', 'Myriam Fares', 'Balqees', 'Hussain Al Jassmi', 'Mohammed Abdu', 'Anouar Brahem', 'Dhafer Youssef', 'Tarkan', 'Sezen Aksu', 'Barış Manço', 'Müslüm Gürses', 'Ajda Pekkan', 'Sertab Erener', 'Mustafa Sandal', 'Hadise', 'Duman', 'maNga', 'Mabel Matiz', 'Ezhel', 'Sıla', 'Zeki Müren', 'Erkin Koray', 'Selda Bağcan', 'Altın Gün', 'Googoosh', 'Ebi', 'Dariush', 'Mohammad Reza Shajarian', 'Hayedeh', 'Moein', 'Shadmehr Aghili', 'Sirvan Khosravi', 'Kayhan Kalhor', 'Ofra Haza'] },
  // German-language pop, rock, Schlager and rap, and the krautrock bands. German artists in other
  // sets are in this crate too (ALSO_IN below), so Rammstein is in Metal and German.
  { key: 'german', name: 'German', color: '#f59e0b', artists: ['Nena', 'Herbert Grönemeyer', 'Falco', 'Die Toten Hosen', 'Die Ärzte', 'Peter Fox', 'Seeed', 'Helene Fischer', 'Udo Lindenberg', 'Marlene Dietrich', 'Nina Hagen', 'Can', 'NEU!', 'Tangerine Dream', 'Scorpions', 'Kraftklub', 'AnnenMayKantereit', 'Cro', 'Apache 207', 'Capital Bra', 'Sido', 'Casper', 'Marteria', 'Fettes Brot', 'Die Fantastischen Vier', 'Clueso', 'Mark Forster', 'LEA', 'Wincent Weiss', 'Tokio Hotel', 'Unheilig', 'Silbermond', 'Wir sind Helden', 'Element Of Crime', 'Einstürzende Neubauten', 'Modern Talking', 'Alphaville', 'Milky Chance', 'Roland Kaiser', 'Andrea Berg', 'Peter Maffay', 'Reinhard Mey', 'Hildegard Knef', 'Wolfgang Petry', 'Rainhard Fendrich', 'Bilderbuch', 'Wanda', 'Ina Müller', 'Max Raabe', 'Deichkind', 'Provinz', 'Nina Chuba'] },
  // Canzone, Italo pop, cantautori and Italian rap; Måneskin is in Rock and Italian.
  { key: 'italian', name: 'Italian', color: '#4ade80', artists: ['Lucio Battisti', 'Mina', 'Lucio Dalla', 'Fabrizio De André', 'Franco Battiato', 'Vasco Rossi', 'Laura Pausini', 'Eros Ramazzotti', 'Zucchero', 'Andrea Bocelli', 'Jovanotti', 'Ligabue', 'Tiziano Ferro', 'Gianna Nannini', 'Raffaella Carrà', 'Domenico Modugno', 'Gino Paoli', 'Ornella Vanoni', 'Patty Pravo', 'Paolo Conte', 'Pino Daniele', 'Riccardo Cocciante', 'Umberto Tozzi', 'Toto Cutugno', 'Al Bano & Romina Power', 'Ricchi E Poveri', 'Matia Bazar', "Gigi D'Agostino", 'Eiffel 65', 'Sfera Ebbasta', 'Mahmood', 'Blanco', 'Elodie', 'Annalisa', 'Marco Mengoni', 'Ultimo', 'Ghali', 'Geolier', 'Salmo', 'Marracash', 'Negramaro', 'Subsonica', 'Cesare Cremonini', 'Nek', 'Il Volo', 'Lazza', 'Francesco Guccini', 'Rino Gaetano', 'Loredana Bertè', 'Fiorella Mannoia'] },
  // Classical and modern classical recordings from the lists (classical.json), each keeping its performer.
  { key: 'classical', name: 'Classical', color: '#c8a96a', artists: [] },
  // Soundtracks from the lists: each is also in the set its music belongs to (best-selling.json).
  // Anime soundtracks and theme songs from the lists (anime.json), whatever their style.
  { key: 'anime', name: 'Anime', color: '#00b4d8', artists: [] },
  // Christmas and holiday albums, singles and songs from the lists (holiday.json).
  // Video game soundtracks and game theme songs from the lists (games.json), whatever their style.
  { key: 'games', name: 'Video Games', color: '#7c3aed', artists: [] },
  // Stage and film musicals from the lists (musicals.json).
  { key: 'musicals', name: 'Musicals', color: '#f4a261', artists: [] },
  { key: 'holiday', name: 'Holiday', color: '#e63946', artists: [] },
  { key: 'soundtrack', name: 'Soundtracks', color: '#a3e635', artists: [] },
];

// Artists whose albums sit in their genre's set but who are in a country's set as well.
const FRENCH_TOO = new Set(['Daft Punk', 'Justice', 'Air', 'Jean-Michel Jarre', 'David Guetta', 'Gojira', 'Django Reinhardt', 'Indochine', 'Noir Désir', 'Téléphone', 'Johnny Hallyday', 'Louise Attaque', 'Shaka Ponk', 'Trust', 'Saez', 'Phoenix', 'M83', 'Les Rita Mitsouko', 'La Femme', 'Yelle', 'Sébastien Tellier', 'Feu! Chatterton', 'Kavinsky', 'DJ Snake', 'Bob Sinclar', 'Cassius', 'Martin Solveig', 'Polo & Pan', 'Breakbot', 'Gesaffelstein', 'Vitalic', 'Laurent Garnier', 'MC Solaar', 'IAM', 'Suprême NTM', 'Booba', 'PNL', 'Jul', 'Nekfeu', 'Orelsan', 'Damso', 'Ninho', 'SCH', 'Gims', 'Soprano', 'Lomepal', 'Bigflo & Oli', 'Sexion d\'Assaut', 'Diam\'s', 'Niska', 'Gazo', 'Tiakola', 'Aya Nakamura', 'Tayc', 'Dadju', 'Stéphane Grappelli', 'Michel Petrucciani', 'Michel Legrand', 'Ibrahim Maalouf', 'Cerrone', 'L\'Impératrice', 'Alcest', 'Mass Hysteria', 'Ultra Vomit', 'Superbus', 'Merzhin', 'Les Wampas', 'Petit Biscuit', 'Caravan Palace', 'Cécile Corbel', 'Naâman', 'Babylon Circus']);
const ALSO_IN = { french: FRENCH_TOO, german: new Set(['Rammstein', 'Kraftwerk']), italian: new Set(['Måneskin', 'Fabio Rovazzi']), mideast: new Set(['Ibrahim Maalouf']) };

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
  for (let attempt = 0; attempt < 8; attempt++) {
    await throttle();
    try {
      const res = await fetch('https://api.deezer.com' + url);
      const text = await res.text();
      // Deezer answers a plain HTTP_FORBIDDEN when it has had too many requests: wait it out.
      if (/^HTTP_FORBIDDEN/.test(text)) { await new Promise(r => setTimeout(r, 20000 * (attempt + 1))); continue; }
      const json = JSON.parse(text);
      if (json.error) {
        if (json.error.code === 4) { await new Promise(r => setTimeout(r, 2000 * (attempt + 1))); continue; } // quota
        throw new Error(`${url}: ${json.error.message}`);
      }
      await writeFile(file, JSON.stringify(json));
      return json;
    } catch (e) {
      if (attempt >= 4) throw e;
      await new Promise(r => setTimeout(r, 1000 * (attempt + 1)));
    }
  }
  throw new Error(`${url}: Deezer kept refusing`);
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
// The title players see also drops mix tags ("Selling England by the Pound (2007 Stereo Mix)"). Only
// here: telling editions apart still goes by cleanTitle, so each album keeps the edition it had.
const showTitle = s => cleanTitle(s).replace(/\s*[([][^)\]]*(stereo mix|mono mix|\bmono\b|\bstereo\b)[^)\]]*[)\]]/gi, '').trim();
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
const EXTRA = /\b(demos?|live|b-sides?|remix(es)?|mix|instrumental|acoustic|alternate|alt|rough|sessions?|rehearsals?|outtakes?|takes?|radio|bbc|karaoke|a ?cappella|commentary|interview|early|unreleased|bonus|work ?tape|home recording)\b/i;
// Remasters, dated mixes ("2009 Mix"), plain mono or stereo and "Taylor's Version" are the album songs.
const KEEP_VERSION = /\b(album|lp|original|main) (version|mix)\b|\bradio edit\b|\w['’]s version|remaster|\b(19|20)\d\d (stereo )?(re)?mix\b|^\W*(stereo|mono)( version| mix)?\W*$/i;
// Releases that are not the original recordings, unless the list asks for one.
const NOT_ORIGINAL = /sped up|slowed|nightcore|karaoke|instrumentals?\b|remix(es)?\b|\blive\b|acoustic|re-?recorded|tribute|in the style of|\b(19|20)\d\d version\b/i;
const extra = t => { const v = t.title_version || t.title.slice((t.title_short || '').length); return EXTRA.test(v) && !KEEP_VERSION.test(v); };
// Hidden tracks MusicBrainz leaves off the original tracklist, added after its last track.
// (Abbey Road's Her Majesty is already on it.) Keyed by set artist and album title.
const HIDDEN = { 'Nirvana|Nevermind': ['Endless, Nameless'] };
const DELUXE = /deluxe|expanded|anniversary|super|legacy|collector|edition|bonus|special/i;
// Artists Deezer files under one page (set name -> Deezer name). Both get albums from that page,
// and each keeps only the albums MusicBrainz credits to it by name.
const SHARED = { 'The Jimi Hendrix Experience': 'Jimi Hendrix' };
// Deezer pages whose listed albums belong to a set artist (Deezer files the original Catch a Fire
// under The Wailers).
const ALSO = { 'Bob Marley & The Wailers': ['The Wailers'], PSY: ['싸이 (PSY)'] };
const shared = name => name in SHARED || Object.values(SHARED).includes(name);
const COMPILATION = new RegExp([
  /greatest|\bbest\b|lo mejor|\bhits\b|\bgold\b|anthology|collection|essentials?\b|this is it|ultimate|playlist|number ones|#1'?s/,
  /\b(19|20)\d\d\s*[-–]\s*(19|20)\d\d\b|\bsingles\b|songs for|master tapes|studio albums|leyenda|special edition/,
  /\blive\b|unplugged|\bcomplete\b|concert|at newport|by bus|last time out|christmas|remix|\bnjwmx\b/,
  /anthologie|l['’]essentiel|essentiels\b|\bles n°\s?1|album de sa vie|int[ée]grale|\ben (vivo|directo|concierto|concert|public)\b|interviews/,
  /commentary|track[- ]by[- ]track|bootleg series|country music superstars|\bclassics,? vol(ume)?\b/, // talk-overs, archive sets
  /b[- ]sides|\brarities\b|\barchives\b|peel sessions|demo album|retrospect|underground years|dead formats|very beast|\balive at\b|soundtrack \+ score/, // odds and ends
  /grandes (é|e)xitos|mejores (é|e)xitos|(é|e)xitos para siempre|de colecci[oó]n|historia de (la|un)|la esencia de|20th century masters?|premiadas|\b2 ?en ?1\b|o melhor d[oa]|los grandes temas|early recordings|milestones of jazz|cool classics|dance masters/, // Latin label compilations
  /riverside profiles|jazz profiles?\b|verve jazz masters|super ep\b|djangologie|jazz immortal|memorial,? (album|vol)|ken burns jazz|finest in jazz|\b2-fer\b|the great st[ée]phane grappelli|i got that swing/, // jazz label compilations
  /\btour 20\d\d\b|\b(19|20)\d\d\.\d\d\.\d\d\b|\b(at|in) (tokyo|kyocera|nippon) (dome|budokan)|\bsux sessions\b/, // dated tour/live recordings, reissues
  /jhankar|\(karaoke\)|karaoke tracks|golden (melodies|years|era)\b|legend forever|forever legend|kishore kumar: the legend|rare kishore|rare gems|timeless at 50|celebrating the legend|audiobiography|\b(romantic|heroic|rain|burlesque|baila|guitar|supernatural) songs of\b|lullabies of maestro|romantic (songs|safar|moods)\b|superhits|\b(party|punjabi) mix\b|nusrat's \(club mix\)|\bsings,? vol|world class classics|(summer|magical) melodies|melodies that always|open stage melodies|melodic masters|revival,? vol|classical revival|pancham beats|showcase southasia|treasures nusrat|unforgettable evening|^nusrat fateh ali khan,? vol|^tribute to asha|^a tribute to kk|the melody of r\.?d|ilaiyaraaja's classics|personal memories|asha reveals|marathi classics|shout to the lord platinum|let's worship,? vol|we sing praises|the music band, vol\. 1 & 2|^decades, vol|ol' skool music|east bay archive/, // Indian label compilations, Jhankar remakes
  /\b\d+ grandes sucessos|^grandes sucessos$|^bis - |essencial \(box\)|^o melhor\b|\b\d+ sucessos|^meus momentos|^vinteum|grandes mestres da mpb|^série aplauso|golden japanese album|^retirante, vol|^duetos com|raro & inédito|100 anos de música|^chico 50 anos/, // Brazilian label compilations
  /platinum edition|total recall vol|over the years vol|black label reggae|the pama years|reggae (masters|legends|jamdown)\b|trojan classics|early years vol|dub master vol|great reggae musicians|dancehall generals|\bselects reggae|^dancehall: |clarks de mix ?tape|trend setterz|\bcoffret\b|reedit series|alive and well at|au th[ée][âa]tre|deezer sessions|\breggae-up\b|\briddims?\b(?! (wise|machine|time))/, // reggae label series, riddim compilations
  /instrumentals?\b|sped up|slowed|screwed|chopped|a ?cappellas?|re-recorded|nightcore/, // versions of another album
  /\bmixed by\b|\(mixed\)|\bdj[- ]?mix\b|\bunmixed\b|dj[- ]kicks|fabric(live)? presents|selected by|year mix|\bdj box\b|a state of trance|in search of sunrise|anjunabeats volume/, // DJ mixes
  /mix compilation|\bmini mix\b|club life,? vol|\bmagik (one|two|three|four|five|six|seven)\b|trance world|planet perfecto|four seasons - (spring|summer|autumn|winter)|ultra music festival|\bunfiltered \d|\bselects,? vol|global underground|pure intec/,
  /golden (songs|selection|rollers)\b|^golden \d|\bklasikleri\b|d[üu]nden bug[üu]ne|ta[şs] plaklar|k[ıi]r[ıi]k plaklar|unutulmayan plaklar|an[ıi]lar[ıi]m,? vol|assolistleri|arabeskin devleri|man[çc]oloji|la l[ée]gende,? vol|^the king,? vol|kings of ra[ïi]|123 ra[ïi]|l'alg[ée]rie en musique|legend of ra[ïi]|bei sing meinen song|\bdas beste\b|\bnur das beste\b|grandi successi|\b\d+ successi\b|il meglio di|raccolta di successi|le pi[ùu] belle canzoni|\(primo piano\)|ritratto di|basi musicali|gli anni '70|mastersonic|the melody andy|true legend 101/, // Turkish, Persian, Raï, German and Italian label compilations
].map(r => r.source).join('|'), 'i');

// Names Deezer search gets wrong (another artist with the same name ranks first).
const DZ_IDS = { 'Mohammed Abdel Wahab': 241625, 'Stefanie Sun': 65198, 'Joker Xue': 1581446, 'Lay Zhang': 1644588, Cro: 2415341, Casper: 396351, 'Mohammed Abdu': 4685792, 'Karen Mok': 95793, 'Li Ronghao': 7025621, "B'z": 1550, 'Sheena Ringo': 211417, 'Tokyo Jihen': 384298, 'Diljit Dosanjh': 1199677, BABYMONSTER: 244386532, 'Art Blakey & The Jazz Messengers': 3636, DIVINE: 2572, KK: 69736, LiSA: 11446160, Eve: 69128312, 'R.D. Burman': 106429, '싸이 (PSY)': 114327032,
  '-M-': 867, 'Philippe Katerine': 281496, TeddyBear: 376331971, 'Sam Sauvage': 101969182, 'Alexis HK': 1403, 'Ultra Vomit': 14563,
  'Ren': 77487692, 'bbno$': 11136812, 'Caleb Burns': 49516402, 'Witchz': 81575462, 'AJR': 3288461, 'BoyWithUke': 118046632, 'The People\'s Thieves': 11453874, 'Paris Paloma': 106394202, 'Another Story': 152225, 'Wheatus': 3210, 'Superbus': 1024, 'Merzhin': 1752, 'Set It Off': 472399, 'We the Kings': 215430, 'Andy Black': 5702600, 'Wind Rose': 3902981, 'The HU': 52876842, 'Les Wampas': 3252, 'Elephant Kashimashi': 3034211, 'frederic': 4993784, 'Takayan': 51904242, 'SKY-HI': 5241295, 'Yoh Kamiyama': 70459772, 'Vickeblanka': 50322192, 'ONEUS': 58547552, 'MIKA': 6603, '5 Seconds of Summer': 4103408, 'JVKE': 14486481, 'George Ezra': 5241932, 'Fabio Rovazzi': 10066790, 'TROY': 115382832, 'AREA21': 10159116, 'Petit Biscuit': 7912872, 'Caravan Palace': 259767, 'OMNIA': 5245096, 'Otyken': 14973177, 'Geoff Castellucci': 8883240, 'Kiki Rockwell': 148452672, 'Yaelokre': 247850182, 'Lydia the Bard': 191805427, 'Cécile Corbel': 470296, 'Naâman': 2577241, 'Babylon Circus': 1806, 'Jain': 5951582, 'Lenni Kim': 8850904, 'Les Stentors': 1009522, 'Joyce Jonathan': 318673, 'ANDREI': 114007162, 'Suzane': 2090121, 'Solann': 78965772, 'Loïc Nottet': 7631240, 'Boostee': 8037651, 'Nuit Incolore': 91212482, 'Marc Lavoine': 1063, 'Arcadian': 7630206 };
// More artists for the genre sets, with their Deezer ids (lists/more-artists.json).
const MORE = JSON.parse(readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), 'lists', 'more-artists.json'), 'utf8'));
// CORE_ONLY=1 builds without them and without the extra albums for big artists.
const CORE_ONLY = !!process.env.CORE_ONLY;
// MORE_SETS=pop,rock limits both to those sets, to split a long build into parts.
const MORE_SETS = process.env.MORE_SETS ? new Set(process.env.MORE_SETS.split(',')) : null;
const moreFor = key => !CORE_ONLY && (!MORE_SETS || MORE_SETS.has(key));
// Every studio album and EP an artist has, in the sets FULL_SETS names (all of them when unset;
// FULL_SETS=none for none), to build a few sets at a time. Elsewhere 5, 7 or 10 albums.
const FULL_SETS = process.env.FULL_SETS ? new Set(process.env.FULL_SETS.split(',')) : null;
const fullFor = key => !CORE_ONLY && (!FULL_SETS || FULL_SETS.has(key));
for (const [key, list] of Object.entries(MORE)) if (key[0] !== '_' && moreFor(key)) {
  const set = SETS.find(x => x.key === key);
  for (const [name, id] of list) if (!set.artists.includes(name)) { set.artists.push(name); DZ_IDS[name] = id; }
}
// Streaming playlists posing as albums, mostly on Bollywood singers' pages (the real albums are
// film soundtracks). Classic singers' anthologies (The Legend Forever) stay.
const SET_SKIP = {
  desi: /\btop (\d+|[A-Z])|hit ?songs|hitlist|\b(odia|kannada|malayalam|bangla|bengali)\b|bhajan|aarti|devotional|mantra|vibes|special|republic day|lofi|love songs|sad songs|heartbreak songs|duets|jodi|bouncers|straight drives|\bhub\b|mast songs|love stories|musical duo|nightout|favourite|bollywood legends|sufi legends|magical voice|melody queen|queen of melody|frolic|all rounder|ek aur baar|qawwali night|qawwali ke|romance with|songs \d{4}|old songs|old hindi|evergreen|valentine|tiranga|& kumar sanu|soulful|mixtape|bhakti|purani yaadein|melodies of|ke gaane|remembering|pyari pyari|utsav|songs that make me cry|baarish aur|my playlist|trending hits|non-?stop|dance remix|episode \d/i,
};
// Albums by someone else on a set artist's page (other Divines), a translated edition of an
// album, a reordered copy under its Japanese title, and budget reissues.
const SKIP_ALBUMS = new Set([897547722, 731568241, 661324351, 731634991, 46535902, 688153661, 196470602, 14673718, 1057055, 113649762, 131234762]);
async function dzArtist(name) {
  if (DZ_IDS[name]) return api(`/artist/${DZ_IDS[name]}`);
  const dzName = SHARED[name] || name;
  const found = (await api(`/search/artist?q=${encodeURIComponent(dzName)}&limit=5`)).data;
  return found.find(a => norm(a.name) === norm(dzName)) || found[0];
}
// listed: albums from the Rolling Stone lists (Map of Deezer album id -> info) and the listed
// songs; fill: how many more albums to pick from the artist's most popular.
async function artistCards(name, set, seen, { listed = null, fill = ALBUMS_PER_ARTIST, dzId = null, full = true } = {}) {
  const artist = String(dzId).startsWith('mb:') ? { id: dzId, name } : dzId ? await api(`/artist/${dzId}`) : await dzArtist(name);
  if (!artist) { console.warn(`  ! no artist for ${name}`); return { albums: [], songs: [] }; }
  const various = artist.id === VARIOUS || /^various( artists)?$/i.test(artist.name);
  if (various || String(artist.id).startsWith('mb:')) fill = 0;
  // Bigger artists get more of their albums: 10 from 5 million Deezer fans, 7 from 2 million.
  if (fill === ALBUMS_PER_ARTIST && moreFor(set?.key ?? set)) fill = artist.nb_fan >= 5e6 ? 10 : artist.nb_fan >= 2e6 ? 7 : fill;
  if (fill > 0 && full && fullFor(set?.key ?? set)) fill = Infinity;
  const top = fill ? (await api(`/artist/${artist.id}/top?limit=25`)).data.filter(t => t.readable !== false && t.artist.id === artist.id) : [];

  // Albums: distinct studio albums/EPs behind the artist's top tracks, then the rest of their albums,
  // then their EPs (so an artist with few albums fills up with EPs).
  const candidateIds = [...new Set(top.map(t => t.album.id))];
  const releases = !fill ? [] : (await api(`/artist/${artist.id}/albums?limit=60`)).data;
  // The whole catalogue for a full discography (Deezer pages it).
  for (let page = fill === Infinity ? await api(`/artist/${artist.id}/albums?limit=60`) : {}; page.next && releases.length < 600;) {
    page = await api(`/artist/${artist.id}/albums?limit=100&index=${releases.length}`);
    releases.push(...page.data);
  }
  const catalogue = releases
    .filter(a => ['album', 'ep'].includes(a.record_type))
    .sort((a, b) => (a.record_type === 'ep') - (b.record_type === 'ep') || (b.fans || 0) - (a.fans || 0)).map(a => a.id);
  for (const id of catalogue) if (!candidateIds.includes(id)) candidateIds.push(id);
  // In a full discography, a release that is mostly remixes or bonus material doesn't take an album's
  // title from the album: Deezer's plain "Aqualung" is the 2011 remix set. Of the releases with
  // that title, the one with the most other songs goes first. (Otherwise the order stays, so the
  // usual edition of an album keeps its place and its song ids.)
  const rescued = new Set();
  if (fill === Infinity) {
    const info = new Map(), first = new Map(), best = new Map();
    for (const id of candidateIds) {
      let a; try { a = await api(`/album/${id}`); } catch { continue; }
      const playable = (a.tracks?.data || []).filter(t => t.readable !== false);
      info.set(id, { t: norm(cleanTitle(a.title)), title: a.title, n: playable.filter(t => !extra(t)).length, all: playable.length });
    }
    // The edition that would take the title: the first one that isn't filtered out as a compilation.
    for (const [id, x] of info) if (!first.has(x.t) && !COMPILATION.test(x.title)) first.set(x.t, id);
    // When fewer than a third of its songs are regular ones, the edition with the most takes its place,
    // even a "(Special Edition)" (Aqualung's is).
    for (const [t, id] of first) {
      const f = info.get(id);
      if (f.n >= f.all / 3) continue;
      let top = id;
      for (const [o, x] of info) if (x.t === t && x.n > info.get(top).n && !COMPILATION.test(cleanTitle(x.title))) top = o;
      if (top !== id) { best.set(t, top); rescued.add(top); }
    }
    const order = new Set();
    for (const id of candidateIds) { const t = info.get(id)?.t; if (best.has(t)) order.add(best.get(t)); order.add(id); }
    candidateIds.splice(0, candidateIds.length, ...order);
  }
  // Look at candidates 12 at a time, most-followed first, until there are enough studio albums.
  const titles = new Set();
  async function window(ids) {
    const picked = [];
    for (const id of ids) {
      // One album Deezer can't serve shouldn't cost the artist the rest of their catalogue.
      let a;
      try { a = await api(`/album/${id}`); } catch (e) { console.warn(`  ! ${artist.name}: album ${id}: ${e.message}`); continue; }
      if (!['album', 'ep'].includes(a.record_type) || a.artist.id !== artist.id) continue;
      if (COMPILATION.test(rescued.has(a.id) ? cleanTitle(a.title) : a.title) || (a.tracks?.data || []).length < 3) continue;
      if (SKIP_ALBUMS.has(a.id) || SET_SKIP[set.key]?.test(a.title)) continue;
      if (norm(a.title).startsWith(norm(artist.name)) && /\s[-–]\s/.test(a.title)) continue; // "Artist - Title" reissue packs
      // In jazz a (Mono) edition is the same album; elsewhere it stays apart, as it always has.
      const t = norm(cleanTitle(a.title).replace(TAKES.has(set?.key ?? set) ? /\s*[([](mono|stereo)[)\]]/gi : /$^/, ''));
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
  // Jazz musicians record the same tunes on album after album, so there a song only repeats one
  // already kept when it is the same recording: the same title and, within 3 seconds, the same length.
  const kept = [], keptTitles = new Map(), sameTake = TAKES.has(set?.key ?? set);
  const keep = t => keptTitles.set(keyOf(t), [...(keptTitles.get(keyOf(t)) || []), t.duration || 0]);
  const repeats = t => (keptTitles.get(keyOf(t)) || []).some(d => !sameTake || Math.abs(d - (t.duration || 0)) <= 3);
  // Listed albums go in whatever they are: live albums, compilations and soundtracks included.
  const soft = [];
  for (const [id, info] of listed?.albums || []) {
    if (info.award) { soft.push([id, info]); continue; }
    const a = info.built || await api(`/album/${id}`);
    a.listed = info;
    titles.add(norm(cleanTitle(a.title)));
    // A list entry can name its MusicBrainz release group when Deezer's title would find another
    // album (Deezer calls Justice's ✝ "Justice", which is also a 2005 album by someone else).
    if (info.mbid && !a.rg) a.rg = await mb(`release-group/${info.mbid}?fmt=json`);
    if (!info.onlyTrack && !a.rg) {
      try { a.rg = await releaseGroup({ title: cleanTitle(a.title), artist: name, dzArtist: shared(name) ? null : a.artist?.name || artist.name, year: info.year }); }
      catch (e) { console.warn(`  ! MusicBrainz ${a.title}: ${e.message}`); a.rg = null; }
    }
    // An album built from MusicBrainz copies tracks from the artist's Deezer albums, so it does not
    // stand in for them (Meet the Beatles! repeats most of With the Beatles).
    kept.push(a); if (!a.mbBuilt) playable(a).slice(0, 8).forEach(keep);
  }
  let picked = 0;
  for (let from = 0; from < Math.min(candidateIds.length, fill === Infinity ? Infinity : 48) && picked < fill; from += 12) {
    for (const a of await window(candidateIds.slice(from, from + 12))) {
      if (picked >= fill) break;
      if (kept.some(k => k.id === a.id)) continue;
      const top = playable(a).slice(0, 8);
      if (top.filter(repeats).length > top.length / 2) continue;
      // MusicBrainz knows which releases are compilations, live albums or remix albums.
      try { a.rg = await releaseGroup({ title: cleanTitle(a.title), artist: name, dzArtist: shared(name) ? null : artist.name }); }
      catch (e) { console.warn(`  ! MusicBrainz ${a.title}: ${e.message}`); a.rg = null; }
      if (shared(name) && !a.rg) continue;
      if (a.rg && (a.rg['secondary-types'] || []).some(t => NOT_STUDIO.includes(t))) continue;
      // Long after an artist died or a band split, labels keep repackaging old recordings as new
      // albums (Tito Puente, Celia Cruz). In the sets where that happens most, keep one only when
      // MusicBrainz knows it in several editions. Its own first release year is the one to go by:
      // Deezer dates old albums by their reissue. Elsewhere posthumous albums are mostly real
      // (J Dilla, DMX, Hank Williams), so they stay.
      if (fill === Infinity && REPACKAGED.has(set?.key ?? set) && (!a.rg || (a.rg.count || 0) < 3)) {
        const releasedIn = year(a.rg ? a.rg['first-release-date'] : a.release_date);
        const end = releasedIn && await artistEnd(name, a.rg);
        if (end && releasedIn > end + 2) continue;
      }
      kept.push(a); picked++; top.forEach(keep);
    }
  }
  // An album found only for an award-winning song goes in after the rest, and only when none of
  // the artist's other albums has the song: otherwise the song is marked where it already is, and
  // the artist keeps the editions and albums they had.
  const trackList = async k => k.mbBuilt ? k.tracks.data : (await api(`/album/${k.id}/tracks?limit=300`)).data;
  for (const [id, info] of soft) {
    const wanted = (listed.songs || []).filter(x => x.album === id).map(x => x.title);
    let there = false;
    for (const k of kept) if ((await trackList(k)).some(t => t.readable !== false && wanted.some(w => songMatch(t, w)))) { there = true; break; }
    if (there) continue;
    const a = info.built || await api(`/album/${id}`);
    a.listed = info;
    if (!info.onlyTrack && !a.rg) {
      try { a.rg = await releaseGroup({ title: cleanTitle(a.title), artist: name, dzArtist: shared(name) ? null : a.artist?.name || artist.name, year: info.year }); }
      catch (e) { console.warn(`  ! MusicBrainz ${a.title}: ${e.message}`); a.rg = null; }
    }
    kept.push(a); if (!a.mbBuilt) playable(a).slice(0, 8).forEach(keep);
  }
  // Listed albums first, so their songs are theirs rather than a compilation's; then oldest first.
  // Deezer dates many old jazz albums by their reissue, so there MusicBrainz's first release date
  // decides which album came first.
  const firstOut = a => (sameTake && a.rg?.['first-release-date']) || a.release_date || '';
  kept.sort((a, b) => !!b.listed - !!a.listed || firstOut(a).localeCompare(firstOut(b)));

  const albums = [], songs = [];
  // One version of each title across the artist; in jazz, one of each recording.
  const songTitles = new Map();
  const hasSong = (key, t) => (songTitles.get(key) || []).some(d => !sameTake || Math.abs(d - (t.duration || 0)) <= 3);
  for (const a of kept) {
    if (seen.has('a' + a.id)) continue;
    seen.add('a' + a.id);
    // The tracks endpoint has every track (the album endpoint lists at most 25) and disc numbers.
    if (!a.mbBuilt) a.tracks.data = (await api(`/album/${a.id}/tracks?limit=300`)).data;
    // Without MusicBrainz's tracklist to go by, a deluxe edition keeps its first disc only.
    if (!a.rg && DELUXE.test(a.title) && a.tracks.data.some(t => t.disk_number > 1)) a.tracks.data = a.tracks.data.filter(t => t.disk_number === 1);
    // Every playable song in album order, one version of each title across the artist (a listed
    // song is kept on its listed album even when an earlier album had it as a bonus track). A listed
    // compilation, live album or various-artists album keeps all its songs, even ones the
    // artist's studio albums also have.
    // A soundtrack from the lists is credited to Soundtrack, keeps every track with its performer,
    // and goes in the Soundtracks set as well as its own.
    const ost = !!a.listed?.soundtrack;
    // A curated album from the lists (holiday, classical) keeps its artist and goes in its list's set.
    const pinned = ost || !!a.listed?.curated;
    const own = a.listed && (various || ost || a.listed.live || a.record_type === 'compile' || COMPILATION.test(a.title)
      || (a.rg?.['secondary-types'] || []).some(t => t === 'Compilation' || t === 'Live'));
    // A live album keeps its live recordings, and its songs say Live in their titles later on.
    const live = !!a.listed?.live || (a.rg?.['secondary-types'] || []).includes('Live') || /\blive\b/i.test(a.title);
    // A listed live album keeps the takes its record used (Waltz for Debby's Take 2, Sonny Rollins's
    // Evening Take), one of each song; alternate takes stay out.
    const liveWords = a.listed?.live ? /\b(live|acoustic|unplugged|takes?|afternoon|evening)\b/gi : /\b(live|acoustic|unplugged)\b/gi;
    const liveOk = t => live && !extra({ ...t, title_version: (t.title_version || t.title.slice((t.title_short || '').length)).replace(liveWords, '') });
    const listedHere = (listed?.songs || []).filter(x => x.album === a.id).map(x => x.title);
    // A listed album's track Deezer cannot play takes another release's recording of the song when
    // Deezer has one (PSY's Gangnam Style EP plays the single's); otherwise it stays without a preview.
    if (a.listed && !a.mbBuilt) for (const [i, t] of a.tracks.data.entries()) {
      if (t.readable !== false) continue;
      const twin = await findDeezerTrack({ artist: various || ost ? t.artist?.name || name : name, title: t.title_short || t.title });
      if (twin && !seen.has('t' + twin.id)) a.tracks.data[i] = { ...twin, disk_number: t.disk_number };
    }
    const chosen = [], spare = [];
    a.tracks.data.forEach((t, i) => {
      if (a.listed?.onlyTrack && t.id !== a.listed.onlyTrack) return;
      // A list entry can leave tracks out (Evangelion's Director's Edit of A Cruel Angel's Thesis).
      if (a.listed?.skipTracks?.includes(t.id)) return;
      const key = keyOf(t), isListed = listedHere.some(x => songMatch(t, x));
      // Albums built from MusicBrainz reuse Deezer tracks from other albums, so their cards get ids of their own.
      // A listed album keeps a track Deezer cannot play, without its preview or link.
      const mute = t.readable === false && a.listed && !a.mbBuilt;
      if (mute) Object.assign(t, { link: null, rank: 0 });
      const sid = t.apple ? 'p' + t.id : t.mbOnly || mute ? 'm' + t.id : a.mbBuilt ? `v${t.id}-${String(a.id).slice(1)}` : 't' + t.id;
      if ((t.readable === false && !mute) || (extra(t) && !isListed && !liveOk(t)) || seen.has(sid)) return;
      if ((mute || a.listed?.live) && chosen.some(c => keyOf(c) === key)) return;
      // Another version of a song the same artist already has here (a 12" mix on Dirty Dancing).
      if (ost && chosen.some(c => keyOf(c) === key && c.artist?.id === t.artist?.id)) return;
      // A title an earlier album already has waits in reserve: if this album's original tracklist
      // has it and the earlier album turns out to have had it only as a bonus track, it comes back.
      if (!own && !isListed && hasSong(key, t)) { spare.push(Object.assign(t, { position: i + 1, sid })); return; }
      if (isListed && chosen.some(c => keyOf(c) === key)) return;
      if (!own) songTitles.set(key, [...(songTitles.get(key) || []), t.duration || 0]);
      seen.add(sid);
      chosen.push(Object.assign(t, { position: i + 1, sid }));
    });
    // A record too short to keep gives its songs back for the albums after it (Utada's One Last Kiss
    // single is the song and remasters; BAD MODE then has One Last Kiss).
    if (chosen.length < (a.listed ? 1 : 2)) {
      for (const t of chosen) {
        seen.delete(t.sid);
        if (own) continue;
        const k = keyOf(t), d = songTitles.get(k) || [];
        d.splice(d.indexOf(t.duration || 0), 1);
        if (d.length) songTitles.set(k, d); else songTitles.delete(k);
      }
      continue;
    }
    // A song kept from a compilation becomes its own single.
    if (a.listed?.onlyTrack) Object.assign(a, { title: chosen[0].title_short || chosen[0].title, nb_tracks: 1, label: a.label });
    const album = {
      id: 'a' + a.id, kind: 'album', title: pinned ? a.listed.title : showTitle(a.title), artist: ost ? 'Soundtrack' : name, dzArtist: artist.name,
      set: pinned && a.listed.set || set.key, ...(ost && !['soundtrack', 'anime', 'games', 'musicals'].includes(a.listed.set) ? { also: ['soundtrack'] } : {}),
      year: a.listed?.year || year(a.release_date), duration: a.duration, tracks: a.nb_tracks, dzTracks: a.tracks.data.length, pop: a.fans,
      cover: a.md5_image, coverUrl: a.cover_medium, link: a.link, label: a.label,
      songs: chosen.map(t => t.sid), rg: a.rg, live, listed: !!a.listed,
      // Places on the lists: rs is the Rolling Stone 500 albums rank, sold 4 (30 million or more) or 3.
      ...(a.listed?.rs ? { rs: a.listed.rs } : {}), ...(a.listed?.sold ? { sold: a.listed.sold } : {}), ...(a.listed?.aoty ? { aoty: a.listed.aoty } : {}), ...(a.listed?.mercury ? { mercury: a.listed.mercury } : {}),
    };
    albums.push(album);
    const card = t => ({
      id: t.sid, ...(t.apple ? { ap: t.id } : a.mbBuilt && !t.mbOnly ? { dz: t.id } : {}), kind: 'track',
      // songTitle renames a list entry's one song (The Cruel Angel's Thesis is A Cruel Angel's Thesis).
      title: a.listed?.onlyTrack && a.listed.songTitle || t.title_short || t.title, artist: various || ost ? t.artist?.name || name : name, set: album.set,
      album: album.id, albumTitle: album.title, track: t.position, duration: t.duration, pop: t.rank || 0,
      cover: a.md5_image, link: t.link || null, explicit: !!t.explicit_lyrics,
    });
    songs.push(...chosen.map(card));
    album.spare = spare.map(card);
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
// Keeps the items that pass, in place. (A loop, not splice(...): spreading 100,000+ songs as
// arguments overflows the stack.)
function keepOnly(list, ok) { const left = list.filter(ok); list.length = 0; for (const x of left) list.push(x); }

// The year an artist died or a band split, from MusicBrainz; null while active or when the name
// is ambiguous.
// With an album's MusicBrainz match, its credited artist is looked up directly (two Steve Lacys).
const endYears = new Map();
const REPACKAGED = new Set(['latin']);
const TAKES = new Set(['jazz']);
function artistEnd(name, rg = null) {
  const id = (rg?.['artist-credit'] || []).find(x => norm(x.name || x.artist?.name || '') === norm(name))?.artist?.id;
  const key = id || name;
  if (!endYears.has(key)) endYears.set(key, (async () => {
    try {
      if (id) { const x = await mb(`artist/${id}?fmt=json`); return x['life-span']?.ended ? year(x['life-span'].end) : null; }
      const res = await mb(`artist/?fmt=json&limit=5&query=${encodeURIComponent('artist:' + quote(name))}`);
      const hits = (res.artists || []).filter(x => x.score >= 95 && norm(x.name) === norm(name));
      return hits.length === 1 && hits[0]['life-span']?.ended ? year(hits[0]['life-span'].end) : null;
    } catch { return null; }
  })());
  return endYears.get(key);
}
async function releaseGroup(a, all = false) {
  // "Yusuf / Cat Stevens" also matches releases credited to either name.
  const names = [a.artist, a.dzArtist].filter(Boolean).flatMap(n => [n, ...n.split(' / ')]).map(norm);
  // Jazz albums are often credited to the leader's group (Monk's Music is the Thelonious Monk Septet's).
  // (norm() drops spaces and punctuation, so the group words run together.)
  const GROUP = /^(and)?(his|the)?(trio|quartet|quintet|sextet|septet|octet|nonet|orchestra|bigband|allstars|group|ensemble|hot(five|seven)s?)$/;
  const named = n => names.includes(n) || names.some(m => m && n.startsWith(m) && GROUP.test(n.slice(m.length)));
  const artistOk = credit => (credit || []).some(x => named(norm(x.name)) || named(norm(x.artist?.name || '')));
  // A year from the lists (a.year) steers the match to the original release.
  const rank = r => (strict(r.title) === strict(a.title) ? 0 : 4) + (['Album', 'EP'].includes(r['primary-type']) ? 0 : 2) + ((r['secondary-types'] || []).length ? 1 : 0)
    + (a.year && Math.abs((year(r['first-release-date']) || 0) - a.year) > 1 ? 3 : 0);
  const best = list => list.sort((x, y) => rank(x) - rank(y) || (x['first-release-date'] || '9999').localeCompare(y['first-release-date'] || '9999'))[0];
  const search = async (artist, limit) => {
    const q = `releasegroup:${quote(a.title)} AND artist:${quote(artist)}`;
    const res = await mb(`release-group/?fmt=json&limit=${limit}&query=${encodeURIComponent(q)}`);
    // MusicBrainz brackets titles an album never officially had, like [Led Zeppelin IV].
    for (const r of res['release-groups'] || []) r.title = r.title.replace(/^\[(.+)\]$/, '$1');
    // With a year from the lists, a release group that first came out years later is a reissue or
    // a re-recording (Tea for the Tillerman², a 2006 Catch a Fire), not the album.
    const late = r => a.year && (year(r['first-release-date']) || 0) > a.year + 2;
    return (res['release-groups'] || []).filter(r => r.score >= 90 && loose(r.title) === loose(a.title) && artistOk(r['artist-credit']) && !late(r));
  };
  for (const artist of [...new Set([a.artist, a.dzArtist].filter(Boolean).flatMap(n => [n, ...(n.includes(' / ') ? n.split(' / ') : [])]))]) {
    let found = await search(artist, 10);
    if (!found.length && a.year) found = await search(artist, 100);
    if (!found.length) continue;
    // A common title (an album named after the band, say) can bury the real album under
    // compilations and one-off releases. If the best match looks like one, search wider.
    const top = best(found);
    if ((top['secondary-types'] || []).length || (top.count || 0) < 3) {
      const ids = new Set(found.map(r => r.id));
      found = found.concat((await search(artist, 100)).filter(r => !ids.has(r.id)));
    }
    return all ? found.sort((x, y) => rank(x) - rank(y)) : best(found);
  }
  return all ? [] : null;
}
async function releaseTracks(rg) { return (await releaseTrackList(rg)).map(t => t.title); }
// Other editions of an album, for when the usual pick matches Deezer's songs poorly (the US
// Help!, the Magical Mystery Tour EP): one release per track count from the first two years,
// in this release group and up to two others with the same title.
async function otherTracklists(a, rg) {
  const groups = [rg, ...(await releaseGroup(a, true)).filter(r => r.id !== rg.id && loose(r.title) === loose(rg.title))].slice(0, 3);
  const out = [];
  for (const g of groups) {
    const res = await mb(`release?release-group=${g.id}&status=official&inc=media&fmt=json&limit=100`);
    const count = r => (r.media || []).reduce((n, m) => n + (m['track-count'] || 0), 0);
    const rels = (res.releases || []).filter(r => r.date && count(r) && (r['text-representation']?.script || 'Latn') === 'Latn').sort((x, y) => x.date.localeCompare(y.date));
    const first = +(rels[0]?.date || '0').slice(0, 4), seenCounts = new Set();
    for (const r of rels) {
      if (+r.date.slice(0, 4) > first + 1 || seenCounts.has(count(r)) || seenCounts.size >= 4) continue;
      seenCounts.add(count(r));
      const full = await mb(`release/${r.id}?fmt=json&inc=recordings`);
      out.push({ rg: g, tracks: (full.media || []).flatMap(m => m.tracks || []).map(t => t.title) });
    }
  }
  return out;
}
// The original tracklist with each track's length in seconds.
async function releaseTrackList(rg) {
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
  const full = await mb(`release/${rel.id}?fmt=json&inc=recordings+artist-credits`);
  // Each track's performer, for various-artists records (Back to Mono's Ronettes and Crystals).
  const credit = c => (c || []).map(x => x.name + (x.joinphrase || '')).join('').trim() || null;
  return (full.media || []).flatMap(m => m.tracks || []).map(t => ({ title: t.title, length: Math.round((t.length || t.recording?.length || 0) / 1000), artist: credit(t['artist-credit'] || t.recording?.['artist-credit']) }));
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

// Rarity by popularity rank: bottom 50% Demo, then Hit 27%, Gold 15%, Platinum 6.5%, Diamond 1.5%.
// Songs from the 500 greatest songs list are Diamond on top of that.
const CUTS = [0.50, 0.77, 0.92, 0.985];

function score(group, popOf) {
  const hype = percentiles(group, popOf);
  const len = percentiles(group, c => c.duration);
  const legacy = percentiles(group, c => c.year || 2025, true);
  const order = [...group].sort((a, b) => popOf(a) - popOf(b));
  const rar = new Map(order.map((c, i) => [c, CUTS.filter(x => i / order.length >= x).length]));
  group.forEach((c, i) => Object.assign(c, { hype: hype[i], length: len[i], legacy: legacy[i], rarity: rar.get(c) }));
}


// ---- Rolling Stone's 500 Greatest Albums and 500 Greatest Songs (scripts/lists) ----
// Every listed album is in the game with all its songs, and every listed song is in with the
// album it first came out on (or its single). Listed songs are Diamond and always foil.
const LISTS = path.join(ROOT, 'scripts', 'lists');
// Deezer genre -> set, for artists who come in from the lists. Anything else goes to Pop.
const GENRE_SET = {
  132: 'pop', 116: 'hiphop', 152: 'rock', 113: 'electronic', 106: 'electronic', 165: 'rnb', 169: 'rnb', 2: 'afro',
  85: 'indie', 466: 'country', 84: 'country', 144: 'reggae', 129: 'jazz', 464: 'heavy', 197: 'latin', 75: 'latin',
  16: 'kpop', 153: 'blues',
};
const VARIOUS = 5080; // Deezer's "Various Artists"
// MusicBrainz tags -> set, for artists Deezer does not have. First matching tag, most used first.
const TAG_SET = [[/afrobeat|afropop|highlife|j[uù]j[uù]|african/, 'afro'], [/hip ?hop|rap\b/, 'hiphop'], [/reggae|dancehall|\bska\b|\bdub\b/, 'reggae'], [/jazz|bebop|swing/, 'jazz'],
  [/blues|rock and roll|rock & roll|rockabilly|doo-?wop/, 'blues'], [/funk|soul|r&b|rhythm and blues|disco|motown|gospel/, 'rnb'],
  [/metal|punk|hardcore/, 'heavy'], [/country|folk|bluegrass|americana/, 'country'], [/electronic|house|techno|dance|synth/, 'electronic'],
  [/latin|salsa|reggaet|bossa|samba|mpb|cumbia/, 'latin'], [/k-?pop/, 'kpop'], [/indie|alternative/, 'indie'], [/rock/, 'rock'], [/pop/, 'pop']];
const tagSet = tags => {
  for (const n of [...(tags || [])].sort((a, b) => b.count - a.count).map(t => t.name.toLowerCase()))
    for (const [re, k] of TAG_SET) if (re.test(n)) return k;
  return null;
};
const mainArtist = s => s.split(/\s+(?:feat\.|featuring|with)\s+/i)[0].trim();
const akey = s => norm(s.replace(/&/g, ' and ').replace(/^the\s+/i, '').replace(/\band\b/gi, ''));
// Artist names as words, without "the", nicknames in quotes or punctuation.
const words = s => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[“"][^”"]*[”"]/g, ' ')
  .replace(/&/g, ' and ').replace(/[^a-z0-9 ]/g, '').split(/\s+/).filter(w => w && w !== 'the');
// Words that can follow a name in a band's full name: "Prince and the Revolution", "Dave Brubeck Quartet".
const AFTER_NAME = ['and', 'with', 'feat', 'featuring', 'x', 'y', 'experience', 'band', 'orchestra', 'trio', 'quartet', 'quintet', 'sextet', 'his', 'her'];
const artistLike = (want, got) => {
  const W = words(mainArtist(want)), G = words(got), j = a => a.join('');
  if (!W.length || !G.length) return false;
  if (j(W) === j(G)) return true;
  const [S, L] = W.length <= G.length ? [W, G] : [G, W];
  if (j(L.slice(0, S.length)) === j(S) && AFTER_NAME.includes(L[S.length])) return true;
  // "Rufus, Chaka Khan", "Crosby, Stills, Nash and Young": any named part.
  const parts = mainArtist(want).split(/,\s*|\s+and\s+|\s*&\s*/i);
  return parts.length > 1 && parts.some(p => j(words(p)).length > 3 && j(words(p)) === j(G));
};
// Album titles compare without edition notes, and "Title: Subtitle" also matches "Title".
// A leading article is optional ("Hard Day's Night"), and a title that is all parentheses keeps them.
const tkey = s => { const c = cleanTitle(s).replace(/^(the|a|an)\s+/i, ''); return loose(c) || norm(c); };
const titleLike = (want, got) => {
  const w = tkey(want), g = tkey(got);
  if (!w || !g) return false;
  if (w === g) return true;
  const head = s => tkey(s.replace(/\s*[:–—]\s.*$|\s+-\s.*$/, ''));
  if (head(want) === head(got) && head(want).length > 3) return true;
  // Rolling Stone shortens some titles ("For Emma" for For Emma, Forever Ago).
  return Math.min(w.length, g.length) >= 6 && (g.startsWith(w) || w.startsWith(g));
};

async function searchAlbums(q, limit = 25) {
  try { return (await api(`/search/album?q=${encodeURIComponent(q)}&limit=${limit}`)).data || []; }
  catch (e) { console.warn(`  ! search ${q}: ${e.message}`); return []; }
}
// The Deezer album for a title and artist, preferring the plain edition.
async function findDeezerAlbum({ artist, title }, types = ['album', 'ep', 'single', 'compile']) {
  const various = /^various/i.test(artist) || /various artists/i.test(artist);
  const ok = r => titleLike(title, r.title) && (NOT_ORIGINAL.test(title) || !NOT_ORIGINAL.test(r.title)) && (various ? r.artist?.id === VARIOUS || artistLike(artist, r.artist?.name || '') : artistLike(artist, r.artist?.name || ''))
    && types.includes(r.record_type);
  const rank = r => (tkey(r.title) === tkey(title) ? 0 : 4) + types.indexOf(r.record_type) * 3 + (DELUXE.test(r.title) ? 2 : 0)
    + (COMPILATION.test(r.title) && !COMPILATION.test(title) ? 1 : 0);
  const name = mainArtist(artist).replace(/\s*,.*$/, '');
  for (const q of [`artist:"${various ? '' : name}" album:"${title}"`, `${various ? '' : name} ${title}`, title]) {
    const found = (await searchAlbums(q.replace('artist:"" ', ''), 50)).filter(ok);
    if (found.length) return found.sort((x, y) => rank(x) - rank(y))[0];
  }
  return null;
}

// A song title on a Deezer track: same song key, or the same apart from a leading article.
const noArticle = s => s.replace(/^(the|a|an)\s+/i, '');
const songMatch = (t, title) => {
  const got = t.title_short || t.title;
  return songKey(got) === songKey(title) || loose(got) === loose(title) || songKey(noArticle(got)) === songKey(noArticle(title));
};
const albumTracks = async id => (await api(`/album/${id}/tracks?limit=300`)).data || [];
const songOn = async (id, title) => (await albumTracks(id)).find(t => t.readable !== false && songMatch(t, title) && (!extra(t) || /remix/i.test(title)));
const hasSong = async (id, title) => !!(await songOn(id, title));
// MusicBrainz's types for a Deezer album: Compilation and Live mark releases that are not the original.
async function rgTypes(title, artist) {
  try { const rg = await releaseGroup({ title: cleanTitle(title), artist: mainArtist(artist) }); return rg ? [rg['primary-type'], ...(rg['secondary-types'] || [])] : []; }
  catch { return []; }
}

// The releases a song first came out on, best first: its first studio album (or soundtrack)
// when that came out within a year of the song, then its first single, then the album anyway.
async function originalReleases({ artist, title, year: y }) {
  const q = `recording:${quote(title.replace(/\s*\((remix|.*version)\)\s*$/i, ''))} AND artist:${quote(mainArtist(artist))}`;
  let res;
  try { res = await mb(`recording/?fmt=json&limit=100&query=${encodeURIComponent(q)}`); }
  catch (e) { console.warn(`  ! MusicBrainz ${title}: ${e.message}`); return []; }
  const want = loose(title.replace(/\s*\(remix\)\s*$/i, ''));
  const albums = new Map(), singles = new Map();
  let first = y || 9999;
  for (const rec of res.recordings || []) {
    if (rec.score < 80 || loose(rec.title) !== want) continue;
    if (!(rec['artist-credit'] || []).some(c => artistLike(artist, c.name) || artistLike(artist, c.artist?.name || ''))) continue;
    if (/\b(live|demo|remix|acoustic|instrumental)\b/i.test(rec.disambiguation || '') && !/remix/i.test(title)) continue;
    for (const r of rec.releases || []) {
      const rg = r['release-group'] || {}, d = r.date || '';
      if (!d || (r.status && r.status !== 'Official')) continue;
      const types = rg['secondary-types'] || [];
      const into = rg['primary-type'] === 'Album' && types.every(t => t === 'Soundtrack') ? albums
        : ['Single', 'EP'].includes(rg['primary-type']) && !types.length ? singles : null;
      if (!into) continue;
      first = Math.min(first, year(d));
      const prev = into.get(rg.id);
      if (!prev || d < prev.date) into.set(rg.id, { id: rg.id, title: rg.title.replace(/^\[(.+)\]$/, '$1'), date: d, single: into === singles });
    }
  }
  const earliest = m => [...m.values()].sort((a, b) => a.date.localeCompare(b.date))[0];
  const album = earliest(albums), single = earliest(singles);
  // Releases MusicBrainz only knows from years later (a 78 from 1939) are reissues: skip them.
  const fits = r => r && (!y || year(r.date) <= y + 3);
  const order = album && year(album.date) <= first + 1 ? [album, single] : [single, album];
  return order.filter(fits);
}

// The earliest release in the artist's own Deezer catalogue that has the song.
async function fromCatalogue({ artist, title }) {
  const found = (await api(`/search/artist?q=${encodeURIComponent(mainArtist(artist))}&limit=5`)).data || [];
  const art = found.find(a => akey(a.name) === akey(mainArtist(artist))) || found.find(a => artistLike(artist, a.name));
  if (!art) return null;
  const list = ((await api(`/artist/${art.id}/albums?limit=100`)).data || [])
    .filter(x => ['album', 'single', 'ep'].includes(x.record_type) && !COMPILATION.test(x.title) && (NOT_ORIGINAL.test(title) || !NOT_ORIGINAL.test(x.title)))
    .sort((a, b) => (a.release_date || '9999').localeCompare(b.release_date || '9999'));
  let album = null, single = null, comp = null;
  for (const x of list.slice(0, 60)) {
    const t = await songOn(x.id, title);
    if (!t) continue;
    // Live albums are other recordings; a compilation only lends the song itself.
    const types = await rgTypes(x.title, artist);
    if (types.includes('Live')) continue;
    if (types.includes('Compilation')) { comp ||= { x, t }; continue; }
    if (x.record_type === 'album') { album = x; break; }
    single ||= x;
  }
  const pick = album && (!single || year(album.release_date) <= year(single.release_date) + 1) ? album : single || album;
  if (pick) return await api(`/album/${pick.id}`);
  return comp ? { ...(await api(`/album/${comp.x.id}`)), onlyTrack: comp.t.id } : null;
}

// A Deezer track for a song, by the artist, for albums built from MusicBrainz and last resorts.
async function findDeezerTrack({ artist, title }) {
  const name = mainArtist(artist);
  for (const q of [`artist:"${name}" track:"${title}"`, `${name} ${title}`]) {
    let found = [];
    try { found = (await api(`/search/track?q=${encodeURIComponent(q)}&limit=50`)).data || []; } catch { }
    found = found.filter(t => t.readable !== false && artistLike(artist, t.artist?.name || '') && songMatch(t, title));
    found = /remix/i.test(title) ? found.filter(t => /remix/i.test(t.title)) : found.filter(t => !extra(t));
    const bad = t => COMPILATION.test(t.album.title) + (!NOT_ORIGINAL.test(title) && NOT_ORIGINAL.test(t.album.title)) * 2;
    if (found.length) return found.sort((a, b) => bad(a) - bad(b) || (b.rank || 0) - (a.rank || 0))[0];
  }
  return null;
}

// An album Deezer does not have, built from MusicBrainz's tracklist with each song found on Deezer.
// Songs Deezer does not have are kept without Deezer data: no preview, link or play count.
async function mbAlbum(e, rg = null) {
  rg ||= await releaseGroup({ title: e.title, artist: mainArtist(e.artist), year: e.year });
  if (!rg) return null;
  const list = await releaseTrackList(rg);
  if (!list.length) return null;
  const short = rg.id.slice(0, 8), tracks = [];
  const various = /various artists/i.test(e.artist);
  for (const [i, t] of list.entries()) {
    const who = (various || e.soundtrack) && t.artist ? t.artist : e.artist;
    const hit = await findDeezerTrack({ artist: who, title: t.title });
    tracks.push(hit || { id: `${short}${i + 1}`, mbOnly: true, readable: true, title: t.title, title_short: t.title, duration: t.length, rank: 0, link: null, explicit_lyrics: false, artist: { name: mainArtist(who) } });
  }
  const dz = tracks.filter(t => !t.mbOnly);
  const head = dz.find(t => artistLike(e.artist, t.artist?.name || '')) || dz[0];
  return {
    id: 'v' + short, mbBuilt: true, title: rg.title, record_type: 'compile', release_date: rg['first-release-date'] || String(e.year),
    // With nothing on Deezer, the artist is known by name only.
    artist: various ? { id: VARIOUS, name: 'Various Artists' } : head && artistLike(e.artist, head.artist.name) ? { id: head.artist.id, name: head.artist.name } : { id: 'mb:' + mainArtist(e.artist), name: mainArtist(e.artist) },
    genre_id: -1, nb_tracks: list.length, fans: 0, label: '',
    md5_image: head ? head.md5_image || head.album?.md5_image : null, cover_medium: head?.album?.cover_medium,
    link: dz.length ? `https://www.deezer.com/search/${encodeURIComponent(`${mainArtist(e.artist)} ${rg.title}`)}` : null,
    duration: tracks.reduce((n, t) => n + (t.duration || 0), 0), tracks: { data: tracks }, rg,
  };
}

// A list entry Deezer does not have at all, named by its MusicBrainz release group (mbid): built
// from MusicBrainz, with songs Deezer has getting their previews and the rest shown without one.
async function mbRelease(e) {
  if (!e.mbid) return null;
  try { return await mbAlbum(e, await mb(`release-group/${e.mbid}?fmt=json`)); }
  catch (err) { console.warn(`  ! MusicBrainz ${e.title}: ${err.message}`); return null; }
}

// Apple's iTunes Search API (free, no key) for releases Deezer does not have at all: a list
// entry's apple is the album's collectionId. Its songs keep Apple's previews and links.
async function itunes(query) {
  const file = path.join(CACHE, 'itunes-' + createHash('sha1').update(query).digest('hex') + '.json');
  if (await exists(file)) return JSON.parse(await readFile(file, 'utf8'));
  const res = await fetch('https://itunes.apple.com/' + query);
  if (!res.ok) throw new Error(`iTunes ${res.status}`);
  const json = await res.json();
  await writeFile(file, JSON.stringify(json));
  return json;
}
async function appleAlbum(e) {
  try {
    const { results } = await itunes(`lookup?id=${e.apple}&entity=song`);
    const col = results.find(r => r.wrapperType === 'collection');
    const songs = results.filter(r => r.kind === 'song').sort((a, b) => a.discNumber - b.discNumber || a.trackNumber - b.trackNumber);
    if (!col || !songs.length) return null;
    // The same artist as their Deezer albums when Deezer knows them, else known by name only.
    const found = (await api(`/search/artist?q=${encodeURIComponent(e.artist)}&limit=5`)).data.find(a => norm(a.name) === norm(e.artist));
    return {
      id: 'p' + col.collectionId, mbBuilt: true, title: col.collectionName.replace(/ - (Single|EP)$/, ''), record_type: 'compile',
      release_date: col.releaseDate.slice(0, 10), artist: found ? { id: found.id, name: found.name } : { id: 'mb:' + e.artist, name: e.artist },
      genre_id: -1, nb_tracks: col.trackCount, fans: 0, label: '', md5_image: 'ap' + col.collectionId,
      cover_medium: col.artworkUrl100?.replace(/\/100x100bb\./, '/250x250bb.'), link: col.collectionViewUrl.replace(/\?uo=4$/, ''),
      duration: Math.round(songs.reduce((n, t) => n + (t.trackTimeMillis || 0), 0) / 1000),
      tracks: { data: songs.map(t => ({ id: t.trackId, apple: true, readable: true, title: t.trackName, title_short: t.trackName,
        duration: Math.round((t.trackTimeMillis || 0) / 1000), rank: 0, link: t.trackViewUrl.replace(/&uo=4$/, ''),
        explicit_lyrics: t.trackExplicitness === 'explicit', disk_number: t.discNumber, artist: { name: t.artistName } })) },
    };
  } catch (err) { console.warn(`  ! Apple ${e.title}: ${err.message}`); return null; }
}

// Looks up both lists on Deezer. Returns, per Deezer artist id, the albums to include and the
// listed songs to mark, plus a report of anything not found.
async function resolveLists() {
  const albumsList = JSON.parse(await readFile(path.join(LISTS, 'rs-500-albums.json'), 'utf8'));
  const songsList = JSON.parse(await readFile(path.join(LISTS, 'rs-500-songs.json'), 'utf8'));
  const fix = JSON.parse(await readFile(path.join(LISTS, 'overrides.json'), 'utf8'));
  // Best-selling albums: the album card is at least Diamond (30 million or more) or Platinum.
  const sales = JSON.parse(await readFile(path.join(LISTS, 'best-selling.json'), 'utf8'));
  const salesList = [...sales.diamond.map(e => ({ ...e, floor: 4 })), ...sales.platinum.map(e => ({ ...e, floor: 3 }))];
  // Names the lists use that Deezer has under another name ("Cat Stevens", "Dixie Chicks").
  for (const e of [...albumsList, ...songsList]) { const to = fix.artists[mainArtist(e.artist)]; if (to) e.artist = e.artist.replace(mainArtist(e.artist), to); }
  const byArtist = new Map(); // deezer artist id -> { dzName, albums: Map(albumId -> info), songs: [] }
  const missing = [];
  // One album per record and artist: a second edition of the same title points at the first.
  const add = (dz, entry) => {
    const aid = dz.artist?.id;
    if (!byArtist.has(aid)) byArtist.set(aid, { dzName: dz.artist.name, albums: new Map(), songs: [] });
    const r = byArtist.get(aid);
    // An album from Apple is its own record even when a Deezer one has its title (Dragged Away and its remix).
    const fromApple = k => /^p\d/.test(String(k));
    const same = fromApple(dz.id) ? null : [...r.albums].find(([k, i]) => !fromApple(k) && tkey(i.dzTitle) === tkey(dz.title));
    if (entry.soundtrack) r.soundtrack = true;
    if (entry.curated) r.curated = true;
    if (same) {
      same[1].floor = Math.max(same[1].floor || 0, entry.floor || 0);
      if (entry.rs) same[1].rs = Math.min(same[1].rs || 999, entry.rs);
      if (entry.sold) same[1].sold = Math.max(same[1].sold || 0, entry.sold);
      if (entry.aoty) same[1].aoty = entry.aoty;
      if (entry.mercury) same[1].mercury = entry.mercury;
      if (entry.soundtrack) Object.assign(same[1], { soundtrack: true, set: entry.set, title: entry.title });
      if (entry.curated) Object.assign(same[1], { curated: true, set: entry.set, title: entry.title });
      return { r, id: same[0] };
    }
    r.albums.set(dz.id, { year: entry.year, title: entry.title, artist: entry.artist, dzTitle: dz.title, onlyTrack: entry.onlyTrack, songTitle: entry.songTitle, skipTracks: entry.skipTracks, mbid: entry.mbid, built: dz.mbBuilt ? dz : undefined, floor: entry.floor,
      soundtrack: entry.soundtrack, curated: entry.curated, live: entry.live, set: entry.set, rs: entry.rs, sold: entry.sold, aoty: entry.aoty, mercury: entry.mercury, award: entry.award });
    return { r, id: dz.id };
  };
  console.log('Finding the 500 greatest albums on Deezer…');
  for (const e of albumsList) {
    const f = fix.albums[e.rank];
    const a = f?.deezer ? await api(`/album/${f.deezer}`) : f?.mbid ? await mbRelease({ ...e, mbid: f.mbid }) : f?.musicbrainz ? await mbAlbum(e) : await findDeezerAlbum(e) || await mbAlbum(e);
    if (a) add(a, { ...e, rs: e.rank }); else missing.push(`album ${e.rank}: ${e.artist} – ${e.title}`);
  }
  console.log('Finding the best-selling albums…');
  for (const e of salesList) {
    const a = e.deezer ? await api(`/album/${e.deezer}`) : await findDeezerAlbum(e) || await mbAlbum(e);
    if (a) add(a, { ...e, sold: e.floor }); else missing.push(`best-selling: ${e.artist} – ${e.title}`);
  }
  // Grammy Album of the Year winners: at least Platinum.
  const grammy = JSON.parse(await readFile(path.join(LISTS, 'grammy-aoty.json'), 'utf8')).albums;
  console.log('Finding the Grammy Albums of the Year…');
  for (const e of grammy) {
    const a = e.deezer ? await api(`/album/${e.deezer}`) : await findDeezerAlbum(e) || await mbAlbum(e);
    if (a) add(a, { ...e, floor: 3, aoty: e.grammy }); else missing.push(`grammy ${e.grammy}: ${e.artist} – ${e.title}`);
  }
  // Mercury Prize winners: at least Gold.
  const mercury = JSON.parse(await readFile(path.join(LISTS, 'mercury.json'), 'utf8')).albums;
  console.log('Finding the Mercury Prize winners…');
  for (const e of mercury) {
    const a = e.deezer ? await api(`/album/${e.deezer}`) : await findDeezerAlbum(e) || await mbAlbum(e);
    if (a) add(a, { ...e, floor: 2, mercury: e.prize }); else missing.push(`mercury ${e.prize}: ${e.artist} – ${e.title}`);
  }
  // Film, TV, musical and game soundtracks: in Soundtracks and the set their music belongs to.
  const osts = [...JSON.parse(await readFile(path.join(LISTS, 'soundtracks.json'), 'utf8')).albums,
    ...JSON.parse(await readFile(path.join(LISTS, 'anime.json'), 'utf8')).albums,
    ...JSON.parse(await readFile(path.join(LISTS, 'games.json'), 'utf8')).albums,
    ...JSON.parse(await readFile(path.join(LISTS, 'musicals.json'), 'utf8')).albums];
  console.log('Finding the soundtracks…');
  for (const e of osts) {
    const a = e.deezer ? await api(`/album/${e.deezer}`) : e.mbid ? await mbRelease({ ...e, soundtrack: true }) : await findDeezerAlbum(e);
    if (a) add(a, { ...e, soundtrack: true }); else missing.push(`soundtrack: ${e.artist} – ${e.title}`);
  }
  // Christmas and holiday albums and singles, and classical recordings: each keeps its artist and
  // goes in its list's set (Holiday, Classical).
  const holiday = JSON.parse(await readFile(path.join(LISTS, 'holiday.json'), 'utf8'));
  const classical = JSON.parse(await readFile(path.join(LISTS, 'classical.json'), 'utf8'));
  const requests = JSON.parse(await readFile(path.join(LISTS, 'requests.json'), 'utf8'));
  console.log('Finding the holiday and classical albums…');
  for (const e of [...holiday.albums, ...classical.albums, ...requests.albums]) {
    const a = e.deezer ? await api(`/album/${e.deezer}`) : e.apple ? await appleAlbum(e) : await mbRelease(e);
    if (a?.id) add(a, { ...e, curated: true }); else missing.push(`${e.set}: ${e.artist} – ${e.title}`);
  }
  // The albums some tagged songs are on, in their own genre sets (Fragile has JoJo's Roundabout,
  // If I Should Fall from Grace with God has Fairytale of New York).
  for (const e of [...JSON.parse(await readFile(path.join(LISTS, 'anime.json'), 'utf8')).songs || [],
    ...JSON.parse(await readFile(path.join(LISTS, 'games.json'), 'utf8')).songs || [], ...holiday.songs || []]) {
    if (!e.album) continue;
    const a = await api(`/album/${e.album}`);
    if (!a?.id) { missing.push(`tagged song's album: ${e.artist} – ${e.title}`); continue; }
    // The song stays on the album even as a bonus track (Warriors is only on the deluxe Smoke + Mirrors).
    const { r, id } = add(a, { artist: e.artist, title: cleanTitle(a.title), year: e.year });
    r.songs.push({ album: id, title: e.title, artist: e.artist, tagged: true });
  }
  console.log('Finding the 500 greatest songs and their albums…');
  const findSong = async (e, f) => {
    let a = f?.deezer ? await api(`/album/${f.deezer}`) : null, entry = { ...e };
    // 1. A listed album by the same artist that has the song.
    for (const [aid, r] of byArtist) {
      if (a || aid === VARIOUS || !artistLike(e.artist, r.dzName)) continue;
      for (const [id, i] of r.albums) {
        if (i.built ? i.built.tracks.data.some(t => songMatch(t, e.title)) : typeof id === 'number' && await hasSong(id, e.title)) { a = i.built || await api(`/album/${id}`); break; }
      }
    }
    // 2. The album or single MusicBrainz says it first came out on.
    if (!a) for (const rel of await originalReleases(e)) {
      a = await findDeezerAlbum({ artist: e.artist, title: rel.title }, rel.single ? ['single', 'ep', 'album'] : ['album', 'ep']);
      if (a && !(await hasSong(a.id, e.title))) a = null;
      if (a) { entry = { ...e, year: year(rel.date), title: rel.title }; break; }
    }
    // 3. The earliest release in the artist's Deezer catalogue that has it.
    if (!a) {
      a = await fromCatalogue(e);
      // A whole album found this way keeps its own year, not the song's (Past Masters for Hey Jude).
      if (a?.onlyTrack) entry.onlyTrack = a.onlyTrack; else if (a) delete entry.year;
    }
    // 4. The song on its own, as its single.
    if (!a) {
      const track = await findDeezerTrack(e);
      if (track && (NOT_ORIGINAL.test(e.title) || !NOT_ORIGINAL.test(track.album.title))) {
        const full = await api(`/album/${track.album.id}`);
        if (artistLike(e.artist, full.artist?.name || '')) { a = full; entry.onlyTrack = track.id; }
      }
    }
    // 5. Not on Deezer: its original release, from MusicBrainz.
    if (!a) for (const rel of await originalReleases(e)) {
      a = await mbAlbum(e, { id: rel.id, title: rel.title, 'first-release-date': rel.date });
      if (a && !a.tracks.data.some(t => songMatch(t, e.title))) a = null;
      if (a) { entry = { ...e, year: year(rel.date), title: rel.title }; break; }
    }
    return a ? { a, entry } : null;
  };
  for (const e0 of songsList) {
    const f = fix.songs[e0.rank], e = f?.title ? { ...e0, title: f.title } : e0;
    const got = await findSong(e, f);
    if (!got) { missing.push(`song ${e.rank}: ${e.artist} – ${e.title}`); continue; }
    const { r, id } = add(got.a, got.entry);
    r.songs.push({ album: id, title: f?.title || e.title, artist: e.artist, rank: e0.rank });
  }
  // Award-winning songs, found the same way: Grammy Records of the Year, Oscar-winning songs and
  // Eurovision winners. An Oscar song lists who sang it in the film first, then famous recordings.
  const awards = [
    ['roty', 'grammy-roty.json', e => ({ ...e, year: e.grammy - 1, tag: e.grammy })],
    ['oscar', 'oscar-song.json', e => ({ ...e, tag: e.year })],
    ['esc', 'eurovision.json', e => ({ ...e, tag: e.year })],
  ];
  for (const [key, file, shape] of awards) {
    const list = JSON.parse(await readFile(path.join(LISTS, file), 'utf8')).songs.map(shape);
    console.log(`Finding the ${key} songs…`);
    let found = 0;
    for (const e of list) {
      for (const who of e.artists || [e.artist]) {
        const artist = fix.artists[mainArtist(who)] ? who.replace(mainArtist(who), fix.artists[mainArtist(who)]) : who;
        const got = await findSong({ artist, title: e.title, year: e.year }, e.deezer ? { deezer: e.deezer } : undefined).catch(() => null);
        if (!got) continue;
        const { r, id } = add(got.a, { ...got.entry, award: key });
        r.songs.push({ album: id, title: e.title, artist, award: [key, e.tag] });
        found++; break;
      }
    }
    console.log(`  ${found} of ${list.length} found`);
  }
  console.log(`  ${missing.length} not found on Deezer`);
  return { byArtist, missing };
}

async function main() {
  await mkdir(CACHE, { recursive: true });
  await mkdir(path.join(OUT, 'data'), { recursive: true });
  await mkdir(path.join(OUT, 'covers'), { recursive: true });
  const seen = new Set();
  const albums = [], songs = [];
  const lists = await resolveLists();
  // Hand each set artist the listed albums Deezer files under them. Two set artists can share a
  // Deezer page (Jimi Hendrix): the list's artist name decides.
  const claimed = new Set(), listedFor = new Map();
  for (const set of SETS) for (const name of set.artists) {
    const id = (await dzArtist(name))?.id;
    const ids = [id, ...await Promise.all((ALSO[name] || []).map(async n => (await dzArtist(n))?.id))].filter(x => lists.byArtist.has(x));
    if (!ids.length) continue;
    ids.forEach(x => claimed.add(x));
    const parts = ids.map(x => lists.byArtist.get(x));
    const r = parts.length === 1 ? parts[0] : { dzName: parts[0].dzName, albums: new Map(parts.flatMap(p => [...p.albums])), songs: parts.flatMap(p => p.songs) };
    const credited = i => akey(mainArtist(i.artist)) === akey(name)
      || (!(name in SHARED) && !Object.keys(SHARED).some(k => akey(mainArtist(i.artist)) === akey(k)));
    const mine = shared(name) ? { albums: new Map([...r.albums].filter(([, i]) => credited(i))), songs: r.songs } : r;
    listedFor.set(name, mine);
  }
  const run = async (name, set, opts) => {
    try {
      const got = await artistCards(name, set, seen, opts);
      console.log(`  ${name}: ${got.albums.length} albums, ${got.songs.length} songs`);
      albums.push(...got.albums); songs.push(...got.songs);
    } catch (e) { console.warn(`  ! ${name}: ${e.message}`); }
  };
  for (const set of SETS) {
    console.log(`${set.name}`);
    for (const name of set.artists) await run(name, set, { listed: listedFor.get(name) });
  }
  // Artists the lists bring in: their listed albums, topped up to three with their most popular
  // (their whole discography in the FULL_SETS). Not for an artist whose listed albums are all
  // soundtracks or curated (holiday, classical) albums.
  console.log('Artists from the lists');
  const { artistSets = {} } = JSON.parse(await readFile(path.join(LISTS, 'overrides.json'), 'utf8'));
  for (const [id, r] of lists.byArtist) {
    if (claimed.has(id)) continue;
    // The set comes from Deezer's genre for the album, or MusicBrainz's tags when Deezer does not have it.
    const [firstId, info0] = [...r.albums][0];
    let genre = null;
    if (!info0.built) genre = (await api(`/album/${firstId}`)).genre_id;
    else if (!String(id).startsWith('mb:')) genre = ((await api(`/artist/${id}/albums?limit=5`)).data || [])[0]?.genre_id;
    const set = SETS.find(x => x.key === (artistSets[r.dzName] || GENRE_SET[genre] || tagSet(info0.built?.rg?.tags) || 'pop'));
    // An artist only here for an award-winning song keeps to three albums even in a full set.
    const awardOnly = r.songs.length && r.songs.every(x => x.award) && [...r.albums.values()].every(i => !i.rs && !i.sold && !i.aoty && !i.mercury);
    const own = [...r.albums.values()].filter(x => !x.award);
    await run(id === VARIOUS ? 'Various Artists' : r.dzName, set, { listed: r, dzId: id, fill: own.length && own.every(x => x.soundtrack || x.curated) ? 0 : fullFor(set.key) && !awardOnly ? Infinity : Math.max(0, 3 - r.albums.size), full: !awardOnly });
  }
  // Albums whose set differs from the rest of their artist's (Various Artists covers 8 Mile and
  // The Indestructible Beat of Soweto).
  const { albumSets = {} } = JSON.parse(await readFile(path.join(LISTS, 'overrides.json'), 'utf8'));
  for (const [id, key] of Object.entries(albumSets)) if (id[0] !== '_') {
    const a = albums.find(x => x.id === 'a' + id);
    if (!a) { console.log(`  albumSets: album ${id} not in the game`); continue; }
    a.set = key;
    for (const s of songs) if (s.album === a.id) s.set = key;
  }
  // The same record under two artist names (The Wailers' Catch a Fire, and Bob Marley & The
  // Wailers' deluxe edition of it): keep the listed one.
  const nameWords = n => new Set(n.toLowerCase().split(/[^a-z0-9]+/).filter(w => w && !['the', 'and'].includes(w)));
  const overlap = (x, y) => { const [p, q] = [nameWords(x), nameWords(y)].sort((m, n) => m.size - n.size); return p.size > 0 && [...p].every(w => q.has(w)); };
  const twins = new Set();
  for (const keep of albums.filter(a => a.listed)) for (const a of albums) {
    if (!a.listed && a.artist !== keep.artist && tkey(a.title) === tkey(keep.title) && overlap(a.artist, keep.artist)) { twins.add(a.id); console.log(`  ${a.artist} – ${a.title} is ${keep.artist}'s listed album; left out`); }
  }
  if (twins.size) {
    keepOnly(albums, a => !twins.has(a.id));
    keepOnly(songs, s => !twins.has(s.album));
  }
  // Dubbed editions of a soundtrack (Toy Story 4 in Portuguese, Polish, Vietnamese…) go when the
  // artist has the original album of the same name; an original in another language stays.
  const LANGS = 'japanese|korean|vietnamese|thai|chinese|mandarin|cantonese|taiwanese|hindi|tamil|telugu|german|deutsche[rn]?|french|fran[cç]aise?|italian|italiano|spanish|espa[ñn]ol|castellano|castilian|latin american|latino|portuguese|portugu[eê]s|brasil(eir[ao])?|brazilian|polish|dutch|nederlandse?|flemish|danish|dansk|swedish|svensk|norwegian|norsk|finnish|suomi|russian|ukrainian|czech|hungarian|greek|romanian|turkish|hebrew|arabic|indonesian|malay|filipino';
  const DUB = new RegExp(`(?<![\\p{L}])(trilha sonora|banda sonora|colonna sonora|bande originale|ścieżka dźwiękowa|filmmusik|film-?soundtrack|originalsoundtrack|originele soundtrack|soundtrack z filmu|dubbed|doblaje|japan release|(${LANGS})\\b[^)\\]]*\\b(soundtrack|version|versi[oó]n|release|cast))\\b|\\b(en|em|auf|in) (${LANGS})\\b`, 'iu');
  const ENGLISH = /\b(soundtrack|motion picture|music from|original score|cast recording)\b/i;
  const titleBase = t => t.toLowerCase().split(/\s*[([]|\s+[-–—]\s+/)[0].trim();
  const extra = t => (t.match(/[([]([^)\]]*)[)\]]/g) || []).join(' ');
  const dubs = new Set();
  const byArtistTitle = new Map();
  for (const a of albums) { const k = a.artist + '\u0000' + titleBase(a.title); if (!byArtistTitle.has(k)) byArtistTitle.set(k, []); byArtistTitle.get(k).push(a); }
  for (const group of byArtistTitle.values()) {
    if (group.length < 2) continue;
    const isDub = a => !a.listed && DUB.test(extra(a.title));
    if (!group.some(a => !isDub(a) && ENGLISH.test(a.title))) continue;
    for (const a of group) if (isDub(a)) { dubs.add(a.id); console.log(`  ${a.artist} – ${a.title}: a dubbed edition; left out`); }
  }
  if (dubs.size) {
    keepOnly(albums, a => !dubs.has(a.id));
    keepOnly(songs, s => !dubs.has(s.album));
  }
  console.log('Matching albums to MusicBrainz…');
  const byId = new Map(albums.map(a => [a.id, a]));
  const songById = new Map(songs.map(s => [s.id, s]));
  const dropped = new Set();
  // A song from the 500 greatest songs list stays on its album even when the original edition
  // did not have it (Super Bass came out on the deluxe Pink Friday).
  const sameSong = (got, want) => { const g = norm(got), w = norm(want);
    return songKey(got) === songKey(want) || loose(got) === loose(want) || songKey(noArticle(got)) === songKey(noArticle(want))
      || (w.length >= 4 && (g.startsWith(w) || g.endsWith(w))); };
  const listedOn = new Map();
  for (const [, r] of lists.byArtist) for (const x of r.songs) listedOn.set('a' + x.album, [...(listedOn.get('a' + x.album) || []), x.title]);
  const isListed = (a, s) => (listedOn.get(a.id) || []).some(t => sameSong(s.title, t));
  let matched = 0, done = 0, retitled = 0, ordered = 0, refilled = 0;
  for (const a of albums) {
    a.report = { dzTitle: a.title, dzYear: a.year, dzTracks: a.dzTracks, songs: a.songs.length };
    try {
      let rg = a.rg;
      if (rg) {
        let tracks = [...await releaseTracks(rg)];
        // When the usual edition has few of Deezer's songs, try the album's other editions.
        const mineTitles = a.songs.map(id => songById.get(id).title);
        const fit = list => mineTitles.filter(t => list.some(x => songKey(x) === songKey(t) || partKey(x) === partKey(t) || loose(x) === loose(t))).length;
        if (tracks.length && fit(tracks) < Math.min(mineTitles.length, tracks.length) * 0.85) {
          for (const alt of await otherTracklists(a, rg)) if (fit(alt.tracks) > fit(tracks)) [tracks, rg] = [alt.tracks, alt.rg];
          if (rg !== a.rg) { a.report.otherEdition = true; a.rg = rg; }
        }
        matched++;
        a.mbid = rg.id;
        if (strict(rg.title).replace(/[^a-z0-9]/g, '') === strict(a.title).replace(/[^a-z0-9]/g, '')) a.title = rg.title;
        const y = year(rg['first-release-date']);
        if (y && y > 1900) a.year = y;
        // Keep the songs that are on the original release, in its order and with its titles.
        // Skip this when few titles match (for example a tracklist in another script).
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
        const byKey = new Map(), byPart = new Map(), byLoose = new Map(), byBare = new Map();
        tracks.forEach((t, i) => {
          if (!byKey.has(songKey(t))) byKey.set(songKey(t), i);
          if (!byBare.has(songKey(noArticle(t)))) byBare.set(songKey(noArticle(t)), i);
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
          // Deezer can drop a leading article (House Of The Rising Sun).
          if (i === undefined || used.has(i)) i = byBare.get(songKey(noArticle(s.title)));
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
            else if (isListed(a, s)) { s.track = Math.max(tracks.length, ...hits.map(h => h.track)) + 1; a.tracks = s.track; hits.push(s); }
            else dropped.add(s.id);
          }
          // Gaps in the tracklist that a song held in reserve fills (one the artist's earlier
          // album only had as a bonus track).
          for (const [i, t] of tracks.entries()) {
            if (used.has(i)) continue;
            const k = (a.spare || []).findIndex(x => songKey(x.title) === songKey(t) || partKey(x.title) === partKey(t) || loose(x.title) === loose(t));
            if (k < 0) continue;
            const [s] = a.spare.splice(k, 1);
            if (!(OTHER_SCRIPT.test(t) && !OTHER_SCRIPT.test(s.title))) s.title = t;
            s.track = i + 1; used.add(i); hits.push(s); songs.push(s); songById.set(s.id, s); refilled++;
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
  console.log(`  matched ${matched} of ${albums.length} albums; ${ordered} use the original tracklist, ${retitled} song titles updated, ${dropped.size} bonus or alternate tracks left out, ${refilled} gaps filled`);
  if (dropped.size) keepOnly(songs, s => !dropped.has(s.id));
  // Albums without the original tracklist are numbered in Deezer's order, without the gaps that
  // tracks left out leave (Titanic lists each piece twice).
  for (const a of albums) if (!a.report?.ordered) {
    a.songs.map(id => songById.get(id)).filter(Boolean).sort((x, y) => x.track - y.track).forEach((s, i) => { s.track = i + 1; });
    a.tracks = a.songs.length;
  }
  // Years set by hand where neither Deezer nor MusicBrainz has the first release (Past Masters).
  const { years = {}, credits = {}, albumTitles = {} } = JSON.parse(await readFile(path.join(LISTS, 'overrides.json'), 'utf8'));
  for (const [id, y] of Object.entries(years)) if (byId.has('a' + id)) byId.get('a' + id).year = y;
  // Titles set by hand, such as a box set Deezer lists under its reissue name.
  for (const [id, t] of Object.entries(albumTitles)) if (byId.has('a' + id)) byId.get('a' + id).title = t;
  // Credits set by hand: Deezer credits some soundtrack songs to the characters, not the actors.
  for (const [id, c] of Object.entries(credits)) if (id[0] !== "_") { const s = songById.get(id); if (s) Object.assign(s, c); else console.log(`  credit for ${id}: song not in the game`); }
  for (const s of songs) { const a = byId.get(s.album); Object.assign(s, { year: a.year, albumTitle: a.title }); }

  // Songs from the 500 greatest songs list: Diamond and always foil.
  const unmarked = [];
  for (const [, r] of lists.byArtist) for (const x of r.songs) {
    if (x.tagged) continue;
    const home = byId.get('a' + x.album), k = norm(x.title);
    const same = s => norm(s.title) === k || songKey(s.title) === songKey(x.title) || loose(s.title) === loose(x.title);
    const pool = songs.filter(s => s.album === 'a' + x.album);
    let hit = pool.find(s => norm(s.title) === k) || pool.find(same) || pool.find(s => sameSong(s.title, x.title)) || (pool.length === 1 ? pool[0] : null);
    // The song can sit on another album of the same artist.
    if (!hit && x.award) {
      // An award song whose album wasn't needed: the studio version on the artist's earliest album.
      const yr = s => byId.get(s.album)?.year || 9999;
      hit = songs.filter(s => (artistLike(x.artist, s.artist) || artistLike(r.dzName, s.artist)) && (same(s) || sameSong(s.title, x.title))).sort((p, q) => !!byId.get(p.album)?.live - !!byId.get(q.album)?.live || yr(p) - yr(q))[0];
    }
    if (!hit) hit = songs.find(s => (home ? byId.get(s.album)?.artist === home.artist : artistLike(x.artist, s.artist)) && same(s));
    if (hit && x.award) hit[x.award[0]] = Math.min(hit[x.award[0]] || 9999, x.award[1]);
    else if (hit) hit.star = Math.min(hit.star || 999, x.rank); else unmarked.push(`${x.title} (${home ? `${home.artist} – ${home.title}` : 'album ' + x.album + ' not in the game'})`);
  }
  console.log(`  ${songs.filter(s => s.star).length} listed songs marked; not found: ${unmarked.length}`);
  // Box sets and compilations keep only the songs no other album of the artist has (The Supremes'
  // box set repeats Anthology, which Deezer credits to Diana Ross & The Supremes). A listed song
  // moves to the other copy. remove: the album goes altogether (instrumentals, commentary, an
  // edition another album holds in full). An album with nothing left goes too.
  const { trimRepeats = {} } = JSON.parse(await readFile(path.join(LISTS, 'overrides.json'), 'utf8'));
  const nameSet = n => new Set(n.toLowerCase().split(/[^a-z0-9]+/).filter(w => w && !['the', 'and'].includes(w)));
  const kin = (x, y) => { const [p, q] = [nameSet(x), nameSet(y)].sort((m, n) => m.size - n.size); return p.size > 0 && [...p].every(w => q.has(w)); };
  const goneAlbums = new Set();
  for (const [id, extra] of Object.entries(trimRepeats)) if (id[0] !== '_') {
    const box = byId.get('a' + id);
    if (!box) { console.log(`  trim: album ${id} not in the game`); continue; }
    const others = songs.filter(s => s.album !== box.id && !goneAlbums.has(s.album) && kin(box.artist, byId.get(s.album).artist));
    const gone = new Set(extra.remove ? box.songs : extra.drop || []);
    for (const sid of box.songs) {
      const s = songById.get(sid), twin = others.find(o => norm(o.title) === norm(s.title) || songKey(o.title) === songKey(s.title) || loose(o.title) === loose(s.title));
      if (!twin && !gone.has(sid)) continue;
      const tags = ['star', 'roty', 'oscar', 'esc'].filter(k => s[k]);
      if (tags.length && twin) for (const k of tags) twin[k] = s[k]; else if (tags.length) { gone.delete(sid); continue; }
      gone.add(sid);
    }
    box.songs = box.songs.filter(sid => !gone.has(sid));
    box.songs.map(sid => songById.get(sid)).sort((x, y) => x.track - y.track).forEach((s, i) => { s.track = i + 1; });
    box.tracks = box.songs.length;
    keepOnly(songs, s => !gone.has(s.id));
    if (!box.songs.length) goneAlbums.add(box.id);
    console.log(`  ${box.artist} – ${box.title}: ${gone.size} songs other albums have left out, ${box.songs.length ? box.songs.length + ' kept' : 'album left out'}`);
  }
  if (goneAlbums.size) { keepOnly(albums, a => !goneAlbums.has(a.id)); for (const id of goneAlbums) byId.delete(id); }
  // Big compilations (a 71-song box of Fats Domino's Imperial singles) keep their most-played songs,
  // in album order, and any song from the 500 greatest songs list.
  const { capCompilations = {} } = JSON.parse(await readFile(path.join(LISTS, 'overrides.json'), 'utf8'));
  for (const [id, cap] of Object.entries(capCompilations)) if (id[0] !== '_') {
    const box = byId.get('a' + id);
    if (!box) { console.log(`  cap: album ${id} not in the game`); continue; }
    const list = box.songs.map(sid => songById.get(sid));
    const keep = new Set(list.filter(x => x.star).map(x => x.id));
    for (const x of [...list].sort((m, n) => n.pop - m.pop)) if (keep.size < cap) keep.add(x.id);
    const gone = new Set(box.songs.filter(sid => !keep.has(sid)));
    box.songs = box.songs.filter(sid => keep.has(sid));
    box.songs.map(sid => songById.get(sid)).sort((x, y) => x.track - y.track).forEach((x, i) => { x.track = i + 1; });
    box.tracks = box.songs.length;
    keepOnly(songs, x => !gone.has(x.id));
    console.log(`  ${box.artist} – ${box.title}: capped at ${box.songs.length} songs (${gone.size} left out)`);
  }
  // Billboard Hot 100 No. 1 hits already in the game: at least Platinum, Diamond after 10 weeks at
  // No. 1. When an artist has the song on more than one album, the studio album that came out first gets it.
  const no1 = JSON.parse(await readFile(path.join(LISTS, 'billboard-no1.json'), 'utf8')).songs;
  // Songs by title, under each of the three ways two titles can match, so a chart entry finds its
  // songs without comparing it with every song in the game.
  const byTitle = new Map();
  const titleKeys = t => ['k' + songKey(t), 'l' + loose(t), 'n' + songKey(noArticle(t))];
  for (const s of songs) for (const k of titleKeys(s.title)) { let l = byTitle.get(k); if (!l) byTitle.set(k, l = []); l.push(s); }
  const titled = t => [...new Set(titleKeys(t).flatMap(k => byTitle.get(k) || []))];
  let no1Found = 0;
  for (const e of no1) {
    const hits = titled(e.title).filter(s => artistLike(e.artist, s.artist));
    if (!hits.length) continue;
    const yr = s => byId.get(s.album)?.year || 9999;
    const best = hits.sort((x, y) => !!byId.get(x.album)?.live - !!byId.get(y.album)?.live || Math.abs(yr(x) - e.year) - Math.abs(yr(y) - e.year))[0];
    best.no1 = Math.max(best.no1 || 0, e.weeks); no1Found++;
  }
  console.log(`  ${no1Found} of ${no1.length} Billboard No. 1 hits are in the game`);
  // UK No. 1 singles already in the game, the same way: at least Gold, Platinum after 5 weeks at No. 1.
  const ukNo1 = JSON.parse(await readFile(path.join(LISTS, 'uk-no1.json'), 'utf8')).songs;
  let ukFound = 0;
  for (const e of ukNo1) {
    const hits = titled(e.title).filter(s => artistLike(e.artist, s.artist));
    if (!hits.length) continue;
    const yr = s => byId.get(s.album)?.year || 9999;
    const best = hits.sort((x, y) => !!byId.get(x.album)?.live - !!byId.get(y.album)?.live || Math.abs(yr(x) - e.year) - Math.abs(yr(y) - e.year))[0];
    best.uk = Math.max(best.uk || 0, e.weeks || 1); ukFound++;
  }
  console.log(`  ${ukFound} of ${ukNo1.length} UK No. 1 singles are in the game`);
  await writeFile(path.join(CACHE, 'lists-report.json'), JSON.stringify({ notOnDeezer: lists.missing, unmarked }, null, 1));

  // Song rarity follows Deezer's play rank; album rarity follows fan count.
  score(songs, c => c.pop);
  score(albums, c => c.pop);
  // Deezer's plays lean European, so genres it has few listeners for (J-Pop, J-Rock, Desi, Gospel)
  // would get almost no Diamonds, and a crate's Diamond pull would be the same song every time.
  // Within each genre the same cuts give a floor: a song is never rarer overall than it is at home.
  const bySet = new Map();
  for (const s of songs) { const k = byId.get(s.album)?.set; if (k) bySet.set(k, [...(bySet.get(k) || []), s]); }
  for (const group of bySet.values()) {
    const order = [...group].sort((a, b) => a.pop - b.pop);
    order.forEach((s, i) => { s.rarity = Math.max(s.rarity, CUTS.filter(x => i / order.length >= x).length); });
  }
  for (const s of songs) if (s.star) Object.assign(s, { rarity: 4, foil: true });
  for (const s of songs) if (s.no1) s.rarity = Math.max(s.rarity, s.no1 >= 10 ? 4 : 3);
  // Award songs: a Grammy Record of the Year is at least Platinum, an Oscar or Eurovision winner Gold.
  for (const s of songs) {
    if (s.uk) s.rarity = Math.max(s.rarity, s.uk >= 5 ? 3 : 2);
    if (s.roty) s.rarity = Math.max(s.rarity, 3);
    if (s.oscar || s.esc) s.rarity = Math.max(s.rarity, 2);
  }
  // Songs from live albums are marked live.
  for (const s of songs) if (byId.get(s.album)?.live && !/\blive\b/i.test(s.title)) s.title += ' (Live)';
  // Albums with a floor (best-selling albums, Grammy winners, a soundtrack given one): at least that rarity.
  const floors = [];
  for (const [, r] of lists.byArtist) for (const [id, i] of r.albums) {
    const a = i.floor && byId.get('a' + id);
    if (a) { a.rarity = Math.max(a.rarity, i.floor); floors.push(a.title); } else if (i.floor) unmarked.push(`best-selling album ${i.artist} – ${i.title} not in the game`);
  }
  console.log(`  ${floors.length} albums raised to their floor`);
  await writeFile(path.join(CACHE, 'lists-report.json'), JSON.stringify({ notOnDeezer: lists.missing, unmarked }, null, 1));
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
    // Albums Deezer does not have and the Cover Art Archive lacks get no cover; the game draws a plain one.
    if (!got && a.cover) {
      const u = a.coverUrl && (a.coverUrl.includes(a.cover) || a.cover.startsWith('ap')) ? a.coverUrl : `https://cdn-images.dzcdn.net/images/cover/${a.cover}/250x250-000000-80-0-0.jpg`;
      try { await download(u, path.join(OUT, 'covers', a.cover + '.jpg')); } catch (e) { console.warn(`  ! cover ${a.cover}: ${e.message}`); }
    }
    if (!got && !a.cover) a.cover = null;
    if (a.cover) keep.add(a.cover + '.jpg');
    delete a.coverUrl; delete a.dzArtist; delete a.rg; delete a.spare; delete a.listed; if (!a.live) delete a.live; delete a.dzTracks;
  }
  // A side file for checking the matches by hand; the game does not use it.
  await writeFile(path.join(CACHE, 'albums-report.json'), JSON.stringify(outAlbums.map(a => ({
    id: a.id, artist: a.artist, title: a.title, year: a.year, mbid: a.mbid, cover: a.cover?.startsWith('mb-') ? 'caa' : a.cover ? 'deezer' : 'none', ...a.report,
    final: a.songs.length, titles: a.songs.map(id => songById.get(id)?.title),
  }))));
  for (const a of outAlbums) delete a.report;
  for (const s of outSongs) s.cover = byId.get(s.album).cover;
  console.log(`  ${original} original covers from the Cover Art Archive, ${outAlbums.length - original} from Deezer`);
  for (const f of await readdir(path.join(OUT, 'covers'))) if (!keep.has(f)) await unlink(path.join(OUT, 'covers', f));

  for (const a of outAlbums) for (const [key, who] of Object.entries(ALSO_IN)) if (a.set !== key && who.has(a.artist) && !(a.also || []).includes(key)) a.also = [...a.also || [], key];
  // Other Christmas albums stay in their own sets and are in Holiday too.
  for (const a of outAlbums) if (a.set !== 'holiday' && /\b(christmas|xmas|navidad)\b/i.test(a.title) && !(a.also || []).includes('holiday')) a.also = [...a.also || [], 'holiday'];
  // Tagged songs (anime and game themes, holiday songs) stay on their own albums in their own sets, and
  // are in the Anime, Video Games or Holiday set too. A theme's page names its show or game.
  for (const [file, key] of [['anime.json', 'anime'], ['games.json', 'games'], ['holiday.json', 'holiday']]) {
    for (const e of JSON.parse(await readFile(path.join(LISTS, file), 'utf8')).songs || []) {
      const hits = outSongs.filter(c => artistLike(e.artist, c.artist || byId.get(c.album).artist) && songMatch(c, e.title));
      if (!hits.length) console.log(`  Tagged song not found (${key}): ${e.artist} – ${e.title}`);
      for (const c of hits) {
        const also = c.also || byId.get(c.album).also || [];
        if (c.set !== key && !also.includes(key)) c.also = [...also, key];
        if (e.anime) c.anime = e.anime;
        if (e.game) c.game = e.game;
      }
    }
  }
  const data = {
    source: 'Deezer API, MusicBrainz, the Cover Art Archive and the iTunes Search API', built: new Date().toISOString().slice(0, 10),
    sets: SETS.map(({ key, name, color }) => {
      const inSet = c => c.set === key || (c.also || byId.get(c.album || c.id)?.also || []).includes(key);
      return { key, name, color, size: outSongs.filter(inSet).length, albums: outAlbums.filter(inSet).length };
    }),
    // Songs leave out what their album already says; game.js fills it back in at load.
    cards: outSongs.map(c => {
      const a = byId.get(c.album), o = { ...c };
      delete o.kind; delete o.star;
      if (c.star) o.rs = c.star; // Rolling Stone 500 songs rank
      if (o.link === `https://www.deezer.com/track/${o.dz || o.id.slice(1)}`) delete o.link;
      if (!o.explicit) delete o.explicit;
      if (!o.foil) delete o.foil;
      for (const [k, ak] of [['artist', 'artist'], ['set', 'set'], ['albumTitle', 'title'], ['cover', 'cover'], ['year', 'year']]) if (o[k] === a[ak]) delete o[k];
      return o;
    }),
    albums: outAlbums,
  };
  // Songs go in parts of up to 15,000, so no file passes the artifact's 32 MiB limit;
  // cards.json lists them and game.js loads them all.
  for (const f of await readdir(path.join(OUT, 'data'))) if (/^songs-\d+\.json$/.test(f)) await unlink(path.join(OUT, 'data', f));
  const cards = data.cards, PART = 15000;
  data.parts = [];
  for (let i = 0; i * PART < cards.length; i++) {
    data.parts.push(`data/songs-${i}.json`);
    await writeFile(path.join(OUT, 'data', `songs-${i}.json`), JSON.stringify(cards.slice(i * PART, (i + 1) * PART)));
  }
  delete data.cards;
  await writeFile(path.join(OUT, 'data', 'cards.json'), JSON.stringify(data));
  data.cards = cards;
  const count = r => outSongs.filter(c => c.rarity === r).length;
  console.log(`Done: ${outSongs.length} songs across ${outAlbums.length} albums. Song rarity: ${[0, 1, 2, 3, 4].map(count).join(' / ')}`);
}

main().catch(e => { console.error(e); process.exit(1); });
