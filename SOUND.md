# Sound design

The game builds its effects locally with Web Audio. The following sources informed the design. The pitch, timing, levels and reflectors are artistic choices. There are no sampled tracks from these locations or measurements of their acoustic responses.

## Listen from the board

Try **Watch ride** on the same swell with **Glassy** and **Onshore**. Wind changes the roughness of the water and the shape of the lip in the simulation. The mixer uses that shape to blend between a sharp plunge and a slower collapse. Air passing the ears follows the wind vector relative to the surfer, so there's still air noise on a fast glassy ride. Look back at the wave to check the change in direction.

| Break | What to listen for | Reference |
|---|---|---|
| Teahupoʻo | Deep first strike, a second close behind it, and little sound returning from the lagoon shore | [Shallow reef and heavy lip](https://www.surfertoday.com/surfing/spectators-guide-to-surfing-at-the-paris-2024-olympics-in-teahupoo) |
| Pipeline | Higher, faster cracks running down the reef and a sharp rush as the tube opens | [Surfline on compressed air and spray at Pipeline and Teahupoʻo](https://www.surfline.com/surf-news/why-do-waves-spit/45185) |
| Waimea Bay | A broad low collapse followed by a slower second surge, with returns on both sides of the bay | [Waimea's ledge, bay circulation and shorebreak](https://www.surfline.com/surf-report/waimea-bay/5842041f4e65fad6a7708895/spot-guide) |
| Sunset Beach | A brighter rolling wall with hits spread farther apart along the crest | [Sunset's reef fingers, West Peak and Inside Bowl](https://www.surfline.com/surf-news/mechanics-sunset-beach/59778) |
| Nazaré | Low overlapping blows from different parts of the wedge. The strongest return comes from the lighthouse side, even on a left | [The canyon, shifting sand and lighthouse point](https://www.nationalgeographic.com/magazine/article/what-its-like-to-surf-the-worlds-largest-waves) |
| Jaws | A deep impact with a sharper following section and two diffuse cliff returns | [Peʻahi's deep-water break and cliffs](https://www.surfline.com/surf-report/peahi-jaws-/5842041f4e65fad6a7708de9/spot-guide) |
| Mavericks | A quick cluster behind the first strike and a darker reflection from the bluff | [Mapping the reef at Pillar Point](https://sanctuarysimon.org/2007/05/high-resolution-mapping-of-mavericks/) |

## How the mix works

- **Direction and distance.** Distant sets roll in from either side while you wait. The strongest nearby breaking section drives a moving binaural source. The catch triggers a distinct crash, with softer impacts as the rest of the lip falls. Each discrete strike stays at the point of impact. Direct sound travels from that point to the head. Each [land reflection](https://www.ncert.nic.in/textbook/pdf/iesc110.pdf#page=18) travels via a fixed shoreline point. The game schedules both at 343 m/s and darkens the longer paths. Coordinates in `js/acoustics.js` use the same metres and axes as the scene. A few points stand in for a whole coastline.
- **Barrel.** As the section closes, wind and distant ambience recede. Two short, unequal reflections surround the rider, and a lower resonant band follows the size and depth of the tube. A burst of spray marks the exit. [Corky Carroll describes the change of perspective inside the curl.](https://clarklittlephotography.com/blogs/news/book-review-corky-what-it-is-like-shooting-the-curl)
- **Whitewater.** [Grant Deane's explanation of bubble noise](https://acoustics.org/what-can-we-learn-from-breaking-wave-noise-grant-b-deane/) informed the short, pitched pulses. Overlapping pulses give the falling water and submerged plume their texture. A smooth band of hiss rises just after the barrel opens and decays over the next few seconds. The foam estimate follows the surface simulation, the wake behind each wave and the wash inside. Submersion muffles the surface while turbulence, impacts and breathing have their own signal paths.
- **Contact.** The [rider microphone perspective](https://www.h2audio.net/) puts the hands and board close to the listener. Each stroke has a soft, low-pass filtered entry, pull and recovery, timed to tracked hands or the alternating arm animation. The [back foot lands just before the front](https://tutorials.barefootsurftravel.com/articles/the-standard-pop-up-2). The tail pad damps vibration more than the waxed deck. Hull sound follows water-relative speed and changes in normal acceleration. Rail spray follows bank, turns and braking.
- **Runtime.** A worker builds the stereo textures and short mono effects from `js/foley.js` during loading. `js/audio.js` starts playback on a user gesture, updates listener orientation every frame and smooths mix changes. The output removes subsonic energy, compresses peaks and applies a soft ceiling before the master volume.
