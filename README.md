# Warga Games

The games of [Arked Warga](https://nullifye.github.io/arcade/), the game hub in UiTM's
AppsWarga app (hub repo: `nullifye/arcade`). Static site on GitHub Pages, no build step.

| Game | Path | Live |
|---|---|---|
| Teka Kata (cryptogram) | [`teka-kata/`](teka-kata/) | https://nullifye.github.io/warga-games/teka-kata/ |
| Ular (snake) | [`ular/`](ular/) | https://nullifye.github.io/warga-games/ular/ |
| Duga Kata (5-letter word guess) | [`duga-kata/`](duga-kata/) | https://nullifye.github.io/warga-games/duga-kata/ |
| Kejar Lapan (3D voxel runner) | [`kejar-lapan/`](kejar-lapan/) | https://nullifye.github.io/warga-games/kejar-lapan/ |
| 2048 (number merge) | [`2048/`](2048/) | https://nullifye.github.io/warga-games/2048/ |
| Susun Blok (block puzzle) | [`blok/`](blok/) | https://nullifye.github.io/warga-games/blok/ |
| Memori (memory pairs) | [`memori/`](memori/) | https://nullifye.github.io/warga-games/memori/ |
| Congkak (3D, against the AI) | [`congkak/`](congkak/) | https://nullifye.github.io/warga-games/congkak/ |
| 9-Ball (pool, against the AI or a friend) | [`9balls/`](9balls/) | https://nullifye.github.io/warga-games/9balls/ |
| Pemadam (3D eraser flicking, against the AI) | [`pemadam/`](pemadam/) | https://nullifye.github.io/warga-games/pemadam/ |
| Congak Matematik (mental arithmetic on a blackboard) | [`congak/`](congak/) | https://nullifye.github.io/warga-games/congak/ |
| Letup-Letup (falling-stack match-3 with campus birds) | [`letup-letup/`](letup-letup/) | https://nullifye.github.io/warga-games/letup-letup/ |
| Jalan Pulang (troll platformer: random tricks, 10 levels) | [`jalan/`](jalan/) | https://nullifye.github.io/warga-games/jalan/ |
| Lif Fakulti (run the faculty lift in the morning rush) | [`lif/`](lif/) | https://nullifye.github.io/warga-games/lif/ |
| Uji Minda (a campus IQ test: 20 questions, 8 domains, 10 minutes) | [`uji-minda/`](uji-minda/) | https://nullifye.github.io/warga-games/uji-minda/ |
| Sudoku (daily and four levels, puzzles made in code) | [`sudoku/`](sudoku/) | https://nullifye.github.io/warga-games/sudoku/ |
| Raja Ping Pong (3D table tennis against seven bots) | [`raja-ping-pong/`](raja-ping-pong/) | https://nullifye.github.io/warga-games/raja-ping-pong/ |

The site root redirects to the hub. Each game shows its version at the bottom of its home
screen (tap it for a fresh reload); bump it when the game changes.

## Run locally

```sh
npm run serve   # http://localhost:8080/warga-games/ular/  (the hub at /arcade/ from ../arked)
npm test        # node --test on tests/*.test.mjs and every game's */tests/*.test.mjs
node tools/preload.mjs   # after changing a game's imports, stylesheets or scripts
```

## Shared code (`shared/`)

One copy for every game; games import it from `../shared/` (or `../../shared/` from `js/`). It is
the kit that implements the [Arked Warga game contract](https://github.com/nullifye/arcade/blob/main/docs/game-contract.md)
(what every game must do with the hub, wherever it is hosted), and it is self-contained: its
modules import only from `shared/`, so a game on another host can copy the folder
([`shared/README.md`](shared/README.md); `tests/kit.test.mjs` checks it).

| File | What |
|---|---|
| `appswarga.js` | AppsWarga bridge: theme, close button, `ready`, haptic, share, user-type lock |
| `shared-store.js` | Profile and progress shared with the hub, across hosts (AppsWarga bridge storage). Keep identical to the hub's copy |
| `arked-link.js` | `?dari=arked`: the ‹ back-to-Arked button, and share links without it |
| `profile.js` | The profile chip and dialog (shared `arked.profile`) |
| `board.js` | Papan Markah, the same in every game: tabs, loading, empty and error states; always opens on Hari Ini |
| `leaderboard.js` | `arked_record` / `arked_top` / `arked_campus_rank` and the board lists |
| `rng.js` | Seeded PRNG, shuffle and Malaysia-time dates, for daily puzzles everyone shares |
| `base.css` | Tokens, buttons, header, top bar, leaderboard, dialogs, dropdown, toast |
| `select.js`, `profile-options.js`, `config.js`, `uuid.js`, `reload.js` | Dropdown, user types and campuses, Supabase settings, ids, fresh reload |
| `puzzle-page.js`, `puzzle-page.css` | The one page shell behind 2048, Susun Blok and Memori (each page sets `<html data-game>`) |
| `puzzle-engines.js` | Their rules: `Game2048`, `BlockGame`, `MemoryGame` (unit-tested in `tests/`) |
| `puzzle-sound.js`, `memory-icons.js` | Their synthesised sound effects, and Memori's card pictures |
| `icons.js` | Small drawn pictures instead of emoji (hearts, clock, person, trophy, house, flag, key, dice, …): SVG on the page (`icon()`, sized by `.ico` in `base.css`) or a canvas (`drawIcon()`) |
| `vendor/` | Three.js and Rapier with their licences, for the 3D games |

The hub keeps its own copies of `appswarga.js`, `select.js`, `profile-options.js`,
`config.js` and `shared-store.js`; change both when they change.

## Conventions every game follows

- **Screens and history.** Each game routes on the URL hash (`#/main`, `#/tamat`, `#/papan`…).
  A screen above home is pushed, so the phone's Back returns home; going home steps back
  instead of pushing, and the result screen replaces the game screen. So no game entry is left
  under home, and ‹ back to Arked never passes through (or flashes) the game screen. Use the
  game's `go()` helper rather than setting `location.hash`.
- **Leaving mid-round** with points ends the round and records it; with no points it is dropped.
- **Settings** use the same switches and words everywhere: **Bunyi** ("Kesan bunyi" / "Senyap")
  and **Butang arah** ("Butang arah di skrin" / "Leret sahaja").
- **Help** (Cara Bermain) is a short numbered list.
- **Reduced motion** turns animations off.
- **Fast start.** The home screen is visible in the HTML (not waiting for the script), and each
  page lists its modules as `<link rel="modulepreload">` so they download together instead of one
  import level at a time. `tools/preload.mjs` writes those lists and `preload.json` (each game's
  files, which the hub fetches into the cache while idle); `npm test` fails if either is stale.
- **Theme.** `shared/theme-boot.js` applies the last AppsWarga theme before the first paint, and
  `ready` waits for the theme, so pages never flash the default colours inside AppsWarga.

## Adding a game

1. Make a folder (e.g. `kuiz/`) with `index.html` linking `../shared/base.css`; see `ular/` for
   the profile chip, dialog, ‹ button and board markup. A simple puzzle can reuse the puzzle
   shell instead: copy `2048/index.html`, set `data-game`, and add its rules and config.
2. In its script: `initFromArked()`, `initAppsWarga()`, `initProfile()`; write
   `arked.game.<id>` when a round starts; send each round with `recordRound()`; for the board,
   `const board = createBoard({ game: GAME_ID })` (`shared/board.js`) and `board.open()` when
   the board screen shows. The [game contract](https://github.com/nullifye/arcade/blob/main/docs/game-contract.md)
   lists everything a game must do.
3. Supabase (hub repo `supabase/arked.sql`): add the game to `arked_games` with its point bounds,
   explaining in a comment how they follow from the rules.
4. Hub: add it to `js/games.js` with `url: 'https://nullifye.github.io/warga-games/<folder>/'`
   and an icon in `icons/<id>.svg`.

[`docs/arcade-integration.md`](docs/arcade-integration.md) records the hub and leaderboard setup
for 2048, Susun Blok and Memori.

## Score limits

`arked_record` rejects a round above `max_points`, or above `max_points_per_sec` × its seconds.
The hub's `supabase/arked.sql` explains each limit; keep it in step with any scoring change.

| Game | Max points | Max per second |
|---|---|---|
| Teka Kata | 6,000 | 6,000 |
| Ular | 6,000 | 75 |
| Duga Kata | 2,000 | 1,400 |
| Kejar Lapan | 100,000 | 300 |
| 2048 | 100,000 | 500 |
| Susun Blok | 100,000 | 200 |
| Memori | 100,000 | 500 |
| Congkak | 1,000 | 60 |
| 9-Ball | 2,000 | 400 |
| Pemadam | 1,000 | 100 |
| Congak Matematik | 8,000 | 150 |
| Letup-Letup | 50,000 | 300 |
| Jalan Pulang | 60,000 | 200 |
| Lif Fakulti | 50,000 | 100 |
| Uji Minda | 220 | 30 |
| Sudoku | 2,000 | 100 |
| Raja Ping Pong | 1,500 | 50 |

## Teka Kata

- A cryptogram: every letter of a phrase is a number, and the same letter always has the same
  number. Some letters start revealed; tap a blank and type a letter, and ◀ ▶ move between blanks.
- 133 phrases in three categories (UiTM, Malaysia, Peribahasa), in `teka-kata/js/phrases.js`.
- **Cabaran Harian**: the same phrase for everyone, new at midnight Malaysia time, walking a
  fixed shuffle so phrases don't repeat until the list is used up. Its clock keeps running if you
  leave. **Main Bebas**: random phrases, avoiding ones already solved on this device.
- Three mistakes end the round. Score: 50 a hidden letter plus 10 a second saved under
  8 seconds a letter, × 100 / 70 / 40 % for 0 / 1 / 2 mistakes.
- Rules in `teka-kata/js/game.js`, score in `score.js` (both unit-tested).

## Ular

- 20×20 board; the snake speeds up from 140 ms to 75 ms a step as it eats.
- **Dinding** on: hitting the edge ends the game, 15 points a food. Off: the snake wraps
  around, 10 points a food. Hitting itself always ends it.
- **Butang arah** (on-screen D-pad) on or off; swiping on the board and arrow keys / WASD always work.
- **Bunyi** (on by default): synthesised effects (`ular/js/sound.js`, no files): a chirp to
  go, a soft tick on each turn, a chomp that climbs about an octave over the first 40 foods, a
  crash, a fanfare for a full board, two soft notes for Rehat, and a sparkle for a new best.
- Pauses when the page is hidden or AppsWarga goes to the background.
- Rules in `ular/js/snake.js` (unit-tested); every round with points goes to `arked_record`.

## Duga Kata

- Guess a 5-letter Malay word in 6 tries. Each guess is marked tile by tile: **hijau** (right
  letter, right place), **kuning** (in the word, elsewhere), **kelabu** (not in the word).
  Repeated letters are marked only as often as the answer has them.
- **Cabaran Harian**: the same word for everyone, new at midnight Malaysia time (`dk.daily`
  resumes it after a reload; the clock keeps running). **Main Bebas**: random words, no limit.
- A guess must be in `duga-kata/js/words.js` (`ANSWERS` + `GUESSES`); a word not in the lists
  shakes the row and doesn't use a try. **The lists are a hand-written draft: have them reviewed
  before launch.** Changing `ANSWERS` reshuffles which word falls on which day.
- Score: 1,000 / 800 / 600 / 450 / 300 / 200 for a win in 1–6 guesses, plus 2 a second under
  3 minutes; a loss is 0 and still counts as a play. Every round goes to `arked_record`.
- Rules in `duga-kata/js/logic.js`, score in `score.js` (both unit-tested).

## Kejar Lapan

A three-lane voxel runner through UiTM Shah Alam (Three.js 0.170.0, vendored in
`shared/vendor/` with its licence, shared by the 3D games; no CDN, no build step).

**Play**

- The campus clock runs from 07:55 to 8:00. After the starting gate (Pintu Utama), fourteen
  campus landmarks repeat as checkpoints that add time: +16 s, one less each time, at least
  +8 s. Crash or reach 8:00 and the run ends.
- Lompat (jump) kon, lubang, monyet; tunduk (slide) under palang; go round bas and kereta.
  Swipe, arrow keys / WASD / Space, or the on-screen buttons (**Butang arah**).
- Items: points (+25), boost (5 s, smashes obstacles), shield (10 active seconds or one hit;
  refreshes on pickup, blinks and fades in its last 3 seconds), jam (+5 s). Every 12 obstacle
  rows, one guaranteed +5 s clock appears in a seeded lane with a 60 m gap to steer in and out,
  even while boosted; missing it grants nothing. A clock-seeking test player clears 12 km on all
  30 audited endless seeds; ignoring clocks runs out of time first.
- The character comes from the profile (Pelajar, Staf, Alumni, Awam) and can be switched;
  items only change look.
- Score: a point a metre, plus items, plus 200 a checkpoint; every run with points goes to
  `arked_record`. Distance shows in m, then km.

**Modes**

- **Harian** (default): Pelajar, Staf, Alumni and Awam each get a different daily destination.
  Each day picks four neighbouring checkpoints from PTAR onwards (1.44–7.84 km) and shuffles them
  between the roles, so the longest route that day is at most about twice the shortest.
  Destinations and seeded courses stay fixed for that user type all day and refresh at midnight
  Malaysia time. Arrive before 8:00 to win; the finish awards checkpoint points but no extra
  time. Saved Tepat Masa selections open Harian.
- **Larian Jauh**: run as far as possible on a random course; no destination or distance cap.
- **Bayang rekod**: an optional translucent replay of the best attempt on the same route, stored
  on this device (the latest daily record for each user type). Finished runs rank by fastest
  finish, unfinished ones by furthest distance, then score. The ghost replays sparse inputs at
  fixed simulation ticks, doesn't advance while paused, and can't collide or take items.
- Course identities are versioned in `js/modes.js` (now `kl-8`); bump `COURSE_VERSION` after
  physics, tuning or generation changes, which retires older ghosts. Leaderboards add up all modes.

**Almari Gaya (wardrobe)**

- Eighteen milestone rewards on this device, shared by all roles and modes: backpacks, outfits,
  trails and accessories, one per body position (head, face, body, back, hand, foot effects),
  or the original look. Milestones live in `js/cosmetics.js`:
  - single-run distance: 5 km (glasses), 10 km (stars trail), 12 km (robe);
  - completed games: 100 / 150 / 300 / 500; successful arrivals: 50 / 100;
  - active play time: 60 / 120 / 240 minutes; plus cumulative distance, checkpoints and items.
- New players start with all 18 locked; a locked card shows a question mark and its progress.
  Totals for games, distance, minutes, checkpoints, arrivals and pickups are shown; completed runs
  record simulation seconds, so pauses, menus and background time don't count.
- Cosmetics only reach the renderer: speed, jumps, collisions, power-ups, scores and replays are
  unchanged. Headwear replaces default hats, the wand replaces handheld props, and katanas share
  the back slot with bags. The rotating preview and the 48 px cards use the same models as the
  game (one shared thumbnail renderer); trails use the same mesh emitter; reduced motion hides
  effects.
- A hidden rotation code (left, right, right, left, left, left, right within ten seconds)
  unlocks every cosmetic for this page session only, without touching stats or scores.
  `COSMETICS_TEST_UNLOCK` stays `false`.

**Sharing**

- **Kongsi** exports a 1080×1350 PNG card of the run (player, equipped avatar in an action pose,
  outcome, mode, campus clock, score, distance, time, checkpoints); the avatar card's share icon
  exports the player's totals without a run. Inside AppsWarga the native `share` handler gets a
  pre-encoded PNG; elsewhere Web Share files or a PNG download. Footers show the player's
  campus (omitted for public or non-UiTM profiles). `js/share-card.js` owns rendering and delivery.

**Sound and screen**

- Each of the nine scenery types has an original 90-second retro score (64–160 BPM) that loops
  and crossfades, follows **Bunyi**, and stops on pause, results or navigation. Boost plays it at
  1.35× with pitch preserved; the shield adds a short room reverb (only connected while
  shielded). Tracks are 72 kbps MP3s (about 0.7 MB each); only the current area's loads. Listen
  at [`kejar-lapan/music.html`](kejar-lapan/music.html); regenerate with
  `python3 tools/compose-kejar-music.py` (NumPy and FFmpeg).
- The HUD, controls and overlays respect browser safe areas and AppsWarga's inset variables
  (including the legacy `--appswarga-safe-top`), combined with `max()`; the 3D scene stays edge
  to edge. Buttons fire once on touch release without the delayed compatibility click.

**Code**

- `js/sim.js` (fixed 60 Hz steps, swept collision) and `js/course.js` (seeded rows that always
  leave a way through) are pure and unit-tested, including a bot that clears 4 km of 30 courses.
  `js/render.js` draws the sim's state with merged voxel models and pools, so memory stays flat.
- Tuning lives in `js/config.js`. `?debug` exposes `window.__kl` for browser tests.

## 2048

- Slide all tiles with a swipe, the arrow keys or the on-screen D-pad (**Butang arah**, placed
  like Ular's). Equal tiles merge, adding the new tile's value to the score; each move adds a 2
  (90 %) or a 4. Reach 2048, then keep going or press ‹ to save. The round ends when no move is
  left.
- The header shows the score and the time played; the move count sits above the board.
- Tiles slide, merges pop, and new tiles zoom in from their own cell. Sounds: a swoosh on slides,
  merge blips that rise in pitch with the tile, a fanfare at 2048, a game-over tune.

## Susun Blok

- An 8×8 board and three pieces at a time (no rotation). Drag a piece onto the board, or select
  it and tap a cell (that cell becomes the piece's top-left square). While dragging or hovering,
  the landing cells show green (fits) or red (doesn't), and lines it would clear get a gold ring.
- Score: 1 a cell, 10 a cleared row or column, +10 for each extra line cleared at once, and a
  combo bonus of +5 per earlier clear in a streak of clearing placements (at most +50). A greedy
  player averages about 7 points a placement (tested under 20).
- Full lines flash gold and sweep away while their cells stay; placed blocks pop in. Pieces with
  no room anywhere fade out. With no room left, the board shakes and dims ("Tiada ruang lagi!")
  before the result. Sounds for picking, placing, clearing (longer and higher with combos), a
  failed drop and game over, with a **Bunyi** switch.

## Memori

- Turn two cards to find a pair; clear every pair to go up a level. Level 1 has 4 pairs and one
  more each level, up to 12 pairs (24 cards) at level 9; after that the cards stay at 24 and the
  time limit shrinks by 2 s every 4 levels, down to 25 s. There is no last level.
- Score: 100 a pair, −10 for each miss in the level (not below 0), and +50 × the level for
  clearing it.
- Cards turn over in 3D; a found pair turns green; a cleared level stays face up for a moment
  (clock paused). While a wrong pair shows, tapping a third card turns it back at once.
- The 12 pictures are UiTM campus objects drawn as SVG (`shared/memory-icons.js`), so they look
  the same on iOS and Android. Sounds for flips, pairs, misses, levels, the last five seconds and
  time up, with a **Bunyi** switch.

## Congkak

- The traditional board against the AI: 7 holes a side with 7 marbles each, a store (rumah) at
  each end. Osom (batu, gunting, kain) decides who starts. Sowing goes round the board,
  skipping the opponent's store; the last marble in your own store gives another turn, in a
  filled hole you pick them all up and carry on, in your own empty hole you capture it and the
  hole opposite (tembak). The round ends when a row is empty. Rules and the AI are in
  `congkak/js/rules.js` (unit-tested).
- AI levels: Mudah plays at random; Sederhana, Susah and Pakar look 1, 2 and 4 moves ahead.
  Only a win scores: 55–100% of the level's maximum (100, 500, 800, 1,000), more for a fuller
  store.
- 3D with Three.js (`shared/vendor/`, fetched while the home screen shows): a maroon
  lacquered board with carved stars and ferns, glass marbles, and a hand that scoops and sows
  them one by one while the camera follows it. Each hole's and store's count sits beside it,
  off the board; the marbles in hand show under the status line. Swipe or the arrow keys turn
  the view (kept between games); ↺ or 0 puts it back. Settings: AI level, camera follow, fast
  sowing, sound.

## 9-Ball

- Pool on an upright table in a real 7 ft (bar) table's proportions (a 2:1 playing area, balls
  5.8% of its width, a 58 in cue; pockets a touch generous for a phone): hit the lowest-numbered ball first; pot the 9 legally to win (on
  the break too: a golden break). A legal pot keeps the turn. Fouls (cue ball potted, no
  contact, wrong ball first, or no pot and no cushion after contact) give the other player the
  cue ball in hand, placed anywhere; a 9 potted on a foul goes back on the spot. The shot after
  the break may be a **push-out** (Tolak keluar): the cue ball may go anywhere, only a scratch is
  a foul, nothing potted counts (a 9 is re-spotted), and the opponent then plays from there or
  hands it back. **Three fouls in a row** by one player lose the rack (with a warning after two).
- Against the AI (Mudah, Sederhana, Susah: more accurate aim, and Susah plays its best few shots
  out in the physics first, with a centre, follow or draw strike, keeping the one that leaves the
  cue ball best placed for the next ball; Sederhana sometimes adds a little follow or draw; the
  AI's strike point shows on the Putaran button while it plays; Sederhana and Susah place the
  cue ball well with ball in hand, and play safe when no pot is likely (Sederhana: when its pot
  is blocked; Susah: when none of its tries pots): a legal shot that leaves the opponent the
  worst shot (`planSafety`). They also push out after the break rather than play a blocked shot,
  and hand back a push-out that leaves them nothing (`planPushOut`, `acceptPush`)), or
  two players taking turns on one phone. Only rounds against the AI are recorded: 100 a ball
  the player pots, plus 200, 500 or 900 for a win by level.
- Drag on the table to aim (the guide shows the ghost ball, the target's path, and red for the
  wrong ball), or tap where to aim. To shoot, press and hold on
  the table until a power gauge appears beside the finger, pull down (the cue draws back with
  it) and let go; back up to 0% cancels. The
  **Laluan lanjutan** setting extends the guide: the cue ball's and the struck ball's paths to
  their first cushion bounce (a pocket the struck ball heads for ringed in green), and where the
  cue ball glances off (`tracePath` in rules.js). **Putaran** (the small cue ball at the screen's bottom-right corner)
  sets where the cue strikes: high to follow through, low to draw back, to a side for english
  that turns the rebound off a cushion (and squirts the ball very slightly); it goes back to the
  centre after each shot. Keyboard:
  ← → aim (Shift for fine), ↓ ↑ power, Space or Enter to shoot.
- **Score row** (as in Letup-Letup, in 9-Ball's yellow): each player's name over the balls they
  have potted at the sides, a pulsing dot on the one to play (the other side dims), and in the
  middle the balls still on the table, the next to hit ringed (whose turn it is is read out);
  a potted ball makes the number pop. The header shows the round's points against the AI.
- **3D view** (the default; **3D**/**2D** in the game's header, or **Paparan 3D** on the home
  screen, remembered): the same balls, rules and physics, seen from behind the cue ball as a
  player stands at the table, filling the whole screen with no frame, as in Pemadam (the bar,
  score row float over it, and the picture is centred below them) (`9balls/js/scene3d.js`, Three.js from `shared/vendor/`, loaded
  only when the 3D view is used). A drag sideways turns the aim and the camera with it; a tap
  aims at that spot; press, hold and pull for power as on the flat table. The cue (tip offset by
  the spin), the guide (every path a ball-wide lane: the cue ball's to a ghost ball, the
  struck ball's in gold, and with Laluan lanjutan each carries on past its cushion bounce, and
  the cue ball's glance shows in faint blue); the cue lifts over the rail when the ball is near
  a cushion, and the camera rises above it and a gold ring on the ball to hit are in the scene. While a shot runs the
  camera rises behind it to watch; with ball in hand it looks straight down so the cue ball can
  be dragged into place; balls right in front of the camera turn see-through. The table is the
  real one's shape: cushions ending at the pocket mouths, pockets cut through the cloth and rails,
  sights on the rails and brass caps on its four corners (as on the flat table), in a panelled
  room under a lamp. The picture is only redrawn when
  something moves. Without WebGL it falls back to the flat table.
- The physics runs at a fixed 60 ticks a second, so shots play out the same on 60 Hz and 120 Hz
  screens, and a ball can't slip off the table at a pocket's jaw. It follows a real table: a
  struck ball slides, then rolls at 5/7 of its speed and slows steadily; balls trade speed but
  keep their spin, so a sliding cue ball stops on a full hit (stun) and a rolling one follows
  through; cushions return 80% across, grip a little along, and briefly check the spin. The
  drawn balls turn with their actual spin (a sliding ball doesn't roll). A potted ball slides
  into the pocket, shrinking and darkening as it sinks. The flat table is the 3D table's own picture
  from straight above (`renderTableImage` in scene3d.js, rendered once when the page is idle; it
  stays painted without WebGL), with the head string and spots drawn on it. For battery life the table is drawn once
  into an offscreen canvas and copied each frame, and each ball's image is only redrawn while it
  turns. The game screen is
  dark slate round the table, whatever the theme. Rules, physics and AI are in
  `9balls/js/rules.js` (unit-tested); based on PR #4 by mzulhelmi87.

## Pemadam

- The school game: flick your eraser so it lands flat on top of the other one. Osom decides who
  starts; landing on top, and staying there for a quarter of a second, is a point, and the
  scorer flicks again from the start. An eraser off the desk scores nothing: both go back to
  the start and the other player flicks. Otherwise both stay where they stopped and the turn
  passes. First to 5 wins. Rules, what counts as on top (outlines overlapping, the upper one's
  underside on the lower one's face, both lying flat and still) and the turn order are in
  `pemadam/js/rules.js` (unit-tested).
- Real physics: Rapier 3D (`shared/vendor/rapier.es.js`, the `@dimforge/rapier3d-compat`
  0.17.3 build with its WebAssembly inside, Apache-2.0; fetched while the home screen shows),
  stepped at a fixed 120 Hz. The erasers are soft rubber blocks with rounded edges; the pencil
  case and the pencil on the desk are solid. An eraser left standing on a side or an end is
  nudged so it falls flat by itself, face up or down as the physics decides.
- Aim like a slingshot: press on your eraser, pull back and let go. An arrow on the desk shows
  the direction and power, and a power gauge (as in 9-Ball) floats beside the finger. **Kuat**
  hops high and tumbles, to land on top; **Lembut** skims low, to creep closer (K and L on a
  keyboard).
- AI levels (Mudah, Sederhana, Susah, Pakar): Mudah aims straight at your eraser with a rough
  power; the others try 10, 24 or 80 flicks out in a copy of the physics, judged by the same
  rules, and keep the best (a point, or failing that a good spot away from the edges), then
  miss by a little less at each level (`planFlick` in `pemadam/js/physics.js`). The AI shows its
  arrow and gauge as it aims. Only a win scores: the level's maximum (100, 400, 700, 1,000) less
  a tenth for each point the AI got.
- 3D with Three.js (`shared/vendor/`): a light wooden school desk with grain, knots
  and old scratches on a steel frame, soft shadows, and flag erasers: yours the Jalur Gemilang,
  the AI's one of 11 others, a different one each match (Japan, Indonesia, Thailand, Singapore,
  Germany, France, Italy, Netherlands, Ukraine, Bangladesh, Poland). Each is drawn to its official
  construction and proportions (`pemadam/js/flags.js`, tested), with a thin rubber margin.
  A thud and a rubbery squeak as they land and skid. Each
  point is replayed in slow motion up close (**Ulang tayang**, on by default; tap to skip).
  Swipe off your eraser or the arrow keys turn the view (kept between games); ↺ or 0 puts it
  back. Based on PR #3 by Hijaz96.

## Congak Matematik

- Mental arithmetic on a blackboard: a sum at a time, four choices (tap, or 1–4 / A–D).
  **Cabaran Harian**: the same questions for everyone that day (seeded by the date), one
  60-second try at Sederhana; leaving early ends the try with the score so far. **Main Bebas**:
  any level (Mudah: + and −; Sederhana: two digits and tables to 12; Susah: big numbers, all four
  operations) and mode (**Masa**, 60 s; **Nyawa**, three sticks of chalk, one snaps at each wrong
  answer, up to 60 questions).
- The numbers grow with the streak (four tiers per level); the operations come round in turn,
  shuffled, so the mix stays even; no sum repeats among the last five. Wrong choices are common
  mistakes: a missed carry or borrow, the answer's digits swapped, off by 10, the wrong
  operation, one row out in the times table.
- Points: the level's 10, 15 or 20 a right answer, +50% within 2.5 s, times the combo (×2 from 2
  in a row, ×3 from 5, ×4 from 8). Each sum shows for at least 0.9 s (written out, then the
  feedback), which bounds a round to 8,000 points and 150 a second. Rules, questions and the
  summary are in `congak/js/rules.js` (unit-tested).
- The board: a wooden frame, a green board with chalk dust and old wiped smudges, the sum written
  character by character, the duster sweeping it off between questions (leaving a faint ghost),
  chalk dust bursts, the right answer chalked in, and three sticks of chalk on the ledge that
  snap in Nyawa. Chalk sounds, synthesised, with a **Bunyi** switch. The result shows accuracy,
  best combo, average time, accuracy by operation with a practice tip ("× 33%: latih sifir 7 dan
  8"), and the wrong answers. The chalk is Cabin Sketch, on the board only.

## Letup-Letup

- A falling-stack match-3 on a 6 × 9 board (6 columns keep the birds big on a phone and the options few, so the pressure stays on). The pieces are six round birds (`js/birds.js`,
  inline SVG), each a body colour far from the others (red, blue, green, yellow, purple, white)
  on a faint tile of its own colour, with its own headwear from campus life (a sweatband,
  glasses, a songkok, a safety helmet, a mortarboard, a ribbon), so types are easy to tell apart.
- Every few seconds a **full row** of birds (shown above the board) drops, one into each column.
  A row that meets a full column ends the game (nearly full columns glow amber, full ones red,
  their birds tremble and look up, a warning sounds and the music speeds up).
- Swipe a bird onto a neighbour to trade them (or tap one, then its neighbour; or the arrows,
  Space, then an arrow), or slide it sideways into an empty space, where it falls. Swaps are free:
  they needn't make a line. 3 or more of a colour across or down explode; birds above fall, and
  new lines explode in a chain. **4 in a line** leaves a **Mercun** (blasts the 3 × 3 round it
  when it explodes); **5 in a line** or an **L / T** leaves a **Petir** (its row and column).
  Blasts set off other specials. **Caged** birds can't be moved or matched; an explosion beside
  one frees it, a blast clears it.
- **Levels** follow a study path, a level for every 35 birds popped: **Pra Diploma** (the first,
  one level), **Diploma** Semester 1–6, **Ijazah** 1–4, **Sarjana** 1–3, **PhD** 1–6, then
  **Pembelajaran Sepanjang Hayat**, the 21st and last: the hardest, with no end, played until a
  column is stuck at the top. Each step is harder: rows come every 8 s in Pra Diploma, sooner
  every level, down to 3.5 s in Pembelajaran
  Sepanjang Hayat; caged birds rise from none to 18%; the sixth bird (white) joins from Ijazah. Every level
  up shows a "Tahniah!" popup over the board (the new level, the row speed, caged birds, a new
  bird when one joins; confetti; a graduation version with tossed mortarboards and a longer
  fanfare for a new programme). It closes after about 2 s or on a tap, and the row timer waits. The row timer only runs while nothing is moving, and pauses
  (Jeda) when the page is hidden, AppsWarga goes to the background, or a dialog is open. A greedy
  test player (scoring swaps only, one every 1.2 s) lasts about 2 minutes, to around Diploma
  Semester 2. **Tap the waiting row** (or J) to drop it at once, for 3 points a second saved if you have
  popped something since the last row (calling rows down without playing earns nothing).
- The game screen is sunset over UiTM Shah Alam: Dewan Agung Tuanku Canselor, PTAR, Menara SAAS,
  a faculty block and Masjid Tuanku Mizan along the bottom with Pintu Utama in front
  (`img/kampus.svg`); clouds drift (`img/awan.svg`), birds fly past, and now and then a
  mortarboard is tossed up. The next row waits above the board at full size.
- **Combos.** Every move that explodes something within 4 s of the last explosion (game time:
  pauses and Tahniah popups don't count) adds to the combo, which multiplies that move's points:
  2 → ×1.5, 3–4 → ×2, 5–7 → ×2.5, 8+ → ×3; moves that explode nothing don't break it, time does.
  A badge on the board shows it with a bar draining over the 4 s. **Special combos**: two
  specials swapped into each other go off together: Mercun + Mercun = **Mercun Besar** (5 × 5,
  +50), Mercun + Petir = **Petir Berganda** (three rows and three columns, +75), Petir + Petir
  = **Ribut Petir** (every bird of both colours, +100); they set off other specials they reach.
- Always a little alive: each bird bobs gently on its own timing, one blinks or flaps now and
  then, a picked one hops and flaps, and birds in a nearly full column tremble and look up. An
  explosion: a flash, a fireball, a shock ring, sparks and the bird's feathers; big ones (blasts,
  chains of 3+) jolt the board.
- Made to run smoothly on phones:
  - each bird is a still image in four poses (normal, blinking, wings up, worried) drawn once per
    colour and reused (`birdSrc` in `js/birds.js`), bobbing as a whole; the poses are swapped on a
    bird or two at a time, rather than 54 detailed drawings animating inside all the time;
  - the board's panel doesn't blur the sky behind it, and the clouds slide rather than move their
    background, so the graphics chip does both;
  - sparks and feathers are drawn on one canvas over the board; a pop shares a budget of 60 of
    them (16 with Animasi ringan) among all its birds, with at most 12 fireballs, 8 shock rings
    and one bolt per column; effects only move, scale and fade (no animated blur, brightness,
    border width or shadow size);
  - the bobbing pauses while birds move or explode; the row timer and kombo bars are scaled, not
    resized;
  - **Animasi ringan** (settings): still birds, a still sky, fewer particles. It switches itself
    on (once, with a message) if the first seconds of play run below about 36 frames a second.
  - Measured in a headless browser with software graphics at phone size: an idle board and a
    row dropping went from about 0 to 60 frames a second, a Ribut Petir from 1 to about 49.
- **Music**: an original synthesised loop (16 bars: melody, bass, off-beat chords, drums) at a
  steady 118 BPM whatever the level. It follows how close the stack is to the top instead: tense
  (132 BPM, a driving bass) when a column has two spaces left, panicky (148 BPM, a ticking clock
  and an alarm pulse) with one or none; the tempo eases between them. It stops on pause, at the
  end and off screen. Settings: **Bunyi**
  (sound effects, with chirps; a falling row whooshes, then thuds bird by bird as each lands) and **Muzik**, each on its own.
- **Cabaran Harian**: the same board and rows for everyone that day (each row seeded on its
  own, so players at the same level see the same rows), one try. **Main Bebas**: a new board
  each time. Leaving with points (or leaving the daily try) ends the game and records it, after
  asking.
- Points, kept modest so a game weighs about as much as the other games' rounds on the hub's
  combined board: 5 a bird popped (blasted ones too) × the chain link (×1 to ×5), +15 a Mercun
  made, +30 a Petir, +3 a bird freed, +50 / +75 / +100 a special combo; then × the move's combo
  (×1.5 to ×3); +3 a second saved by calling a row down early, after a pop since the last row.
  A move that pops anything keeps input locked for at least 0.45 s (`MIN_MOVE_S`), and the page
  records whole seconds rounded up. Tested, combos included: the best opening bursts (every pair
  of first swaps, and greedy runs of up to 12 back to back) stay under 300 a second (worst seen
  ~218); a greedy player as fast as the game allows peaks around 19 a second over whole games;
  calling rows down without playing earns no early points.
- Help: five short points; a tip shows (once) the first time a Mercun, a Petir, two specials or
  a caged bird turns up. In Pra Diploma, after 5 s without a move, the two birds of a swap that
  pops something pulse. The next row waits in a dashed "Seterusnya" tray, a little smaller and
  dimmer than the board's birds.
- Rules in `letup-letup/js/rules.js` (unit-tested); every game goes to `arked_record`. `?debug`
  exposes `window.__lt` for browser tests.

## Jalan Pulang

- A troll platformer: run home along a road full of tricks. 10 levels; level n has 2n road
  sections, each with its own ground (flat road, drain, step, hill, tunnel, river with a
  bridge) and one trick that suits it, and nothing else. From level 3 the house at the end may
  also run off or be locked, with its key back down the road.
- Tricks are weighed one by one (`WEIGHT` in `jalan/js/gen.js`): turn-back ones (a gate with a
  switch behind you, a bulldozer, a shut tunnel, a falling bridge) most, then dizzy and
  "don't jump" ones, then jump ones (lorry, motorbike, cat, ball, durian, falling tree…).
- A fake patch of road over a drain (trick `retak`, on flat road, with nothing else in its
  section) shows a faint hairline crack. When the runner comes within 1.5 tiles it shakes and
  cracks for 0.35 s, then drops: running on blindly lands you on it as it goes, a jump on the
  crack clears it (`CRACK_NEAR`, `CRACK_TIME` in `jalan/js/road.js`).
- Never the same trick twice in a row: neighbouring sections always differ, counting tricks
  that look alike as one (`LOOKS` in `jalan/js/gen.js`: every tunnel gate, every falling
  bridge, a motorbike on the road or in a tunnel, a low or high bird, the dizzy spells, …).
- A death puts the runner back at the level's start with its tricks rolled again, and the
  section where the runner fell gets a different trick. The ground stays the same.
- Things that move in (lorry, motorbike, cat, bird, ball, bulldozer) start just past the edge
  of the screen and drive in, wherever that edge is on the phone or computer (the page tells
  the rules what the screen shows, `s.view`); the boulder drops in from above the screen onto
  its hill. A durian, coconut or signboard drops fast from the top of the screen, set off when a
  runner at full speed would meet it as it lands (stop when you see it). The water jet (trick
  `pancut`) pours from the top of the screen: a few drops, then the stream falls to the road
  (deadly only where the water is) and splashes; off, it drains from the top, and drips fall
  along its line just before it pours again. On 0.8 s, off 0.9 s, three times; set off, like
  the drops, to meet a runner at full speed.
- 5 tiles of plain road after every section (`BREATHER`), so one trick has played out before
  the next: at full speed, neighbouring tricks fire at least 1.2 s apart (tests check).
- Something that catches the runner up from behind (cat, motorbike, lorry) speeds off once
  past, so it doesn't hang about into the next trick.
- Speeds rise a little each level. The cat comes from behind at 10 tiles a second (the runner
  does 7.5); the motorbike at 9 on the road, from either side, and 7 through a tunnel; the lorry
  at 8.5, mostly from ahead; a bird flies in from ahead at 5.
- 3 lives for the whole run; each level cleared gives one back (up to 3). Out of lives, the run
  ends and the next starts from level 1.
- From level 6 (`CHECKPOINT_FROM` in `jalan/js/gen.js`) a flag stands on the plain road just
  before the middle section: grey, then green once passed ("Bendera dicapai!"). After that, a
  death (or **Ulang tahap**) starts the next try at the flag, tricks rolled again as usual.
- A small red cross marks every spot where the runner died on the current level; the crosses
  stay through every try at it (the tricks change, the crosses don't), and clear on the next.
- **Cabaran Harian**: the same 10 levels for everyone that day: each level's road and first
  tricks come from the date (`jalan:<date>:<level>`); tricks rolled again after a death are
  random, as in Main Bebas. One try a day, used when the first level's card is passed (backing
  out from it costs nothing); kept on the phone (`jalan.daily`) and in Arked Warga's progress,
  sent with the daily mark even at 0 points (a `23505` reply counts as sent). Once started,
  leaving pauses first, then ends the try; a try cut off by closing the app is recorded when the
  game next opens. **Main Bebas**: as before, new tricks every run, recorded with points.
- First-run hints (`jalan.taught`), once each, the first time a trick of that kind comes up: a
  jump trick ("Tekan lama LOMPAT untuk lompat lebih tinggi!") and a turn-back trick ("Buntu?
  Kadang-kadang kena undur dulu!"), on a gold chip under the counts for a few seconds.
- Drawn icons, not emoji (`shared/icons.js`): the hearts, the home screen's dice, the key's
  arrow, the flag, and the result's badge (a trophy home in 10 deaths or fewer, a house, a
  dizzy face out of lives, a flag for stopping).
- Points per level: 25 × the level's length in tiles − 60 a death − 6 a second, at least 100.
  The whole run is one round for `arked_record`, sent when it ends: all levels done, out of
  lives, or **Tamatkan & rekod markah**. With points at stake, ‹ or the phone's Back pauses
  first; pressed again while paused, it ends the run and records it.
- Controls: the left and right buttons and LOMPAT (hold to jump higher), or arrow keys / WASD and Space; P or Esc
  pauses. Pauses when the page is hidden, the window loses focus, or AppsWarga goes to the
  background (if that happens while the runner is dying, play comes back paused).
- **Watak** on the home screen: the runner is a man in a songkok (Lelaki) or a woman in a
  long tudung over her whole body (Perempuan), drawn in `jalan/js/scene.js`; the choice is kept on the phone
  (`localStorage` `jalan.watak`, not in the shared profile).
- **Bunyi**: synthesised effects (`jalan/js/sound.js`, no files).
- Rules in `jalan/js/road.js` (fixed 1/60 s steps) and the levels in `jalan/js/gen.js`, both
  unit-tested: random early levels are solved by a search, keys lie where they can be reached.
  On localhost, `?tahap=5` starts at level 5 (such runs aren't recorded).

## Lif Fakulti

- One lift in a faculty building (G Lobi to 6 Pejabat Dekan), in cross-section: the lift's
  panel on the left, the shaft, and each floor's corridor where people queue. Tap a floor (or
  its button, or G / 0–6 on a keyboard) to send the lift there; stops are visited in the order
  tapped (numbered on the panel) and a second tap takes one off. Tapping the floor the lift
  stands at opens its doors.
- Full screen, like Jalan Pulang: the building runs edge to edge (at most 560 px wide, centred,
  with sky and pavement either side), with sky and clouds above the roof and pavement below the
  lobby. The bar, the counts and the tip float over it on chips, and the floors fit between
  them (`view.top` / `view.bottom`, measured in `main.js`); the pavement keeps G's button
  off the screen's edge. Running power-ups show on a chip of their own under the counts. A
  phone held sideways is asked to turn upright, and the round pauses.
- Icons are drawn, not emoji (`shared/icons.js`, one set of paths for the page's SVG and the
  canvas; Lif's hearts gold): hearts, the person with a hand up (people delivered, centred in the counts), the
  clock, the powers, and the result's badges.
- At each stop the doors open, riders for that floor get off, then those waiting get on by
  themselves, one every 0.2 s, until the lift is full (8 places; Pak Cik's trolley takes 2;
  "Penuh!" and a buzzer when someone is left behind). With no stop queued the doors stay open,
  so newcomers on that floor walk in. A gold panel button: someone aboard wants that floor.
- Who comes (`KINDS` in `js/rules.js`): Pelajar (36 s of patience, 10 points, some in tudung),
  Pensyarah (26 s, 25), Penghantar makanan (20 s, 20, always from the lobby) and Pak Cik with a
  trolley (50 s, 15, two places). Each has a bubble with their floor (▲ up, ▼ down) going from
  green to red, with what's left as a bar. Patience runs out: they storm off up the stairs
  ("Naik tangga!") and one of five hearts is lost; five, and the game ends.
- **Power-ups** (`POWERS`, from their own seeded stream so they never shift the arrivals; the
  same for everyone in Cabaran Harian): the first after 20–30 s, then one every 18–30 s, glowing
  in the shaft at a floor for 12 s (its ring runs down, and it blinks at the end). Stopping the
  lift there (doors open) collects it. **Lif Laju** (a bolt, 10 s): the lift moves almost twice
  as fast and the doors and people are quicker; the car glows gold. **Teh Tarik** (a cup, 8 s):
  nobody waiting loses patience; their bubbles turn blue. **Nyawa** (a heart): a life back, or
  +30 points with all five.
- Points for getting someone there: their points × (1 + patience left), where riding counts
  half as much as waiting; so at most twice their points (50 for a Pensyarah).
- Arrivals come from their own seeded generator (`createSpawner`), never from how the lift is
  played: 0.35 a second at first, 0.85 by 08:00, 1.3 after 5¾ minutes, and from then on another
  0.1 a second every 1½ minutes (`arrivalRate`), so Main Bebas never stops getting busier; early
  on most come in at the lobby. A newcomer takes 1.2 s (`WALK_IN`) to walk up the corridor
  before they can get on, so nobody appears in the lift from the far end of the floor.
- **Cabaran Harian**: the same arrivals for everyone that day (seeded by the date), from 07:30
  to 08:00 on the building's clock (3 minutes, a minute every 6 s), one try. The try is used
  when the doors open (**Buka pintu**, or a tap on a floor), not when its card shows: backing
  out from the card costs nothing. Once started, leaving asks first and ends the try with the
  score so far, and a try cut off by closing the app is recorded when the game next opens.
  **Main Bebas**: endless, busier every minute, until the five lives are gone; leaving with
  points records the round. It cheers every 25 people delivered, and when the score passes the
  best on this phone.
- First round on a phone (`lif.taught`): a pulsing gold ring and a "Ketik" tag point at the
  floor to tap next (where a rider is going, else where the longest wait is), until 3 people
  are delivered.
- Screen readers and keyboards: each floor has a real button over its drawn one (unseen; a gold
  ring when focused), read as the floor, who waits there, a rider getting off and where the lift
  is, and pressed while it is a queued stop. Taps pass through to the canvas.
- Score limits (`lif` in the hub's `arked_games`: 50,000 points, 100 a second): a delivery is
  worth at most 50, plus 30 for a Nyawa at full lives. Main Bebas grows busier without end, but
  the lift carries at most 8 a trip, so the lift's pace is what counts: a sweeping bot over 30
  seeds scored at most 12.6 a second over a round (34 in its best 10 s) and 3,273 in all.
  Cabaran Harian about 1,800 with 3 lives lost; Main Bebas lasts about 3½ minutes.
- Sounds (`js/sound.js`, synthesised): the lift's two-tone ding, the doors, a blip as someone
  gets on, a chime as they get off (rising with quick deliveries), a grumble, a buzzer when
  full, a short fanfare for a cheer, the class bell at 08:00.
- Rules in `lif/js/rules.js` (unit-tested, including a bot that reaches 08:00 on 15 to 27 of 30
  dailies, and each power-up); the round's decisions (the daily try, leaving, cheers, the
  first-round hint) in `lif/js/round.js` (unit-tested); drawing in `js/scene.js` (2D canvas).
  `?debug` exposes `window.__lf`.

## Uji Minda

- A campus IQ test, after a standalone reference page: 20 questions over 8 cognitive domains
  (Abstrak, Visual & Spatial, Numerik, Memori Kerja, Logik, Kelajuan Pemprosesan, Verbal,
  Pemikiran Kritis), 2-3-3-3-3-2-2-2 of each, in 10 minutes. Memori Kerja's three are always: a
  word shown for 5 s before the first question and asked at question 19 or 20 (Ingatan
  Tertunda), the digit at a position (Kedudukan Digit), and one other memory task, any of the
  nine (Simon Says, the squares, digits, objects, …). No answers are shown during or
  after the test: only the score, the IQ estimate and how each domain went.
- 69 question patterns (`uji-minda/js/bank.js`), each making a fresh question from a seeded
  random source: matrices, XOR/AND/OR grids, rotation, mirrors, paper folding, cube nets, number
  series and pyramids, made-up operators, memory (digits forward and backward, squares, Simon,
  objects, n-back, pairs), logic puzzles, Stroop, quick comparison and verbal analogies. Kinds of
  answer: choices (words or pictures), typed (digits or letters), squares to pick, numbers
  pressed in order, and a tap on the one left arrow.
- Memory questions show their picture first ("Hafal paparan ini") for 3–6 seconds, then hide it.
- Shapes are drawn as small SVGs (never text symbols, which some phones turn into emoji); grids
  and charts use the theme colours, so AppsWarga's theme and dark mode apply.
- **Cabaran Harian**: the same 20 questions for everyone that day (seeded by the date), one try,
  used when **Mula** on its start card is pressed (backing out from the card costs nothing).
  Kept on the phone (`uji-minda.daily`, saved after every answer) and in Arked Warga's
  progress; sent with the daily mark (a `23505` reply counts as sent); a try cut off by closing
  the app is recorded when the game next opens. **Main Bebas**: 20 new questions every time.
- **Langkau** skips a question; **Tamat**, ‹ or the phone's Back ask first, then end the test and
  record it with the answers so far.
- Result: the **Anggaran IQ**, marked as for fun, on the usual scale (average 100, SD 15). It
  assumes a typical player gets 12 of 20 right, give or take 3.5 (`MEAN_CORRECT`,
  `SD_CORRECT` in `rules.js`): 12/20 is 100, 16/20 about 117, 20/20 about 134. Once 14 or more
  are right, time left counts for up to one more correct answer. Shown between 70 and 145, with
  a rank and "Lebih tinggi daripada sekitar N% orang" from the same normal curve, so the two
  always agree. Adjust MEAN_CORRECT and SD_CORRECT once real scores show how people do. Then
  correct answers, points and time, an 8-axis radar chart and a bar for each domain.
- Points for the board: 10 a correct answer, plus 1 for every 30 seconds left (at most 20) once
  14 or more are right: at most 220. An answer only counts 0.6 s after its question shows
  (`MIN_ANSWER_S`), so a test earns at most about 19 points a second (the limit is 30).
- Rules in `uji-minda/js/rules.js` and the questions in `uji-minda/js/bank.js`, both
  unit-tested: every pattern at every level over 200 seeds gives an answerable question, the same
  seed gives the same test, and the points stay within the limits. `?debug` exposes
  `window.__um`.

## Sudoku

- Fill every row, column and 3 × 3 box with 1 to 9. Tap a cell, then a number; **Pensel** for
  notes, **Padam**, **Buat asal** (never a mistake or a hint), **Petunjuk** (three a game: the
  selected cell, else the open cell with the fewest candidates). Arrows, 1–9, 0 / Backspace, N,
  U or Ctrl+Z, H and P on a keyboard.
- Every number is checked as it goes in: a right one is locked and clears that digit from the
  notes in its row, column and box; a wrong one shows red and is a mistake. Three mistakes end
  the game (the answers then show faintly). The selected cell's row, column and box are tinted,
  and so is every cell with its number; the pad shows how many of each digit are left. A row,
  column or box done flashes gold; a solved puzzle sweeps gold across the board.
- **Puzzles are made in code** (`sudoku/js/generator.js`), so the same seed makes the same
  puzzle on every phone: a seeded solution, then cells taken away in symmetric pairs while the
  answer stays unique. A human-style solver rates them: singles (tier 1), or also pointing /
  claiming and naked / hidden pairs (tier 2); every puzzle is solved by logic, no guessing.
  Mudah 36–40 cells given, Sederhana 30–34 (singles only for both), Susah 26–29, Pakar 24–27
  (always needs a tier-2 step). Attempts are counted, never timed (at most 200; Pakar needs about
  17 on average, 148 at worst over 2,000 seeds; about 14 ms, 110 ms at worst on a laptop), and
  the game screen shows before the puzzle is made. **Changing the generator (or
  `GENERATOR_VERSION`) changes which puzzle falls on which day**; the tests pin three days.
- **Cabaran Harian**: one puzzle a day for everyone, its level by weekday (Ahad Pakar, Isnin
  Mudah, Selasa Sederhana, Rabu Susah, Khamis Sederhana, Jumaat Mudah, Sabtu Susah), numbered
  from 28 November 2026. Saved after every move (`sudoku.daily`), so leaving or closing the app
  resumes it later that day; the clock keeps running (as in Duga Kata). A save that doesn't match
  the day's puzzle is dropped. Sent with the daily mark, so the database keeps one a day.
  **Main Bebas**: any level; its clock counts only time played (paused when the page is hidden,
  AppsWarga goes to the background, or a dialog is open), and leaving it part-way asks first and
  drops it. Jeda hides the numbers.
- Points: the level's base (Mudah 200, Sederhana 400, Susah 700, Pakar 1,000) plus a time bonus
  of the base again, shrinking to nothing at par (5, 10, 15, 20 minutes), × 1 / 0.8 / 0.6 for
  0 / 1 / 2 mistakes, × 0.85 for each hint; at most 2,000. A lost game is 0 and still counts as a
  play. A perfect solve (no mistake, no hint) is an **Anugerah Dekan**. The board's 100 a second
  follows from taps: each open cell needs two (the cell, then the number), so even at 0.25 s a
  tap the fastest Pakar solve (54 open cells) takes about 27 s, about 74 a second at most.
- The **Markah** between the mistakes and the clock shows the points if the puzzle were finished
  now: it falls with time and drops with each mistake or hint.
- Sound, all synthesised through a soft room reverb (`sudoku/js/sound.js`, no files):
  **Bunyi** (a wood-block tap to pick; a marimba note for a number, its own pitch for each digit,
  1 low to 9 high; a kalimba tick for a note; a soft bonk for a mistake; a marimba run when a row,
  column or box is done; a small fanfare with a bell and a gong for a solve) and **Muzik**, each
  its own switch. **Lagu** picks one of three original loops, and plays a few seconds of it when
  picked: **Lo-fi** (electric piano chords, a soft swung beat), **Gamelan** (a five-note slendro
  scale: saron, bonang, kenong and gong) and **Ceria** (bright marimba over a light groove). The
  music plays only while a puzzle is on: it stops on Jeda, off screen, on leaving and at the end.
- Rules in `sudoku/js/rules.js`, the generator in `generator.js` (both unit-tested). `?debug`
  exposes `window.__sd` (it fills cells through the same input as a tap).

## Raja Ping Pong

- Table tennis in 3D against seven bots, each with its own way of playing rather than just more
  speed (`raja-ping-pong/js/ai.js`): **Amin** (Pemula: slow, high, often off), **Cikgu Rosnah**
  (Penghadang: blocks everything back, rarely misses), **Danial** (Pemukul: fast flat drives,
  smashes anything high), **Pak Cik Kassim** (Pemotong: heavy backspin chops from deep, now and
  then a chop with no spin), **Mei Ling** (Peloop: heavy topspin loops), **Arjun** (Serba Boleh)
  and **Sang Raja** (Juara: the right stroke for each ball, aims away from you, varies depth and
  spin). Each is numbers (steadiness, reach across, reaction, power, spin, width, how smart its
  placement is) and a stroke mix per kind of ball (high, short, backspin, topspin, other).
- **A ladder**: each bot unlocks when the one before is beaten; beating Sang Raja crowns you
  ("Anda Raja Ping Pong!"). Each first win also gives a **bat** (`BATS` in `js/rules.js`):
  trade-offs of speed, spin and control (Getah Lekit, Benteng, Karbon Kilat, Getah Bintil, Kayu
  Hinoki), with Seimbang Emas and Pedang Raja as prizes for the last two. Bats never change the
  points a match earns. Progress, bat and settings stay on this device (`raja-ping-pong.*`).
- **Cabaran Harian**: the same opponent for everyone that day (one of the middle five, picked
  from the date, with a seeded first serve), one set, one try. The try is used at **Mula**, so
  backing out of the opponent's card costs nothing; leaving after that, or the app closing,
  counts as a loss. Sent with the daily mark (`p_daily`, a `23505` reply counts as sent). It
  neither needs nor opens the ladder.
- A match cut off (the app closed, a reload) counts as lost when the game next opens
  (`raja-ping-pong.live`), as leaving does.
- **Strokes by swipe**: your bat moves to the ball by itself; you swipe as a ring closes on the
  ball where you'll take it. Up: **Topspin**; up quickly: **Loop**; up quickly at a high ball:
  **Smash**; down: **Tolak** (push); down long or quickly: **Potong** (chop); a tap or a sideways
  swipe: **Blok**. The swipe's angle aims (45° to a corner). Serves: up **Laju** (long, topspin),
  down **Potong** (short, backspin), sideways **Sisi** (sidespin), a tap **Biasa**.
- **Stroke buttons** (on by default, "Butang pukulan"): three in each bottom corner, one up at
  the outer edge and two below, acting as the finger lands. Left (defence): **Blok** over
  **Tolak**, **Potong**; right (attack): **Smash** over **Topspin**, **Loop**. Serving, they turn
  into the serves: **Biasa** over **Potong**, **Sisi ←**; **Laju**, **Sisi →**. The answer to
  the incoming spin is lit gold.
- **Keyboard**, laid out like the buttons: **Q** over **A S** (left), **O** over **K L** (right),
  Space also for the top-left one (Blok, Biasa); ← → aim; Esc pauses (not P, next to O). The
  key shows on each button where there is a mouse.
- **Timing** (real time from the ideal contact): within 0.085 s **Tepat** (half the error), within
  0.19 s Baik, earlier Awal (the bat waits for the ball), later than 0.055 s Lewat, past 0.13 s the
  ball has gone by. A swipe more than 0.95 s early is ignored.
- **Physics** (`js/physics.js`, 240 Hz fixed step, real table and ball in metres): gravity, drag
  and a Magnus force that levels off at high spin, so topspin dips and backspin floats; a bounce
  with friction at the contact point (a hollow ball), so topspin kicks on and backspin checks; a
  swept net (no smash tunnels through) whose tape lets a ball trickle over or drop back; edge
  balls count. The game runs at half speed (`TIME_SCALE`) so a phone can answer real pace.
- **Spin matters**: each stroke handles incoming topspin and backspin to a degree
  (`STROKES[].handle`); the rest tips the ball up (topspin) or down (backspin) and speeds or kills
  it. So a drive into a heavy chop finds the net, a loop or push lifts it; a push against a heavy
  loop flies long or sits up to be smashed, a block or chop keeps it down; a smash needs a high
  ball. The tests check this counter matrix. The trail shows the spin (orange topspin, blue
  backspin, violet sidespin) and a chip names it, with what answers it when Panduan leret is on.
- **Rules** (`js/rules.js`): a serve bounces on the server's half, then the receiver's; a let
  when it touches the net and lands good; one bounce then the other side must hit; games to 11
  by 2, serve every 2 points and every point from 10–10, the first server swapping each game.
  **Format**: one game, or the best of three. Shots are planned to land on a target
  (`planShot`, bisection through the same physics) and then bent by spin and timing errors.
- The rally engine (`js/engine.js`) serves, flies the ball, tells the umpire each bounce, plays
  the bots and your swipes; tests play bot against bot through it (the champion always beats the
  beginner, the chopper's returns carry heavy backspin and a flat hitter nets against it).
- Score: only a win scores: the bot's maximum (100, 200, 300, 400, 550, 750, 1,000; × 1.5 for a
  best of three) less up to half for the points it took, so at most 1,500. Every point takes at
  least about 2 s (the 1.3 s after a point, the 0.42 s toss, the flight) and a win needs 11
  points (22 in a best of three), so under 45 a second; the board allows 50. Leaving a match
  under way asks first and counts as a loss. Every match goes to `arked_record`.
- 3D with Three.js (`shared/vendor/`, fetched while the home screen shows): a hall with a
  red-brown court, surrounds, a crowd in the stands, the blue table, its net, and the bot as a
  little player in their colours (a tudung, a songkok, a headband or a crown) who shuffles across,
  swings, cheers and sulks; your bat swings each stroke's shape. Synthesised sounds
  (`js/sound.js`): the ball on the table and off the bat (a crack for a smash), the net, the
  crowd. **Gelang masa**, **Panduan leret** and **Bunyi** can be switched off.
- `?debug` exposes `window.__pp`, and `?debug=auto` lets a bot play for you; a debug match is a
  test, so it scores nothing and unlocks nothing.
