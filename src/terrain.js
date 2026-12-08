import * as THREE from "three";
import {
  cols,
  rows,
  extent,
  spacing,
  depthRange,
  profileColumn,
} from "./data.js";

const midDepth = (depthRange[0] + depthRange[1]) / 2;
const bed = depthRange[1] + 35;
const levels = [
  [217, 227, 227],
  [158, 175, 186],
  [98, 123, 140],
  [56, 79, 99],
  [34, 59, 80],
];
const heat = [
  [51, 61, 73],
  [154, 127, 81],
  [251, 193, 101],
];
function mixColor(colors, t) {
  t = Math.min(1, Math.max(0, t)) * (colors.length - 1);
  const i = Math.min(colors.length - 2, Math.floor(t)),
    f = t - i;
  return colors[i].map((v, c) => v + (colors[i + 1][c] - v) * f);
}
const fragment = `
  varying float depthM; varying vec2 cell; varying float err; varying float light;
  uniform int mode; uniform vec2 limits; uniform vec2 bands[3]; uniform float profile;
  float contour(float v,float weight){float k=abs(fract(v+.5)-.5);return 1.-smoothstep(0.,max(.004,fwidth(v))*weight,k);}
  vec3 ocean(float t){
    vec3 a=vec3(217.,227.,227.),b=vec3(158.,175.,186.),c=vec3(98.,123.,140.),d=vec3(56.,79.,99.),e=vec3(34.,59.,80.);
    t=clamp(t,0.,1.)*4.;
    return (t<1.?mix(a,b,t):t<2.?mix(b,c,t-1.):t<3.?mix(c,d,t-2.):mix(d,e,t-3.))/255.;
  }
  void main(){
    bool hidden=false;
    for(int i=0;i<3;i++){if(cell.y>=bands[i].x-.5 && cell.y<bands[i].y-.5)hidden=true;}
    if(mode==1 && hidden)discard;
    vec3 col=ocean((depthM-limits.x)/(limits.y-limits.x));
    if(mode==3){
      float t=clamp(err/25.,0.,1.)*2.;
      col=hidden?(t<1.?mix(vec3(51.,61.,73.),vec3(154.,127.,81.),t):mix(vec3(154.,127.,81.),vec3(251.,193.,101.),t-1.))/255.:col*.52;
    }
    if(mode==2 && hidden) col=mix(col,vec3(.88,.63,.36),.66);
    col*=light;
    float ink=contour(depthM/20.,.75)*.19+contour(depthM/100.,1.05)*.19;
    col=mix(col,vec3(.055,.105,.15),ink);
    if(mode==2){
      float nearest=1000.;
      for(int i=0;i<3;i++){nearest=min(nearest,min(abs(cell.y-bands[i].x+.5),abs(cell.y-bands[i].y+.5)));}
      float edge=1.-smoothstep(.04,.04+fwidth(cell.y)*.9,nearest);
      col=mix(col,vec3(.93,.73,.47),edge*.90);
    }
    float line=1.-smoothstep(.10,.12+fwidth(cell.x)*1.0,abs(cell.x-profile));
    if(mod(cell.y,4.)<2.6)col=mix(col,vec3(1.,.79,.44),line*.94);
    gl_FragColor=vec4(col,1.);
  }`;
const vertex = `
  attribute vec2 gridCell; attribute float absError;
  varying float depthM; varying vec2 cell; varying float err; varying float light;
  uniform float ve; uniform float datum;
  void main(){
    cell=gridCell; err=absError; depthM=datum-position.y/ve;
    light=.72+.41*max(0.,dot(normalize(normal),normalize(vec3(-.6,.8,-.4))));
    gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
  }`;

export class TerrainView {
  constructor(host, state, onChange) {
    this.host = host;
    this.state = state;
    this.flat = host.querySelector(".flat");
    this.web = host.querySelector(".web");
    this.showProfile = Boolean(host.querySelector(".pin-a"));
    this.az = 0.59;
    this.pitch = 0.53;
    this.zoom = 1;
    this.scene = new THREE.Scene();
    this.camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 50000);
    try {
      this.renderer = new THREE.WebGLRenderer({
        canvas: this.web,
        antialias: true,
        alpha: true,
        powerPreference: "low-power",
      });
      this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
      this.renderer.setClearColor(0, 0);
      const useFlatMap = () => {
        if (!this.renderer) return;
        this.renderer = null;
        state.view = "flat";
        queueMicrotask(onChange);
      };
      this.renderer.debug.onShaderError = useFlatMap;
      this.web.addEventListener("webglcontextlost", useFlatMap);
    } catch {
      state.view = "flat";
    }
    this.makeMesh();
    this.events();
    this.observer = new ResizeObserver(() => this.draw());
    this.observer.observe(host);
  }
  makeMesh() {
    this.geo = new THREE.BufferGeometry();
    this.pos = new Float32Array(rows * cols * 3);
    const cells = new Float32Array(rows * cols * 2),
      indices = [];
    for (let r = 0; r < rows; r++)
      for (let c = 0; c < cols; c++) {
        const i = r * cols + c;
        this.pos[3 * i] = c * spacing - extent / 2;
        this.pos[3 * i + 2] = r * spacing - extent / 2;
        cells.set([c, r], 2 * i);
        if (r < rows - 1 && c < cols - 1)
          indices.push(i, i + cols, i + 1, i + 1, i + cols, i + cols + 1);
      }
    this.geo.setAttribute("position", new THREE.BufferAttribute(this.pos, 3));
    this.geo.setAttribute("gridCell", new THREE.BufferAttribute(cells, 2));
    this.geo.setIndex(indices);
    const uniforms = {
      mode: { value: 0 },
      limits: { value: new THREE.Vector2(...depthRange) },
      bands: { value: [] },
      profile: { value: this.showProfile ? profileColumn : -1 },
      ve: { value: 1 },
      datum: { value: midDepth },
    };
    this.mat = new THREE.ShaderMaterial({
      vertexShader: vertex,
      fragmentShader: fragment,
      uniforms,
      side: THREE.DoubleSide,
    });
    this.scene.add(new THREE.Mesh(this.geo, this.mat));
    this.side = new THREE.Mesh(
      new THREE.BufferGeometry(),
      new THREE.MeshBasicMaterial({
        vertexColors: true,
        side: THREE.DoubleSide,
      }),
    );
    this.scene.add(this.side);
  }
  setData(data) {
    this.data = data;
    const { layer, ve } = this.state;
    const displayed =
      layer === "recon" || layer === "error" ? data.pred : data.depth;
    // In the mask view use the visible-input chord for hidden geometry.
    const z = displayed.slice();
    if (layer === "mask")
      for (const [a, b] of data.bands)
        for (let r = a; r < b; r++)
          for (let c = 0; c < cols; c++) {
            const t = (r - a + 1) / (b - a + 1);
            z[r * cols + c] =
              data.depth[(a - 1) * cols + c] * (1 - t) +
              data.depth[b * cols + c] * t;
          }
    this.z = z;
    for (let i = 0; i < z.length; i++)
      this.pos[3 * i + 1] = (midDepth - z[i]) * ve;
    this.geo.attributes.position.needsUpdate = true;
    this.geo.computeVertexNormals();
    this.geo.computeBoundingSphere();
    this.geo.setAttribute("absError", new THREE.BufferAttribute(data.error, 1));
    this.mat.uniforms.mode.value = ["survey", "mask", "recon", "error"].indexOf(
      layer,
    );
    this.mat.uniforms.ve.value = ve;
    this.mat.uniforms.bands.value = data.bands.map(
      ([a, b]) => new THREE.Vector2(a, b),
    );
    this.makeSides();
    this.makeRaster();
    this.draw();
  }
  makeSides() {
    const pos = [],
      rgb = [],
      baseY = (midDepth - bed) * this.state.ve;
    const sides = [
      Array.from({ length: cols }, (_, i) => i),
      Array.from({ length: cols }, (_, i) => (rows - 1) * cols + i),
      Array.from({ length: rows }, (_, i) => i * cols),
      Array.from({ length: rows }, (_, i) => i * cols + cols - 1),
    ];
    for (const [side, ids] of sides.entries())
      for (let j = 1; j < ids.length; j++) {
        const a = ids[j - 1],
          b = ids[j];
        if (
          this.state.layer === "mask" &&
          (this.data.mask[Math.floor(a / cols)] ||
            this.data.mask[Math.floor(b / cols)])
        )
          continue;
        for (const [i, top] of [
          [a, 1],
          [b, 1],
          [a, 0],
          [a, 0],
          [b, 1],
          [b, 0],
        ]) {
          pos.push(
            this.pos[3 * i],
            top ? this.pos[3 * i + 1] : baseY,
            this.pos[3 * i + 2],
          );
          const color = new THREE.Color(
            top ? (side < 2 ? "#324d60" : "#3b586e") : "#1a2a3a",
          );
          rgb.push(color.r, color.g, color.b);
        }
      }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute("color", new THREE.Float32BufferAttribute(rgb, 3));
    this.side.geometry.dispose();
    this.side.geometry = geo;
  }
  makeRaster() {
    const img = document.createElement("canvas");
    img.width = cols;
    img.height = rows;
    const ctx = img.getContext("2d"),
      pixels = ctx.createImageData(cols, rows);
    for (let r = 0; r < rows; r++)
      for (let c = 0; c < cols; c++) {
        const i = r * cols + c,
          z = this.z[i],
          inside = this.data.mask[r];
        const grad =
          (this.z[r * cols + Math.max(0, c - 1)] -
            this.z[r * cols + Math.min(cols - 1, c + 1)] +
            this.z[Math.max(0, r - 1) * cols + c] -
            this.z[Math.min(rows - 1, r + 1) * cols + c]) /
          (4 * spacing);
        const err = this.state.layer === "error";
        let color =
          err && inside
            ? mixColor(heat, this.data.error[i] / 25)
            : mixColor(
                levels,
                (z - depthRange[0]) / (depthRange[1] - depthRange[0]),
              );
        if (this.state.layer === "recon" && inside)
          color = color.map((v, k) => 0.34 * v + 0.66 * [224, 161, 92][k]);
        const f =
          Math.max(0.65, Math.min(1.16, 0.96 - 0.38 * grad)) *
          (err && !inside ? 0.52 : 1);
        const alpha = this.state.layer === "mask" && inside ? 0 : 255;
        pixels.data.set([...color.map((v) => v * f), alpha], 4 * i);
      }
    ctx.putImageData(pixels, 0, 0);
    this.raster = img;
  }
  draw() {
    if (!this.data || !this.host.clientWidth) return;
    const { view, row, layer } = this.state,
      w = this.host.clientWidth,
      h = this.host.clientHeight;
    this.web.hidden = view === "flat";
    this.flat.hidden = view !== "flat";
    let point;
    if (view === "3d" && this.renderer) {
      this.renderer.setSize(w, h, false);
      const cp = Math.cos(this.pitch);
      this.camera.position.set(
        Math.sin(this.az) * cp * 13000,
        Math.sin(this.pitch) * 13000,
        Math.cos(this.az) * cp * 13000,
      );
      this.camera.lookAt(0, 0, 0);
      this.camera.updateMatrixWorld();
      // Project actual mesh bounds into camera space before choosing an orthographic frame.
      const bounds = new THREE.Box2(),
        v = new THREE.Vector3();
      for (let r = 0; r < rows; r += 4)
        for (let c = 0; c < cols; c += 4) {
          v.fromArray(this.pos, 3 * (r * cols + c)).applyMatrix4(
            this.camera.matrixWorldInverse,
          );
          bounds.expandByPoint(new THREE.Vector2(v.x, v.y));
        }
      for (const x of [-extent / 2, extent / 2])
        for (const z of [-extent / 2, extent / 2]) {
          v.set(x, (midDepth - bed) * this.state.ve, z).applyMatrix4(
            this.camera.matrixWorldInverse,
          );
          bounds.expandByPoint(new THREE.Vector2(v.x, v.y));
        }
      const center = bounds.getCenter(new THREE.Vector2()),
        size = bounds.getSize(new THREE.Vector2());
      const half =
        Math.max(size.y / 1.76, size.x / ((1.79 * w) / h)) / this.zoom;
      Object.assign(this.camera, {
        left: center.x - (half * w) / h,
        right: center.x + (half * w) / h,
        top: center.y + half,
        bottom: center.y - half,
      });
      this.camera.updateProjectionMatrix();
      this.renderer.render(this.scene, this.camera);
      point = (r, c) => {
        const v = new THREE.Vector3()
          .fromArray(this.pos, 3 * (r * cols + c))
          .project(this.camera);
        return [((1 + v.x) * w) / 2, ((1 - v.y) * h) / 2];
      };
    } else {
      const dpr = Math.min(devicePixelRatio, 2);
      this.flat.width = w * dpr;
      this.flat.height = h * dpr;
      const ctx = this.flat.getContext("2d");
      ctx.scale(dpr, dpr);
      const s = Math.min(w * 0.9, h * 0.9) * this.zoom,
        x = (w - s) / 2,
        y = (h - s) / 2;
      ctx.drawImage(this.raster, x, y, s, s);
      if (layer === "recon") {
        ctx.strokeStyle = "#edbc7c";
        ctx.lineWidth = 1;
        for (const band of this.data.bands)
          for (const edge of band) {
            ctx.beginPath();
            ctx.moveTo(x, y + (s * edge) / rows);
            ctx.lineTo(x + s, y + (s * edge) / rows);
            ctx.stroke();
          }
      }
      point = (r, c) => [
        x + ((c + 0.5) * s) / cols,
        y + ((r + 0.5) * s) / rows,
      ];
      ctx.strokeStyle = "#ffcb81";
      ctx.lineWidth = 1.3;
      ctx.setLineDash([3, 3]);
      for (let r = 0; r < rows - 1; r++)
        if (this.showProfile && (layer !== "mask" || !this.data.mask[r])) {
          ctx.beginPath();
          ctx.moveTo(...point(r, profileColumn));
          ctx.lineTo(...point(r + 1, profileColumn));
          ctx.stroke();
        }
    }
    for (const [sel, r] of [
      [".pin-a", 0],
      [".pin-b", rows - 1],
      [".cursor", row],
    ]) {
      const el = this.host.querySelector(sel);
      if (!el) continue;
      const [x, y] = point(r, profileColumn);
      el.style.left = x + "px";
      el.style.top = y + "px";
      el.hidden =
        (sel === ".cursor" && layer === "mask" && this.data.mask[r]) ||
        x < 4 ||
        x > w - 4 ||
        y < 4 ||
        y > h - 4;
    }
    const north = document.querySelector(".north-arrow");
    if (north) {
      north.style.transform =
        `rotate(${view === "flat" ? 0 : Math.atan2(Math.sin(this.az), Math.cos(this.az) * Math.sin(this.pitch))}rad)`;
    }
  }
  events() {
    let drag;
    this.host.addEventListener("pointerdown", (e) => {
      if (this.state.view !== "3d" || e.button !== 0) return;
      drag = [e.clientX, e.clientY];
      this.host.setPointerCapture(e.pointerId);
      this.host.classList.add("dragging");
    });
    this.host.addEventListener("pointermove", (e) => {
      if (!drag) return;
      this.az -= (e.clientX - drag[0]) * 0.009;
      this.pitch = Math.max(
        0.16,
        Math.min(1.35, this.pitch + (e.clientY - drag[1]) * 0.007),
      );
      drag = [e.clientX, e.clientY];
      this.draw();
    });
    this.host.addEventListener("lostpointercapture", () => {
      drag = null;
      this.host.classList.remove("dragging");
    });
    this.host.addEventListener("keydown", (e) => {
      const dir = {
        ArrowLeft: [-0.13, 0],
        ArrowRight: [0.13, 0],
        ArrowUp: [0, 0.09],
        ArrowDown: [0, -0.09],
      }[e.key];
      if (dir && this.state.view === "3d") {
        e.preventDefault();
        this.az += dir[0];
        this.pitch = Math.min(1.35, Math.max(0.16, this.pitch + dir[1]));
        this.draw();
      }
      if (["+", "=", "-"].includes(e.key)) {
        e.preventDefault();
        this.magnify(e.key === "-" ? -1 : 1);
      }
      if (e.key.toLowerCase() === "r") this.reset();
    });
  }
  magnify(d) {
    this.zoom = Math.min(
      2.4,
      Math.max(0.65, this.zoom * (d > 0 ? 1.18 : 1 / 1.18)),
    );
    this.draw();
  }
  reset() {
    this.az = 0.59;
    this.pitch = 0.53;
    this.zoom = 1;
    this.draw();
  }
}
