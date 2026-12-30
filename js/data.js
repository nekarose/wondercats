// 팀, 선수, 장단점. 이름은 모두 지어낸 것이다. 얼굴은 face.js 가 만든다
import { faces } from './face.js';
export const ATTR = { atk: '공격', tec: '기술', blk: '블로킹', srv: '서브', rcv: '리시브', dig: '디그', set: '토스', spd: '스피드', sta: '체력', men: '정신력' };
export const ROLE = { S: '세터', OH: '아웃사이드', MB: '미들', OP: '아포짓', L: '리베로' };
export const COND = [{ n: '최악', k: .90 }, { n: '나쁨', k: .955 }, { n: '보통', k: 1 }, { n: '좋음', k: 1.035 }, { n: '최상', k: 1.07 }];
/** 장단점. g 1 장점, 0 단점. 실제 효과는 sim.js 가 열쇠말로 찾아 쓴다 */
export const TRAIT = {
  clutch: { g: 1, n: '승부처', d: '세트 막판에 능력이 오른다' }, power: { g: 1, n: '강타', d: '받아 내기 어려운 센 공을 때린다' }, cross: { g: 1, n: '대각 전문', d: '대각 공격이 정확하다' }, line: { g: 1, n: '직선 전문', d: '직선 공격이 정확하다' },
  tip: { g: 1, n: '페인트', d: '빈 앞자리에 살짝 넣는다' }, tool: { g: 1, n: '터치아웃', d: '블로커 손끝을 노려 밖으로 뺀다' }, wall: { g: 1, n: '철벽', d: '블로킹으로 바로 점수를 낸다' }, read: { g: 1, n: '읽는 눈', d: '토스를 보고 빨리 따라간다' },
  ace: { g: 1, n: '강서브', d: '서브가 세고 날카롭다' }, aim: { g: 1, n: '목적타', d: '노린 선수에게 정확히 넣는다' }, iron: { g: 1, n: '강철 체력', d: '쉽게 지치지 않는다' }, spark: { g: 1, n: '분위기', d: '점수를 내면 팀 흐름이 크게 오른다' },
  wide: { g: 1, n: '넓은 수비', d: '남보다 넓은 자리를 지킨다' }, calm: { g: 1, n: '침착', d: '흐름에 덜 흔들린다' }, tempo: { g: 1, n: '빠른 토스', d: '빠른 공격을 정확히 올린다' }, back: { g: 1, n: '후위 공격', d: '뒷줄에서도 위력이 그대로다' },
  float: { g: 1, n: '흔들리는 서브', d: '회전 없이 흔들리는 서브로 리시브를 무너뜨린다' },
  feint: { g: 1, n: '모션 페인트', d: '몸은 한쪽으로 기울이고 공은 반대로 올린다. 넘기는 척 올리고, 올리는 척 넘기기도 한다' },
  glass: { g: 0, n: '유리 멘탈', d: '연속으로 점수를 주면 흔들린다' }, serr: { g: 0, n: '서브 범실', d: '서브 실수가 잦다' }, weakr: { g: 0, n: '리시브 불안', d: '목적타를 받으면 무너진다' }, slow: { g: 0, n: '느린 발', d: '좌우 움직임이 느리다' },
  tired: { g: 0, n: '체력 부족', d: '긴 경기에서 빨리 지친다' }, nett: { g: 0, n: '네트 터치', d: '블로킹 때 네트를 자주 건드린다' }, backd: { g: 0, n: '후위 약점', d: '뒷줄 수비가 약하다' }, moody: { g: 0, n: '기복', d: '컨디션이 크게 오르내린다' },
  wild: { g: 0, n: '무리한 공격', d: '세게만 때리다 범실을 낸다' }, plain: { g: 0, n: '읽히는 토스', d: '상대 블로커가 먼저 따라붙는다' },
};
/** 서브 종류. 강한 서브는 점프 서브를 익힌 선수, 흔들리는 서브는 그 장점이 있는 선수만 넣는다 */
export const SERVE = { power: '강한 서브', wob: '흔들리는 서브', std: '플로터' };
export const serves = d => [d.sj && 'power', d.tr.includes('float') && 'wob'].filter(Boolean);
const A = Object.keys(ATTR);
/** 한눈에 보는 두 숫자: 공격력과 수비력. 수비력은 포지션이 맡은 일로 잰다 */
export const OFF = p => Math.round(p.atk * .6 + p.tec * .2 + p.srv * .2), DEF = p => Math.round(p.role === 'L' ? (p.rcv + p.dig) / 2 : p.role === 'MB' ? p.blk * .6 + p.dig * .2 + p.rcv * .2 : p.rcv * .4 + p.dig * .35 + p.blk * .25);
/** 공격형(+)과 수비형(-)으로 기울인다. 한쪽이 오르면 다른 쪽이 내려가 팀 전력은 비슷하다 */
const LEAN = { S: { atk: .6, blk: .8, dig: -.9, rcv: -.4 }, OH: { atk: 1, tec: .4, blk: .5, srv: .4, rcv: -1.2, dig: -1 }, MB: { atk: 1.1, tec: .5, blk: -.8, dig: -.6 }, OP: { atk: .7, tec: .2, blk: -.5, dig: -1, rcv: -1 }, L: { rcv: 1, dig: -1 } };
const lean = (p, v) => { for (const k in LEAN[p.role]) p[k] = Math.max(20, Math.min(96, Math.round(p[k] + LEAN[p.role][k] * v))); return p; };
/** 세터의 토스가 이만큼 오르면 모션 페인트를 익힌다. 읽히는 토스를 고치기 전에는 못 익힌다 */
export const learn = p => p.role === 'S' && p.set >= 86 && !p.tr.includes('feint') && !p.tr.includes('plain'), skilled = p => learn(p) ? { ...p, tr: [...p.tr, 'feint'] } : p;
/** 경기 중 성장: of 번 하는 동안(w 번마다) 성공률이 ok 이상이면 능력 k 가 1 오른다. 두 팀에 똑같이 적용한다 */
export const GROW = [
  { k: 'atk', of: s => s.atk, hit: s => s.kill, w: 8, ok: .5, t: (h, w) => `공격 ${w}번 중 ${h}번 성공` }, { k: 'rcv', of: s => s.rcv, hit: s => s.perf, w: 8, ok: .5, t: (h, w) => `리시브 ${w}번 중 ${h}번 정확` },
  { k: 'dig', of: s => s.dga, hit: s => s.dig, w: 6, ok: .66, t: (h, w) => `디그 ${w}번 중 ${h}번 성공` }, { k: 'blk', of: s => s.blk, hit: s => s.blk, w: 2, ok: 1, t: h => `블로킹 ${h}개` },
  { k: 'srv', of: s => s.srv, hit: s => s.srv - s.serr, w: 6, ok: 1, t: (h, w) => `서브 ${w}번 범실 없음` }, { k: 'tec', of: s => s.atk, hit: s => s.atk - s.err, w: 9, ok: 1, t: (h, w) => `공격 ${w}번 범실 없음` },
  { k: 'set', of: s => s.set, hit: s => s.ast, w: 15, ok: .4, t: (h, w) => `토스 ${w}번 중 ${h}번 득점` },
];
export const UPMAX = { match: 3, season: 8 };
/** 능력 10개를 ATTR 순서로 적는다. jmp 는 점프 높이(cm), sj 1 이면 점프 서브 */
const P = (n, num, role, h, jmp, a, tr, x = {}) => ({ n, num, role, h, jmp, ...Object.fromEntries(A.map((k, i) => [k, a[i]])), tr: tr.split(' ').filter(Boolean), sj: 0, look: {}, ...x });

/** 얼굴 틀에 넘기는 조건. root 1 은 이목구비가 서양 쪽 */
const WHITE = (hc, iris) => ({ skin: 'ea', tone: [1, 1, 1], hc, iris }), BROWN = { skin: 'la', tone: [1, 1, 1], hc: '#1d120c' }, DARK = { skin: 'af', tone: [1, 1, 1], hc: '#120c0a' };
const MINE = {
  id: 'wave', name: '아자 원더캣츠', short: '원더캣츠', city: '아자', c: { a: '#0f8f9c', b: '#0b2a4a', c: '#f4f7f2', l: '#f2a33a' }, v: 0, style: '벼랑 끝에서 다시 뭉친 팀. 고르게 잘한다',
  sq: [ //            공격 기술 블록 서브 리시 디그 토스 속도 체력 정신
    P('윤서하', 3, 'S', 176, 47, [48, 74, 58, 70, 52, 72, 82, 74, 76, 80], 'tempo calm float', { look: { skin: 'nal', hair: ['up', 'bun'], hc: '#17110e' } }),
    P('하도경', 10, 'OH', 181, 55, [83, 74, 62, 72, 64, 66, 48, 72, 70, 76], 'clutch cross tired', { sj: 1, look: { skin: 'byul', hair: ['up', 'hpony'], hc: '#2a1a12' } }),
    P('백가람', 14, 'MB', 187, 50, [74, 66, 80, 58, 40, 46, 44, 58, 72, 70], 'wall slow float', { look: { skin: 'garam', hair: ['bob'], hc: '#120e10' } }),
    P('이리나 벨코바', 17, 'OP', 191, 56, [87, 70, 70, 76, 34, 48, 42, 62, 74, 64], 'power back wild', { sj: 1, look: { ...WHITE('#a5713a', [.8, 1.7, 2.2]), hair: ['up', 'braid'] } }),
    P('문세아', 7, 'OH', 178, 49, [70, 78, 56, 68, 80, 76, 56, 74, 80, 78], 'tool aim float', { look: { skin: 'sol', hair: ['up', 'pony', 'side'], hc: '#3a2418' } }),
    P('지은결', 21, 'MB', 185, 51, [70, 64, 73, 66, 42, 50, 44, 66, 74, 66], 'read nett', { look: { skin: 'san', hair: ['pix', '', 'side'], hc: '#1b1720' } }),
    P('황나래', 5, 'L', 168, 42, [30, 60, 20, 40, 84, 86, 62, 84, 82, 80], 'wide spark', { look: { skin: 'nal', hair: ['up', 'tbun', 'full'], hc: '#33161a' } }),
    P('한채율', 1, 'S', 173, 45, [42, 68, 48, 64, 54, 68, 72, 76, 74, 62], 'plain', { look: { skin: 'dal', hair: ['up', 'pony', 'full'], hc: '#241610' } }),
    P('김하린', 9, 'OH', 180, 57, [77, 62, 58, 80, 50, 56, 40, 76, 72, 54], 'ace serr glass', { sj: 1, look: { skin: 'byul', hair: ['up', 'hpony', 'side'], hc: '#5a3820' } }),
    P('서지안', 12, 'OH', 176, 46, [60, 70, 50, 64, 76, 80, 54, 78, 84, 72], 'iron', { look: { skin: 'garam', hair: ['bob', '', 'side'], hc: '#2f2a28' } }),
    P('채하늘', 19, 'MB', 184, 48, [64, 60, 74, 54, 38, 44, 40, 62, 78, 64], 'wall backd', { look: { skin: 'sol', hair: ['up', 'bun', 'side'], hc: '#4a2c1a' } }),
    P('김리안', 8, 'OP', 183, 52, [75, 70, 64, 70, 48, 58, 44, 68, 76, 72], 'line moody float', { sj: 1, look: { skin: 'dal', hair: ['up', 'braid', 'full'], hc: '#1d1512' } }),
  ],
};

MINE.sq.forEach((p, i) => lean(p, [-2, 6, -5, 3, -5, 6, -3, 4, 6, -5, -4, 5][i]));
for (const p of MINE.sq) for (const k of A) if (p[k] > 50) p[k] += 2; // 상대와 엇비슷하게 (tools/test_tac.mjs 로 잰 값)

/** 원더캣츠의 사연. 모두 지어낸 이야기다. 시즌 경기에서 k 기록이 at 만큼 쌓일 때마다 한 대목이 열리고 up 을 얻는다. at[1] 을 채우면 단점을 떨치거나(out) 장점을 얻는다(add) */
export const TALE = [
  { s: '세 팀을 거치는 동안 한 번도 주전이 아니었다. 주장 완장도 이번이 처음이다.', k: 'set', n: '토스', at: [80, 300], up: 'set', e: ['토스가 흔들린 날, 혼자 남아 공을 올렸다. 공격수들이 하나둘 옆에 섰다.', '이제 공격수들은 공을 보지 않고 뛴다. 올라올 것을 아니까.'], add: 'clutch' },
  { s: '무릎 수술을 두 번 받았다. 딱 한 시즌만 더 뛰기로 했다.', k: 'kill', n: '공격 성공', at: [6, 20], up: 'sta', e: ['훈련장에 가장 먼저 와서 무릎부터 푼다. 어제보다 한 번 더 뛰었다.', '재활 일지의 마지막 장을 덮었다. 다음 시즌 이야기를 처음 꺼냈다.'], out: 'tired' },
  { s: '체육 교사다. 휴직은 일 년뿐이다.', k: 'blk', n: '블로킹', at: [3, 9], up: 'men', e: ['아이들이 보낸 편지가 라커에 붙었다. 「선생님, 숙제 할 테니까 꼭 이겨요.」', '관중석 한 줄이 통째로 제자들이다. 발이 가벼워졌다.'], out: 'slow' },
  { s: '스무 시간을 날아왔다. 할 줄 아는 한국말은 「괜찮아」 하나였다.', k: 'kill', n: '공격 성공', at: [15, 45], up: 'men', e: ['실수한 동료에게 먼저 다가가 말했다. 「괜찮아.」 모두 웃었다.', '새로 배운 말은 「천천히」다. 이제 힘을 뺄 줄도 안다.'], out: 'wild' },
  { s: '지명식에서 끝까지 이름이 불리지 않았다. 그날 입은 옷을 아직 버리지 못했다.', k: 'kill', n: '공격 성공', at: [8, 25], up: 'atk', e: ['경기장 안내 방송이 이름을 불렀다. 한 박자 늦게 손을 들었다.', '그 옷을 버렸다. 이제 관중이 먼저 이름을 부른다.'], add: 'clutch' },
  { s: '농구를 하다 열아홉에 배구를 시작했다. 네트가 아직 낯설다.', k: 'blk', n: '블로킹', at: [3, 9], up: 'blk', e: ['농구에서 배운 높이뛰기가 통했다. 벽이 한 뼘 높아졌다.', '네트 앞에서 멈추는 법을 익혔다. 이제 여기가 자기 자리다.'], out: 'nett' },
  { s: '실업팀이 문을 닫은 뒤 택배 일을 했다. 새벽마다 계단을 오르며 다리를 지켰다.', k: 'dig', n: '디그', at: [8, 25], up: 'dig', e: ['떨어지는 공을 보면 몸이 먼저 간다. 「상자보다 가볍잖아요.」', '같이 일하던 동료들이 응원하러 왔다. 다섯 세트도 거뜬하다.'], add: 'iron' },
  { s: '팀의 막내. 고등학교 졸업식 다음 날 입단했다.', k: 'set', n: '토스', at: [15, 60], up: 'set', e: ['주장이 쓰던 공책을 물려받았다. 상대 블로커 버릇이 빼곡하다.', '눈으로는 왼쪽을 보고 오른쪽으로 올렸다. 주장이 벤치에서 일어섰다.'], out: 'plain' },
  { s: '서브를 세 번 내리 놓친 영상이 아직도 돌아다닌다.', k: 'ace', n: '서브 에이스', at: [1, 3], up: 'srv', e: ['그 영상을 직접 틀어 놓고 연습했다. 네 번째 공이 들어갔다.', '새 영상이 올라왔다. 이번에는 내리 점수를 낸 영상이다.'], out: 'glass' },
  { s: '은퇴식까지 치렀다가 돌아왔다. 딸이 「엄마 뛰는 거 보고 싶어」라고 했다.', k: 'perf', n: '정확한 리시브', at: [5, 15], up: 'rcv', e: ['딸이 처음으로 경기장에 왔다. 첫 리시브가 세터 머리 위로 정확히 갔다.', '딸이 배구공을 사 달라고 했다. 이제 급할 것이 없다.'], add: 'calm' },
  { s: '동네 빵집 주인이다. 새벽 빵을 굽고 훈련장에 온다.', k: 'on', n: '출전 경기', at: [1, 4], up: 'spd', e: ['첫 출전 다음 날, 빵집 유리에 경기 사진이 붙었다.', '빵집 앞에 줄이 생겼다. 뒷줄 수비도 반죽처럼 끈질겨졌다.'], out: 'backd' },
  { s: '유망주로 불리다 잊혔다. 스물셋에 벌써 세 번째 팀이다.', k: 'pts', n: '득점', at: [5, 18], up: 'atk', e: ['처음으로 짐을 다 풀었다. 이번에는 오래 있을 생각이다.', '잘된 날도 안된 날도 같은 시간에 훈련장 불을 끈다.'], out: 'moody' },
];
/** 쌓인 기록 v 로 열린 대목 수 */
export const taleLv = (i, v) => TALE[i].at.filter(x => v >= x).length;

// ---------------------------------------------------------------- 상대 팀: 틀에 팀 색깔을 얹어 만든다
const BASE = { S: [46, 74, 57, 68, 53, 70, 80, 74, 77, 74], OH: [77, 73, 60, 70, 71, 71, 50, 74, 75, 72], MB: [72, 66, 77, 62, 41, 48, 43, 64, 75, 69], OP: [82, 72, 67, 74, 43, 54, 43, 67, 75, 71], L: [30, 60, 20, 40, 82, 83, 60, 82, 81, 76] };
const HT = { S: 175, OH: 180, MB: 186, OP: 186, L: 168 }, JP = { S: 46, OH: 53, MB: 50, OP: 54, L: 42 }, SLOT = ['S', 'OH', 'MB', 'OP', 'OH', 'MB', 'L', 'S', 'OH', 'OH', 'MB', 'OP'];
export const rng = s => () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
function squad(seed, names, nums, tune, traits, foreign, ov) {
  const r = rng(seed), r2 = rng(seed + 500); return names.map((n, i) => {
    const role = SLOT[i], b = BASE[role], sub = i > 6 ? -6 : 0, a = b.map((v, k) => Math.round(Math.max(20, Math.min(95, v + sub + (r() - .5) * 11 + (tune[A[k]] || 0) * (b[k] > 45 ? 1 : .3))))), f = i === 3;
    if (f) a[0] += 4; const v = (4 + r2() * 6) * ([0, 1, -1, .6, -1, 1, 0, 0, 1, -1, 0, 0][i] || (r2() < .5 ? 1 : -1)); return lean(P(n, nums[i], role, HT[role] + Math.round((r() - .5) * 6) + (tune.h || 0) + (f ? 3 : 0), JP[role] + Math.round((r() - .5) * 6), a, traits[i] || '', { sj: role === 'OP' || role === 'OH' && r() < (tune.sj ?? .4) ? 1 : 0, ...(r(), r(), r(), {}), look: f ? foreign : {}, ...(ov?.[i] || {}) }), v); // 난수 세 번은 0.2.0 의 능력치를 그대로 두려고 버린다
  });
}
const T = (id, name, short, city, style, c, v, tac, sq) => ({ id, name, short, city, style, c, v, tac, sq });
export const TEAMS = [MINE,
  T('griffin', '설악 그리핀스', '그리핀스', '설악', '높은 벽. 블로킹으로 흐름을 끊는다', { a: '#6b2fa0', b: '#22103a', c: '#f5f2ea', l: '#e9e4f2' }, 1, { mix: [2, 3, 2, 1, 1, 2], tempo: 1, srv: 1, blk: 0, def: 0 },
    squad(11, ['차유진', '민다온', '고은채', '카밀라 두아르테', '신라희', '표하은', '오단비', '구나연', '석주아', '길보라', '방시온', '피하율'], [2, 11, 16, 9, 6, 20, 4, 13, 8, 15, 18, 7], { blk: 9, h: 3, spd: -3, dig: -2 }, ['calm float', 'power weakr', 'wall read', 'line power', 'tool', 'wall slow float', 'wide', '', 'glass', 'iron float', 'nett', 'moody'], BROWN)),
  T('thunder', '한밭 썬더스', '썬더스', '한밭', '여섯 명이 모두 강하게 서브를 넣는다', { a: '#e3b008', b: '#20242c', c: '#ffffff', l: '#2b57c4' }, 2, { mix: [3, 1, 3, 2, 1, 0], tempo: 1, srv: 2, blk: 0, def: 0 },
    squad(23, ['명세린', '하늘별', '임도담', '요한나 린드', '곽지유', '손가을', '황미르', '전유나', '라온제', '탁예원', '반서윤', '진하람'], [5, 14, 3, 18, 10, 12, 1, 8, 17, 6, 21, 9], { srv: 11, sj: .95, rcv: -2, men: 3, atk: 1 }, ['plain', 'ace clutch', 'ace nett float', 'ace power', 'ace serr', 'read', 'calm', 'aim', 'serr', 'iron', '', 'wild'], WHITE('#c9a15e', [1, 2.6, 4.2]))),
  T('fire', '달구벌 파이어', '파이어', '달구벌', '에이스에게 공을 몰아 준다', { a: '#d6271c', b: '#1b1b1f', c: '#ffffff', l: '#f4f4f4' }, 0, { mix: [2, 1, 4, 3, 1, 0], tempo: 0, srv: 1, blk: 2, def: 1 },
    squad(37, ['안소율', '채가온', '봉다해', '아일라 오코로', '현지수', '심유빈', '금나루', '주하영', '엄서진', '편예나', '용다인', '간해솔'], [4, 9, 13, 11, 2, 17, 6, 20, 15, 5, 10, 16], { atk: 5, tec: -2, set: -3, sta: -3 }, ['plain', 'cross moody', 'wall float', 'power back clutch', 'weakr spark float', 'slow', 'wide', '', 'wild', 'iron', 'backd', 'tired'], DARK, { 3: { atk: 94, jmp: 62, sta: 84, h: 190, men: 80 } })),
  T('stars', '빛고을 스타즈', '스타즈', '빛고을', '빠른 토스와 속공. 블로커가 따라가지 못한다', { a: '#f0f2f5', b: '#1746a2', c: '#1746a2', l: '#ff8f1f' }, 1, { mix: [2, 3, 2, 2, 2, 2], tempo: 2, srv: 0, blk: 1, def: 0 },
    squad(41, ['우다경', '노을채', '설지호', '나디아 페트로바', '여하윤', '천새봄', '맹소희', '도윤슬', '편지원', '옥가연', '추아린', '감세인'], [1, 8, 15, 12, 7, 19, 3, 6, 11, 14, 17, 5], { set: 9, tec: 7, spd: 6, rcv: 3, atk: -1, h: -1 }, ['tempo calm float', 'tip', 'power read float', 'tool line', 'aim float', 'read', 'wide weakr', 'tempo', '', 'iron', 'nett', 'moody'], WHITE('#4a2c18', [1.2, 1.9, 1.5]))),
  T('oreum', '탐라 오름', '오름', '탐라', '떨어뜨리지 않는다. 긴 랠리에서 이긴다', { a: '#1f8a45', b: '#12301d', c: '#fff4d6', l: '#fff4d6' }, 2, { mix: [3, 2, 2, 2, 2, 1], tempo: 1, srv: 0, blk: 0, def: 2 },
    squad(53, ['부서영', '양이슬', '좌하랑', '마리솔 케사다', '문해든', '강우리', '고바다', '변세은', '현다원', '송이든', '한여울', '오름이'], [7, 1, 18, 10, 4, 14, 9, 16, 3, 12, 20, 2], { dig: 8, rcv: 6, spd: 4, sta: 8, atk: -7, blk: -6, h: -2 }, ['calm float', 'tool iron', 'read float', 'tip back', 'wide aim float', 'nett', 'wide spark calm', '', 'iron', 'iron', 'slow', 'glass'], BROWN)),
];
export const team = id => TEAMS.find(t => t.id === id);
for (const T of TEAMS) T.sq = T.sq.map(skilled);
TEAMS.forEach((T, t) => faces(t + 1, T.sq.map(p => p.look)).forEach((f, i) => T.sq[i].look = f));

// ---------------------------------------------------------------- 작전판
export const TAC = {
  mix: { n: '공격 배분', o: ['왼쪽', '속공', '오른쪽', '백어택', '시간차', '이동공격'] },
  tempo: { n: '토스 빠르기', o: ['높게', '보통', '빠르게'], d: ['블로커가 다 모이지만 실수가 적다', '균형을 잡는다', '블로커를 떼어 놓지만 세터 솜씨를 탄다'] },
  risk: { n: '공격 성향', o: ['안전하게', '보통', '과감하게'], d: ['범실이 줄고 위력도 준다', '균형을 잡는다', '강하게 때리고 범실도 는다'] },
  srv: { n: '서브', o: ['안전하게', '보통', '강하게'], d: ['범실이 거의 없지만 받기 쉽다', '균형을 잡는다', '에이스와 범실이 함께 는다'] },
  tgt: { n: '서브 목표', o: ['약한 선수', '빈 자리', '상대 에이스', '앞쪽 짧게'], d: ['리시브가 가장 약한 선수를 노린다', '두 선수 사이로 넣는다', '주 공격수에게 받게 해 공격을 늦춘다', '네트 앞에 떨어뜨려 속공을 막는다. 강한 서브로는 못 넣는다'] },
  blk: { n: '블로킹', o: ['보고 뜨기', '속공 견제', '양쪽 견제', '세 명 벽'], d: ['토스를 보고 따라간다', '가운데를 먼저 막고 양쪽은 한 명', '양쪽에 두 명씩, 속공은 비운다', '높은 토스에는 셋이 다 뜬다. 뒤가 빈다'] },
  def: { n: '수비 자리', o: ['대각 지키기', '직선 지키기', '앞자리 지키기', '뒤로 깊게'], d: ['대각 강타에 강하다', '직선 강타에 강하다', '페인트와 짧은 공에 강하다', '길게 때리는 공에 강하고 앞은 빈다'] },
  rcv: { n: '리시브 대형', o: ['세 명', '네 명', '두 명'], d: ['리베로와 아웃사이드 둘이 받는다', '아포짓도 받는다. 든든하지만 오른쪽 공격이 느려진다', '리베로와 한 명만 받고 나머지는 공격을 준비한다'] },
};
export const TAC0 = { mix: [3, 2, 3, 2, 1, 1], tempo: 1, risk: 1, srv: 1, tgt: 0, blk: 0, def: 0, rcv: 0 };
/** 시합 전에 정해 두는 자동 교체 계획. who 는 들어갈 선수 번호(명단 순서) */
export const PLAN0 = { tired: { on: 1, at: 45 }, pinch: { on: 0, at: 20, who: 8 }, wall: { on: 0, at: 20, who: 10 }, slump: { on: 0 }, dsw: { on: 0, at: 15 }, blitz: { on: 0, at: 15 } };
/** 묶음 교체 */
export const PACK = {
  atk: { n: '전위 총공격', d: '앞줄로 온 수비형 선수와 세터를 벤치 공격수로 바꾼다. 뒷줄로 가면 원래 선수가 돌아온다' },
  dsw: { n: '더블 스위치', d: '세터가 앞줄일 때 세터와 아포짓을 함께 바꿔 앞줄 공격수를 셋으로 늘린다. 새 세터가 앞줄에 오면 되돌린다' },
  front: { n: '전위 전체 교체', d: '앞줄을 벤치의 높은 선수들로 바꾼다' }, back: { n: '후위 전체 교체', d: '뒷줄을 벤치의 수비 좋은 선수들로 바꾼다' },
  pin: { n: '원포인트 서버', d: '지금 서브할 선수 대신 서브가 가장 좋은 벤치 선수를 넣는다. 서브권을 잃으면 되돌린다' }, wal: { n: '원포인트 블로커', d: '앞줄에서 가장 낮은 벽을 높인다. 뒷줄로 가면 되돌린다' },
  home: { n: '선발 복귀', d: '나간 선발을 모두 제자리로 부른다' },
};
/** 작전타임 지시 */
export const ORDER = {
  rest: { n: '숨 고르기', d: '체력을 되찾고 상대 흐름을 끊는다' }, fire: { n: '기운 북돋기', d: '우리 흐름을 크게 올린다' }, wall: { n: '수비부터 단단히', d: '다음 6점 동안 리시브·디그·블로킹이 오른다' }, hit: { n: '과감하게 때려', d: '다음 6점 동안 공격이 오른다' }, focus: { n: '범실만 줄이자', d: '다음 6점 동안 실수가 준다' },
};
