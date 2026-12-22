// Everything you'd want to tweak lives here: the scenes, colours and speed limits

// One row for each scene as you scroll:
// x, y = where the bottle is, rx, ry, rz = how it's tilted, z = camera distance,
// cap = 1 when the cap is off, edge and glow = background colours,
// phone = the same positions but for tall screens
export type Pose = { x: number; y: number; z: number }
export type SceneKey = Pose & { name: string; rx: number; ry: number; rz: number; cap: number; edge: string; glow: string; phone: Pose }

const TAU = Math.PI * 2

export const SCENES: readonly SceneKey[] = [
  { name: 'hero', x: 0.02, y: -0.02, z: 6.25, rx: 0.06, ry: -0.2, rz: -0.2, cap: 0, edge: '#64060a', glow: '#d62c14', phone: { x: 0, y: 0.13, z: 9 } },
  { name: 'cap', x: -1.05, y: -0.95, z: 5.3, rx: 0.42, ry: 0.35, rz: 0.17, cap: 1, edge: '#160304', glow: '#86150a', phone: { x: 0, y: -0.2, z: 7.9 } },
  { name: 'peppers', x: 1.14, y: 0, z: 6.2, rx: -0.05, ry: TAU + 0.18, rz: 0.24, cap: 0, edge: '#04241a', glow: '#1f7a48', phone: { x: 0, y: 0.72, z: 9.4 } },
  { name: 'heat', x: -0.68, y: 0.36, z: 3.35, rx: 0, ry: TAU + 0.22, rz: -0.05, cap: 0, edge: '#7a0a08', glow: '#e23a16', phone: { x: 0, y: 0.92, z: 5.7 } },
  { name: 'line-up', x: 0, y: 0, z: 8.6, rx: 0.02, ry: TAU * 2, rz: 0, cap: 0, edge: '#efaa0c', glow: '#ffd84a', phone: { x: 0, y: 0.1, z: 9 } },
]
export const LAST = SCENES.length - 1

export const COLOURS = {
  // Same cream as the section after the 3D, so there's no edge when it slides in
  paper: '#fff3dc',
  // What the background drifts towards on the heat scale, from mild to very hot
  mild: '#4f7a2a', fierce: '#ff5a12',
}

// 'high' gets real refraction and shadows. 'low' gets lighter shapes and simple glass
export type Tier = 'high' | 'low'

// Screens that always get the light version. The build uses this too, so phones can
// start downloading their smaller pictures before any code has run
export const SMALL = '(max-width: 699.98px), (max-height: 699.98px), (pointer: coarse) and (max-width: 1099.98px)'

export const BUDGET = {
  // The canvas never draws more pixels than this, whatever the screen size. Going
  // past it is barely visible but costs a lot on big or very sharp screens
  pixels: { high: 3_000_000, low: 1_100_000 },
  density: { high: 2, low: 1.6 },
  // Resolution steps the site moves through when a device struggles or recovers
  steps: [1, 0.85, 0.72, 0.6],
  // Phones drop to this many frames a second when nobody is touching them. The slow
  // floating looks the same and the battery lasts a lot longer
  restFps: 30,
  // Give up on the 3D after this long and show the still picture
  loadTimeout: 20_000,
}

// How quickly things catch up with what you're doing. Higher is snappier
export const FOLLOW = { scroll: 9, pointer: 3, spin: 7, choice: 5 }
