// Нормали хрома и ткани считает та же функция движка, что и раньше, но в фоновом потоке (walk/tune.js, pf.ahead).
import { flatAwareNormals } from "./walkmax-B14w2WFp.079a44.js";
onmessage = ({ data: [id, pos, index] }) => {
  let p = pos;
  if (index) {
    // как BufferGeometry.toNonIndexed у three.js
    p = new pos.constructor(index.length * 3);
    for (let i = 0, o = 0; i < index.length; i++) for (let k = 0, s = index[i] * 3; k < 3; k++) p[o++] = pos[s + k];
  }
  const n = flatAwareNormals(p);
  postMessage([id, n], [n.buffer]);
};
