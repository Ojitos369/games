// Geometría del tablero de No te enojes, sin DOM: la comparten la vista plana, la 3D y las pruebas.
// Tablero de brazos (de 4 a 12). Una casilla mide 100 unidades; cada vista gira para dejar tu casa abajo.
/** Se avanza hacia la derecha desde la casa de abajo. Centros de las casillas: ring en orden de avance, lanes[brazo] y homes[brazo]. */
export function layout(arms, bottom = 0, side = 4) {
  const inner = 150 / Math.tan(Math.PI / arms); const angle = (arm) => Math.PI - ((arm - bottom) * 2 * Math.PI) / arms;
  // La casa va entre dos brazos, a la distancia en que su círculo libra los dos; el tablero llega hasta donde haga falta.
  const scale = Math.max(0.88, 0.5 + 3 / arms); const house = 118 * scale; const home = (150 + house) / Math.sin(Math.PI / arms) + 19200 / arms ** 4;
  const half = arms === 4 ? Math.max(inner + side * 100 + 12, home / Math.SQRT2 + house + 18) : Math.max(home + house, Math.hypot(inner + side * 100 - 6, 144)) + 18; // con 4 el tablero es cuadrado; con más, redondo
  const at = (turn, side, out) => [out * Math.sin(turn) - side * Math.cos(turn), -side * Math.sin(turn) - out * Math.cos(turn)];
  const all = Array.from({ length: arms }, (_, arm) => angle(arm)); const rows = Array.from({ length: side }, (_, row) => 50 + row * 100);
  return { half, inner, scale, house, ring: all.flatMap((turn) => [...rows.map((row) => at(turn, -100, inner + row)), at(turn, 0, inner + rows.at(-1)), ...rows.toReversed().map((row) => at(turn, 100, inner + row))]),
    lanes: all.map((turn) => rows.slice(0, -1).toReversed().map((row) => at(turn, 0, inner + row))), goals: all.map((turn) => at(turn, 0, inner - 78)), turns: all,
    homes: all.map((turn) => { const mid = turn - Math.PI / arms; const gap = 50 * scale; return { center: at(mid, 0, home), slots: [[-1, 1], [1, 1], [-1, -1], [1, -1]].map(([x, y]) => at(mid, x * gap, home + y * gap)) }; }) };
}
