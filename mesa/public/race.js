const NS = 'http://www.w3.org/2000/svg';
const STYLE = 'race-game-style';
let ui = { actor: null, playerId: null, piece: 0, steps: 1 };

function element(tag, text, cls) {
  const node = document.createElement(tag);
  if (text != null) node.textContent = text;
  if (cls) node.className = cls;
  return node;
}

function svg(tag, attrs = {}, text) {
  const node = document.createElementNS(NS, tag);
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, String(value));
  if (text != null) node.textContent = text;
  return node;
}

function color(player) {
  return /^#[0-9a-f]{6}$/i.test(player?.color) ? player.color : '#7146ed';
}

function style() {
  if (document.getElementById(STYLE)) return;
  const node = element('style');
  node.id = STYLE;
  node.textContent = `
    .race-game{--ink:#252239;--cream:#fffaf0;--violet:#7146ed;color:var(--ink);background:var(--cream);font:500 15px/1.4 system-ui,sans-serif;border-radius:20px;padding:12px;max-width:900px;margin:auto}
    .race-game *{box-sizing:border-box}
    .race-game .race-panel{background:#fffdf8;border:2px solid var(--ink);border-radius:18px;box-shadow:3px 3px 0 var(--ink);padding:14px;min-width:0}
    .race-game h1,.race-game h2,.race-game p{margin:0}
    .race-game h1{font-size:clamp(25px,6vw,40px);line-height:1.08}
    .race-game h2{font-size:18px;margin-bottom:9px}
    .race-game .race-kicker{font-size:11px;font-weight:800;letter-spacing:.1em;color:var(--violet);text-transform:uppercase}
    .race-game .race-header{display:grid;gap:5px;margin-bottom:14px}
    .race-game .race-layout{display:grid;grid-template-columns:minmax(0,1fr) minmax(220px, .7fr);gap:14px;align-items:start}
    .race-game .race-controls{display:grid;gap:12px;min-width:0}
    .race-game .race-board{width:100%;display:block;height:auto}
    .race-game .race-cell{cursor:pointer}
    .race-game .race-cell:focus>rect,.race-game .race-cell:hover>rect{stroke:var(--violet);stroke-width:3}
    .race-game .race-token{cursor:pointer}
    .race-game .race-token:focus circle{stroke:var(--violet);stroke-width:3}
    .race-game .race-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}
    .race-game button,.race-game select,.race-game input{font:inherit;color:var(--ink);border:2px solid var(--ink);border-radius:10px;background:#fff;min-height:42px;padding:7px 10px;min-width:0}
    .race-game button{cursor:pointer;font-weight:700}
    .race-game button:hover:not(:disabled){background:#eee7ff}
    .race-game button:focus-visible,.race-game select:focus-visible,.race-game input:focus-visible{outline:3px solid var(--violet);outline-offset:2px}
    .race-game button[aria-pressed=true]{background:#eee7ff;box-shadow:inset 0 0 0 2px var(--violet)}
    .race-game button:disabled{opacity:.5;cursor:default}
    .race-game button.race-primary{background:var(--violet);color:white}
    .race-game label{display:grid;gap:4px;font-weight:700;margin-bottom:8px}
    .race-game .race-note{font-size:13px;color:#554e65}
    .race-game .race-status{margin-top:10px;overflow-wrap:anywhere}
    .race-game .race-dot{display:inline-block;width:13px;height:13px;border:2px solid var(--ink);border-radius:50%;margin-right:5px}
    @media(max-width:640px){.race-game{padding:7px}.race-game .race-layout{display:flex;flex-direction:column}.race-game .race-layout>*{width:100%}.race-game .race-panel{padding:10px}.race-game .race-controls{order:-1}}
  `;
  document.head.append(node);
}

function board(g, selection, select, move) {
  const root = svg('svg', { viewBox: '0 0 340 580', class: 'race-board', 'aria-label': 'Tablero de casa, casillas y nido' });
  const ink = '#252239';
  function cell(x, y, w, h, label, destination, fill) {
    const group = svg('g', { class: 'race-cell', tabindex: 0, role: 'button', 'aria-label': `Mover a ${label}` });
    group.append(svg('rect', { x, y, width: w, height: h, rx: 9, fill, stroke: ink, 'stroke-width': 2 }));
    group.append(svg('text', { x: x + w / 2, y: y + 15, 'text-anchor': 'middle', 'font-size': 12, 'font-weight': 800, fill: ink }, label));
    group.addEventListener('click', () => move(destination));
    group.addEventListener('keydown', event => {
      if (event.target === group && (event.key === 'Enter' || event.key === ' ')) {
        event.preventDefault();
        move(destination);
      }
    });
    root.append(group);
    const occupants = [];
    g.pieces.forEach((pieces, player) => pieces.forEach((pos, piece) => {
      if (pos === destination) occupants.push({ player, piece });
    }));
    const spacing = Math.min(10, (w - 12) / 8);
    occupants.forEach(({ player, piece }, index) => {
      const cx = x + (w - spacing * 7) / 2 + (index % 8) * spacing;
      const cy = y + 24 + Math.floor(index / 8) * 9;
      const chosen = selection.player === player && selection.piece === piece;
      const token = svg('g', { class: 'race-token', tabindex: 0, role: 'button', 'aria-label': `${g.players[player].name}, ficha ${piece + 1}` });
      token.append(svg('circle', { cx, cy, r: 3.8, fill: color(g.players[player]), stroke: chosen ? '#7146ed' : ink, 'stroke-width': chosen ? 3 : 1.2 }));
      token.append(svg('title', {}, `${g.players[player].name} · ficha ${piece + 1}`));
      token.addEventListener('click', event => { event.stopPropagation(); select(player, piece); });
      token.addEventListener('keydown', event => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          event.stopPropagation();
          select(player, piece);
        }
      });
      group.append(token);
    });
  }
  cell(4, 4, 162, 62, 'Casa', -1, '#fff0bb');
  cell(174, 4, 162, 62, 'Nido', g.max, '#e6dcff');
  for (let pos = 0; pos < g.max; pos++) {
    const row = Math.floor(pos / 4);
    const col = row % 2 ? 3 - pos % 4 : pos % 4;
    cell(4 + col * 84, 74 + row * 62, 80, 58, String(pos), pos, row % 2 ? '#f3eaff' : '#fffdf8');
  }
  return root;
}

export function render(el, g, ctx) {
  style();
  const own = g.players.findIndex(player => player.id === ctx.id);
  if (ui.actor !== ctx.id) ui = { actor: ctx.id, playerId: ctx.id, piece: 0, steps: 1 };
  let player = g.players.findIndex(item => item.id === ui.playerId);
  if (player < 0) player = Math.max(0, own);
  const selection = { player, piece: ui.piece };
  const select = (player, piece) => {
    ui.playerId = g.players[player].id;
    ui.piece = piece;
    render(el, g, ctx);
  };
  const move = to => {
    if (g.pieces[selection.player][selection.piece] !== to) {
      ctx.send({ type: 'move', player: selection.player, piece: selection.piece, to });
    }
  };
  const root = element('section', null, 'race-game');
  const header = element('header', null, 'race-header');
  header.append(element('div', 'Juego libre · sin turnos', 'race-kicker'), element('h1', g.title),
    element('p', 'Selecciona una ficha y toca su destino en el tablero.', 'race-note'));
  const layout = element('div', null, 'race-layout');
  const boardPanel = element('section', null, 'race-panel');
  boardPanel.append(element('h2', 'Tablero'), board(g, selection, select, move),
    element('p', 'Toca un punto para elegir su ficha. Toca el fondo de una casilla para moverla.', 'race-note'));
  const controls = element('div', null, 'race-controls');
  const choose = element('section', null, 'race-panel');
  choose.append(element('h2', 'Elegir ficha'));
  const label = element('label', 'Jugador');
  const players = element('select');
  g.players.forEach((player, index) => {
    const option = element('option', player.name + (index === own ? ' (tú)' : ''));
    option.value = String(index);
    players.append(option);
  });
  players.value = String(selection.player);
  players.addEventListener('change', () => select(Number(players.value), 0));
  label.append(players);
  const pieces = element('div', null, 'race-grid');
  g.pieces[selection.player].forEach((pos, piece) => {
    const button = element('button', `Ficha ${piece + 1} · ${pos < 0 ? 'casa' : pos === g.max ? 'nido' : pos}`);
    button.type = 'button';
    button.setAttribute('aria-pressed', String(piece === selection.piece));
    button.addEventListener('click', () => select(selection.player, piece));
    pieces.append(button);
  });
  choose.append(label, pieces);
  const actions = element('section', null, 'race-panel');
  actions.append(element('h2', 'Movimiento'));
  const stepsLabel = element('label', 'Número de casillas');
  const steps = element('input');
  steps.type = 'number';
  steps.min = '1';
  steps.max = String(g.max);
  steps.value = String(ui.steps);
  steps.addEventListener('input', () => { ui.steps = steps.value; });
  stepsLabel.append(steps);
  const buttons = element('div', null, 'race-grid');
  function button(text, handler, cls) {
    const node = element('button', text, cls);
    node.type = 'button';
    node.addEventListener('click', handler);
    buttons.append(node);
    return node;
  }
  for (const [direction, text] of [[1, 'Avanzar'], [-1, 'Retroceder']]) {
    button(text, () => {
      const n = Number(steps.value);
      if (Number.isInteger(n) && n >= 1 && n <= g.max) {
        const current = g.pieces[selection.player][selection.piece];
        const target = Math.max(-1, Math.min(g.max, current + direction * n));
        move(target);
      } else steps.reportValidity();
    });
  }
  button('Casa', () => move(-1));
  button('Nido', () => move(g.max));
  button(g.die ? `Dado: ${g.die} · tirar` : 'Tirar dado (1–6)', () => ctx.send({ type: 'roll' }));
  const undo = button('Deshacer', () => ctx.send({ type: 'undo' }));
  undo.disabled = !g.canUndo;
  actions.append(stepsLabel, buttons);
  const status = element('p', g.lastAction, 'race-note race-status');
  status.setAttribute('aria-live', 'polite');
  actions.append(status);
  controls.append(choose, actions);
  layout.append(boardPanel, controls);
  root.append(header, layout);
  el.replaceChildren(root);
}
