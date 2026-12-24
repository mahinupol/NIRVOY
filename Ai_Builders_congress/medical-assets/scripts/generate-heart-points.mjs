import { readFile, writeFile } from 'node:fs/promises';
import { Triangle, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

const input = new URL('../../frontend/public/models/cardiac-hero.glb', import.meta.url);
const output = new URL('../../frontend/public/startup/heart-points.bin', import.meta.url);
const data = await readFile(input);
const { scene } = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  .parseAsync(data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength), '');

let seed = 932704;
function random() {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  return seed / 0x100000000;
}

const triangle = new Triangle();
const point = new Vector3();
const normal = new Vector3();
const normalSample = new Vector3();

// Seven bytes per sample: position XYZ, unit normal XYZ, and anatomical part.
const bytes = [];
for (const [part, name, sampleCount] of [
  [0, 'chambers', 2550],
  [1, 'vessels', 1300],
  [2, 'coronaries', 500],
]) {
  const geometry = scene.getObjectByName(name).geometry;
  const { position, normal: normals } = geometry.attributes;
  const areas = [];
  let area = 0;

  for (let vertex = 0; vertex < geometry.index.count; vertex += 3) {
    triangle.a.fromBufferAttribute(position, geometry.index.getX(vertex));
    triangle.b.fromBufferAttribute(position, geometry.index.getX(vertex + 1));
    triangle.c.fromBufferAttribute(position, geometry.index.getX(vertex + 2));
    area += triangle.getArea();
    areas.push(area);
  }

  for (let sample = 0; sample < sampleCount; sample++) {
    const target = (sample + random()) / sampleCount * area;
    let lower = 0;
    let upper = areas.length - 1;
    while (lower < upper) {
      const midpoint = (lower + upper) >>> 1;
      if (areas[midpoint] < target) lower = midpoint + 1;
      else upper = midpoint;
    }

    const root = Math.sqrt(random());
    const bend = random();
    const weights = [1 - root, root * (1 - bend), root * bend];
    point.set(0, 0, 0);
    normal.set(0, 0, 0);
    for (let corner = 0; corner < 3; corner++) {
      const index = geometry.index.getX(lower * 3 + corner);
      point.addScaledVector(normalSample.fromBufferAttribute(position, index), weights[corner]);
      normal.addScaledVector(normalSample.fromBufferAttribute(normals, index), weights[corner]);
    }
    normal.normalize();
    bytes.push(
      ...point.toArray().map(value => Math.round(value * 100)),
      ...normal.toArray().map(value => Math.round(value * 127)),
      part
    );
  }
}

await writeFile(output, Buffer.from(bytes));
