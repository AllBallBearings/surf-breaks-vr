# Surf Breaks VR

First-person big-wave surfing in WebXR and three.js, with no build step. Ride Teahupo'o, Pipeline, Waimea Bay, Sunset Beach, Nazaré, Jaws or Mavericks. The environments are artistic interpretations of the breaks.

## First session

For a tour, choose **Teahupo'o**, **Heavy**, **Golden hour**, **Scattered** and **Offshore**. Press **Watch ride** to follow an automatic run. Drag to look inside the tube or check the board. Press Esc or **Back to menu** when you're ready.

For your own ride, select **Assisted** takeoff, **Guided** assistance and **Play on screen** or **Surf in VR**. Assisted takeoff paddles into the first wave and stands you up. You take over the line, turns and speed. Manual takeoff starts in the lineup facing out to sea.

Use the arrows by the break name to change locations. **Session** controls the swell, lighting, wind, boats and takeoff. **Surfer** picks a male or female surfer, skin tone and suit color, and sets direction, steering, assistance, stance, comfort, headset resolution wipeouts and on-screen tips. Everyone wears a wetsuit in the cold water at Nazaré and Mavericks. Elsewhere it's boardshorts or a two-piece swimsuit. The wind shapes the wave: offshore ripples the lip and blows spray back over it, glassy days stay smooth, and onshore makes the lip lumpy. The browser stores your choices locally.

## Sound

Use **Sound** before entering the water or the speaker button during screen play and **Watch ride**. In VR, press **B / Y** and point at **−** or **+**. Press **B / Y** again to resume the same ride. Volume changes apply immediately and save locally. Zero mutes a channel. **Reset sound** restores the defaults.

| Control | Default | What you hear |
|---|---:|---|
| Master | 80% | The full mix |
| Waves & foam | 90% | Breaking waves, land echoes, barrel, spit, surface foam and underwater churn |
| Wind | 70% | Gusts and air moving past your head |
| Board & surfer | 90% | Paddling, foot placement, board, turns, splashes, impacts and breathing |

Headphones make it easier to follow the breaking lip when you turn your head. See [sound design and sources](SOUND.md) for the differences between breaks.

## Running the game

Host this folder as a static site. Include index.html, style.css, .nojekyll and the assets, js and vendor directories. With GitHub Pages, choose **Settings → Pages → Deploy from a branch** and select your intended release branch and its root folder. Open the HTTPS address in Meta Quest Browser. WebXR needs a secure context.

For local desktop testing, run `python3 -m http.server 3000` here and open http://localhost:3000. Opening the HTML as a file will prevent module and asset loading.

## Controls

| Action | Headset | Keyboard and mouse |
|---|---|---|
| Paddle | Pull both hands past your hips or push a stick forward | Hold W |
| Duck dive under pitching waves | Push both hands forward & down, duck head, or squeeze trigger/grip | C (or Left Trigger) |
| Spin board in lineup | Pull one hand back while pushing the other forward, or stick left/right | Hold A / D (S sits back up) |
| Stand when you feel the buzz | A / X or rise | Space |
| Carve / throw tail | Weight shift, arm tilt or stick left/right | A / D |
| Cut back toward the whitewater | On the open shoulder, lean toward the beach and keep leaning | Hold A or D toward the beach |
| Drive ahead of the lip | Lean or push the stick forward | W |
| Tuck, then extend to pump | Crouch or squeeze and release a trigger | Hold and release S |
| Stall to fall deeper into the tube | Weight back, stick back, grip or drag a hand on the wall | C (while riding) |
| Fine rail or trim input | Small stick movements | Hold Shift with a direction |
| Look around | Turn your head | Drag, Q / E for side glances, R for behind |
| Recenter | Click a stick | F or double-click |
| Stay inside after a ride | Pull a stick back once you sit down | S |
| Paddle back out after a ride | Paddle, or wait about 8 seconds | W, or wait about 8 seconds |
| Surface after a wipeout | Paddle, A / X to skip | Hold W, Space to skip |
| Watch the ride again | B / Y, then Replay ride | V, or Watch replay |
| Menu | B / Y pauses, point and select, Paddle out restarts | Esc leaves |

**Stick only** steering ignores weight shifts, arm tilt and hand drag. It keeps head tracking and hand animation. For seated play, use it with Assisted takeoff. Clear space around you before swinging your arms. Use the softer wipeouts and comfort vignette while getting familiar with the ride. Full spin rotates your view during falls. Stop if you feel uncomfortable.

Bigger waves and heavier breaks hold you under for longer: about 7 seconds on a small day and up to 20 or so at Code Red. The skip works after 2.5 seconds.

If the lip touches your head or body, the ride is over. Crouch under it, or stay ahead of it. On screen the surfer leans and crouches with your steering and ducks under a low roof. In a headset you have to duck yourself.

Once you know the controls, turn **On-screen tips** off in the **Surfer** tab, or **Tips** in the headset menu.

When a ride ends, the surfer relaxes, squats and sits down on the board. If the ride ended close to the reef, the rest is short and there is no option to stay. On screen, look straight down to see your own head and shoulders.

On touch screens, slide the left pad to vary rail pressure. Use the right buttons for paddling, duck diving, standing, driving, tucking and stalling. Drag the water to look around. With a standard desktop gamepad, use the left stick for carving and trim, right stick to look, right trigger to paddle/drive, left trigger to duck dive/stall, bottom face button to stand and right face button to tuck.

## Replay

Every ride is recorded, including automatic ones. When it ends, press **V** or **Watch replay**, or choose **Replay last ride** on the menu.

| Key | Camera |
|---|---|
| | **Director** cuts between the others by itself |
| 1 | In the water, in front of the wave |
| 2 | Beach, through a long lens |
| 3 | Spectator boat |
| 4 | Inside. Under water behind the wave, looking out through the face at the surfer |
| 5 | Drone. Drag to circle |
| 6 | Overhead |
| 7 | Behind the wave |
| 8 | Follow, close behind the surfer. Drag to circle |
| 9 | On the nose of the board |
| | **Surfer** shows what you saw. Click it, or use the arrow keys |
| | **Barrel** looks out along the face from deep in the tube. Click it, or use the arrow keys |

Left and right step through the cameras. Space pauses, S changes the speed (1×, ½×, ¼×), comma and period jump two seconds, R starts again and Esc leaves. In a headset, A / X changes camera, the trigger pauses, the grip changes the speed and B / Y leaves. There are no long lenses, overhead or board cameras in a headset, because they are uncomfortable to look through.

The replay lasts until the next ride ends, you reload the page, or you change the break, swell, direction or wind.

## Tuning and tests

- `node tools/test-audio.mjs` checks the sound bank, contacts, foam and acoustic paths across breaks, wind, swell sizes and directions.
- `js/breaks.js` defines the size, reef depth, natural direction, section timing, water color, silt, leftover foam and hold-down strength at each break.
- `js/conditions.js` holds the directional spectra, wind presets and light settings. `js/sun.js` handles the environment map. `js/coast.js` builds the near beach and the shared plant, rock and cliff material. `js/headland.js` builds the shores at Nazaré, Jaws and Mavericks from a line of points along the water.
- `js/sim.js` and `js/glsl.js` share the surface coefficients. The cross-sections come from `tools/bake-wave.mjs`. `js/foam.js` evolves foam on the GPU. `js/droplets.js` simulates airborne water and the air it drags along, `js/trail.js` keeps the line the board cuts, `js/cast.js` gives the surfer and boats their shadows and reflections on the water, and `js/spray.js` handles hand splashes. `js/replay.js` records rides and places the cameras. `js/body.js` and `js/rider.js` solve poses and deck contact. `js/suits.js` cuts the swimsuit and wetsuit and lists the colors.
- `node tools/test-session.mjs` asserts 200 assisted drops and input behavior. `node tools/test-ride.mjs` reports the outcome of 150 longer rides with varied assistance and wave seeds. Wipeouts are possible. `node tools/test-surfers.mjs` checks both body meshes and what each suit covers. `node tools/test-turns.mjs` tries 300 cutbacks and the turns back; add break names to test only those. Use `node tools/test-ride.mjs -lean` for carving and stall diagnostics.
- Example URL options include `?spot=teahupoo&size=1&dir=left&assist=0&start=drop&wind=offshore&time=gold&clouds=scattered&crowd=1&steer=stick&surfer=female&dye=2&tips=0`. Suit colors run from 0 to 7. Time accepts dawn, day or gold. Cloud cover accepts clear, scattered or squall. Wind accepts glass, offshore, trade or onshore.
- The baked assets are included. To regenerate the extra skies run `sh tools/bake-skies.sh` with GCC, OpenMP and ImageMagick installed. The original bake sequence is bake.c, bake-reef.c (0–5), bake-foam.c, bake.py, bake-board.py and bake-body.py with MakeHuman data. bake-surfers.py makes the second body, heads and hair from the same data, and bake-land.py draws the land behind every break from real elevation and satellite photographs. bake-fluid.c and bake-fluid.py provide the impact simulation and bake-boil.c provides churning foam.
- Quest and Pico browsers load a lighter build of the water, sky reflections and spray automatically (`js/device.js`). Add `?lite=1` to preview it on a computer, or `?lite=0` to turn it off.
- For slower headsets choose **Smoother** before entering VR. Resolution and spray density also adapt to missed frames. See [the visual assessment and hardware checklist](NOTES.md).

## Credits

three.js (MIT). MakeHuman base mesh and body shapes (CC0) with a custom rig, shorts, suits and painted skin. Barlow Condensed Bold Italic by the Barlow Project Authors (SIL Open Font License, included in assets). The game art is procedural.

The land behind each break is drawn from [Terrain Tiles](https://registry.opendata.aws/terrain-tiles) elevation, assembled by Mapzen. United States 3DEP (formerly NED) and global GMTED2010 and SRTM terrain data courtesy of the U.S. Geological Survey. Europe terrain data produced using Copernicus data and information funded by the European Union - EU-DEM layers. Global ETOPO1 terrain data U.S. National Oceanic and Atmospheric Administration. Its colours come from [Sentinel-2 cloudless 2016](https://cloudless.eox.at) by EOX IT Services GmbH (contains modified Copernicus Sentinel data 2016), used under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) and changed: recoloured, relit and drawn from the side.

## Rebuilding the ripple, spray and coast assets

The checked-in assets are ready to play. For development, run these commands from the repository root.

| Command | Output |
|---|---|
| `node tools/bake-wave.mjs` | Wave sections with curvature and strain for foam and droplet emission |
| `python3 tools/bake-ripples.py` | Gravity and capillary slopes, compression and displacement, using NumPy |
| `node tools/bake-film.cjs` | Tileable wet skin surface data |
| `DEM=folder python3 tools/bake-land.py` | Mountains and hills behind each break. Needs NumPy, SciPy, Pillow and curl, and downloads about 61 MB of elevation and satellite photo tiles to `folder` once |
| `node tools/bake-grove.cjs` | Palm fronds, trees and beach plants, using the optional Node package `@napi-rs/canvas` |
| `node tools/test-water.mjs` | Checks the ripple loop, wave table, dispersion, peel direction and calm water inside |

See [simulation details and references](NOTES.md#second-pass-using-the-barrel-and-beach-references) for how these fields are used in the game.
