/* One name per place, for the map, its list and the delivery chip. x, z: where the map writes it; go: a spot the cat can reach. */
export const PLACES = [
  { key: "station", name: "The station", x: 126, z: -7, go: [128, 1.4] },
  { key: "gate", name: "The red gate", x: -84, z: 80, go: [-84, 74] },
  { key: "pier", name: "The pier", x: -112, z: -34, go: [-112, -17] },
  { key: "light", name: "The lighthouse", x: 252, z: -72, go: [247, -66] },
  { key: "tower", name: "Hikari Tower", x: 375, z: -20, go: [375, -6] },
  { key: "park", name: "The park", x: 315, z: 65, go: [324, 80] },
  { key: "wheel", name: "The big wheel", x: 435, z: 65, go: [435, 74] },
  { key: "beach", name: "The beach", x: 66, z: 121, go: [66, 118] },
];
