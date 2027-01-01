const STYLE_ID = 'race-game-style';
const ink = '#252239';
const COLORS = ['#ef6f61', '#46a6a0', '#f0b84d', '#7146ed'];

function addStyle() {
  if (document.getElementById(STYLE_ID)) return;
  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = `
    .race-game{--ink:#252239;--cream:#fffaf0;--violet:#7146ed;--soft:#f2eadb;color:var(--ink);font:500 15px/1.35 ui-rounded,"Trebuchet MS",system-ui,sans-serif;max-width:980px;margin:auto;padding:12px;background:var(--cream)}
    .race-game *{box-sizing:border-box}.race-head,.race-card,.race-board,.race-help{border:2px solid var(--ink);border-radius:22px;background:#fffdf8;box-shadow:4px 4px 0 var(--ink)}
    .race-head{padding:18px;display:flex;gap:14px;justify-content:space-between;align-items:flex-start;margin-bottom:16px}.race-kicker{color:var(--violet);font-weight:900;text-transform:uppercase;letter-spacing:.08em;font-size:12px}.race-title{margin:2px 0;font-size:clamp(24px,7vw,40px);line-height:1}.race-sub{margin:8px 0 0;color:#625b73}.race-room{background:#f0e9ff;border:2px solid var(--violet);border-radius:14px;padding:10px;text-align:center;min-width:100px}.race-room small{display:block;font-size:11px}.race-layout{display:grid;grid-template-columns:minmax(0,1fr) 290px;gap:16px}.race-board{padding:10px;overflow:hidden;background:#f8f0df}.race-svg{display:block;width:100%;height:auto}.race-cells rect{fill:#fffdf8;stroke:var(--ink);stroke-width:2}.race-cells text{font-size:12px;font-weight:800;fill:var(--ink);text-anchor:middle;dominant-baseline:central}.race-arrow{fill:none;stroke:var(--violet);stroke-width:4;stroke-linecap:round;stroke-dasharray:7 6}.race-side{display:grid;gap:12px;align-content:start}.race-card{padding:14px}.race-card h2{font-size:17px;margin:0 0 10px}.race-player{display:flex;align-items:center;gap:8px;margin:8px 0}.race-dot{width:16px;height:16px;border:2px solid var(--ink);border-radius:50%;flex:none}.race-player strong{font-size:14px}.race-you{margin-left:auto;background:#f0e9ff;border-radius:8px;padding:2px 6px;font-size:11px}.race-die{font-size:34px;font-weight:900;color:var(--violet);text-align:center;min-height:44px}.race-actions{display:grid;grid-template-columns:repeat(2,1fr);gap:8px}.race-actions button,.race-piece{font:inherit;border:2px solid var(--ink);border-radius:12px;background:#fff;min-height:42px;cursor:pointer;color:var(--ink);font-weight:800}.race-actions button:hover,.race-piece:hover{transform:translateY(-1px);background:#f0e9ff}.race-actions .primary{grid-column:1/-1;background:var(--violet);color:#fff;border-color:var(--ink)}.race-actions button:disabled{opacity:.45;cursor:not-allowed}.race-piece{display:flex;align-items:center;gap:7px;width:100%;padding:8px;text-align:left;margin:6px 0}.race-piece[aria-pressed=true]{outline:3px solid var(--violet);background:#f0e9ff}.race-piece em{font-style:normal;margin-left:auto;color:#625b73;font-size:12px}.race-status{margin:0;font-size:14px}.race-help{margin-top:16px;padding:14px;background:#fff3c9;font-size:13px}.race-home{fill:#fff3c9;stroke:var(--ink);stroke-width:2}.race-start{fill:#dff4ec;stroke:var(--ink);stroke-width:2}.race-goal{fill:#7146ed;stroke:var(--ink);stroke-width:2}.race-svg text.goal-text{fill:#fff;font-size:13px;font-weight:900;text-anchor:middle}.race-token{stroke:var(--ink);stroke-width:2}
    @media(max-width:680px){.race-game{padding:8px}.race-head{padding:14px;box-shadow:3px 3px 0 var(--ink)}.race-head{align-items:center}.race-room{min-width:78px}.race-layout{display:flex;flex-direction:column}.race-board{order:0;padding:6px}.race-side{order:1}.race-card{box-shadow:3px 3px 0 var(--ink)}.race-actions{grid-template-columns:repeat(2,1fr)}.race-actions .primary{grid-column:1/-1}}
  `;
  document.head.appendChild(style);
}

function el(tag, text, cls) { const node = document.createElement(tag); if (text != null) node.textContent = text; if (cls) node.className = cls; return node; }
function esc(value) { return String(value).replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char])); }

function boardSvg(g) {
  const points = Array.from({ length: 33 }, (_, i) => {
    const angle = -Math.PI / 2 + i * (Math.PI * 2 / 32);
    return { x: 200 + Math.cos(angle) * 138, y: 170 + Math.sin(angle) * 112 };
  });
  const cells = points.map((point, i) => `<g class="race-cells"><rect x="${point.x - 15}" y="${point.y - 15}" width="30" height="30" rx="9"/><text x="${point.x}" y="${point.y}">${i}</text></g>`).join('');
  const lines = [[0,8],[16,24]].map(([from,to]) => `<path class="race-arrow" d="M ${points[from].x} ${points[from].y} Q 200 170 ${points[to].x} ${points[to].y}"/>`).join('');
  const tokens = g.pieces.map((group, player) => group.map((pos, piece) => pos >= 0 && pos < g.max ? `<circle class="race-token" cx="${points[pos].x + (piece % 2 ? 7 : -7)}" cy="${points[pos].y + (piece > 1 ? 7 : -7)}" r="7" fill="${COLORS[player]}"/>` : '').join('')).join('');
  return `<svg class="race-svg" viewBox="0 0 400 340" role="img" aria-label="Circuito ilustrado de Carrera al nido"><path d="M 200 58 C 290 58 350 110 350 170 C 350 230 290 282 200 282 C 110 282 50 230 50 170 C 50 110 110 58 200 58Z" fill="#efe4cf" stroke="${ink}" stroke-width="3"/><ellipse class="race-home" cx="200" cy="170" rx="35" ry="28"/><text x="200" y="175" text-anchor="middle" font-size="13" font-weight="900" fill="${ink}">SALIDAS</text><path class="race-goal" d="M 178 151 L 222 151 L 222 189 L 178 189Z"/><text class="goal-text" x="200" y="175">NIDO</text>${lines}${cells}${tokens}<path class="race-start" d="M 74 136 L 105 136 L 105 166 L 74 166Z"/><text x="89" y="155" text-anchor="middle" font-size="11" font-weight="900" fill="${ink}">INICIO</text></svg>`;
}

export function render(elRoot, g, ctx) {
  addStyle();
  const selectedKey = `${ctx.id}:race-piece`;
  const selected = Number(elRoot.dataset[selectedKey] || 0);
  const meIndex = g.players.findIndex(player => player.id === ctx.id);
  const me = g.players[meIndex];
  elRoot.replaceChildren();
  const root = el('section', null, 'race-game');
  const head = el('header', null, 'race-head');
  const heading = el('div'); heading.append(el('div', 'JUEGO LIBRE · SIN TURNOS', 'race-kicker'), el('h1', g.title, 'race-title'), el('p', g.subtitle, 'race-sub'));
  const room = el('div', null, 'race-room'); room.append(el('small', 'SALA'), el('strong', 'Carrera')); head.append(heading, room);
  root.append(head);
  const layout = el('div', null, 'race-layout');
  const board = el('div', null, 'race-board'); board.innerHTML = boardSvg(g); layout.append(board);
  const side = el('aside', null, 'race-side');
  const people = el('section', null, 'race-card'); people.append(el('h2', 'En la sala'));
  g.players.forEach((player, index) => { const row = el('div', null, 'race-player'); const dot = el('span', null, 'race-dot'); dot.style.background = COLORS[index]; row.append(dot, el('strong', player.name)); if (index === meIndex) row.append(el('span', 'tú', 'race-you')); people.append(row); });
  const pieces = el('section', null, 'race-card'); pieces.append(el('h2', `Tus fichas · ${me?.name || ''}`));
  for (let piece = 0; piece < 4; piece += 1) { const pos = g.pieces[meIndex]?.[piece] ?? -1; const button = el('button', null, 'race-piece'); button.type = 'button'; button.setAttribute('aria-pressed', String(piece === selected)); const dot = el('span', null, 'race-dot'); dot.style.background = COLORS[meIndex] || '#7146ed'; button.append(dot, el('span', `Ficha ${piece + 1}`), el('em', pos < 0 ? 'casa' : pos === g.max ? 'nido' : `casilla ${pos}`)); button.addEventListener('click', () => { elRoot.dataset[selectedKey] = piece; render(elRoot, g, ctx); }); pieces.append(button); }
  const controls = el('section', null, 'race-card'); controls.append(el('h2', 'Decide el movimiento')); const die = el('div', g.die ? `🎲 ${g.die}` : '🎲 —', 'race-die'); controls.append(die);
  const buttons = el('div', null, 'race-actions'); const roll = el('button', 'Tirar dado 1–8', 'primary'); roll.type = 'button'; roll.addEventListener('click', () => ctx.send({ type: 'roll' })); buttons.append(roll);
  [[1,'Avanzar'],[-1,'Retroceder']].forEach(([direction,label]) => { const button = el('button', `${label} 1`, ''); button.type='button'; button.addEventListener('click', () => ctx.send({ type:'move', piece:selected, steps:direction })); buttons.append(button); });
  const toHome = el('button', 'Regresar a casa'); toHome.type='button'; toHome.addEventListener('click', () => ctx.send({ type:'move', piece:selected, to:'home' })); buttons.append(toHome);
  const undo = el('button', 'Deshacer'); undo.type='button'; undo.disabled = !g.canUndo; undo.addEventListener('click', () => ctx.send({ type:'undo' })); buttons.append(undo); controls.append(buttons, el('p', g.lastAction, 'race-status'));
  side.append(people, pieces, controls); layout.append(side); root.append(layout); root.append(el('p', 'Atajos violetas: el circuito permite saltar entre caminos. Puedes tocar cualquier ficha, elegir a dónde va y apilar fichas en una misma casilla.', 'race-help')); elRoot.append(root);
}
