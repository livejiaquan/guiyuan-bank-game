// 場景建構工具：同材質的靜態零件合併成一個 mesh（draw call 才不會失控）、碰撞盒登記、常用小工具。
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export class Builder {
  constructor(root) {
    this.root = root;
    this.batches = new Map(); // material -> geometries（會投影）
    this.flat = new Map(); // material -> geometries（不投影）
    this.colliders = []; // 玩家 XZ 碰撞盒 {minX,maxX,minZ,maxZ}
    this.shadows = []; // 要在地板上烘陰影的腳印：碰撞盒，或圓 {x,z,r}
  }
  add(geo, mat, x, y, z, { rx = 0, ry = 0, rz = 0, s = null, batch = true, shadow = true } = {}) {
    if (!batch) {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x, y, z); m.rotation.set(rx, ry, rz);
      if (s) m.scale.set(...s);
      m.castShadow = shadow; m.receiveShadow = true;
      this.root.add(m);
      return m;
    }
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    const mtx = new THREE.Matrix4().compose(
      new THREE.Vector3(x, y, z),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)),
      s ? new THREE.Vector3(...s) : new THREE.Vector3(1, 1, 1),
    );
    g.applyMatrix4(mtx);
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    // 會投影的和不會投影的分開合併：天花板上的小東西、標示牌不用進陰影那一輪
    const key = shadow ? this.batches : this.flat;
    if (!key.has(mat)) key.set(mat, []);
    key.get(mat).push(g);
    return null;
  }
  box(w, h, d, x, y, z, mat, o = {}) { return this.add(new THREE.BoxGeometry(w, h, d), mat, x, y, z, o); }
  rbox(w, h, d, r, x, y, z, mat, o = {}) { return this.add(new RoundedBoxGeometry(w, h, d, 2, r), mat, x, y, z, o); }
  cyl(rt, rb, h, x, y, z, mat, o = {}, seg = 24) { return this.add(new THREE.CylinderGeometry(rt, rb, h, seg), mat, x, y, z, o); }
  plane(w, h, x, y, z, mat, o = {}) { return this.add(new THREE.PlaneGeometry(w, h), mat, x, y, z, { shadow: false, ...o }); }
  solid(minX, maxX, minZ, maxZ, { shadow = true } = {}) {
    const c = { minX, maxX, minZ, maxZ };
    this.colliders.push(c);
    if (shadow) this.shadows.push(c);
    return c;
  }
  // 不擋路、但在地板上要有影子的東西（k 是深淺）
  blob(x, z, r, k = 1) { this.shadows.push({ x, z, r, k }); }
  shade(minX, maxX, minZ, maxZ, k = 1) { this.shadows.push({ minX, maxX, minZ, maxZ, k }); }
  finish() {
    for (const [batches, shadow] of [[this.batches, true], [this.flat, false]]) {
      for (const [mat, geos] of batches) {
        const m = new THREE.Mesh(mergeGeometries(geos, false), mat);
        m.castShadow = shadow && !mat.transparent; m.receiveShadow = true;
        m.matrixAutoUpdate = false;
        this.root.add(m);
        geos.forEach((g) => g.dispose());
      }
      batches.clear();
    }
  }
}

export const std = (color, roughness = 0.7, metalness = 0, extra = {}) =>
  new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extra });

export function signMesh(tex, w, h, { emissive = 0, transparent = false } = {}) {
  const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.5, transparent, emissive: emissive ? 0xffffff : 0, emissiveMap: emissive ? tex : null, emissiveIntensity: emissive });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
  return m;
}

export function atlasPlane(w, h, [u0, v0, u1, v1]) {
  const plane = new THREE.PlaneGeometry(w, h);
  const uv = plane.attributes.uv;
  for (let i = 0; i < uv.count; i++) {
    uv.setXY(i, uv.getX(i) ? u1 : u0, uv.getY(i) ? v1 : v0);
  }
  return plane;
}

export function rod(B, mat, from, to, radius) {
  const a = new THREE.Vector3(...from), b = new THREE.Vector3(...to);
  const delta = b.clone().sub(a);
  const rotation = new THREE.Euler().setFromQuaternion(
    new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), delta.clone().normalize()),
  );
  const center = a.lerp(b, 0.5);
  B.cyl(radius, radius, delta.length(), center.x, center.y, center.z, mat,
    { rx: rotation.x, ry: rotation.y, rz: rotation.z }, 8);
}

// 整塊幾何塗成一個顏色（頂點色）：很多小零件要合成一個 mesh、共用一個材質時用
export function tint(g, hex) {
  const c = new THREE.Color(hex), n = g.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return g;
}
