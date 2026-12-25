# Handoff: shorelines, water colour, foam, turns, hold-downs, tips toggle

Written 2026-12-25 for the next agent or model. Read this first, then `README.md` and `NOTES.md`.

## 1. Status

- Repo: `AllBallBearings/surf-breaks-vr`. Branch `shorelines-water-and-turns`, created from `origin/main` at `d028ade` (the merge of PR #6).
- **All six requests are built and checked on a desktop** (4.1 to 4.6). `README.md` and `NOTES.md` are updated.
- The work is in a pull request from this branch to `main`.
- Needs a real Quest 2: frame rate with the new water and foam, the VR menu (now 17 rows), a cutback by leaning, how a 15–20 s hold-down feels, and from PR #6 the squat/sit ride ending with tracked hands.

## 2. The request, verbatim

> I've merged that.
>
> * for the Nazare break, the orientation is a bit off. I've included a pic of map of the area and how the break is oriented relative to the shore and channel. I think the cliffs and lighthouse could look a little more detailed and realistic. I'm seeing too the other breaks like Jaws and Mavericks too, that the end of the cliffs have a blunt edge that almost looks like a glitch but is just really bad graphics and don't look natural and realistic. the cliffs and shorelines, especially down near the water at all locations could have a bit more detail. I've included a pick of Jaws but you can research photos for that and the others
> * please make the color and clarity of the water match more to each location based on photos and data about the nature of the water and runoff, sea-churn, etc. Also the white water and foam that remains after a wave washes to shore and in the break zone should be a bit more intense based on the size of the swell, waves, and the breaks.
> * make sure that full turns and cutbacks are possible based on leaning and turning in both VR and keyboard controls.
> * the bigger the swell and some of the harder locations should also result in a deeper and longer hold down on a wipeout and surfacing in a foamy break zone should be expected in 'code red' conditions, etc.
> * add an option to turn off the onscreen tips and descriptions too with them on by default but once the user learns the controls, it's more immersive to be able to have them off

### The two attached pictures

They are not in the repository. **Ask the user to attach them again if you need them.** What they show:

**Nazaré map** (up = inland/east, left = north, right = south):
- Norte Beach is a long pale beach on the left. It runs toward the right and slightly seaward, up to the headland.
- The lighthouse stands on a narrow, pointed headland tip to the right of the break. Past the tip the coast drops sharply back inland to a bay with Nazaré Beach and the town. The town sits on and behind the headland.
- "Highest waves" sit just off the beach, slightly left (north) of the lighthouse tip and seaward of it, close in.
- The deep canyon is on the right and seaward side and runs right up to the headland.
- Two swell arrows: one from the left/seaward over the shelf, one up out of the canyon bending left. A shore current runs along Norte Beach toward the lighthouse, then turns out to sea into the peak.

**Jaws photo:** scalloped bays between irregular points. Dark layered basalt and red-brown soil, with green vegetation spilling down it. Nearly flat grassy tops with scattered shrubs and a distant rising slope. Dark rounded boulders at the base. Ragged white surf lines and foam streaks on deep blue water. The points taper into low rock ledges, with more headlands receding into the distance.

## 3. Project orientation

- Three.js + WebXR, static files, no build step. Serve the repo root and open `index.html`.
- Useful URLs: `?test=1` exposes `window.G`; `&cover=1` shows the menu view; `&lite=1` forces the headset path; settings can be passed too, e.g. `?test=1&spot=nazare&size=2`.
- Axes: **+X is toward shore, +Z is the surfer's right when facing the beach.** At Nazaré +Z is south (lighthouse, canyon) and −Z is north (Praia do Norte). `dir` is −1 for a left, +1 for a right. In `headland.js`, bearing `a = 0` is straight in and positive is to the right.
- Rides end near x = 190–228 m and the wave has fully faded by about 360 m. Boats sit at `z = dir * ~180–219`, x 144–219. New land must stay clear of both.

### Rules that break things if ignored

1. The wave shape exists twice: `js/sim.js` `hs()` and `js/glsl.js` `hsv()`. They must stay identical.
2. The water shader exists twice in `js/ocean.js`: `FS` (desktop) and `FS_LITE` (headset). Every colour or foam change goes in both.
3. The underwater colour appears in several places: the end of both water shaders, the sky and reef shaders in `js/world.js`, and the murk in `js/wipeout.js`. Change them together.
4. The Quest 2 budget is tight. Prefer uniforms and per-vertex work over extra texture reads.
5. The female surfer must always be dressed. Do not render or open images of the bare body mesh; `tools/test-surfers.mjs` checks suit coverage numerically.

## 4. Task plan, with exact places

Line numbers are for this branch as it stands.

### 4.1 Nazaré layout, cliffs and waterlines: DONE

- `js/headland.js` is rewritten. Each coast is a list of points `[x, z, land height, beach width]` joined by a curve, so it can double back. Slices run inland from it and stop at the ridge where two sides of a point meet; `land()` gives the same height from either side.
- Nazaré follows the map: Norte Beach on the left leaning out to a narrow lighthouse point near x 281, z 222, then back to the bay and town beach. Jaws has scalloped bays, ledged points and gulches; Mavericks runs down into a reef of rocks. Every coast runs on to |z| = 2700, so there is no cut end.
- New land kind -4 in `js/coast.js` is a strip of moving surf lines on the water in front of every shore, driven by `uFroth`. Tahiti and O‘ahu use it too.
- Checked: rides at Nazaré end within 131 m to the side and boats stay within 219 m, while the nearest rocks start about 245 m toward shore.
- From high above, the surf lines repeat visibly. It does not show from the water.

### 4.2 Water colour and clarity per break: DONE

- Data in `js/breaks.js`: `tint` (clean water), `mud` (colour of what hangs in it), `silt: [density at the break, density at the shore, where the change begins in metres]`. All of it worsens with swell size (`worse` in `lineup()`, `js/main.js`).
- `SILT` in `js/glsl.js` turns that into a density at any point. It is worked out per vertex (`vSilt`) and used by both water shaders. The seabed, underwater sky and wipeout murk use the density at the break.
- The colours are judged from descriptions and general knowledge, not measured data (section 5).

### 4.3 Leftover foam: DONE

- `churn` per break and the wave height give `uFroth`, 0 to 1. It slows foam decay in `js/foam.js`.
- `WAKE` in `js/glsl.js` draws the trail outside the foam solver's 102 m window and the wash near shore. The solver starts new cells from the same function, so there is no seam.
- Known and older than this work: at a distance, the next wave of a set at Mavericks shows a green stripe between two foam lines. `origin/main` does it too.

### 4.4 Full turns and cutbacks: DONE

- Cause: a cutback goes down the face, past the beach and round to the whitewater. The old code stopped the board at the beach direction, so it could never happen.
- Now (`js/sim.js`, `cut` and `room`): holding a lean of at least .55 toward the beach carries the turn on round while the shoulder is open, and closes it off near the pocket.
- The on-screen camera follows the board further round. In a headset it follows less, at the old speed limit, for comfort.
- `tools/test-turns.mjs` is new. It does a cutback and the turn back at every break, size, direction and help level, with key and headset smoothing: 252 of 252 pass; before the change it was 0 of 252. Also done with real key presses in Chrome at Sunset and Nazaré.

### 4.5 Longer, deeper hold-downs: DONE

- `start()` in `js/wipeout.js` works out `sev` (0 to 1) from wave height, the break's `hold` and how you fell. `k` stretches every stage and `deep` sets the depth.
- Simulated results: about 7 s on the smallest days, 9–17 s in the middle, 15–18 s at Code Red (11 s at Pipeline and Sunset). About 8 m down at Nazaré; shallow reefs stop you sooner. In the worst ones the next wave of the set goes over you too.
- The skip (Space, or A / X, after 2.5 s) still works. The result now says how long you were held.

### 4.6 Tips on/off: DONE

- `tips` setting, on by default, in the page menu ("On-screen tips") and the VR menu ("Tips"). Off silences everything sent through `say()`.
- The ride or wipeout result still shows its headline and numbers, without the hint lines.
- The VR menu went from 8 to 9 rows a column to fit it.

### 4.7 Land behind the breaks (asked for later): DONE

- The user asked for researched, awe-inspiring terrain behind every shore. `tools/bake-land.py` now ray-marches real elevation tiles for all seven breaks and colours them from satellite photographs (only the 2016 layer, whose licence allows any use with credit); see the table in `NOTES.md`.
- To change one: edit its row in `P`, preview with `PREVIEW=folder`, bake, and keep `LAND` in `js/main.js` equal to `top`. Do not commit the tiles.

### 4.8 Wave faces against the surfer (branch `true-wave-faces`)

- The user felt the faces were too small beside the surfer. See "Wave faces against the surfer" in `NOTES.md`: lower line on big waves, wedges that keep their size, record-based heights at Mavericks and Nazaré, and heights in feet.
- Still to judge in a headset: whether the wall now feels right. If not, the next thing to try is the view, not the size.

### 4.9 Small days (branch `true-wave-faces`)

- New `Small` size at Pipeline, Teahupo'o, Sunset and Waimea only. See "Small days" in `NOTES.md`.
- The tests now cover it: 200 drops, 150 rides and 300 cutbacks. In `test-turns.mjs` the surfer crouches on small days, with the eyes at the height the game gives that crouch.
- Still to judge in a headset: how tight the small barrels feel at real standing height.

## 5. Research so far

One round of searches. It was thin: no measured visibility for any break, and nothing useful on Teahupo‘o, the look of the Pe‘ahi cliffs, or Nazaré's geology. These come from search summaries; I have not opened the pages themselves.

- Nazaré: NASA describes a green plume reaching about 10 km offshore, and research linking such plumes on this coast to large waves more than to rainfall. The canyon focuses waves that bend toward North Beach. <https://landsat.visibleearth.nasa.gov/view.php?id=149486>
- Nazaré: the Portuguese Hydrographic Institute studied dark grey sea foam at Norte Beach, tied to spring tides and waves over 4 m. Supports dirtier, longer-lasting foam there. <https://www.hidrografico.pt/documents/2627/P_6.pdf>
- Nazaré: the fort stands on cliffs with sea on its north, west and south sides, which supports the narrow point on the map. <https://en.wikipedia.org/wiki/Fort_of_S%C3%A3o_Miguel_Arcanjo>
- Mavericks: one old, informal dive report describes cold green water where 6 ft of visibility is decent. <https://s3.us-east-1.amazonaws.com/zagwap.com/seahunt/mavricks/b030305MacericksDive.htm>
- Maui: north shore gets brown-water advisories after heavy rain; not specific to Pe‘ahi. <https://www.staradvertiser.com/2019/01/31/breaking-news/brown-water-advisories-issued-for-maui-beaches/>
- Waimea: brown-water advisories, one tied to the river mouth opening. <https://www.staradvertiser.com/2013/05/29/breaking-news/state-issues-brown-water-advisory-for-waimea-bay-keehi-lagoon/>
- Hold-downs: 20–50 ft deep in big surf (<https://en.wikipedia.org/wiki/Big_wave_surfing>); 20 seconds at Mavericks in December 2023 (<https://www.yahoo.com/lifestyle/watch-surfer-survives-20-second-200000461.html>); over 30 seconds at Nazaré (<https://www.outsideonline.com/outdoor-adventure/water-activities/naxto-gonzalez-big-wave-surfing-nazare/>). Most surfers never exceed 10–15 seconds. These are anecdotes, not averages. Real durations are probably too long to be fun, so compress them.

Still worth researching: photos of Pillar Point, the Nazaré headland from the north, Teahupo‘o water, and clarity at Pipeline/Sunset.

## 6. What is left

1. The Quest 2 checks listed in section 1.
2. Review and merge the pull request.

## 7. Testing

```bash
node tools/test-session.mjs
```
```bash
node tools/test-water.mjs
```
```bash
node tools/test-ride.mjs
```
```bash
node tools/test-surfers.mjs
```

```bash
node tools/test-turns.mjs
```

They are independent, so they can run at the same time. `node tools/test-ride.mjs -lean` prints turning ranges only; it does not pass or fail. `test-turns.mjs` takes break names to run only those.

**Screenshots.** `tools/shot.py` runs the real game in Chrome and tiles views into one image (needs Playwright, Pillow and Chrome). Serve the repo with `python3 -m http.server 3000`, then for example:

```bash
printf 'spot=nazare||||free([-250,260,0],[250,0,120],75)' | python3 tools/shot.py /tmp/nazare.jpg 800 480 1
```

Each view is `query||setup js||camera js`; separate views with a line containing only `%%`. Camera helpers: `free(position, target, fov)`, `orbit(azimuth, elevation, distance)`. Setup helpers: `run(frames)`, `toRide(seconds)`. High views show a pale band beyond the land; players never see from there, so judge from water level too.

**Check before calling it done:** all 7 breaks at small and Code Red size; `lite=1` as well as desktop; both menus; phone layout; no console errors; and the old Tahiti/O‘ahu breaks for regressions. A headset frame-rate check needs the user.

## 8. Working with this user

- Chat replies in "caveman" style: terse fragments. Code, commits, PRs, warnings and confirmations in normal prose.
- Do not commit, push or open a PR unless asked. PR #6 is merged, so new work stays on this branch and needs a new PR.
- Play `afplay ~/smw_pause.wav` when a task finishes and you are waiting for input.
- Say plainly what was and was not checked, especially anything that needs a headset.
- Another session may be using port 8792; leave it running.
