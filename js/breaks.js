// Every surf spot is data. dir: -1 = left (surfer goes left facing the beach), +1 = right.
// Code Red is sized from photographs: a crouched surfer is about a tenth of the face at Teahupo'o.
// At Code Red, Mavericks and Nazaré stop at about their measured records of 76 and 86 feet.
// sizes = H in metres. The face as drawn, from trough to crest, is 6% taller: use face() to tell people how big it is.
// The fourth size is a small everyday swell, listed last so saved settings keep their meaning. Waimea's is bigger because the bay goes flat below that. Places people only surf when they are big have none.
// hollow 0..1 (0 = crumbling shoulder, 1 = square barrel).
// wedge = how much lower the wall is away from the peak. hold = how hard the place holds you under for its size. tint = the colour of clean water here. mud = the colour of whatever hangs in it: coral milk, sand, river silt, red soil or plankton.
// silt = how thick that is out at the break, how thick at the shore (0 clear, 1 opaque), and where the change begins, in metres. All of it worsens with size.
// churn = how much foam the place leaves behind for its size. cold = everyone wears a wetsuit. long = big-wave board.
// both = this place is ridden both ways, and how often a wave runs against its natural direction if nobody steers. ways = what the left and the right are called.
// peak = the shape of the breaking part, seen from above. All lengths are in wave heights.
//   gap: how much has already broken when the lip reaches the takeoff. other: how fast the far end of it runs away the other way, as a share of the peel. fall: how much lower the wave is out past there.
//   bend, reach: the ends of the crest run ahead over deeper water while the middle drags on the reef, which bows the line into a crescent: how far ahead, and over what length.
//   draw: how far the water is pulled down off the reef under the wave. twin: how far along the reef the next peak stands, and how wide it breaks (0 = none).
export const BREAKS = {
  teahupoo: { name: "Teahupo'o", place: 'Tahiti, French Polynesia', sub: 'Tahiti · shallow reef slab', dir: -1, sizes: [6, 9.5, 15, 2.6], hollow: 1, vp: 7.0, env: 'tahiti', depth: 1.9, lagoon: 3.2, hold: 1.25, tint: [1, 1.10, 1.10], mud: [.050, .235, .235], silt: [0, .16, 170], churn: 1.1, boats: true, peak: { gap: 2.2, other: .10, fall: .55, bend: 2.4, reach: 6, draw: .26, twin: 0, wide: 0 }, sections: 'slab' },
  pipeline: { name: 'Pipeline', place: 'North Shore, O‘ahu', sub: "O'ahu North Shore · lava reef", dir: -1, both: .5, ways: ['Pipeline', 'Backdoor'], sizes: [5.5, 8.5, 12, 2.6], hollow: .95, vp: 7.2, env: 'oahu', depth: 2.6, lagoon: 1.8, hold: 0.95, tint: [.90, 1, 1.05], mud: [.105, .235, .225], silt: [.03, .42, 90], churn: .95, peak: { gap: 1.8, other: .90, fall: .60, bend: .7, reach: 6, draw: .12, twin: 16, wide: 1.6 }, sections: 'slab' },
  waimea: { name: 'Waimea Bay', place: 'North Shore, O‘ahu', sub: "O'ahu North Shore · big-wave drop", dir: 1, sizes: [9, 14.5, 21, 5.5], hollow: .22, vp: 6.2, env: 'oahu', land: 'waimea', depth: 7.5, lagoon: 6, hold: 0.9, tint: [.70, .90, 1.03], mud: [.120, .125, .070], silt: [.02, .62, 150], churn: .85, peak: { gap: 2.2, other: .35, fall: .65, bend: 1.0, reach: 5, draw: .03, twin: 0, wide: 0 }, sections: 'drop' },
  sunset: { name: 'Sunset Beach', place: 'North Shore, O‘ahu', sub: "O'ahu North Shore · long shifting walls", dir: 1, sizes: [5.5, 8.5, 12.5, 2.6], hollow: .45, vp: 6.6, env: 'oahu', land: 'sunset', depth: 4.2, lagoon: 3, hold: 0.75, tint: [.84, .97, 1.06], mud: [.080, .215, .225], silt: [.03, .34, 100], churn: .95, peak: { gap: 2.4, other: .40, fall: .40, bend: 1.2, reach: 8, draw: .03, twin: 12, wide: 2.4 }, sections: 'wall' },
  // Swell bends off the wall of the Nazare Canyon and crosses the swell on the shelf, so it stands up as a wedge over sand.
  // Lefts run away from the lighthouse cliff. Rights end against it.
  nazare: { name: 'Nazaré', place: 'Praia do Norte, Portugal', sub: 'Portugal · canyon wedge', dir: -1, both: .3, sizes: [10.5, 16.5, 24.5], hollow: .34, vp: 7.4, env: 'nazare', floor: 'sand', depth: 9, lagoon: 5, hold: 1, tint: [.66, .82, .74], mud: [.100, .150, .112], silt: [.34, .78, 60], churn: 1.1, peak: { gap: 1.3, other: .80, fall: .60, bend: .8, reach: 4, draw: .04, twin: 14, wide: 1.2 }, sections: 'wedge', wedge: .30, cold: true, long: true },
  // North-west swell climbs out of deep water onto a ridge of reef, and the end of the wall bends into a bowl.
  jaws: { name: 'Jaws', place: 'Pe‘ahi, Maui', sub: 'Pe‘ahi, Maui · west bowl', dir: 1, sizes: [8, 13, 19], hollow: .72, vp: 7.8, env: 'maui', floor: 'waimea', depth: 6.5, lagoon: 6, hold: 1.05, tint: [.58, .84, 1.06], mud: [.135, .085, .055], silt: [0, .46, 230], churn: 1, boats: true, peak: { gap: 2.4, other: .50, fall: .50, bend: 1.8, reach: 6.5, draw: .08, twin: 0, wide: 0 }, sections: 'bowl', wedge: .12, long: true },
  // A rock ramp with a trough on each side. The middle of the swell slows and stands up while its ends keep going.
  mavericks: { name: 'Mavericks', place: 'Half Moon Bay, California', sub: 'California · reef ramp', dir: 1, both: .2, sizes: [8, 13.5, 21], hollow: .60, vp: 7.0, env: 'california', floor: 'ledge', depth: 6, lagoon: 5, hold: 1.15, tint: [.52, .72, .56], mud: [.040, .092, .062], silt: [.36, .62, 110], churn: 1.1, peak: { gap: 1.6, other: .45, fall: .60, bend: 1.4, reach: 4.5, draw: .08, twin: 0, wide: 0 }, sections: 'ramp', wedge: .22, cold: true, long: true }
};
export const face = H => ({ m: Math.round(H * 1.06), ft: Math.round(H * 1.06 * 3.281) });
export const SIZE_NAMES = ['Solid', 'Heavy', 'Code Red', 'Small'];
export const sizesAt = b => [3, 0, 1, 2].filter(i => b.sizes[i]); // smallest first
export const ASSIST_NAMES = ['Guided', 'Natural', 'Raw'];
// ride script: until time t, the lip chases the surfer toward zeta (wave heights ahead of the lip; negative = behind the curtain)
export const SECTIONS = {
  slab: [[2.4, .55, 1], [8.2, -1.35, 1], [11.2, .55, .75], [16, -1.6, 1], [99, .8, .8]],
  drop: [[5, .95, 1], [9, .6, 1.4], [13, 1.0, .6], [99, 1.1, .6]],
  wedge: [[4.6, 1.0, 1], [8.4, .5, 1.5], [12, 1.1, .8], [99, .85, .9]],
  bowl: [[4.4, .8, .8], [6.6, .5, 1.1], [11.5, -1.15, 1.35], [99, 1.0, .6]],
  ramp: [[2.8, .6, 1.4], [6.2, .75, 1.1], [10.6, -.95, 1.6], [99, 1.1, .6]],
  wall: [[4, .6, .5], [8, .8, .3], [12.5, -1.15, 2.2], [16, .7, .4], [99, .9, .4]]
};
