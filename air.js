// How the body moves in the air. Only for the eye: it reads the runner and never changes them, so speed, steering, timing and ghosts stay the same.
// The body has a turn of its own (Q) and a spin (w, in turns of the runner's own frame: x = head over heels, y = like a top, z = cartwheel). A jump throws it, falling pulls it head first, the ground brings it back
const Air = (() => {
  const ROWS = [['aOn', 'Tumble in the air'], ['fps', 'Frame rate, running', 4, 60, 1], ['aFps', 'Frame rate, in the air', 4, 60, 1],
    ['aKick', 'Kick from a boost %', 0, 300, 10], ['aBack', 'Half backflips %', 0, 100, 5],
    ['aT0', 'Starts turning', 0, 3, 0.1], ['aT1', 'Strongest between', 0, 6, 0.1], ['aT2', 'Strongest until', 0, 6, 0.1], ['aT3', 'Calm again by', 0, 10, 0.1],
    ['aFling', 'Thrown by a jump %', 0, 300, 10], ['aFlip', 'Head over heels %', 0, 300, 10], ['aTwist', 'Spinning like a top %', 0, 300, 10], ['aRoll', 'Cartwheels %', 0, 300, 10], ['aSteer', 'Steering turns %', 0, 300, 10], ['aReal', 'Rights itself %', 0, 200, 10],
    ['aFlail', 'Loose limbs %', 0, 200, 10], ['aDive', 'Head first fall %', 0, 200, 10], ['aDiveV', 'Dive at fall speed', 2, 50, 1], ['aLie', 'Flip onto your back', 0, 1, 0.05], ['aCork', 'Corkscrew from (m)', 0, 40, 1], ['aIn', 'Smooth takeoff', 0, 0.8, 0.02], ['aOut', 'Smooth landing', 0, 0.8, 0.02]];
  const USUAL = { aKick: 100, aBack: 40, aT0: 0.1, aT1: 0.6, aT2: 2.5, aT3: 4, aFling: 100, aFlip: 100, aTwist: 100, aRoll: 100, aSteer: 100, aReal: 70, aFlail: 100, aDive: 100, aDiveV: 14, aLie: 0.4, aCork: 12, aIn: 0.16, aOut: 0.2 };
  const Q = new THREE.Quaternion(), T = new THREE.Quaternion(), I = new THREE.Quaternion(), E = new THREE.Euler(), w = new THREE.Vector3(), ax = new THREE.Vector3(), cl = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
  const way = new THREE.Vector3(0, 0, 1), tip = new THREE.Vector3(1, 0, 0), QP = new THREE.Quaternion(), moving = new THREE.Vector3(), jolt = new THREE.Vector3(), spun = new THREE.Vector3(), want = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), err = new THREE.Vector3(), push = new THREE.Vector3(), QI = new THREE.Quaternion(); let gone = 0, kicked = 0, kickT = 0, pend = 0, back = false, lie = 0, env = 0, sp = 0, pv = null, pp = null, work = 0, arms = 0, brace = 0;
  let was = 'run', plan = null, flying = false, shoved = 0, air = 0, n = 0, dive = 0, on = 0, clock = 0, style = 0, big = 0, L = null, set = { on: false };
  const rnd = k => { const x = Math.sin(k * 127.1 + 11.7) * 43758.5; return (x - Math.floor(x)) * 2 - 1; };
  const FREE = p => p.state === 'air' && !p.trick && !p.rag && !p.crash && !p.hang && !p.man, DASH = p => p.state === 'dash' && p.dashAir;
  // Rolled up you turn faster, stretched out slower
  const SPREAD = [0.95, 1.45, 0.85, 1.1, 0.9], wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
  function reset() { Q.identity(); QP.identity(); moving.set(0, 0, 0); w.set(0, 0, 0); jolt.set(0, 0, 0); spun.set(0, 0, 0); work = brace = kicked = kickT = shoved = pend = lie = env = 0; back = false; plan = pv = pp = null; air = dive = on = big = 0; L = flying = null; was = 'run'; }
  // How strong the tumbling is after so many seconds in the air: hardly, then more and more, full between two points, then calmer again
  const soft = k => (k = cl(k)) * k * (3 - 2 * k), strength = (t, q = set) => { const b = Math.max(q.aT1, q.aT2), a = Math.min(q.aT1, q.aT2), s = Math.min(q.aT0, a), e = Math.max(q.aT3, b); return t < s ? 0.05 : t < a ? 0.05 + 0.95 * soft((t - s) / (a - s)) : t <= b ? 1 : t < e ? 1 - 0.8 * soft((t - b) / (e - b)) : 0.2; };
  // ---------- which way the body faces ----------
  // It follows the way you travel. A move that throws you another way all at once (a dash, a hoop, a wall kick) does not turn it: the body keeps facing where it did and is carried off sideways. off = how far it faces from the way it goes
  let off = 0, offV = 0, trav = null, hold = 0, kept = false, swing = 0, fp = null, fs = 0, heading = Math.PI;
  function facing(p, now, dt) {
    const v = p.v, hs = Math.hypot(v.x, v.z), st = p.state, far = fp && Math.hypot(p.p.x - fp.x, p.p.y - fp.y, p.p.z - fp.z) > 4 + Math.hypot(v.x, v.y, v.z) * dt * 3, more = hs > fs + 1.5; fp = { ...p.p }; fs = hs; swing = 0;
    if (hs <= 0.6 || p.hang || p.crash || p.rag) { trav = null; off = offV = hold = 0; kept = false; return heading = now; }
    const t = Math.atan2(v.x, v.z); if (far) { trav = t; off = offV = hold = 0; kept = false; return heading = t; }
    if (trav === null) off = wrap(now - t); else { const d = wrap(t - trav); if (Math.abs(d) > 0.1 + dt * 6) { off = wrap(off - d); if (more || st === 'dash') { kept = true; hold = 0.25; } } else swing = d / Math.max(dt, 1e-3); } trav = t;
    if (st === 'dash') hold = 0.25; else hold -= dt;
    const tau = st === 'dash' ? 0 : st === 'air' ? kept && hs > 6 ? 0 : 0.25 : st === 'run' ? hold > 0 && kept && !plan ? 0 : kept ? 0.2 : 0.08 : st === 'slide' ? 0.14 : 0.05;
    if (tau) { const W = 2 / tau, e = Math.exp(-W * dt), k = (offV + W * off) * dt; offV = (offV - W * k) * e; off = (off + k) * e; } else offV = 0; if (Math.abs(off) < 0.004 && Math.abs(offV) < 0.05) { off = offV = 0; if (st !== 'air' && st !== 'dash') kept = false; } return heading = t + off;
  }
  // The way you travel as the body sees it, and the line it tips over when it tips that way
  const aim = () => { way.set(-Math.sin(off), 0, Math.cos(off)); tip.set(way.z, 0, -way.x); };
  // From here on the body faces the way it travels. Nothing moves: what it was turned away by goes into its own turn
  function straighten() { if (!off) return; T.setFromAxisAngle(UP, off); Q.premultiply(T); QP.premultiply(T); moving.applyQuaternion(T); w.applyQuaternion(T); jolt.applyQuaternion(T); spun.applyQuaternion(T); heading -= off; off = offV = 0; kept = false; aim(); if (plan) begin(0.3); }
  // A push from behind: the hips go first, the chest and head stay back for a moment. Some big ones go over backward, about halfway
  function kick(pow) { const k = pow * set.aKick / 100; if (k < 0.005) return; jolt.addScaledVector(tip, -2.2 * k).clampLength(0, 9); kickT = Math.max(kickT, Math.min(1.25, k * 1.3)); back = k > 0.4 && set.aFlip > 0 && (rnd(n + 0.17) + 1) / 2 < set.aBack / 100; gone = 0; }
  // The turn itself. It takes a few hundredths of a second to follow what pushes it, so no push ever shows as a jump
  function turnBy(q, dt) { spun.addScaledVector(want.sub(spun), 1 - Math.exp(-dt / 0.045)); const a = spun.length(); if (a > 1e-4) { T.setFromAxisAngle(ax.copy(spun).multiplyScalar(1 / a), a * dt); q.premultiply(T).normalize(); } }
  // ---------- coming down fast ----------
  // The body's long line swings upright while it rolls round that line, like a corkscrew. It is spread over the time left, never quicker than a body could
  const SW = new THREE.Quaternion(), TW = new THREE.Quaternion();
  // Worked out once, when it starts: how far the long line is from upright (S) and how far the body is rolled round it (tw). What it was still spinning with runs out on the side (M)
  function begin(left) {
    const P = plan = { S: new THREE.Quaternion(), M: new THREE.Quaternion(), tw: Math.hypot(Q.y, Q.w) > 0.02 ? wrap(2 * Math.atan2(Q.y, Q.w)) : 0, u: 0, go: 0, extra: 0 }; P.S.copy(Q).multiply(TW.setFromAxisAngle(UP, -P.tw)); if (P.S.w < 0) P.S.set(-P.S.x, -P.S.y, -P.S.z, -P.S.w);
    P.lean = 2 * Math.acos(cl(P.S.w)); if (P.lean > 1.05 && Math.abs(P.tw) < 1.2 && left > 0.4) P.extra = Math.PI * 2 * (Math.abs(P.tw) > 0.2 ? Math.sign(P.tw) : rnd(n + 0.4) < 0 ? -1 : 1); w.copy(spun.copy(moving));
  }
  function corkscrew(dt, left) {
    const P = plan; turnBy(P.M, dt); w.multiplyScalar(Math.exp(-dt * 6)); const go = Math.min((1 - P.u) / Math.max(0.01, left), 1 / (Math.max(0.2, set.aOut, P.lean * 0.16, Math.abs(P.tw) * 0.1) + Math.abs(P.extra) * 0.07)); P.go += (go - P.go) * (1 - Math.exp(-dt * 20)); P.u = Math.min(1, P.u + P.go * dt); const e = soft(P.u);
    Q.copy(I).slerp(P.S, 1 - e); T.setFromAxisAngle(UP, (P.tw + P.extra) * (1 - e)); Q.multiply(T); SW.copy(I).slerp(P.M, 1 - e); Q.premultiply(SW).normalize(); if (P.u >= 1) { Q.identity(); w.set(0, 0, 0); if (left === 0) plan = null; }
  }
  // Every drawn frame. p = the runner. Gives back how much of the tumble shows (0 to 1)
  function step(p, dt, act) {
    if (!set.on || act || p.rag || p.crash) { reset(); return 0; } dt = Math.min(dt, 0.05); clock += dt;
    const st = p.state, free = FREE(p) || DASH(p) && !p.trick, hs = Math.hypot(p.v.x, p.v.z), fast = cl(hs / 34, 0, 2.2), pc = k => set[k] / 100, turn = swing; aim();
    if (!pv) sp = hs; const gain = hs - sp; sp += gain * (1 - Math.exp(-dt / 0.15)); const hit = pv && Math.hypot(p.p.x - pp.x, p.p.y - pp.y, p.p.z - pp.z) < 4 + Math.hypot(p.v.x, p.v.y, p.v.z) * dt * 3 ? Math.hypot(p.v.x - pv.x, p.v.y - pv.y, p.v.z - pv.z) : 0, up1 = pv ? p.v.y - pv.y : 0; pv = { ...p.v }; pp = { ...p.p };
    if (free) {
      if (flying && st === 'dash' && was !== 'dash') { n++; kick(0.35); shoved = 1; pend *= 0.5; calm(); const k = pc('aFling'); w.addScaledVector(tip, 0.5 * k * pc('aFlip')); w.y += -way.x * 0.9 * k * pc('aTwist'); w.addScaledVector(way, (way.x < 0 ? 1 : -1) * Math.abs(way.x) * 0.5 * k * pc('aRoll')); } // dashed while already up: the tumble goes on, and the dash flings it that way
      else if (flying && hit > 7 && was !== 'dash' && st !== 'dash') { n++; kick(cl(0.25 + hit / 22, 0, 1.5)); if (up1 > 5) { shoved = 1; calm(); pend *= 0.5; } } // pushed while already up: a second jump, a hoop
      if (!flying) { // off the ground, a wall, a rail or out of a dash: thrown. The faster, the harder, and never the same way twice
        n++; const hard = was === 'dash' ? 1.6 : was === 'slide' ? 1.25 : was === 'wall' || was === 'surf' ? 1.15 : was === 'grind' ? 1.05 : 0.85, up = cl(p.v.y / 24, 0, 1.6), k = pc('aFling') * hard * (0.25 + 0.75 * fast) * (0.55 + 0.45 * up); big = cl(k); style = n % 5; plan = null; air = 0; if (p.v.y > 3) shoved = 1;
        const s = rnd(n) < 0 ? -1 : 1; back = false; kick(cl((p.v.y > 5 ? 0.3 : 0) + Math.max(0, gain) / 14 + Math.max(0, p.v.y - 13) / 22 + (was === 'dash' ? 0.45 : 0) + fast * 0.2, 0, 1.6)); pend = k * pc('aFlip') * (2.6 + 1.1 * rnd(n + 0.3)); if (back) { w.addScaledVector(tip, -(2.6 + pend * 0.4) * Math.min(1.6, pc('aFlip'))); pend = 0; } w.y += k * pc('aTwist') * s * (1.5 + 1.3 * Math.abs(rnd(n + 0.6))); w.z += k * pc('aRoll') * (was === 'wall' ? -Math.sign(p.wall ? p.wall.x * Math.cos(heading) - p.wall.z * Math.sin(heading) : s) * 2.4 : s * (0.7 + 1.1 * Math.abs(rnd(n + 0.9))));
      }
      if (pend && p.v.y < 3) { const k = pend * (1 - Math.exp(-dt * 7)); w.addScaledVector(tip, k * 1.15); pend -= k; if (pend < 0.01) pend = 0; } if (back) { gone += spun.dot(tip) * dt; if (gone < -2.1) w.multiplyScalar(Math.exp(-dt * 7)); } // about halfway over it slows, hangs upside down, and falls face first
      air += dt; w.z += cl(-turn, -6, 6) * 0.9 * pc('aSteer') * dt * 3; w.y += cl(turn, -6, 6) * 0.6 * pc('aSteer') * dt * 3;
    }
    // The ground, if it is coming up. Under 10 m/s nobody slides, so there the body only gets its feet down
    const look = free && p.v.y < -1 && st !== 'dash', g = look ? World.below(p.p.x, p.p.y + 0.5, p.p.z, Math.min(60, Math.max(1 - p.v.y * Math.max(0.32, set.aLie), set.aCork + 1.5))) : null, high = g ? Math.max(0, p.p.y - g.h) : 99, soon = g ? high / -p.v.y : 9, quick = hs >= (plan ? 8 : 10), slides = quick && (!!(p.inp && p.inp.slide) || !!g && g.box && g.box.kind === 'surf');
    if (free) { if (!plan && g && quick && soon < 1.6 && (high < set.aCork || slides && soon < set.aLie)) begin(soon); else if (plan && !(g && quick)) { plan = null; w.multiplyScalar(0.3); } if (plan) straighten(); }
    env = free ? strength(air) : 0; const open = env, fall = free && !plan ? cl((-p.v.y - set.aDiveV) / 14) * cl(air / 0.5) * Math.min(1, pc('aDive')) : 0; dive += (fall - dive) * (1 - Math.exp(-dt * (plan ? 7 : 3.2 * (0.4 + 0.6 * Math.max(0.2, pc('aDive'))))));
    lie += ((free ? plan && slides ? soft((plan.u - 0.15) / 0.6) : 0 : st === 'slide' || st === 'surf' ? lie : 0) - lie) * (1 - Math.exp(-dt * 14));
    brace += ((free && !slides && soon < 0.32 ? cl(pc('aReal')) : 0) - brace) * (1 - Math.exp(-dt * 9));
    jolt.multiplyScalar(Math.exp(-dt / 0.18)); kickT *= Math.exp(-dt / 0.32); kicked += (kickT - kicked) * (1 - Math.exp(-dt / 0.05)); shoved *= Math.exp(-dt / (free ? 0.4 : 0.08));
    want.set(0, 0, 0); if (plan && free) { want.copy(w).add(jolt); corkscrew(dt, Math.max(0.02, soon)); work *= Math.exp(-dt * 8); }
    else if (free) {
      // Getting upright again, the way a body can with nothing to hold on to: the limbs are swung one way and the rest turns the other. It takes a moment to start, comes in pulls, and the ground coming up makes it urgent
      const real = pc('aReal'); dive *= 1 - cl(brace * dt * 9);
      QI.copy(Q).invert(); if (QI.w < 0) QI.set(-QI.x, -QI.y, -QI.z, -QI.w); const h = Math.hypot(QI.x, QI.y, QI.z); err.set(QI.x, QI.y, QI.z).multiplyScalar(h > 1e-4 ? 2 * Math.atan2(h, QI.w) / h : 0);
      const grip = real * (cl((air - Math.min(set.aT1, set.aT2) * 0.6) / 0.9) * (1 - 0.5 * env) * (back && p.v.y > -8 ? 0.2 : 1) * (0.65 + 0.35 * Math.sin(clock * 6.5)) + 2.5 * brace) * (1 - cl(dive * 1.2)); push.copy(err).multiplyScalar(2.4 * grip).addScaledVector(w, -1.1 * grip); w.addScaledVector(push, dt);
      push.applyQuaternion(QI); err.applyQuaternion(QI); work += (cl(push.length() / 4) * cl(real) - work) * (1 - Math.exp(-dt * 8)); arms -= dt * (Math.sign(push.x) || 1) * (4.5 + 3.5 * work);
      want.copy(w).multiplyScalar(open * (1 + (SPREAD[style] - 1) * cl(real) * (1 - work))).add(jolt); turnBy(Q, dt); w.multiplyScalar(Math.exp(-dt * ((air < set.aT2 ? 0.1 : 0.4) + 3.4 * dive)));
      if (dive > 0.01) { E.set(0, Math.sin(clock * 1.9) * 0.22 * pc('aTwist'), Math.sin(clock * 1.3 + 1) * 0.12 * pc('aRoll')); SW.setFromEuler(E); T.setFromAxisAngle(tip, Math.PI / 2 + Math.atan2(-p.v.y, Math.max(hs, 0.01))).multiply(SW); Q.slerp(T, 1 - Math.exp(-dt * 7 * dive * Math.max(0.3, pc('aDive')))); }
    } else {
      // Down again: what is left of the corkscrew, or the short way round to upright
      work *= Math.exp(-dt * 8); air = pend = 0; back = false; dive *= Math.exp(-dt * 9); w.set(0, 0, 0); jolt.set(0, 0, 0); if (!plan && 1 - Math.abs(Q.w) > 1e-5) begin(0); if (plan) corkscrew(dt, 0); else { Q.identity(); spun.set(0, 0, 0); }
    }
    { T.copy(QP).invert().premultiply(Q); if (T.w < 0) T.set(-T.x, -T.y, -T.z, -T.w); const a = 2 * Math.acos(cl(T.w)), h = Math.hypot(T.x, T.y, T.z); moving.set(T.x, T.y, T.z).multiplyScalar(h > 1e-5 && dt > 0 ? Math.min(14, a / dt) / h : 0); QP.copy(Q); } // how the body is really turning just now
    was = st; flying = free || st === 'air'; const to = free ? 1 : 0; on += (to - on) * (1 - Math.exp(-dt * 3.2 / Math.max(0.01, to ? set.aIn : set.aOut))); return on;
  }
  // A new push does not send you further forward over your own head
  function calm() { const k = w.dot(tip); if (k > 0) w.addScaledVector(tip, -0.7 * k); }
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
  const KEYS = [...LIMB, 'roll', 'y', 'lift', 'sq'], mix = (o, b, k, keys = LIMB) => { for (const q of keys) if (b[q] != null) o[q] = o[q] == null ? b[q] : o[q] + (b[q] - o[q]) * k; };
  // Carried off by a dash: everything that is not the middle of the body trails behind it, whichever way that is
  const FLUNG = () => { const c = way.z, x = way.x, l = Math.max(0, x), r = Math.max(0, -x); return { lean: 40 * c, bend: 10 * c, nod: -22 * c, twist: 14 * x, roll: -52 * x, La: 20 - 84 * Math.max(0, c) + 60 * Math.max(0, -c), Lo: 26 + 66 * r, Le: 22, Ra: 12 - 84 * Math.max(0, c) + 60 * Math.max(0, -c), Ro: 26 + 66 * l, Re: 18, Lh: 26 - 62 * Math.max(0, c) + 30 * Math.max(0, -c), Lk: 34, Ls: 6 + 26 * r - 10 * l, Rh: 6 - 34 * Math.max(0, c) + 40 * Math.max(0, -c), Rk: 46, Rs: 6 + 26 * l - 10 * r }; };
  // Pushed off from behind: hips and legs ahead, the rest trailing, tipped back a little
  const SHOVE = { lean: -14, bend: -12, nod: -8, twist: 0, La: -34, Lo: 50, Le: 32, Ra: -50, Ro: 44, Re: 26, Lh: 42, Lk: 30, Ls: 5, Rh: -2, Rk: 56, Rs: 6 };
  let speed = {}, landed = 0, base = null, st0 = 'run';
  function pose(t, p, dt) {
    if (!set.on) return t; let o = { ...t }; const free = FREE(p) || DASH(p) && !p.trick, s = p.state; if (o.y == null && L && L.y != null) o.y = Air.reach(o); if (L && L.y == null && o.y != null) L = { ...L, y: Air.reach(L) };
    if (free) {
      if (s === 'dash') { const f = FLUNG(); if (base) for (const q of KEYS) o[q] = base[q]; mix(o, f, base ? 0.7 : 0.85, [...LIMB, 'roll']); } else base = { ...o };
      const m = cl(set.aFlail / 100) * cl(0.35 + big + air * 0.35) * (0.12 + 0.88 * env) * (s === 'dash' ? 0.5 : 1), k = STYLES[style](), d = DIVE(), far = Math.max(1, set.aFlail / 100); for (const q of LIMB) { const a = o[q] + (((k[q] - o[q]) * far) * m); o[q] = a + (d[q] - a) * cl(dive * 1.15); }
      mix(o, RIGHT(), work * (1 - cl(dive * 1.2)), LIMB); if (brace > 0.01) mix(o, LANDING, brace * 0.85);
      if (shoved > 0.01 && s !== 'dash' && set.aKick > 0) mix(o, SHOVE, shoved * (0.55 + 0.45 * Math.min(1, set.aKick / 100)) * Math.max(0, way.z) * (1 - lie)); if (kicked > 0.01 && s !== 'dash') { const k = kicked * (1 - cl(dive * 1.5)), c = way.z; mix(o, { ...KICKED, lean: KICKED.lean * c, bend: KICKED.bend * c, nod: KICKED.nod * c }, k); o.roll += 20 * way.x * k; }
      if (lie > 0.005) mix(o, BACK, lie, KEYS);
    } else base = null;
    if (s !== st0) { if (!free && !/hang|mantle|crash/.test(s)) landed = Math.max(landed, 0.62); st0 = s; }
    // Every joint has a speed of its own: it gets going, goes, and settles. So nothing ever starts or stops all at once, whatever the sliders say
    const tau = 0.27 + (free ? set.aIn * 0.38 * (1 - 0.6 * shoved) : set.aOut * 0.3); landed = free ? 0.9 : Math.max(0, landed - dt);
    if (L && (free || landed > 0)) { const W = 4.6 / tau, e = Math.exp(-W * dt), late = free ? 0 : 1 - cl(landed / 0.25); for (const q of KEYS) { if (typeof o[q] !== 'number' || typeof L[q] !== 'number') continue; const d = L[q] - o[q], v = speed[q] || 0, k = (v + W * d) * dt; speed[q] = (v - W * k) * e; o[q] += (d + k) * e * (1 - late); } } else speed = {}; L = o; return o;
  }
  // Facing one way and carried another on the ground: it leans the way it goes, not the way it looks
  function carried(t, p) { if (Math.abs(off) < 0.03 || !/run|dash/.test(p.state) || DASH(p) && set.on) return t; const c = Math.cos(off), x = -Math.sin(off); return { ...t, lean: t.lean * (c < 0 ? c * 0.5 : c), nod: t.nod * Math.max(0, c), roll: t.roll - x * t.lean * 0.7 }; }
  return { ROWS, USUAL, step, pose, facing, carried, get heading() { return heading; }, get off() { return off; }, get plan() { return plan; }, reset, Q, get set() { return set; }, use(S) { set = { on: S.aOn !== false }; for (const k in USUAL) set[k] = S[k]; set.fps = S.fps; set.aFps = S.aFps; if (Air.duo) Air.duo(S); }, seen(t, p, dt) { speed = {}; if (L && dt > 0) for (const q of KEYS) if (typeof t[q] === 'number' && typeof L[q] === 'number') speed[q] = cl((t[q] - L[q]) / dt, -900, 900); L = t; base = null; /* what was already moving keeps its speed */ if (p) st0 = p.state; }, get live() { return set.on && (on > 0.02 || landed > 0.05 || !!plan || Q.w < 0.99999); }, get dive() { return dive; }, get lie() { return lie; }, strength };
})();
// Ready-made sets. The pages themselves are in airhelp.js
Air.DEF = { fps: 12, aFps: 12, aKick: 10, aBack: 100, aT0: 1.6, aT1: 2.1, aT2: 2.7, aT3: 2.8, aFling: 130, aFlip: 20, aTwist: 300, aRoll: 10, aSteer: 10, aReal: 200, aFlail: 130, aDive: 90, aDiveV: 24, aLie: 1, aCork: 12, aIn: 0.48, aOut: 0.24 };
Air.SETS = [['Default', Air.DEF], ['Off', { aOn: false }], ['Calm', { aFling: 60, aFlip: 60, aTwist: 50, aRoll: 50, aSteer: 60, aReal: 130, aFlail: 60, aDive: 80, aDiveV: 20, aKick: 50, aBack: 10, aT1: 1.2, aT2: 2 }], ['Usual', {}], ['Wild', { aFling: 200, aFlip: 150, aTwist: 160, aRoll: 160, aSteer: 180, aReal: 10, aFlail: 150, aDive: 80, aDiveV: 22, aKick: 220, aBack: 60, aT0: 0, aT1: 0.3, aT2: 5, aT3: 8 }]];
Air.is = (S, o) => o.aOn === false ? S.aOn === false : S.aOn !== false && Object.keys({ ...Air.USUAL, ...o }).every(k => S[k] === (o[k] ?? Air.USUAL[k]));
// How far each slider goes. S.aRange holds the ones the player picked: { aKick: [0, 30] }. A narrow slider moves in finer steps
Air.same = k => k === 'aT2' ? 'aT1' : k;
Air.limits = k => { const [, , a, b] = Air.ROWS.find(r => r[0] === k); return /fps$/i.test(k) ? [1, 60] : [0, b * 3]; };
Air.span = (S, k) => {
  const [, n, a, b, s] = Air.ROWS.find(r => r[0] === k), q = S.aRange && S.aRange[Air.same(k)], [x, y] = Air.limits(k), own = Array.isArray(q) && q.length === 2 && q.every(Number.isFinite) && q[0] >= x && q[1] <= y && q[1] > q[0], lo = own ? q[0] : a, hi = own ? q[1] : b, least = /fps$/i.test(k) || n.endsWith('%') ? 1 : s >= 1 ? 0.1 : 0.01; let st = s;
  if (own && hi - lo < b - a) { st = least; const most = s * (hi - lo) / (b - a) * 1.0001; for (let e = -2; e <= 2; e++) for (const m of [1, 2, 5]) { const v = m * 10 ** e; if (v >= least && v <= most && v < s) st = Math.max(st, v); } st = Math.min(st, s); }
  const off = v => Math.abs((v - lo) / st - Math.round((v - lo) / st)) > 1e-6; if (off(S[k]) || off(hi)) st = least; return { lo, hi, st: +st.toFixed(2), own };
};
Air.clampAll = S => { for (const r of Air.ROWS) if (r.length > 2) { const { lo, hi } = Air.span(S, r[0]); S[r[0]] = +Math.min(hi, Math.max(lo, S[r[0]])).toFixed(2); } };
// Only what fits: a range that is no range at all is dropped. lo and hi empty = the usual one again
Air.setRange = (S, k, lo, hi) => { S.aRange = { ...(S.aRange || {}) }; const row = Air.ROWS.find(r => r[0] === k), [x, y] = Air.limits(k), d = v => +Math.min(y, Math.max(x, v)).toFixed(2); if (!Number.isFinite(lo) || !Number.isFinite(hi)) delete S.aRange[k]; else { lo = d(lo); hi = d(hi); if (lo > hi) [lo, hi] = [hi, lo]; if (hi - lo < (row[4] >= 1 ? 1 : 0.05)) return false; if (lo === row[2] && hi === row[3]) delete S.aRange[k]; else S.aRange[k] = [lo, hi]; } return true; };
