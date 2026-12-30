// 소리: 관중은 녹음, 배경음악은 뮤레카이고 나머지는 합성한다 (바탕: 쇼트트랙 audio.js)
import { clamp, rand } from './core.js';
// 관중은 실제 녹음이다(freesound CC0, 쇼트트랙에서 가져옴. 자르기는 ../shorttrack/tools/crowd.py). [시작, 길이] 초: 이어 도는 웅성거림, 큰 경기장 함성 둘, 체육관 함성
const CUT = { talk: [.5, 16], big: [[17.4, 4.6], [22.4, 4.6]], gym: [[27.4, 4.6]] }, pick = a => a[Math.random() * a.length | 0];
// 배경음악은 뮤레카(자르기는 tools/music.py). [돌아올 자리, 길이] 초로 이어 돈다. drumline 경기, plan 메뉴·작전판
const SONG = { drumline: [.5, 68.29857], plan: [.5, 76.73580] };
export class Snd {
  constructor() { this.on = false; this.vol = .8; this.mvol = .6; this.tune = {}; this.mood = 0; this.step = 0; this.next = 0; this.sw = 0; }
  /** 브라우저는 첫 손동작 뒤에야 소리를 허락한다 */
  unlock() {
    if (this.x) { this.x.resume?.(); return; } const X = window.AudioContext || window.webkitAudioContext; if (!X) return; const x = this.x = new X(); document.addEventListener('visibilitychange', () => document.hidden ? x.suspend() : x.resume()); // 다른 탭으로 가면 멈춘다
    this.out = x.createGain(); this.out.gain.value = this.vol; const cp = x.createDynamicsCompressor(); cp.threshold.value = -14; cp.ratio.value = 5; this.out.connect(cp).connect(x.destination); this.mus = x.createGain(); this.mus.gain.value = .32; this.mus.connect(this.out);
    const n = x.sampleRate * 2, b = this.nz = x.createBuffer(1, n, x.sampleRate), d = b.getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    const ir = x.createBuffer(2, x.sampleRate * 1.7, x.sampleRate); for (let c = 0; c < 2; c++) { const a = ir.getChannelData(c); for (let i = 0; i < a.length; i++) a[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / a.length, 3); } this.rev = x.createConvolver(); this.rev.buffer = ir; const rg = x.createGain(); rg.gain.value = .34; this.rev.connect(rg).connect(this.out);
    this.crowd = x.createGain(); this.crowd.gain.value = 0; this.crowd.connect(this.out); this.on = true;
    const get = (f, use) => fetch(new URL('../assets/' + f, import.meta.url)).then(r => r.ok ? r.arrayBuffer() : Promise.reject(r.status)).then(d => x.decodeAudioData(d)).then(use).catch(() => { }); // 못 받으면 그 소리 없이 간다
    get('crowd.mp3', b => this.people(b)); for (const k in SONG) get(k + '.mp3', b => this.song(k, b));
  }
  /** 웅성거림: 같은 녹음을 자리와 빠르기를 달리해 두 겹 */
  people(b) { const x = this.x, [t0, len] = CUT.talk; this.yay = b; for (const [rate, off, p] of [[1, 0, -.35], [.93, len / 2, .45]]) { const s = x.createBufferSource(); s.buffer = b; s.loop = true; s.loopStart = t0; s.loopEnd = t0 + len; s.playbackRate.value = rate; s.connect(this.pan(p)).connect(this.crowd); s.start(0, t0 + off); } }
  /** 배경음악 한 곡을 소리 없이 틀어 둔다. 크기와 먹먹함은 update 가 정한다 */
  song(k, b) { const x = this.x, s = x.createBufferSource(), lp = x.createBiquadFilter(), g = x.createGain(); s.buffer = b; s.loop = true; s.loopStart = SONG[k][0]; s.loopEnd = SONG[k][0] + SONG[k][1]; lp.type = 'lowpass'; lp.frequency.value = 19000; g.gain.value = 0; s.connect(lp).connect(g).connect(this.out); s.start(0, .1); this.tune[k] = { g: g.gain, f: lp.frequency }; }
  pan(p) { const x = this.x, o = x.createStereoPanner ? x.createStereoPanner() : x.createGain(); if (o.pan) o.pan.value = clamp(p, -1, 1); return o; }
  end(a, p, wet, to) { const x = this.x, pn = this.pan(p); a.connect(pn).connect(to || this.out); if (wet) { const w = x.createGain(); w.gain.value = wet; pn.connect(w).connect(this.rev); } }
  /** 잡음 한 방: 주파수 f0→f1, 길이 len, 크기 g */
  hiss(f0, f1, len, g, { p = 0, q = 1, t = 0, type = 'bandpass', at = .003, wet = 0, to } = {}) { if (!this.on) return; const x = this.x, T = x.currentTime + t, s = x.createBufferSource(); s.buffer = this.nz; const fl = x.createBiquadFilter(); fl.type = type; fl.Q.value = q; fl.frequency.setValueAtTime(f0, T); fl.frequency.exponentialRampToValueAtTime(f1, T + len); const a = x.createGain(); a.gain.setValueAtTime(0, T); a.gain.linearRampToValueAtTime(g, T + at); a.gain.exponentialRampToValueAtTime(.0004, T + len); s.connect(fl).connect(a); this.end(a, p, wet, to); s.start(T, Math.random() * 1.5, len + .05); }
  /** 음 하나 */
  tone(f0, f1, len, g, { p = 0, t = 0, type = 'sine', at = .004, wet = 0, to } = {}) { if (!this.on) return; const x = this.x, T = x.currentTime + t, o = x.createOscillator(); o.type = type; o.frequency.setValueAtTime(f0, T); o.frequency.exponentialRampToValueAtTime(Math.max(f1, 1), T + len); const a = x.createGain(); a.gain.setValueAtTime(0, T); a.gain.linearRampToValueAtTime(g, T + at); a.gain.exponentialRampToValueAtTime(.0004, T + len); o.connect(a); this.end(a, p, wet, to); o.start(T); o.stop(T + len + .05); }
  // ---- 공
  pass(k = 1, p = 0) { this.tone(230, 120, .11, .42 * k, { p, at: .001, wet: .25 }); this.hiss(900, 420, .06, .30 * k, { p, q: .8 }); }
  set(p = 0) { this.tone(420, 300, .06, .16, { p, at: .001, wet: .2 }); this.hiss(2400, 1500, .035, .12, { p, q: 1.2 }); }
  /** 강타: 세기 0~1. 손바닥 찰싹 + 공 울림 */
  spike(k = 1, p = 0) { this.hiss(3400, 900, .07, .5 + .7 * k, { p, q: .5, at: .0008, wet: .7 }); this.tone(330, 90, .16, .4 + .5 * k, { p, at: .001, wet: .5 }); this.tone(150, 58, .2, .5 * k, { p, at: .001 }); }
  block(p = 0) { this.tone(180, 62, .2, .9, { p, at: .001, wet: .6 }); this.hiss(1700, 500, .10, .7, { p, q: .6, wet: .6 }); }
  floor(v = 1, p = 0) { this.tone(135, 52, .2, clamp(.8 * v, .06, .95), { p, at: .001, wet: .5 }); this.hiss(700, 240, .08, clamp(.5 * v, .05, .6), { p, q: .7, wet: .3 }); }
  net(p = 0) { this.hiss(1100, 300, .26, .34, { p, q: .6, at: .01 }); }
  squeak(p = 0) { const f = rand(1900, 3100); this.tone(f, f * rand(.82, 1.25), rand(.05, .12), .035, { p, type: 'triangle', at: .01, wet: .5 }); this.hiss(f, f * 1.1, .08, .05, { p, q: 9, at: .01, wet: .4 }); }
  dive(p = 0) { this.tone(95, 42, .2, .6, { p, at: .003 }); this.hiss(1600, 500, .5, .22, { p, q: .7, at: .02 }); }
  // ---- 진행
  whistle(n = 1) { for (let i = 0; i < n; i++) { const t = i * .26, l = n > 1 ? .18 : .42; this.tone(2380, 2440, l, .07, { t, type: 'square', wet: .5 }); this.tone(2510, 2560, l, .05, { t, type: 'square', wet: .5 }); this.hiss(2450, 2450, l, .20, { t, q: 8, wet: .3 }); } }
  buzzer() { for (const f of [233, 294, 349]) this.tone(f, f, .9, .08, { type: 'sawtooth', at: .02, wet: .7 }); }
  good() { for (const [i, f] of [523, 659, 784].entries()) this.tone(f, f, .34, .10, { t: i * .07, type: 'triangle', wet: .6 }); }
  bad() { this.tone(294, 220, .34, .12, { type: 'triangle', wet: .4 }); }
  win() { for (const [i, f] of [392, 523, 659, 784, 1047].entries()) for (const m of [1, 1.5]) this.tone(f * m, f * m, .9, .07, { t: i * .13, type: 'triangle', wet: .8 }); }
  scan() { this.tone(660, 1320, .5, .08, { type: 'sine', wet: .4, at: .05 }); this.tone(990, 990, .08, .07, { t: .55, type: 'square' }); }
  stamp() { this.tone(110, 48, .26, .9, { at: .001, wet: .4 }); this.hiss(1500, 300, .1, .5, { q: .6 }); }
  // ---- 작전판: 마커가 긁히는 소리, 자석이 붙는 소리
  ui() { this.hiss(3600, 5200, .07, .10, { q: 5 }); }
  magnet() { this.tone(900, 420, .05, .20, { at: .001 }); this.hiss(2600, 1400, .03, .2, { q: 1 }); }
  no() { this.tone(170, 130, .14, .2, { type: 'triangle' }); }
  /** 함성 한 번. 상대 점수나 랠리 중 탄성(작은 k)은 체육관 함성, 우리 점수는 큰 경기장 함성 */
  cheer(k = 1) {
    this.sw = Math.max(this.sw, k); if (!this.on || !this.yay) return; const x = this.x, T = x.currentTime; if (T < (this.yt || 0) && k < this.yk + .2) return; this.yt = T + 1.2; this.yk = k; const s = x.createBufferSource(), g = x.createGain(); s.buffer = this.yay; s.playbackRate.value = rand(.96, 1.05); g.gain.value = k * k * .9; s.connect(g); this.end(g, 0, .4); s.start(T, ...pick(k > .6 ? CUT.big : CUT.gym));
  }
  /** 관중: exc 들뜬 정도. mute 면 멈춤. mood 0 랠리 중, 1 서브 전, 2 우리 득점 뒤, 3 승부처. 경기 곡은 랠리 중에 벽 너머처럼 물러났다가 사이사이에 열린다 */
  update(dt, exc = .2, mute = false) { if (!this.on) return; const T = this.x.currentTime, S = (p, v) => p.setTargetAtTime(v, T, .10); this.sw = Math.max(0, this.sw - dt * .42); const c = clamp(exc * .6 + this.sw * .75), m = mute ? .25 : 1; S(this.crowd.gain, m * (.05 + c * .30)); S(this.mus.gain, mute ? 0 : .32);
    const N = this.tune, o = this.mood, Q = (p, v) => p.setTargetAtTime(v, T, .35), v = this.mvol; if (N.plan) Q(N.plan.g, mute ? v * .55 : 0); if (N.drumline) { Q(N.drumline.g, mute ? 0 : v * [.26, .42, .62, .58][o]); Q(N.drumline.f, o ? 19000 : 900); } else this.drums(); /* 곡을 못 받으면 합성 북으로 */ }
  drums() {
    const x = this.x, m = this.mood, s = 60 / [100, 104, 126, 132][m] / 4; if (this.next < x.currentTime) this.next = x.currentTime + .05; if (!m) return; while (this.next < x.currentTime + .14) {
      const i = this.step++ % 32, t = this.next - x.currentTime, to = this.mus, b = i % 16, k = m === 1 ? [0, 4].includes(b) : [0, 3, 6, 10].includes(b), cl = m === 1 ? [8, 10, 12].includes(b) : [4, 12, 14].includes(b); if (k) { this.tone(112, 46, .28, .85, { t, to, at: .002 }); this.hiss(380, 140, .1, .4, { t, to }); } if (cl) for (let j = 0; j < 3; j++) this.hiss(rand(1300, 2100), 1100, .07, .30, { t: t + rand(0, .022), to, q: 1.1, p: rand(-.7, .7), wet: .25 }); if (m === 3 && b % 2) this.tone(196, 150, .09, .22, { t, to, at: .002 }); this.next += s;
    }
  }
  setVol(v) { this.vol = v; if (this.out) this.out.gain.setTargetAtTime(v, this.x.currentTime, .05); }
}
