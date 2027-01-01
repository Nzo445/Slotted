/* Slotted — formats de boîtiers, géométrie du support et encodage STL.
   Chargé par les deux pages et par les tests (tests/stl.test.js).
   Aucune dépendance au navigateur dans ce fichier. */

/* =========================================================
   DONNÉES PLATEFORMES
   ========================================================= */
// Dimensions des boîtiers fermés, en mm, versions européennes (PAL).
// caseDepth : côté posé dans la profondeur du support, tranche visible à l'avant.
const PLATFORMS = {
  playstation: {
    label: "PlayStation",
    consoles: {
      ps1:  { label: "PS1 (PAL)",  caseThickness: 18,    caseDepth: 143 },
      ps2:  { label: "PS2",  caseThickness: 15,   caseDepth: 135 },
      ps3:  { label: "PS3",  caseThickness: 15,   caseDepth: 135 },
      ps4:  { label: "PS4",  caseThickness: 16.3, caseDepth: 135 },
      ps5:  { label: "PS5",  caseThickness: 17,   caseDepth: 135 },
      psp:  { label: "PSP",  caseThickness: 15,   caseDepth: 105 },
      vita: { label: "PS Vita", caseThickness: 12, caseDepth: 105 },
    }
  },
  nintendo: {
    label: "Nintendo",
    consoles: {
      switch:  { label: "Switch",    caseThickness: 11, caseDepth: 105 },
      switch2: { label: "Switch 2",  caseThickness: 11, caseDepth: 105 },
      wii:     { label: "Wii/Wii U", caseThickness: 15,  caseDepth: 135 },
      n3ds:    { label: "3DS",       caseThickness: 12.5,   caseDepth: 124 },
      ds:      { label: "DS (PAL)",        caseThickness: 20,  caseDepth: 124 },
      gamecube:{ label: "GameCube",  caseThickness: 15,  caseDepth: 135 },
    }
  },
  xbox: {
    label: "Xbox",
    consoles: {
      xbox:   { label: "1ère gen", caseThickness: 15,   caseDepth: 135 },
      x360:   { label: "360",      caseThickness: 15,   caseDepth: 135 },
      xone:   { label: "One",      caseThickness: 14.5, caseDepth: 135 },
      series: { label: "Series",   caseThickness: 14.5, caseDepth: 135 },
    }
  },
  sega: {
    label: "Sega",
    consoles: {
      saturn:    { label: "Saturn",    caseThickness: 21, caseDepth: 144 },
      dreamcast: { label: "Dreamcast (PAL)",  caseThickness: 21, caseDepth: 143 },
    }
  }
};

/* =========================================================
   DIMENSIONS
   ========================================================= */
const WALL_THICK = 1.2;       // épaisseur d'une paroi (latérale et de fond) — 3 périmètres à 0.4mm de buse, fin sans fragiliser une paroi basse non porteuse
const CLEARANCE = 1.2;        // léger jeu latéral supplémentaire pour éviter de forcer
const DEPTH_CLEARANCE = 1.0;  // jeu longitudinal minimal, le boîtier reste facile à insérer
const BASE_THICK = 1.2;       // socle plein aminci, soit 6 couches à 0.20 mm
const WALL_HEIGHT = 12;       // hauteur basse à l'avant : le support reste discret
const REAR_WALL_HEIGHT = 28;  // appui arrière plus haut : les boîtiers restent mieux alignés
const REAR_RISE_LENGTH = 55;  // pente plus longue pour adoucir la jonction entre la partie basse et l'appui arrière

function computeDimensions(c, count){
  const slotPitch = c.caseThickness + CLEARANCE + WALL_THICK;
  const width = count * slotPitch + WALL_THICK;
  // Le support ne dépasse le boîtier que du jeu utile et de la paroi arrière.
  // Il reste ainsi propre même lorsque les jaquettes sont orientées dans l'autre sens.
  const depth = c.caseDepth + DEPTH_CLEARANCE + WALL_THICK;
  return {
    count, slotPitch, width, depth,
    wallHeight: WALL_HEIGHT,
    rearWallHeight: REAR_WALL_HEIGHT,
    rearRiseLength: REAR_RISE_LENGTH,
    caseThickness: c.caseThickness,
    caseDepth: c.caseDepth,
  };
}

// Toute la pièce reste comprise dans la profondeur annoncée. La paroi arrière
// occupe la dernière tranche du socle au lieu d'être ajoutée au-delà de celui-ci.
function computeDepthLayout(dims){
  const frontZ = -dims.depth / 2;
  const backZ = dims.depth / 2;
  const backWallFrontZ = backZ - WALL_THICK;
  const riseStartZ = Math.max(frontZ, backWallFrontZ - dims.rearRiseLength);
  return { frontZ, riseStartZ, backWallFrontZ, backZ };
}

/* =========================================================
   GEOMETRIE PARTAGÉE
   Un socle plat + une rangée de séparateurs bas à l'avant,
   qui montent progressivement sur la partie arrière. Le profil
   garde une entrée discrète tout en guidant les boîtiers plus
   haut pour limiter leur inclinaison.
   ========================================================= */
/* =========================================================
   PROFIL EN PEIGNE (vue de profil, plan X/Y)
   Le socle et les parois sont un seul contour 2D fermé,
   extrudé une seule fois sur la profondeur. Ça évite que le
   socle et chaque paroi soient des solides séparés qui se
   touchent sur le même plan — source des faces internes
   coplanaires visibles dans le slicer.
   ========================================================= */
function buildCombProfile(dims, wallHeight = dims.wallHeight){
  const numWalls = dims.count + 1;
  const startX = -dims.width/2 + WALL_THICK/2;
  const halfBase = dims.width/2;
  const topBase = BASE_THICK;
  const topWall = BASE_THICK + wallHeight;

  // On construit le contour en partant du coin bas-gauche, en suivant le bord
  // du socle puis en montant/descendant sur chaque dent, jusqu'au coin bas-droit,
  // puis on referme par le dessous.
  const pts = [];
  pts.push([-halfBase, 0]); // bas-gauche

  for(let i=0; i<numWalls; i++){
    const x = startX + i * dims.slotPitch;
    const xL = x - WALL_THICK/2;
    const xR = x + WALL_THICK/2;
    pts.push([xL, topBase]);
    pts.push([xL, topWall]);
    pts.push([xR, topWall]);
    pts.push([xR, topBase]);
  }

  pts.push([halfBase, 0]); // bas-droit

  // Le contour tel que construit (de gauche à droite, par-dessus chaque dent)
  // est parcouru dans le sens horaire (CW). On l'inverse pour qu'il soit en
  // sens anti-horaire (CCW) : la triangulation et l'extrusion latérale qui
  // suivent supposent toutes les deux un contour CCW pour produire des
  // normales orientées vers l'extérieur.
  pts.reverse();

  return pts; // contour fermé implicitement (bas-droit -> bas-gauche en suivant y=0)
}

// Triangulation par ear clipping : fonctionne pour tout polygone simple
// (sans trou), y compris non-convexe comme notre profil en peigne. La
// triangulation en éventail naïve ne suffit pas ici car le contour a des
// creux (entre deux dents) qu'un simple éventail depuis un coin traverserait.
function crossZ2D(o,a,b){ return (a[0]-o[0])*(b[1]-o[1]) - (a[1]-o[1])*(b[0]-o[0]); }

function pointInTriangle2D(p, a, b, c){
  const d1 = crossZ2D(a,b,p), d2 = crossZ2D(b,c,p), d3 = crossZ2D(c,a,p);
  const hasNeg = (d1<0)||(d2<0)||(d3<0);
  const hasPos = (d1>0)||(d2>0)||(d3>0);
  return !(hasNeg && hasPos);
}

function signedArea2D(pts){
  let s = 0;
  for(let i=0;i<pts.length;i++){
    const [x1,y1] = pts[i], [x2,y2] = pts[(i+1)%pts.length];
    s += (x1*y2 - x2*y1);
  }
  return s/2;
}

function triangulatePolygon(polygon){
  let pts = polygon.map(p => ({p}));
  if(signedArea2D(polygon) < 0) pts.reverse(); // s'assurer du sens CCW

  const tris = [];
  let guard = 0;
  while(pts.length > 3 && guard < 10000){
    guard++;
    let earFound = false;
    for(let i=0; i<pts.length; i++){
      const prev = pts[(i-1+pts.length)%pts.length];
      const curr = pts[i];
      const next = pts[(i+1)%pts.length];
      const cross = crossZ2D(prev.p, curr.p, next.p);
      if(cross <= 1e-9) continue; // sommet réflexe, pas une oreille valide

      let isEar = true;
      for(let j=0; j<pts.length; j++){
        if(j===i || pts[j]===prev || pts[j]===next) continue;
        if(pointInTriangle2D(pts[j].p, prev.p, curr.p, next.p)){ isEar = false; break; }
      }
      if(isEar){
        tris.push([prev.p, curr.p, next.p]);
        pts.splice(i, 1);
        earFound = true;
        break;
      }
    }
    if(!earFound) break; // sécurité : polygone dégénéré, on arrête plutôt que boucler
  }
  if(pts.length === 3) tris.push([pts[0].p, pts[1].p, pts[2].p]);
  return tris;
}

// Maillage exporté en STL : une seule enveloppe fermée, sans face interne.
// À la jonction avec la paroi arrière (z1), seules les ouvertures entre les
// séparateurs reçoivent une face ; là où un séparateur ou le socle rejoint la
// paroi, la matière est continue et aucune face n'est créée.
function buildTriangleList(dims){
  const triangles = [];
  const lowProfile = buildCombProfile(dims, dims.wallHeight);
  const highProfile = buildCombProfile(dims, dims.rearWallHeight);
  const { frontZ:z0, riseStartZ:zRise, backWallFrontZ:z1, backZ:z2 } = computeDepthLayout(dims);
  const at = (p, z) => [p[0], p[1], z];

  // Face avant
  triangulatePolygon(lowProfile).forEach(([a,b,c])=>{
    triangles.push([at(a,z0), at(c,z0), at(b,z0)]);
  });

  // Socle et séparateurs, de l'avant jusqu'à la paroi arrière
  function connectProfiles(profileA, zA, profileB, zB){
    for(let i=0; i<profileA.length; i++){
      const next = (i+1) % profileA.length;
      const a = at(profileA[i],zA), b = at(profileA[next],zA);
      const c = at(profileB[next],zB), d = at(profileB[i],zB);
      triangles.push([a,b,c],[a,c,d]);
    }
  }
  connectProfiles(lowProfile, z0, lowProfile, zRise);
  connectProfiles(lowProfile, zRise, highProfile, z1);

  // Le profil va du coin bas-droit au coin bas-gauche. Chaque dent y occupe
  // 4 points : bas-droit, haut-droit, haut-gauche, bas-gauche.
  const bottomRight = highProfile[0];
  const bottomLeft = highProfile[highProfile.length-1];
  const teeth = [];
  for(let i=1; i<highProfile.length-1; i+=4) teeth.push(highProfile.slice(i, i+4));

  // Fond de chaque emplacement (face avant de la paroi arrière)
  for(let i=0; i<teeth.length-1; i++){
    const [rightBase, rightTop] = [teeth[i][3], teeth[i][2]];
    const [leftBase, leftTop] = [teeth[i+1][0], teeth[i+1][1]];
    triangles.push([at(leftBase,z1), at(rightTop,z1), at(rightBase,z1)]);
    triangles.push([at(leftBase,z1), at(leftTop,z1), at(rightTop,z1)]);
  }

  // Dessus, côtés, dessous et dos de la paroi arrière. Les arêtes côté z1
  // reprennent tous les points du profil pour que les triangles se rejoignent
  // exactement.
  const firstTooth = teeth[0], lastTooth = teeth[teeth.length-1];
  const topRight = firstTooth[1], topLeft = lastTooth[2];
  function wallStrip(points){
    const start = points[0], end = points[points.length-1];
    for(let i=0; i<points.length-1; i++){
      triangles.push([at(points[i],z1), at(points[i+1],z1), at(start,z2)]);
    }
    triangles.push([at(end,z1), at(end,z2), at(start,z2)]);
  }
  wallStrip([bottomRight, firstTooth[0], topRight]);              // côté droit
  wallStrip(teeth.flatMap(tooth => [tooth[1], tooth[2]]));        // dessus
  wallStrip([topLeft, lastTooth[3], bottomLeft]);                 // côté gauche
  wallStrip([bottomLeft, bottomRight]);                           // dessous
  triangles.push([at(bottomLeft,z2), at(bottomRight,z2), at(topRight,z2)]);
  triangles.push([at(bottomLeft,z2), at(topRight,z2), at(topLeft,z2)]);

  return triangles;
}

// Même pièce que le STL, découpée en morceaux convexes pour l'aperçu 3D.
// Chaque face liste ses sommets (sens anti-horaire vu de l'extérieur) et, pour
// chaque côté, 1 si c'est une vraie arête de la pièce, 0 si c'est une simple
// jonction entre deux morceaux, à ne pas tracer. Les faces internes sont omises.
function buildPreviewPieces(dims){
  const { frontZ:z0, riseStartZ:zR, backWallFrontZ:z1, backZ:z2 } = computeDepthLayout(dims);
  const half = dims.width / 2;
  const floor = BASE_THICK, low = floor + dims.wallHeight, high = floor + dims.rearWallHeight;
  const face = (pts, edges) => ({ pts, edges });

  const walls = Array.from({ length: dims.count + 1 }, (_, i) => {
    const xL = -half + i * dims.slotPitch;
    return { xL, xR: xL + WALL_THICK };
  });
  const slots = walls.slice(1).map((wall, i) => ({ xL: walls[i].xR, xR: wall.xL }));

  const frontTop = walls.flatMap(({ xL, xR }) => [[xL,floor,z0], [xR,floor,z0]]);
  const base = [
    // Avant : le bord haut n'est une arête qu'entre les séparateurs
    face([[-half,0,z0], ...frontTop, [half,0,z0]], [0, ...frontTop.map((_, i) => i % 2), 1]),
    face([[-half,0,z0], [half,0,z0], [half,0,z1], [-half,0,z1]], [1,1,0,1]),
    face([[-half,0,z1], [-half,floor,z1], [-half,floor,z0], [-half,0,z0]], [0,0,1,1]),
    face([[half,0,z0], [half,floor,z0], [half,floor,z1], [half,0,z1]], [1,0,0,1]),
    ...slots.map(({ xL, xR }) => face([[xL,floor,z0], [xL,floor,z1], [xR,floor,z1], [xR,floor,z0]], [1,1,1,1])),
  ];

  const separators = walls.map(({ xL, xR }, i) => {
    // Les côtés extérieurs prolongent le socle et la paroi : pas d'arête à la jonction
    const inL = i > 0 ? 1 : 0, inR = i < walls.length - 1 ? 1 : 0;
    return {
      x: (xL + xR) / 2,
      front: [
        face([[xL,floor,z0], [xL,low,z0], [xR,low,z0], [xR,floor,z0]], [1,1,1,0]),
        face([[xL,low,z0], [xL,low,zR], [xR,low,zR], [xR,low,z0]], [1,1,1,1]),
        face([[xL,floor,zR], [xL,low,zR], [xL,low,z0], [xL,floor,z0]], [0,1,1,inL]),
        face([[xR,floor,z0], [xR,low,z0], [xR,low,zR], [xR,floor,zR]], [1,1,0,inR]),
      ],
      rear: [
        face([[xL,low,zR], [xL,high,z1], [xR,high,z1], [xR,low,zR]], [1,1,1,1]),
        face([[xL,floor,z1], [xL,high,z1], [xL,low,zR], [xL,floor,zR]], [inL,1,0,inL]),
        face([[xR,floor,zR], [xR,low,zR], [xR,high,z1], [xR,floor,z1]], [0,1,inR,inR]),
      ],
    };
  });

  const backWall = [
    ...slots.map(({ xL, xR }) => face([[xL,floor,z1], [xL,high,z1], [xR,high,z1], [xR,floor,z1]], [1,1,1,1])),
    face([[-half,high,z1], [-half,high,z2], [half,high,z2], [half,high,z1]], [1,1,1,1]),
    face([[half,0,z2], [half,high,z2], [-half,high,z2], [-half,0,z2]], [1,1,1,1]),
    face([[-half,0,z2], [-half,high,z2], [-half,high,z1], [-half,0,z1]], [1,1,0,1]),
    face([[half,0,z1], [half,high,z1], [half,high,z2], [half,0,z2]], [0,1,1,1]),
    face([[-half,0,z1], [half,0,z1], [half,0,z2], [-half,0,z2]], [0,1,1,1]),
  ];

  return { base, separators, backWall };
}

/* =========================================================
   ENCODAGE STL BINAIRE
   ========================================================= */
function encodeSTL(triangles){
  // Permutation d'axes : dans notre repère de modélisation, Y est "le haut" (le sens
  // où le socle est épais et où les parois montent). Les slicers et imprimantes 3D
  // attendent que Z soit l'axe vertical. On échange donc Y et Z avant l'écriture du
  // fichier, pour que le modèle repose à plat sur le plateau au lieu d'être debout.
  function toPrinterAxes(p){
    return [p[0], p[2], p[1]]; // (x, y, z) -> (x, z, y)
  }

  const triCount = triangles.length;
  const buffer = new ArrayBuffer(84 + triCount*50);
  const view = new DataView(buffer);
  view.setUint32(80, triCount, true);

  let offset = 84;
  triangles.forEach(tri=>{
    const [a0,b0,c0] = tri;
    // Le swap (x,y,z)->(x,z,y) est une réflexion (déterminant -1) : elle inverse la
    // chiralité du triangle. On compense en échangeant b et c, pour que la normale
    // calculée par produit vectoriel reste orientée vers l'extérieur de la pièce.
    const a = toPrinterAxes(a0), b = toPrinterAxes(c0), c = toPrinterAxes(b0);
    const u = [b[0]-a[0], b[1]-a[1], b[2]-a[2]];
    const w = [c[0]-a[0], c[1]-a[1], c[2]-a[2]];
    const n = [u[1]*w[2]-u[2]*w[1], u[2]*w[0]-u[0]*w[2], u[0]*w[1]-u[1]*w[0]];
    const len = Math.sqrt(n[0]*n[0]+n[1]*n[1]+n[2]*n[2]) || 1;
    view.setFloat32(offset, n[0]/len, true); offset+=4;
    view.setFloat32(offset, n[1]/len, true); offset+=4;
    view.setFloat32(offset, n[2]/len, true); offset+=4;
    [a,b,c].forEach(p=>{
      view.setFloat32(offset, p[0], true); offset+=4;
      view.setFloat32(offset, p[1], true); offset+=4;
      view.setFloat32(offset, p[2], true); offset+=4;
    });
    offset += 2;
  });

  return buffer;
}

// Permet aux tests Node de charger ce fichier ; sans effet dans le navigateur.
if(typeof module !== 'undefined'){
  module.exports = { PLATFORMS, WALL_THICK, BASE_THICK, computeDimensions, buildTriangleList, buildPreviewPieces, encodeSTL };
}
