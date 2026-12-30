import { THREE, V3, Q4, M4, v3, clamp, lerp, DirectSkeleton } from './core.js';
const X = v3(), Y = v3(), Z = v3(), M = new M4(), q0 = new Q4(), q1 = new Q4(), a0 = v3(), a1 = v3(), a2 = v3(), a3 = v3();
/** quaternion whose local Y -> d and local Z ~> e */
export function basisYZ(d, e, out) { Y.copy(d).normalize(); X.crossVectors(Y, e).normalize(); if (X.lengthSq() < .5) X.set(1, 0, 0); Z.crossVectors(X, Y).normalize(); M.makeBasis(X, Y, Z); return out.setFromRotationMatrix(M); }
export const euler = (yaw, pitch, roll, out) => out.setFromEuler(E.set(pitch, yaw, roll, 'YXZ')); const E = new THREE.Euler();
export class Rig {
  constructor(meta, scale) {
    this.s = scale; this.names = meta.bones; this.i = {}; meta.bones.forEach((b, i) => this.i[b] = i); this.n = meta.bones.length; this.par = meta.bones.map(b => meta.parent[b] ? this.i[meta.parent[b]] : -1);
    this.rest = meta.bones.map(b => meta.joints[b] ? v3(...meta.joints[b]) : v3()); this.pos = meta.bones.map(() => v3()); this.q = meta.bones.map(() => new Q4()); this.sk = new DirectSkeleton(this.n); this.meta = meta;
  }
  /** joint position from its parent's transform */
  follow(b, out = this.pos[b]) { const p = this.par[b]; return out.subVectors(this.rest[b], this.rest[p]).multiplyScalar(this.s).applyQuaternion(this.q[p]).add(this.pos[p]); }
  at(b, restPoint, out) { return out.subVectors(restPoint, this.rest[b]).multiplyScalar(this.s).applyQuaternion(this.q[b]).add(this.pos[b]); }
  flush() {
    const m = this.sk.boneMatrices, s = this.s; for (let i = 0; i < this.n; i++) {
      const q = this.q[i], p = this.pos[i], r = this.rest[i], o = i * 16; const x2 = q.x + q.x, y2 = q.y + q.y, z2 = q.z + q.z, xx = q.x * x2, xy = q.x * y2, xz = q.x * z2, yy = q.y * y2, yz = q.y * z2, zz = q.z * z2, wx = q.w * x2, wy = q.w * y2, wz = q.w * z2;
      const a = (1 - yy - zz) * s, b = (xy + wz) * s, c = (xz - wy) * s, d = (xy - wz) * s, e = (1 - xx - zz) * s, f = (yz + wx) * s, g = (xz + wy) * s, h = (yz - wx) * s, k = (1 - xx - yy) * s;
      m[o] = a; m[o + 1] = b; m[o + 2] = c; m[o + 3] = 0; m[o + 4] = d; m[o + 5] = e; m[o + 6] = f; m[o + 7] = 0; m[o + 8] = g; m[o + 9] = h; m[o + 10] = k; m[o + 11] = 0;
      m[o + 12] = p.x - (a * r.x + d * r.y + g * r.z); m[o + 13] = p.y - (b * r.x + e * r.y + h * r.z); m[o + 14] = p.z - (c * r.x + f * r.y + k * r.z); m[o + 15] = 1;
    } this.sk.flush();
  }
  /** two-bone IK. a,b,c = bone indices (root, mid, end). target = world pos of end joint, pole = world dir */
  ik(a, b, c, target, pole, restPole) {
    const A = this.pos[a], l1 = this.rest[a].distanceTo(this.rest[b]) * this.s, l2 = this.rest[b].distanceTo(this.rest[c]) * this.s; const d = a0.subVectors(target, A); let L = d.length(); if (L < 1e-4) { d.set(0, -1e-3, 0); L = 1e-3; } const mx = (l1 + l2) * .995, ds = mx * .05; if (L > mx - ds) { const n = mx - ds * Math.exp(-(L - mx + ds) / ds); d.multiplyScalar(n / L); L = n; target.copy(A).add(d); } /* 다 펴지기 직전부터 부드럽게 잡아 무릎·팔꿈치가 튀지 않는다 */
    d.divideScalar(L); const ca = clamp((l1 * l1 + L * L - l2 * l2) / (2 * l1 * L), -1, 1), sa = Math.sqrt(1 - ca * ca); const p = a1.copy(pole).addScaledVector(d, -pole.dot(d)); if (p.lengthSq() < 1e-6) p.set(0, 0, 1); p.normalize();
    this.pos[b].copy(A).addScaledVector(d, ca * l1).addScaledVector(p, sa * l1); this.pos[c].copy(target); const n = a2.crossVectors(d, p).normalize();
    this.aim(a, b, n, restPole, c); this.aim(b, c, n, restPole, c, a);
  }
  aim(i, j, n, restPole, end, root = i) { // orient bone i so that rest(i->j) -> pos(i->j), bend normal rest -> n
    const r = a3.subVectors(this.rest[end], this.rest[root]).normalize(); const n0 = r.cross(restPole).normalize(); const d0 = X0.subVectors(this.rest[j], this.rest[i]); n0.addScaledVector(d0, -n0.dot(d0) / d0.lengthSq()); basisYZ(d0, n0, q0); const d1 = X1.subVectors(this.pos[j], this.pos[i]); basisYZ(d1, n, q1); this.q[i].copy(q1).multiply(q0.invert());
  }
}
const X0 = v3(), X1 = v3();
/** 기준 방향 d0 에서 p0 를 보던 팔꿈치(무릎)를, 팔이 d 로 갔을 때 비틀림 없이 옮긴 방향. d = -d0 말고는 어디서도 끊기지 않는다 */
export const carry = (d0, p0, d, out) => out.copy(p0).applyQuaternion(q0.setFromUnitVectors(d0, d));
/** swing-twist: twist of q about axis */
export function twist(q, ax, out) { const d = q.x * ax.x + q.y * ax.y + q.z * ax.z; out.set(ax.x * d, ax.y * d, ax.z * d, q.w); const l = Math.hypot(out.x, out.y, out.z, out.w); if (l < 1e-6) return out.identity(); return out.set(out.x / l, out.y / l, out.z / l, out.w / l); }

