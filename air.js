// How the body moves in the air. Only for the eye: it reads the runner and never changes them, so speed, steering, timing and ghosts stay the same.
// The body has a turn of its own (Q) and a spin (w, in turns of the runner's own frame: x = head over heels, y = like a top, z = cartwheel). A jump throws it, falling pulls it head first, the ground brings it back
const Air = (() => {
  const ROWS = [['aOn', 'Tumble in the air'],
    ['aFling', 'Thrown by a jump %', 0, 300, 10], ['aFlip', 'Head over heels %', 0, 300, 10], ['aTwist', 'Spinning like a top %', 0, 300, 10], ['aRoll', 'Cartwheels %', 0, 300, 10], ['aSteer', 'Steering turns %', 0, 300, 10], ['aReal', 'Rights itself %', 0, 200, 10],
    ['aFlail', 'Loose limbs %', 0, 200, 10], ['aDive', 'Head first fall %', 0, 200, 10], ['aDiveV', 'Dive at fall speed', 2, 50, 1], ['aBelly', 'Belly slide time', 0, 4, 0.1], ['aIn', 'Smooth takeoff', 0, 0.8, 0.02], ['aOut', 'Smooth landing', 0, 0.8, 0.02]];
  const USUAL = { aFling: 100, aFlip: 100, aTwist: 100, aRoll: 100, aSteer: 100, aReal: 70, aFlail: 100, aDive: 100, aDiveV: 14, aBelly: 1.2, aIn: 0.16, aOut: 0.2 };
  const Q = new THREE.Quaternion(), T = new THREE.Quaternion(), I = new THREE.Quaternion(), E = new THREE.Euler(), w = new THREE.Vector3(), ax = new THREE.Vector3(), cl = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
  const err = new THREE.Vector3(), push = new THREE.Vector3(), QI = new THREE.Quaternion(); let deep = 0, work = 0, arms = 0, brace = 0;
  let was = 'run', air = 0, n = 0, dive = 0, belly = 0, on = 0, clock = 0, style = 0, face0 = null, big = 0, L = null, set = { on: false };
  const rnd = k => { const x = Math.sin(k * 127.1 + 11.7) * 43758.5; return (x - Math.floor(x)) * 2 - 1; };
  const FREE = p => p.state === 'air' && !p.trick && !p.rag && !p.crash && !p.hang && !p.man, DASH = p => p.state === 'dash' && p.dashAir, SLOPE = p => p.state === 'run' && p.n && p.n.y < 0.97 && p.speed > 12;
  // Rolled up you turn faster, stretched out slower
  const SPREAD = [0.95, 1.45, 0.85, 1.1, 0.9];
  function reset() { Q.identity(); w.set(0, 0, 0); work = brace = deep = 0; air = dive = belly = on = big = 0; L = null; was = 'run'; }
  // Every drawn frame. p = the runner, face = which way they run. Gives back how much of the tumble shows (0 to 1)
  function step(p, face, dt, act) {
    if (!set.on || act || p.rag || p.crash) { reset(); return 0; } dt = Math.min(dt, 0.05); clock += dt;
    const free = FREE(p), hs = Math.hypot(p.v.x, p.v.z), fast = cl(hs / 34, 0, 2.2), pc = k => set[k] / 100, st = p.state;
    let turn = 0; if (face0 !== null) turn = Math.atan2(Math.sin(face - face0), Math.cos(face - face0)) / Math.max(dt, 1e-3); face0 = face;
    if (free) {
      if (was !== 'air') { // off the ground, a wall, a rail or out of a dash: thrown. The faster, the harder, and never the same way twice
        n++; const hard = was === 'dash' ? 1.6 : was === 'slide' ? 1.25 : was === 'wall' || was === 'surf' ? 1.15 : was === 'grind' ? 1.05 : 0.85, up = cl(p.v.y / 24, 0, 1.6), k = pc('aFling') * hard * (0.25 + 0.75 * fast) * (0.55 + 0.45 * up); big = cl(k); style = n % 5;
        const s = rnd(n) < 0 ? -1 : 1; w.x += k * pc('aFlip') * (2.6 + 1.1 * rnd(n + 0.3)); w.y += k * pc('aTwist') * s * (1.5 + 1.3 * Math.abs(rnd(n + 0.6))); w.z += k * pc('aRoll') * (was === 'wall' ? -Math.sign(p.wall ? p.wall.x * Math.cos(face) - p.wall.z * Math.sin(face) : s) * 2.4 : s * (0.7 + 1.1 * Math.abs(rnd(n + 0.9))));
      }
      air += dt; w.z += cl(-turn, -6, 6) * 0.9 * pc('aSteer') * dt * 3; w.y += cl(turn, -6, 6) * 0.6 * pc('aSteer') * dt * 3;
    }
    // A short hop barely tips you. The spin only opens up once you have been up a moment
    const open = free ? cl((air - 0.12) / 0.45) : 0, fall = free ? cl((-p.v.y - set.aDiveV) / 14) * cl(air / 0.5) * Math.min(1, pc('aDive')) : 0; dive += (fall - dive) * (1 - Math.exp(-dt * 3.2 * (0.4 + 0.6 * Math.max(0.2, pc('aDive')))));
    // Getting upright again, the way a body can with nothing to hold on to: the limbs are swung one way and the rest turns the other. It takes a moment to start, comes in pulls, and the ground coming up makes it urgent
    deep = Math.max(dive, deep - dt * 0.5);
    if (free) {
      const real = set.aReal / 100, g = real && p.v.y < 0 && !(p.inp && p.inp.slide) ? World.below(p.p.x, p.p.y + 0.5, p.p.z, Math.min(40, 1 - p.v.y * 0.32)) : null; brace += ((g && g.y > 0.97 ? cl(real) : 0) - brace) * (1 - Math.exp(-dt * 9)); dive *= 1 - cl(brace * dt * 9);
      QI.copy(Q).invert(); if (QI.w < 0) QI.set(-QI.x, -QI.y, -QI.z, -QI.w); const h = Math.hypot(QI.x, QI.y, QI.z); err.set(QI.x, QI.y, QI.z).multiplyScalar(h > 1e-4 ? 2 * Math.atan2(h, QI.w) / h : 0);
      const grip = real * (cl((air - 0.3) / 0.9) * (0.65 + 0.35 * Math.sin(clock * 6.5)) + 2.5 * brace) * (1 - cl(dive * 1.2)); push.copy(err).multiplyScalar(2.4 * grip).addScaledVector(w, -1.1 * grip); w.addScaledVector(push, dt);
      push.applyQuaternion(QI); err.applyQuaternion(QI); work += (cl(push.length() / 4) * cl(real) - work) * (1 - Math.exp(-dt * 8)); arms -= dt * (Math.sign(push.x) || 1) * (4.5 + 3.5 * work);
    } else { work *= Math.exp(-dt * 8); brace *= Math.exp(-dt * 8); }
    if (free) {
      const a = w.length() * open * (1 + (SPREAD[style] - 1) * cl(set.aReal / 100) * (1 - work)); if (a > 1e-4) { T.setFromAxisAngle(ax.copy(w).normalize(), a * dt); Q.premultiply(T).normalize(); } w.multiplyScalar(Math.exp(-dt * (0.28 + 3.4 * dive)));
      if (dive > 0.01) { E.set(Math.PI / 2 + Math.atan2(-p.v.y, Math.max(hs, 0.01)), Math.sin(clock * 1.9) * 0.22 * pc('aTwist'), Math.sin(clock * 1.3 + 1) * 0.12 * pc('aRoll'), 'YXZ'); T.setFromEuler(E); Q.slerp(T, 1 - Math.exp(-dt * 7 * dive * Math.max(0.3, pc('aDive')))); }
    } else if (DASH(p)) { w.multiplyScalar(Math.exp(-dt * 6)); Q.slerp(I, 1 - Math.exp(-dt * 12)); }
    else {
      // Down again. Head first onto something you slide on: on the chest for a while, then back up. Otherwise the short way round to upright
      if (air > 0 && (SLOPE(p) || st === 'slide' || st === 'surf') && deep > 0.35 && set.aBelly > 0) belly = set.aBelly; if (st !== 'slide' && st !== 'surf' && !SLOPE(p)) belly = Math.min(belly, 0.12); belly = Math.max(0, belly - dt); air = 0; dive *= Math.exp(-dt * 9); w.set(0, 0, 0);
      Q.slerp(I, set.aOut < 0.02 ? 1 : 1 - Math.exp(-dt * 3.2 / set.aOut));
    }
    was = st; const to = free ? 1 : 0; on += (to - on) * (1 - Math.exp(-dt * 3.2 / Math.max(0.01, to ? set.aIn : set.aOut))); return on;
  }
  // ---------- what the arms and legs do. Several ways of being thrown about, a dive, a belly slide ----------
  const LIMB = ['lean', 'bend', 'nod', 'twist', 'La', 'Lo', 'Le', 'Ra', 'Ro', 'Re', 'Lh', 'Lk', 'Ls', 'Rh', 'Rk', 'Rs'], S = (f, o = 0) => Math.sin(clock * f + o);
  const STYLES = [
    () => ({ lean: 8, bend: -14 + 16 * S(3.1), nod: 14 * S(2.7, 1), twist: 24 * S(2.3), La: 60 + 70 * S(4.7), Lo: 60 + 30 * S(3.9, 1), Le: 34 + 26 * S(5.3), Ra: 30 + 74 * S(4.3, 2.4), Ro: 66 + 30 * S(3.5, 3), Re: 38 + 26 * S(4.9, 2), Lh: 34 + 44 * S(3.7, 0.7), Lk: 58 + 34 * S(4.4), Ls: 16, Rh: 20 + 44 * S(3.4, 3.6), Rk: 60 + 34 * S(4.1, 2.6), Rs: 18 }), // thrown about
    () => ({ lean: 14, bend: 28 + 8 * S(2.2), nod: 18, twist: 14 * S(1.9), La: 62 + 18 * S(3.3), Lo: 24, Le: 84 + 16 * S(2.9), Ra: 54 + 18 * S(3.1, 2), Ro: 28, Re: 88 + 14 * S(3.5, 1), Lh: 92 + 14 * S(2.4), Lk: 112 + 12 * S(3), Ls: 7, Rh: 78 + 16 * S(2.6, 2), Rk: 104 + 14 * S(2.8, 1), Rs: 8 }), // rolled up
    () => ({ lean: -6, bend: -26 + 6 * S(2), nod: -22, twist: 18 * S(1.7), La: 138 + 22 * S(2.9), Lo: 36 + 12 * S(2.3), Le: 22 + 14 * S(3.7), Ra: 122 + 26 * S(2.6, 1.7), Ro: 44 + 12 * S(2.1, 1), Re: 26 + 14 * S(3.3, 2), Lh: -26 + 16 * S(2.7), Lk: 44 + 22 * S(3.1), Ls: 10, Rh: -10 + 18 * S(2.5, 2.2), Rk: 62 + 22 * S(2.9, 1.2), Rs: 12 }), // thrown back
    () => ({ lean: 10, bend: 6 * S(2.8), nod: 10 * S(2.1), twist: 40 + 10 * S(2.6), La: 20 + 30 * S(3.8), Lo: 88 + 12 * S(3), Le: 50 + 20 * S(4.2), Ra: 84 + 26 * S(3.6, 2), Ro: 40, Re: 70 + 16 * S(3.9), Lh: 70 + 18 * S(3), Lk: 86, Ls: 12, Rh: -22 + 18 * S(2.9, 1), Rk: 36 + 18 * S(3.4), Rs: 12 }), // corkscrew
    () => { const a = clock * 5.4; return { lean: 6, bend: 8 * S(3), nod: -8, twist: 12 * S(5.4), La: 60 + 105 * Math.sin(a), Lo: 34 + 20 * Math.cos(a), Le: 20, Ra: 60 - 105 * Math.sin(a), Ro: 34 - 20 * Math.cos(a), Re: 20, Lh: 20 + 46 * Math.sin(a + 1.2), Lk: 46 + 28 * Math.cos(a), Ls: 8, Rh: 20 - 46 * Math.sin(a + 1.2), Rk: 46 - 28 * Math.cos(a), Rs: 8 }; }]; // arms like a windmill
  const DIVE = () => ({ lean: 0, bend: -12, nod: -34, twist: 4 * S(1.9), La: 166 + 5 * S(5.1), Lo: 14, Le: 8 + 5 * S(4.3), Ra: -14 + 5 * S(4.6, 1), Ro: 14, Re: 12, Lh: -8 + 6 * S(4.9), Lk: 10 + 7 * S(5.3), Ls: 5, Rh: -14 + 6 * S(4.5, 2), Rk: 18 + 8 * S(4.9, 2), Rs: 5 }); // one arm ahead
  const BELLY = () => ({ y: 0.17, lift: 0, lean: 86, bend: -20 + 2 * S(9), nod: -52, twist: 5 * S(4), roll: 5 * S(3.1), La: 158 + 5 * S(7), Lo: 24, Le: 14, Ra: 150 + 5 * S(6.3, 2), Ro: 30, Re: 18, Lh: -90 + 5 * S(6), Lk: 14 + 10 * S(5.1), Ls: 9, Rh: -90 + 5 * S(5.6, 2), Rk: 22 + 10 * S(4.7, 1), Rs: 11, sq: 1 });
  // Righting yourself: both arms go round against the turn, the legs pedal, the chest twists the other way and the head looks for the horizon
  const lim = (v, m) => Math.max(-m, Math.min(m, v)), RIGHT = () => { const side = lim(push.z * 12, 55), tw = lim(-push.y * 14, 50); return { lean: 6, bend: lim(-push.x * 6, 26), nod: lim(err.x * 32, 48), twist: tw, La: 62 + 112 * Math.sin(arms) + tw * 0.5, Lo: 44 + 34 * Math.cos(arms) - side, Le: 14 + 14 * Math.cos(arms), Ra: 62 + 112 * Math.sin(arms + 0.7) - tw * 0.5, Ro: 44 + 34 * Math.cos(arms + 0.7) + side, Re: 14 + 14 * Math.cos(arms + 0.7), Lh: 24 + 46 * Math.sin(arms * 0.8), Lk: 46 - 34 * Math.cos(arms * 0.8), Ls: 10 + Math.abs(side) * 0.3, Rh: 24 - 46 * Math.sin(arms * 0.8), Rk: 46 + 34 * Math.cos(arms * 0.8), Rs: 10 + Math.abs(side) * 0.3 }; };
  const LANDING = { lean: 14, bend: 10, nod: 12, twist: 0, La: 34, Lo: 72, Le: 24, Ra: 22, Ro: 78, Re: 26, Lh: 40, Lk: 34, Ls: 8, Rh: 16, Rk: 26, Rs: 8 }; // legs out for the ground
  // t = the pose the game chose. Gives back the one to show, and lets every joint glide there
  function pose(t, p, dt) {
    if (!set.on) return t; let o = { ...t }; const free = FREE(p);
    if (free) { const m = cl(set.aFlail / 100) * cl(0.15 + big + air * 0.35) * cl(air / 0.22), k = STYLES[style](), d = DIVE(), far = Math.max(1, set.aFlail / 100); for (const q of LIMB) { const a = o[q] + (((k[q] - o[q]) * far) * m); o[q] = a + (d[q] - a) * cl(dive * 1.15); }
      const f = work * (1 - cl(dive * 1.2)), u = RIGHT(); for (const q in u) o[q] += (u[q] - o[q]) * f; if (brace > 0.02) for (const q in LANDING) o[q] += (LANDING[q] - o[q]) * brace * 0.85; }
    else if (belly > 0) { const b = BELLY(), k = cl(belly / 0.35); for (const q in b) o[q] = o[q] == null ? b[q] : o[q] + (b[q] - o[q]) * k; }
    const s = p.state, tau = free ? set.aIn * 0.8 : /air|dash/.test(s) ? set.aIn * 0.5 : landed > 0 || belly > 0 ? set.aOut : 0; landed = free ? 0.9 : Math.max(0, landed - dt);
    if (L && tau > 0.01) { const e = 1 - Math.exp(-dt * 3.2 / tau), late = free ? e : e + (1 - e) * cl(1 - landed / 0.6); for (const q in o) if (typeof o[q] === 'number' && typeof L[q] === 'number') o[q] = L[q] + (o[q] - L[q]) * late; } L = o; return o;
  }
  let landed = 0;
  return { ROWS, USUAL, step, pose, reset, Q, get set() { return set; }, use(S) { set = { on: S.aOn !== false }; for (const k in USUAL) set[k] = S[k]; }, get live() { return set.on && (on > 0.02 || landed > 0 || belly > 0); }, get dive() { return dive; }, get belly() { return belly; } };
})();
// The same settings in the small box of the pause menu, with ready-made sets on top. The real sliders do the work
Air.SETS = [['Off', { aOn: false }], ['Calm', { aFling: 60, aFlip: 60, aTwist: 50, aRoll: 50, aSteer: 60, aReal: 130, aFlail: 60, aDive: 80, aDiveV: 20 }], ['Usual', {}], ['Wild', { aFling: 200, aFlip: 150, aTwist: 160, aRoll: 160, aSteer: 180, aReal: 10, aFlail: 150, aDive: 80, aDiveV: 22 }]];
Air.is = (S, o) => o.aOn === false ? S.aOn === false : S.aOn !== false && Object.keys(Air.USUAL).every(k => S[k] === (o[k] ?? Air.USUAL[k]));
Air.quick = (el, S, done) => {
  const tabs = () => Air.SETS.map(([n, o]) => `<button data-aset="${n}" aria-pressed="${Air.is(S, o)}">${n}</button>`).join('');
  el.innerHTML = `<section><h3>How the body moves in the air</h3><div class="qtwo aset" style="grid-template-columns:repeat(4,1fr)" role="group" aria-label="Ready-made settings">${tabs()}</div>${Air.ROWS.slice(1).map(([k, n, a, b, s]) => `<div class="qr"><label for="q-${k}">${n}</label><div class="qbar"><input type="range" id="q-${k}" data-ar="${k}" min="${a}" max="${b}" step="${s}" value="${S[k]}" style="--f:${(S[k] - a) / (b - a) * 100}%"><output>${+S[k]}</output></div></div>`).join('')}</section>`; const box = el.firstChild;
  box.oninput = e => { const k = e.target.dataset.ar; if (!k) return; e.stopPropagation(); const r = document.getElementById('t-' + k); r.value = e.target.value; r.dispatchEvent(new Event('input', { bubbles: true })); e.target.style.setProperty('--f', (r.value - r.min) / (r.max - r.min) * 100 + '%'); e.target.nextElementSibling.textContent = +r.value; box.querySelector('.aset').innerHTML = tabs(); };
  box.onclick = e => { const n = e.target.closest('button')?.dataset.aset; if (!n) return; e.stopPropagation(); const o = Air.SETS.find(s => s[0] === n)[1]; S.aOn = o.aOn !== false; if (S.aOn) Object.assign(S, Air.USUAL, o); done(); const y = el.scrollTop; Air.quick(el, S, done); el.scrollTop = y; el.querySelector(`[data-aset="${n}"]`).focus(); };
};
