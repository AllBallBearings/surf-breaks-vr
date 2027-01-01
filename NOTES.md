# Visual assessment and expo checks

Reviewed the public main branch at 3dd15e8. The strongest part was already the cross-section model. It can fold the lip over the rider, test whether the head is submerged and play a baked fluid impact. Keeping that geometry shared between the board solver and renderer lets a hand enter the water where the player sees it.

| What stood out during play | Changes in this build |
|---|---|
| The flats looked almost mirror-smooth while the lip always shed spray in one direction. | Added four short directional gravity waves, finer wind-aligned surface slopes, foam drift, a wind-dependent pitching blend and a separate drag response for mist and drops. |
| The reef stayed sharply visible under the wave. The face lacked reflections of the island. | Increased absorption and refractive distortion, added reflected mountain color, and used the section's sky visibility to shade the board and body inside the tube. |
| Static lighting flattened the difference between the opening and the shaded wall. | Added three atmospheric panoramas, solar-angle presets and variable cloud cover. The reflection capture changes with the sky. |
| A camera-space cutout could detach the forearm from the shoulder. The legs twisted and the long board left the fins behind. | Reduced clipping, corrected the knee hinge, constrained the neck, added grip interpolation and load-sensitive toe deformation, and scaled the fins and deck together. |
| The boat crews were hard to distinguish and both islands used distant cards for the whole shoreline. | Added a curved near beach, wave wash, wind-flexed palms and a channel fleet with photographers, seated passengers and spotters. Boats can be turned off. |
| Looking around on screen could fight the camera. Turning to watch a section could shift the player's weight in VR. | Added persistent free look, temporary glances, pressure curves, optional stick-only steering and an assisted drop. |

## How to interpret the water

The added wavelengths run from 2.15 to 10.6 metres. Their angular frequencies follow the finite-depth gravity-wave relation ω² = gk tanh(kh), using a representative reef depth for each break. The same coefficients reach CPU sampling and GPU displacement. Smaller roughness lives in surface normals. Offshore presets delay overturning and favor a pitching lip. Onshore presets favor earlier spilling. The expanding exit plume uses a timed impulse and drag. The large wave still uses authored sections and assist-dependent peel speed. These are real-time approximations, with no live weather, measured local bathymetry or coupled air and water solver.

References consulted include [NOAA Ocean Service on wind-driven waves](https://oceanservice.noaa.gov/facts/wavesinocean.html) and [Finch, Effective Water Simulation from Physical Models, GPU Gems](https://developer.nvidia.com/gpugems/gpugems/part-i-natural-effects/chapter-1-effective-water-simulation-physical-models).

## Before a public demonstration

1. Test on the exact headset and browser to be shown. Verify sitting height, both controller hands, optical hand tracking, recenter, grip and trigger response. Check that the panel pauses the wave and that both columns select correctly.
2. Run at the target refresh rate for at least 15 minutes. Check frame timing inside the tube and during impact spray. The 72 Hz target allows about 13.9 ms per frame. Compare Sharp and Smoother before committing to a setting.
3. Inspect both eyes for clipping when looking down at the deck and turning all the way around. Check both stances, particularly with shorter and taller players. The body uses an inferred pose for untracked joints.
4. Confirm HTTPS hosting, pre-load both islands and every sky, and test returning from a wipeout. Start guests seated with Assisted, Guided, Stick only, comfort vignette and Softer wipeouts.

## Second pass using the barrel and beach references

The photo shows highlights broken up even in shelter, a warm reflection down the forearm and a considerably less regular lip. The screen captures also show the angular canopy and flat rocks visible at the end of a Waimea run. To inspect the changes, try Heavy at Teahupo'o with Offshore and Golden hour, the Pipeline menu view with Daylight, then a Code Red ride at Waimea. Look down as you exit the wave.

### Breaking water

- The original C solver already simulates liquid impact on a staggered 3D grid with FLIP. Its output gives us the crown of the splash, the advancing whitewater and droplet tracks. At runtime the game plays those data back in a moving coordinate system. The playback now uses the active section's peel speed and local wave height. Both the ride solver and the shader add three crossing disturbances to the time of breaking.
- The two unused components of the wave table now record normalized convex curvature and stretching. Curvature comes from the circumcircle through three points. Stretching uses the change in log segment length per unit breaking phase. A fast-stretching curved lip seeds foam and spray. The original geometry and collision data are unchanged in the table.
- The surface field uses a directional Fourier spectrum with a short-wave cutoff. Its angular frequencies satisfy ω² = gk + (σ/ρ)k³ before rounding to close the two-second loop. We compute horizontal compression from the determinant of the displacement Jacobian and transform the slopes by its inverse transpose, limiting compression near a fold. Two layers at different scales and speeds are sampled along the arc of the wave. This gives the overhead sheet ripples even where a horizontal projection would flatten them.
- The shader estimates the opening visible along a reflected ray with a changing ellipse. It combines directional sky reflections, thickness-dependent transmission, compression highlights and haze. This is an approximation of light transport through the barrel. The small ripples affect shading. The board responds to the larger geometry.
- Additional drops start near the moving rim or rebound from the impact. For terminal velocity u with gravity included and drag time τ, the displacement at age t is ut + (v₀ − u)τ(1 − exp(−t/τ)). Size and lifetime vary. The headset reduces the particle count if it misses frames. The splash track and card textures can repeat, and a close view may still show a hard seam at the impact.

### Rider and coast

The resting forearm mesh has been reshaped around the wrist and muscle bellies. The skin shader places a wet film, beads, grain, hair and fine tendon relief in rest coordinates so the detail stays with the skin. The untracked reach varies with stance, rail pressure and crouch. Check the inferred elbow and wrist against tracked hands on hardware.

The new beach uses layered vegetation cards, curved cutout fronds on wind-responsive palms, clusters of tilted wet lava rock and a moving swash line. The shore is split into nine sectors so views facing the sea can skip most of the geometry. Trees, terrain and breakers are still artistic interpretations. There is no measured bathymetry or simulation of an island-wide fluid volume.

### Simulation references

The SideFX [ocean workflow](https://www.sidefx.com/docs/houdini/fluid/oceans.html) and [FLIP and APIC comparison](https://www.sidefx.com/docs/houdini/nodes/dop/flipsolver.html) describe ways to combine large ocean fields with simulated breaking areas. The [Ocean Spectrum](https://www.sidefx.com/docs/houdini/nodes/sop/oceanspectrum.html), [Whitewater Source](https://www.sidefx.com/docs/houdini/nodes/sop/whitewatersource.html) and [Whitewater Solver](https://www.sidefx.com/docs/houdini/nodes/dop/whitewatersolver.html) documentation informed the choice of directional short waves, curvature-based emission, and separate treatment of airborne particles and surface foam. The game runs in WebGL 2 without Houdini.

## Third pass: Quest 2, giant waves and glassy water

- The wave surface is solved once per frame into a small float texture with one texel per grid vertex (`SURF` in `js/ocean.js`). Both eyes read that texture instead of repeating the work. Grid rows bunch up around the surfer and the breaking section.
- Displacement detail fades out when it is finer than the local row spacing, which is what made the crest and the lip look jagged. Highlights widen where the normal changes faster than the pixels can follow.
- Headset browsers use `FS_LITE`, a separate water shader. It reads sky and mountains from one small cube map and takes broad terms from the grid. Keep both shaders in step when changing the look of the water.
- In VR the foam solver spreads one step over two frames.
- Code Red is now 15 m at Teahupo'o, 12 m at Pipeline, 21 m at Waimea and 12.5 m at Sunset. A crouched surfer is about a tenth of the face. Faster waves run further in before they fade, so the tube does not collapse on a rider.
- Glass wind removes the short chop, small ripples and streaks from the flats and from inside the tube.
- The foam in front of the break stays low. Most of the visible impact is haze launched shoreward from the point where the lip lands, at roughly 20 to 60 degrees.
- Large waves have a synthesized crash with most of its energy below 120 Hz, delayed and dulled by distance. Quest 2 speakers reproduce little of that range, so check it with headphones as well.

On a desktop Mac at Quest 2 two-eye resolution, a frame inside the barrel fell from about 15 ms to 9.5 ms. That only shows the relative saving. Frame rate still has to be measured on a Quest 2, especially as the lip passes overhead.

## Fourth pass: Nazaré, Jaws, Mavericks and a second surfer

Each new break is a simplified version of what its sea floor does to the swell. None of them uses measured bathymetry.

| Break | What happens there | How the game shows it |
|---|---|---|
| Nazaré | Part of the swell bends off the Nazaré Canyon and crosses the swell on the shelf. The two add up to a wedge over sand | A tall peak that drops away quickly to the sides, mostly lefts running from the lighthouse cliff, a sand floor and cold green water |
| Jaws (Pe‘ahi) | North-west swell climbs from deep water onto a ridge of reef. Mostly rights, with a hollow west bowl | A fast right that turns into a barrel section, below green sea cliffs with no beach |
| Mavericks | A sloping bedrock ramp with a trough on each side focuses the swell on its top, about half a mile off Pillar Point | A steep drop into a bowl, then a wall, with a rock floor, offshore rocks and cold dark water |

- `wedge` in `js/breaks.js` sets how much lower the wall is away from the peak. `hs()` in `js/sim.js` and `hsv()` in `js/glsl.js` must stay identical, or the board leaves the water.
- When a ride ends, `Waves.shelter()` makes the waves behind it die before they reach the surfer. Within 100 m of the reef there is not enough room for that, so the game goes back to the lineup sooner.
- In a headset the turn back out to sea happens during a short fade, because rotating the whole view is uncomfortable.
- The head and hair are only drawn on screen, when looking down. They always cast a shadow.
- Not yet tried on a headset: the two-column menu with 16 rows, the squat and sit with tracked hands, and frame rate at the new shores.

References: [Praia do Norte](https://en.wikipedia.org/wiki/Praia_do_Norte_(Nazar%C3%A9)), [the North Canyon](https://surfsimply.com/magazine/the-riders-of-the-north-canyon), [Fort of São Miguel Arcanjo](https://en.wikipedia.org/wiki/Fort_of_S%C3%A3o_Miguel_Arcanjo), [Pe‘ahi](https://en.wikipedia.org/wiki/Peahi,_Hawaii), [NASA on Maui's waves](https://science.nasa.gov/earth/earth-observatory/mauis-iconic-waves-149818), [Mavericks](https://en.wikipedia.org/wiki/Mavericks_Beach) and [mapping of the Mavericks reef](https://sanctuarysimon.org/2007/05/high-resolution-mapping-of-mavericks/).

## Fifth pass: shorelines, water color, foam, turns and hold-downs

- **Shores.** `js/headland.js` now follows a line of points along the water, so a headland can stand out with a bay behind it. Nazaré has Praia do Norte on the surfer's left, the lighthouse on a narrow point close by on the right, and the town beach set back beyond it. The coasts at Nazaré, Jaws and Mavericks run on until haze hides them, so no cliff ends in a cut edge. All seven breaks have moving lines of surf and rocks at the waterline.
- **Water.** Each break has its own clean-water color and a haze of sand or soil that thickens toward shore and with the swell. The colors are judged by eye from descriptions, not measured.
- **Foam.** Foam stays longer and covers more on bigger days and at heavier breaks (`churn`). At Code Red you come up into it.
- **Turns.** Before this pass the board could not turn past the beach direction, so a cutback was impossible. The turn now continues round while the shoulder is open, and is held back near the pocket.
- **Hold-downs.** Time and depth depend on wave height, the break and how you fell. The bottom limits the depth. In the worst ones the next wave goes over you too.
- **Checked on a computer:** the five test scripts, every break with both water shaders, a phone-sized page and the drawn headset menu. On a Mac the frame time matched the previous build at Nazaré and Jaws, with 14% more triangles at Nazaré.
- **Not yet tried on a headset:** frame rate, the 17-row menu, a cutback by leaning, and how a 20-second hold-down feels.
- From high above, the surf lines near shore show a repeating pattern. It is not noticeable from the water.

### The land behind each break

`tools/bake-land.py` draws every backdrop from real elevation, seen from a point in the lineup and facing the real way inland. The colour of the ground comes from satellite photographs of the same place, so forest, pasture, farmland and towns lie where they really do. Cloud in the photographs is cut out and filled from the land around it.

| Break | Facing | What you see | Real height above the horizon | Raised by |
|---|---|---|---|---|
| Teahupo'o | 30° | The walls and peaks of Tahiti Iti, with Tahiti Nui far to the left | up to 11° | 2.0 |
| Pipeline | 137° | The Pupukea bluff, about 140 m high and 900 m away, with the Waianae range to the right | about 8° | 1.25 |
| Waimea | 122° | Lower bluffs either side of the valley, and Ka'ala to the right | about 4° | 1.25 |
| Sunset | 150° | The bluff, then the Waianae range | about 5.5° | 1.35 |
| Nazaré | 102° | The plateau of Sitio, low pine country, and the hills behind the town bay | about 6° | 1.45 |
| Jaws | 180° | Haleakala, 26 km due inland, with the West Maui Mountains to the right | 6.5° | 2.15 |
| Mavericks | 75° | Montara Mountain to the left and the Santa Cruz Mountains to the right | about 4° | 1.8 |

- Far land is raised on purpose. At true scale the cliffs at Jaws hide most of Haleakala, and mountains look smaller on a screen than they feel.
- Trade-wind cloud lies on Haleakala between about 900 and 2,050 m, below the usual inversion near 2,100 m, so the summit stands clear. Tahiti Iti has cloud on its tops.
- Brightness, green and haze were then set against photographs taken from the ground:
  - The bluff at Waimea: dark scrub, red to green about 2 to 3. Satellite pictures show forest greener than that, so the baker limits it.
  - Montara Mountain: dark olive chaparral, not dry grass. Its far ridges, and the Waianae range from Sunset Beach, turn blue with distance.
  - Haleakala: a pale blue mountain standing clear above a belt of white cloud.
  - The Maui coast near Jaws and the bluff at Pillar Point: the rock in `js/headland.js` was too orange. It is now dark red-brown basalt under more green, and grey-brown mudstone.
  - Hills in the game are still paler than in the photographs, by about a quarter at Montara and more at Waimea, partly because the game adds its own haze over the backdrop.
  - No sunny photograph of the mountains from the water at Teahupo'o was found, so its light and haze are still judged by eye.
- The three O'ahu breaks used to share one backdrop. Each now has its own (`land` in `js/breaks.js`). `LAND` in `js/main.js` must match `top` in the baker.
- The splash where the lip lands now fades in with its own height. It used to snap to solid white along a straight line on big waves.

References: [Waimea Bay](https://en.wikipedia.org/wiki/File:WaimeaBay.jpg), [Haleakala from the Big Island](https://en.wikipedia.org/wiki/File:Haleakal%C4%81_as_seen_from_Big_Island,_Hawaii.jpg), [Pillar Point](https://en.wikipedia.org/wiki/File:Pillar_Point.jpg), [Haleakala cloud and inversion](https://www2.hawaii.edu/~dennis/GeoBook/chapter_3/local.htm), [mountains behind Teahupo'o](https://www.traveller.com.au/breaks-with-tradition-1umoi), [Pupukea](https://www.hawaiilife.com/blog/oahu-north-shore-pupukea-gods-country/), [Monte de Sao Bartolomeu](https://www.waymarking.com/waymarks/wmD0F3_Monte_de_S_Bartolomeu_SBrs_Nazar_Leiria_Portugal).

### Wave faces against the surfer

Drawn faces already matched their labels, but from the board they did not feel that tall. Measured from trough to crest during simulated rides:

- The surfer cruised almost halfway up the face, so an 18 m wave at Mavericks had about 10.6 m above the board. On swells over 9 m the natural line is now lower (`low` in `js/sim.js`). The limit is .12, and .06 on slabs such as Teahupo'o: any lower and some cutbacks run out onto the flat.
- The peak of a wedge stayed where you took off, and the wave shrank as you rode away from it. It now runs along with the lip.
- Code Red at Mavericks is a 73 ft face, up from 63, and Nazaré is 85 ft, down from 90. Their measured records are [76 ft](https://www.surfer.com/news/alo-slebir-mavericks-official-wave-measurement) and 86 ft.
- The drawn face is 6% taller than `sizes`. Menus and messages now give the drawn height, in metres and feet, through `face()` in `js/breaks.js`.

### Small days

Pipeline, Teahupo'o, Sunset and Waimea have a fourth size, `Small`. Nazaré, Jaws and Mavericks do not, because people only go there when they are big.

- The face is 9 ft at the first three, the average [Wikipedia gives for Pipeline](https://en.wikipedia.org/wiki/Banzai_Pipeline). Waimea's is 19 ft, a judgement: the bay is calm enough to swim in when the swell is small.
- It is the last entry in `sizes`, so saved settings and links keep their meaning. `sizesAt()` lists the sizes of a break, smallest first. Moving to a break without a small day falls back to Solid.
- Anything looked up by size needs a fourth value. Water clarity (`worse` in `js/main.js`) lacked one at first, which gave brown water and black holes in the foam.
- There is little headroom in a 9 ft barrel. The lip can catch a surfer who stands tall, so crouch.

### Spray as particles, the board's line, and replays

- **Airborne water.** The lip, impact, spindrift and spit used to be textured cards and a baked film. `js/droplets.js` now simulates 35,840 parcels of drops on the GPU (10,240 on a headset). Each has a drop size, falls under gravity, feels size-dependent drag, and breaks into finer drops when the air tears at it. The drops push on a coarse 3D grid of air and the air pushes back, so mist hangs and the spit is blown out of the tube by the air squeezed from it. Drops that land splash again and leave foam. A small light volume shades the plume.
- `assets/spray.bin` is no longer loaded. It and its baker are still in the repository.
- **Rail.** Across the face the board rolls onto the rail nearest the wall and the water closes over that edge. It lies flat only when it points straight down the wave.
- **Trail.** `js/trail.js` keeps a groove with raised lips and white water in the wave's own coordinates, so the face carries it up and over.
- **Boats.** At Teahupo'o (`lineup` in `js/breaks.js`) six boats and five jet skis sit on the shoulder a few boat lengths from the lip and move out of its way.
- **Replay.** `js/replay.js` stores the wave and surfer every frame and feeds them back through the normal frame code. Foam and spray are simulated again, so they differ slightly from the live ride.

Cost on one Mac at 1600 x 900, Teahupo'o in the barrel: about 5.7 to 7.8 ms a frame on the desktop path, and 3.0 to 3.8 ms on the headset path. None of this has been tried on a real headset yet. Check frame rate, the replay cameras' comfort and the replay buttons there first.

### Slab, lip contact, shadows and the underwater camera

- **Slab.** Teahupo'o (`slab` in `js/breaks.js`) has its own family of cross-sections in `tools/bake-wave.mjs`. The face stands up as a wall with a high, broad back and a trough below sea level. The roof of the tube is about a third of the wave height thick and ends in a blunt lip. `uFam` picks the family in the shader and `Waves.fam` picks it in the simulation. The outside of the lip stays clear, with white only where it tears.
- **Lip contact.** `Waves.lipGap()` measures the distance from the head and hips to the thrown lip. Any contact ends the ride. The assisted modes slow the lip and hold a line under it before that happens; nothing is forgiven afterwards. On small days the lip also waits while you get up.
- **Posture.** On screen the body leans into the steering and crouches with lean, turn rate and a low roof. In a headset the player's own head decides.
- **Shadows and reflections.** `js/cast.js` tests a ray from the water against capsules for the body, the outline of the board and two crossed pictures of each boat. A mirrored camera cannot follow a curved face, and a shadow map needed a texture unit the water does not have. The pictures are extra layers of the boil texture for the same reason. A headset uses fewer capsules, only the four nearest boats, and a plain hull shape for the boat's shadow.
- **Waterline.** The water is cut per pixel at the outline of the board, but only where the same line of sight meets the board. Otherwise a hole shows past the rail.
- **Inside camera.** `uUnder` is 2 for a camera in clear water and 1 for the surfer's own eyes. The old view from the tube is now called Barrel.

Cost on one Mac at 1600 x 900, old and new measured in alternate bursts during the same ride at Teahupo'o: about 1.4 times the time per frame on the desktop path and 1.35 times on the headset path. Most of the difference is the body's shadow and reflection. It has not been tried on a real headset.

### Wind on the lip, clean faces and the size of the splash

- **No foam before the break.** `unbroken()` in `js/glsl.js` is 1 on the part of a wave that has not started to throw. Both water shaders use it to remove old foam there, and the streaks on the crest wait for the lip to pitch. An onshore wind lets the crest crumble slightly early.
- **Lip by wind.** `offshore()` and `onshore()` read the wind's direction. Offshore puts fine ripples along the lip, onshore pushes it over in uneven lumps, and glass leaves it smooth.
- **Spray off the crest.** Offshore, drops leave the lip in combed streaks, sail over the crest and settle behind the wave. A glassy day has almost none and an onshore wind has none. The air grid is too coarse to show the wind separating at the crest, so `js/droplets.js` adds that lift to these drops directly.
- **Splash.** `splashRise()` in `js/sim.js` sets how high the water jumps where the lip lands. It grows with how hollow the wave is, its height over the depth of the reef, and Teahupo'o's slab. The water rises as sheets and clumps, so the air slows it only once those come apart. Before this, drops shattered at once and stopped at about half the wave's height.

Height that the top 1% of the splash reaches, in wave heights, measured offshore from the running simulation:

| Break and day | Height |
| --- | --- |
| Teahupo'o Small, Solid, Heavy, Code Red | 1.0, 1.2, 1.2, 1.3 |
| Pipeline Heavy | 1.0 |
| Mavericks Code Red | 1.0 |
| Waimea Heavy | 0.6 |
| Jaws Heavy | 0.6 |
| Nazaré Code Red | 0.5 |

The direction of these is from published work and the numbers are a judgement by eye. [A comparison of plunging breakers in a flume and in simulation](http://user.engineering.uiowa.edu/~yng/papers/ghoshs_etal_vf4.pdf) reports a splash higher than the original wave, and [steep or abrupt bottoms make waves plunge rather than spill](https://en.wikipedia.org/wiki/Breaking_wave). No source found gave a measured height for these breaks. [Field tests with 2.25 m waves](https://www.cambridge.org/core/journals/journal-of-fluid-mechanics/article/crossshore-windinduced-changes-to-fieldscale-overturning-wave-shape/4236FD21F9A9EA5AFCF6ED8966B93596) found smaller, narrower barrels as the wind turns onshore, which `lift` in `js/conditions.js` already follows.

Time per frame did not change measurably (1.03 times on the headset path, 0.95 on the desktop path, same method as above).
