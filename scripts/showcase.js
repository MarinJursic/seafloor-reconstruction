import * as THREE from "three";
import {
  cols,
  rows,
  extent,
  spacing,
  profileColumn,
  surface,
} from "../src/data.js";

// The fragment coordinates are survey-grid coordinates. Contours and the trace
// follow the same triangles as the reconstructed depth surface, including occlusion.
const data = surface(320, "learned");
const [first, end] = data.bands[1];
const ve = 2;
const canvas = document.querySelector("#film");
const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: true,
  preserveDrawingBuffer: true,
});
renderer.setSize(canvas.width, canvas.height, false);
const voidColor = new THREE.Vector3(0.053, 0.081, 0.109);
renderer.setClearColor(
  new THREE.Color().setRGB(...voidColor.toArray(), THREE.SRGBColorSpace),
);
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(
  39,
  canvas.width / canvas.height,
  5,
  12000,
);
const geometry = new THREE.PlaneGeometry(extent, extent, cols - 1, rows - 1);
geometry.rotateX(-Math.PI / 2);
const positions = geometry.getAttribute("position");
for (let i = 0; i < positions.count; i++) positions.setY(i, -ve * data.pred[i]);
geometry.computeVertexNormals();
geometry.computeBoundingSphere();

const startRow = first - 14,
  stopRow = end + 11;
const uniforms = {
  pixelScale: { value: canvas.width / 960 },
  referencePass: { value: 0 },
  opening: { value: -1 },
  spacing: { value: spacing },
  gridMid: { value: (rows - 1) / 2 },
  ve: { value: ve },
  bands: {
    value: data.bands.map(([a, b]) => new THREE.Vector2(a - 0.5, b - 0.5)),
  },
  column: { value: profileColumn },
  head: { value: startRow },
  contourFront: { value: -4 },
  fillFront: { value: -4 },
  traceAlpha: { value: 0 },
  ink: { value: voidColor },
};
const material = new THREE.ShaderMaterial({
  uniforms,
  side: THREE.FrontSide,
  vertexShader: `
  uniform float spacing,gridMid,ve;
  varying vec2 cell; varying float depth; varying vec3 terrainNormal;
  void main(){
    cell=position.xz/spacing+gridMid; depth=-position.y/ve; terrainNormal=normal;
    gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
  }`,
  fragmentShader: `
  uniform vec2 bands[3]; uniform float column,contourFront,fillFront,referencePass,opening,pixelScale;
  uniform vec3 ink; varying vec2 cell; varying float depth; varying vec3 terrainNormal;
  float isoline(float stepM,float pixels){
    float level=depth/stepM;
    float d=abs(fract(level+.5)-.5)/clamp(length(vec2(dFdx(level),dFdy(level))),.0001,.12);
    return (1.-smoothstep(pixels*pixelScale*.35,pixels*pixelScale*1.25,d))*smoothstep(.001,.008,fwidth(level));
  }
  void main(){
    bool gap=cell.y>=bands[1].x && cell.y<bands[1].y;
    if((cell.y>=bands[0].x && cell.y<bands[0].y)||(cell.y>=bands[2].x && cell.y<bands[2].y))discard;
    bool original=gap && abs(cell.x-column)>opening;
    if(referencePass>.5 && !original)discard;
    if(referencePass<.5 && original)discard;
    bool predictedGap=gap && referencePass<.5;
    vec3 n=normalize(terrainNormal);
    float sun=clamp(dot(n,normalize(vec3(-.72,.68,-.31))),0.,1.);
    float elevation=clamp((1150.-depth)/550.,0.,1.);
    vec3 slate=mix(vec3(.105,.175,.24),vec3(.68,.76,.76),.09+.65*pow(sun,1.35)+.26*elevation);
    slate*=.66+.48*sun;
    float minor=isoline(25.,.85),major=isoline(100.,1.55);
    float contour=max(.67*minor,major);
    vec3 color=mix(slate,vec3(.85,.89,.87),contour*.65);
    if(predictedGap){
      float away=abs(cell.x-column);
      float contourReveal=smoothstep(-1.3,1.3,contourFront-away);
      float fill=smoothstep(-2.,2.,fillFront-away);
      float wire=contour*contourReveal;
      if(max(wire,fill)<.008)discard;
      vec3 predicted=mix(slate,vec3(.57,.40,.245),.35);
      color=mix(ink,predicted,fill);
      color=mix(color,vec3(.98,.70,.36),wire*.92);
    }
    gl_FragColor=vec4(color,1.);
  }`,
});
scene.add(new THREE.Mesh(geometry, material));
// The survey layer is used before masking and after the prediction reveal.
const referenceGeometry = geometry.clone();
const referencePositions = referenceGeometry.getAttribute("position");
for (let i = 0; i < referencePositions.count; i++)
  referencePositions.setY(i, -ve * data.depth[i]);
referenceGeometry.computeVertexNormals();
const referenceMaterial = material.clone();
referenceMaterial.uniforms = { ...uniforms, referencePass: { value: 1 } };
scene.add(new THREE.Mesh(referenceGeometry, referenceMaterial));
function tracePoint(row, point) {
  const r = Math.floor(row),
    f = row - r;
  const depth = THREE.MathUtils.lerp(
    data.pred[r * cols + profileColumn],
    data.pred[(r + 1) * cols + profileColumn],
    f,
  );
  return point.set(coordinate(profileColumn), -ve * depth + 5, coordinate(row));
}
class Transect extends THREE.Curve {
  getPoint(t, point = new THREE.Vector3()) {
    return tracePoint(startRow + (stopRow - startRow) * t, point);
  }
  // Sampling in row coordinates keeps every grid vertex on the polyline.
  getPointAt(t, point) {
    return this.getPoint(t, point);
  }
  getTangentAt(t, point) {
    return this.getTangent(t, point);
  }
}
const tube = new THREE.TubeGeometry(
  new Transect(),
  (stopRow - startRow) * 4,
  3.7,
  12,
  false,
);
const traceMaterial = new THREE.ShaderMaterial({
  uniforms,
  transparent: true,
  depthWrite: false,
  vertexShader: `uniform float spacing,gridMid;varying float row;varying vec3 n;
    void main(){row=position.z/spacing+gridMid;n=normal;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
  fragmentShader: `uniform vec2 bands[3];uniform float head,traceAlpha;varying float row;varying vec3 n;
    void main(){if(row>head)discard;float light=.79+.21*max(0.,dot(normalize(n),normalize(vec3(-.6,.8,-.4))));
    vec3 color=row>=bands[1].x && row<bands[1].y?vec3(1.,.69,.32):vec3(.96,.985,.99);gl_FragColor=vec4(color*light,traceAlpha);}`,
});
scene.add(new THREE.Mesh(tube, traceMaterial));
const markerMaterial = new THREE.MeshBasicMaterial({ color: 0xffffff });
const marker = new THREE.Mesh(
  new THREE.SphereGeometry(7.5, 20, 12),
  markerMaterial,
);
scene.add(marker);
function ease(t, a, b) {
  const x = Math.max(0, Math.min(1, (t - a) / (b - a)));
  return x * x * (3 - 2 * x);
}
function coordinate(index) {
  return (index - (rows - 1) / 2) * spacing;
}
export function resize(w, h) {
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  uniforms.pixelScale.value = Math.max(0.85, Math.min(w, h) / 540);
}
export function render(t) {
  const cycle = 2 * Math.PI * t,
    travel = (1 - Math.cos(cycle)) / 2;
  const portrait = 1 - ease(camera.aspect, 0.55, 1.25);
  const az = 0.88 + 0.48 * travel + 0.055 * Math.sin(cycle) - 0.6 * portrait,
    pitch = 0.82 + 0.135 * travel + 0.16 * portrait;
  const distance = (1510 - 160 * travel) * (1 + 0.2 * portrait);
  const target = new THREE.Vector3(
    coordinate(152 + 3.5 * travel),
    -1940 - 55 * travel,
    coordinate(110 + 3.5 * travel),
  );
  camera.position
    .set(
      Math.sin(az) * Math.cos(pitch),
      Math.sin(pitch),
      Math.cos(az) * Math.cos(pitch),
    )
    .multiplyScalar(distance)
    .add(target);
  camera.lookAt(target);
  const head =
    startRow +
    (first - 0.5 - startRow) * ease(t, 0.08, 0.23) +
    (end - first) * ease(t, 0.23, 0.47) +
    (stopRow - end + 0.5) * ease(t, 0.47, 0.58);
  const endFade = 1 - ease(t, 0.85, 0.98);
  uniforms.opening.value =
    -1 + 220 * ease(t, 0.028, 0.16) * (1 - ease(t, 0.87, 0.99));
  uniforms.head.value = head;
  uniforms.traceAlpha.value = ease(t, 0.076, 0.11) * endFade;
  uniforms.contourFront.value = -5 + 102 * ease(t, 0.47, 0.72);
  uniforms.fillFront.value = -6 + 103 * ease(t, 0.62, 0.83);
  tracePoint(head, marker.position);
  markerMaterial.color.set(
    head >= first - 0.5 && head < end - 0.5 ? 0xffbd66 : 0xf7fbf9,
  );
  marker.scale.setScalar(ease(t, 0.076, 0.11) * (1 - ease(t, 0.58, 0.64)));
  marker.visible = marker.scale.x > 0.001;
  renderer.render(scene, camera);
}
