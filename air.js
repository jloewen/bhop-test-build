// How the body moves in the air. Only for the eye: it reads the runner and never changes them, so speed, steering, timing and ghosts stay the same.
// The body has a turn of its own (Q) and a spin (w, in turns of the runner's own frame: x = head over heels, y = like a top, z = cartwheel). A jump throws it, falling pulls it head first, the ground brings it back
const Air = (() => {
  const ROWS = [['aOn', 'Tumble in the air'], ['fps', 'Frame rate, running', 4, 60, 1], ['aFps', 'Frame rate, in the air', 4, 60, 1],
    ['aKick', 'Kick from a boost %', 0, 300, 10], ['aBack', 'Half backflips %', 0, 100, 5],
    ['aT0', 'Starts turning', 0, 3, 0.1], ['aT1', 'Strongest between', 0, 6, 0.1], ['aT2', 'Strongest until', 0, 6, 0.1], ['aT3', 'Calm again by', 0, 10, 0.1],
    ['aFling', 'Thrown by a jump %', 0, 300, 10], ['aFlip', 'Head over heels %', 0, 300, 10], ['aTwist', 'Spinning like a top %', 0, 300, 10], ['aRoll', 'Cartwheels %', 0, 300, 10], ['aSteer', 'Steering turns %', 0, 300, 10], ['aReal', 'Rights itself %', 0, 200, 10],
    ['aFlail', 'Loose limbs %', 0, 200, 10], ['aDive', 'Head first fall %', 0, 200, 10], ['aDiveV', 'Dive at fall speed', 2, 50, 1], ['aLie', 'Flip onto your back', 0, 1, 0.05], ['aIn', 'Smooth takeoff', 0, 0.8, 0.02], ['aOut', 'Smooth landing', 0, 0.8, 0.02]];
  const USUAL = { aKick: 100, aBack: 40, aT0: 0.1, aT1: 0.6, aT2: 2.5, aT3: 4, aFling: 100, aFlip: 100, aTwist: 100, aRoll: 100, aSteer: 100, aReal: 70, aFlail: 100, aDive: 100, aDiveV: 14, aLie: 0.4, aIn: 0.16, aOut: 0.2 };
  const Q = new THREE.Quaternion(), T = new THREE.Quaternion(), I = new THREE.Quaternion(), E = new THREE.Euler(), w = new THREE.Vector3(), ax = new THREE.Vector3(), cl = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
  const err = new THREE.Vector3(), push = new THREE.Vector3(), QI = new THREE.Quaternion(); let gone = 0, jolt = 0, kicked = 0, pend = 0, back = false, lie = 0, env = 0, sp = 0, pv = null, pp = null, work = 0, arms = 0, brace = 0;
  let was = 'run', air = 0, n = 0, dive = 0, on = 0, clock = 0, style = 0, face0 = null, big = 0, L = null, set = { on: false };
  const rnd = k => { const x = Math.sin(k * 127.1 + 11.7) * 43758.5; return (x - Math.floor(x)) * 2 - 1; };
  const FREE = p => p.state === 'air' && !p.trick && !p.rag && !p.crash && !p.hang && !p.man, DASH = p => p.state === 'dash' && p.dashAir;
  // Rolled up you turn faster, stretched out slower
  const SPREAD = [0.95, 1.45, 0.85, 1.1, 0.9];
  function reset() { Q.identity(); w.set(0, 0, 0); work = brace = jolt = kicked = pend = lie = env = 0; back = false; pv = pp = null; air = dive = on = big = 0; L = null; was = 'run'; }
  // How strong the tumbling is after so many seconds in the air: hardly, then more and more, full between two points, then calmer again
  const soft = k => (k = cl(k)) * k * (3 - 2 * k), strength = (t, q = set) => { const b = Math.max(q.aT1, q.aT2), a = Math.min(q.aT1, q.aT2), s = Math.min(q.aT0, a), e = Math.max(q.aT3, b); return t < s ? 0.05 : t < a ? 0.05 + 0.95 * soft((t - s) / (a - s)) : t <= b ? 1 : t < e ? 1 - 0.8 * soft((t - b) / (e - b)) : 0.2; };
  // A push from behind: the hips go first, the chest and head stay back for a moment. Some big ones go over backward, about halfway
  function kick(pow) { const k = pow * set.aKick / 100; if (k < 0.02) return; jolt += 2.2 * k; kicked = Math.max(kicked, Math.min(1.25, k * 1.3)); back = k > 0.4 && set.aFlip > 0 && (rnd(n + 0.17) + 1) / 2 < set.aBack / 100; }
  // Every drawn frame. p = the runner, face = which way they run. Gives back how much of the tumble shows (0 to 1)
  function step(p, face, dt, act) {
    if (!set.on || act || p.rag || p.crash) { reset(); return 0; } dt = Math.min(dt, 0.05); clock += dt;
    const free = FREE(p), hs = Math.hypot(p.v.x, p.v.z), fast = cl(hs / 34, 0, 2.2), pc = k => set[k] / 100, st = p.state;
    let turn = 0; if (face0 !== null) turn = Math.atan2(Math.sin(face - face0), Math.cos(face - face0)) / Math.max(dt, 1e-3); face0 = face;
    if (!pv) sp = hs; const gain = hs - sp; sp += gain * (1 - Math.exp(-dt / 0.15)); const hit = pv && Math.hypot(p.p.x - pp.x, p.p.y - pp.y, p.p.z - pp.z) < 4 + Math.hypot(p.v.x, p.v.y, p.v.z) * dt * 3 ? Math.hypot(p.v.x - pv.x, p.v.y - pv.y, p.v.z - pv.z) : 0; pv = { ...p.v }; pp = { ...p.p };
    if (free) {
      if (was === 'air' && hit > 7) { n++; kick(cl(hit / 20, 0, 1.5)); } // boosted while already up
      if (was !== 'air') { // off the ground, a wall, a rail or out of a dash: thrown. The faster, the harder, and never the same way twice
        n++; const hard = was === 'dash' ? 1.6 : was === 'slide' ? 1.25 : was === 'wall' || was === 'surf' ? 1.15 : was === 'grind' ? 1.05 : 0.85, up = cl(p.v.y / 24, 0, 1.6), k = pc('aFling') * hard * (0.25 + 0.75 * fast) * (0.55 + 0.45 * up); big = cl(k); style = n % 5;
        const s = rnd(n) < 0 ? -1 : 1; back = false; gone = 0; kick(cl(Math.max(0, gain) / 14 + Math.max(0, p.v.y - 13) / 22 + (was === 'dash' ? 0.45 : 0) + fast * 0.2, 0, 1.6)); pend = k * pc('aFlip') * (2.6 + 1.1 * rnd(n + 0.3)); if (back) { w.x -= (2.6 + pend * 0.4) * Math.min(1.6, pc('aFlip')); pend = 0; } w.y += k * pc('aTwist') * s * (1.5 + 1.3 * Math.abs(rnd(n + 0.6))); w.z += k * pc('aRoll') * (was === 'wall' ? -Math.sign(p.wall ? p.wall.x * Math.cos(face) - p.wall.z * Math.sin(face) : s) * 2.4 : s * (0.7 + 1.1 * Math.abs(rnd(n + 0.9))));
      }
      if (pend && p.v.y < 3) { w.x += pend * 1.15; pend = 0; } if (back) { gone += (w.x * env - jolt) * dt; if (gone < -2.1) w.x *= Math.exp(-dt * 7); } // about halfway over it slows, hangs upside down, and falls face first
      air += dt; w.z += cl(-turn, -6, 6) * 0.9 * pc('aSteer') * dt * 3; w.y += cl(turn, -6, 6) * 0.6 * pc('aSteer') * dt * 3;
    }
    env = free ? strength(air) : 0; const open = env, fall = free ? cl((-p.v.y - set.aDiveV) / 14) * cl(air / 0.5) * Math.min(1, pc('aDive')) : 0; dive += (fall - dive) * (1 - Math.exp(-dt * 3.2 * (0.4 + 0.6 * Math.max(0.2, pc('aDive')))));
    // Getting upright again, the way a body can with nothing to hold on to: the limbs are swung one way and the rest turns the other. It takes a moment to start, comes in pulls, and the ground coming up makes it urgent
    if (free) {
      const real = set.aReal / 100, g = p.v.y < -1 ? World.below(p.p.x, p.p.y + 0.5, p.p.z, Math.min(60, 1 - p.v.y * Math.max(0.32, set.aLie))) : null, soon = g ? (p.p.y - g.h) / -p.v.y : 9, slides = !!(p.inp && p.inp.slide) || !!g && g.box && g.box.kind === 'surf';
      // About to slide: over onto the back in time, feet ahead
      lie += ((slides && soon < set.aLie ? 1 : 0) - lie) * (1 - Math.exp(-dt * 3.2 / Math.max(0.05, set.aLie * 0.3))); if (lie > 0.01) { dive *= 1 - cl(lie * dt * 14); w.multiplyScalar(Math.exp(-dt * 12 * lie)); Q.slerp(I, 1 - Math.exp(-dt * 13 * lie)); }
      brace += ((!slides && soon < 0.32 ? cl(real) : 0) - brace) * (1 - Math.exp(-dt * 9)); dive *= 1 - cl(brace * dt * 9);
      QI.copy(Q).invert(); if (QI.w < 0) QI.set(-QI.x, -QI.y, -QI.z, -QI.w); const h = Math.hypot(QI.x, QI.y, QI.z); err.set(QI.x, QI.y, QI.z).multiplyScalar(h > 1e-4 ? 2 * Math.atan2(h, QI.w) / h : 0);
      const grip = real * (cl((air - Math.min(set.aT1, set.aT2) * 0.6) / 0.9) * (1 - 0.5 * env) * (back && p.v.y > -8 ? 0.2 : 1) * (0.65 + 0.35 * Math.sin(clock * 6.5)) + 2.5 * brace) * (1 - cl(dive * 1.2)); push.copy(err).multiplyScalar(2.4 * grip).addScaledVector(w, -1.1 * grip); w.addScaledVector(push, dt);
      push.applyQuaternion(QI); err.applyQuaternion(QI); work += (cl(push.length() / 4) * cl(real) - work) * (1 - Math.exp(-dt * 8)); arms -= dt * (Math.sign(push.x) || 1) * (4.5 + 3.5 * work);
    } else { work *= Math.exp(-dt * 8); brace *= Math.exp(-dt * 8); lie *= Math.exp(-dt * 8); }
    if (jolt > 0.01) { T.setFromAxisAngle(ax.set(1, 0, 0), -jolt * dt); Q.premultiply(T).normalize(); jolt *= Math.exp(-dt / 0.18); } kicked *= Math.exp(-dt / 0.32);
    if (free) {
      const a = w.length() * open * (1 + (SPREAD[style] - 1) * cl(set.aReal / 100) * (1 - work)); if (a > 1e-4) { T.setFromAxisAngle(ax.copy(w).normalize(), a * dt); Q.premultiply(T).normalize(); } w.multiplyScalar(Math.exp(-dt * ((air < set.aT2 ? 0.1 : 0.4) + 3.4 * dive)));
      if (dive > 0.01) { E.set(Math.PI / 2 + Math.atan2(-p.v.y, Math.max(hs, 0.01)), Math.sin(clock * 1.9) * 0.22 * pc('aTwist'), Math.sin(clock * 1.3 + 1) * 0.12 * pc('aRoll'), 'YXZ'); T.setFromEuler(E); Q.slerp(T, 1 - Math.exp(-dt * 7 * dive * Math.max(0.3, pc('aDive')))); }
    } else if (DASH(p)) { w.multiplyScalar(Math.exp(-dt * 6)); Q.slerp(I, 1 - Math.exp(-dt * 12)); }
    else {
      // Down again: the short way round to upright
      air = pend = jolt = 0; back = false; dive *= Math.exp(-dt * 9); w.set(0, 0, 0);
      Q.slerp(I, set.aOut < 0.02 ? 1 : 1 - Math.exp(-dt * 3.2 / set.aOut));
    }
    was = st; const to = free ? 1 : 0; on += (to - on) * (1 - Math.exp(-dt * 3.2 / Math.max(0.01, to ? set.aIn : set.aOut))); return on;
  }
  // ---------- what the arms and legs do. Several ways of being thrown about, a kick, a dive, over onto the back ----------
  const LIMB = ['lean', 'bend', 'nod', 'twist', 'La', 'Lo', 'Le', 'Ra', 'Ro', 'Re', 'Lh', 'Lk', 'Ls', 'Rh', 'Rk', 'Rs'], S = (f, o = 0) => Math.sin(clock * f + o);
  const STYLES = [
    () => ({ lean: 8, bend: -14 + 16 * S(3.1), nod: 14 * S(2.7, 1), twist: 24 * S(2.3), La: 60 + 70 * S(4.7), Lo: 60 + 30 * S(3.9, 1), Le: 34 + 26 * S(5.3), Ra: 30 + 74 * S(4.3, 2.4), Ro: 66 + 30 * S(3.5, 3), Re: 38 + 26 * S(4.9, 2), Lh: 34 + 44 * S(3.7, 0.7), Lk: 58 + 34 * S(4.4), Ls: 16, Rh: 20 + 44 * S(3.4, 3.6), Rk: 60 + 34 * S(4.1, 2.6), Rs: 18 }), // thrown about
    () => ({ lean: 14, bend: 28 + 8 * S(2.2), nod: 18, twist: 14 * S(1.9), La: 62 + 18 * S(3.3), Lo: 24, Le: 84 + 16 * S(2.9), Ra: 54 + 18 * S(3.1, 2), Ro: 28, Re: 88 + 14 * S(3.5, 1), Lh: 92 + 14 * S(2.4), Lk: 112 + 12 * S(3), Ls: 7, Rh: 78 + 16 * S(2.6, 2), Rk: 104 + 14 * S(2.8, 1), Rs: 8 }), // rolled up
    () => ({ lean: -6, bend: -26 + 6 * S(2), nod: -22, twist: 18 * S(1.7), La: 138 + 22 * S(2.9), Lo: 36 + 12 * S(2.3), Le: 22 + 14 * S(3.7), Ra: 122 + 26 * S(2.6, 1.7), Ro: 44 + 12 * S(2.1, 1), Re: 26 + 14 * S(3.3, 2), Lh: -26 + 16 * S(2.7), Lk: 44 + 22 * S(3.1), Ls: 10, Rh: -10 + 18 * S(2.5, 2.2), Rk: 62 + 22 * S(2.9, 1.2), Rs: 12 }), // thrown back
    () => ({ lean: 10, bend: 6 * S(2.8), nod: 10 * S(2.1), twist: 40 + 10 * S(2.6), La: 20 + 30 * S(3.8), Lo: 88 + 12 * S(3), Le: 50 + 20 * S(4.2), Ra: 84 + 26 * S(3.6, 2), Ro: 40, Re: 70 + 16 * S(3.9), Lh: 70 + 18 * S(3), Lk: 86, Ls: 12, Rh: -22 + 18 * S(2.9, 1), Rk: 36 + 18 * S(3.4), Rs: 12 }), // corkscrew
    () => { const a = clock * 5.4; return { lean: 6, bend: 8 * S(3), nod: -8, twist: 12 * S(5.4), La: 60 + 105 * Math.sin(a), Lo: 34 + 20 * Math.cos(a), Le: 20, Ra: 60 - 105 * Math.sin(a), Ro: 34 - 20 * Math.cos(a), Re: 20, Lh: 20 + 46 * Math.sin(a + 1.2), Lk: 46 + 28 * Math.cos(a), Ls: 8, Rh: 20 - 46 * Math.sin(a + 1.2), Rk: 46 - 28 * Math.cos(a), Rs: 8 }; }]; // arms like a windmill
  const DIVE = () => ({ lean: 0, bend: -12, nod: -34, twist: 4 * S(1.9), La: 166 + 5 * S(5.1), Lo: 14, Le: 8 + 5 * S(4.3), Ra: -14 + 5 * S(4.6, 1), Ro: 14, Re: 12, Lh: -8 + 6 * S(4.9), Lk: 10 + 7 * S(5.3), Ls: 5, Rh: -14 + 6 * S(4.5, 2), Rk: 18 + 8 * S(4.9, 2), Rs: 5 }); // one arm ahead
  const KICKED = { lean: -6, bend: -30, nod: -26, twist: 0, La: -50, Lo: 52, Le: 30, Ra: -62, Ro: 46, Re: 24, Lh: -34, Lk: 46, Ls: 6, Rh: -16, Rk: 66, Rs: 8 }; // hips ahead, everything else trailing
  const BACK = { y: 0.34, lean: -52, bend: 26, nod: 22, twist: 0, La: -58, Lo: 34, Le: 8, Ra: 48, Ro: 36, Re: 42, Lh: 84, Lk: 6, Ls: 4, Rh: 126, Rk: 102, Rs: 4 }; // as in the slide itself
  // Righting yourself: both arms go round against the turn, the legs pedal, the chest twists the other way and the head looks for the horizon
  const lim = (v, m) => Math.max(-m, Math.min(m, v)), RIGHT = () => { const side = lim(push.z * 12, 55), tw = lim(-push.y * 14, 50); return { lean: 6, bend: lim(-push.x * 6, 26), nod: lim(err.x * 32, 48), twist: tw, La: 62 + 112 * Math.sin(arms) + tw * 0.5, Lo: 44 + 34 * Math.cos(arms) - side, Le: 14 + 14 * Math.cos(arms), Ra: 62 + 112 * Math.sin(arms + 0.7) - tw * 0.5, Ro: 44 + 34 * Math.cos(arms + 0.7) + side, Re: 14 + 14 * Math.cos(arms + 0.7), Lh: 24 + 46 * Math.sin(arms * 0.8), Lk: 46 - 34 * Math.cos(arms * 0.8), Ls: 10 + Math.abs(side) * 0.3, Rh: 24 - 46 * Math.sin(arms * 0.8), Rk: 46 + 34 * Math.cos(arms * 0.8), Rs: 10 + Math.abs(side) * 0.3 }; };
  const LANDING = { lean: 14, bend: 10, nod: 12, twist: 0, La: 34, Lo: 72, Le: 24, Ra: 22, Ro: 78, Re: 26, Lh: 40, Lk: 34, Ls: 8, Rh: 16, Rk: 26, Rs: 8 }; // legs out for the ground
  // t = the pose the game chose. Gives back the one to show, and lets every joint glide there
  function pose(t, p, dt) {
    if (!set.on) return t; let o = { ...t }; const free = FREE(p);
    if (free) { const m = cl(set.aFlail / 100) * cl(0.35 + big + air * 0.35) * (0.12 + 0.88 * env), k = STYLES[style](), d = DIVE(), far = Math.max(1, set.aFlail / 100); for (const q of LIMB) { const a = o[q] + (((k[q] - o[q]) * far) * m); o[q] = a + (d[q] - a) * cl(dive * 1.15); }
      const f = work * (1 - cl(dive * 1.2)), u = RIGHT(); for (const q in u) o[q] += (u[q] - o[q]) * f; if (brace > 0.02) for (const q in LANDING) o[q] += (LANDING[q] - o[q]) * brace * 0.85; if (kicked > 0.02) for (const q in KICKED) o[q] += (KICKED[q] - o[q]) * kicked * (1 - cl(dive * 1.5)); if (lie > 0.01) for (const q in BACK) o[q] = o[q] == null ? BACK[q] : o[q] + (BACK[q] - o[q]) * lie; }
    const s = p.state, tau = free ? set.aIn * 0.8 : /air|dash/.test(s) ? set.aIn * 0.5 : landed > 0 ? set.aOut : 0; landed = free ? 0.9 : Math.max(0, landed - dt);
    if (L && tau > 0.01) { const e = 1 - Math.exp(-dt * 3.2 / tau), late = free ? e : e + (1 - e) * cl(1 - landed / 0.6); for (const q in o) if (typeof o[q] === 'number' && typeof L[q] === 'number') o[q] = L[q] + (o[q] - L[q]) * late; } L = o; return o;
  }
  let landed = 0;
  return { ROWS, USUAL, step, pose, reset, Q, get set() { return set; }, use(S) { set = { on: S.aOn !== false }; for (const k in USUAL) set[k] = S[k]; set.fps = S.fps; set.aFps = S.aFps; if (Air.duo) Air.duo(S); }, seen(t) { L = t; }, get live() { return set.on && (on > 0.02 || landed > 0.35); }, get dive() { return dive; }, get lie() { return lie; }, strength };
})();
// Ready-made sets. The pages themselves are in airhelp.js
Air.SETS = [['Off', { aOn: false }], ['Calm', { aFling: 60, aFlip: 60, aTwist: 50, aRoll: 50, aSteer: 60, aReal: 130, aFlail: 60, aDive: 80, aDiveV: 20, aKick: 50, aBack: 10, aT1: 1.2, aT2: 2 }], ['Usual', {}], ['Wild', { aFling: 200, aFlip: 150, aTwist: 160, aRoll: 160, aSteer: 180, aReal: 10, aFlail: 150, aDive: 80, aDiveV: 22, aKick: 220, aBack: 60, aT0: 0, aT1: 0.3, aT2: 5, aT3: 8 }]];
Air.is = (S, o) => o.aOn === false ? S.aOn === false : S.aOn !== false && Object.keys(Air.USUAL).every(k => S[k] === (o[k] ?? Air.USUAL[k]));
