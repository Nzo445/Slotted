// Vérifie le STL de chaque format, de 2 à 16 jeux.
// Lancer avec : node --test
const test = require('node:test');
const assert = require('node:assert/strict');
const { PLATFORMS, WALL_THICK, BASE_THICK, computeDimensions, buildTriangleList, buildPreviewPieces, encodeSTL } = require('../geometrie.js');

// Relit le fichier binaire comme le ferait un slicer.
function readSTL(buffer){
  const view = new DataView(buffer);
  const count = view.getUint32(80, true);
  assert.equal(buffer.byteLength, 84 + count * 50, 'taille du fichier');
  const vec = offset => [0, 4, 8].map(d => view.getFloat32(offset + d, true));
  return Array.from({ length: count }, (_, i) => {
    const o = 84 + i * 50;
    return { normal: vec(o), points: [vec(o + 12), vec(o + 24), vec(o + 36)] };
  });
}

const cross = (a, b) => [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]];
const dot = (a, b) => a[0]*b[0] + a[1]*b[1] + a[2]*b[2];
const sub = (a, b) => a.map((v, i) => v - b[i]);
const near = (actual, expected, label, tolerance = 0.01) =>
  assert.ok(Math.abs(actual - expected) <= tolerance, `${label} : ${actual} au lieu de ${expected}`);

// Volume théorique : socle + séparateurs (partie basse puis pente) + paroi arrière.
function expectedVolume(d){
  const length = d.depth - WALL_THICK;
  const rise = Math.min(d.rearRiseLength, length);
  const toothArea = (length - rise) * d.wallHeight + rise * (d.wallHeight + d.rearWallHeight) / 2;
  return d.width * length * BASE_THICK
    + (d.count + 1) * WALL_THICK * toothArea
    + d.width * WALL_THICK * (BASE_THICK + d.rearWallHeight);
}

function checkSTL(format, count){
  const dims = computeDimensions(format, count);
  const facets = readSTL(encodeSTL(buildTriangleList(dims)));
  const key = p => p.map(v => (Math.round(v * 1000) / 1000 + 0).toFixed(3)).join(',');
  const edges = new Map();
  let volume = 0;

  for(const { normal, points: [a, b, c] } of facets){
    const n = cross(sub(b, a), sub(c, a));
    const area = Math.hypot(...n) / 2;
    assert.ok(area > 1e-3, 'triangle dégénéré');
    assert.ok(dot(n, normal) / (2 * area) > 0.999, 'normale incohérente');
    volume += dot(a, cross(b, c)) / 6;
    for(const [p, q] of [[a, b], [b, c], [c, a]]){
      const edge = `${key(p)}|${key(q)}`;
      edges.set(edge, (edges.get(edge) || 0) + 1);
    }
  }

  // Chaque arête appartient à exactement deux triangles, de sens opposés :
  // l'enveloppe est fermée et ne contient aucune face interne.
  for(const [edge, uses] of edges){
    assert.equal(uses, 1, `arête partagée par plus de deux triangles : ${edge}`);
    assert.ok(edges.has(edge.split('|').reverse().join('|')), `arête ouverte : ${edge}`);
  }

  near(volume, expectedVolume(dims), 'volume', 1);

  // L'aperçu 3D montre exactement la pièce exportée : même enveloppe, même volume.
  const pieces = buildPreviewPieces(dims);
  const faces = [...pieces.base, ...pieces.backWall, ...pieces.separators.flatMap(s => [...s.front, ...s.rear])];
  let previewVolume = 0;
  for(const { pts, edges } of faces){
    assert.equal(edges.length, pts.length, 'une information par côté');
    for(let i = 1; i < pts.length - 1; i++) previewVolume += dot(pts[0], cross(pts[i], pts[i+1])) / 6;
  }
  near(previewVolume, volume, "volume de l'aperçu", 1);

  const points = facets.flatMap(f => f.points);
  const range = axis => points.reduce(([lo, hi], p) => [Math.min(lo, p[axis]), Math.max(hi, p[axis])], [Infinity, -Infinity]);
  const [x, y, z] = [range(0), range(1), range(2)];
  near(x[1] - x[0], dims.width, 'largeur');
  near(y[1] - y[0], dims.depth, 'profondeur');
  near(z[0], 0, 'posé sur le plateau');
  near(z[1], BASE_THICK + dims.rearWallHeight, 'hauteur');

  // L'emplacement laisse réellement passer le boîtier.
  assert.ok(dims.slotPitch - WALL_THICK > format.caseThickness, 'emplacement trop étroit');
  assert.ok(dims.depth - WALL_THICK > format.caseDepth, 'emplacement trop court');
}

const formats = Object.values(PLATFORMS).flatMap(p => Object.entries(p.consoles));

test('19 formats, avec des identifiants uniques', () => {
  assert.equal(formats.length, 19);
  assert.equal(new Set(formats.map(([key]) => key)).size, 19);
});

for(const [key, format] of formats){
  test(`STL ${key}`, () => {
    for(let count = 2; count <= 16; count++) checkSTL(format, count);
  });
}
