import * as THREE from "three";
import { LineMaterial } from "three/examples/jsm/lines/LineMaterial.js";
import { LineSegments2 } from "three/examples/jsm/lines/LineSegments2.js";
import { LineGeometry } from "three/examples/jsm/lines/LineGeometry.js";
import paths from "../public/data/showcase-contours.json";
import { seedColumn } from "./showcase-config.js";

const smooth = (t, a, b) => THREE.MathUtils.smoothstep(t, a, b);
const pointAtSeed = ([x]) => Math.abs(x - seedColumn) < 1e-6;
const hero = paths.find(
  (p) => p.closed && p.level === 1025 && p.points.some(pointAtSeed),
);

function ordered(path) {
  if (!path.closed) return path.points;
  const ring = path.points.slice(0, -1);
  let seed = ring.findIndex(pointAtSeed);
  if (seed < 0) seed = 0;
  return [...ring.slice(seed), ...ring.slice(0, seed), ring[seed]];
}

function makeStroke(path, world) {
  const featured = path === hero;
  const points = ordered(path).map(
    ([x, y]) => new THREE.Vector3(world(x), -2 * path.level + 0.8, world(y)),
  );
  const geo = new LineGeometry();
  geo.setPositions(points.flatMap((p) => p.toArray()));
  const cumulative = [0];
  for (let i = 1; i < points.length; i++)
    cumulative.push(cumulative[i - 1] + points[i].distanceTo(points[i - 1]));
  const mat = new LineMaterial({
    color: featured ? 0xffce88 : 0xe8a854,
    linewidth: 1,
    transparent: true,
    opacity: 1,
    depthWrite: false,
    alphaToCoverage: true,
  });
  const line = new LineSegments2(geo, mat);
  line.renderOrder = featured ? 4 : 3;
  const end = geo.getAttribute("instanceEnd");
  end.data.setUsage(THREE.DynamicDrawUsage);
  let partial = -1;
  const tip = points[0].clone();
  function paint(progress) {
    if (partial >= 0) {
      const p = points[partial + 1];
      end.setXYZ(partial, p.x, p.y, p.z);
      end.data.needsUpdate = true;
      partial = -1;
    }
    const n = points.length - 1;
    line.visible = progress > 0;
    if (!line.visible) return;
    if (progress >= 1) {
      geo.instanceCount = n;
      tip.copy(points[n]);
      return;
    }
    const distance = cumulative[n] * progress;
    let lo = 0,
      hi = n;
    while (lo + 1 < hi) {
      const m = (lo + hi) >> 1;
      if (cumulative[m] <= distance) lo = m;
      else hi = m;
    }
    const a = points[lo],
      b = points[lo + 1],
      f = (distance - cumulative[lo]) / (cumulative[lo + 1] - cumulative[lo]);
    tip.lerpVectors(a, b, f);
    end.setXYZ(lo, tip.x, tip.y, tip.z);
    end.data.needsUpdate = true;
    partial = lo;
    geo.instanceCount = lo + 1;
  }
  const mainNested = path.closed && path.points.some(pointAtSeed);
  const start = featured
    ? 0.479
    : mainNested
      ? path.level === 1050
        ? 0.64
        : 0.679
      : 0.657 + ((path.level / 25) % 5) * 0.009;
  const finish = featured
    ? 0.642
    : mainNested
      ? path.level === 1050
        ? 0.731
        : 0.77
      : start + 0.102;
  return { line, mat, featured, start, finish, paint, tip };
}

export function contourLayer(scene, world) {
  const strokes = paths.map((path) => makeStroke(path, world));
  for (const s of strokes) scene.add(s.line);
  const markers = [];
  const featured = strokes.find((s) => s.featured);
  const shape = new THREE.SphereGeometry(1, 16, 12);
  const moving = new THREE.Mesh(
    shape,
    new THREE.MeshBasicMaterial({
      color: 0xffe6b5,
      toneMapped: false,
      transparent: true,
      depthTest: false,
      depthWrite: false,
    }),
  );
  moving.renderOrder = 7;
  scene.add(moving);
  for (const [x, y] of hero.points.slice(0, -1)) {
    if (Math.abs(x / 2 - Math.round(x / 2)) > 1e-7) continue;
    const mark = new THREE.Mesh(
      shape,
      new THREE.MeshBasicMaterial({
        color: 0xffe6b5,
        toneMapped: false,
        transparent: true,
        depthWrite: false,
      }),
    );
    mark.position.set(world(x), -2 * hero.level + 1.3, world(y));
    mark.renderOrder = 6;
    scene.add(mark);
    markers.push(mark);
  }
  return (t, pixels) => {
    const fade = 1 - smooth(t, 0.861, 0.919);
    for (const s of strokes) {
      s.paint(smooth(t, s.start, s.finish));
      s.line.visible = s.line.visible && fade > 0.001;
      s.mat.depthTest = !s.featured || t > 0.803;
      s.mat.opacity = fade * (s.featured ? 1 : 0.79);
      s.mat.linewidth = pixels * (s.featured ? 2.45 : 1.28);
    }
    const traveling =
      smooth(t, featured.start, featured.start + 0.012) *
      (1 - smooth(t, featured.finish - 0.012, featured.finish + 0.012));
    moving.visible = traveling > 0.001;
    moving.position.copy(featured.tip);
    moving.scale.setScalar(3.35 * traveling);
    moving.material.opacity = traveling;
    const pin = smooth(t, 0.425, 0.465) * (1 - smooth(t, 0.648, 0.697));
    for (const marker of markers) {
      marker.visible = pin > 0.002;
      marker.scale.setScalar(2.85 * pin);
      marker.material.opacity = pin;
    }
  };
}
