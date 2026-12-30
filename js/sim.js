// 경기 엔진. 화면을 모르는 순수 계산이다.
// 공은 진짜 포물선으로 날고, 선수는 제 속도로 뛴다. 닿을 수 있어야 받는다. 능력·컨디션·작전은 "얼마나 잘하나"를 정한다.
// 좌표: 네트가 x=0. 우리(0)는 x<0, 상대(1)는 x>0. 팀 좌표 (u,w): u 네트에서 거리, w 네트를 보고 오른쪽이 +
import { COND, TAC0, PLAN0, rng, SERVE, PACK, serves, GROW, UPMAX, learn } from './data.js';
export const NET = 2.24, BR = .105, HL = 9, HW = 4.5;
/** 조율 손잡이. 여자부 실제 기록을 기준으로 잡았다: 사이드아웃 58~64%, 공격 성공 36~44%, 서브 범실 9~14%, 에이스 4~8% */
export const C = {
  pre: 2.6, dead: 5.2, run: 5.0, shuffle: 4.3, react: .20, reach: 1.02, dive: .75,
  serveErr: [.035, .085, .15], serveAgg: [-.10, .04, .17], pass: .585, killDig: .345, atkErr: .080, blk: .150,
  close: .13, missLine: .46, missTouch: .30, missNet: .55, sta: 2.1,
  // 사인: 읽으면 블로커가 먼저 가고(hit) 속으면 늦는다(miss). feint 는 상대 블로커가 속임수를 쓸 확률
  aimQ: .08, up: .43, fly: .78, hi: .5, dumpD: .06, passD: .08, passRe: .10, atkRe: .05, pass2: .35, // 노린 자리에 꽂힌 서브의 덤, 감독이 부른 2단 공격이 디그를 어렵게 하는 만큼, 패스 페인트(올리는 척 넘기기 D · 넘기는 척 올려 가운데 블로커를 붙잡기 Re · 그 확률), 전위 총공격 선수 한 명마다 상대 블로커가 늦는 만큼
  body: .20, bluff: .34, slip: .09, // 세터 몸짓: 상대가 우리 세터를 읽을 확률, 모션 페인트를 익힌 세터가 속일 확률
  readHit: .16, readMiss: .07, readQ: .28, readB: .6, readD: .16, feint: .30, tell: .57, lean: .8, stale: .045,
  // 흔들리는 서브의 흩어짐(wob)과 치우침, 짧은 서브의 위력 손해, 시간차·이동공격의 어려움(Q)과 블로커가 속는 시간(Re)
  wob: .13, wobQ: .02, shortQ: .16, comboQ: .03, comboRe: .10, four: .40, two: -.09,
};
const clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x, lerp = (a, b, t) => a + (b - a) * t;
const X = (t, u) => t ? u : -u, Z = (t, w) => t ? -w : w; export const wx = (t, u, w) => ({ x: X(t, u), z: Z(t, w) }); export const uw = (t, x, z) => ({ u: t ? x : -x, w: t ? -z : z });
/** 서브로 노리는 자리 1~6번의 한가운데 [네트에서, 옆으로] */
export const ZONES = { 1: [7, 3], 2: [2.9, 3], 3: [2.9, 0], 4: [2.9, -3], 5: [7, -3], 6: [7.3, 0] };
const SLOTR = ['S', 'OH', 'MB', 'OP', 'OH', 'MB'];
/** 자리(0~5 = 1~6번 자리)의 기본 위치 */
const POSN = [[6.6, 3], [2.4, 3], [2.4, 0], [2.4, -3], [6.6, -3], [7.4, 0]];
/** 때리는 자리를 막는 쪽 셋으로 묶는다 */
export const ZN = k => ({ D: 'R', V: 'R', P: 'M', X: 'M', S: 'M' })[k] || k;
/** 작전 이름. 토스 빠르기(tm)와 속공 갈래(v)까지 부른다 */
const NM = { L: ['오픈', '왼쪽 공격', '퀵오픈'], R: ['오른쪽 오픈', '오른쪽 공격', '백퀵오픈'], P: '파이프 백어택', D: '백어택', X: '시간차', V: '이동공격', S: '2단 공격' };
const FRONT = i => i > 0 && i < 4;

export class Match {
  /** a,b: {def, line:{o:[6 선수 번호], l, start}, tac, plan, cond:[...], st:[...], auto} */
  constructor(a, b, { sets = 3, pts = 25, last = 15, seed = Date.now() | 0, first } = {}) {
    this.r = rng(seed); this.opt = { need: sets === 5 ? 3 : sets === 1 ? 1 : 2, sets, pts, last }; this.t = 0; this.ev = []; this.score = [0, 0]; this.won = [0, 0]; this.hist = []; this.setNo = 1; this.flow = 0; this.run = [0, 0]; this.log = []; this.over = false; this.hold = false;
    this.T = [a, b].map((s, t) => {
      s = { ...s, def: { ...s.def, sq: s.def.sq.map(d => ({ ...d, tr: [...d.tr] })) } }; // 경기 중에 능력이 오르므로 베껴 쓴다
      const sq = s.def.sq.map((d, i) => ({ d, i, t, on: false, cond: s.cond?.[i] ?? this.rollCond(d), st: s.st?.[i] ?? 100, form: 0, x: X(t, 4), z: 0, vx: 0, vz: 0, tx: 0, tz: 0, tt: 0, go: 0, vm: 3, nx: null, run: 0, face: t ? -Math.PI / 2 : Math.PI / 2, act: null, busy: 0, slot: -1, s: { pts: 0, atk: 0, kill: 0, err: 0, blk: 0, ace: 0, srv: 0, serr: 0, rcv: 0, perf: 0, dig: 0, dga: 0, set: 0, ast: 0 }, up: {}, g: {} }));
      return { t, def: s.def, k: s.k || 1, sq, o: [...s.line.o], l: s.line.l, start: s.line.start || 0, rot: [], tac: (c => ({ ...c, mix: TAC0.mix.map((v, i) => c.mix[i] ?? v) }))({ ...TAC0, ...s.def.tac, ...s.tac }), as: {}, ds: null, atkd: [], pk: [], dmp: 0, plan: structuredClone({ ...PLAN0, ...(s.plan || { tired: { on: 1, at: 40 }, dsw: { on: 1, at: 15 } }) }), auto: s.auto ?? true, to: 2, ch: 2, subs: 0, used: {}, buff: null, mixed: { L: .3, M: .2, R: .3 }, s: { side: 0, sideW: 0 } };
    });
    this.first = first ?? (this.r() < .5 ? 0 : 1); this.newSet();
  }
  // ---------------------------------------------------------------- 도우미
  n(s = 1) { return (this.r() + this.r() + this.r() + this.r() - 2) * s * 1.73; } // 대략 정규분포
  exp(m) { return -Math.log(1 - this.r() * .999) * m; }
  has(p, k) { return p.d.tr.includes(k); }
  rollCond(d) { const x = this.r(), w = d.tr.includes('moody') ? [.2, .2, .1, .2, .3] : [.06, .19, .42, .24, .09]; let a = 0; for (let i = 0; i < 5; i++) { a += w[i]; if (x < a) return i; } return 2; }
  emit(t, o = {}) { this.ev.push({ t, at: this.t, ...o }); }
  /** 지금 이 순간의 실제 능력 (0~1.1) */
  eff(p, k) {
    const T = this.T[p.t], f = this.flow * (p.t ? -1 : 1), calm = this.has(p, 'calm') ? .4 : 1; let m = T.k * COND[p.cond].k * (1 - .24 * clamp((62 - p.st) / 62)) * (1 + f * .05 * (f < 0 ? calm : 1)) * (1 + p.form * .012);
    const S = this.score, late = Math.max(S[0], S[1]) >= this.target() - 5 && Math.abs(S[0] - S[1]) <= 3; if (late) m *= this.has(p, 'clutch') ? 1.08 : 1 + (p.d.men - 70) * .0014; if (this.has(p, 'glass') && this.run[1 - p.t] >= 2) m *= .90;
    if (T.buff && T.buff.left > 0) { const b = T.buff.k; if (b === 'wall' && ['rcv', 'dig', 'blk'].includes(k)) m *= 1.07; if (b === 'hit' && ['atk', 'tec'].includes(k)) m *= 1.07; if (b === 'focus') m *= 1.02; }
    if (!p.t && this.home) m *= 1.01; if (this.has(p, 'backd') && k === 'dig') m *= .88; return clamp(p.d[k] / 100 * m, .15, 1.12);
  }
  tire(p, v) { p.st = Math.max(0, p.st - v * C.sta * (this.has(p, 'iron') ? .6 : this.has(p, 'tired') ? 1.5 : 1) * (1.35 - p.d.sta / 200) * (25 / this.opt.pts) ** .5); }
  spd(p) { return C.run * (.82 + this.eff(p, 'spd') * .28) * (this.has(p, 'slow') ? .88 : 1); }
  reach(p) { return p.d.h / 100 * 1.225 + p.d.jmp / 100 * (1 - .12 * clamp((60 - p.st) / 60)); } // 스파이크 타점(m)
  target() { return this.setNo === this.opt.sets && this.opt.sets > 1 ? this.opt.last : this.opt.pts; }
  other(p) { return this.T[1 - p.t]; }
  /** 코트 위 여섯 명. i = 자리(0~5), 후위 미들은 리베로가 대신한다 */
  court(t) { const T = this.T[t]; return T.rot.map((s, i) => { const lib = SLOTR[s] === 'MB' && !FRONT(i) && !(i === 0 && this.serving === t) && T.l >= 0; const p = T.sq[lib ? T.l : T.o[s]]; p.pos = i; p.slot = s; p.role = lib ? 'L' : this.T[t].as[s] || SLOTR[s]; p.front = FRONT(i); return p; }); }
  sync() { this.C = [this.court(0), this.court(1)]; for (const T of this.T) for (const p of T.sq) { const on = this.C[T.t].includes(p); if (on && !p.on) { p.x = X(T.t, 5.5); p.z = -5.4; } p.on = on; } }
  by(t, f) { return this.C[t].find(f); }
  setter(t) { return this.by(t, p => p.role === 'S'); }

  // ---------------------------------------------------------------- 세트와 진행
  newSet() {
    this.score = [0, 0]; this.run = [0, 0]; this.flow *= .3; this.serving = (this.first + this.setNo - 1) % 2; for (const T of this.T) { T.rot = [0, 1, 2, 3, 4, 5].map(i => (i + T.start) % 6); T.to = 2; T.ch = 2; T.subs = 0; T.used = {}; T.buff = null; T.pinched = null; T.walled = null; T.atkd = []; for (const p of T.sq) { p.st = Math.min(100, p.st + (p.on ? 14 : 22)); p.form *= .5; } } this.sync(); this.phase = 'pre'; this.pt = 0; this.lineup(); for (const c of this.C) for (const p of c) { p.x = p.tx; p.z = p.tz; } this.emit('set', { n: this.setNo });
  }
  /** 서브 전 자리. 받는 팀은 세 명이 리시브 줄을 선다 */
  lineup() {
    this.ball = { mode: 'hand' }; const s = this.C[this.serving][0]; this.server = s; this.touch = { t: -1, n: 0, last: null }; this.rally = { n: 0, t0: this.t }; for (const T of this.T) T.sign = T.guess = T.lean = T.srvSign = T.intent = null;
    for (const t of [0, 1]) for (const p of this.C[t]) { p.act = null; p.busy = 0; p.go = 0; p.tt = 0; p.vm = 2.6; const [u, w] = t === this.serving ? this.base(p) : this.recvSpot(p); this.to(p, u, w); }
    const j = serves(s.d).length; this.to(s, 9.5 + (j ? 2.3 : .8), j ? 1.6 : 1.0, { vm: 4.2 });
  }
  /** 서버가 엔드라인 뒤 제자리에 서야 서브를 시작한다. 감독이 사인을 빨리 내도 기다린다 */
  srvReady() { const s = this.server; return this.quick || Math.hypot(s.tx - s.x, s.tz - s.z) < .2; }
  to(p, u, w, o = {}) { const q = wx(p.t, u, w); p.tx = q.x; p.tz = q.z; p.tt = o.tt || 0; p.go = o.go || 0; p.nx = o.nx || null; if (o.vm) p.vm = o.vm; }
  /** 서브를 받는 사람들: 세 명이 기본, 네 명이면 아포짓도, 두 명이면 리베로와 리시브 좋은 아웃사이드만 */
  /** 전위 총공격으로 들어간 공격수는 리시브에서 빠지고 남은 사람이 받는다 */
  passers(t) {
    const T = this.T[t], f = T.tac.rcv, hid = T.atkd.map(x => x.slot), a = this.C[t], free = a.filter(p => !(p.front && hid.includes(T.o.indexOf(p.i)))), c = free.filter(p => p.role === 'OH' || p.role === 'L').length > 1 ? free : a, b = c.filter(p => p.role === 'OH' || p.role === 'L'); if (f === 1) return [...b, ...c.filter(p => p.role === 'OP')]; if (f === 2 && b.length > 2) { const x = b.filter(p => p.role === 'OH').sort((a, d) => this.eff(a, 'rcv') - this.eff(d, 'rcv'))[0]; return b.filter(p => p !== x); } return b;
  }
  recvSpot(p) {
    const pas = this.passers(p.t); if (pas.includes(p)) { const o = [...pas].sort((a, b) => (a.role === 'OH' && a.front ? -1 : a.role === 'L' ? (pas.length > 2 ? 0 : 1) : 1) - (b.role === 'OH' && b.front ? -1 : b.role === 'L' ? (pas.length > 2 ? 0 : 1) : 1)), i = o.indexOf(p); return [6.3, pas.length > 3 ? [-3.4, -1.15, 1.15, 3.4][i] : pas.length > 2 ? [-2.9, 0, 2.9][i] : i ? 2 : -2]; } if (p.role === 'OH') return p.front ? [3.4, -4.2] : [8.3, 0];
    if (p.role === 'S') return p.front ? [.8, 1.6] : [2.8, 2.4]; if (p.role === 'MB') return p.front ? [1.6, p.pos === 1 ? 2.4 : p.pos === 3 ? -2.4 : 0] : [6.3, 1.6]; return p.front ? [2.6, 4] : [8.4, 3.7];
  }
  /** 수비 기본 자리 */
  base(p) { if (p.front) return p.role === 'OH' ? [.85, -2.6] : p.role === 'MB' ? [.85, 0] : [.85, 2.6]; return p.role === 'L' || p.role === 'MB' ? [6.0, -2.9] : p.role === 'OH' ? [7.4, 0] : [6.0, 2.9]; }

  step(dt) {
    this.t += dt; this.pt += dt; if (this.over) { this.move(dt); this.fly(dt); return; }
    if (this.phase === 'pre') { if (this.hold) this.pt = Math.min(this.pt, C.pre - .8); if (this.pt >= C.pre && this.srvReady()) { this.phase = 'rally'; this.startServe(); } }
    else if (this.phase === 'rally') { let g = 0; while (this.next && this.t >= this.next.t && g++ < 4) { const n = this.next; this.next = null; n.f(); } }
    else if (this.phase === 'dead') { if (this.hold) this.pt = Math.min(this.pt, C.dead - 1.2); if (!this.dead.ai && this.pt > 1.6) { this.dead.ai = 1; this.aiReview(); } if (this.phase === 'dead' && this.pt >= C.dead) this.settle(); }
    else if (this.phase === 'review') { if (this.pt >= this.rev.len) this.reviewEnd(); }
    else if (this.phase === 'timeout') { if (this.pt >= 16 && !this.hold) this.resume(); }
    for (const T of this.T) if (T.lean?.flip && this.t >= T.lean.flip) { T.lean.flip = 0; this.shift(T.t, T.lean.z); }
    this.move(dt); this.fly(dt);
  }
  // ---------------------------------------------------------------- 움직임
  move(dt) {
    for (const c of this.C) for (const p of c) {
      const a = p.act; if (a && (a.type === 'spike' || a.type === 'jserve') && this.t > a.tc && this.t < a.tc + .30) { const k = Math.exp(-3 * dt); p.vx *= k; p.vz *= k; const nx = p.x + p.vx * dt; if (Math.abs(nx) > .55 && nx * p.x > 0) p.x = nx; p.z += p.vz * dt; continue; } // 때린 뒤에도 내려올 때까지 날아가던 대로 간다
      if (p.nx && this.t >= p.nx.t) { const n = p.nx; this.to(p, n.u, n.w, n); p.run = n.tt; }
      if (p.go && this.t < p.go) { p.vx *= Math.exp(-9 * dt); p.vz *= Math.exp(-9 * dt); p.x += p.vx * dt; p.z += p.vz * dt; continue; }
      const dx = p.tx - p.x, dz = p.tz - p.z, d = Math.hypot(dx, dz), left = p.tt - this.t; let v, k;
      if (p.tt && left > 0) { v = Math.min(a && a.type === 'spike' && left > C.up ? Math.max((d - C.fly) / (left - C.up), 1.5) : d / Math.max(left, .03), 8.5); k = left < .15 || a && a.type === 'spike' && left < C.up ? 40 : 11; } else { v = Math.min(p.vm, d * 3.4); k = 7; if (p.tt) { v = Math.min(1.2, d * 3); } }
      const e = 1 - Math.exp(-k * dt), ux = d > 1e-4 ? dx / d : 0, uz = d > 1e-4 ? dz / d : 0; p.vx += (ux * v - p.vx) * e; p.vz += (uz * v - p.vz) * e; p.x += p.vx * dt; p.z += p.vz * dt;
    }
  }
  /** 공을 p1 로 T 초에 보낸다. g 는 회전으로 더 떨어지는 몫까지 넣은 값 */
  launch(p0, p1, T, g = 9.81, kind = '') { this.ball = { mode: 'fly', p0: { ...p0 }, p1: { ...p1 }, v0: { x: (p1.x - p0.x) / T, y: (p1.y - p0.y) / T + .5 * g * T, z: (p1.z - p0.z) / T }, g, t0: this.t, T, kind }; return this.t + T; }
  at(b = this.ball, t = this.t) { const q = t - b.t0; return { x: b.p0.x + b.v0.x * q, y: b.p0.y + b.v0.y * q - .5 * b.g * q * q, z: b.p0.z + b.v0.z * q }; }
  /** 네트 위를 지나는 높이 */
  hNet(p0, p1, T, g) { const f = -p0.x / (p1.x - p0.x); return f > 0 && f < 1 ? lerp(p0.y, p1.y, f) + .5 * g * T * T * f * (1 - f) : 99; }
  clearT(p0, p1, T, g, h = NET + BR + .08) { while (this.hNet(p0, p1, T, g) < h && T < 3) T += .02; return T; }
  apexT(y0, y1, H) { return Math.sqrt(2 * Math.max(H - y0, .05) / 9.81) + Math.sqrt(2 * Math.max(H - y1, .05) / 9.81); }
  fly(dt) { // 떨어진 뒤에는 튀고 구른다
    const b = this.ball; if (b.mode === 'fly') { Object.assign(b, this.at()); } else if (b.mode === 'loose') { b.vy -= 9.81 * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; if (b.y < BR) { b.y = BR; if (b.vy < -.6) { b.vy *= -.66; b.vx *= .74; b.vz *= .74; this.emit('bounce', { v: -b.vy }); } else { b.vy = 0; const k = Math.exp(-.8 * dt); b.vx *= k; b.vz *= k; } } if (Math.abs(b.x) > 13.5) b.vx = -Math.sign(b.x) * Math.abs(b.vx) * .4; if (Math.abs(b.z) > 7.6) b.vz = -Math.sign(b.z) * Math.abs(b.vz) * .4; if (b.net && Math.abs(b.x) < .16 && b.y < NET) b.vx = (b.net) * .5; }
  }
  drop(o = {}) { const b = this.ball, q = this.t - b.t0, p = this.at(); this.ball = { mode: 'loose', x: p.x, y: Math.max(p.y, BR), z: p.z, vx: b.v0.x * (o.k ?? .8), vy: b.v0.y - b.g * q, vz: b.v0.z * (o.k ?? .8), net: o.net }; if (o.v) Object.assign(this.ball, o.v); }
  plan(t, f) { this.next = { t, f }; }
  /** 동작을 예약한다. ball = 닿는 순간의 공 자리 */
  setAct(p, type, tc, ball, x = {}) { p.act = { type, tc, ball, ...x }; p.busy = tc + (x.rec ?? .5); }
  /** 공을 맞을 자리로 보낸다 (공보다 조금 뒤에 선다) */
  meet(p, ball, tc, back = .42, side = 0) { const q = uw(p.t, ball.x, ball.z); this.to(p, Math.max(.35, q.u + back), q.w + side, { tt: tc }); return Math.hypot(p.tx - p.x, p.tz - p.z); }
  /** 규칙: 닿을 수 있는 거리 */
  canGo(p, T) { return Math.max(0, T - C.react) * this.spd(p); }

  // ---------------------------------------------------------------- 서브
  startServe() {
    const s = this.server, sg = this.T[s.t].srvSign, can = serves(s.d), kd = this.kd = sg?.kind ? (sg.kind === 'std' || can.includes(sg.kind) ? sg.kind : 'std') : this.T[s.t].tac.srv === 0 || this.T[s.t].tac.tgt === 3 ? (can.includes('wob') ? 'wob' : 'std') : can[0] || 'std', j = kd !== 'std'; this.rally = { n: 0, t0: this.t, touches: [] }; const w = uw(s.t, s.x, s.z).w, y = kd === 'power' ? this.reach(s) - .04 : j ? this.reach(s) - .20 : s.d.h / 100 * 1.27 + .10, u = j ? 8.9 : 9.45; const tc = this.t + (j ? 1.75 : 1.25), q = wx(s.t, u, w * .8), b = { ...q, y }; s.vm = 5;
    this.setAct(s, j ? 'jserve' : 'fserve', tc, b, { t0: this.t, rec: .6 }); if (j) this.to(s, u + .45, w * .8 - .2, { tt: tc, go: tc - 1.0 }); else this.to(s, u + .42, w * .8 - .2, { tt: tc - .1, go: tc - .8 }); this.emit('whistle'); this.plan(tc, () => this.serve(b)); this.tire(s, j ? .7 : .2);
  }
  /** 노린 자리를 벗어날 확률. 서브 능력이 낮을수록, 강하게 때릴수록 크다 */
  stray(s, kd) { return clamp((.86 - this.eff(s, 'srv')) * 1.25 * (kd === 'power' ? 1.3 : 1) * (this.has(s, 'aim') ? .45 : 1), .03, .6); }
  /** 서브 범실 확률 */
  fault(s, kd, srv) { const T = this.T[s.t]; return C.serveErr[srv] * (2.05 - 1.4 * this.eff(s, 'srv')) * (kd === 'power' ? 1.3 : kd === 'wob' ? 1.0 : .8) * (this.has(s, 'serr') ? 1.6 : 1) * (T.buff?.left > 0 && T.buff.k === 'focus' ? .55 : 1); }
  serve(p0) {
    const s = this.server, t = s.t, o = 1 - t, T = this.T[t], sg = T.srvSign, tac = sg ? { ...T.tac, ...sg } : T.tac, sk = this.eff(s, 'srv'), kd = this.kd, j = kd === 'power', wb = kd === 'wob'; s.s.srv++; this.wob = 0; this.short = 0; if (sg) { T.srvRun = { id: sg.id, n: T.srvRun?.id === sg.id ? T.srvRun.n + 1 : 0 }; T.srvSign = null; } this.touch = { t, n: 0, last: s }; this.C[t].forEach(p => { const [u, w] = this.base(p); this.to(p, u, w, { vm: p === s ? 4.6 : 3.4 }); });
    const pe = this.fault(s, kd, tac.srv), sp = (j ? lerp(17.5, 22.5, sk) : wb ? lerp(14.5, 17.5, sk) : lerp(13, 15.5, sk)) * (this.has(s, 'ace') ? 1.05 : 1), g = j ? 12.5 : 9.81; this.emit('serve', { p: s, j, v: sp, kd, n: SERVE[kd] });
    const rc = this.passers(o), R = rc.map(p => ({ p, ...uw(o, p.tx, p.tz) }));
    if (this.r() < pe) {
      if (this.r() < .42) { const z = Z(o, this.n(1.6)), p1 = { x: X(t, .12), y: lerp(1.5, 2.18, this.r()), z }; const TT = Math.hypot(p1.x - p0.x, z - p0.z) / sp; this.launch(p0, p1, TT, g, 'serve'); this.plan(this.t + TT, () => { this.emit('net', { p: s }); this.drop({ v: { vx: X(t, 1) * .8, vy: -.5, vz: 0 }, net: X(t, 1) }); s.s.serr++; this.finish({ win: o, why: 'serr', p: s }); }); return; }
      const m = .03 + this.exp(.42), long = this.r() < .7, u = long ? HL + m : 4 + this.r() * 4, w = long ? this.n(2.2) : (HW + m) * (this.r() < .5 ? -1 : 1); return this.serveLand(p0, u, w, sp, g, -m, s);
    }
    // 어디로
    let aim; const best = [...R].sort((a, b) => (this.eff(a.p, 'rcv') - (this.has(a.p, 'weakr') ? .08 : 0)) - (this.eff(b.p, 'rcv') - (this.has(b.p, 'weakr') ? .08 : 0)));
    if (tac.tgt === 0) aim = best[0]; else if (tac.tgt === 2) aim = [...R].filter(r => r.p.role === 'OH').sort((a, b) => b.p.d.atk - a.p.d.atk)[0] || best[0]; const spread = lerp(1.5, .6, sk) * (this.has(s, 'aim') ? .6 : 1); let u, w, tg = null;
    if (aim && this.r() < .78) { u = aim.u + .5 + this.n(spread); w = aim.w + this.n(spread); tg = aim.p; } else { const i = (this.r() < .5 ? -1 : 1) * (rc.length > 3 ? 2.3 : rc.length < 3 ? 3.6 * this.r() : 1.45); u = this.r() < .25 ? 3.6 : 7.4 + this.n(.7); w = i + this.n(.5); } if (tac.tgt === 3 && !j) { this.short = 1; tg = null; u = 2.9 + Math.abs(this.n(.5)); w = this.n(2.0); } let off = sg?.zone ? -C.aimQ : 0;
    if (sg?.zone) { let z = sg.zone; if (this.r() < this.stray(s, kd)) { const a = [1, 2, 3, 4, 5, 6].filter(x => x !== z && (!j || ZONES[x][0] > 5)); z = a[this.r() * a.length | 0]; off = .05; this.emit('stray', { p: s, want: sg.zone, z }); } const [zu, zw] = ZONES[z], sd = lerp(1.05, .45, sk); this.short = zu < 5 ? 1 : 0; u = zu + this.n(sd); w = zw + this.n(sd); const c = [...R].sort((a, b) => Math.hypot(a.u - u, a.w - w) - Math.hypot(b.u - u, b.w - w))[0]; tg = c && Math.hypot(c.u - u, c.w - w) < 2.2 ? c.p : null; }
    u = clamp(u, 2.6, 8.93); w = clamp(w, -4.42, 4.42);
    const q = sk * .60 + C.serveAgg[tac.srv] + this.n(.11) + (j ? .06 : wb ? .04 : -.03) - this.short * C.shortQ + (this.has(s, 'ace') ? .05 : 0) - (sg ? Math.min(3, T.srvRun.n) * C.stale : 0) - off; if (wb) this.wob = C.wob * (.5 + sk * .7); const m = Math.min(HL - u, HW - Math.abs(w)); this.receive(p0, u, w, sp * (1 + (tac.srv - 1) * .06) * (this.short ? .88 : 1), g, q, tg, m, s);
  }
  serveLand(p0, u, w, sp, g, m, s) { const o = 1 - s.t, q = wx(o, u, w), p1 = { ...q, y: BR }; let T = Math.hypot(p1.x - p0.x, p1.z - p0.z) / sp; T = this.clearT(p0, p1, T, g); this.launch(p0, p1, T, g, 'serve'); const near = this.near(o, q); near && this.setLook(near); this.plan(this.t + T, () => { this.land(p1); s.s.serr++; this.finish({ win: o, why: 'sout', p: s, m, kind: 'line' }); }); }
  near(t, q, f = () => true) { return this.C[t].filter(f).sort((a, b) => Math.hypot(a.x - q.x, a.z - q.z) - Math.hypot(b.x - q.x, b.z - q.z))[0]; }
  setLook() { }
  land(p) { this.emit('land', { ...p }); this.rally.spot = { ...p }; this.drop({}); }

  // ---------------------------------------------------------------- 리시브
  receive(p0, u, w, sp, g, q, tg, m, s) {
    const o = 1 - s.t, sp1 = wx(o, u, w), land = { ...sp1, y: BR }; let T = Math.hypot(land.x - p0.x, land.z - p0.z) / sp; T = this.clearT(p0, land, T, g, NET + BR + .12); const v = { ...land };
    const pas = this.passers(o), cand = this.C[o].filter(p => p.role !== 'S' && (pas.includes(p) || !p.front)).map(p => ({ p, d: Math.hypot(p.x - v.x, p.z - v.z) + (pas.includes(p) ? 0 : 1.2) })).sort((a, b) => a.d - b.d); const [c1, c2] = cand, p = c1.p;
    this.launch(p0, land, T, g, 'serve'); let f = .62; const tcAt = y => { const b = this.ball, vy = b.v0.y, D = vy * vy + 2 * b.g * (b.p0.y - y); return (vy + Math.sqrt(Math.max(0, D))) / b.g; }; f = tcAt(.78); const tc = this.t + Math.min(f, T - .03), bp = this.at(this.ball, tc); this.arrangeReceive(o, p); if (this.wob) this.ball.wob = { a: .24, te: tc - this.t };
    const d = Math.max(0, Math.hypot(bp.x - p.x, bp.z - p.z) - .45), reach = this.canGo(p, tc - this.t); p.s.rcv++;
    if (c2 && c2.d - c1.d < .55 && c1.d > .7 && this.r() < .055 * (1.7 - this.eff(p, 'men'))) { for (const x of [c1.p, c2.p]) this.to(x, uw(o, lerp(x.x, v.x, .5), 0).u, uw(o, 0, lerp(x.z, v.z, .5)).w, { vm: 2 }); this.plan(this.t + T, () => { this.land(land); s.s.ace++; this.finish({ win: s.t, why: 'miss', p: s, q: p, m, kind: 'line', pt: s }); }); return; }
    if (d > reach + C.reach * .8) { this.meet(p, bp, tc + .15); if (d < reach + 2) this.setAct(p, 'dive', tc + .05, { ...bp, y: .25 }, { miss: 1, rec: 1.1 }); this.plan(this.t + T, () => { this.land(land); s.s.ace++; this.finish({ win: s.t, why: 'ace', p: s, m, kind: 'line', pt: s }); }); return; }
    this.meet(p, bp, tc, .40); this.setAct(p, bp.y > .3 ? 'pass' : 'dig', tc, bp, { rec: .35 }); let qp = C.pass + (this.eff(p, 'rcv') - .70) * 1.25 - (q - .55) * .95 - .10 * Math.max(0, d - .8) + this.n(.155); if (tg === p && this.has(p, 'weakr')) qp -= .10; if (p.role === 'OP' || p.role === 'MB') qp -= .06; qp += pas.length > 3 ? C.four : pas.length < 3 ? C.two : 0; if (this.wob) qp += this.n(this.wob) - C.wobQ;
    this.plan(tc, () => { this.touch = { t: o, n: 1, last: p }; this.tire(p, .25); this.emit('pass', { p, q: qp }); if (qp > .72) p.s.perf++; if (qp < .20) return this.shank(p, bp, s, 'ace'); if (qp < .25 && this.r() < .42) return this.overpass(p, bp); this.up(p, bp, qp); });
  }
  arrangeReceive(t, who) { for (const p of this.C[t]) if (p !== who) { if (p.role === 'S') this.to(p, .75, .9, { vm: 5 }); else if (p.front && p.role === 'MB') this.to(p, 2.6, -.2, { vm: 3 }); else if (p.role === 'OH' && p.front) this.to(p, 3.9, -4.3, { vm: 3.6 }); } }
  /** 걷잡을 수 없이 튄 공. 동료가 쫓아가 살리기도 한다 */
  shank(p, bp, s, why) {
    const a = this.r() * 6.28, R = 3.5 + this.r() * 4.5, q = { x: bp.x + Math.cos(a) * R, z: bp.z + Math.sin(a) * R }; q.x = p.t ? Math.max(q.x, .8) : Math.min(q.x, -.8); q.x = clamp(q.x, -13, 13); q.z = clamp(q.z, -7.4, 7.4); const T = this.apexT(bp.y, .3, 1.8 + this.r() * 2.2), p1 = { ...q, y: .3 }; const b = this.near(p.t, q, x => x !== p), d = Math.hypot(b.x - q.x, b.z - q.z); this.launch(bp, p1, T, 9.81, 'shank');
    if (d < this.canGo(b, T) + .5 && this.r() < .55) { const tc = this.t + T; this.meet(b, p1, tc, .35); this.setAct(b, 'dig', tc, p1, { rec: .5 }); this.plan(tc, () => { this.touch = { t: p.t, n: 2, last: b }; this.emit('dig', { p: b, q: .2, save: 1 }); this.freeOver(b, p1, .3); }); return; }
    this.meet(b, p1, this.t + T, .3); if (d < 6) this.setAct(b, 'dive', this.t + T + .05, p1, { miss: 1, rec: 1 }); this.plan(this.t + T, () => { this.land(p1); if (why === 'ace') { s.s.ace++; this.finish({ win: s.t, why: 'ace', p: s, pt: s, q: p }); } else this.finish({ win: s.t, why: 'kill', p: s, pt: s, q: p }); });
  }
  overpass(p, bp) { // 넘어가 버린 리시브: 상대에게는 기회 공이다
    const o = 1 - p.t, q = wx(o, 1 + this.r() * 3.5, this.n(1.8)); this.emit('overpass', { p }); this.freeTo(o, bp, q, .75 + this.r() * .2);
  }

  // ---------------------------------------------------------------- 토스
  up(p, bp, qp) { // 첫 공을 세터 자리로
    const t = p.t, dv = (1 - clamp(qp, 0, 1)) ** 1.25 * 4.4 * Math.sqrt(this.r()), a = this.r() * Math.PI; let u = clamp(.75 + Math.abs(Math.sin(a)) * dv, .45, 8), w = clamp(.9 + Math.cos(a) * dv, -4.4, 4.6); const S = this.setter(t); let c = S; const T = this.apexT(bp.y, 2.15, lerp(3.3, 4.7, clamp(qp + .15))), g = wx(t, u, w), dist = x => Math.hypot(x.x - g.x, x.z - g.z); if (!S || p === S || dist(S) - .5 > this.canGo(S, T + .1)) { c = [...this.C[t]].filter(x => x !== p).sort((a, b) => dist(a) - (a.role === 'L' ? 1.2 : 0) - dist(b) + (b.role === 'L' ? 1.2 : 0))[0]; }
    const js = c.role === 'S' && qp > .55, y = js ? Math.min(this.reach(c) - .36, 2.52) : c.role === 'S' && dist(c) < this.canGo(c, T) - .2 ? c.d.h / 100 * 1.13 + .06 : 1.0; const p1 = { ...g, y }, T2 = this.apexT(bp.y, y, lerp(3.3, 4.7, clamp(qp + .15))); this.launch(bp, p1, T2, 9.81, 'pass'); const tc = this.t + T2, moved = dist(c); this.meet(c, p1, tc, y < 1.5 ? .4 : .10, 0); this.setAct(c, y < 1.5 ? 'bset' : js ? 'jset' : 'set', tc, p1, { rec: .4 });
    this.approach(t, c, p, qp, tc); if (this.hiball(c, qp)) this.emit('hiball', { p: c }); this.readyBlock(1 - t); if (this.signs) this.signTime(t, c, p, qp, tc); this.plan(tc, () => this.toss(c, p1, qp, moved, p));
  }
  /** 하이볼: 리시브가 흔들렸거나 세터가 못 올릴 때. 높이 띄워 양쪽 날개에 맡길 뿐 속공·시간차·이동공격·파이프·2단 공격은 못 한다 */
  hiball(c, qp) { return qp < C.hi || c.role !== 'S'; }
  /** 세터가 고를 수 있는 공격 [{k 자리, p 때릴 선수, w 고를 무게}] */
  picks(c, qp, passer) {
    const hb = this.hiball(c, qp), t = c.t, F = this.C[t].filter(p => p !== c), W = [], M = this.T[t].tac.mix, add = (k, p, m) => { if (p && m > 0) W.push({ k, p, w: m * (this.eff(p, 'atk') * .6 + this.eff(p, 'tec') * .4) ** 2.2 * (p === passer && k === 'M' ? .4 : 1) * lerp(.55, 1, p.st / 100) }); };
    const oh = F.find(p => p.role === 'OH' && p.front), mb = F.find(p => p.role === 'MB' && p.front), op = F.find(p => p.role === 'OP'), bo = F.find(p => p.role === 'OH' && !p.front), sh = this.short && passer && this.rally.n === 0 ? .45 : 1, good = qp > .62, mv = [oh, op?.front && op].filter(p => p && p !== passer).sort((a, b) => b.d.atk - a.d.atk)[0];
    add('L', oh, M[0] + .15); add('M', mb, (hb ? 0 : good ? M[1] * .95 : M[1] * .35) * sh); if (op) add(op.front ? 'R' : 'D', op, (op.front ? M[2] + .1 : M[2] * .4 + M[3] * .5 + .1) * (qp < .3 ? .7 : 1)); add('P', bo, !hb ? M[3] * .40 : W.length ? 0 : 1);
    if (good && !hb && mb) { add('X', mv, M[4] * .5 * sh); if (mb !== passer) add('V', mb, M[5] * (op?.front ? .3 : .55) * sh); }
    const G = this.signs && this.T[t].auto && !this.T[1 - t].auto && this.T[1 - t].gh; if (G) for (const e of W) e.w *= 1 - .5 * (G[ZN(e.k)] || 0); return W; // 자꾸 막히는 자리는 피한다
  }
  draw(W) { let x = this.r() * W.reduce((a, b) => a + b.w, 0); for (const e of W) { x -= e.w; if (x <= 0) return e; } return W[0]; }
  /** 사람이 이끄는 팀에게 사인을 낼 틈을 준다. 상대 블로커는 이때 한쪽으로 쏠리고, 가끔 속인다 */
  signTime(t, c, passer, qp, tc) {
    const A = this.T[t], B = this.T[1 - t], hb = this.hiball(c, qp); A.sign = B.guess = B.lean = A.intent = null; A.stt = c; const W = this.picks(c, qp, passer); if (!A.auto && B.auto) {
      const m = A.mixed, w = { L: .30 + (m.L || 0) * 1.5, M: hb ? 0 : .14 + (m.M || 0) * 1.5, R: .26 + (m.R || 0) * 1.5 }; let x = this.r() * (w.L + w.M + w.R), z = 'R'; for (const k in w) { x -= w[k]; if (x <= 0) { z = k; break; } }
      const f = this.r() < C.feint, o = ['L', 'M', 'R'].filter(k => k !== z && (k !== 'M' || !hb)), shown = f ? o[this.r() * o.length | 0] : z; B.lean = { z, shown, flip: f ? tc - .30 : 0 }; this.shift(1 - t, shown);
    } else if (A.auto && !B.auto && W.length) { // 상대 세터의 몸짓. 올릴 쪽으로 기울거나(tell) 티가 안 난다(null). 보통 세터도 가끔 어긋나고(slip), 모션 페인트를 익힌 세터는 자주 속인다(bluff)
      const k = this.draw(W).k, z = ZN(k), o = [...new Set(W.map(e => ZN(e.k)))].filter(x => x !== z), fe = !o.length ? 0 : this.has(c, 'feint') ? C.bluff : C.slip, x = this.r(), ok = clamp(C.tell - (this.eff(c, 'set') - .75) * .6 + (this.has(c, 'plain') ? .2 : 0) - (this.has(c, 'tempo') ? .05 : 0), .35, .85) * (1 - fe); A.intent = { k, tell: x < fe ? o[this.r() * o.length | 0] : x < fe + ok ? z : null, at: lerp(this.t, tc, .38) }; if (c.act) c.act.lean = { z: A.intent.tell, real: z, at: A.intent.at };
    } if (!A.auto || !B.auto) this.emit('sign', { side: t, c, q: qp, tc, hb, opts: [...W.map(e => ({ k: e.k, p: e.p })), ...(hb ? [] : [{ k: 'S', p: c }])] });
  }
  /** 전위 블로커를 z(공격 팀에서 본 왼쪽 L · 가운데 M · 오른쪽 R)로 미리 옮긴다 */
  shift(t, z) { const s = z === 'L' ? 1 : -1; for (const p of this.C[t]) if (p.front) { const b = Math.sign(this.base(p)[1]); this.to(p, .62, z === 'M' ? b * lerp(2.2, 1.3, C.lean) : p.role === 'MB' ? s * 1.9 * C.lean : b === s ? s * lerp(2.2, 3.2, C.lean) : -s * lerp(2.2, 1.4, C.lean), { vm: 5 }); } }
  /** 사인: 공격은 L M R D P X V S(2단 공격), 블로킹은 L M R. 토스가 나가기 전까지 바꿀 수 있다 */
  callAttack(t, k) { const T = this.T[t], c = T.stt, z = ZN(k); T.sign = k; if (c?.act) c.act.lean = { z: this.has(c, 'feint') ? z === 'L' ? 'R' : 'L' : z, real: z, at: this.t }; } callBlock(t, z) { this.T[t].guess = z; this.shift(t, z); } callServe(t, x) { this.T[t].srvSign = x; } // x: { id, kind 서브 종류, srv 세기, tgt 목표 }
  approach(t, c, passer, qp, tc) { for (const p of this.C[t]) { if (p === c) continue; const slow = p === passer; if (p.role === 'OH' && p.front) this.to(p, 3.9, -4.4, { vm: slow ? 3 : 4 }); else if (p.role === 'MB' && p.front) { const w = clamp(uw(t, c.tx, c.tz).w - .9, -2.5, 2); this.to(p, 3.3, w, { vm: 4, nx: !slow && !this.hiball(c, qp) ? { t: tc - .42, u: 1.5, w, tt: tc + .10 } : null }); } else if (p.role === 'OP' && p.front) this.to(p, 3.8, 4.2, { vm: 4 }); else if (p.role === 'OP') this.to(p, 6, 3.2, { vm: 3.4 }); else if (p.role === 'OH') this.to(p, 6, .3, { vm: 3 }); else if (p.role === 'L' || !p.front) this.to(p, 5.6, -2.2, { vm: 3 }); else this.to(p, 3, 2.5, { vm: 3 }); } }
  readyBlock(t) { for (const p of this.C[t]) { if (p.busy > this.t + .3 && !p.front) continue; const [u, w] = this.base(p); this.to(p, p.front ? .62 : u, p.front ? w * (this.T[t].tac.blk === 1 ? .62 : this.T[t].tac.blk === 2 ? 1.1 : .85) : w, { vm: 4 }); } }
  toss(c, p0, qp, moved, passer) {
    const t = c.t, T = this.T[t], tac = T.tac, S = c.role === 'S'; this.touch = { t, n: 2, last: c }; c.s.set++; this.tire(c, .25); const sk = this.eff(c, 'set') * (S ? 1 : .82);
    const dm = T.sign === 'S'; T.dmp *= .85; if (S && (dm ? !this.hiball(c, qp) : c.front && qp > .62 && this.r() < (.035 + (qp > .85 ? .03 : 0)) * (this.has(c, 'feint') ? 1.8 : 1) && !T.sign)) { this.rally.nm = NM.S; T.alert = T.dmp; T.dmp += 1; T.sign = T.intent = null; c.s.atk++; this.emit('dump', { p: c }); const o = 1 - t; let q = wx(o, 2 + this.r() * 2.2, this.n(2));
      if (dm) { // 감독이 부르면 가장 빈 자리를 찾아 넘긴다. 뒷줄 세터와 흔들린 리시브에서는 범실이 는다
        const gap = g => Math.min(...this.C[o].map(p => Math.hypot(p.x - g.x, p.z - g.z))); for (let i = 0; i < 5; i++) { const g = wx(o, 1.8 + this.r() * 6, (this.r() - .5) * 8); if (gap(g) > gap(q)) q = g; } const e = lerp(1.6, .5, sk); q = { x: q.x + this.n(e), z: clamp(q.z + this.n(e), -4.4, 4.4) };
        if (this.r() < .05 + (1 - clamp(qp)) * .16 + (c.front ? 0 : .05)) { const m = .05 + this.exp(.4); return this.attackBall(c, p0, { type: 'out', u: HL + m, w: this.n(2), m: -m }, 9, .6, 0, 'dump'); }
      }
      return this.attackBall(c, p0, { type: 'tip', u: uw(o, q.x, q.z).u, w: uw(o, q.x, q.z).w, dm }, 7, .62, 0, 'dump'); }
    if (this.r() < .010 * (1.9 - sk * 1.2) * (qp < .4 ? 1.8 : 1)) { this.emit('toss', { p: c, q: 0 }); this.launch(p0, { ...wx(t, uw(t, p0.x, p0.z).u + .8, uw(t, p0.x, p0.z).w - 1), y: 1.6 }, .7); this.plan(this.t + .35, () => { this.drop({}); this.finish({ win: 1 - t, why: 'double', p: c }); }); return; }
    c.pf = S && c.front && qp > .5 && this.has(c, 'feint') && this.r() < C.pass2; if (c.pf) this.emit('pfake', { p: c }); this.rally.st = c; let qs = sk * .66 + clamp(qp, 0, 1) * .34 - Math.max(0, moved - 1.5) * .035 + this.n(.085); const W = this.picks(c, qp, passer);
    if (!W.length) return this.freeOver(c, p0, .45); let pk = W.find(e => e.k === T.intent?.k) || this.draw(W); const sg = T.sign && W.find(e => e.k === T.sign); if (sg) { pk = sg; if (sg.k === 'M' && qp < .62) qs -= .06; } const B2 = this.T[1 - t].lean, fe = this.has(c, 'feint'); if (sg && B2 && this.r() < C.body * (fe ? 1.4 : this.has(c, 'plain') ? 1.5 : clamp(2.2 - sk * 1.6, .4, 1))) B2.z = fe ? ZN(pk.k) === 'L' ? 'R' : 'L' : ZN(pk.k); // 상대도 우리 세터의 몸을 본다
    if (c.act) c.act.lean = { at: this.t - .2, z: ZN(pk.k), ...c.act.lean, real: ZN(pk.k) }; T.sign = T.intent = null; const h = pk.p, k = pk.k, kk = k === 'P' ? k : ZN(k); for (const z of ['L', 'M', 'R', 'P']) T.mixed[z] = (T.mixed[z] || 0) * .88 + (z === kk ? .12 : 0);
    const hb = this.hiball(c, qp); let tm = hb ? 0 : tac.tempo; const cu = uw(t, p0.x, p0.z); qs -= [-.035, .03, .115][tm] * (this.has(c, 'tempo') ? .45 : 1) * (1.75 - sk); if (k === 'M') qs += .04; if (k === 'X' || k === 'V') qs -= C.comboQ + (k === 'V' && this.has(h, 'slow') ? .05 : 0); if (tac.rcv === 1 && h.role === 'OP') qs -= .03; if (tac.rcv === 2 && k === 'L' && h !== passer) qs += .03; const q0 = this.r(), v = k !== 'M' ? '' : q0 < .5 ? 'A' : q0 < .78 ? 'B' : 'C', mw = clamp(cu.w + ({ B: -2.2, C: .95 }[v] ?? -.85), -2.9, 2.6), nm = this.rally.nm = k === 'M' ? v + '속공' : Array.isArray(NM[k]) ? NM[k][tm] : NM[k];
    if (qs < .30 && this.r() < .5) { this.emit('toss', { p: c, q: qs }); const q = { ...wx(t, 2.2 + this.r() * 2.5, k === 'R' || k === 'D' ? 2.5 : -2.5), y: 1.0 }, TT = this.apexT(p0.y, 1, 4.2); this.launch(p0, q, TT, 9.81, 'set'); const f = this.near(t, q, p => p !== c); this.meet(f, q, this.t + TT, .4); this.setAct(f, 'pass', this.t + TT, q, { rec: .3 }); this.plan(this.t + TT, () => this.freeOver(f, q, .5)); return; }
    const dv = (1 - clamp(qs)) * .75, sp = { L: [.75, -3.75], M: [.62, mw], R: [.75, 3.7], P: [2.75, .1], D: [2.8, 3.1], X: [1.0, clamp(cu.w - 1.0, -2.4, 2.2)], V: [.70, 3.0] }[k], u = clamp(sp[0] + this.n(dv * .5), .38, 3.2), w = clamp(sp[1] + this.n(dv), -4.6, 4.6); const y = clamp(this.reach(h) - (1 - clamp(qs)) * .16 - (k === 'M' ? .02 : 0), 2.38, 3.2), a = { ...wx(t, u, w), y }; let TT = { L: [1.42, 1.08, .84], M: v === 'B' ? [.66, .58, .52] : [.52, .44, .38], X: [1.02, .92, .84], V: [1.02, .92, .84], R: [1.36, 1.02, .80], P: [1.1, .92, .80], D: [1.3, 1.02, .86] }[k][tm]; if (hb) TT += .16; TT = Math.max(TT, Math.abs(w - cu.w) / 9.5);
    this.launch(p0, a, TT, 9.81, 'set'); const tc = this.t + TT; const run = k === 'M' ? .78 : 1.02; this.emit('toss', { p: c, q: qs, k, h, nm }); for (const e of W) if (e.p !== h && (e.k === 'M' || k === 'X' && e.k === 'V') && !e.p.act?.fake && qp > .62) { const q = wx(t, .75, clamp(cu.w - .85, -2.4, 2.2)); this.setAct(e.p, 'spike', this.t + .42, { ...q, y: this.reach(e.p) }, { fake: 1, rec: .4 }); this.to(e.p, 1.1, clamp(cu.w - .85, -2.4, 2.2), { tt: this.t + .40 }); }
    const go = Math.max(this.t, tc - run); this.to(h, u + .42, w - .24, { tt: tc - .02, go: k === 'M' || k === 'V' ? this.t : go }); this.setAct(h, 'spike', tc, a, { rec: .55, k }); h.busy = tc + .5; for (const p of this.C[t]) if (p !== h && !(p.act?.fake)) { const q = this.cover(p, u, w, c); this.to(p, q[0], q[1], { vm: 3.6, go: this.t + .25 }); }
    const B = this.block(1 - t, k, w, tm, TT, tc, a, c); this.defend(1 - t, k, w, B); this.plan(tc, () => this.spike(h, a, k, qs, B));
  }
  cover(p, u, w, c) { const s = Math.sign(w) || 1; if (p === c) return [2.0, w - s * 1.6]; if (p.role === 'L' || p.role === 'MB') return [3.0, w * .55]; if (p.front) return [3.4, clamp(w - s * 4, -4, 4)]; return [5.6, w * .4]; }

  // ---------------------------------------------------------------- 블로킹과 수비 자리
  block(t, k, w, tm, TT, tc, a, setter) {
    const tac = this.T[t].tac, F = this.C[t].filter(p => p.front), g = this.signs ? this.T[t].guess || this.T[t].lean?.z : null, z = k === 'P' ? k : ZN(k), rd = !g ? 0 : k === 'X' ? (g === 'M' ? .35 : -1) : z === g ? 1 : z === 'P' && g === 'M' ? .4 : -1, me = -w, plain = this.has(setter, 'plain') ? -.06 : 0, out = []; const back = k === 'P' || k === 'D';
    for (const p of F) {
      const q = uw(t, p.x, p.z), mid = p.role === 'MB', side = Math.sign(me) === Math.sign(q.w) || (!mid && Math.abs(me) < 1.4); const far = !mid && !side && Math.abs(me) > 1.4; if (far && !(tac.blk === 3 && TT > .95)) { this.to(p, 2.6, q.w * .75, { vm: 4 }); continue; } if (!mid && k === 'M' && tac.blk === 2) continue;
      let re = lerp(.36, .20, this.eff(p, 'blk')) - Math.max(0, (this.T[1 - t].mixed[z] || 0) - .40) * .30 - (this.has(p, 'read') ? .07 : 0) + plain; if (tac.blk === 1) re = mid ? (k === 'M' ? .02 : .50) : k === 'M' ? .2 : re; if (tac.blk === 2) re += mid ? (k === 'M' ? .28 : -.05) : -.08; if (k === 'M' && !mid) re += .12; if (mid) re += k === 'X' ? (tac.blk === 1 ? .10 : C.comboRe) : k === 'V' ? C.comboRe * .5 : 0; if (tac.blk === 3) re += k === 'M' ? .06 : 0; re -= rd * (rd > 0 ? C.readHit : C.readMiss); if (mid && setter.pf) re += C.passRe; re += C.atkRe * this.T[1 - t].atkd.length;
      const spot = far ? me - Math.sign(me) * .95 : mid ? me - Math.sign(me || 1) * (k === 'M' ? 0 : .42) : me + (Math.abs(me) < 1.4 ? Math.sign(q.w) * .6 : Math.sign(me) * .22), d = Math.abs(spot - q.w), can = Math.max(0, TT - Math.max(re, 0) - .12) * this.spd(p) * .82, late = Math.max(0, d - can); let b = clamp(1 - late / 1.25); if (b < .12) { this.to(p, .7, lerp(q.w, spot, can / Math.max(d, .01)), { vm: 5 }); continue; }
      const h = p.d.h / 100 * 1.20 + p.d.jmp / 100 * .88, s = lerp(q.w, spot, clamp(can / Math.max(d, .01))), adv = (h - a.y) * 1.1; this.to(p, .42, s, { tt: tc - .06 }); this.setAct(p, 'block', tc + .06, { ...wx(t, -.10, s), y: h }, { rec: .5, h }); this.tire(p, .55); out.push({ p, q: b * clamp(.35 + this.eff(p, 'blk') * .75 + adv, .2, 1.2) * (back ? .8 : 1) * (1 + rd * C.readQ) });
    } if (g) { if (this.T[t].guess) { const h = this.T[t].gh ??= {}; for (const q of ['L', 'M', 'R']) h[q] = (h[q] || 0) * .75 + (q === g ? .25 : 0); } this.emit('read', { side: t, rd, g, z, called: !!this.T[t].guess }); this.T[t].guess = this.T[t].lean = null; } out.rd = rd; return out;
  }
  defend(t, k, w, B) { // 때리는 자리와 작전에 따라 뒤를 채운다
    const D = this.T[t].tac.def, me = -w, s = Math.sign(me) || 1, inB = new Set(B.map(b => b.p)), rest = this.C[t].filter(p => !inB.has(p)), sp = Math.abs(me) < 1.4 ? [[5.6, -3.2], [5.6, 3.2], [7.6, 0], [3.2, -2.6], [3.2, 2.6]] : D === 0 ? [[5.2, -s * 3.5], [7.2, -s * 1.5], [6.6, s * 3.6], [2.6, s * 1.2], [3.0, -s * 3.4]] : D === 1 ? [[6.0, s * 3.9], [7.6, s * 1.4], [5.2, -s * 3.2], [2.8, s * 1.4], [3.2, -s * 3]] : D === 3 ? [[6.5, -s * 3.6], [8.2, -s * .8], [6.9, s * 3.7], [4.6, s * .6], [3.8, -s * 3.2]] : [[3.0, s * 1.3], [4.9, -s * 3.0], [6.0, s * 3.4], [7.0, -s * .4], [3.2, -s * 2.6]]; if (D === 3 && Math.abs(me) < 1.4) sp.splice(0, 5, [6.6, -3.3], [6.6, 3.3], [8.1, 0], [4.4, -2.4], [4.4, 2.4]);
    if (D === 2 && Math.abs(me) < 1.4) sp.splice(0, 5, [3.2, 0], [5.4, -3.2], [5.4, 3.2], [7.4, 0], [3, 2.8]); const left = [...rest].sort((a, b) => this.eff(b, 'dig') - this.eff(a, 'dig')); for (const q of sp) { if (!left.length) break; const g = wx(t, q[0], q[1]); left.sort((a, b) => Math.hypot(a.x - g.x, a.z - g.z) - Math.hypot(b.x - g.x, b.z - g.z)); const p = left.shift(); this.to(p, q[0], q[1], { vm: 4.8 }); }
  }

  // ---------------------------------------------------------------- 공격
  spike(h, a, k, qs, B) {
    const t = h.t, o = 1 - t, T = this.T[t], tac = T.tac, atk = this.eff(h, 'atk') * ((k === 'P' || k === 'D') && !this.has(h, 'back') ? .95 : 1), tec = this.eff(h, 'tec'), sk = atk * .5 + tec * .5, nb = B.reduce((s, b) => s + b.q, 0), BH = B.length ? Math.max(...B.map(b => b.q)) : 0; this.touch = { t, n: 3, last: h }; h.s.atk++; this.tire(h, .95); const at = uw(t, a.x, a.z), focus = T.buff?.left > 0 && T.buff.k === 'focus';
    const risk = [.84, 1, 1.18][tac.risk] * (this.has(h, 'wild') ? 1.35 : 1) * (focus ? .65 : 1), pe = (C.atkErr + .12 * (1 - clamp(qs)) + .024 * nb) * (1.65 - .95 * sk) * risk, tip = .07 + (this.has(h, 'tip') ? .10 : 0) + (nb > 1.4 ? .06 : 0) + (qs < .5 ? .08 : 0) - (tac.risk - 1) * .02; const pow = clamp(atk * .72 + h.d.jmp / 100 * .5 + (tac.risk - 1) * .10 + (this.has(h, 'power') ? .08 : 0) - (1 - clamp(qs)) * .14, .3, 1.15);
    if (this.r() < pe) { // 범실
      if (this.r() < .32) { const p1 = { x: X(t, .11), y: lerp(1.7, 2.2, this.r()), z: a.z + this.n(.4) }; this.emit('attack', { p: h, v: 17, k }); this.launch(a, p1, .09 + at.u * .03, 9.81, 'spike'); this.plan(this.t + .1 + at.u * .03, () => { this.emit('net', { p: h }); this.drop({ v: { vx: X(t, 1) * 1.2, vy: -1.2, vz: 0 }, net: X(t, 1) }); h.s.err++; this.finish({ win: o, why: 'anet', p: h }); }); return; }
      const m = .02 + this.exp(.36), long = this.r() < .55, u = long ? HL + m : 4.5 + this.r() * 4, w = long ? clamp(-at.w * .3 + this.n(2.4), -4.2, 4.2) : (HW + m) * (at.w > 1 ? (this.r() < .6 ? -1 : 1) : at.w < -1 ? (this.r() < .6 ? 1 : -1) : this.r() < .5 ? 1 : -1); return this.attackBall(h, a, { type: 'out', u, w: long ? w : w, m: -m }, lerp(15, 21, pow), 1, nb, k, B);
    }
    const ty = this.r() < tip ? 'tip' : 'hit';
    if (ty === 'hit' && B.length) { // 블로커 손에 걸리나
      const wall = B.some(b => this.has(b.p, 'wall')), bp = B.reduce((x, b) => b.q > x.q ? b : x), pb = clamp(C.blk * nb * 1.55 + (BH - .75) * .34 - (sk - .7) * .42 + (this.has(h, 'tool') ? .04 : 0) - (qs - .7) * .22, .02, .62) * (B.length > 1 ? 1 : .72) * (1 + (B.rd || 0) * C.readB);
      if (this.r() < pb) { const x = this.r(), stuff = clamp(.34 + (BH - .8) * .30 - (sk - .7) * .5 + (wall ? .08 : 0), .12, .6), tool = .24 + (this.has(h, 'tool') ? .20 : 0) + (sk - .7) * .5; return this.blocked(h, a, bp.p, x < stuff ? 'stuff' : x < stuff + tool ? 'tool' : 'soft', pow, k); }
    }
    // 빈 곳을 고른다: 솜씨가 좋을수록 여러 자리를 견줘 본다
    const DF = this.C[o].filter(p => !B.some(b => b.p === p)), W = -at.w, pick = () => { if (ty === 'tip') return { u: 1.8 + this.r() * 2, w: clamp(W * .55 + this.n(1.4), -4, 4) }; const c = this.r(), ln = this.has(h, 'line') ? .48 : this.has(h, 'cross') ? .16 : .30, mid = Math.abs(W) < 1.6; if (mid) return { u: 5 + this.r() * 3.5, w: clamp((this.r() < .5 ? -1 : 1) * (1.2 + this.r() * 3.1), -4.35, 4.35) }; if (c < ln) return { u: 5.6 + this.r() * 3.2, w: Math.sign(W) * (3.2 + this.r() * 1.2) }; return { u: 4 + this.r() * 4.7, w: -Math.sign(W) * (this.r() * 4.3 - .4) }; };
    const gap = q => { const g = wx(o, q.u, q.w); return Math.min(...DF.map(p => Math.hypot(lerp(p.x, p.tx, .7) - g.x, lerp(p.z, p.tz, .7) - g.z))); }; let q = pick(); const nT = 1 + (this.r() < sk * .9 ? 1 : 0) + (this.r() < tec * .45 ? 1 : 0); for (let i = 1; i < nT; i++) { const z = pick(); if (gap(z) > gap(q)) q = z; } const e = (1 - tec) * .5; q.u = clamp(q.u + this.n(e), 1.4, 8.96); q.w = clamp(q.w + this.n(e), -4.46, 4.46); q.type = ty; q.m = Math.min(HL - q.u, HW - Math.abs(q.w));
    this.attackBall(h, a, q, ty === 'tip' ? 7 : lerp(14, 23, pow), pow, nb, k, B);
  }
  attackBall(h, a, q, sp, pow, nb, k, B = []) {
    const t = h.t, o = 1 - t, l = { ...wx(o, q.u, q.w), y: BR }, tip = q.type === 'tip'; let g = 9.81, T = tip ? Math.max(this.apexT(a.y, BR, Math.max(a.y + .15, NET + .45)), .7) : Math.hypot(l.x - a.x, l.y - a.y, l.z - a.z) / sp; T = this.clearT(a, l, T, g, NET + BR + .03); if (k !== 'dump' || tip) this.emit('attack', { p: h, v: sp, k, tip }); this.launch(a, l, T, g, tip ? 'tip' : 'spike'); const pt = () => { h.s.kill++; };
    if (q.type === 'out') { // 나가는 공. 블로커를 스쳤으면 공격 팀 점수다
      const gr = B.length && this.r() < .10 * nb; if (gr) this.emit('graze', { p: B[0].p }); this.plan(this.t + T, () => { this.land(l); if (gr) { pt(); this.finish({ win: t, why: 'tool', p: h, pt: h, q: B[0].p, kind: 'touch', soft: 1 }); } else { h.s.err++; this.finish({ win: o, why: 'out', p: h, m: q.m, kind: 'line' }); } }); return;
    }
    // 수비: 닿을 수 있는 사람이 있나
    const D = this.C[o].filter(p => !B.some(b => b.p === p) || tip).map(p => ({ p, d: Math.hypot(p.x - l.x, p.z - l.z) })).sort((a, b) => a.d - b.d), c = D[0]?.p; if (!c) { this.plan(this.t + T, () => { this.land(l); pt(); this.finish({ win: t, why: 'kill', p: h, pt: h }); }); return; }
    const b = this.ball, y = .55, vy = b.v0.y, tq = (vy + Math.sqrt(Math.max(0, vy * vy + 2 * b.g * (b.p0.y - y)))) / b.g, tc = this.t + Math.min(tq, T - .02), bp = this.at(b, tc), d = Math.max(0, Math.hypot(bp.x - c.x, bp.z - c.z) - .3), mv = Math.max(0, tc - this.t - (tip ? .34 : .16)) * this.spd(c) * .92 + C.reach + (this.has(c, 'wide') ? .35 : 0), full = mv + C.dive;
    if (d > full) { this.to(c, uw(o, l.x, l.z).u + .4, uw(o, l.x, l.z).w, { tt: this.t + T + .25 }); if (d < full + .9) this.setAct(c, 'dive', this.t + T + .06, { ...l, y: .2 }, { miss: 1, rec: 1.1 }); this.plan(this.t + T, () => { this.land(l); pt(); this.finish({ win: t, why: tip ? 'tip' : 'kill', p: h, pt: h, m: q.m, kind: 'line' }); }); return; }
    const dive = d > mv * .86; let p = C.killDig + (this.eff(c, 'dig') - .70) * 1.15 - (q.dm ? C.dumpD : tip ? -.22 : (pow - .75) * .85) - (k === 'dump' && this.has(h, 'feint') ? C.passD : 0) - .22 * d / full + Math.min(nb, 2) * .035 + (B.rd || 0) * C.readD + (k === 'dump' ? Math.min(3, this.T[t].alert || 0) * .14 : 0) - (dive ? .12 : 0); this.meet(c, bp, tc, dive ? .75 : .35); this.setAct(c, dive ? 'dive' : 'dig', tc, bp, { rec: dive ? 1.1 : .4 }); this.tire(c, dive ? .8 : .35);
    this.plan(tc, () => { this.touch = { t: o, n: 1, last: c }; c.s.dga++; if (this.r() < clamp(p, .04, .95)) { c.s.dig++; const qd = clamp(.30 + (this.eff(c, 'dig') - .6) * .8 + this.n(.16) - (dive ? .12 : 0) + (tip ? .15 : 0), .06, .95); this.rally.n++; this.emit('dig', { p: c, q: qd, dive }); if (qd < .13 && this.r() < .4) return this.overpass(c, bp); this.up(c, bp, qd); } else { this.emit('dig', { p: c, q: 0, dive, fail: 1 }); this.shank(c, bp, h, 'kill'); if (this.next) { const f = this.next.f; this.next.f = () => { const w0 = h.s.kill; f(); if (this.phase === 'dead' && this.dead.why === 'kill' && w0 === h.s.kill) pt(); }; } } });
  }
  blocked(h, a, b, type, pow, k) {
    const t = h.t, o = 1 - t, pt = { x: X(o, .02), y: Math.min(a.y - .04, b.act?.ball.y ?? 2.7), z: lerp(a.z, b.tz, .5) }, T0 = Math.max(.045, Math.abs(a.x - pt.x) / 17); this.emit('attack', { p: h, v: 18, k }); this.launch(a, pt, T0, 9.81, 'spike');
    this.plan(this.t + T0, () => {
      this.emit('block', { p: b, type }); if (type === 'stuff') {
        const at = uw(t, a.x, a.z), l = { ...wx(t, .7 + this.r() * 2.6, clamp(at.w + this.n(.9), -4.45, 4.45)), y: BR }, T = .24 + this.r() * .16; this.launch(pt, l, T, 9.81, 'spike'); const nt = this.r() < .02 * (this.has(b, 'nett') ? 3 : 1), c = this.near(t, l, p => p !== h), cd = Math.hypot(c.x - l.x, c.z - l.z), sv = !nt && cd < 1.7 && this.r() < .30 + (this.eff(c, 'dig') - .7);
        if (sv) { const q = { ...l, y: .35 }, tc = this.t + T * .85; this.meet(c, q, tc, .35); this.setAct(c, 'dig', tc, q, { rec: .4 }); this.plan(tc, () => { this.touch = { t, n: 1, last: c }; c.s.dga++; c.s.dig++; this.rally.n++; this.emit('dig', { p: c, q: .45, cover: 1 }); this.up(c, q, clamp(.40 + this.n(.15), .1, .8)); }); return; }
        this.plan(this.t + T, () => { this.land(l); if (nt) { h.s.kill++; this.finish({ win: t, why: 'nett', p: b, kind: 'net', pt: h, wrong: 1 }); } else { b.s.blk++; h.s.err++; this.finish({ win: o, why: 'block', p: b, pt: b, q: h }); } }); return;
      }
      if (type === 'tool') { const s = Math.sign(uw(o, 0, b.z).w) || 1, back = this.r() < .35, l = back ? { ...wx(o, HL + .8 + this.r() * 3, this.n(3)), y: BR } : { ...wx(this.r() < .6 ? o : t, 1 + this.r() * 5, s * (HW + .3 + this.r() * 1.8) * (1)), y: BR }; const soft = this.r() < .45; if (!back) l.z = Math.sign(a.z || 1) * Math.abs(l.z); const T = Math.max(.45, Math.hypot(l.x - pt.x, l.z - pt.z) / 11); this.launch(pt, l, T, 9.81, 'defl'); this.plan(this.t + T, () => { this.land(l); h.s.kill++; this.finish({ win: t, why: 'tool', p: h, pt: h, q: b, kind: 'touch', soft }); }); return; }
      const q = wx(o, 3.2 + this.r() * 4.5, clamp(uw(o, 0, a.z).w + this.n(2.2), -4.2, 4.2)); this.freeTo(o, pt, q, .52 + this.r() * .25, 1);
    });
  }
  // ---------------------------------------------------------------- 넘겨 주는 공
  freeOver(p, p0, q) { this.touch = { t: p.t, n: 3, last: p }; this.emit('free', { p }); if (this.r() < .05) { const o = 1 - p.t, m = .1 + this.exp(.5), l = { ...wx(o, HL + m, this.n(2)), y: BR }, T = this.apexT(p0.y, BR, 5); this.launch(p0, l, T); this.plan(this.t + T, () => { this.land(l); p.s.err++; this.finish({ win: o, why: 'out', p, m: -m, kind: 'line' }); }); return; } this.freeTo(1 - p.t, p0, wx(1 - p.t, 5 + this.r() * 3, this.n(2)), .72 + this.r() * .2); }
  freeTo(o, p0, g, qp, defl) {
    const p1 = { ...g, y: .8 }, T = this.clearT(p0, p1, this.apexT(p0.y, .8, defl ? p0.y + .25 + this.r() * .9 : 4.4), 9.81), c = this.near(o, g, p => p.role !== 'S' || uw(o, g.x, g.z).u < 2), d = Math.hypot(c.x - g.x, c.z - g.z), tc = this.t + T; this.launch(p0, p1, T, 9.81, 'free'); for (const p of this.C[1 - o]) if (p.busy < this.t + .2 || !p.front) { const [u, w] = this.base(p); this.to(p, u, w, { vm: 3.6 }); }
    if (d - .8 > this.canGo(c, T)) { this.meet(c, p1, tc); this.setAct(c, 'dive', tc + .06, { ...p1, y: .25 }, { miss: 1, rec: 1 }); const s = this.touch.last; this.plan(tc + .08, () => { this.land({ ...g, y: BR }); this.finish({ win: 1 - o, why: 'drop', p: s, pt: s, q: c }); }); return; }
    this.meet(c, p1, tc, .4); this.setAct(c, 'pass', tc, p1, { rec: .3 }); if (!defl) for (const p of this.C[o]) if (p !== c) { if (p.role === 'S') this.to(p, .75, .9, { vm: 5 }); else if (p.front && p.role === 'OH') this.to(p, 3.9, -4.2, { vm: 4 }); else if (p.front && p.role === 'OP') this.to(p, 3.8, 4.2, { vm: 4 }); }
    this.plan(tc, () => { this.touch = { t: o, n: 1, last: c }; this.rally.n++; if (defl) { c.s.dga++; c.s.dig++; } this.emit(defl ? 'dig' : 'pass', { p: c, q: qp }); this.up(c, p1, clamp(qp + (this.eff(c, 'dig') - .7) * .4 + this.n(.10), .08, 1)); });
  }

  // ---------------------------------------------------------------- 판정
  /** win: 실제로 점수를 얻어야 할 팀. 심판은 아슬아슬한 공을 잘못 볼 수 있다 */
  finish(o) {
    const { win, kind, m } = o; let call = win; const near = kind === 'line' && m != null && Math.abs(m) < C.close; let wrong = false; if (near) wrong = this.r() < C.missLine * (1 - Math.abs(m) / C.close); else if (kind === 'touch') wrong = this.r() < (o.soft ? C.missTouch : .02); else if (kind === 'net') wrong = this.r() < C.missNet; if (wrong) call = 1 - win;
    let shown = o.why; if (wrong) shown = kind === 'line' ? (m > 0 ? 'cout' : 'cin') : kind === 'touch' ? 'cnotouch' : 'cblock';
    this.next = null; this.rally.len = this.t - this.rally.t0; this.phase = 'dead'; this.pt = 0; this.dead = { ...o, call, truth: win, wrong, shown, near, spot: this.rally.spot, was: this.serving, base: [...this.score], flow0: this.flow, run0: [...this.run] }; this.award(call); this.emit('call', this.dead);
    for (const c of this.C) for (const p of c) { if (p.busy < this.t + .3) p.busy = 0; const w = p.t === call, i = p.pos / 6 * 6.28; this.to(p, 4.4 + Math.cos(i) * (w ? .75 : 1.6), Math.sin(i) * (w ? .75 : 1.9), { vm: w ? 3.2 : 1.6, go: this.t + (p.act && p.busy > this.t ? .9 : .5) }); }
  }
  award(t) {
    const d = this.dead; this.score = [...d.base]; this.score[t]++; this.run = [...d.run0]; this.run[t]++; this.run[1 - t] = 0; const s = t ? -1 : 1, sp = d.pt && d.pt.t === t && this.has(d.pt, 'spark'); this.flow = clamp(d.flow0 * .93 + s * (.10 + (d.why === 'block' || d.why === 'ace' ? .07 : 0) + (this.rally.len > 9 ? .06 : 0) + (sp ? .10 : 0) + Math.min(this.run[t], 5) * .012), -1, 1); if (d.pt) { if (d.pt.t === t) { d.pt.form = Math.min(4, d.pt.form + 1); } } if (d.p && d.call !== d.p.t) d.p.form = Math.max(-4, d.p.form - .8);
  }
  point() { return this.isSet() ? 'set' : null; }
  isSet(s = this.score) { const g = this.target(); return Math.max(...s) >= g && Math.abs(s[0] - s[1]) >= 2; }
  canReview(t) { return this.phase === 'dead' && this.dead.call !== t && !this.dead.rev && this.T[t].ch > 0 && this.pt < C.dead; }
  /** item: line | touch | net. 뒤집히면 점수가 바뀌고 횟수는 남는다 */
  review(t, item) { if (!this.canReview(t)) return false; const d = this.dead, ok = d.truth === t && d.kind === item; d.rev = { t, item, ok }; this.phase = 'review'; this.pt = 0; this.rev = { t, item, ok, len: 7.2, from: d }; this.emit('review', { rev: this.rev }); return true; }
  reviewEnd() { const r = this.rev; this.phase = 'dead'; this.pt = C.dead - 2.4; this.dead.ai = 1; if (r.ok) { this.dead.call = r.t; this.award(r.t); } else this.T[r.t].ch--; this.emit('reviewed', { rev: r }); }
  aiReview() { const d = this.dead, t = 1 - d.call, T = this.T[t]; if (!T.auto || !this.canReview(t)) return; const tight = d.near || d.kind === 'touch' || d.kind === 'net'; if (d.truth === t ? this.r() < .62 : tight && d.near && this.r() < .14) this.review(t, d.kind || 'line'); }
  settle() { // 점수를 굳히고 다음으로
    const d = this.dead, w = d.call, T = this.T[w]; this.log.push({ set: this.setNo, s: [...this.score], w, why: d.shown, p: d.p?.d.n, run: [...this.run], flow: this.flow }); this.T[1 - d.was].s.side++; if (w !== d.was) this.T[w].s.sideW++; const good = { kill: 1, tip: 1, tool: 1, ace: 1, miss: 1, block: 1, drop: 1 }; if (d.pt && d.pt.t === w && good[d.why]) d.pt.s.pts++; const as = this.rally.st; if (as?.t === w && ['kill', 'tip', 'tool', 'drop'].includes(d.why)) as.s.ast++; this.grow(); for (const x of this.T) if (x.buff && --x.buff.left <= 0) x.buff = null;
    if (w !== this.serving) { this.serving = w; T.rot = [...T.rot.slice(1), T.rot[0]]; this.emit('rot', { side: w }); for (const x of this.T) if (x.pinched && x.t !== w) this.unpinch(x); }
    if (this.isSet()) { this.won[w]++; this.hist.push([...this.score]); this.emit('setEnd', { w, n: this.setNo }); if (this.won[w] >= this.opt.need) { this.over = true; this.winner = w; this.phase = 'over'; this.emit('over', { w }); return; } this.setNo++; this.phase = 'break'; this.pt = 0; for (const T of this.T) { for (const s of T.pk) if (T.used[s] && !T.used[s].done) T.o[s] = T.used[s].a; T.as = {}; T.pk = []; T.ds = T.pinched = T.walled = null; T.atkd = []; } return; }
    for (const t of [0, 1]) this.autoSubs(this.T[t]); for (const t of [0, 1]) if (this.T[t].auto) this.aiCoach(t); if (this.phase === 'timeout') return; this.sync(); this.phase = 'pre'; this.pt = 0; this.lineup(); this.emit('ready', {});
  }
  /** 기록이 좋은 선수는 경기 중에 능력이 오른다 (GROW) */
  grow() {
    for (const T of this.T) for (const p of T.sq) for (const G of GROW) {
      const o = G.of(p.s), h = G.hit(p.s), b = p.g[G.k] ??= [0, 0], n = o - b[0], c = h - b[1]; if (n < G.w) continue; p.g[G.k] = [o, h]; if (c / n < G.ok || (p.up[G.k] || 0) >= UPMAX.match || p.d[G.k] >= 97) continue;
      p.up[G.k] = (p.up[G.k] || 0) + 1; p.d[G.k]++; this.emit('grow', { p, k: G.k, v: p.d[G.k], why: G.t(c, n) }); if (learn(p.d)) { p.d.tr.push('feint'); this.emit('skill', { p, k: 'feint' }); }
    }
  }
  nextSet() { if (this.phase === 'break') this.newSet(); }

  // ---------------------------------------------------------------- 감독
  canTimeout(t) { return this.T[t].to > 0 && (this.phase === 'pre' || this.phase === 'dead' && this.pt > .6) && !this.isSet(); }
  timeout(t, order) { if (!this.canTimeout(t)) return false; if (this.phase === 'dead') { this.pt = C.dead; const k = this.phase; this.settle(); if (this.phase !== 'pre') return k && false; } this.T[t].to--; this.phase = 'timeout'; this.pt = 0; this.tmo = { t, order: order || null }; this.emit('timeout', { by: t }); for (const c of this.C) for (const p of c) { p.act = null; const a = p.pos / 6 * 6.28; const x = X(p.t, 5.6) + Math.cos(a) * .95, z = -5.9 + Math.sin(a) * .8; p.tx = x; p.tz = z; p.vm = 3; p.tt = p.go = 0; } if (order) this.order(t, order); return true; }
  order(t, k) {
    const T = this.T[t], s = t ? -1 : 1, f = this.flow * s; this.tmo.order = k; for (const c of this.C) for (const p of c) p.st = Math.min(100, p.st + (p.t === t && k === 'rest' ? 11 : 5)); const against = f < 0; if (against) this.flow *= k === 'rest' ? .30 : .55; if (k === 'fire') this.flow = clamp(this.flow + s * .30, -1, 1); this.run[1 - t] = 0; if (['wall', 'hit', 'focus'].includes(k)) T.buff = { k, left: 6 }; for (const p of this.C[t]) if (p.form < 0) p.form *= .4;
  }
  resume() { if (this.phase !== 'timeout') return; if (!this.tmo.order) this.order(this.tmo.t, 'rest'); this.phase = 'pre'; this.pt = 0; this.sync(); this.lineup(); this.emit('ready', {}); }
  /** 교체: 한 세트 여섯 번. 나간 선발은 자기 자리로 한 번만 돌아올 수 있다. 안 되면 까닭을 돌려준다 */
  subWhy(t, slot, who) { const T = this.T[t], u = T.used[slot], out = T.o[slot]; if (!['pre', 'dead', 'timeout', 'break'].includes(this.phase)) return '랠리 중에는 바꿀 수 없다'; if (this.phase === 'break') return who === T.l || T.o.includes(who) ? '이미 코트에 있다' : ''; if (T.as[slot] && !this.packing) return '더블 스위치 중이다. 선발 복귀로 되돌린다'; if (T.subs >= 6) return '이 세트 교체 여섯 번을 다 썼다'; if (who === T.l) return '리베로는 교체로 들어갈 수 없다'; if (T.o.includes(who)) return '이미 코트에 있다'; if (u) { if (u.done) return '이 자리는 교체가 끝났다'; if (u.a !== who) return `이 자리에는 ${T.sq[u.a].d.n} 선수만 돌아올 수 있다`; } else for (const k in T.used) if (T.used[k].a === who || T.used[k].b === who) return '이 세트에 다른 자리에서 뛰었다'; return out === who ? '같은 선수다' : ''; }
  sub(t, slot, who, auto = '') { if (this.subWhy(t, slot, who)) return false; const T = this.T[t], out = T.o[slot]; if (this.phase !== 'break') { T.subs++; const u = T.used[slot]; if (u) { u.done = 1; delete T.as[slot]; T.pk = T.pk.filter(x => x !== slot); } else T.used[slot] = { a: out, b: who }; } T.o[slot] = who; this.emit('sub', { side: t, in: T.sq[who], out: T.sq[out], auto }); if (this.phase === 'pre') { this.sync(); this.lineup(); this.pt = 0; } else if (this.phase === 'timeout') { this.sync(); } return true; }
  unpinch(T) { const { slot, back } = T.pinched; T.pinched = null; if (!this.subWhyQuiet(T.t, slot, back)) this.subQuiet(T, slot, back, '원포인트 서버 복귀'); }
  subWhyQuiet(t, s, w) { const p = this.phase; this.phase = 'dead'; const r = this.subWhy(t, s, w); this.phase = p; return r; } subQuiet(T, s, w, why) { const p = this.phase; this.phase = 'dead'; const r = this.sub(T.t, s, w, why); this.phase = p; return r; }
  roleAt(T, s) { return T.as[s] || SLOTR[s]; }
  /** 묶음 교체에서 누가 누구로 바뀌는지. why 가 있으면 지금은 못 한다 */
  packList(t, kind) {
    const T = this.T[t], L = [], S = T.rot.findIndex(s => this.roleAt(T, s) === 'S'), used = new Set(), who = (s, f, ok = p => p.d.role === this.roleAt(T, s)) => { const c = T.sq.filter(p => !T.o.includes(p.i) && !used.has(p.i) && ok(p) && !this.subWhyQuiet(t, s, p.i)).sort((a, b) => f(b) - f(a))[0]; if (c) { used.add(c.i); L.push({ s, who: c.i }); } return c; };
    const V = { blk: p => p.d.blk + p.d.atk * .6 + p.d.h * .5, dig: p => p.d.dig + p.d.rcv, srv: p => p.d.srv + serves(p.d).length * 6 }; let why = '';
    this.packing = kind === 'home'; if (kind === 'home') { for (const s in T.used) if (!T.used[s].done && T.o[s] !== T.used[s].a) L.push({ s: +s, who: T.used[s].a }); if (!L.length) why = '나간 선발이 없다'; }
    else if (kind === 'dsw') { const a = T.rot[S], b = T.rot.find(s => this.roleAt(T, s) === 'OP'), i = T.rot.indexOf(b); if (T.ds) why = '이미 쓰고 있다'; else if (!FRONT(S) || FRONT(i)) why = '세터가 앞줄, 아포짓이 뒷줄일 때 쓴다'; else if (who(a, V.blk, p => p.d.role === 'OP') && who(b, p => p.d.set, p => p.d.role === 'S')) { L[0].as = 'OP'; L[1].as = 'S'; } else why = '벤치에 세터와 아포짓이 함께 있어야 한다'; }
    else if (kind === 'atk') { // 세터가 앞줄이면 더블 스위치를 겸한다. 막판이 아니면 되돌릴 횟수를 남긴다
      const late = Math.max(...this.score) >= this.target() - 5, room = 6 - T.subs, n = late ? room : room >> 1, b = T.rot.find(s => this.roleAt(T, s) === 'OP'), at = s => T.sq[T.o[s]], hit = p => p.d.atk + p.d.tec * .3, fit = s => p => hit(p) + p.d.rcv * .15 - (p.d.role === this.roleAt(T, s) ? 0 : 6);
      if (!T.ds && FRONT(S) && !FRONT(T.rot.indexOf(b)) && n > 1) { if (who(T.rot[S], V.blk, p => p.d.role === 'OP') && who(b, p => p.d.set, p => p.d.role === 'S')) { L[0].as = 'OP'; L[1].as = 'S'; } else { L.length = 0; used.clear(); } }
      for (const s of T.rot.filter((s, i) => FRONT(i) && this.roleAt(T, s) !== 'S' && !T.as[s]).sort((a, c) => hit(at(a)) - hit(at(c)))) if (L.length < n && !L.some(x => x.s === s)) who(s, fit(s), p => !['S', 'L'].includes(p.d.role) && p.st > 45 && hit(p) >= hit(at(s)) + 10);
      if (!L.length) why = room < 2 ? `교체가 ${room}번만 남았다` : '벤치에 더 센 공격수가 없다';
    }
    else if (kind === 'front' || kind === 'back') { T.rot.forEach((s, i) => { if (kind === 'front' ? FRONT(i) : !FRONT(i) && this.roleAt(T, s) !== 'MB') who(s, kind === 'front' ? V.blk : V.dig, kind === 'back' && this.roleAt(T, s) === 'OP' ? p => p.d.role === 'OH' || p.d.role === 'OP' : undefined); }); if (!L.length) why = '바꿀 벤치 선수가 없다'; }
    else if (kind === 'pin') { const s = T.rot[0]; if (this.serving !== t) why = '우리 서브 차례에 쓴다'; else if (T.pinched || this.roleAt(T, s) === 'S') why = T.pinched ? '이미 쓰고 있다' : '지금 서버는 세터다'; else if (!who(s, V.srv, p => V.srv(p) > V.srv(T.sq[T.o[s]]))) why = '더 좋은 서버가 벤치에 없다'; }
    else { const s = T.rot.filter((s, i) => FRONT(i) && this.roleAt(T, s) !== 'S').sort((a, b) => T.sq[T.o[a]].d.blk - T.sq[T.o[b]].d.blk)[0]; if (T.walled) why = '이미 쓰고 있다'; else if (!who(s, p => p.d.blk, p => p.d.blk > T.sq[T.o[s]].d.blk)) why = '더 높은 벽이 벤치에 없다'; }
    if (!why && L.length > 6 - T.subs) why = `교체가 ${6 - T.subs}번만 남았다`; this.packing = 0; return { L, why };
  }
  doPack(t, kind) {
    const T = this.T[t], { L, why } = this.packList(t, kind), nm = PACK[kind].n; if (why || !L.length) return false; const was = L.map(x => T.o[x.s]); for (const x of L) if (x.as) T.as[x.s] = x.as; this.packing = 1; for (const x of L) this.sub(t, x.s, x.who, nm); this.packing = 0;
    if (kind === 'home') { T.ds = T.pinched = T.walled = null; T.atkd = []; T.as = {}; } else if (kind !== 'pin') T.pk.push(...L.map(x => x.s)); if (kind === 'atk') L.forEach((x, i) => x.as || T.atkd.push({ slot: x.s, back: was[i] })); if (kind === 'dsw' || kind === 'atk' && L[0].as) T.ds = { s: L[1].s, L: L.slice(0, 2).map((x, i) => ({ s: x.s, who: was[i] })) }; if (kind === 'pin') T.pinched = { slot: L[0].s, back: was[0] }; if (kind === 'wal') T.walled = { slot: L[0].s, back: was[0] }; return true;
  }
  /** 시합 전에 짜 둔 교체 계획 */
  autoSubs(T) {
    const P = T.plan, t = T.t, S = this.score, late = Math.max(...S); if (!P) return; const bench = r => T.sq.filter(p => p.d.role === r && !T.o.includes(p.i) && p.i !== T.l && p.st > 60), quiet = f => { const p = this.phase; this.phase = 'dead'; f(); this.phase = p; };
    if (T.ds && T.subs <= 4 && FRONT(T.rot.indexOf(T.ds.s))) { const L = T.ds.L; T.ds = null; this.packing = 1; for (const x of L) this.subQuiet(T, x.s, x.who, '더블 스위치 복귀'); this.packing = 0; }
    if (T.walled && !FRONT(T.rot.indexOf(T.walled.slot))) { const w = T.walled; T.walled = null; this.subQuiet(T, w.slot, w.back, '원포인트 블로커 복귀'); }
    T.atkd = T.atkd.filter(x => FRONT(T.rot.indexOf(x.slot)) || (this.subQuiet(T, x.slot, x.back, '전위 총공격 복귀'), false));
    if (P.blitz?.on && T.subs <= 2 && late >= Math.min(P.blitz.at, this.target() - 5)) quiet(() => this.doPack(t, 'atk'));
    if (P.dsw?.on && !T.ds && late >= Math.min(P.dsw.at, this.target() - 5) && T.subs <= 2 && T.rot.findIndex(s => this.roleAt(T, s) === 'S') === 3) quiet(() => this.doPack(t, 'dsw'));
    if (P.pinch?.on && !T.pinched && this.serving === t && late >= Math.min(P.pinch.at, this.target() - 5)) { const s = T.rot[0], w = P.pinch.who, cur = T.sq[T.o[s]]; if (SLOTR[s] === 'MB' && !T.as[s] && !T.o.includes(w) && T.sq[w].d.srv > cur.d.srv && !this.subWhyQuiet(t, s, w)) { const back = T.o[s]; if (this.subQuiet(T, s, w, '원포인트 서버')) T.pinched = { slot: s, back }; } }
    if (P.wall?.on && late >= Math.min(P.wall.at, this.target() - 5)) { const i = T.rot.findIndex((s, i) => i === 3 && ['OP', 'S'].includes(SLOTR[s])), s = T.rot[i], w = P.wall.who; if (i >= 0 && SLOTR[s] === 'OP' && !T.as[s] && T.sq[T.o[s]].d.blk < T.sq[w].d.blk && !this.subWhyQuiet(t, s, w)) this.subQuiet(T, s, w, '전위 블로킹 보강'); }
    T.o.forEach((id, s) => { const p = T.sq[id]; if (T.pinched?.slot === s || T.as[s]) return; const why = P.tired?.on && p.st < P.tired.at ? '체력 저하' : P.slump?.on && p.form <= -3 ? '부진' : ''; if (!why) return; const c = T.used[s] && !T.used[s].done ? [T.sq[T.used[s].a]].filter(x => x.st > p.st + 15) : bench(SLOTR[s]).sort((a, b) => b.d.atk + b.d.rcv - a.d.atk - a.d.rcv); for (const x of c) if (!this.subWhyQuiet(t, s, x.i)) { this.subQuiet(T, s, x.i, why); break; } });
  }
  aiCoach(t) { const T = this.T[t], o = 1 - t, S = this.score, lose = this.run[o]; if (T.to > 0 && this.phase !== 'timeout' && !this.isSet() && (lose >= 4 || lose >= 3 && S[o] >= this.target() - 6 && S[o] >= S[t])) { this.phase = 'pre'; this.sync(); const best = this.flow * (t ? -1 : 1) < -.35 ? 'rest' : this.r() < .5 ? 'wall' : 'hit'; this.timeout(t, best); if (this.r() < .5) T.tac.tgt = this.r() * 3 | 0; if (this.r() < .4) T.tac.blk = this.r() * 3 | 0; } }
  /** 화면 없이 끝까지. stop(m) 이 참이면 멈춘다 */
  fast(...a) { this.quick = true; try { return this.skim(...a); } finally { this.quick = false; } }
  skim(stop, dt = 1 / 30, max = 4e5) { let n = 0; while (!this.over && n++ < max) { if (this.phase === 'break') { if (stop?.(this)) return n; this.nextSet(); } if (this.phase === 'dead' && this.pt > 1.7 || this.phase === 'pre' || this.phase === 'timeout') this.pt += 1.2; this.step(dt); if (stop?.(this)) return n; } return n; }
  mvp() { return this.T.flatMap(T => T.sq).filter(p => p.t === this.winner).sort((a, b) => b.s.pts * 1 + b.s.dig * .25 + b.s.set * .06 - a.s.pts - a.s.dig * .25 - a.s.set * .06)[0]; }
}
/** 상대나 자동 운영 팀의 기본 선발 */
export const autoLine = def => { const by = r => def.sq.map((d, i) => [d, i]).filter(x => x[0].role === r).map(x => x[1]); const [s] = by('S'), oh = by('OH'), mb = by('MB'), [op] = by('OP'), [l] = by('L'); return { o: [s, oh[0], mb[0], op, oh[1], mb[1]], l, start: 0 }; };
export { SLOTR, FRONT };
