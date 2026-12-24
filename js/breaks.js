// Every surf spot is data. dir: -1 = left (surfer goes left facing the beach), +1 = right.
// Code Red is sized from photographs: a crouched surfer is about a tenth of the face at Teahupo'o.
// H = wave face height in metres, hollow 0..1 (0 = crumbling shoulder, 1 = square barrel).
export const BREAKS = {
  teahupoo: { name: "Teahupo'o", sub: 'Tahiti · shallow reef slab', dir: -1, sizes: [6, 9.5, 15], hollow: 1, vp: 7.0, env: 'tahiti', depth: 1.9, lagoon: 3.2, tint: [1, 1, 1], boats: true, sections: 'slab' },
  pipeline: { name: 'Pipeline', sub: "O'ahu North Shore · lava reef", dir: -1, both: true, sizes: [5.5, 8.5, 12], hollow: .95, vp: 7.2, env: 'oahu', depth: 2.6, lagoon: 1.8, tint: [.92, 1, 1.04], sections: 'slab' },
  waimea: { name: 'Waimea Bay', sub: "O'ahu North Shore · big-wave drop", dir: 1, sizes: [9, 14.5, 21], hollow: .22, vp: 6.2, env: 'oahu', depth: 7.5, lagoon: 6, tint: [.7, .92, 1], sections: 'drop' },
  sunset: { name: 'Sunset Beach', sub: "O'ahu North Shore · long shifting walls", dir: 1, sizes: [5.5, 8.5, 12.5], hollow: .45, vp: 6.6, env: 'oahu', depth: 4.2, lagoon: 3, tint: [.88, .98, 1.04], sections: 'wall' }
};
export const SIZE_NAMES = ['Solid', 'Heavy', 'Code Red'];
export const ASSIST_NAMES = ['Guided', 'Natural', 'Raw'];
// ride script: until time t, the lip chases the surfer toward zeta (wave heights ahead of the lip; negative = behind the curtain)
export const SECTIONS = {
  slab: [[2.4, .55, 1], [8.2, -1.35, 1], [11.2, .55, .75], [16, -1.6, 1], [99, .8, .8]],
  drop: [[5, .95, 1], [9, .6, 1.4], [13, 1.0, .6], [99, 1.1, .6]],
  wall: [[4, .6, .5], [8, .8, .3], [12.5, -1.15, 2.2], [16, .7, .4], [99, .9, .4]]
};
