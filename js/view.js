// 경기 화면: 선수 세우기, 대각 카메라, 기록과 느린 재생, 비디오 판독 장면
import { THREE, v3, clamp, lerp, sstep, damp, wrap } from './core.js';
import { Player, U } from './player.js'; import { Arena } from './arena.js'; import { Post } from './post.js';
import { NET, HL, HW, BR } from './sim.js'; import { face } from './face.js';
const TIER = { high: { floor: 120, crowd: .9, shadow: 2048, refl: .4, msaa: 4, mb: 1, pr: 2, bench: 1 }, mid: { floor: 90, crowd: .75, shadow: 1536, refl: .3, msaa: 2, mb: 0, pr: 1.5, bench: 1 }, low: { floor: 64, crowd: .5, shadow: 1024, refl: .2, msaa: 0, mb: 0, pr: 1, bench: 0 } };
export const lookOf = (T, p) => ({ ...p, ...T.c, v: T.v, name: p.n, short: T.short, ...(p.role === 'L' ? { a: T.c.l, b: T.c.b, c: '#15202c', v: 0 } : {}) });
const NETY = t => t ? -Math.PI / 2 : Math.PI / 2, M = { ready: { ready: 1 }, net: { net: 1 }, swing: { swing: 1 }, stand: {}, cheer: { cheer: 1 }, sad: { sad: 1 }, knees: { knees: 1 }, clap: { clap: 1 }, huddle: { huddle: 1 }, fist: { fist: 1 }, sit: { sit: 1 }, easy: { ready: .35 }, fold: { fold: 1 }, point: { point: 1 }, armL: { armL: 1 }, armR: { armR: 1 }, tsign: { tsign: 1 } };

export class View {
  constructor(canvas, tier = 'high') {
    this.q = TIER[tier]; this.tier = tier; const r = this.r = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' }); r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap; r.shadowMap.autoUpdate = false; r.outputColorSpace = THREE.LinearSRGBColorSpace; r.info.autoReset = false;
    this.sc = new THREE.Scene(); this.cam = new THREE.PerspectiveCamera(30, 1, .1, 140); this.ar = new Arena(r, this.sc, this.q); this.post = new Post(r, this.q); this.post.fin.uniforms.uVig.value = .32; this.post.fin.uniforms.uEx.value = 1.42; this.post.mb.uniforms.uHaze.value = .30; this.post.mb.uniforms.uMB.value = .35; this.P = [[], []]; this.rec = []; this.scale = 1; this.mode = 'title'; this.cp = v3(-14, 9, 13); this.ct = v3(0, .8, 0); this.fov = 30; this.shk = 0; this.rate = 1; this.ang = 0; this.size();
  }
  /** 화면의 점이 가리키는 코트 바닥 */
  floor(x, y) { const r = new THREE.Raycaster(); r.setFromCamera(new THREE.Vector2(x / innerWidth * 2 - 1, 1 - y / innerHeight * 2), this.cam); return r.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), v3()); }
  size() { const w = innerWidth, h = innerHeight; let pr = Math.min(devicePixelRatio || 1, this.q.pr); pr = Math.min(pr, Math.sqrt(3.6e6 / (w * h))) * this.scale; this.r.setPixelRatio(pr); this.r.setSize(w, h, false); this.W = Math.round(w * pr); this.H = Math.round(h * pr); this.post.size(this.W, this.H); this.cam.aspect = w / h; }
  /** 두 팀을 세운다 */
  cast(m) {
    this.clear(); this.m = m; this.rec = []; for (const t of [0, 1]) { const T = m.T[t]; let seat = 0; this.P[t] = T.sq.map(p => { const pl = new Player(lookOf(T.def, p.d)).addTo(this.sc), e = { p, pl, x: p.x, z: p.z, yaw: NETY(t), ox: 0, oz: 0, seat: -1, on: p.on, dt: 0 }; if (!p.on) { e.seat = seat++; e.x = this.seatX(t, e.seat); e.z = -8.05; e.yaw = 0; } return e; }); this.ar[t ? 'away' : 'home'].value.set(T.def.c.a).multiplyScalar(.8); }
    const st = (look, x, z, y = 0) => { const pl = new Player({ name: '', num: '', short: '', v: 0, ...look }).addTo(this.sc); pl.detail(false); if (y) { pl.g.position.y = y; for (const s of pl.meshes) s.bindMode = 'detached'; } return { pl, x, z, yaw: 0, mood: M.fold, dt: 0 }; };
    this.ref = st({ a: '#f4f5f3', b: '#1d2b4a', c: '#1d2b4a', suit: '#1d2b4a', h: 172, look: face(901, { hair: ['up', 'bun'] }) }, 0, -6.0, 1.15); this.ref.mood = M.stand; this.coach = [0, 1].map(t => { const c = m.T[t].def.c; return st({ a: '#20262d', b: '#20262d', c: c.a, suit: '#20262d', h: t ? 178 : 170, look: t ? face(903, { hair: ['bob'] }) : face(902, { hair: ['up', 'bun', 'side'] }) }, t ? 3.3 : -3.3, -7.0); });
  }
  clear() { for (const a of this.P) for (const e of a) e.pl.dispose(); for (const e of [this.ref, ...(this.coach || [])]) e?.pl.dispose(); this.P = [[], []]; this.ref = null; this.coach = []; this.m = null; this.rp = null; this.ar.mark.visible = false; }
  seatX(t, i) { return (t ? 1 : -1) * (4.3 + (i % 7) * .72); }
  yawOf(p, m) {
    const n = NETY(p.t), b = m.ball, a = p.act; if (m.phase === 'timeout') return Math.atan2((p.t ? 5.6 : -5.6) - p.x, -5.9 - p.z); if (m.phase === 'dead' || m.phase === 'review' || m.phase === 'over' || m.phase === 'break') return Math.atan2((p.t ? 4.4 : -4.4) - p.x, -p.z);
    if (a && m.t > a.tc - .55 && m.t < a.tc + .3 && !a.fake) { if (a.type === 'set' || a.type === 'jset') return p.t ? -.35 : Math.PI + .35 - 2 * .35; if (a.type === 'dive') return n + clamp(wrap(Math.atan2(a.ball.x - p.x, a.ball.z - p.z) - n), -1.5, 1.5); return n; }
    if (p === m.server && m.phase === 'pre' && Math.hypot(p.vx, p.vz) > 1) return Math.atan2(p.vx, p.vz); /* 서브하러 갈 때는 가는 쪽을 보고 뛴다 */ if (b.mode === 'hand' || p === m.server && m.phase === 'pre') return n; return n + clamp(wrap(Math.atan2(b.x - p.x, b.z - p.z) - n), -1.05, 1.05);
  }
  moodOf(p, m) {
    if (m.phase === 'pre') return p === m.server ? M.stand : p.t !== m.serving ? M.ready : p.front ? M.net : M.easy; if (m.phase === 'timeout') return M.huddle; if (m.phase === 'rally') { if (!p.act && p.run > m.t && p.run - m.t < .44) return M.swing; const same = m.touch.t === p.t; return !same && p.front && (m.touch.n || !m.passers(p.t).includes(p)) ? M.net : p.act?.type?.includes('serve') ? M.stand : same && m.touch.n ? M.easy : M.ready; /* 우리 편이 공을 다룰 때는 서서 기다린다 */ }
    if (m.phase === 'over') return p.t === m.winner ? M.cheer : M.knees; if (m.phase === 'break') return p.t === m.dead?.call ? M.clap : M.stand; const d = m.dead, w = d && d.call === p.t; if (m.phase === 'review') return M.stand; if (!w) return m.pt < .35 ? M.ready : p === d.p || p === d.q ? M.knees : m.pt < 2.6 ? M.sad : M.clap; return m.pt < .2 ? M.ready : m.pt < 2.3 ? (p === d.pt ? M.fist : M.cheer) : M.clap;
  }
  /** 살아 있는 경기 한 장면 */
  live(dt) {
    const m = this.m, tick = this.tick = (this.tick || 0) + 1; for (const t of [0, 1]) for (const e of this.P[t]) {
      const p = e.p; if (p.on !== e.on) { e.on = p.on; if (p.on) { e.ox = e.x - p.x; e.oz = e.z - p.z; e.seat = -1; } else { const used = new Set(this.P[t].map(q => q.seat)); let i = 0; while (used.has(i)) i++; e.seat = i; } }
      if (p.on) { const k = Math.exp(-1.7 * dt); e.ox *= k; e.oz *= k; e.x = p.x + e.ox; e.z = p.z + e.oz; e.yaw = this.yawOf(p, m); e.act = p.act; e.mood = this.moodOf(p, m); }
      else { const sx = this.seatX(t, e.seat), dx = sx - e.x, dz = -8.05 - e.z, d = Math.hypot(dx, dz), s = Math.min(d, 3 * dt); if (d > .02) { e.x += dx / d * s; e.z += dz / d * s; } e.act = null; const up = m.phase === 'dead' && m.dead.call === t && m.pt < 2.6 || m.phase === 'over' && m.winner === t || m.phase === 'timeout'; e.sit = d < .1 && !up; e.mood = e.sit ? M.sit : d > .3 ? M.stand : M.clap; e.yaw = d > .3 ? Math.atan2(dx, dz) : 0; }
      e.dt += dt; if (p.on || e.seat >= 0 && (tick + e.seat) % 3 === 0) { e.pl.update({ x: e.x, z: e.z, yaw: e.yaw, act: e.act, t: m.t, mood: e.mood, gaze: m.ball.mode === 'hand' ? null : m.ball, gk: m.phase === 'rally' ? 1 : .35, sit: e.sit && !p.on }, e.dt); e.dt = 0; }
    }
    const R = this.ref, d = m.dead; R.mood = m.phase === 'dead' && m.pt > .25 && m.pt < 3.4 ? (d.call ? M.armL : M.armR) : m.phase === 'timeout' && m.pt < 2.5 || m.phase === 'review' ? M.tsign : M.stand; if (tick % 2 === 0) this.staff(R, dt * 2, m.ball); this.coach.forEach((c, t) => { const good = d && d.call === t; c.mood = m.phase === 'dead' ? (good ? M.clap : m.pt < 1.5 ? M.sad : M.fold) : m.phase === 'timeout' ? M.point : m.phase === 'rally' ? M.fold : M.fold; if (m.phase === 'timeout') { c.x = damp(c.x, t ? 5.6 : -5.6, 2, dt); c.z = damp(c.z, -7.35, 2, dt); } else { c.x = damp(c.x, t ? 3.3 : -3.3, 2, dt); c.z = damp(c.z, -7.0, 2, dt); } if (tick % 2 === (t ? 1 : 0)) this.staff(c, dt * 2, m.ball); });
    const b = m.ball; if (b.mode === 'hand') { const s = this.P[m.server.t][m.server.i].pl.hand; this.bp = v3().addVectors(s[0], s[1]).multiplyScalar(.5); this.bp.y += .06; } else this.bp = v3(b.x, b.y, b.z); if (b.wob && m.phase === 'rally') { const q = clamp((m.t - b.t0) / b.wob.te), a = b.wob.a * Math.sin(Math.PI * q) ** 2; this.bp.z += a * Math.sin(q * 9.5); this.bp.y += a * .5 * Math.sin(q * 13 + 1); } if (m.phase === 'rally' && b.mode === 'hand' && m.server.act) { const a = m.server.act, u = a.tc - m.t, j = a.type === 'jserve', T = j ? .98 : .56; if (u < T) { const h = this.toss ??= this.bp.clone(), g = 9.81, f = 1 - u / T, y0 = h.y, v = (a.ball.y - y0) / T + .5 * g * T, q = T - u; this.bp.set(lerp(h.x, a.ball.x, f), y0 + v * q - .5 * g * q * q, lerp(h.z, a.ball.z, f)); } else this.toss = null; } else this.toss = null;
    this.ar.drawBall(this.bp, this.cam, dt, { x: b.v0 ? b.v0.z * .8 : 0, z: b.v0 ? -b.v0.x * .8 : 0 }, m.phase !== 'timeout' && m.phase !== 'break');
    if (m.phase === 'rally' || m.phase === 'dead') { if (m.phase === 'rally' && this.lastPh !== 'rally') this.rec.length = 0; if (!this.rec.length || m.t - this.rec.at(-1).t > .012) this.rec.push({ t: m.t, b: this.bp.clone(), s: this.P.map(a => a.map(e => e.p.on ? { x: e.x, z: e.z, yaw: e.yaw, act: e.act, mood: e.mood } : null)) }); if (this.rec.length > 1500) this.rec.splice(0, 300); } this.lastPh = m.phase;
  }
  staff(c, dt, ball) { c.pl.update({ x: c.x, z: c.z, yaw: c.yaw, act: null, t: 0, mood: c.mood, gaze: ball.mode === 'hand' ? null : ball, gk: .8 }, dt); }

  // ---------------------------------------------------------------- 느린 재생
  frameAt(t) { const R = this.rec; let a = 0, b = R.length - 1; while (b - a > 1) { const c = a + b >> 1; R[c].t <= t ? a = c : b = c; } const A = R[a], B = R[b], f = clamp((t - A.t) / Math.max(1e-4, B.t - A.t)); return { A, B, f }; }
  /** o: {from,to,slow(배속), cam(진행 0~1, 시각) => {p,t,fov}, freeze(멈춰 있을 초), at(멈추는 시각), fix} */
  play(o) { this.rp = { ...o, t: o.from, k: 0, hold: 0 }; for (const a of this.P) for (const e of a) if (e.p.on) e.pl.first = true; this.post.cut = true; for (let i = 0; i < 14; i++) this.pose(o.from - (14 - i) * .02, .02); this.ar.hist.length = 0; }
  pose(t, dt) {
    const { A, B, f } = this.frameAt(t), rp = this.rp; for (const k of [0, 1]) this.P[k].forEach((e, i) => { const a = A.s[k][i], b = B.s[k][i]; if (!a || !b) return; const s = { x: lerp(a.x, b.x, f), z: lerp(a.z, b.z, f), yaw: a.yaw, act: a.act, t, mood: a.mood, gaze: A.b, gk: 1 }; rp.fix?.(e, s, t); e.pl.update(s, dt); });
    this.bp = A.b.clone().lerp(B.b, A.b.distanceTo(B.b) > 2 ? 0 : f); rp.ball?.(this.bp, t);
  }
  stop() { if (!this.rp) return; this.rp = null; this.ar.mark.visible = false; this.ar.tail.visible = true; for (const a of this.P) for (const e of a) e.pl.first = true; this.post.cut = true; this.post.focus = 0; this.ar.hist.length = 0; this.ar.zone(); }
  replay(dt) {
    const r = this.rp; r.k += dt; const stop = r.at ?? r.to; let d = dt * r.slow; if (r.t + d >= stop) { d = Math.max(0, stop - r.t); r.hold += dt; } r.t += d; this.pose(r.t, Math.max(d, 1e-5)); this.ar.drawBall(this.bp, this.cam, d || 0, null, 1); if (r.hold > (r.freeze || 0) && !r.stay) { const f = r.done; this.stop(); f?.(); }
  }
  /** 명장면: 때린 순간 앞뒤를 가까이서 천천히 */
  highlight(te, side, done) { if (this.rec.length < 30) return false; const { A } = this.frameAt(te), c = A.b.clone(), s = side ? 1 : -1; this.ar.zone(c, 5); this.play({ from: Math.max(this.rec[0].t + .35, te - .75), to: Math.min(this.rec.at(-1).t, te + .55), slow: .36, done, cam: (k, t) => { const a = k * .10; return { p: v3(s * (2.2 - a * 3) + c.x * .3, 2.3 + a, c.z + 5.4), t: v3(lerp(c.x, this.bp.x, .35), lerp(1.9, this.bp.y, .3), c.z), fov: 38 }; } }); return true; }
  /** 비디오 판독 장면. item: line|touch|net. 사실대로 보여 준다. rev: {marks} */
  judge(item, ev, o) {
    const mk = this.ar.mark, d = o.d; this.ar.tail.visible = false; if (item === 'line' && ev.land) {
      const L = ev.land, p = v3(L.x, 0, L.z), ex = HL - Math.abs(p.x), ez = HW - Math.abs(p.z), end = Math.abs(ex) < Math.abs(ez) || ex < -.4, n = end ? v3(Math.sign(p.x), 0, 0) : v3(0, 0, Math.sign(p.z) || 1), sh = n.clone().multiplyScalar(.055), c = p.clone().add(sh); // m 은 자국 안쪽 끝에서 잰 값이라 자국 가운데는 5.5cm 바깥이다
      this.ar.zone(c, 3); const te = L.t; this.play({ from: Math.max(this.rec[0].t + .3, te - .5), to: te, at: te, slow: .20, freeze: 99, stay: 1, ball: (b, t) => { b.add(sh); if (t >= te - .001) { b.set(c.x, BR, c.z); } }, cam: k => { const f = sstep(3.0, 4.0, k), side = end ? v3(0, 0, c.z > 0 ? -1 : 1) : v3(c.x > 0 ? -1 : 1, 0, 0), a = c.clone().addScaledVector(side, 1.9).addScaledVector(n, .5); a.y = .62; const top = c.clone().addScaledVector(side, .12).addScaledVector(n, .10); top.y = 1.45; mk.visible = k > 3.1; this.ar.ball.visible = k < 3.35; mk.position.x = c.x; mk.position.z = c.z; return { p: a.lerp(top, f), t: c.clone().addScaledVector(n, -.08).setY(.03), fov: lerp(24, 30, f), cut: 1 }; } }); return;
    }
    const te = ev.block?.t ?? this.cross(); const B = ev.blocker && this.P[ev.blocker.t][ev.blocker.i], { A } = this.frameAt(te), z = item === 'net' && ev.blocker ? ev.blocker.z : A.b.z, y = item === 'net' ? NET - .1 : Math.max(A.b.y, NET + .15), s = ev.blocker ? (ev.blocker.t ? 1 : -1) : A.b.x > 0 ? 1 : -1, tch = item === 'touch' && d.kind === 'touch', nt = item === 'net' && d.kind === 'net'; this.ar.zone(v3(0, 0, z), 4); const T1 = te + (item === 'net' ? .16 : .02); let hit = 0;
    this.play({ from: Math.max(this.rec[0].t + .35, te - .42), to: T1, at: T1, slow: .17, freeze: 99, stay: 1, ball: (b, t) => { if (!B || item !== 'touch') return; const h = B.pl.hand[0].distanceTo(b) < B.pl.hand[1].distanceTo(b) ? B.pl.hand[0] : B.pl.hand[1], w = Math.exp(-(((t - te) / .06) ** 2)), q = h.clone(); q.y += tch ? .17 : .34; if (tch || h.distanceTo(b) < .3) b.lerp(q, w); }, fix: (e, st, t) => { if (nt && e === B && t > te) { st.x -= Math.sign(st.x) * .20 * sstep(te, te + .12, t); if (t > te + .08 && !hit) { hit = 1; this.ar.hitNet(st.z, NET, .16); } } }, cam: k => { const c = item === 'touch' && B ? B.pl.hand[0].clone().add(B.pl.hand[1]).multiplyScalar(.5) : v3(0, y, z), q = item === 'net' ? v3(s * .55, NET + .12, z + 1.7) : v3(-s * 1.35, c.y + .10, c.z + 1.25), f = sstep(0, 3.4, k); return { p: q.lerp(c, f * .22), t: c, fov: 34 }; } });
  }
  cross() { const R = this.rec; for (let i = R.length - 1; i > 0; i--) if (R[i].b.x * R[i - 1].b.x <= 0 && R[i].b.y > 1.8) return R[i].t; return R[R.length >> 1]?.t ?? 0; }

  // ---------------------------------------------------------------- 카메라
  main() { // 대각 시점. 화면이 좁으면 더 뒤로, 더 높이
    const a = this.cam.aspect, b = this.bp || v3(), n = clamp((1.65 - a) / 1.15), g = this.sg || 0, w = this.sgt ? g : 0, s = this.sgt || b; return { p: v3(lerp(-15.2, -18.5, n) + b.x * .05, lerp(10.6, 14.5, n), lerp(14.2, 9.0, n)), t: v3(lerp(lerp(-.9, -.9, n) + b.x * .07, s.x - 1.6, w * .55), lerp(-.05, -.6, n) + Math.max(0, b.y - 4) * .10, lerp(lerp(-.9, -.3, n) + b.z * .05, s.z + .8, w * .55)), fov: lerp(33.5, 55, n ** .8) * (1 - (this.sgt ? .30 : .10) * g) }; // 상대 공격을 읽을 때는 세터(sgt) 쪽으로 다가간다
  }
  camera(dt) {
    const m = this.m; let c, k = 3.2; if (this.rp) { c = this.rp.cam(this.rp.k, this.rp.t); k = 99; } else if (this.mode === 'title' || !m) { this.ang += dt * .035; const a = -.85 + Math.sin(this.ang) * .5; c = { p: v3(Math.sin(a) * 15, 5.4, Math.cos(a) * 15), t: v3(0, 2.0, -1), fov: this.cam.aspect < 1 ? 58 : 36 }; } else if (m.phase === 'timeout') { const a = this.cam.aspect < 1 ? 1.35 : 1; c = { p: v3(-8.4, 2.9 * a, -.6 + a * .6), t: v3(-5.4, 1.15, -6.2), fov: 40 * a }; k = 2.4; } else if (m.phase === 'over') { const s = m.winner ? 1 : -1; c = { p: v3(s * 4.4 - 4.2, 2.6, 6.4), t: v3(s * 4.4, 1.25, 0), fov: this.cam.aspect < 1 ? 62 : 40 }; k = 1.6; } else c = this.main();
    if (this.snap || k > 50) { this.cp.copy(c.p); this.ct.copy(c.t); this.fov = c.fov; if (this.snap) { this.post.cut = true; this.snap = 0; } } else { this.cp.x = damp(this.cp.x, c.p.x, k, dt); this.cp.y = damp(this.cp.y, c.p.y, k, dt); this.cp.z = damp(this.cp.z, c.p.z, k, dt); this.ct.x = damp(this.ct.x, c.t.x, k, dt); this.ct.y = damp(this.ct.y, c.t.y, k, dt); this.ct.z = damp(this.ct.z, c.t.z, k, dt); this.fov = damp(this.fov, c.fov, k, dt); }
    this.shk = Math.max(0, this.shk - dt * 3.2); const s = this.shk * this.shk * .10, T = U.uTime.value; this.cam.position.copy(this.cp); this.cam.position.x += Math.sin(T * 61) * s; this.cam.position.y += Math.sin(T * 73 + 1) * s; this.cam.up.set(0, 1, 0); if (Math.hypot(this.ct.x - this.cp.x, this.ct.z - this.cp.z) < .05) this.cam.up.set(0, 0, -1); this.cam.lookAt(this.ct); this.cam.fov = this.fov; this.cam.updateProjectionMatrix(); this.cam.updateMatrixWorld();
  }
  draw(dt, rdt) {
    U.uTime.value += rdt; if (this.m) { if (this.rp) this.replay(rdt); else this.live(dt); } this.ar.update(rdt); this.camera(rdt); for (const a of this.P) for (const e of a) { const n = this.cam.position.distanceTo(e.pl.headP) < 7.5; if (e.pl.dt !== n) e.pl.detail(n); e.pl.g.visible = e.on || !!this.q.bench && !this.rp; }
    const r = this.r; r.info.reset(); this.ar.prep(this.cam, this.W, this.H); this.post.render(this.sc, this.cam, rdt || .016);
    const ms = this.ms = lerp(this.ms || 16, rdt * 1000, .05); if (ms > 21) { if (++this.slowN > 100) { this.slowN = 0; if (this.scale > .6) { this.scale *= .85; this.size(); } else this.weak?.(); } } else this.slowN = 0;
  }
  /** 코트 위 점을 화면 좌표로 */
  toScreen(p) { const q = p.clone().project(this.cam); return [(q.x * .5 + .5) * innerWidth, (-q.y * .5 + .5) * innerHeight, q.z < 1]; }
}
