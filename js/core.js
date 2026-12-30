import * as THREE from '../vendor/three.module.min.js';
export { THREE };
export const V3 = THREE.Vector3, Q4 = THREE.Quaternion, M4 = THREE.Matrix4;
export const v3 = (x = 0, y = 0, z = 0) => new V3(x, y, z);
export const clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x;
export const lerp = (a, b, t) => a + (b - a) * t;
export const sstep = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); };
export const damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt));
export const wrap = a => { a = (a + Math.PI) % (2 * Math.PI); return a < 0 ? a + Math.PI : a - Math.PI; };
export const rand = (a = 1, b) => b === undefined ? Math.random() * a : a + Math.random() * (b - a);
export const pick = a => a[Math.random() * a.length | 0];
export const DEG = Math.PI / 180;

/** .znk: 'ZNK1' | u32 header length | JSON | binary */
export async function loadZnk(url, onProgress, lite = false) {
  let buf = await fetchBin(url, onProgress);
  if (url.endsWith('.txt')) { const s = atob(new TextDecoder('latin1').decode(buf)), o = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) o[i] = s.charCodeAt(i); buf = o.buffer; } // base64 copy for hosts that only pass on text and images
  const dv = new DataView(buf), n = dv.getUint32(4, true);
  const h = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 8, n)));
  const base = 8 + n, T = { f4: Float32Array, u1: Uint8Array, i1: Int8Array, u2: Uint16Array, i2: Int16Array, u4: Uint32Array };
  const out = {};
  for (const [name, m] of Object.entries(h.meshes)) {
    const g = new THREE.BufferGeometry(), q = h.meta.q[name];
    for (const [k, a] of Object.entries(m)) {
      const arr = new T[a.t](buf, base + a.o, a.n);
      if (k === 'position') {
        const p = new Float32Array(arr.length);
        for (let i = 0; i < p.length; i++) p[i] = q.lo[i % 3] + arr[i] / 65535 * q.s;
        g.setAttribute('position', new THREE.BufferAttribute(p, 3));
      } else if (k === 'index') g.setIndex(new THREE.BufferAttribute(arr, 1)); else if (k === 'lod') g.userData.lod = new THREE.BufferAttribute(arr, 1);
      else g.setAttribute(k, new THREE.BufferAttribute(arr, a.s, !!a.z));
    }
    out[name] = g;
  }
  return { geo: out, meta: h.meta };
}
export async function fetchBin(url, onProgress) {
  const r = await fetch(url); if (!r.ok) throw new Error(url + ' ' + r.status);
  if (!r.body || !r.body.getReader) { const b = await r.arrayBuffer(); onProgress && onProgress(b.byteLength); return b; }
  const rd = r.body.getReader(), parts = []; let n = 0;
  for (;;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); n += value.length; onProgress && onProgress(value.length); }
  const o = new Uint8Array(n); let p = 0; for (const c of parts) { o.set(c, p); p += c.length; } return o.buffer;
}
export async function loadTex(url, { srgb = false, repeat = true, aniso = 4, mip = true } = {}, onProgress) {
  const b = await fetchBin(url, onProgress);
  const img = await createImageBitmap(new Blob([b], { type: 'image/webp' }), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
  const t = new THREE.Texture(img); t.flipY = false; if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = aniso; t.generateMipmaps = mip; t.minFilter = mip ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter; t.needsUpdate = true; return t;
}
/** Skeleton whose bone matrices are written directly in world space. */
export class DirectSkeleton extends THREE.Skeleton {
  constructor(n) { super(Array.from({ length: n }, () => new THREE.Bone())); this.computeBoneTexture(); }
  update() { }
  flush() { this.boneTexture.needsUpdate = true; }
}
/** 세터 허리: 0 바로 선 자세(왼쪽), 1 뒤로 휜 자세(오른쪽). 가운데와 티를 안 내는 세터는 그 사이다. 공을 놓는 순간에야 진짜 쪽으로 풀린다 */
const ARCH = { L: 0, M: .4, R: 1 };
export const arch = (a, t) => { const l = a?.lean; return l ? lerp(ARCH[l.z] ?? .55, ARCH[l.real] ?? .55, sstep(a.tc - .08, a.tc + .05, t)) * sstep(l.at, l.at + .28, t) * (1 - sstep(a.tc + .08, a.tc + .38, t)) : 0; };
