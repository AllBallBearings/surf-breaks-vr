// Every surf spot is data. dir: -1 = left (surfer goes left facing the beach), +1 = right.
// Code Red is sized from photographs: a crouched surfer is about a tenth of the face at Teahupo'o.
// H = wave face height in metres, hollow 0..1 (0 = crumbling shoulder, 1 = square barrel).
// wedge = how much lower the wall is away from the peak. cold = everyone wears a wetsuit. long = big-wave board.
export const BREAKS = {
  teahupoo: { name: "Teahupo'o", place: 'Tahiti, French Polynesia', sub: 'Tahiti · shallow reef slab', dir: -1, sizes: [6, 9.5, 15], hollow: 1, vp: 7.0, env: 'tahiti', depth: 1.9, lagoon: 3.2, tint: [1, 1, 1], boats: true, sections: 'slab' },
  pipeline: { name: 'Pipeline', place: 'North Shore, O‘ahu', sub: "O'ahu North Shore · lava reef", dir: -1, both: true, sizes: [5.5, 8.5, 12], hollow: .95, vp: 7.2, env: 'oahu', depth: 2.6, lagoon: 1.8, tint: [.92, 1, 1.04], sections: 'slab' },
  waimea: { name: 'Waimea Bay', place: 'North Shore, O‘ahu', sub: "O'ahu North Shore · big-wave drop", dir: 1, sizes: [9, 14.5, 21], hollow: .22, vp: 6.2, env: 'oahu', depth: 7.5, lagoon: 6, tint: [.7, .92, 1], sections: 'drop' },
  sunset: { name: 'Sunset Beach', place: 'North Shore, O‘ahu', sub: "O'ahu North Shore · long shifting walls", dir: 1, sizes: [5.5, 8.5, 12.5], hollow: .45, vp: 6.6, env: 'oahu', depth: 4.2, lagoon: 3, tint: [.88, .98, 1.04], sections: 'wall' },
  // Swell bends off the wall of the Nazare Canyon and crosses the swell on the shelf, so it stands up as a wedge over sand.
  // Lefts run away from the lighthouse cliff. Rights end against it.
  nazare: { name: 'Nazaré', place: 'Praia do Norte, Portugal', sub: 'Portugal · canyon wedge', dir: -1, sizes: [11, 17, 26], hollow: .34, vp: 7.4, env: 'nazare', floor: 'sand', depth: 9, lagoon: 5, tint: [.60, .80, .74], sections: 'wedge', wedge: .30, cold: true, long: true },
  // North-west swell climbs out of deep water onto a ridge of reef, and the end of the wall bends into a bowl.
  jaws: { name: 'Jaws', place: 'Pe‘ahi, Maui', sub: 'Pe‘ahi, Maui · west bowl', dir: 1, sizes: [8, 13, 19], hollow: .72, vp: 7.8, env: 'maui', floor: 'waimea', depth: 6.5, lagoon: 6, tint: [.66, .92, 1.03], boats: true, sections: 'bowl', wedge: .12, long: true },
  // A rock ramp with a trough on each side. The middle of the swell slows and stands up while its ends keep going.
  mavericks: { name: 'Mavericks', place: 'Half Moon Bay, California', sub: 'California · reef ramp', dir: 1, sizes: [7.5, 12, 18], hollow: .60, vp: 7.0, env: 'california', floor: 'ledge', depth: 6, lagoon: 5, tint: [.46, .70, .56], sections: 'ramp', wedge: .22, cold: true, long: true }
};
export const SIZE_NAMES = ['Solid', 'Heavy', 'Code Red'];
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
