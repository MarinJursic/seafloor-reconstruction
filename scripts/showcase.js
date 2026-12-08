import { contourLayer } from "./showcase-contours.js";
import { seedColumn } from "./showcase-config.js";
import * as THREE from "three";
import { surface, rows, cols, spacing, extent } from "../src/data.js";

// Render the stored reconstruction as a single mesh. Every parallel profile
// is a cross section of this same depth surface.
const data = surface(320, "learned"),
  [first, end] = data.bands[1],
  mid = (rows - 1) / 2;
const route = [
  [seedColumn, first - 8],
  [seedColumn, end + 7],
];
const elevation = (i) => -2 * data.pred[i];
const world = (q) => (q - mid) * spacing;
const smooth = (t, a, b) => {
  const u = Math.max(0, Math.min(1, (t - a) / (b - a)));
  return u * u * (3 - 2 * u);
};
function surfaceY(x, z) {
  const c = Math.floor(x),
    r = Math.floor(z),
    fx = x - c,
    fz = z - r,
    i = r * cols + c;
  if (fx + fz <= 1)
    return (
      elevation(i) * (1 - fx - fz) +
      elevation(i + 1) * fx +
      elevation(i + cols) * fz
    );
  return (
    elevation(i + cols + 1) * (fx + fz - 1) +
    elevation(i + cols) * (1 - fx) +
    elevation(i + 1) * (1 - fz)
  );
}
class Section extends THREE.Curve {
  constructor(route) {
    super();
    [this.a, this.b] = route;
  }
  getPoint(t, out = new THREE.Vector3()) {
    const x = THREE.MathUtils.lerp(this.a[0], this.b[0], t),
      z = THREE.MathUtils.lerp(this.a[1], this.b[1], t);
    return out.set(world(x), surfaceY(x, z) + 3.6, world(z));
  }
  getPointAt(t, p) {
    return this.getPoint(t, p);
  }
  getTangentAt(t, p) {
    return this.getTangent(t, p);
  }
}
export function create(canvas) {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    preserveDrawingBuffer: true,
    powerPreference: "high-performance",
  });
  renderer.setClearColor(0x0d151c);
  const scene = new THREE.Scene(),
    camera = new THREE.PerspectiveCamera(36.5, 1, 2, 16000);
  const geo = new THREE.PlaneGeometry(extent, extent, cols - 1, rows - 1);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.getAttribute("position"),
    shelter = new Float32Array(pos.count);
  const dirs = [
    [1, 0],
    [1, 1],
    [0, 1],
    [-1, 1],
    [-1, 0],
    [-1, -1],
    [0, -1],
    [1, -1],
  ];
  // Measured relief and the model's grid are the only sources of surface detail.
  for (let i = 0; i < pos.count; i++) {
    const r = Math.floor(i / cols),
      c = i % cols,
      y = elevation(i);
    pos.setY(i, y);
    for (const [dx, dz] of dirs) {
      let slope = 0;
      for (const n of [2, 6, 14]) {
        const xx = THREE.MathUtils.clamp(c + dx * n, 0, cols - 1),
          zz = THREE.MathUtils.clamp(r + dz * n, 0, rows - 1);
        slope = Math.max(
          slope,
          (elevation(zz * cols + xx) - y) / (spacing * n * Math.hypot(dx, dz)),
        );
      }
      shelter[i] += Math.atan(slope) / dirs.length;
    }
  }
  geo.setAttribute("shelter", new THREE.BufferAttribute(shelter, 1));
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  const un = {
    gap: { value: new THREE.Vector2(first - 0.5, end - 0.5) },
    bands: {
      value: data.bands.map(([a, b]) => new THREE.Vector2(a - 0.5, b - 0.5)),
    },
    clock: { value: 0 },
    seed: { value: seedColumn },
    lastCol: { value: cols - 1 },
    px: { value: 1 },
    spacing: { value: spacing },
    mid: { value: mid },
  };
  const mat = new THREE.ShaderMaterial({
    uniforms: un,
    side: THREE.DoubleSide,
    vertexShader: `
    attribute float shelter; uniform float spacing,mid; varying vec2 cell; varying float depth, concavity; varying vec3 n;
    void main(){cell=position.xz/spacing+mid;depth=-position.y*.5;concavity=shelter;n=normal;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `
    uniform vec2 gap,bands[3]; uniform float clock,seed,lastCol,px;
    varying vec2 cell; varying float depth,concavity; varying vec3 n;
    float line(float interval,float width){float l=depth/interval;float grad=clamp(length(vec2(dFdx(l),dFdy(l))),.0002,.16);float delta=abs(fract(l+.5)-.5)/grad;return (1.-smoothstep(.20*width*px,1.12*width*px,delta))*smoothstep(.0008,.006,grad*px);}

    void main(){
      bool focus=cell.y>=gap.x && cell.y<gap.y;
      bool predicted=focus||(cell.y>=bands[0].x&&cell.y<bands[0].y)||(cell.y>=bands[2].x&&cell.y<bands[2].y);
      float major=line(100.,1.30), minor=line(25.,.74), contour=max(major,minor*.65);
      vec3 normal=normalize(n);float light=max(0.,dot(normal,normalize(vec3(-.69,.75,-.38))));float elevation=clamp((1150.-depth)/590.,0.,1.);
      vec3 slate=mix(vec3(.095,.165,.22),vec3(.69,.77,.77),clamp(.10+.58*pow(light,1.28)+.31*elevation,0.,1.));
      slate*=.87+.19*light-.28*concavity;
      vec3 col=mix(slate,vec3(.86,.91,.89),contour*.65);
      if(predicted){
        vec3 surface=mix(slate,vec3(.58,.407,.25),.29);
        float cartography=focus?smoothstep(.861,.919,clock):1.;
        vec3 finished=mix(surface,vec3(1.,.72,.39),contour*.94*cartography);
        col=finished;
        if(focus && clock<.903){
          // Every second 20 m column, plus the far boundary column, is a profile.
          // Compute the cross sections directly on the same triangles as the fill.
          float c=clamp(cell.x,0.,lastCol);
          float track=min(floor(c/2.+.5)*2.,floor(lastCol/2.)*2.);
          if(lastCol-c<abs(c-track))track=lastCol;
          float d=abs(c-track);
          float along=(cell.y-gap.x)/(gap.y-gap.x);
          float index=abs(track-seed)/2.;
          float normalized=(1.-exp(-index/19.))/(1.-exp(-max(seed,lastCol-seed)/38.));
          float arrival=.189+.161*normalized;
          float travel=smoothstep(arrival,arrival+.064,clock)*1.13-.065;
          float traced=smoothstep(-.032,.032,travel-along);
          if(index<.01)traced=smoothstep(.17,.19,clock);
          float grad=max(length(vec2(dFdx(cell.x),dFdy(cell.x))),.0002);
          float ink=(1.-smoothstep(.26*px,1.08*px,d/grad))*traced;
          // All profiles have reached the opposite bank before fill can start.
          // The fill grows sideways from each profile until adjoining bands meet.
          float wet=smoothstep(.812+.013*normalized,.893+.009*normalized,clock);
          float antialias=min(.12,grad*.8);
          float fill=wet>0.?1.-smoothstep(wet*1.2-antialias,wet*1.2+antialias,d):0.;
          float lineAlpha=ink*(1.-smoothstep(.42,1.,wet));
          if(max(fill,lineAlpha)<.008)discard;
          vec3 amber=mix(vec3(.81,.53,.27),vec3(1.,.78,.48),.25+.75*light);
          col=mix(vec3(.051,.082,.110),finished,fill);
          col=mix(col,amber,lineAlpha*(1.-.72*smoothstep(.414,.469,clock)));
        }
      }
      gl_FragColor=vec4(col,1.);
    }`,
  });
  scene.add(new THREE.Mesh(geo, mat));
  const lead = new Section(route);
  const leadMaterial = new THREE.ShaderMaterial({
    uniforms: { ...un, progress: { value: 0 }, alpha: { value: 1 } },
    transparent: true,
    depthWrite: false,
    vertexShader: `uniform float spacing,mid;varying float row,progressAt;varying vec3 n;
      void main(){n=normal;row=position.z/spacing+mid;progressAt=uv.x;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `uniform vec2 gap;uniform float progress,alpha;varying float row,progressAt;varying vec3 n;
      void main(){if(progressAt>progress)discard;float light=.8+.2*max(0.,dot(normalize(n),normalize(vec3(-.55,.82,-.4))));vec3 col=row>=gap.x&&row<gap.y?vec3(1.,.72,.36):vec3(.94,.97,.97);gl_FragColor=vec4(col*light,alpha);}`,
  });
  const primary = new THREE.Mesh(
    new THREE.TubeGeometry(lead, 200, 3.2, 12, false),
    leadMaterial,
  );
  const head = new THREE.Mesh(
    new THREE.SphereGeometry(6.6, 20, 12),
    new THREE.MeshBasicMaterial(),
  );
  scene.add(primary, head);
  const paintContours = contourLayer(scene, world);
  function resize(w, h) {
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    un.px.value = Math.max(0.85, Math.min(w, h) / 600);
  }
  function render(t) {
    const portrait = 1 - smooth(camera.aspect, 0.55, 1.24);
    const fan = smooth(t, 0.17, 0.36) - smooth(t, 0.75, 0.995);
    const close = smooth(t, 0.351, 0.48) - smooth(t, 0.73, 0.92);
    const az = 0.97 + 0.22 * fan + 0.16 * close - 0.26 * portrait,
      pitch = 0.91 + 0.105 * fan + 0.23 * close + 0.13 * portrait;
    const target = new THREE.Vector3(
      world(155.1 + 0.6 * close),
      -1955 - 97 * close,
      world(111.2 + 2.55 * close),
    );
    const dist = (1380 + 85 * fan - 783 * close) * (1 + 0.22 * portrait);
    camera.position
      .set(
        Math.sin(az) * Math.cos(pitch),
        Math.sin(pitch),
        Math.cos(az) * Math.cos(pitch),
      )
      .multiplyScalar(dist)
      .add(target);
    camera.lookAt(target);
    un.clock.value = t;
    const progress = 0.06 + 0.94 * smooth(t, 0.003, 0.174);
    leadMaterial.uniforms.progress.value = progress;
    leadMaterial.uniforms.alpha.value = 1 - smooth(t, 0.196, 0.305);
    primary.visible = t < 0.305;
    lead.getPoint(progress, head.position);
    const row = head.position.z / spacing + mid;
    head.material.color.set(
      row >= first - 0.5 && row < end - 0.5 ? 0xffbe71 : 0xeaf0f0,
    );
    head.scale.setScalar(1 - smooth(t, 0.174, 0.194));
    head.visible = t < 0.194;
    paintContours(t, un.px.value);
    renderer.render(scene, camera);
  }
  resize(canvas.width, canvas.height);
  return { render, resize };
}
