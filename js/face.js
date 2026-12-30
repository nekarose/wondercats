// 얼굴 만들기: 부위별 유형을 하나씩 뽑아 겹치고 조금 흔든다. 방법은 docs/얼굴_만들기.md
// 축 18개는 tools/build_player.py 의 AX 가 만든다. 값 ±1 이 자연스러운 끝이고 순서는 AXIS 와 같아야 한다 (tools/test_face.mjs 가 본다)
export const AXIS = ['jaw', 'chinL', 'cheek', 'bone', 'oval', 'noseW', 'noseB', 'noseL', 'eyeS', 'eyeT', 'eyeO', 'eyeG', 'lip', 'mouthW', 'smile', 'browA', 'browH', 'root'];
/** 알아보는 데 드는 몫. 눈·입은 몇 mm 안 움직여도 사람이 달라 보인다 */
const SEE = [1.3, 1.1, 1.1, .8, .9, 1, .8, .8, 1.2, 1.2, 1.1, 1, .9, 1, .8, .7, .7, .6];
/** 유형 값 1 이 실제 축에서 갖는 세기와, 모두에게 깔리는 바탕. 볼·턱·광대는 조금만 넘쳐도 우스꽝스러워 줄였고, 눈썹 바탕을 올려 화난 인상을 없앴다 */
const AMP = [.25, .4, .22, .2, .4, .45, .4, .4, .6, .6, .45, .6, .55, .5, .45, .35, .45, .3], MID = [0, 0, 0, 0, 0, 0, 0, 0, .1, 0, .1, 0, 0, 0, .15, .1, 0, 0];
/** 바탕 얼굴 9명: 지어낸 사람. 여기 축대로 회색 머리를 빚어(tools/heads.py) 그 위에 실사 피부를 그려 받는다(assets/skin_<이름>.webp). 앞 여섯은 한국, 뒤 셋은 외국 선수용 */
export const WHO = {
  sol: {},
  dal: { cheek: .6, jaw: .15, chinL: -.6, noseL: -.4, noseB: -.3, eyeS: .4, eyeO: .4 },
  byul: { chinL: .6, oval: .6, eyeT: .5, eyeO: -.3, noseB: .4, noseL: .4 },
  san: { jaw: .8, bone: .2, mouthW: .7, lip: .4, browH: -.4, noseW: .3 },
  nal: { bone: .9, cheek: -.6, eyeO: -.5, eyeS: -.3, eyeG: .4, lip: -.4 },
  garam: { jaw: -.6, bone: .3, cheek: -.35, eyeT: -.6, noseB: .4, smile: .4 },
  ea: { root: .85, noseB: .55, noseW: -.5, eyeO: .3, oval: .4, jaw: .2 },
  la: { root: .8, lip: .6, eyeS: .3, mouthW: .4, cheek: .15 },
  af: { root: .7, noseW: 1, noseB: -.4, lip: 1, bone: .4, browH: .2 },
};
const KR = Object.keys(WHO).slice(0, 6);
export const PART = {
  얼굴형: { 달걀형: { oval: .7, cheek: -.2 }, 둥근형: { cheek: .95, jaw: .25, chinL: -.8, oval: -.3 }, 긴형: { chinL: .9, noseL: .4, cheek: -.4, oval: .4 }, 각진형: { jaw: 1, bone: .2, chinL: .1, oval: -.4 }, 하트형: { jaw: -.9, bone: .5, cheek: .2, chinL: .2 }, 광대형: { bone: 1, cheek: -.8, jaw: .1 } },
  눈: { 보통눈: {}, 큰눈: { eyeS: 1, eyeO: .8, eyeT: -.2 }, 고양이눈: { eyeT: 1, eyeO: -.1, eyeS: .4 }, 가는눈: { eyeO: -.9, eyeS: -.6, eyeT: .3 }, 처진눈: { eyeT: -1, eyeO: .3, eyeS: .2 } },
  미간: { 보통: {}, 좁은: { eyeG: -.8 }, 넓은: { eyeG: .8 } },
  코: { 보통코: {}, 작은코: { noseW: -.6, noseB: -.5, noseL: -.7 }, 오똑한코: { noseB: 1, noseW: -.6 }, 넓은코: { noseW: .9, noseB: -.3 }, 긴코: { noseL: .9, noseB: .4 } },
  입: { 보통입: {}, 도톰한입: { lip: 1, mouthW: -.5 }, 큰입: { mouthW: .9, lip: .2 }, 얇은입: { lip: -.9, mouthW: .1 }, 웃는입: { smile: 1, mouthW: .3 }, 다문입: { smile: -.7, mouthW: -.3 } },
  눈썹: { 일자눈썹: { browA: -.7 }, 올린눈썹: { browA: .8, browH: .2 }, 높은눈썹: { browH: .8 }, 낮은눈썹: { browH: -.6 } },
};
/** 머리 모양: [바탕, 묶음, 앞머리]. 한 팀 12명이 서로 다른 것을 나눠 갖는다 */
export const HAIR = [['up', 'pony'], ['up', 'pony', 'side'], ['up', 'pony', 'full'], ['up', 'hpony'], ['up', 'hpony', 'side'], ['up', 'braid'], ['up', 'braid', 'full'], ['up', 'bun'], ['up', 'bun', 'side'], ['up', 'tbun'], ['up', 'tbun', 'full'], ['bob'], ['bob', '', 'full'], ['bob', '', 'side'], ['pix'], ['pix', '', 'side']];
const HC = ['#17110e', '#120e10', '#1d1512', '#2a1a12', '#3a2418', '#4a2c1a', '#33161a', '#2f2a28', '#5a3820', '#1b1720', '#241610', '#6b4426'];
const TONE = [[1, 1, 1], [1.05, 1.0, .97], [.96, .92, .88], [.90, .85, .79], [1.02, .95, .90], [.86, .79, .72]];
const LIP = [[.72, .30, .28], [.66, .25, .27], [.78, .38, .32], [.60, .28, .26], [.74, .30, .36]];
const rnd = s => () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const pick = (r, a) => a[r() * a.length | 0], shuf = (r, a) => a.map(x => [r(), x]).sort((p, q) => p[0] - q[0]).map(x => x[1]);
/** 씨앗 하나로 얼굴 하나. 같은 씨앗은 늘 같은 얼굴이다 */
export function face(seed, o = {}) {
  const r = rnd(seed * 7919 + 13), w = Object.fromEntries(AXIS.map(a => [a, 0])), kind = {};
  for (const p in PART) { const k = kind[p] = pick(r, Object.keys(PART[p])), g = .8 + r() * .3; for (const a in PART[p][k]) w[a] += PART[p][k][a] * g; }
  for (const a of AXIS) w[a] = Math.max(-1, Math.min(1, w[a] + (r() - .5) * .4)); w.root = (r() - .5) * .5; const skin = o.skin || pick(r, KR), H = WHO[skin];
  const t = pick(r, TONE), j = 1 + (r() - .5) * .05, paint = r();
  return { seed, kind, skin, w: AXIS.map((a, i) => +(MID[i] + (H[a] || 0) * .6 + w[a] * AMP[i]).toFixed(3)), tone: (o.tone || t).map(x => x * j), hair: o.hair || pick(r, HAIR), hc: o.hc || pick(r, HC), iris: o.iris || [1, 1, 1], lip: [...pick(r, LIP), .04 + paint * .30], blush: r() * .30, shade: r() < .4 ? .15 + r() * .25 : 0, fr: r() < .16 ? .5 + r() * .5 : 0, mole: r() < .35 ? [(r() < .5 ? -1 : 1) * (.012 + r() * .034), -.075 + r() * .062] : null };
}
/** 두 얼굴이 얼마나 다른가. 1 쯤이면 나란히 놓고 바로 구별된다 */
export const gap = (a, b) => Math.sqrt(a.w.reduce((s, x, i) => s + ((x - b.w[i]) / AMP[i] * SEE[i]) ** 2, a.skin === b.skin ? 0 : 1.5)) / 1.6;
/** 한 팀의 얼굴: 한 명씩 뽑되 후보 40개 가운데 앞서 뽑은 얼굴들과 가장 다른 것을 고른다 */
export function faces(seed, list) {
  const r = rnd(seed), H = shuf(r, HAIR), C = shuf(r, HC), K = shuf(r, KR), out = [];
  list.forEach((o, i) => { let best, bd = -1; for (let k = 0; k < 40; k++) { const f = face(seed * 1000 + i * 50 + k, { skin: K[i % 6], ...o, hair: o.hair || H[i % H.length], hc: o.hc || C[i % C.length] }), d = Math.min(9, ...out.map(q => gap(f, q))); if (d > bd) { bd = d; best = f; } } out.push(best); });
  return out;
}
