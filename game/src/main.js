// Aurora Skimmer: Ring Run — an original keyboard-and-mouse flight game.
// Chase / cockpit view of a little propeller plane over patchwork fields, a winding
// river and snowy ridges. Thread every glowing ring in sequence, mind your fuel and
// airspeed, then bring her home to the runway. Plain Canvas 2D, WebAudio sound,
// no network, no libraries. Deterministic seeded world (?seed=), and screenshot
// poses via ?shot=start|play|rings|end&seed=1.

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');
let W = 1280, H = 720, DPR = 1;

function resize() {
  DPR = Math.min(2, window.devicePixelRatio || 1);
  W = window.innerWidth; H = window.innerHeight;
  canvas.width = Math.round(W * DPR); canvas.height = Math.round(H * DPR);
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
}
window.addEventListener('resize', resize); resize();

const params = new URLSearchParams(location.search);
const SEED = (parseInt(params.get('seed') || '1', 10) || 1) >>> 0;
const SHOT = params.get('shot') || '';
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
const TAU = Math.PI * 2;
function angWrap(a) { while (a > Math.PI) a -= TAU; while (a < -Math.PI) a += TAU; return a; }
function mulberry(seed) {
  let s = seed >>> 0;
  return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
function hash2(x, z) {
  let h = Math.imul(x | 0, 374761393) + Math.imul(z | 0, 668265263) + Math.imul(SEED, 974634211);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
const smooth = t => t * t * (3 - 2 * t);
function valueNoise(x, z, cell) {
  const gx = Math.floor(x / cell), gz = Math.floor(z / cell);
  const fx = smooth((x - gx * cell) / cell), fz = smooth((z - gz * cell) / cell);
  return lerp(lerp(hash2(gx, gz), hash2(gx + 1, gz), fx), lerp(hash2(gx, gz + 1), hash2(gx + 1, gz + 1), fx), fz);
}
// Terrain height in metres: gentle farmland bowl rising to ridges at the edges.
function terrainH(x, z) {
  const d = Math.hypot(x, z);
  const hills = valueNoise(x, z, 1500) * 90 + valueNoise(x + 9000, z - 4000, 520) * 34;
  const rim = Math.max(0, d - 5200) * 0.16;
  const valley = clamp(1 - d / 2600, 0, 1);
  return Math.max(0, (hills + rim) * (1 - valley * 0.82) - 6);
}
const riverX = z => 1150 * Math.sin(z * 0.00042 + SEED) + 420 * Math.sin(z * 0.0011 + 2);

// ---- course / levels -------------------------------------------------------
const LEVELS = [
  { name: 'Morning Fields', rings: 8, radius: 58, wind: 0, par: 150, sky: 0 },
  { name: 'River Bend', rings: 10, radius: 50, wind: 2.6, par: 185, sky: 1 },
  { name: 'Aurora Dusk', rings: 12, radius: 44, wind: 4.2, par: 220, sky: 2 },
];
const SKIES = [
  { top: '#2e6fb8', mid: '#7db8e8', hor: '#dceef7', fog: [205, 228, 240], sun: '#fff3c4', amb: 1 },
  { top: '#2a5d9e', mid: '#6fa8d8', hor: '#f2dfba', fog: [220, 216, 190], sun: '#ffe9a8', amb: 0.96 },
  { top: '#131c3f', mid: '#3c4a7d', hor: '#e8906d', fog: [150, 130, 150], sun: '#ffb37a', amb: 0.78 },
];
function buildCourse(levelIdx) {
  const L = LEVELS[levelIdx];
  const rnd = mulberry(SEED * 7919 + levelIdx * 104729 + 17);
  const rings = [];
  let x = 0, z = 620, head = 0, alt = 300; // just past the runway, heading north
  for (let i = 0; i < L.rings; i++) {
    const turn = (rnd() - 0.5) * (i === 0 ? 0.25 : 1.05);
    head = clamp(head + turn, -1.25, 1.25);
    const step = 780 + rnd() * 260;
    x += Math.sin(head) * step; z += -Math.cos(head) * step;
    alt = clamp(alt + (rnd() - 0.48) * 190, 190, 520);
    rings.push({ x, z, alt, nx: Math.sin(head), nz: -Math.cos(head), r: L.radius, done: false });
  }
  return rings;
}
// Seeded scenery: pines, farmhouses, clouds, villages.
const TREES = [], HOUSES = [], CLOUDS = [], VILLAGES = [];
{
  const rnd = mulberry(SEED * 31 + 7);
  for (let i = 0; i < 900; i++) {
    const x = (rnd() - 0.5) * 11000, z = (rnd() - 0.5) * 11000;
    if (Math.abs(x) < 130 && Math.abs(z) < 620) continue;
    TREES.push({ x, z, s: 0.75 + rnd() * 0.9 });
  }
  for (let i = 0; i < 130; i++) {
    const x = (rnd() - 0.5) * 9000, z = (rnd() - 0.5) * 9000;
    if (Math.abs(x) < 180 && Math.abs(z) < 700) continue;
    HOUSES.push({ x, z, rot: rnd() * TAU, hue: rnd() });
  }
  for (let i = 0; i < 70; i++) CLOUDS.push({ x: (rnd() - 0.5) * 13000, z: (rnd() - 0.5) * 13000, alt: 620 + rnd() * 420, s: 90 + rnd() * 190 });
  for (let i = 0; i < 7; i++) VILLAGES.push({ x: (rnd() - 0.5) * 7600, z: (rnd() - 0.5) * 7600 });
}

// ---- game state ------------------------------------------------------------
const G = {
  mode: 'title', // title | play | pause | over | win
  level: 0, rings: [], ringIdx: 0, score: 0, combo: 0, perfects: 0, misses: 0,
  time: 0, totalTime: 0, fuel: 100, msg: '', msgT: 0, subMsg: '', shake: 0,
  cam: 'chase', muted: false, landed: false, crashReason: '', grade: '',
  x: 0, z: 1500, alt: 250, heading: 0, pitch: 0.02, roll: 0, speed: 62,
  throttle: 0.62, vs: 0, gear: true, onGround: false, prop: 0, stall: false,
  prevRingSide: 1, best: Number(localStorage.getItem('aurora-skimmer-best') || 0),
};
function announce(t) { statusEl.textContent = t; }
function say(msg, sub = '') { G.msg = msg; G.subMsg = sub; G.msgT = 2.6; announce(msg + ' ' + sub); }

function resetPlane() {
  G.x = 0; G.z = 1550; G.alt = 255; G.heading = 0; G.pitch = 0.03; G.roll = 0;
  G.speed = 63; G.throttle = 0.64; G.vs = 0; G.gear = true; G.onGround = false; G.stall = false;
}
function startLevel(idx, keepScore) {
  G.level = idx; G.rings = buildCourse(idx); G.ringIdx = 0;
  G.time = 0; G.fuel = 100; G.combo = 0; G.landed = false;
  if (!keepScore) { G.score = 0; G.perfects = 0; G.misses = 0; G.totalTime = 0; }
  resetPlane(); G.mode = 'play';
  say('Level ' + (idx + 1) + ' — ' + LEVELS[idx].name, 'Thread ' + LEVELS[idx].rings + ' rings, then land on the runway');
}
function target() {
  if (G.ringIdx < G.rings.length) { const r = G.rings[G.ringIdx]; return { x: r.x, z: r.z, alt: r.alt, ring: r }; }
  return { x: 0, z: 0, alt: 8, ring: null };
}

// ---- input -----------------------------------------------------------------
const keys = new Set();
const mouse = { x: 0.5, y: 0.5, active: false, down: false };
window.addEventListener('keydown', e => {
  const k = e.key.toLowerCase();
  if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
  if (e.repeat) return;
  keys.add(k); audio.unlock();
  if (k === 'enter' || k === ' ') {
    if (G.mode === 'title') startLevel(0, false);
    else if (G.mode === 'over' || G.mode === 'win') startLevel(0, false);
    else if (G.mode === 'pause') G.mode = 'play';
  }
  if (k === 'p' || k === 'escape') { if (G.mode === 'play') G.mode = 'pause'; else if (G.mode === 'pause') G.mode = 'play'; }
  if (k === 'r' && (G.mode === 'play' || G.mode === 'pause' || G.mode === 'over')) startLevel(G.level, G.level > 0);
  if (k === 'c' && G.mode === 'play') { G.cam = G.cam === 'chase' ? 'cockpit' : 'chase'; say(G.cam === 'chase' ? 'Chase view' : 'Cockpit view'); }
  if (k === 'g' && G.mode === 'play' && !G.onGround) { G.gear = !G.gear; say(G.gear ? 'Gear down' : 'Gear up', G.gear ? 'Ready to land' : 'Less drag, faster'); }
  if (k === 'm') { G.muted = !G.muted; audio.setMuted(G.muted); say(G.muted ? 'Sound off' : 'Sound on'); }
  if (['1', '2', '3'].includes(k) && G.mode === 'title') startLevel(Number(k) - 1, false);
});
window.addEventListener('keyup', e => keys.delete(e.key.toLowerCase()));
canvas.addEventListener('mousemove', e => { mouse.x = e.clientX / W; mouse.y = e.clientY / H; mouse.active = true; });
canvas.addEventListener('mousedown', e => {
  audio.unlock(); mouse.down = true;
  if (G.mode === 'title') startLevel(0, false);
  else if (G.mode === 'over' || G.mode === 'win') startLevel(0, false);
  else if (G.mode === 'pause') G.mode = 'play';
});
window.addEventListener('mouseup', () => mouse.down = false);
canvas.addEventListener('wheel', e => { if (G.mode === 'play') G.throttle = clamp(G.throttle - Math.sign(e.deltaY) * 0.05, 0, 1); }, { passive: true });

// ---- sound: little synth engine, wind and chimes (starts on a gesture) -----
const audio = {
  ctx: null, master: null, eng: null, engGain: null, windGain: null, muted: false,
  unlock() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    try {
      const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain(); this.master.gain.value = this.muted ? 0 : 0.5;
      this.master.connect(this.ctx.destination);
      const lp = this.ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 420;
      this.engGain = this.ctx.createGain(); this.engGain.gain.value = 0.0;
      this.eng = this.ctx.createOscillator(); this.eng.type = 'sawtooth'; this.eng.frequency.value = 72;
      const sub = this.ctx.createOscillator(); sub.type = 'triangle'; sub.frequency.value = 36;
      this.eng.connect(lp); sub.connect(lp); lp.connect(this.engGain); this.engGain.connect(this.master);
      this.eng.start(); sub.start(); this.sub = sub; this.lp = lp;
      const len = this.ctx.sampleRate * 2, buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const d = buf.getChannelData(0); let last = 0;
      for (let i = 0; i < len; i++) { const w = Math.random() * 2 - 1; last = (last + 0.03 * w) / 1.03; d[i] = last * 3.2; }
      const src = this.ctx.createBufferSource(); src.buffer = buf; src.loop = true;
      const bp = this.ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 900; bp.Q.value = 0.6;
      this.windGain = this.ctx.createGain(); this.windGain.gain.value = 0;
      src.connect(bp); bp.connect(this.windGain); this.windGain.connect(this.master); src.start();
    } catch (err) { /* sound is a garnish, never a blocker */ }
  },
  setMuted(m) { this.muted = m; if (this.master) this.master.gain.value = m ? 0 : 0.5; },
  update() {
    if (!this.ctx) return;
    const on = G.mode === 'play' && G.fuel > 0;
    const rpm = on ? 55 + G.throttle * 95 + G.speed * 0.25 : 0;
    this.eng.frequency.setTargetAtTime(Math.max(30, rpm), this.ctx.currentTime, 0.08);
    this.sub.frequency.setTargetAtTime(Math.max(15, rpm / 2), this.ctx.currentTime, 0.08);
    this.lp.frequency.setTargetAtTime(300 + G.throttle * 700, this.ctx.currentTime, 0.1);
    this.engGain.gain.setTargetAtTime(on ? 0.05 + G.throttle * 0.075 : 0, this.ctx.currentTime, 0.12);
    this.windGain.gain.setTargetAtTime(G.mode === 'play' ? clamp((G.speed - 30) / 900, 0, 0.11) : 0, this.ctx.currentTime, 0.15);
  },
  tone(freq, t0, dur, vol = 0.16, type = 'sine') {
    if (!this.ctx) return;
    const o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = type; o.frequency.value = freq;
    g.gain.setValueAtTime(0, this.ctx.currentTime + t0);
    g.gain.linearRampToValueAtTime(vol, this.ctx.currentTime + t0 + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, this.ctx.currentTime + t0 + dur);
    o.connect(g); g.connect(this.master); o.start(this.ctx.currentTime + t0); o.stop(this.ctx.currentTime + t0 + dur + 0.05);
  },
  chime(perfect) { [660, 880, 1320].forEach((f, i) => this.tone(f * (perfect ? 1.335 : 1), i * 0.07, 0.34)); if (perfect) this.tone(1760, 0.22, 0.5, 0.13); },
  warn() { this.tone(1180, 0, 0.11, 0.07, 'square'); },
  thud() { this.tone(58, 0, 0.5, 0.3, 'triangle'); this.tone(41, 0.02, 0.7, 0.26, 'sine'); },
  fanfare() { [523, 659, 784, 1047, 784, 1047].forEach((f, i) => this.tone(f, i * 0.13, 0.42, 0.15, 'triangle')); },
};

// ---- flight model ----------------------------------------------------------
let warnCooldown = 0;
function update(dt) {
  G.prop += dt * (6 + G.throttle * 46 + G.speed * 0.12);
  if (G.msgT > 0) G.msgT -= dt;
  if (G.mode !== 'play') { audio.update(); return; }
  G.time += dt; G.totalTime += dt;
  const L = LEVELS[G.level];

  // throttle: Shift / Ctrl, mouse wheel, or hold mouse button for full power
  if (keys.has('shift')) G.throttle = clamp(G.throttle + dt * 0.55, 0, 1);
  if (keys.has('control')) G.throttle = clamp(G.throttle - dt * 0.55, 0, 1);
  if (mouse.down) G.throttle = clamp(G.throttle + dt * 0.8, 0, 1);
  G.fuel = Math.max(0, G.fuel - dt * (0.16 + G.throttle * 0.5));
  const power = G.fuel > 0 ? G.throttle : 0;

  // steering: mouse position is the stick; keys add on top
  let rollIn = 0, pitchIn = 0;
  if (mouse.active) { rollIn += clamp((mouse.x - 0.5) * 2.4, -1, 1); pitchIn += clamp((0.5 - mouse.y) * 2.1, -1, 1); }
  if (keys.has('a') || keys.has('arrowleft')) rollIn -= 1;
  if (keys.has('d') || keys.has('arrowright')) rollIn += 1;
  if (keys.has('w') || keys.has('arrowup')) pitchIn += 1;
  if (keys.has('s') || keys.has('arrowdown')) pitchIn -= 1;
  rollIn = clamp(rollIn, -1, 1); pitchIn = clamp(pitchIn, -1, 1);

  const gust = L.wind ? Math.sin(G.time * 0.9 + SEED) * L.wind + Math.sin(G.time * 2.7) * L.wind * 0.4 : 0;
  if (G.onGround) {
    G.roll = lerp(G.roll, 0, dt * 4);
    G.heading += rollIn * dt * clamp(G.speed / 55, 0, 1) * 0.55;
    const accel = power * 15 - 2.2 - G.speed * 0.055 - (keys.has('b') ? 11 : 0);
    G.speed = clamp(G.speed + accel * dt, 0, 105);
    G.pitch = lerp(G.pitch, pitchIn > 0.25 && G.speed > 44 ? 0.16 : 0, dt * 3);
    G.alt = terrainH(G.x, G.z) + 2.2; G.vs = 0;
    if (G.pitch > 0.1 && G.speed > 47) { G.onGround = false; G.landed = false; say('Airborne', 'Gear up with G for speed'); }
    if (G.landed && G.speed < 9 && G.ringIdx >= G.rings.length) finishLevel();
  } else {
    const authority = clamp(G.speed / 55, 0.35, 1.15);
    G.roll = lerp(G.roll, rollIn * 1.02 + gust * 0.012, 1 - Math.exp(-dt * 3.4));
    G.heading += Math.sin(G.roll) * dt * 0.62 * authority;
    G.pitch = clamp(G.pitch + pitchIn * dt * 0.72 * authority - G.pitch * dt * 0.55, -0.62, 0.55);
    // energy: engine vs drag vs gravity along the flight path
    const drag = 0.0038 * G.speed * G.speed * (G.gear ? 1.22 : 1) + Math.abs(G.roll) * 2.4;
    G.speed = clamp(G.speed + (power * 21 - drag - Math.sin(G.pitch) * 17.5) * dt, 8, 118);
    G.stall = G.speed < 34;
    if (G.stall) G.pitch = clamp(G.pitch - dt * 0.55, -0.62, 0.55); // nose drops
    const sink = G.stall ? (34 - G.speed) * 0.55 : 0;
    G.vs = Math.sin(G.pitch) * G.speed - sink;
    G.alt += G.vs * dt;
  }
  const horiz = Math.cos(G.pitch) * G.speed;
  G.x += (Math.sin(G.heading) * horiz + gust * 0.35) * dt;
  G.z += (-Math.cos(G.heading) * horiz) * dt;
  G.alt = Math.min(G.alt, 1500);
  // soft world edge: a friendly headwind turns you back
  const distC = Math.hypot(G.x, G.z);
  if (distC > 6800) {
    const home = Math.atan2(-G.x, G.z);
    G.heading += clamp(angWrap(home - G.heading), -1, 1) * dt * 0.35;
    if (warnCooldown <= 0) { say('Edge of the valley', 'Turning you back toward the rings'); warnCooldown = 6; }
  }
  warnCooldown -= dt;
  const agl = G.alt - terrainH(G.x, G.z);
  if ((G.stall || (agl < 55 && G.vs < -7)) && warnCooldown <= 0 && !G.onGround) { audio.warn(); warnCooldown = 0.85; }
  G.shake = G.stall ? 2.4 : Math.abs(gust) * 0.35;

  checkRing();
  checkGround(agl);
  audio.update();
}

function checkRing() {
  const r = G.rings[G.ringIdx]; if (!r) return;
  const side = Math.sign((G.x - r.x) * r.nx + (G.z - r.z) * r.nz) || 1;
  if (G.prevRingSide < 0 && side >= 0) {
    const dx = G.x - r.x, dz = G.z - r.z, dy = G.alt - r.alt;
    const along = dx * r.nx + dz * r.nz;
    const radial = Math.hypot(dx - along * r.nx, dz - along * r.nz, dy);
    if (radial <= r.r) {
      const perfect = radial <= r.r * 0.36;
      G.combo = perfect ? G.combo + 1 : 0;
      const pts = 400 + (perfect ? 350 + G.combo * 100 : Math.round((1 - radial / r.r) * 200));
      G.score += pts; if (perfect) G.perfects++;
      r.done = true; G.ringIdx++; G.prevRingSide = -1;
      audio.chime(perfect);
      if (G.ringIdx >= G.rings.length) say('All rings clear! +' + pts, 'Now land on the runway — gear down (G), gentle and slow');
      else say((perfect ? 'Perfect ring! +' : 'Ring ' + G.ringIdx + ' of ' + G.rings.length + '  +') + pts,
        perfect && G.combo > 1 ? 'Combo x' + G.combo : 'Follow the gold arrow');
    } else if (radial <= r.r * 2.6) {
      G.misses++; G.combo = 0;
      say('Missed the ring', 'Turn back and thread it — the arrow points the way');
      audio.warn();
    }
  }
  if (side !== 0) G.prevRingSide = side;
}

function onRunway() { return Math.abs(G.x) < 34 && Math.abs(G.z) < 470; }
function checkGround(agl) {
  if (G.onGround) {
    if (!onRunway() && agl <= 2.4 && G.speed > 26) crash('Ran off the runway into the rough');
    return;
  }
  if (agl > 2.4) return;
  const aligned = Math.abs(angWrap(G.heading)) < 0.45 || Math.abs(angWrap(G.heading - Math.PI)) < 0.45;
  if (onRunway() && aligned) {
    if (!G.gear) return crash('Belly landing — the gear was up (G)');
    if (G.vs < -7.5) return crash('Came down too hard on the runway');
    if (G.speed > 82) return crash('Touched down far too fast');
    G.onGround = true; G.alt = terrainH(G.x, G.z) + 2.2; G.pitch = 0; audio.thud();
    if (G.ringIdx >= G.rings.length) {
      if (G.speed < 30) return finishLevel();
      say('Touchdown!', 'Brake with B and roll to a stop');
      G.landed = true;
    } else say('Touch-and-go', 'Rings remain — power up (Shift) and lift off, or stop to refuel');
    G.fuel = Math.min(100, G.fuel + 35);
  } else if (agl <= 1.2) {
    crash(onRunway() ? 'Landed across the runway' : 'Flew into the terrain');
  }
  if (G.landed && G.onGround && G.speed < 9 && G.ringIdx >= G.rings.length) finishLevel();
}
function crash(reason) {
  if (G.mode !== 'play') return;
  G.mode = 'over'; G.crashReason = reason; G.shake = 9; audio.thud();
  announce('Crashed. ' + reason);
}
function finishLevel() {
  const L = LEVELS[G.level];
  const timeBonus = Math.max(0, Math.round((L.par - G.time) * 12));
  const fuelBonus = Math.round(G.fuel * 6);
  G.score += 1000 + timeBonus + fuelBonus;
  G.lastBonus = { timeBonus, fuelBonus };
  audio.fanfare();
  if (G.level < LEVELS.length - 1) {
    say('Level clear! Landing bonus +' + (1000 + timeBonus + fuelBonus), 'Next: ' + LEVELS[G.level + 1].name);
    const next = G.level + 1;
    setTimeout(() => { if (G.mode === 'play') startLevel(next, true); }, 2600);
    G.mode = 'play'; G.onGround = true; G.speed = 0; G.throttle = 0; G.landed = false;
  } else {
    G.mode = 'win';
    G.grade = G.score >= 15000 ? 'S' : G.score >= 12000 ? 'A' : G.score >= 9000 ? 'B' : 'C';
    if (G.score > G.best) { G.best = G.score; localStorage.setItem('aurora-skimmer-best', String(G.best)); }
    announce('You win. Score ' + G.score);
  }
}

// ---- rendering -------------------------------------------------------------
const FIELD = ['#69a84f', '#7fb85a', '#5c9a48', '#a9b95c', '#c9b45e', '#8a6f47', '#76ad63', '#94bd6a', '#d8c877', '#6f9e57'];
function mixFog(rgb, t) {
  const f = SKIES[LEVELS[G.level].sky].fog;
  return 'rgb(' + Math.round(lerp(rgb[0], f[0], t)) + ',' + Math.round(lerp(rgb[1], f[1], t)) + ',' + Math.round(lerp(rgb[2], f[2], t)) + ')';
}
function hexRgb(h) { return [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]; }
const FIELD_RGB = FIELD.map(hexRgb);
let simT = 0;

function project(x, z, alt) {
  const dx = x - G.x, dz = z - G.z;
  const fx = Math.sin(G.heading), fz = -Math.cos(G.heading);
  const rx = Math.cos(G.heading), rz = Math.sin(G.heading);
  const d = dx * fx + dz * fz, lat = dx * rx + dz * rz;
  const focal = H * 0.92, horizon = H * 0.44 + G.pitch * H * 0.85;
  return { d, lat, sx: W / 2 + (lat / Math.max(d, 1)) * focal, sy: horizon - ((alt - G.alt) / Math.max(d, 1)) * focal, focal, horizon };
}

function drawSky() {
  const sky = SKIES[LEVELS[G.level].sky];
  const horizon = H * 0.44 + G.pitch * H * 0.85;
  const g = ctx.createLinearGradient(0, 0, 0, Math.max(horizon, 1));
  g.addColorStop(0, sky.top); g.addColorStop(0.62, sky.mid); g.addColorStop(1, sky.hor);
  ctx.fillStyle = g; ctx.fillRect(-W * 0.3, -H * 0.3, W * 1.6, horizon + H * 0.3);
  // stars fade in at dusk
  if (LEVELS[G.level].sky === 2) {
    ctx.fillStyle = 'rgba(255,255,255,0.8)';
    for (let i = 0; i < 130; i++) {
      const sx = hash2(i, 41) * W * 1.4 - W * 0.2, sy = hash2(i, 97) * horizon * 0.75;
      ctx.globalAlpha = 0.25 + hash2(i, 7) * 0.75;
      ctx.fillRect(sx, sy, 2, 2);
    }
    ctx.globalAlpha = 1;
  }
  // sun, placed by heading so it wheels around as you turn
  const sunAng = angWrap(0.85 - G.heading);
  if (Math.abs(sunAng) < 1.35) {
    const sx = W / 2 + Math.tan(sunAng) * H * 0.92, sy = horizon - H * (LEVELS[G.level].sky === 2 ? 0.10 : 0.30);
    const glow = ctx.createRadialGradient(sx, sy, 4, sx, sy, H * 0.34);
    glow.addColorStop(0, 'rgba(255,240,190,0.95)'); glow.addColorStop(0.18, 'rgba(255,220,150,0.45)'); glow.addColorStop(1, 'rgba(255,220,150,0)');
    ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(sx, sy, H * 0.34, 0, TAU); ctx.fill();
    ctx.fillStyle = sky.sun; ctx.beginPath(); ctx.arc(sx, sy, H * 0.035, 0, TAU); ctx.fill();
  }
  // aurora ribbons — the Skimmer's namesake, strongest at dusk
  const strength = [0.05, 0.16, 0.85][LEVELS[G.level].sky];
  for (let band = 0; band < 3; band++) {
    ctx.beginPath();
    for (let x = -W * 0.25; x <= W * 1.25; x += 26) {
      const y = H * (0.07 + band * 0.055) + Math.sin(x * 0.0035 + simT * 0.24 + band * 1.7 + G.heading) * H * 0.035
        + Math.sin(x * 0.011 - simT * 0.13) * H * 0.012;
      x === -W * 0.25 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
    }
    ctx.strokeStyle = band === 1 ? 'rgba(150,110,255,' + 0.20 * strength + ')' : 'rgba(80,255,180,' + 0.30 * strength + ')';
    ctx.lineWidth = H * (0.045 - band * 0.009); ctx.lineCap = 'round'; ctx.stroke();
  }
  ctx.lineWidth = 1;
}

function drawMountains() {
  const horizon = H * 0.44 + G.pitch * H * 0.85;
  const layers = [
    { base: 0.015, amp: 0.20, col: LEVELS[G.level].sky === 2 ? '#2c3560' : '#7d94b8', snow: 'rgba(255,255,255,0.85)', f: 2.1, off: 40 },
    { base: 0.0, amp: 0.13, col: LEVELS[G.level].sky === 2 ? '#232c4e' : '#5d7ea6', snow: 'rgba(255,255,255,0.95)', f: 3.4, off: 190 },
  ];
  for (const L of layers) {
    const pts = [];
    for (let x = -W * 0.3; x <= W * 1.3; x += 14) {
      const ang = G.heading + Math.atan((x - W / 2) / (H * 0.92));
      const n = 0.5 + 0.5 * Math.sin(ang * L.f + L.off + SEED) * Math.sin(ang * (L.f * 2.7) + L.off * 2)
        + 0.28 * Math.sin(ang * 9.1 + L.off);
      const peak = clamp(n, 0.04, 1.15);
      pts.push([x, horizon - H * (L.base + peak * L.amp), peak]);
    }
    ctx.beginPath(); ctx.moveTo(pts[0][0], horizon + 4);
    pts.forEach(p => ctx.lineTo(p[0], p[1]));
    ctx.lineTo(pts[pts.length - 1][0], horizon + 4); ctx.closePath();
    ctx.fillStyle = L.col; ctx.fill();
    ctx.fillStyle = L.snow;
    for (let i = 2; i < pts.length - 2; i++) {
      if (pts[i][2] > 0.92 && pts[i][1] < pts[i - 1][1] && pts[i][1] <= pts[i + 1][1]) {
        const [x, y] = pts[i], w = 15 + pts[i][2] * 16;
        ctx.beginPath(); ctx.moveTo(x - w, y + w * 0.85); ctx.lineTo(x, y); ctx.lineTo(x + w, y + w * 0.85);
        ctx.lineTo(x + w * 0.35, y + w * 0.55); ctx.lineTo(x, y + w * 0.8); ctx.lineTo(x - w * 0.35, y + w * 0.55);
        ctx.closePath(); ctx.fill();
      }
    }
  }
}

function groundColor(x, z, d) {
  const amb = SKIES[LEVELS[G.level].sky].amb;
  const fogT = clamp(d / 6800, 0, 0.88);
  const h = terrainH(x, z);
  let rgb;
  if (Math.abs(x - riverX(z)) < 58) {
    const sparkle = hash2(Math.floor(x / 26), Math.floor(z / 26)) > 0.82 ? 38 : 0;
    rgb = [52 + sparkle, 118 + sparkle, 178 + sparkle];
  } else if (h > 330) rgb = h > 470 ? [238, 242, 248] : [122, 116, 124];
  else if (h > 205) rgb = [96, 110, 88];
  else {
    const cell = 335, cx = Math.floor(x / cell), cz = Math.floor(z / cell);
    rgb = FIELD_RGB[Math.floor(hash2(cx, cz) * FIELD_RGB.length) % FIELD_RGB.length].slice();
    // crop rows + field borders give the patchwork its grain
    const fx = ((x % cell) + cell) % cell, fz = ((z % cell) + cell) % cell;
    if (fx < 13 || fz < 13) rgb = rgb.map(v => v * 0.62);
    else if (Math.floor((hash2(cx, cz) > 0.5 ? x : z) / 34) % 2 === 0) rgb = rgb.map(v => v * 0.93);
    for (const v of VILLAGES) {
      if (Math.hypot(x - v.x, z - v.z) < 300) { rgb = hash2(cx * 3, cz * 3) > 0.45 ? [168, 128, 104] : [128, 124, 118]; break; }
    }
  }
  const shade = amb * (0.86 + clamp(h / 420, 0, 0.3));
  return mixFog(rgb.map(v => clamp(v * shade, 0, 255)), fogT);
}

function drawGround() {
  const focal = H * 0.92, horizon = H * 0.44 + G.pitch * H * 0.85;
  const agl = Math.max(6, G.alt - terrainH(G.x, G.z));
  const fx = Math.sin(G.heading), fz = -Math.cos(G.heading);
  const rx = Math.cos(G.heading), rz = Math.sin(G.heading);
  const strips = 112, cols = 112;
  ctx.fillStyle = mixFog([96, 138, 92], 0.42);
  ctx.fillRect(-W * 0.3, horizon - 3, W * 1.6, H * 1.1);
  let prevY = horizon;
  for (let i = strips - 1; i >= 0; i--) {
    const t = i / (strips - 1);
    const d = 26 * Math.pow(7600 / 26, t);
    const y = horizon + (focal * agl) / d;
    if (y < horizon - 2) continue;
    const yTop = Math.max(horizon, Math.min(y, H * 1.25));
    const dNext = 26 * Math.pow(7600 / 26, Math.max(0, (i - 1) / (strips - 1)));
    const yBot = i === 0 ? H * 1.3 : horizon + (focal * agl) / dNext;
    if (yBot < horizon) continue;
    const halfSpan = ((W * 0.85) / focal) * d;
    for (let c = 0; c < cols; c++) {
      const lat0 = -halfSpan + (2 * halfSpan * c) / cols;
      const lat1 = -halfSpan + (2 * halfSpan * (c + 1)) / cols;
      const wx = G.x + fx * d + rx * (lat0 + lat1) / 2;
      const wz = G.z + fz * d + rz * (lat0 + lat1) / 2;
      const sx0 = W / 2 + (lat0 / d) * focal, sx1 = W / 2 + (lat1 / d) * focal;
      ctx.fillStyle = groundColor(wx, wz, d);
      ctx.fillRect(sx0 - 0.6, yTop - 0.6, sx1 - sx0 + 1.2, Math.max(1.2, yBot - yTop + 1.2));
    }
    prevY = y;
  }
  void prevY;
}

function drawRunway() {
  const corners = [[-32, -470], [32, -470], [32, 470], [-32, 470]].map(([x, z]) => project(x, z, 1));
  if (corners.every(c => c.d < 20)) return;
  const drawPoly = (pts, fill) => {
    ctx.beginPath(); pts.forEach((p, i) => i ? ctx.lineTo(p.sx, p.sy) : ctx.moveTo(p.sx, p.sy));
    ctx.closePath(); ctx.fillStyle = fill; ctx.fill();
  };
  // apron + asphalt (only when the near end is in front of us)
  if (corners.some(c => c.d > 30)) {
    const safe = corners.map(c => c.d > 25 ? c : project(c === corners[0] || c === corners[3] ? -32 : 32, G.z + (c === corners[0] || c === corners[1] ? -1 : 1) * 25 * Math.sign(-Math.cos(G.heading) || 1), 1));
    void safe;
    drawPoly(corners.map(c => ({ sx: clamp(c.sx, -W, W * 2), sy: clamp(c.sy, -H, H * 2) })), '#3c4148');
  }
  // threshold bars, centreline dashes, edge lights
  for (let z = -440; z <= 440; z += 55) {
    const a = project(-3.2, z, 1.2), b = project(3.2, z, 1.2), c = project(3.2, z + 26, 1.2), e = project(-3.2, z + 26, 1.2);
    if (a.d > 25 && c.d > 25) drawPoly([a, b, c, e], 'rgba(245,248,250,0.92)');
  }
  for (const zz of [-452, 452]) for (let i = -3; i <= 3; i++) {
    const a = project(i * 8 - 2.4, zz, 1.2), b = project(i * 8 + 2.4, zz, 1.2);
    const c = project(i * 8 + 2.4, zz + (zz < 0 ? 34 : -34), 1.2), e = project(i * 8 - 2.4, zz + (zz < 0 ? 34 : -34), 1.2);
    if (a.d > 25 && c.d > 25) drawPoly([a, b, c, e], 'rgba(245,248,250,0.95)');
  }
  for (let z = -470; z <= 470; z += 78) for (const xx of [-36, 36]) {
    const p = project(xx, z, 2.5); if (p.d < 25) continue;
    const s = clamp(900 / p.d, 1.4, 7);
    ctx.fillStyle = '#ffd76a'; ctx.beginPath(); ctx.arc(p.sx, p.sy, s, 0, TAU); ctx.fill();
    ctx.fillStyle = 'rgba(255,215,106,0.25)'; ctx.beginPath(); ctx.arc(p.sx, p.sy, s * 2.6, 0, TAU); ctx.fill();
  }
  // windsock + hangar beside the strip
  const wp = project(85, 330, 0);
  if (wp.d > 30) {
    const s = clamp(2600 / wp.d, 3, 46);
    ctx.strokeStyle = '#e8edf2'; ctx.lineWidth = Math.max(1.5, s * 0.07);
    ctx.beginPath(); ctx.moveTo(wp.sx, wp.sy); ctx.lineTo(wp.sx, wp.sy - s); ctx.stroke();
    ctx.fillStyle = '#ff7a3c';
    ctx.beginPath(); ctx.moveTo(wp.sx, wp.sy - s); ctx.lineTo(wp.sx + s * 0.85, wp.sy - s * 0.88); ctx.lineTo(wp.sx, wp.sy - s * 0.74); ctx.closePath(); ctx.fill();
  }
  const hp = project(-150, 180, 0);
  if (hp.d > 40) {
    const s = clamp(9000 / hp.d, 6, 130);
    ctx.fillStyle = '#7a4a38'; ctx.fillRect(hp.sx - s, hp.sy - s * 0.42, s * 2, s * 0.42);
    ctx.fillStyle = '#9c5a40';
    ctx.beginPath(); ctx.moveTo(hp.sx - s * 1.08, hp.sy - s * 0.42); ctx.lineTo(hp.sx, hp.sy - s * 0.78); ctx.lineTo(hp.sx + s * 1.08, hp.sy - s * 0.42); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#2e3440'; ctx.fillRect(hp.sx - s * 0.55, hp.sy - s * 0.4, s * 1.1, s * 0.4);
  }
}

function drawScenery() {
  const items = [];
  for (const t of TREES) { const p = project(t.x, t.z, terrainH(t.x, t.z)); if (p.d > 35 && p.d < 3400 && p.sx > -60 && p.sx < W + 60) items.push({ p, t, kind: 'tree' }); }
  for (const hse of HOUSES) { const p = project(hse.x, hse.z, terrainH(hse.x, hse.z)); if (p.d > 35 && p.d < 3000 && p.sx > -80 && p.sx < W + 80) items.push({ p, t: hse, kind: 'house' }); }
  items.sort((a, b) => b.p.d - a.p.d);
  for (const { p, t, kind } of items) {
    const fogA = clamp(1 - p.d / 3600, 0.25, 1);
    ctx.globalAlpha = fogA;
    if (kind === 'tree') {
      const s = clamp(1500 * t.s / p.d, 1.5, 54);
      ctx.fillStyle = '#5a4230'; ctx.fillRect(p.sx - s * 0.05, p.sy - s * 0.32, s * 0.1, s * 0.32);
      ctx.fillStyle = LEVELS[G.level].sky === 2 ? '#1d4630' : '#2c6b3e';
      for (let i = 0; i < 3; i++) {
        const wdt = s * (0.62 - i * 0.16), y0 = p.sy - s * (0.26 + i * 0.3);
        ctx.beginPath(); ctx.moveTo(p.sx - wdt / 2, y0); ctx.lineTo(p.sx + wdt / 2, y0); ctx.lineTo(p.sx, y0 - s * 0.42); ctx.closePath(); ctx.fill();
      }
    } else {
      const s = clamp(2400 / p.d, 2, 62);
      ctx.fillStyle = t.hue > 0.5 ? '#e8ddc8' : '#d9c4a8';
      ctx.fillRect(p.sx - s * 0.55, p.sy - s * 0.42, s * 1.1, s * 0.42);
      ctx.fillStyle = t.hue > 0.5 ? '#a34a34' : '#7c4a3a';
      ctx.beginPath(); ctx.moveTo(p.sx - s * 0.66, p.sy - s * 0.42); ctx.lineTo(p.sx, p.sy - s * 0.78); ctx.lineTo(p.sx + s * 0.66, p.sy - s * 0.42); ctx.closePath(); ctx.fill();
      if (s > 13) { ctx.fillStyle = '#ffe9a0'; ctx.fillRect(p.sx - s * 0.34, p.sy - s * 0.32, s * 0.17, s * 0.17); ctx.fillRect(p.sx + s * 0.16, p.sy - s * 0.32, s * 0.17, s * 0.17); }
    }
  }
  ctx.globalAlpha = 1;
  // clouds drift slowly east
  const drift = (simT * 7) % 13000;
  const clouds = [];
  for (const c of CLOUDS) {
    const x = ((c.x + drift + 6500) % 13000) - 6500;
    const p = project(x, c.z, c.alt);
    if (p.d > 120 && p.sx > -320 && p.sx < W + 320) clouds.push({ p, c });
  }
  clouds.sort((a, b) => b.p.d - a.p.d);
  for (const { p, c } of clouds) {
    const s = clamp(c.s * H * 0.92 / p.d, 8, 340);
    const base = LEVELS[G.level].sky === 2 ? 'rgba(240,200,190,' : 'rgba(255,255,255,';
    for (const [ox, oy, r] of [[0, 0, 0.5], [-0.42, 0.08, 0.36], [0.44, 0.07, 0.38], [-0.15, -0.16, 0.34], [0.2, -0.13, 0.3]]) {
      ctx.fillStyle = base + (0.34 + r * 0.5) + ')';
      ctx.beginPath(); ctx.ellipse(p.sx + ox * s, p.sy + oy * s, r * s, r * s * 0.52, 0, 0, TAU); ctx.fill();
    }
  }
}

function drawRings() {
  const order = G.rings.map((r, i) => ({ r, i, d: Math.hypot(r.x - G.x, r.z - G.z) })).sort((a, b) => b.d - a.d);
  for (const { r, i } of order) {
    const c = project(r.x, r.z, r.alt);
    if (c.d < 12) continue;
    const isNext = i === G.ringIdx;
    const pulse = isNext ? 1 + Math.sin(simT * 4.2) * 0.045 : 1;
    // ring circle in its own plane, projected point by point
    const pts = [];
    for (let a = 0; a <= 40; a++) {
      const th = (a / 40) * TAU;
      const px = r.x + (-r.nz) * Math.cos(th) * r.r * pulse;
      const pz = r.z + (r.nx) * Math.cos(th) * r.r * pulse;
      const p = project(px, pz, r.alt + Math.sin(th) * r.r * pulse);
      pts.push(p);
    }
    if (pts.every(p => p.d < 8)) continue;
    const col = r.done ? '90,230,150' : isNext ? '255,196,64' : '64,220,220';
    const width = clamp(2600 / c.d, 1.6, 15);
    for (const [wMul, alpha] of [[3.4, 0.16], [1.9, 0.35], [1, isNext ? 0.98 : 0.75]]) {
      ctx.beginPath();
      pts.forEach((p, j) => j ? ctx.lineTo(p.sx, p.sy) : ctx.moveTo(p.sx, p.sy));
      ctx.strokeStyle = 'rgba(' + col + ',' + alpha + ')';
      ctx.lineWidth = width * wMul; ctx.lineJoin = 'round'; ctx.stroke();
    }
    // beacon chevrons on the next ring + number tag
    if (isNext && c.d < 2600) {
      const s = clamp(1500 / c.d, 4, 26);
      ctx.fillStyle = 'rgba(255,214,100,0.95)';
      for (const dir of [-1, 1]) {
        const bx = c.sx + dir * (r.r * pulse * H * 0.92 / c.d + s * 1.5);
        ctx.beginPath(); ctx.moveTo(bx, c.sy - s); ctx.lineTo(bx - dir * s, c.sy); ctx.lineTo(bx, c.sy + s); ctx.closePath(); ctx.fill();
      }
    }
    if (c.d < 3200 && c.sx > -80 && c.sx < W + 80) {
      ctx.font = '700 ' + clamp(1500 / c.d, 10, 21) + 'px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(10,20,34,0.55)';
      const label = r.done ? '✓' : String(i + 1);
      const tw = ctx.measureText(label).width + 14;
      ctx.beginPath(); ctx.roundRect(c.sx - tw / 2, c.sy - r.r * H * 0.92 / c.d - 30, tw, 22, 7); ctx.fill();
      ctx.fillStyle = r.done ? '#7df0ae' : isNext ? '#ffd664' : '#a8ecec';
      ctx.fillText(label, c.sx, c.sy - r.r * H * 0.92 / c.d - 14);
    }
  }
  ctx.lineWidth = 1;
}

function drawPlaneShadow() {
  const agl = G.alt - terrainH(G.x, G.z);
  if (agl > 700 || G.cam === 'cockpit') return;
  const horizon = H * 0.44 + G.pitch * H * 0.85;
  const y = horizon + (H * 0.92 * Math.max(agl, 4)) / 95;
  if (y > H) return;
  const s = clamp(H * 0.16 * (1 - agl / 900), 26, H * 0.17);
  ctx.save(); ctx.translate(W / 2 + agl * 0.12, y); ctx.rotate(-G.roll * 0.4);
  ctx.fillStyle = 'rgba(12,26,18,' + clamp(0.34 - agl / 2600, 0.05, 0.34) + ')';
  ctx.beginPath(); ctx.ellipse(0, 0, s * 1.7, s * 0.24, 0, 0, TAU); ctx.fill();
  ctx.beginPath(); ctx.ellipse(0, s * 0.1, s * 0.34, s * 0.62, 0, 0, TAU); ctx.fill();
  ctx.restore();
}

// The Skimmer herself: cream-and-teal taildragger, drawn big in chase view.
function drawPlane() {
  if (G.cam === 'cockpit') {
    // nose + spinning prop arc over the glareshield
    const cx = W / 2, cy = H * 1.02, s = H * 0.30;
    ctx.save(); ctx.translate(cx, cy); ctx.rotate(-G.roll * 0.85);
    ctx.fillStyle = 'rgba(30,34,40,0.20)';
    ctx.beginPath(); ctx.ellipse(0, -s * 0.62, s * 0.98, s * 0.98, 0, Math.PI, TAU); ctx.fill();
    ctx.strokeStyle = 'rgba(240,244,248,0.5)'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.ellipse(0, -s * 0.62, s * 0.98, s * 0.98, 0, Math.PI * 1.06, Math.PI * 1.94); ctx.stroke();
    const grad = ctx.createLinearGradient(-s * 0.3, 0, s * 0.3, 0);
    grad.addColorStop(0, '#0e6f73'); grad.addColorStop(0.5, '#17a2a6'); grad.addColorStop(1, '#0b5a5e');
    ctx.fillStyle = grad;
    ctx.beginPath(); ctx.ellipse(0, -s * 0.30, s * 0.30, s * 0.52, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = '#f4ead2'; ctx.beginPath(); ctx.ellipse(0, -s * 0.52, s * 0.13, s * 0.2, 0, 0, TAU); ctx.fill();
    ctx.restore();
    return;
  }
  const s = H * 0.172;
  const cx = W / 2 + Math.sin(simT * 31) * G.shake * 0.4;
  const cy = H * 0.645 + G.pitch * H * 0.10 + Math.cos(simT * 27) * G.shake * 0.35;
  ctx.save(); ctx.translate(cx, cy); ctx.rotate(G.roll * 0.92);
  const cream = '#f6ecd4', teal = '#12858a', tealD = '#0b5f64', orange = '#ff8a3c';
  // main wing (behind fuselage), slight dihedral, aileron stripes
  for (const dir of [-1, 1]) {
    const wg = ctx.createLinearGradient(dir * s * 0.2, 0, dir * s * 1.85, 0);
    wg.addColorStop(0, teal); wg.addColorStop(0.75, teal); wg.addColorStop(1, orange);
    ctx.fillStyle = wg;
    ctx.beginPath();
    ctx.moveTo(dir * s * 0.16, -s * 0.10);
    ctx.lineTo(dir * s * 1.86, -s * 0.34);
    ctx.quadraticCurveTo(dir * s * 1.98, -s * 0.30, dir * s * 1.92, -s * 0.13);
    ctx.lineTo(dir * s * 0.20, s * 0.16);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.20)';
    ctx.beginPath();
    ctx.moveTo(dir * s * 0.2, -s * 0.08); ctx.lineTo(dir * s * 1.84, -s * 0.32);
    ctx.lineTo(dir * s * 1.84, -s * 0.24); ctx.lineTo(dir * s * 0.2, 0); ctx.closePath(); ctx.fill();
    // strut
    ctx.strokeStyle = tealD; ctx.lineWidth = s * 0.035;
    ctx.beginPath(); ctx.moveTo(dir * s * 0.20, s * 0.34); ctx.lineTo(dir * s * 0.95, -s * 0.16); ctx.stroke();
    // nav light
    ctx.fillStyle = dir < 0 ? '#ff4444' : '#3dff7a';
    ctx.beginPath(); ctx.arc(dir * s * 1.9, -s * 0.22, s * 0.045, 0, TAU); ctx.fill();
    ctx.fillStyle = dir < 0 ? 'rgba(255,68,68,0.3)' : 'rgba(61,255,122,0.3)';
    ctx.beginPath(); ctx.arc(dir * s * 1.9, -s * 0.22, s * 0.11, 0, TAU); ctx.fill();
  }
  // tailplane + fin
  for (const dir of [-1, 1]) {
    ctx.fillStyle = teal;
    ctx.beginPath();
    ctx.moveTo(dir * s * 0.08, s * 0.52); ctx.lineTo(dir * s * 0.72, s * 0.42);
    ctx.lineTo(dir * s * 0.74, s * 0.56); ctx.lineTo(dir * s * 0.10, s * 0.66); ctx.closePath(); ctx.fill();
  }
  ctx.fillStyle = orange;
  ctx.beginPath();
  ctx.moveTo(-s * 0.07, s * 0.66); ctx.quadraticCurveTo(-s * 0.10, s * 0.10, 0, s * 0.02);
  ctx.quadraticCurveTo(s * 0.10, s * 0.10, s * 0.07, s * 0.66); ctx.closePath(); ctx.fill();
  ctx.fillStyle = cream;
  ctx.beginPath(); ctx.arc(0, s * 0.30, s * 0.062, 0, TAU); ctx.fill();
  ctx.fillStyle = tealD; ctx.font = '900 ' + s * 0.11 + 'px system-ui, sans-serif'; ctx.textAlign = 'center';
  ctx.fillText('A', 0, s * 0.34);
  // fuselage: tapered body from tail (near us) to cowling
  const fg = ctx.createLinearGradient(-s * 0.34, 0, s * 0.34, 0);
  fg.addColorStop(0, '#d9cba6'); fg.addColorStop(0.32, cream); fg.addColorStop(0.55, '#fffaf0'); fg.addColorStop(1, '#cbbd97');
  ctx.fillStyle = fg;
  ctx.beginPath();
  ctx.moveTo(0, -s * 1.02);
  ctx.bezierCurveTo(s * 0.34, -s * 0.92, s * 0.36, -s * 0.30, s * 0.27, s * 0.18);
  ctx.bezierCurveTo(s * 0.20, s * 0.52, s * 0.12, s * 0.70, 0, s * 0.74);
  ctx.bezierCurveTo(-s * 0.12, s * 0.70, -s * 0.20, s * 0.52, -s * 0.27, s * 0.18);
  ctx.bezierCurveTo(-s * 0.36, -s * 0.30, -s * 0.34, -s * 0.92, 0, -s * 1.02);
  ctx.closePath(); ctx.fill();
  // cheatline stripe
  ctx.strokeStyle = teal; ctx.lineWidth = s * 0.07;
  for (const dir of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(dir * s * 0.30, -s * 0.55);
    ctx.quadraticCurveTo(dir * s * 0.33, s * 0.05, dir * s * 0.13, s * 0.62);
    ctx.stroke();
  }
  // canopy with pilot silhouette + glint
  const cg = ctx.createLinearGradient(-s * 0.2, -s * 0.6, s * 0.2, -s * 0.1);
  cg.addColorStop(0, '#bfe6f2'); cg.addColorStop(0.5, '#5d93ad'); cg.addColorStop(1, '#2c5468');
  ctx.fillStyle = cg;
  ctx.beginPath(); ctx.ellipse(0, -s * 0.34, s * 0.20, s * 0.34, 0, 0, TAU); ctx.fill();
  ctx.fillStyle = 'rgba(40,32,28,0.85)';
  ctx.beginPath(); ctx.arc(0, -s * 0.26, s * 0.085, 0, TAU); ctx.fill(); // pilot head
  ctx.fillStyle = '#c94f30'; ctx.beginPath(); ctx.arc(0, -s * 0.30, s * 0.09, Math.PI, TAU); ctx.fill(); // cap
  ctx.strokeStyle = 'rgba(255,255,255,0.75)'; ctx.lineWidth = s * 0.028;
  ctx.beginPath(); ctx.ellipse(0, -s * 0.34, s * 0.20, s * 0.34, 0, Math.PI * 1.15, Math.PI * 1.55); ctx.stroke();
  ctx.strokeStyle = tealD; ctx.lineWidth = s * 0.03;
  ctx.beginPath(); ctx.ellipse(0, -s * 0.34, s * 0.20, s * 0.34, 0, 0, TAU); ctx.stroke();
  // cowling + spinner + prop blur
  ctx.fillStyle = teal;
  ctx.beginPath(); ctx.ellipse(0, -s * 0.94, s * 0.27, s * 0.20, 0, 0, TAU); ctx.fill();
  ctx.fillStyle = 'rgba(20,26,32,0.28)';
  ctx.beginPath(); ctx.ellipse(0, -s * 1.06, s * 0.66, s * 0.66, 0, 0, TAU); ctx.fill();
  ctx.strokeStyle = 'rgba(235,242,248,0.55)'; ctx.lineWidth = s * 0.022;
  ctx.beginPath(); ctx.ellipse(0, -s * 1.06, s * 0.66, s * 0.66, 0, 0, TAU); ctx.stroke();
  for (let i = 0; i < 2; i++) {
    const a = G.prop + i * Math.PI;
    ctx.strokeStyle = 'rgba(50,42,36,0.75)'; ctx.lineWidth = s * 0.075; ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * s * 0.12, -s * 1.06 + Math.sin(a) * s * 0.12);
    ctx.lineTo(Math.cos(a) * s * 0.63, -s * 1.06 + Math.sin(a) * s * 0.63);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,210,90,0.9)'; ctx.lineWidth = s * 0.075;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * s * 0.52, -s * 1.06 + Math.sin(a) * s * 0.52);
    ctx.lineTo(Math.cos(a) * s * 0.63, -s * 1.06 + Math.sin(a) * s * 0.63);
    ctx.stroke();
  }
  ctx.fillStyle = orange; ctx.beginPath(); ctx.arc(0, -s * 1.06, s * 0.10, 0, TAU); ctx.fill();
  ctx.fillStyle = '#fff2d8'; ctx.beginPath(); ctx.arc(-s * 0.03, -s * 1.10, s * 0.035, 0, TAU); ctx.fill();
  // landing gear
  if (G.gear) {
    for (const dir of [-1, 1]) {
      ctx.strokeStyle = '#39424e'; ctx.lineWidth = s * 0.045;
      ctx.beginPath(); ctx.moveTo(dir * s * 0.18, s * 0.28); ctx.lineTo(dir * s * 0.42, s * 0.62); ctx.stroke();
      ctx.fillStyle = '#1d2229';
      ctx.beginPath(); ctx.ellipse(dir * s * 0.44, s * 0.68, s * 0.085, s * 0.13, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = '#cfd6de'; ctx.beginPath(); ctx.arc(dir * s * 0.44, s * 0.68, s * 0.038, 0, TAU); ctx.fill();
      ctx.fillStyle = cream; // wheel spat
      ctx.beginPath(); ctx.ellipse(dir * s * 0.44, s * 0.60, s * 0.10, s * 0.10, 0, Math.PI, TAU); ctx.fill();
    }
    ctx.fillStyle = '#1d2229'; ctx.beginPath(); ctx.arc(0, s * 0.78, s * 0.05, 0, TAU); ctx.fill();
  }
  ctx.restore();
}

// ---- HUD + instrument panel ------------------------------------------------
function panel(x, y, w, h, r = 12) {
  ctx.beginPath(); ctx.roundRect(x, y, w, h, r);
  ctx.fillStyle = 'rgba(10,20,34,0.62)'; ctx.fill();
  ctx.strokeStyle = 'rgba(160,210,235,0.35)'; ctx.lineWidth = 1.2; ctx.stroke();
}
function hudText(txt, x, y, size, col = '#eaf6ff', align = 'left', weight = 700) {
  ctx.font = weight + ' ' + size + 'px system-ui, sans-serif';
  ctx.textAlign = align; ctx.fillStyle = col; ctx.fillText(txt, x, y);
}
const fmtTime = t => Math.floor(t / 60) + ':' + String(Math.floor(t % 60)).padStart(2, '0');

function drawDial(cx, cy, r, label, drawFace) {
  const g = ctx.createRadialGradient(cx - r * 0.3, cy - r * 0.35, r * 0.2, cx, cy, r);
  g.addColorStop(0, '#2c3a4c'); g.addColorStop(1, '#101a28');
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, TAU); ctx.fillStyle = g; ctx.fill();
  ctx.strokeStyle = '#8fb6cc'; ctx.lineWidth = 2.4; ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.16)'; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.arc(cx, cy, r * 0.9, 0, TAU); ctx.stroke();
  ctx.save(); ctx.beginPath(); ctx.arc(cx, cy, r * 0.92, 0, TAU); ctx.clip();
  drawFace();
  ctx.restore();
  hudText(label, cx, cy + r + 15, 10.5, '#9fc6da', 'center', 700);
}
function needle(cx, cy, r, ang, col = '#ffd664') {
  ctx.strokeStyle = col; ctx.lineWidth = 3; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(cx - Math.cos(ang) * r * 0.18, cy - Math.sin(ang) * r * 0.18);
  ctx.lineTo(cx + Math.cos(ang) * r * 0.78, cy + Math.sin(ang) * r * 0.78); ctx.stroke();
  ctx.fillStyle = '#e8f2f8'; ctx.beginPath(); ctx.arc(cx, cy, 3.6, 0, TAU); ctx.fill();
}

function drawInstruments() {
  const big = G.cam === 'cockpit';
  const ph = big ? H * 0.235 : H * 0.175;
  const py = H - ph;
  // dashboard slab with a lit top edge
  const g = ctx.createLinearGradient(0, py, 0, H);
  g.addColorStop(0, 'rgba(24,36,52,0.94)'); g.addColorStop(0.12, 'rgba(16,26,40,0.96)'); g.addColorStop(1, 'rgba(8,14,24,0.98)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(-10, H + 10); ctx.lineTo(-10, py + ph * 0.30);
  ctx.quadraticCurveTo(W / 2, py - ph * 0.34, W + 10, py + ph * 0.30);
  ctx.lineTo(W + 10, H + 10); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(140,210,240,0.55)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(-10, py + ph * 0.30); ctx.quadraticCurveTo(W / 2, py - ph * 0.34, W + 10, py + ph * 0.30); ctx.stroke();

  const r = ph * 0.315, cy = py + ph * 0.52;
  const cx0 = W / 2;
  const altFt = G.alt * 3.281, spdKt = G.speed * 1.944;
  const hdgDeg = ((G.heading * 180 / Math.PI) % 360 + 360) % 360;
  // attitude indicator
  drawDial(cx0, cy, r * 1.12, 'ATTITUDE', () => {
    ctx.save(); ctx.translate(cx0, cy); ctx.rotate(-G.roll);
    const off = G.pitch * r * 1.5;
    ctx.fillStyle = '#3f8fd2'; ctx.fillRect(-r * 1.3, -r * 1.3 + off, r * 2.6, r * 1.3);
    ctx.fillStyle = '#8a5f36'; ctx.fillRect(-r * 1.3, off, r * 2.6, r * 1.3);
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(-r * 1.2, off); ctx.lineTo(r * 1.2, off); ctx.stroke();
    ctx.lineWidth = 1.2;
    for (const p of [-0.5, -0.25, 0.25, 0.5]) {
      ctx.beginPath(); ctx.moveTo(-r * 0.34, off + p * r); ctx.lineTo(r * 0.34, off + p * r); ctx.stroke();
    }
    ctx.restore();
    ctx.strokeStyle = '#ffd664'; ctx.lineWidth = 3.4; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(cx0 - r * 0.62, cy); ctx.lineTo(cx0 - r * 0.18, cy); ctx.lineTo(cx0 - r * 0.18, cy + r * 0.14);
    ctx.moveTo(cx0 + r * 0.62, cy); ctx.lineTo(cx0 + r * 0.18, cy); ctx.lineTo(cx0 + r * 0.18, cy + r * 0.14); ctx.stroke();
    ctx.fillStyle = '#ffd664'; ctx.beginPath(); ctx.arc(cx0, cy, 3.4, 0, TAU); ctx.fill();
  });
  // airspeed
  drawDial(cx0 - r * 2.75, cy, r, 'SPEED kt', () => {
    for (let v = 0; v <= 220; v += 20) {
      const a = Math.PI * 0.75 + (v / 220) * Math.PI * 1.5;
      ctx.strokeStyle = v < 66 ? '#ff6a5e' : '#cfe6f2'; ctx.lineWidth = v % 40 ? 1.4 : 2.6;
      ctx.beginPath();
      ctx.moveTo(cx0 - r * 2.75 + Math.cos(a) * r * 0.74, cy + Math.sin(a) * r * 0.74);
      ctx.lineTo(cx0 - r * 2.75 + Math.cos(a) * r * 0.88, cy + Math.sin(a) * r * 0.88); ctx.stroke();
      if (v % 40 === 0) hudText(String(v), cx0 - r * 2.75 + Math.cos(a) * r * 0.56, cy + Math.sin(a) * r * 0.56 + 4, 10, '#cfe6f2', 'center');
    }
    needle(cx0 - r * 2.75, cy, r, Math.PI * 0.75 + clamp(spdKt / 220, 0, 1) * Math.PI * 1.5);
  });
  // altimeter (100 ft needle, 1000 ft needle)
  drawDial(cx0 + r * 2.75, cy, r, 'ALTITUDE ft', () => {
    for (let v = 0; v < 10; v++) {
      const a = -Math.PI / 2 + v * TAU / 10;
      ctx.strokeStyle = '#cfe6f2'; ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(cx0 + r * 2.75 + Math.cos(a) * r * 0.76, cy + Math.sin(a) * r * 0.76);
      ctx.lineTo(cx0 + r * 2.75 + Math.cos(a) * r * 0.88, cy + Math.sin(a) * r * 0.88); ctx.stroke();
      hudText(String(v), cx0 + r * 2.75 + Math.cos(a) * r * 0.58, cy + Math.sin(a) * r * 0.58 + 4, 11, '#cfe6f2', 'center');
    }
    needle(cx0 + r * 2.75, cy, r * 0.62, -Math.PI / 2 + (altFt / 1000) * TAU, '#9fe8ff');
    needle(cx0 + r * 2.75, cy, r, -Math.PI / 2 + ((altFt % 1000) / 1000) * TAU);
  });
  // compass
  drawDial(cx0 - r * 5.05, cy, r * 0.92, 'HEADING', () => {
    const cards = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
    cards.forEach((c, i) => {
      const a = -Math.PI / 2 + i * TAU / 8 - G.heading;
      hudText(c, cx0 - r * 5.05 + Math.cos(a) * r * 0.62, cy + Math.sin(a) * r * 0.62 + 4, c.length > 1 ? 9.5 : 12,
        c === 'N' ? '#ff8a7a' : '#cfe6f2', 'center', 800);
    });
    ctx.fillStyle = '#ffd664';
    ctx.beginPath(); ctx.moveTo(cx0 - r * 5.05, cy - r * 0.86); ctx.lineTo(cx0 - r * 5.05 - 6, cy - r * 0.66); ctx.lineTo(cx0 - r * 5.05 + 6, cy - r * 0.66); ctx.closePath(); ctx.fill();
    hudText(String(Math.round(hdgDeg)).padStart(3, '0') + '°', cx0 - r * 5.05, cy + 5, 13, '#ffe9a8', 'center', 800);
  });
  // vertical speed
  drawDial(cx0 + r * 5.05, cy, r * 0.92, 'VERT SPEED', () => {
    for (let v = -2000; v <= 2000; v += 500) {
      const a = Math.PI + (v / 2000) * Math.PI * 0.78;
      ctx.strokeStyle = '#cfe6f2'; ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(cx0 + r * 5.05 + Math.cos(a) * r * 0.68, cy + Math.sin(a) * r * 0.68);
      ctx.lineTo(cx0 + r * 5.05 + Math.cos(a) * r * 0.82, cy + Math.sin(a) * r * 0.82); ctx.stroke();
    }
    hudText('+', cx0 + r * 5.05 + r * 0.42, cy - r * 0.42, 13, '#9fe8ae', 'center', 800);
    hudText('–', cx0 + r * 5.05 + r * 0.42, cy + r * 0.55, 13, '#ff9a8a', 'center', 800);
    needle(cx0 + r * 5.05, cy, r * 0.92, Math.PI + clamp(G.vs * 196.85 / 2000, -1, 1) * Math.PI * 0.78, '#9fe8ae');
  });
  // throttle + fuel bars and warning lamps, far left / right
  const bar = (x, label, frac, col) => {
    hudText(label, x, cy - r * 0.95, 10.5, '#9fc6da', 'center');
    ctx.fillStyle = 'rgba(255,255,255,0.13)';
    ctx.beginPath(); ctx.roundRect(x - 13, cy - r * 0.82, 26, r * 1.72, 6); ctx.fill();
    ctx.fillStyle = col;
    const fh = r * 1.72 * clamp(frac, 0, 1);
    ctx.beginPath(); ctx.roundRect(x - 13, cy - r * 0.82 + (r * 1.72 - fh), 26, fh, 6); ctx.fill();
    hudText(Math.round(frac * 100) + '%', x, cy + r * 1.14, 11, '#eaf6ff', 'center');
  };
  bar(cx0 - r * 7.15, 'THROTTLE', G.throttle, '#ffb84d');
  bar(cx0 + r * 7.15, 'FUEL', G.fuel / 100, G.fuel < 22 ? '#ff6a5e' : '#6ad67e');
  const lamp = (x, label, on, col) => {
    ctx.beginPath(); ctx.arc(x, cy - r * 0.62, 9, 0, TAU);
    ctx.fillStyle = on ? col : 'rgba(255,255,255,0.14)'; ctx.fill();
    if (on) { ctx.fillStyle = col.replace(')', ',0.28)').replace('rgb', 'rgba'); ctx.beginPath(); ctx.arc(x, cy - r * 0.62, 17, 0, TAU); ctx.fill(); }
    hudText(label, x, cy - r * 0.62 + 26, 9.5, on ? '#fff' : '#7d99ad', 'center');
  };
  lamp(cx0 - r * 8.55, 'GEAR', G.gear, 'rgb(90,230,140)');
  const agl = G.alt - terrainH(G.x, G.z);
  ctx.save(); ctx.translate(0, r * 0.95);
  lamp(cx0 - r * 8.55, 'STALL', G.stall && Math.sin(simT * 9) > -0.2, 'rgb(255,80,64)');
  lamp(cx0 + r * 8.55, 'TERRAIN', agl < 60 && G.vs < -6 && Math.sin(simT * 9) > -0.2, 'rgb(255,170,60)');
  ctx.restore();
  ctx.save(); ctx.translate(0, 0);
  lamp(cx0 + r * 8.55, 'FUEL LOW', G.fuel < 22 && Math.sin(simT * 6) > -0.2, 'rgb(255,80,64)');
  ctx.restore();
}

function drawHUD() {
  const altFt = Math.round(G.alt * 3.281), spdKt = Math.round(G.speed * 1.944);
  const hdgDeg = Math.round(((G.heading * 180 / Math.PI) % 360 + 360) % 360);
  const vsFpm = Math.round(G.vs * 196.85 / 10) * 10;
  // top-left flight data block
  panel(16, 14, 252, 96);
  hudText('ALT  ' + altFt.toLocaleString() + ' ft', 32, 44, 21, '#fff');
  hudText('SPD  ' + spdKt + ' kt', 32, 72, 21, G.stall ? '#ff8a7a' : '#fff');
  hudText('HDG  ' + String(hdgDeg).padStart(3, '0') + '°   VS ' + (vsFpm >= 0 ? '+' : '') + vsFpm, 32, 98, 15.5, '#bfe0f2');
  // top-centre score / rings / clock
  panel(W / 2 - 190, 14, 380, 64);
  hudText('SCORE ' + G.score.toLocaleString(), W / 2 - 172, 42, 19, '#ffd664');
  hudText('RINGS ' + Math.min(G.ringIdx, G.rings.length) + '/' + G.rings.length, W / 2 - 172, 66, 16, '#a8ecec');
  hudText(fmtTime(G.time), W / 2 + 172, 42, 19, '#fff', 'right');
  hudText('LEVEL ' + (G.level + 1) + ' · ' + LEVELS[G.level].name, W / 2 + 172, 66, 13.5, '#bfe0f2', 'right');
  // ring pips
  G.rings.forEach((r, i) => {
    const x = W / 2 - (G.rings.length - 1) * 13 + i * 26;
    ctx.beginPath(); ctx.arc(x, 94, 8.5, 0, TAU);
    ctx.fillStyle = r.done ? '#57e389' : i === G.ringIdx ? '#ffc440' : 'rgba(120,220,220,0.35)'; ctx.fill();
    ctx.strokeStyle = 'rgba(10,20,34,0.6)'; ctx.lineWidth = 1.6; ctx.stroke();
  });
  drawMinimap();
  if (G.mode === 'play' || G.mode === 'pause') drawGuideArrow();
  // centre message
  if (G.msgT > 0 && G.mode === 'play') {
    const a = clamp(G.msgT / 0.5, 0, 1);
    ctx.globalAlpha = a;
    hudText(G.msg, W / 2, H * 0.205, 34, '#fff', 'center', 900);
    if (G.subMsg) hudText(G.subMsg, W / 2, H * 0.205 + 30, 17, '#d9f0ff', 'center', 600);
    ctx.globalAlpha = 1;
  }
  const agl = G.alt - terrainH(G.x, G.z);
  if (G.mode === 'play' && !G.onGround && (G.stall || (agl < 55 && G.vs < -7))) {
    if (Math.sin(simT * 8) > -0.35) {
      panel(W / 2 - 130, H * 0.27, 260, 44, 10);
      hudText(G.stall ? '⚠ STALL — nose down, add power' : '⚠ TERRAIN — pull up', W / 2, H * 0.27 + 29, 16.5, '#ffb0a0', 'center', 900);
    }
  }
  if (G.mode === 'play' || G.mode === 'pause') hudText('Mouse steer · W/S pitch · A/D bank · Shift/Ctrl throttle · G gear · C camera · P pause · M sound',
    W / 2, H - (G.cam === 'cockpit' ? H * 0.235 : H * 0.175) - 12, 13, 'rgba(230,245,255,0.82)', 'center', 600);
}

function drawMinimap() {
  const mw = 178, mh = 178, x = W - mw - 16, y = 14;
  panel(x, y, mw, mh, 14);
  ctx.save(); ctx.beginPath(); ctx.roundRect(x + 4, y + 4, mw - 8, mh - 8, 11); ctx.clip();
  ctx.fillStyle = '#274d33'; ctx.fillRect(x, y, mw, mh);
  const scale = (mw - 16) / 7600, cxm = x + mw / 2, cym = y + mh / 2;
  const mx = wx => cxm + wx * scale, mz = wz => cym + wz * scale;
  // river
  ctx.strokeStyle = 'rgba(90,170,230,0.9)'; ctx.lineWidth = 4; ctx.beginPath();
  for (let z = -3800; z <= 3800; z += 160) { const px = mx(riverX(z)), py = mz(z); z === -3800 ? ctx.moveTo(px, py) : ctx.lineTo(px, py); }
  ctx.stroke();
  // runway
  ctx.fillStyle = '#e8edf2'; ctx.fillRect(mx(-32), mz(-470), Math.max(3, 64 * scale), 940 * scale);
  hudText('RWY', mx(0), mz(560), 10, '#fff', 'center', 800);
  // course line + rings
  ctx.strokeStyle = 'rgba(255,220,130,0.55)'; ctx.lineWidth = 1.6; ctx.setLineDash([5, 5]); ctx.beginPath();
  ctx.moveTo(mx(0), mz(620));
  G.rings.forEach(r => ctx.lineTo(mx(r.x), mz(r.z)));
  ctx.lineTo(mx(0), mz(0)); ctx.stroke(); ctx.setLineDash([]);
  G.rings.forEach((r, i) => {
    ctx.beginPath(); ctx.arc(mx(r.x), mz(r.z), i === G.ringIdx ? 7 : 5, 0, TAU);
    ctx.fillStyle = r.done ? '#57e389' : i === G.ringIdx ? '#ffc440' : '#54dcdc'; ctx.fill();
    ctx.strokeStyle = 'rgba(8,18,30,0.7)'; ctx.lineWidth = 1.4; ctx.stroke();
  });
  // plane arrow
  ctx.save(); ctx.translate(mx(G.x), mz(G.z)); ctx.rotate(G.heading);
  ctx.fillStyle = '#fff'; ctx.strokeStyle = '#123'; ctx.lineWidth = 1.2;
  ctx.beginPath(); ctx.moveTo(0, -10); ctx.lineTo(6.5, 7); ctx.lineTo(0, 3.4); ctx.lineTo(-6.5, 7); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.restore();
  hudText('N', cxm, y + 17, 12, '#fff', 'center', 900);
  ctx.restore();
}

function drawGuideArrow() {
  const t = target();
  const dx = t.x - G.x, dz = t.z - G.z;
  const dist = Math.hypot(dx, dz);
  const bearing = Math.atan2(dx, -dz);
  const rel = angWrap(bearing - G.heading);
  const p = project(t.x, t.z, t.alt);
  const onScreen = p.d > 30 && p.sx > 40 && p.sx < W - 40 && p.sy > 60 && p.sy < H * 0.78;
  const label = (t.ring ? 'RING ' + (G.ringIdx + 1) : 'RUNWAY') + '  ' + (dist >= 1000 ? (dist / 1000).toFixed(1) + ' km' : Math.round(dist) + ' m');
  if (onScreen) {
    // bracket the target in the world
    const s = clamp(9000 / Math.max(p.d, 60), 34, 78);
    ctx.strokeStyle = 'rgba(255,214,100,0.95)'; ctx.lineWidth = 3; ctx.lineCap = 'round';
    for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      ctx.beginPath();
      ctx.moveTo(p.sx + sx * s, p.sy + sy * s * 0.55);
      ctx.lineTo(p.sx + sx * s, p.sy + sy * s);
      ctx.lineTo(p.sx + sx * s * 0.55, p.sy + sy * s);
      ctx.stroke();
    }
    panel(p.sx - 74, p.sy + s + 8, 148, 26, 8);
    hudText(label, p.sx, p.sy + s + 26, 13.5, '#ffe9a8', 'center', 800);
  } else {
    // edge arrow pointing the way to turn / climb
    const ax = W / 2 + Math.sin(rel) * W * 0.36;
    const ay = H * 0.40 - clamp((t.alt - G.alt) / 260, -1, 1) * H * 0.16;
    ctx.save(); ctx.translate(ax, ay); ctx.rotate(rel);
    ctx.fillStyle = '#ffc440'; ctx.strokeStyle = 'rgba(60,40,0,0.7)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(0, -30); ctx.lineTo(19, 16); ctx.lineTo(0, 6); ctx.lineTo(-19, 16); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.restore();
    panel(ax - 80, ay + 26, 160, 27, 8);
    hudText(label, ax, ay + 45, 13.5, '#ffe9a8', 'center', 800);
  }
}

// ---- screens ---------------------------------------------------------------
function bigPanel(w, h) {
  const x = W / 2 - w / 2, y = H / 2 - h / 2;
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 22);
  ctx.fillStyle = 'rgba(8,18,32,0.72)'; ctx.fill();
  ctx.strokeStyle = 'rgba(150,220,245,0.5)'; ctx.lineWidth = 1.6; ctx.stroke();
  return { x, y };
}
function drawTitle() {
  // panel rides high so the Skimmer and the first rings stay in frame below it
  const pw = Math.min(660, W * 0.92), ph = Math.min(438, H * 0.86);
  ctx.beginPath(); ctx.roundRect(W / 2 - pw / 2, 30, pw, ph, 22);
  ctx.fillStyle = 'rgba(8,18,32,0.70)'; ctx.fill();
  ctx.strokeStyle = 'rgba(150,220,245,0.5)'; ctx.lineWidth = 1.6; ctx.stroke();
  const cy = 30 + 62;
  hudText('✈  AURORA SKIMMER', W / 2, cy, 54, '#fff', 'center', 900);
  hudText('R I N G   R U N', W / 2, cy + 42, 27, '#ffd664', 'center', 900);
  hudText('Thread every glowing ring over the fields and river,', W / 2, cy + 88, 18.5, '#d9f0ff', 'center', 600);
  hudText('then bring the little Skimmer home to the runway.', W / 2, cy + 114, 18.5, '#d9f0ff', 'center', 600);
  const lines = [
    ['Mouse', 'steer — move to bank & climb/dive'],
    ['W / S  or  ↑ / ↓', 'pitch up / down'],
    ['A / D  or  ← / →', 'bank left / right'],
    ['Shift / Ctrl / wheel', 'throttle up / down'],
    ['G', 'landing gear        C  chase / cockpit camera'],
    ['B / P / R / M', 'brake / pause / restart / sound'],
  ];
  lines.forEach(([k, v], i) => {
    hudText(k, W / 2 - 288, cy + 148 + i * 28, 16.5, '#9fe8ff', 'left', 800);
    hudText(v, W / 2 - 48, cy + 148 + i * 28, 16.5, '#eaf6ff', 'left', 600);
  });
  const pulse = 0.72 + Math.sin(simT * 3.4) * 0.28;
  ctx.globalAlpha = pulse;
  hudText('Click or press Enter to fly  ·  keys 1–3 pick a level', W / 2, cy + 148 + lines.length * 28 + 14, 19, '#ffd664', 'center', 900);
  ctx.globalAlpha = 1;
  if (G.best > 0) hudText('Best score  ' + G.best.toLocaleString(), W / 2, cy + 148 + lines.length * 28 + 40, 15, '#9fc6da', 'center', 700);
}
function drawEnd(win) {
  const { y } = bigPanel(Math.min(640, W * 0.92), Math.min(470, H * 0.84));
  let cy = y + 72;
  hudText(win ? '🏆  HOME SAFE!' : '💥  DOWN IN THE FIELDS', W / 2, cy, 42, win ? '#ffd664' : '#ff9a8a', 'center', 900);
  cy += 40;
  hudText(win ? 'Every ring threaded and a landing to tell stories about.' : G.crashReason, W / 2, cy, 17.5, '#d9f0ff', 'center', 600);
  cy += 52;
  const rows = [
    ['Score', G.score.toLocaleString() + (win && G.grade ? '    Grade ' + G.grade : '')],
    ['Rings', Math.min(G.ringIdx, G.rings.length) + ' / ' + G.rings.length + '   ·   perfect ' + G.perfects + '   ·   missed ' + G.misses],
    ['Time', fmtTime(G.totalTime) + '   ·   level ' + (G.level + 1) + ' of ' + LEVELS.length],
    ['Fuel left', Math.round(G.fuel) + '%'],
  ];
  if (G.best > 0) rows.push(['Best score', G.best.toLocaleString()]);
  rows.forEach(([k, v]) => {
    hudText(k, W / 2 - 250, cy, 18, '#9fc6da', 'left', 700);
    hudText(v, W / 2 + 250, cy, 18, '#fff', 'right', 800);
    cy += 36;
  });
  cy += 14;
  const pulse = 0.72 + Math.sin(simT * 3.4) * 0.28;
  ctx.globalAlpha = pulse;
  hudText(win ? 'Click or press Enter to fly again' : 'Click or press Enter to try again', W / 2, cy + 22, 19, '#ffd664', 'center', 900);
  ctx.globalAlpha = 1;
}
function drawPause() {
  const { y } = bigPanel(440, 250);
  hudText('⏸  PAUSED', W / 2, y + 78, 38, '#fff', 'center', 900);
  hudText('P or click to resume · R to restart level', W / 2, y + 128, 16.5, '#d9f0ff', 'center', 600);
  hudText('Score ' + G.score.toLocaleString() + '  ·  rings ' + G.ringIdx + '/' + G.rings.length + '  ·  ' + fmtTime(G.time), W / 2, y + 166, 16.5, '#ffd664', 'center', 800);
}

function render() {
  ctx.save();
  if (G.shake > 0.05) ctx.translate((Math.random() - 0.5) * G.shake, (Math.random() - 0.5) * G.shake);
  ctx.translate(W / 2, H * 0.44); ctx.rotate(-G.roll * 0.55); ctx.translate(-W / 2, -H * 0.44);
  drawSky();
  drawMountains();
  drawGround();
  drawRunway();
  drawScenery();
  drawRings();
  ctx.restore();
  drawPlaneShadow();
  drawPlane();
  if (G.mode !== 'title') { drawHUD(); }
  drawInstruments();
  if (G.mode === 'title') drawTitle();
  else if (G.mode === 'pause') drawPause();
  else if (G.mode === 'over') drawEnd(false);
  else if (G.mode === 'win') drawEnd(true);
}

// ---- screenshot poses (deterministic) --------------------------------------
function setupShot() {
  if (!SHOT) return false;
  simT = 3.2;
  if (SHOT === 'start') {
    G.level = 0; G.rings = buildCourse(0); G.ringIdx = 0; G.mode = 'title';
    resetPlane(); G.x = 120; G.z = 1250; G.alt = 300; G.heading = -0.10; G.roll = 0.16; G.pitch = 0.03;
    G.score = 0; G.time = 0;
  } else if (SHOT === 'play') {
    G.level = 0; G.rings = buildCourse(0); G.mode = 'play';
    const r = G.rings[1]; G.ringIdx = 1; G.rings[0].done = true;
    G.x = r.x - r.nx * 325; G.z = r.z - r.nz * 325; G.alt = r.alt - 8; G.vs = 2.4;
    G.heading = Math.atan2(r.nx, -r.nz); G.roll = 0.22; G.pitch = 0.02;
    G.speed = 66; G.throttle = 0.68; G.gear = false; G.score = 650; G.time = 38; G.fuel = 88;
    say('Ring 1 of 8  +650', 'Follow the gold arrow');
  } else if (SHOT === 'rings') {
    G.level = 2; G.rings = buildCourse(2); G.mode = 'play';
    G.rings.forEach((r, i) => r.done = i < 6); G.ringIdx = 6;
    const r = G.rings[6];
    G.x = r.x - r.nx * 375; G.z = r.z - r.nz * 375; G.alt = r.alt - 14; G.vs = -1.8;
    G.heading = Math.atan2(r.nx, -r.nz); G.roll = -0.30; G.pitch = 0.05;
    G.speed = 74; G.throttle = 0.78; G.gear = false; G.score = 8450; G.time = 121; G.fuel = 57; G.combo = 2;
    say('Perfect ring! +1050', 'Combo x2');
  } else if (SHOT === 'end') {
    G.level = 2; G.rings = buildCourse(2); G.rings.forEach(r => r.done = true);
    G.ringIdx = G.rings.length; G.mode = 'win';
    G.x = 0; G.z = 60; G.alt = 4.5; G.heading = 0; G.roll = 0; G.pitch = 0;
    G.speed = 0; G.throttle = 0; G.gear = true; G.onGround = true;
    G.score = 14280; G.perfects = 9; G.misses = 1; G.totalTime = 512; G.time = 198; G.fuel = 34; G.grade = 'A';
    if (G.best < G.score) G.best = G.score;
  } else return false;
  G.prevRingSide = -1;
  return true;
}

// ---- main loop -------------------------------------------------------------
const isShot = setupShot();
if (!isShot) { G.level = 0; G.rings = buildCourse(0); resetPlane(); G.mode = 'title'; }
let last = performance.now();
function frame(now) {
  const dt = clamp((now - last) / 1000, 0, 0.05);
  last = now;
  if (!isShot) {
    simT += dt;
    if (G.mode === 'title' || G.mode === 'over' || G.mode === 'win') {
      // gentle scenic drift behind the panels
      G.prop += dt * 30;
      if (G.mode === 'title') { G.heading += dt * 0.045; G.roll = Math.sin(simT * 0.5) * 0.18; G.x += Math.sin(G.heading) * 34 * dt; G.z += -Math.cos(G.heading) * 34 * dt; G.alt = 300 + Math.sin(simT * 0.4) * 26; }
    }
    update(dt);
  }
  render();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
announce('Aurora Skimmer Ring Run. Click or press Enter to fly.');
window.__auroraSkimmer = G; // tiny read-only handle for automated smoke tests
