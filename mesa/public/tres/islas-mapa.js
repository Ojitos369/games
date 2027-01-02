// Isla de hexágonos: geometría pura y datos que comparten el motor (games/islas.mjs), la mesa plana y la escena 3D.
// Un hexágono mide 1 del centro a la punta y tiene una punta hacia arriba. x crece a la derecha y z hacia quien mira.
export const RES = ['madera', 'arcilla', 'lana', 'trigo', 'mineral'];
export const LAND = { madera: 'Bosque', arcilla: 'Colina', lana: 'Pasto', trigo: 'Trigal', mineral: 'Montaña', desierto: 'Desierto' };
export const COST = { road: { madera: 1, arcilla: 1 }, town: { madera: 1, arcilla: 1, lana: 1, trigo: 1 }, city: { trigo: 2, mineral: 3 }, dev: { lana: 1, trigo: 1, mineral: 1 } };
export const STOCK = { road: 15, town: 5, city: 4 };
export const DEV = { knight: 'Caballero', point: 'Punto de victoria', roads: 'Dos caminos', plenty: 'Cosecha', monopoly: 'Monopolio' };
/** Puntitos de una ficha: combinaciones de dos dados que dan ese número. */
export const pipsOf = (number) => 6 - Math.abs(7 - number);

const maps = new Map();
/**
 * Mapa de radio n (2: 19 hexágonos, 3: 37). Vértices y aristas son únicos aunque los compartan varios hexágonos.
 * hexes: {x, z, nodes, edges, near} · nodes: {x, z, hexes, edges, near} · edges: {x, z, a, b, hexes, turn}
 * coast: aristas de la orilla en orden, {edge, out} con out = dirección hacia el mar.
 */
export function islandMap(n) {
  if (maps.has(n)) return maps.get(n);
  const hexes = []; const nodes = []; const edges = []; const nodeAt = new Map(); const edgeAt = new Map(); const W = Math.sqrt(3);
  for (let r = -n; r <= n; r++) for (let q = Math.max(-n, -n - r); q <= Math.min(n, n - r); q++) hexes.push({ x: W * (q + r / 2), z: 1.5 * r, nodes: [], edges: [], near: [] });
  hexes.forEach((hex, index) => {
    for (let side = 0; side < 6; side++) {
      const angle = Math.PI / 6 + (side * Math.PI) / 3; const x = hex.x + Math.cos(angle); const z = hex.z + Math.sin(angle); const key = `${Math.round(x * 50)},${Math.round(z * 50)}`;
      if (!nodeAt.has(key)) { nodeAt.set(key, nodes.length); nodes.push({ x, z, hexes: [], edges: [], near: [] }); }
      const node = nodeAt.get(key); hex.nodes.push(node); nodes[node].hexes.push(index);
    }
    for (let side = 0; side < 6; side++) {
      const [a, b] = [hex.nodes[side], hex.nodes[(side + 1) % 6]].sort((one, two) => one - two); const key = `${a}-${b}`;
      if (!edgeAt.has(key)) {
        edgeAt.set(key, edges.length); const [p, q] = [nodes[a], nodes[b]]; const edge = edges.length;
        edges.push({ x: (p.x + q.x) / 2, z: (p.z + q.z) / 2, a, b, hexes: [], turn: Math.atan2(-(q.z - p.z), q.x - p.x) });
        p.edges.push(edge); q.edges.push(edge); p.near.push(b); q.near.push(a);
      }
      const edge = edgeAt.get(key); hex.edges.push(edge); edges[edge].hexes.push(index);
    }
  });
  for (const { hexes: [a, b] } of edges) if (b !== undefined) { hexes[a].near.push(b); hexes[b].near.push(a); }
  const coast = edges.flatMap((edge, index) => { if (edge.hexes.length > 1) return []; const hex = hexes[edge.hexes[0]]; const far = Math.hypot(edge.x - hex.x, edge.z - hex.z); return [{ edge: index, out: [(edge.x - hex.x) / far, (edge.z - hex.z) / far] }]; })
    .sort((one, two) => Math.atan2(edges[one.edge].z, edges[one.edge].x) - Math.atan2(edges[two.edge].z, edges[two.edge].x));
  const map = { n, hexes, nodes, edges, coast, width: W * (2 * n + 1), depth: 3 * n + 2 };
  maps.set(n, map); return map;
}

/** Dibujos propios en una cuadrícula de 24: [color, trazo]. Sirven igual en SVG y en canvas (Path2D). */
export const ART = {
  madera: [['#6f4420', 'M4 12.500h13v8H4a4 4 0 0 1 0-8z'], ['#e9c48d', 'M17 12.500a3 4 0 0 1 0 8a3 4 0 0 1 0-8z'], ['#b57a3f', 'M17 14.700a1.300 1.800 0 0 1 0 3.600a1.300 1.800 0 0 1 0-3.600z'], ['#8a5629', 'M7 4h11v8H7a4 4 0 0 1 0-8z'], ['#f3d3a1', 'M18 4a3 4 0 0 1 0 8a3 4 0 0 1 0-8z'], ['#b57a3f', 'M18 6.200a1.300 1.800 0 0 1 0 3.600a1.300 1.800 0 0 1 0-3.600z']],
  arcilla: [['#7d2f16', 'M2 13h9.500v7H2zM12.500 13H22v7h-9.500zM7 5h10v7H7z'], ['#d9734a', 'M2 13h9.500v5H2zM12.500 13H22v5h-9.500zM7 5h10v5H7z'], ['#f09a72', 'M3 13.800h7.500v1.200H3zM13.500 13.800H21V15h-7.500zM8 5.800h8V7H8z']],
  lana: [['#3b3a3f', 'M8 16h2v5H8zM14 16h2v5h-2z'], ['#ffffff', 'M7 8.500a3.500 3.500 0 0 1 5-2.300a3.500 3.500 0 0 1 5 1.300a3.600 3.600 0 0 1 2.500 5.500a3.500 3.500 0 0 1-4 4.300a5 5 0 0 1-6.500 0A3.500 3.500 0 0 1 5 13.500a3.500 3.500 0 0 1 2-5z'], ['#3b3a3f', 'M3 8.500c1.500-1.500 4.500-1.300 5.300.5c.8 2-.3 4.800-2.300 4.800S2.300 11 3 8.500z'], ['#ffffff', 'M4.700 9.800a.7.7 0 0 1 1.400 0a.7.7 0 0 1-1.400 0z']],
  trigo: [['#8a5a06', 'M11.300 10h1.400v12h-1.400z'], ['#ffd75a', 'M12 1.500c2 2 2 4.500 0 6.500c-2-2-2-4.500 0-6.500zM11.500 11.500c-3 .2-4.800-1.500-5-4.500c3-.2 4.800 1.500 5 4.500zM12.500 11.500c3 .2 4.800-1.500 5-4.500c-3-.2-4.800 1.500-5 4.500zM11.500 16.500c-3 .2-4.800-1.500-5-4.500c3-.2 4.800 1.500 5 4.500zM12.500 16.500c3 .2 4.800-1.500 5-4.500c-3-.2-4.800 1.500-5 4.500z']],
  mineral: [['#4b5665', 'M2 19l3-9 5-5 7 2 5 7-1 6-9 1z'], ['#93a1b3', 'M5 10l5-5 2 6-5 4z'], ['#c9d3de', 'M10 5l7 2-5 4z'], ['#6f7d8f', 'M12 11l5-4 5 7-6 3z'], ['#7dd3e8', 'M7 15l5-4 4 6-4 3z']],
};
export const TONE = { madera: '#2c6b3c', arcilla: '#b9562f', lana: '#86bd4c', trigo: '#e2a722', mineral: '#73808f', desierto: '#dcc07f' };
