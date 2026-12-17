// Live state shared across systems. Scene objects are owned by their builders.
export const playerState = {
  character: 'Даня',
  x: 0,
  y: 0,
  z: 0,
  floor: 6,
  landing: 6,
  entrance: 2,
  out: false,
  shop: false,
  eye: 1.58,
  torch: false,
  equipped: null,
  phoneLift: 0,
  handSway: 0,
  charge: 100,
  boost: 0,
  hush: 0,
  steady: 0,
  calm: 0,
  hoist: false,
  peephole: false,
  thermalUntil: 0,
  stealthUntil: -20,
  reach: 0,
  upstairs: false,
  prevPitch: 0,
  prevYaw: 0,
}
export const session = {
  started: false,
  paused: false,
  ready: false,
  action: null,
  freeCursor: false,
  padId: null,
  lookId: null,
  timer: 0,
}
export const interior = {
  flatWorld: null,
  locked152: false,
  crossing: false,
  balance: 850,
  consoleOn: false,
  tvOn: false,
  crtOn: true,
  resting: null,
  distraction: 0,
}
export const drawing = {
  root: null,
  roomScale: 1,
  framesInWindow: 0,
  windowTime: 0,
  fastWindows: 0,
  lastShadow: '',
  seed: 472,
}
export const mapState = {
  joined: null,
  radarActive: false,
  lastMapX: null,
  lastMapZ: null,
  lastHeading: null,
}
export const menu = { binding: '', activeTab: 0 }
export const audioNodes = { motor: null, drive: null }
