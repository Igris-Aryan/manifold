// Manifold — colour maps.

const STOPS = {
  viridis: [[68, 1, 84], [59, 82, 139], [33, 145, 140], [94, 201, 98], [253, 231, 37]],
  plasma: [[13, 8, 135], [126, 3, 168], [204, 71, 120], [248, 149, 64], [240, 249, 33]],
  ice: [[8, 20, 54], [22, 96, 170], [86, 180, 233], [190, 233, 250], [250, 253, 255]],
  ember: [[10, 6, 14], [96, 14, 24], [208, 64, 22], [250, 158, 48], [255, 238, 180]],
  aurora: [[10, 10, 40], [40, 90, 160], [50, 190, 170], [170, 240, 120], [255, 250, 200]],
  mono: [[26, 29, 38], [120, 126, 150], [235, 238, 248]],
};

export const COLORMAPS = [
  { id: "viridis", label: "Viridis" },
  { id: "plasma", label: "Plasma" },
  { id: "ice", label: "Ice" },
  { id: "ember", label: "Ember" },
  { id: "aurora", label: "Aurora" },
  { id: "mono", label: "Mono" },
];

const cache = {};

export function getLUT(name) {
  if (cache[name]) return cache[name];
  const stops = STOPS[name] || STOPS.viridis;
  const lut = new Float32Array(256 * 3);
  for (let i = 0; i < 256; i++) {
    const t = (i / 255) * (stops.length - 1);
    const k = Math.min(stops.length - 2, Math.floor(t));
    const f = t - k;
    for (let c = 0; c < 3; c++) lut[i * 3 + c] = (stops[k][c] + (stops[k + 1][c] - stops[k][c]) * f) / 255;
  }
  return (cache[name] = lut);
}

export function cssGradient(name) {
  const stops = STOPS[name] || STOPS.viridis;
  return "linear-gradient(to top, " + stops.map((s, i) =>
    "rgb(" + s[0] + "," + s[1] + "," + s[2] + ") " + ((i / (stops.length - 1)) * 100).toFixed(0) + "%").join(", ") + ")";
}
