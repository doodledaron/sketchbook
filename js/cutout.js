// Daron's face, cut out of a glossy magazine and laid on the page: thin paper with two folds, curling a little at the cut edge.
// It uses the photo gloss from polaroids.js and rides on the bent page the same way.
import * as THREE from 'three';
import { CUTOUT } from './content.js';
import { GFX } from './quality.js';
import { EPS, PagePatch, Spring, clamp, gridIndex, loadImage, normals, photoMaterial, smooth, texFrom } from './polaroids.js';

const ASPECT = 880 / 704, NX = 33, NY = 41;

export async function createCutout({ scene, renderer, book, layout = 'wide', assetsBase = 'assets/', reducedMotion = false, calm }) {
  const L = CUTOUT[layout] || CUTOUT.wide, w = L.w, hw = w / 2, hh = w * ASPECT / 2, n = NX * NY, aniso = Math.min(GFX.aniso, renderer.capabilities.getMaxAnisotropy());
  const [al, nm, rg, sh] = await Promise.all(['albedo', 'normal', 'rough', 'shadow'].map(k => loadImage(`${assetsBase}face/face-${k}.webp`)));
  if (!al || !sh) throw new Error('face pictures missing'); await calm?.();
  const tex = { albedo: texFrom(al, { srgb: true, aniso }), normal: texFrom(nm, { aniso }), rough: texFrom(rg, { aniso: 2 }) }, shade = texFrom(sh, { aniso: 2 });
  for (const t of [tex.albedo, tex.normal, tex.rough, shade]) if (t) renderer.initTexture(t);

  const patch = new PagePatch(book, CUTOUT.page, L.x, L.y, L.rot, hw * 1.12, hh * 1.12), xy = new Float32Array(n * 2), uv = new Float32Array(n * 2), rest = new Float32Array(n), free = new Float32Array(n);
  for (let j = 0, k = 0; j < NY; j++) for (let i = 0; i < NX; i++, k++) {
    const u = i / (NX - 1), v = j / (NY - 1), x = (u - .5) * w, y = (.5 - v) * 2 * hh, X = u - .5, Y = (v - .5) * ASPECT, r = Math.hypot(X / .40, Y / .52);
    xy[k * 2] = x; xy[k * 2 + 1] = y; uv[k * 2] = u; uv[k * 2 + 1] = 1 - v;
    const edge = smooth(.62, 1.15, r), a = Math.atan2(Y, X), y0 = v * ASPECT, f1 = Math.abs(y0 - (.47 - .1 * u)), f2 = Math.abs((u - .52) * .5 + (y0 - 1.30) * .5) / .707; // the same two fold lines as in the textures
    rest[k] = w * (.034 * edge * (.6 + .4 * Math.sin(a * 2 + .9)) + .030 * Math.exp(-Math.sqrt(f1 * f1 + .0002) / .17) + .012 * Math.exp(-Math.sqrt(f2 * f2 + .0002) / .15) + .002);
    free[k] = Math.pow(clamp((v - .35) / .65, 0, 1), 2);        // the chin is the loose end
  }
  const sheet = (geo, extra) => { const pos = new Float32Array(n * 3); geo.setIndex(gridIndex(NX, NY)); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage)); geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); if (extra) geo.setAttribute('normal', new THREE.BufferAttribute(extra, 3).setUsage(THREE.DynamicDrawUsage)); return pos; };
  const nor = new Float32Array(n * 3), geo = new THREE.BufferGeometry(), pos = sheet(geo, nor), sGeo = new THREE.BufferGeometry(), sPos = sheet(sGeo), group = new THREE.Group();
  const mat = photoMaterial(tex, null); mat.transparent = true; mat.depthWrite = false; mat.alphaTest = .02; mat.normalScale.set(1.7, 1.7); if (GFX.coat) mat.clearcoat = .35;
  // Magazine gloss: a tall softbox near the viewer's own line, so the bends catch it and it slides as the view moves.
  const photo = mat.onBeforeCompile; mat.onBeforeCompile = q => {
    photo(q); q.fragmentShader = q.fragmentShader.replace('float halo=', `vec3 bn=normal-nonPerturbedNormal; vec3 R2=reflect(-normalize(vViewPosition),normalize(nonPerturbedNormal+bn*smoothstep(.10,.26,length(bn))*.6)); R2=(vec4(R2,0.)*viewMatrix).xyz; float sl=dot(R2.xy,vec2(-.62,.78)); /* the broad shine follows the bend; only real folds break it */ float g2=exp(-pow((sl-.20)/.085,2.))+.35*exp(-pow((sl+.07)/.035,2.)); outgoingLight+=vec3(1.,.985,.96)*g2*(1.-smoothstep(.34,.8,ro))*.15;
        float halo=`);
  };
  mat.customProgramCacheKey = () => 'magazine-1';
  const mesh = new THREE.Mesh(geo, mat); mesh.renderOrder = 3; mesh.receiveShadow = true;
  // Shadow: the cut shape, blurred twice (red = tight, green = wide), slid away from the light at the upper left.
  const c = Math.cos(L.rot * Math.PI / 180), s = Math.sin(L.rot * Math.PI / 180), dx = .62 * c + .78 * s, dy = .62 * s - .78 * c;
  const sMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -.5, polygonOffsetUnits: -2,
    uniforms: { uT: { value: shade }, uD: { value: new THREE.Vector2(dx, dy / ASPECT) }, uL: { value: 0 }, uA: { value: 1 } },
    vertexShader: 'varying vec2 vU; void main(){ vU=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `precision highp float; varying vec2 vU; uniform sampler2D uT; uniform vec2 uD; uniform float uL,uA;
      void main(){ float a=.42*texture2D(uT,vU-uD*(.013+uL*.2)).r*(1.-uL*3.)+.30*texture2D(uT,vU-uD*(.030+uL*.6)).g; gl_FragColor=vec4(.165,.11,.133,a*uA);
      #include <colorspace_fragment>
      }` });
  const under = new THREE.Mesh(sGeo, sMat); under.renderOrder = 1; mesh.frustumCulled = under.frustumCulled = false;
  group.matrixAutoUpdate = false; group.visible = false; group.add(under, mesh); scene.add(group);

  const bind = patch.bind(xy), lift = new Spring(0, 3.2, .5); let vis = false, dirty = true;
  if (!reducedMotion && book.pageVisible(CUTOUT.page)) lift.x = .08;   // arrives late: it is laid down
  return {
    group,
    update(dt) {
      dt = Math.min(dt || 0, .05); const v = book.pageVisible(CUTOUT.page) && patch.cover() > .10;
      if (v !== vis) { vis = v; dirty = true; } if (!v) { const was = group.visible; group.visible = false; return was; }
      const moved = patch.update(dt, dirty); if (!reducedMotion && moved && patch.speed > .4) lift.v += clamp(patch.speed, 0, 3) * dt * .35;   // the loose end catches the air when the page turns
      const run = lift.step(dt); group.visible = patch.frame.elements[10] > .03; if (!moved && !run && !dirty) return false; dirty = false;
      const R = patch.eval(bind), h = Math.max(0, lift.x) * w;
      for (let k = 0, i = 0; k < n; k++, i += 3) {
        const x = xy[k * 2] + R[i], y = xy[k * 2 + 1] + R[i + 1], z = R[i + 2];
        pos[i] = x; pos[i + 1] = y; pos[i + 2] = z + EPS + rest[k] + h * free[k]; sPos[i] = x; sPos[i + 1] = y; sPos[i + 2] = z + EPS * .45;
      }
      normals(pos, nor, NX, NY); geo.attributes.position.needsUpdate = geo.attributes.normal.needsUpdate = sGeo.attributes.position.needsUpdate = true;
      sMat.uniforms.uL.value = Math.min(.12, Math.max(0, lift.x) * .6); group.matrix.copy(patch.frame); group.matrixWorldNeedsUpdate = true; return true;
    }
  };
}
