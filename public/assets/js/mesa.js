// «La Mesa» — процедурный стол Three.js r170: штора, стол с бумажной скатертью, 7 частей → 7 выносок.
// mode 'scroll' (главная): поза = чистая функция прогресса секции (?p=0.5 — стоп-кадр). mode 'idle' (карта): стол медленно вращается, части поднимаются под курсором.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

const CE = window.CE || {};
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const ss = x => { x = clamp(x); return x * x * (3 - 2 * x); };
const span = (p, a, b) => ss((p - a) / (b - a));
const V = (x, y, z) => new THREE.Vector3(x, y, z);
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

/* ── canvas-текстуры ── */
function tex(w, h, paint, repeat) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); paint(x, w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...repeat); }
  return t;
}
const noise = (x, w, h, n, a, col) => { for (let i = 0; i < n; i++) { x.fillStyle = col(); x.globalAlpha = a * rnd(); x.fillRect(rnd() * w, rnd() * h, 1 + rnd() * 2, 1 + rnd() * 2); } x.globalAlpha = 1; };
const woodTex = () => tex(512, 512, (x, w, h) => {
  x.fillStyle = '#7a4a2a'; x.fillRect(0, 0, w, h);
  for (let i = 0; i < 140; i++) { x.strokeStyle = rnd() > .5 ? 'rgba(60,32,16,.35)' : 'rgba(150,96,56,.25)'; x.lineWidth = 1 + rnd() * 3; x.beginPath(); const y = rnd() * h; x.moveTo(0, y); for (let k = 0; k <= 8; k++) x.lineTo(k * w / 8, y + Math.sin(k + y) * 6 * rnd()); x.stroke(); }
  noise(x, w, h, 3000, .25, () => '#3a2010');
});
const paperTex = () => tex(1024, 640, (x, w, h) => {
  x.fillStyle = '#f7f2e8'; x.fillRect(0, 0, w, h); noise(x, w, h, 9000, .12, () => rnd() > .5 ? '#c9bba3' : '#ffffff');
  x.strokeStyle = 'rgba(120,100,80,.14)'; x.lineWidth = 2; [w / 3, 2 * w / 3].forEach(X => { x.beginPath(); x.moveTo(X, 0); x.lineTo(X, h); x.stroke(); }); x.beginPath(); x.moveTo(0, h / 2); x.lineTo(w, h / 2); x.stroke();
  x.fillStyle = 'rgba(142,27,44,.06)'; for (let i = 0; i < 5; i++) { x.beginPath(); x.arc(rnd() * w, rnd() * h, 20 + rnd() * 30, 0, 7); x.fill(); }
});
const clothTex = () => tex(512, 512, (x, w, h) => {
  x.fillStyle = '#efe8db'; x.fillRect(0, 0, w, h);
  for (let i = 0; i < w; i += 3) { x.fillStyle = `rgba(150,130,105,${.05 + rnd() * .06})`; x.fillRect(i, 0, 1, h); x.fillRect(0, i, w, 1); }
  noise(x, w, h, 6000, .1, () => rnd() > .5 ? '#bfae94' : '#ffffff');
  x.strokeStyle = 'rgba(142,27,44,.55)'; x.lineWidth = 4; x.strokeRect(18, 18, w - 36, h - 36); x.lineWidth = 1.5; x.strokeRect(28, 28, w - 56, h - 56);
});
const terraTex = () => tex(256, 256, (x, w, h) => { x.fillStyle = '#b0532c'; x.fillRect(0, 0, w, h); noise(x, w, h, 4000, .3, () => rnd() > .5 ? '#7c3517' : '#d07a4a'); });
const tileTex = () => tex(512, 512, (x, w, h) => {
  const n = 4, s = w / n; for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const v = 0.85 + rnd() * 0.25; x.fillStyle = `rgb(${165 * v | 0},${78 * v | 0},${44 * v | 0})`; x.fillRect(i * s, j * s, s, s); }
  x.strokeStyle = '#5a3020'; x.lineWidth = 6; for (let i = 0; i <= n; i++) { x.beginPath(); x.moveTo(i * s, 0); x.lineTo(i * s, h); x.stroke(); x.beginPath(); x.moveTo(0, i * s); x.lineTo(w, i * s); x.stroke(); }
  noise(x, w, h, 5000, .2, () => '#2a140a');
}, [10, 10]);
const wallTex = () => tex(1024, 512, (x, w, h) => { x.fillStyle = '#e9dfcf'; x.fillRect(0, 0, w, h); noise(x, w, h, 16000, .14, () => rnd() > .5 ? '#cfc1aa' : '#ffffff');
  const y0 = h * .62; x.fillStyle = '#7a2a1e'; x.fillRect(0, y0, w, h - y0); const s = 32; for (let i = 0; i < w / s; i++) for (let j = 0; j < 3; j++) { x.fillStyle = (i + j) % 2 ? '#e6d2a8' : '#2f5a7a'; x.fillRect(i * s + 3, y0 + 6 + j * s, s - 6, s - 6); x.fillStyle = '#b8742c'; x.fillRect(i * s + s / 2 - 3, y0 + 6 + j * s + s / 2 - 3 - 3, 6, 6); }
  x.fillStyle = '#4a1810'; x.fillRect(0, y0 + 6 + 3 * s, w, 10); noise(x, w, h, 4000, .15, () => '#2a0f08'); }, [3, 1]);
const orangeTex = () => tex(256, 256, (x, w, h) => {
  x.fillStyle = '#f08a1c'; x.beginPath(); x.arc(128, 128, 126, 0, 7); x.fill(); x.fillStyle = '#ffd39a'; x.beginPath(); x.arc(128, 128, 112, 0, 7); x.fill();
  x.fillStyle = '#f5a23a'; for (let i = 0; i < 10; i++) { x.beginPath(); x.moveTo(128, 128); x.arc(128, 128, 104, i * .628 + .05, i * .628 + .58); x.fill(); }
});
const jamonTex = () => tex(128, 128, (x, w, h) => { x.fillStyle = '#a3263a'; x.fillRect(0, 0, w, h); x.strokeStyle = 'rgba(255,235,225,.75)'; x.lineWidth = 3; for (let i = 0; i < 6; i++) { x.beginPath(); x.moveTo(0, rnd() * h); x.bezierCurveTo(40, rnd() * h, 80, rnd() * h, w, rnd() * h); x.stroke(); } x.fillStyle = '#f3e3d0'; x.fillRect(0, h - 16, w, 16); });
const cardTex = () => tex(512, 256, (x, w, h) => {
  x.fillStyle = '#fbf8f2'; x.fillRect(0, 0, w, h); x.strokeStyle = '#8E1B2C'; x.lineWidth = 6; x.strokeRect(14, 14, w - 28, h - 28);
  x.fillStyle = '#8E1B2C'; x.textAlign = 'center'; x.font = '64px "Rozha One", Georgia, serif'; x.fillText('CENTRO ESPAÑOL', w / 2, 110);
  x.fillStyle = '#1E1612'; x.font = '600 26px Epilogue, sans-serif'; x.fillText('Hugo de Grootplein 47A · Eindhoven', w / 2, 168); x.fillText('vr 17–00 · za/zo 12–00', w / 2, 206);
});

/* ── геометрия-помощники ── */
const lathe = (pts, seg = 48) => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg);
const std = (o) => new THREE.MeshStandardMaterial(o);
const phys = (o) => new THREE.MeshPhysicalMaterial(o);
function mesh(geo, mat, cast = true) { const m = new THREE.Mesh(geo, mat); m.castShadow = cast; m.receiveShadow = true; return m; }

function buildParts(Q) {
  const M = {
    terra: (() => { const t = terraTex(); return phys({ map: t, bumpMap: t, bumpScale: 1.2, roughness: .82 }); })(),
    glazeIn: phys({ color: '#6a230e', roughness: .16, clearcoat: 1, clearcoatRoughness: .08, side: THREE.DoubleSide }),
    rim: phys({ color: '#2f5a7a', roughness: .2, clearcoat: 1 }), rimGold: phys({ color: '#c9902c', roughness: .25, clearcoat: 1 }), oil: std({ color: '#d98a1f', roughness: .12, emissive: '#5a2a00', emissiveIntensity: .35 }),
    gamba: std({ color: '#ec7a4c', roughness: .45, emissive: '#5a1a08', emissiveIntensity: .2 }), garlic: std({ color: '#f3ead2', roughness: .6 }),
    wood: (() => { const t = woodTex(); return phys({ map: t, bumpMap: t, bumpScale: .9, roughness: .72 }); })(), jamon: std({ map: jamonTex(), roughness: .5, side: THREE.DoubleSide }), cheese: std({ color: '#f0cf72', roughness: .55 }),
    olive: std({ color: '#5f6e22', roughness: .3 }), plate: phys({ color: '#efe8dc', roughness: .22, clearcoat: .9, clearcoatRoughness: .12 }), mussel: std({ color: '#1d2030', roughness: .3, metalness: .25, side: THREE.DoubleSide }),
    musselIn: std({ color: '#f09a4a', roughness: .5 }), pulpo: std({ color: '#c0503e', roughness: .4, emissive: '#3a0a04', emissiveIntensity: .2 }), lemon: std({ color: '#f2d335', roughness: .45 }),
    pan: phys({ color: '#2b2a28', roughness: .36, metalness: .85, clearcoat: .25 }), rice: std({ color: '#ffffff', roughness: .65 }), pea: std({ color: '#5c8f2a', roughness: .5 }),
    glass: phys({ color: '#f4f8f6', roughness: .08, metalness: 0, clearcoat: .4, clearcoatRoughness: .1, transparent: true, opacity: .22, depthWrite: false, envMapIntensity: .8 }),
    sangria: phys({ color: '#8a1a12', roughness: .2, clearcoat: .6, clearcoatRoughness: .1, emissive: '#5a1008', emissiveIntensity: .5 }),
    orange: std({ map: orangeTex(), roughness: .5 }), ice: phys({ color: '#ffffff', roughness: .05, clearcoat: 1, transparent: true, opacity: .45, depthWrite: false }),
    flan: phys({ color: '#e8b257', roughness: .3, sheen: .4, sheenColor: '#fff0c0' }), caramel: phys({ color: '#6e2a0a', roughness: .05, clearcoat: 1, emissive: '#2a0d00', emissiveIntensity: .25 }),
    coffee: std({ color: '#2c160c', roughness: .15 }), metal: std({ color: '#b8b3aa', roughness: .3, metalness: .9 }), napkin: phys({ color: '#f6f1e8', roughness: .95, sheen: 1, sheenColor: '#ffffff', side: THREE.DoubleSide }),
    card: std({ map: cardTex(), roughness: .7, side: THREE.DoubleSide }),
    jug: phys({ color: '#f1e6d0', roughness: .3, clearcoat: .8, clearcoatRoughness: .15, side: THREE.DoubleSide }),
  };
  const parts = [];
  const P = (x, z, fn) => { const g = new THREE.Group(); fn(g); g.userData.home = V(x, 0, z); g.position.copy(g.userData.home); parts.push(g); return g; };
  // 1 cazuela con gambas al ajillo
  P(-1.05, -0.28, g => {
    g.add(mesh(lathe([[0, 0], [.2, 0], [.25, .015], [.29, .08], [.3, .12], [.285, .125], [.27, .09], [.23, .03], [0, .03]]), M.terra));
    g.add(mesh(lathe([[0, .031], [.22, .033], [.262, .085], [.281, .121]]), M.glazeIn, false));
    const oil = mesh(new THREE.CircleGeometry(.268, 40), M.oil, false); oil.rotation.x = -Math.PI / 2; oil.position.y = .085; g.add(oil);
    for (let i = 0; i < 6; i++) { const t = mesh(new THREE.TorusGeometry(.055, .022, 8, 18, Math.PI * 1.35), M.gamba); const a = i / 6 * 6.28 + .3, r = .13 + (i % 2) * .04; t.position.set(Math.cos(a) * r, .1, Math.sin(a) * r); t.rotation.set(-Math.PI / 2 + .2, 0, a); g.add(t); }
    for (let i = 0; i < 9; i++) { const s = mesh(new THREE.CylinderGeometry(.016, .016, .006, 10), M.garlic, false); s.position.set((rnd() - .5) * .38, .092, (rnd() - .5) * .38); s.position.clampLength(0, .2); s.position.y = .092; g.add(s); }
    const bub = new THREE.InstancedMesh(new THREE.SphereGeometry(.009, 6, 4), M.oil, 18); g.add(bub); g.userData.bub = bub;
  });
  // 2 tabla: jamón, manchego, aceitunas
  P(-0.12, -0.46, g => {
    g.add(mesh(new RoundedBoxGeometry(1.0, .05, .42, 2, .015), M.wood)); g.children[0].position.y = .025;
    for (let i = 0; i < 5; i++) { const geo = new THREE.PlaneGeometry(.2, .12, 10, 4); const a = geo.attributes.position; for (let k = 0; k < a.count; k++) a.setZ(k, Math.sin(a.getX(k) * 30 + i) * .012); geo.computeVertexNormals();
      const s = mesh(geo, M.jamon); s.rotation.x = -Math.PI / 2 + .25; s.position.set(-.34 + i * .07, .065 + i * .004, -.04 + (i % 2) * .05); s.rotation.z = .3 * (i % 2 ? 1 : -1); g.add(s); }
    for (let i = 0; i < 4; i++) { const w = mesh(new THREE.CylinderGeometry(.12, .12, .06, 3, 1, false, 0, Math.PI / 4.5), M.cheese); w.position.set(.1 + i * .075, .08, .02 + (i % 2) * .06); w.rotation.y = i * .5; g.add(w); }
    const bowl = mesh(lathe([[0, 0], [.07, 0], [.095, .05], [.09, .055], [.065, .01], [0, .01]], 24), M.terra); bowl.position.set(.38, .05, -.08); g.add(bowl);
    const ol = new THREE.InstancedMesh(new THREE.SphereGeometry(.019, 12, 8), M.olive, 11); const d = new THREE.Object3D();
    for (let i = 0; i < 11; i++) { d.position.set(.38 + (rnd() - .5) * .09, .085 + rnd() * .02, -.08 + (rnd() - .5) * .09); d.scale.set(1.3, 1, 1); d.rotation.set(rnd() * 3, rnd() * 3, 0); d.updateMatrix(); ol.setMatrixAt(i, d.matrix); }
    ol.castShadow = true; g.add(ol);
  });
  // 3 del mar: mejillones + pulpo
  P(0.98, -0.32, g => {
    g.add(mesh(lathe([[0, 0], [.22, 0], [.31, .03], [.34, .045], [.33, .05], [.25, .018], [0, .018]]), M.plate));
    const rr = mesh(new THREE.TorusGeometry(.333, .006, 6, 64), M.rim, false); rr.rotation.x = Math.PI / 2; rr.position.y = .049; g.add(rr);
    const sh = new THREE.InstancedMesh(new THREE.SphereGeometry(.06, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), M.mussel, 12); const d = new THREE.Object3D();
    for (let i = 0; i < 12; i++) { const a = i / 12 * 6.28, r = i % 2 ? .19 : .12; d.position.set(Math.cos(a) * r - .05, .03, Math.sin(a) * r); d.scale.set(.55, .45, 1); d.rotation.set(Math.PI + (i % 3) * .2, a, .3); d.updateMatrix(); sh.setMatrixAt(i, d.matrix); }
    sh.castShadow = true; g.add(sh);
    const meat = new THREE.InstancedMesh(new THREE.SphereGeometry(.045, 12, 8), M.musselIn, 12);
    for (let i = 0; i < 12; i++) { const a = i / 12 * 6.28, r = i % 2 ? .19 : .12; d.position.set(Math.cos(a) * r - .05, .034, Math.sin(a) * r); d.scale.set(.5, .22, .85); d.rotation.set(0, a, .3); d.updateMatrix(); meat.setMatrixAt(i, d.matrix); }
    g.add(meat);
    for (let i = 0; i < 4; i++) { const pts = []; for (let k = 0; k < 14; k++) { const t = k / 13, a = t * 5 + i * 1.6, r = .02 + t * .13; pts.push(V(.08 + Math.cos(a) * r, .045 + Math.sin(t * 3) * .01, Math.sin(a) * r)); }
      g.add(mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 30, .017 - i * .002, 8), M.pulpo)); }
    const lm = mesh(new THREE.SphereGeometry(.05, 16, 10, 0, Math.PI), M.lemon); lm.position.set(.2, .045, .14); lm.rotation.set(-Math.PI / 2, 0, .6); lm.scale.set(1, 1, .6); g.add(lm);
  });
  // 4 paellera
  P(-0.72, 0.4, g => {
    g.add(mesh(lathe([[0, 0], [.38, 0], [.42, .05], [.44, .065], [.43, .066], [.4, .012], [0, .012]], 56), M.pan));
    [-1, 1].forEach(s => { const h = mesh(new THREE.TorusGeometry(.055, .012, 8, 20), M.pan); h.position.set(s * .48, .055, 0); h.rotation.x = Math.PI / 2; g.add(h); });
    const n = Q.hi ? 900 : 420, rice = new THREE.InstancedMesh(new THREE.CapsuleGeometry(.0055, .014, 2, 4), M.rice, n); const d = new THREE.Object3D(), c = new THREE.Color();
    for (let i = 0; i < n; i++) { const a = rnd() * 6.28, r = Math.sqrt(rnd()) * .37; d.position.set(Math.cos(a) * r, .032 + rnd() * .012, Math.sin(a) * r); d.rotation.set(Math.PI / 2, rnd() * 6, rnd() * 6); d.updateMatrix(); rice.setMatrixAt(i, d.matrix);
      c.setHSL(.11 + rnd() * .02, .75, .55 + rnd() * .12); rice.setColorAt(i, c); }
    g.add(rice);
    const pe = new THREE.InstancedMesh(new THREE.SphereGeometry(.012, 8, 6), M.pea, 26);
    for (let i = 0; i < 26; i++) { const a = rnd() * 6.28, r = Math.sqrt(rnd()) * .34; d.position.set(Math.cos(a) * r, .048, Math.sin(a) * r); d.rotation.set(0, 0, 0); d.updateMatrix(); pe.setMatrixAt(i, d.matrix); }
    g.add(pe);
    for (let i = 0; i < 4; i++) { const t = mesh(new THREE.TorusGeometry(.06, .024, 8, 18, Math.PI * 1.3), M.gamba); const a = i * 1.57 + .4; t.position.set(Math.cos(a) * .2, .06, Math.sin(a) * .2); t.rotation.set(-Math.PI / 2, 0, a); g.add(t); }
    [0, 1].forEach(i => { const l = mesh(new THREE.SphereGeometry(.055, 16, 10, 0, Math.PI), M.lemon); l.position.set(-.05 + i * .13, .06, -.06 + i * .02); l.rotation.set(-Math.PI / 2, 0, i * 1.2); l.scale.set(1, 1, .6); g.add(l); });
  });
  // 5 jarra de sangría (geglazuurde aardewerken kan met oor) + 2 chatos
  P(0.3, 0.3, g => {
    const prof = [[0, 0], [.1, 0], [.115, .01], [.15, .07], [.168, .15], [.158, .23], [.122, .3], [.098, .345], [.102, .38], [.122, .405], [.128, .412], [.118, .414], [.09, .38], [.085, .34]];
    const jar = mesh(lathe(prof, 48), M.jug); g.add(jar);
    [[.07, .012], [.2, .009], [.37, .008]].forEach(([y, t], i) => { const r = [.14, .163, .1][i]; const b = mesh(new THREE.TorusGeometry(r, t, 6, 48), M.rim, false); b.rotation.x = Math.PI / 2; b.position.y = y; g.add(b); });
    const lip = mesh(new THREE.TorusGeometry(.124, .008, 8, 48), M.rim, false); lip.rotation.x = Math.PI / 2; lip.position.y = .41; g.add(lip);
    // oor
    const h = mesh(new THREE.TorusGeometry(.085, .02, 10, 28, Math.PI * 1.15), M.jug); h.position.set(.17, .26, 0); h.rotation.z = -Math.PI / 2 - .08; g.add(h);
    // sangría-oppervlak met sinaasappel, citroen, ijs en een houten roerlepel
    const liq = mesh(new THREE.CircleGeometry(.092, 40), M.sangria, false); liq.rotation.x = -Math.PI / 2; liq.position.y = .385; g.add(liq);
    [[-.03, .02, M.orange], [.035, -.025, M.orange], [.01, .045, M.lemon]].forEach(([x, z, m], i) => { const o = mesh(new THREE.CylinderGeometry(.04, .04, .008, 24), m, false); o.position.set(x, .39 + i * .003, z); o.rotation.set(.25 * (i - 1), 0, .2 * i); g.add(o); });
    for (let i = 0; i < 3; i++) { const c = mesh(new RoundedBoxGeometry(.035, .03, .035, 2, .007), M.ice, false); c.renderOrder = 2; c.position.set(-.04 + i * .035, .392, -.04 + (i % 2) * .03); c.rotation.set(rnd(), rnd(), rnd()); g.add(c); }
    const sp2 = mesh(new THREE.CylinderGeometry(.008, .008, .34, 8), M.wood); sp2.position.set(.03, .48, .02); sp2.rotation.set(.18, 0, -.3); g.add(sp2);
    [[.3, .16], [-.27, .2]].forEach(([x, z]) => { const cg = new THREE.Group(); const gl = mesh(lathe([[0, 0], [.045, 0], [.05, .09], [.046, .09], [.04, .006], [0, .006]], 28), M.glass, false); gl.renderOrder = 3; cg.add(gl);
      cg.add(mesh(lathe([[0, .006], [.041, .006], [.045, .05], [0, .05]], 28), M.sangria, false));
      const sl = mesh(new THREE.CylinderGeometry(.03, .03, .006, 20, 1, false, 0, Math.PI), M.orange, false); sl.position.set(0, .085, .035); sl.rotation.set(Math.PI / 2, 0, 0); cg.add(sl);
      cg.position.set(x, 0, z); g.add(cg); });
  });
  // 6 flan + café
  P(1.08, 0.38, g => {
    g.add(mesh(lathe([[0, 0], [.1, 0], [.15, .015], [.16, .022], [.15, .024], [.1, .01], [0, .01]]), M.plate));
    const r2 = mesh(new THREE.TorusGeometry(.156, .004, 6, 48), M.rimGold, false); r2.rotation.x = Math.PI / 2; r2.position.y = .023; g.add(r2);
    const f = mesh(new THREE.CylinderGeometry(.068, .085, .075, 32), M.flan); f.position.y = .048; g.add(f);
    const cr = mesh(new THREE.CylinderGeometry(.07, .07, .008, 32), M.caramel); cr.position.y = .088; g.add(cr);
    const pool = mesh(new THREE.CircleGeometry(.12, 32), M.caramel, false); pool.rotation.x = -Math.PI / 2; pool.position.y = .012; g.add(pool);
    const cup = new THREE.Group(); cup.add(mesh(lathe([[0, 0], [.08, 0], [.1, .01], [.09, .012], [0, .012]]), M.plate));
    cup.add(mesh(lathe([[0, .012], [.035, .012], [.05, .04], [.055, .075], [.05, .075], [.045, .04], [.03, .018], [0, .018]], 32), M.plate));
    const cf = mesh(new THREE.CircleGeometry(.048, 24), M.coffee, false); cf.rotation.x = -Math.PI / 2; cf.position.y = .068; cup.add(cf);
    const hd = mesh(new THREE.TorusGeometry(.02, .006, 6, 16), M.plate); hd.position.set(.06, .048, 0); cup.add(hd);
    cup.position.set(-.06, 0, .22); g.add(cup);
  });
  // 7 servilletero + tarjeta (el club)
  P(-0.12, 0.2, g => {
    [-1, 1].forEach(s => { const b = mesh(new THREE.BoxGeometry(.012, .12, .16), M.metal); b.position.set(s * .05, .06, 0); g.add(b); });
    const base = mesh(new THREE.BoxGeometry(.13, .01, .17), M.metal); base.position.y = .005; g.add(base);
    for (let i = 0; i < 6; i++) { const n = mesh(new THREE.PlaneGeometry(.16, .14), M.napkin, false); n.position.set(-.035 + i * .014, .08, 0); n.rotation.set(0, Math.PI / 2, .08 * (i - 3)); g.add(n); }
    const card = new THREE.Group(); [-1, 1].forEach(s => { const pl = mesh(new THREE.PlaneGeometry(.3, .15), M.card, false); pl.position.set(0, .066, s * .036); pl.rotation.x = s * .5; card.add(pl); });
    card.position.set(.06, 0, .2); card.rotation.y = -.25; g.add(card);
  });
  return { parts, M };
}

/* ── сцена ── */
export function initMesa(root, mode = 'scroll') {
  const cv = root.querySelector('.mesa-cv'); if (!cv) return;
  const mob = matchMedia('(max-width: 760px)').matches, RM = !!CE.RM, SCROLL = mode === 'scroll';
  const Q = { hi: !mob, dpr: Math.min(devicePixelRatio || 1, mob ? 1.4 : 1.75) };
  let R;
  try { R = new THREE.WebGLRenderer({ canvas: cv, antialias: !mob, powerPreference: 'high-performance' }); }
  catch (e) { root.closest('section, .k-hero-3d')?.classList.add('no-gl'); root.classList.add('no-gl'); return; }
  R.setPixelRatio(Q.dpr); R.toneMapping = THREE.ACESFilmicToneMapping; R.toneMappingExposure = 0.8; R.outputColorSpace = THREE.SRGBColorSpace;
  R.shadowMap.enabled = Q.hi; R.shadowMap.type = THREE.PCFSoftShadowMap;
  const S = new THREE.Scene(); S.background = new THREE.Color('#1A1210'); S.fog = new THREE.Fog('#1A1210', 7, 15);
  const pm = new THREE.PMREMGenerator(R); S.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture; S.environmentIntensity = 0.35;
  const C = new THREE.PerspectiveCamera(36, 1, 0.05, 40);

  // свет
  const hemi = new THREE.HemisphereLight('#ffe2b0', '#3a1a10', 0.7); S.add(hemi);
  const key = new THREE.SpotLight('#ffc27a', 4.2, 0, 0.85, 0.7, 2); key.position.set(0, 2.05, 0); key.target.position.set(0, 0, 0); key.castShadow = Q.hi; key.shadow.mapSize.set(1024, 1024); key.shadow.bias = -0.0004; S.add(key, key.target);
  const rim = new THREE.DirectionalLight('#7ea0d8', 0.6); rim.position.set(-3, 2.5, -3); S.add(rim);
  const tv = new THREE.PointLight('#3fbf7a', 0, 4, 1.6); tv.position.set(-2.4, 1.2, -2.2); S.add(tv);

  // зал: пол-плитка, побелка, ТВ
  const floor = mesh(new THREE.PlaneGeometry(30, 30), std({ map: tileTex(), roughness: .8 }), false); floor.rotation.x = -Math.PI / 2; floor.position.y = -0.76; S.add(floor);
  const wall = mesh(new THREE.PlaneGeometry(14, 4.6), std({ map: wallTex(), roughness: .95 }), false); wall.position.set(0, 1.54, -3.2); S.add(wall);
  const tvM = std({ color: '#0e1612', emissive: '#2e8a5a', emissiveIntensity: 0, roughness: .2 });

  // стол
  const table = new THREE.Group(); S.add(table);
  const wt = woodTex(), ct = clothTex(); ct.wrapS = ct.wrapT = THREE.ClampToEdgeWrapping;
  const M0 = { wood: phys({ map: wt, bumpMap: wt, bumpScale: .6, roughness: .5, clearcoat: .4, clearcoatRoughness: .35 }),
    paper: phys({ map: ct, bumpMap: ct, bumpScale: .5, color: '#e6ddcc', roughness: .96, sheen: 1, sheenRoughness: .55, sheenColor: '#fff2dc', side: THREE.DoubleSide }) };
  const top = mesh(new RoundedBoxGeometry(3.3, .08, 2.0, 2, .02), M0.wood); top.position.y = -0.045; table.add(top);
  [[-1.5, -.85], [1.5, -.85], [-1.5, .85], [1.5, .85]].forEach(([x, z]) => { const l = mesh(new THREE.BoxGeometry(.08, .68, .08), M0.wood); l.position.set(x, -.42, z); table.add(l); });
  const clothG = new THREE.PlaneGeometry(3.0, 2.0, 60, 40); { const a = clothG.attributes.position; for (let i = 0; i < a.count; i++) { const x = a.getX(i), y = a.getY(i); a.setZ(i, Math.sin(x * 9) * .002 + Math.cos(y * 7 + x) * .002); } clothG.computeVertexNormals(); }
  const cloth = mesh(clothG, M0.paper, false); cloth.rotation.x = -Math.PI / 2; cloth.position.y = 0.0; table.add(cloth);
  const { parts } = buildParts(Q); parts.forEach(p => table.add(p));
  // per deel eigen materiaalkopieën → niet-gefocuste delen kunnen gedimd worden zonder de rest te raken
  parts.forEach(part => { const seen = new Map(), mats = [];
    part.traverse(o => { if (!o.material) return; const one = m => { if (!seen.has(m)) { const c = m.clone(); seen.set(m, c); mats.push({ m: c, c: c.color.clone(), e: c.emissive ? c.emissive.clone() : null }); } return seen.get(m); };
      o.material = Array.isArray(o.material) ? o.material.map(one) : one(o.material); });
    part.userData.mats = mats; part.userData.dim = 0; });

  // лампа
  const lamp = new THREE.Group(); lamp.position.set(0, 2.15, 0); S.add(lamp);
  const bulbM = std({ color: '#fff3d0', emissive: '#ffcf70', emissiveIntensity: 6 });
  lamp.add(mesh(new THREE.CylinderGeometry(.08, .34, .24, 40, 1, true), std({ color: '#4B5628', roughness: .5, metalness: .3, side: THREE.DoubleSide }), false));
  const bulb = mesh(new THREE.SphereGeometry(.07, 20, 14), bulbM, false); bulb.position.y = -.08; lamp.add(bulb);
  const cord = mesh(new THREE.CylinderGeometry(.006, .006, 3, 6), std({ color: '#111' }), false); cord.position.y = 1.6; lamp.add(cord);

  // штора (инстансы ламелей)
  const SL = 30, slatH = 0.2, shutW = 6.4, shutY0 = -2.4;
  const slats = new THREE.InstancedMesh(new THREE.BoxGeometry(shutW, slatH * 0.97, .05), std({ color: '#5a524c', metalness: .75, roughness: .38 }), SL);
  slats.position.set(0, 0, 2.05); if (SCROLL) S.add(slats);
  const dmy = new THREE.Object3D();

  // post
  let comp = null, grade = null, bloom = null;
  try {
    comp = new EffectComposer(R); comp.addPass(new RenderPass(S, C));
    if (!mob) { bloom = new UnrealBloomPass(new THREE.Vector2(512, 512), 0.2, 0.5, 0.96); comp.addPass(bloom); }
    comp.addPass(new OutputPass());
    grade = new ShaderPass({
      uniforms: { tDiffuse: { value: null }, uTime: { value: 0 }, uDark: { value: 0 }, uIris: { value: 0 }, uRes: { value: new THREE.Vector2(1, 1) } },
      vertexShader: 'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: `uniform sampler2D tDiffuse;uniform float uTime,uDark,uIris;uniform vec2 uRes;varying vec2 vUv;
        float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
        void main(){vec4 c=texture2D(tDiffuse,vUv);vec2 q=vUv-.5;q.x*=uRes.x/uRes.y;float d=length(q);
          float v=smoothstep(.95,.25,d);c.rgb*=mix(.62,1.,v);
          float lamp=smoothstep(.75,.0,length(vUv-vec2(.5,.62)));c.rgb*=mix(1.,.35+.75*lamp,uDark);
          c.rgb=mix(c.rgb,c.rgb*vec3(1.05,.98,.9),.5);c.rgb+=(h(vUv*uRes+uTime)-.5)*.045;
          gl_FragColor=c;}`
    });
    comp.addPass(grade);
  } catch (e) { comp = null; }

  // DOM
  const labs = SCROLL ? [...root.querySelectorAll('.mlab')] : [];
  const svg = root.querySelector('.mesa-lines'), lines = [];
  if (svg) labs.forEach(() => { const l = document.createElementNS('http://www.w3.org/2000/svg', 'line'), c = document.createElementNS('http://www.w3.org/2000/svg', 'circle'); c.setAttribute('r', 3); svg.append(l, c); lines.push([l, c]); });
  const head = root.querySelector('.mesa-head'), panel = root.querySelector('.mesa-panel'), iris = root.querySelector('.mesa-iris');
  const mpN = root.querySelector('[data-mp-n]'), mpT = root.querySelector('[data-mp-t]'), mpD = root.querySelector('[data-mp-d]'), mpA = root.querySelector('[data-mp-a]');
  const tip = root.querySelector('[data-tip]');

  // размеры
  let W = 1, H = 1;
  function size() { W = cv.clientWidth || 1; H = cv.clientHeight || 1; R.setSize(W, H, false); C.aspect = W / H; C.updateProjectionMatrix(); if (comp) { comp.setSize(W, H); comp.setPixelRatio(Q.dpr); } if (grade) grade.uniforms.uRes.value.set(W, H); }
  addEventListener('resize', size); size();

  // поза = функция прогресса
  const EXP = parts.map((p, i) => { const h = p.userData.home; return V(h.x * 1.45, 0.62 + (i % 3) * 0.16, h.z * 1.35 - 0.1); });
  const FOC = parts.map(p => { const h = p.userData.home; return V(h.x * 1.04, 0.36, h.z * 1.02); });   // фокус: часть парит над своим местом, вокруг — приглушённый стол
  const order = parts.map((p, i) => i).sort((a, b) => parts[a].userData.home.z - parts[b].userData.home.z);   // задний ряд первым
  const rank = []; order.forEach((idx, r) => rank[idx] = r);
  const wide = () => (W / H < 1 ? 1.45 : W / H < 1.4 ? 1.15 : 1);
  function camKeys() {
    const k = wide(), ks = [
      { p: 0, pos: V(0, 1.35, 4.6 * k), look: V(0, .25, 0) },
      { p: .1, pos: V(0, 1.35, 4.6 * k), look: V(0, .25, 0) },
      { p: .2, pos: V(.6, 2.3, 3.6 * k), look: V(0, .1, 0) },
      { p: .32, pos: V(0, 2.5, 4.2 * k), look: V(0, .6, 0) }];
    const span7 = .5 / 7;
    order.forEach((idx, r) => { const e = FOC[idx], t = .32 + (r + .5) * span7, side = e.x > 0 ? 1 : -1;
      ks.push({ p: t, pos: V(e.x + side * .2, e.y + 1.8 * (k > 1 ? 1.3 : 1), e.z + 1.5 * (k > 1 ? 1.35 : 1)), look: V(e.x, e.y + .14, e.z - .05), f: idx }); });
    ks.push({ p: .86, pos: V(0, 2.4, 4.0 * k), look: V(0, .4, 0) }, { p: .93, pos: V(0, 1.8, 3.3 * k), look: V(0, .05, 0) }, { p: 1, pos: V(0, 1.6, 3.1 * k), look: V(0, 0, 0) });
    return ks;
  }
  let KEYS = camKeys(); addEventListener('resize', () => KEYS = camKeys());
  function camAt(p) {
    let a = KEYS[0], b = KEYS[KEYS.length - 1];
    for (let i = 0; i < KEYS.length - 1; i++) if (p >= KEYS[i].p && p <= KEYS[i + 1].p) { a = KEYS[i]; b = KEYS[i + 1]; break; }
    const t = ss((p - a.p) / ((b.p - a.p) || 1));
    return { pos: a.pos.clone().lerp(b.pos, t), look: a.look.clone().lerp(b.look, t) };
  }
  function focusAt(p) { if (p < .3 || p > .84) return -1; const r = clamp(Math.floor((p - .32) / (.5 / 7)), 0, 6); return order[r]; }

  // пружины (аддитивно поверх позы)
  let fAmt = 0;
  const spr = parts.map(() => ({ x: 0, v: 0 })), tilt = { x: 0, y: 0, vx: 0, vy: 0 };
  const mouse = new THREE.Vector2(9, 9), ray = new THREE.Raycaster(); let hover = -1, mx = 0, my = 0;
  cv.addEventListener('pointermove', e => { const r = cv.getBoundingClientRect(); mx = (e.clientX - r.left) / r.width; my = (e.clientY - r.top) / r.height; mouse.set(mx * 2 - 1, -(my * 2 - 1)); });
  cv.addEventListener('pointerleave', () => { mouse.set(9, 9); hover = -1; CE.cursorLabel && CE.cursorLabel(null); if (tip) tip.classList.remove('on'); });
  const pickTargets = parts.map(p => { const box = new THREE.Box3(); return { p, box }; });
  function pick() {
    if (mouse.x > 5) return -1; ray.setFromCamera(mouse, C); let best = -1, bd = 1e9; const hit = new THREE.Vector3();
    pickTargets.forEach((t, i) => { t.box.setFromObject(t.p).expandByScalar(.02); if (ray.ray.intersectBox(t.box, hit)) { const d = hit.distanceTo(C.position); if (d < bd) { bd = d; best = i; } } });
    return best;
  }
  const NAMES = [...root.ownerDocument.querySelectorAll('.mlab b')].map(b => b.textContent);
  const CATS = ['calientes', 'frias', 'mar', 'arroces', 'bebidas', 'postres', 'club'];
  cv.addEventListener('click', () => {
    if (hover < 0) return;
    if (SCROLL) { const a = labs[hover]; if (a) a.click(); }
    else { if (hover === 6) return; const t = document.getElementById(CATS[hover]); if (t) (CE.lenis ? CE.lenis.scrollTo(t, { offset: -130 }) : t.scrollIntoView({ behavior: 'smooth' })); }
  });
  const idleNames = !SCROLL ? (window.MESA_NAMES || ['Tapas calientes', 'Tapas frías', 'Del mar', 'Arroces', 'Bebidas', 'Postres & café', 'El club']) : NAMES;

  // прогресс
  const P0 = CE.Q && CE.Q.get('p'); const frozen = P0 != null && SCROLL;
  const sec = root.closest('section') || root;
  function progress() { if (!SCROLL) return 0.5; const r = sec.getBoundingClientRect(); return clamp(-r.top / Math.max(1, sec.offsetHeight - innerHeight)); }
  let ps = progress(), vis = true, last = performance.now(), clock = 0, lastFocus = -2;
  new IntersectionObserver(([e]) => vis = e.isIntersecting, { rootMargin: '20% 0px' }).observe(root);
  const tmp = new THREE.Vector3();

  function pose(p, dt) {
    // штора
    const up = SCROLL ? span(p, .015, .11) : 1;
    for (let i = 0; i < SL; i++) {
      const y = shutY0 + i * slatH + up * (SL * slatH + .4) + (up > 0 ? Math.sin(i * .7) * .015 * up : 0), topY = shutY0 + SL * slatH;
      const vis2 = y < topY + .02 ? 1 : 0; dmy.position.set(0, Math.min(y, topY), 0); dmy.scale.set(1, vis2 ? 1 : .001, 1); dmy.rotation.x = .08 * Math.sin(i * 2.1); dmy.updateMatrix(); slats.setMatrixAt(i, dmy.matrix);
    }
    slats.instanceMatrix.needsUpdate = true; slats.visible = up < .999;
    // разлёт
    const f = SCROLL ? focusAt(p) : -1;
    const kf = frozen || RM ? 1 : 1 - Math.exp(-6 * dt);
    fAmt += ((f >= 0 ? 1 : 0) - fAmt) * kf;
    parts.forEach((part, i) => {
      const d = rank[i] * .012, e0 = SCROLL ? span(p, .19 + d, .29 + d) * (1 - span(p, .83 + d * .5, .92 + d * .5)) : 0;
      const isF = i === f ? 1 : 0;
      part.userData.f = (part.userData.f || 0) + (isF - (part.userData.f || 0)) * kf;
      const rest = fAmt * (1 - part.userData.f);            // в туре остальные части возвращаются на стол и приглушаются — фокус свободен, стол не пустой
      const e = e0 * (1 - rest);
      const h = part.userData.home, x = EXP[i];
      tmp.set(h.x + (x.x - h.x) * e, (x.y) * e, h.z + (x.z - h.z) * e);
      tmp.lerp(FOC[i], part.userData.f * fAmt);
      tmp.y += part.userData.f * .14 + spr[i].x;
      part.position.copy(tmp); part.scale.setScalar(1);
      part.rotation.y = e * (i % 2 ? .35 : -.35) + part.userData.f * Math.sin(clock * .6) * .35;
      part.rotation.x = e * .12 * Math.sin(i * 1.7);
      const dim = rest * .62;
      if (Math.abs(dim - part.userData.dim) > .002) { part.userData.dim = dim; part.userData.mats.forEach(q => { q.m.color.copy(q.c).multiplyScalar(1 - dim); if (q.e) q.m.emissive.copy(q.e).multiplyScalar(1 - dim); }); }
    });
    // камера
    if (SCROLL) { const c = camAt(p); C.position.copy(c.pos); C.lookAt(c.look); }
    else { const a = clock * .12; C.position.set(Math.sin(a) * 3.4 * wide(), 2.2, Math.cos(a) * 3.4 * wide()); C.lookAt(0, .05, 0); }
    // свет: в конце гаснет до лампы, ТВ-свечение в «синий час»
    const dark = SCROLL ? span(p, .9, 1) : 0, blue = SCROLL ? span(p, .55, .75) : .4;
    hemi.intensity = .7 * (1 - dark * .8); rim.intensity = .6 * (1 - dark) + blue * .3; tv.intensity = (1.2 * blue) * (1 - dark * .5); tvM.emissiveIntensity = 1.4 * blue;
    key.intensity = 4.2 * (1 + dark * .2); bulbM.emissiveIntensity = 5 + dark * 4;
    if (bloom) bloom.strength = .18 + dark * .4;
    if (grade) grade.uniforms.uDark.value = dark;
    return { f, up, dark };
  }

  function labels(p, st) {
    if (!SCROLL) return;
    const show = span(p, .25, .31) * (1 - span(p, .84, .88));
    if (head) head.style.opacity = String(1 - span(p, .14, .22));
    if (panel) panel.classList.toggle('is-on', st.f >= 0);
    if (st.f !== lastFocus) {
      lastFocus = st.f;
      if (st.f >= 0 && mpT) { const a = labs[st.f]; mpN.textContent = '0' + (st.f + 1) + ' / 07'; mpT.textContent = a.querySelector('b').textContent; mpD.textContent = a.querySelectorAll('span')[1].textContent; mpA.href = a.href; mpA.dataset.rt = a.dataset.rt; }
    }
    if (iris) { const r = span(p, .955, 1); iris.style.clipPath = `circle(${(r * 150).toFixed(2)}% at 50% 22%)`; }
    if (mob || !labs.length) return;
    // колонки: левые части слева, правые справа; без наложений
    const pts = parts.map((part, i) => { tmp.copy(part.position).add(V(0, .18, 0)); table.localToWorld(tmp); tmp.project(C); return { i, x: (tmp.x * .5 + .5) * W, y: (-tmp.y * .5 + .5) * H, left: part.userData.home.x < 0.1 }; });
    ['L', 'R'].forEach(sd => {
      const col = pts.filter(q => (sd === 'L') === q.left).sort((a, b) => a.y - b.y); let minY = 110;
      col.forEach(q => { q.ly = Math.max(minY, Math.min(H - 150, q.y - 30)); minY = q.ly + 92; });
      for (let k = col.length - 1, maxY = H - 150; k >= 0; k--) { col[k].ly = Math.min(col[k].ly, maxY); maxY = col[k].ly - 92; }
    });
    pts.forEach(q => {
      const el = labs[q.i], lx = q.left ? Math.max(24, Math.min(W * .2, q.x - 330)) : Math.min(W - 256, Math.max(W * .66, q.x + 100));
      el.style.transform = `translate(${lx.toFixed(1)}px,${q.ly.toFixed(1)}px)`; el.style.opacity = show.toFixed(3);
      el.classList.toggle('is-focus', st.f === q.i); el.classList.toggle('is-dim', st.f >= 0 && st.f !== q.i); if (st.f >= 0 && st.f !== q.i) el.style.opacity = '0';
      const [ln, c] = lines[q.i]; const ax = q.left ? lx + 232 : lx, ay = q.ly + 28;
      ln.setAttribute('x1', ax); ln.setAttribute('y1', ay); ln.setAttribute('x2', q.x); ln.setAttribute('y2', q.y); ln.style.opacity = (show * (st.f >= 0 && st.f !== q.i ? 0 : .8)).toFixed(3);
      c.setAttribute('cx', q.x); c.setAttribute('cy', q.y); c.style.opacity = (st.f >= 0 && st.f !== q.i ? 0 : show).toFixed(3);
    });
  }

  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.max(0, Math.min(.05, (now - last) / 1000)); last = now;
    if (!vis || document.hidden) return;
    if (!frozen && !RM) clock += dt;
    const target = frozen ? +P0 : progress();
    ps += (target - ps) * (frozen || RM ? 1 : 1 - Math.exp(-5 * dt));
    // hover-пружины и наклон
    hover = RM ? -1 : pick();
    parts.forEach((_, i) => { const s = spr[i], goal = i === hover ? .09 : 0; s.v += ((goal - s.x) * 190 - s.v * 19) * dt; s.x += s.v * dt; });
    const tx = mouse.x > 5 ? 0 : (my - .5) * .05, ty = mouse.x > 5 ? 0 : (mx - .5) * .08;
    tilt.vx += ((tx - tilt.x) * 38 - tilt.vx * 8.5) * dt; tilt.x += tilt.vx * dt; tilt.vy += ((ty - tilt.y) * 38 - tilt.vy * 8.5) * dt; tilt.y += tilt.vy * dt;
    table.rotation.x = tilt.x; table.rotation.z = -tilt.y * .4; if (!SCROLL) table.rotation.y = tilt.y;
    if (hover >= 0) { CE.cursorLabel && CE.cursorLabel('pinchar'); if (tip) { tip.textContent = idleNames[hover]; tip.style.transform = `translate(${mx * W + 16}px,${my * H - 40}px)`; tip.classList.add('on'); } }
    else if (tip) tip.classList.remove('on');
    // пузырьки в масле
    const bub = parts[0].userData.bub; if (bub) for (let i = 0; i < bub.count; i++) { const a = i * 2.4, r = .05 + (i % 5) * .04, ph = (clock * (.6 + (i % 4) * .2) + i * .37) % 1;
      dmy.position.set(Math.cos(a) * r, .088 + ph * .012, Math.sin(a) * r); dmy.scale.setScalar(Math.sin(ph * Math.PI) + .01); dmy.rotation.set(0, 0, 0); dmy.updateMatrix(); bub.setMatrixAt(i, dmy.matrix); } if (bub) bub.instanceMatrix.needsUpdate = true;
    const st = pose(ps, dt);
    labels(ps, st);
    if (grade) grade.uniforms.uTime.value = frozen ? 1 : clock;
    if (comp) comp.render(); else R.render(S, C);
  }
  requestAnimationFrame(frame);
  root.classList.add('gl-ok');
  CE.mesa = CE.mesa || []; CE.mesa.push({ mode, get p() { return ps; }, dbg: () => ({ cam: C.position.toArray().map(v => +v.toFixed(2)), parts: parts.map(q => [q.position.toArray().map(v => +v.toFixed(2)), +q.scale.x.toFixed(2), +(q.userData.f || 0).toFixed(2)]), fAmt: +fAmt.toFixed(2) }) });
}
