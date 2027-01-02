// Sistema de interfaz compartido: iconos, tooltips, avisos, diálogos y piezas comunes de los juegos.
import { ANIMALS, emojiOf } from './fichas.js';
const PATHS = {
  drop: '<path d="M12 3s6.500 6.800 6.500 11.500a6.500 6.500 0 0 1-13 0C5.500 9.800 12 3 12 3z"/><path d="M9 15a3 3 0 0 0 3 3"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  minus: '<path d="M5 12h14"/>',
  figure: '<circle cx="12" cy="7" r="3.5"/><path d="M9.5 10.5h5L16 18H8zM6 21h12"/>',
  board: '<rect x="4" y="4" width="16" height="16" rx="3"/><path d="M4 12h16M12 4v16"/>',
  zoomin: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="m15.5 15.5 5 5M10.5 7.5v6M7.5 10.5h6"/>',
  zoomout: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="m15.5 15.5 5 5M7.5 10.5h6"/>',
  close: '<path d="m6 6 12 12M18 6 6 18"/>',
  check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
  enter: '<path d="M14 4h4a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-4M4 12h11m-4-4 4 4-4 4"/>',
  leave: '<path d="M10 4H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h4M9 12h11m-4-4 4 4-4 4"/>',
  link: '<path d="M10 14a4 4 0 0 0 6 .4l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-6-.4l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
  share: '<path d="M12 15V4m-4 4 4-4 4 4M5 13v5a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-5"/>',
  play: '<path d="M8 5.5v13l10.5-6.5z" fill="currentColor"/>',
  restart: '<path d="M4 12a8 8 0 1 0 2.5-5.8L4 8.5M4 4v4.5h4.5"/>',
  games: '<rect x="4" y="4" width="7" height="7" rx="2"/><rect x="13" y="4" width="7" height="7" rx="2"/><rect x="4" y="13" width="7" height="7" rx="2"/><rect x="13" y="13" width="7" height="7" rx="2"/>',
  users: '<circle cx="9" cy="8" r="3.5"/><path d="M3 20c0-3.5 2.5-6 6-6s6 2.5 6 6M16 5a3.5 3.5 0 0 1 0 6.500M18 14.500c2 .8 3 2.8 3 5.5"/>',
  undo: '<path d="M8 5 4 9l4 4M4 9h10a6 6 0 0 1 0 12h-3"/>',
  history: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.500V12l3 2"/>',
  cube: '<path d="m12 3 8 4.500v9L12 21l-8-4.500v-9zM4 7.500l8 4.500 8-4.500M12 12v9"/>',
  shuffle: '<path d="M4 7h3c5 0 5 10 10 10h3m-3-3 3 3-3 3M4 17h3c1.700 0 2.800-1.100 3.700-2.600M13.300 9.600C14.200 8.100 15.300 7 17 7h3m-3-3 3 3-3 3"/>',
  skip: '<path d="M6 6v12l8-6zM18 6v12"/>',
  eraser: '<path d="m8 20-4-4a2 2 0 0 1 0-2.800L13.2 4a2 2 0 0 1 2.8 0l4 4a2 2 0 0 1 0 2.800L11 20zM9 8.500l6.5 6.500M8 20h12"/>',
  save: '<path d="M5 4h11l4 4v11a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1zM8 4v5h7V4M8 20v-6h8v6"/>',
  blank: '<rect x="5" y="3" width="14" height="18" rx="2.5"/><path d="M12 9v6M9 12h6"/>',
  trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5"/>',
  eye: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/>',
  hide: '<path d="M4 4l16 16M9.5 5.900A9 9 0 0 1 12 5.500c6 0 9.5 6.5 9.5 6.500a17 17 0 0 1-3 3.700M6 7.600A16 16 0 0 0 2.5 12S6 18.5 12 18.500a9 9 0 0 0 4-.9"/>',
  draw: '<rect x="4" y="4" width="11" height="16" rx="2.5"/><path d="M19 9v6M16 12h6M9.5 9v6M6.5 12h6" stroke-width="0"/>',
  draw3: '<rect x="3" y="7" width="9" height="13" rx="2"/><path d="M7 4h7a2 2 0 0 1 2 2v10M19 8v6M16.5 11h5"/>',
  collect: '<path d="M12 4v10m-4-4 4 4 4-4M4 15v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3"/>',
  free: '<path d="M5 15c2.5-7 4.5-7 7-3s4.5 4 7-3"/><circle cx="5" cy="17" r="1.5"/><circle cx="19" cy="7" r="1.5"/>',
  guided: '<path d="M10 6h10M10 12h10M10 18h10"/><path d="m3.5 6 1.2 1.200L7 5M3.5 12l1.2 1.200L7 11M3.5 18l1.2 1.200L7 17"/>',
  send: '<path d="M5 12h14m-5-5 5 5-5 5"/>',
  target: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4"/><path d="M12 1.500v4M12 18.500v4M1.5 12h4M18.5 12h4"/>',
  image: '<rect x="3.5" y="5" width="17" height="14" rx="2.5"/><circle cx="9" cy="10" r="1.7"/><path d="m5 18 5-5 3 3 2.5-2.5 4 4"/>',
  home: '<path d="m4 11 8-7 8 7v8a1 1 0 0 1-1 1h-4v-6H9v6H5a1 1 0 0 1-1-1z"/>',
  up: '<path d="M12 19V5m-5 5 5-5 5 5"/>',
  down: '<path d="M12 5v14m-5-5 5 5 5-5"/>',
  turns: '<path d="M4 12a8 8 0 0 1 13.500-5.800L20 8.500M20 4v4.500h-4.500M20 12a8 8 0 0 1-13.500 5.800L4 15.500M4 20v-4.500h4.500"/><circle cx="12" cy="12" r="2" fill="currentColor"/>',
  left: '<path d="M19 12H5m5-5-5 5 5 5"/>',
  right: '<path d="M5 12h14m-5-5 5 5-5 5"/>',
  group: '<rect x="3" y="8" width="8" height="8" rx="2"/><rect x="13" y="8" width="8" height="8" rx="2"/><path d="M10 12h4"/>',
  ungroup: '<rect x="2.5" y="8" width="7" height="8" rx="2"/><rect x="14.5" y="8" width="7" height="8" rx="2"/><path d="M12 5v14" stroke-dasharray="2 3"/>',
  hand: '<path d="M7 12V6.500a1.5 1.5 0 0 1 3 0V11m0-6a1.5 1.5 0 0 1 3 0v6m0-5a1.5 1.5 0 0 1 3 0v6m0-3.500a1.5 1.5 0 0 1 3 0V15a6 6 0 0 1-6 6h-1c-2.5 0-4-1-5.5-3L4 14.500a1.5 1.5 0 0 1 2.3-1.900L7 13.5"/>',
  takecard: '<rect x="8" y="2.5" width="10" height="7" rx="1.8"/><path d="M5.500 4.500v5M13 9.500V16m-3-3 3 3 3-3M4 15v3.500a2.500 2.500 0 0 0 2.500 2.500h13a2.500 2.500 0 0 0 2.500-2.500V15"/>',
  passturn: '<circle cx="5" cy="17" r="2.800"/><circle cx="19" cy="17" r="2.800" fill="currentColor"/><path d="M5 10.500C7 5 15 4 18.500 10.500m.8-4.800-.8 4.800-4.700-1"/>',
  track: '<path d="M5 20c0-5 14-4 14-9 0-4.500-9-1.500-9-7"/><circle cx="5" cy="20" r="1.500"/><circle cx="10" cy="3.500" r="1.500"/>',
  eat: '<path d="M7 3v7a2 2 0 0 0 2 2v9M5 3v5M9 3v5M11 3v7a2 2 0 0 1-2 2M17 3c-2 1-3 4-3 7s1 3 3 3v8z"/>',
  numbers: '<path d="M5 8l2-1.5V17M11 8.500a2 2 0 1 1 3.6 1.200L11 17h4M18 7h3l-2 3.500a2.7 2.7 0 1 1-1.5 5"/>',
  order: '<path d="M8 5v14m-3-3 3 3 3-3M16 19V5m-3 3 3-3 3 3"/>',
  palette: '<circle cx="8" cy="9" r="4"/><circle cx="16" cy="9" r="4"/><circle cx="12" cy="16" r="4"/>',
  real: '<path d="M12 3v3M4 9l2 1.500M20 9l-2 1.5"/><rect x="6.5" y="10" width="11" height="11" rx="3"/><circle cx="12" cy="15.5" r="1.3" fill="currentColor" stroke="none"/>',
  nest: '<circle cx="12" cy="12" r="8.5"/><path d="m8.5 12.3 2.5 2.5 4.8-5.3"/>',
  person: '<circle cx="12" cy="8" r="4"/><path d="M4.5 20.500c0-4 3.3-6.5 7.5-6.500s7.5 2.5 7.5 6.5"/>',
  menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
  rules: '<path d="M6 3.5h10a2 2 0 0 1 2 2V21H7.500A2.500 2.500 0 0 1 5 18.500V4.500a1 1 0 0 1 1-1zM5 18.500A2.500 2.500 0 0 1 7.500 16H18M9 7.500h5M9 11h5"/>',
  rewind: '<path d="M4 12a8 8 0 1 0 2.5-5.800L4 8.500M4 4v4.500h4.500M12 8v4.500l3 1.500"/>',
  cards: '<rect x="3.500" y="6.500" width="10" height="14" rx="2" transform="rotate(-8 8.500 13.500)"/><path d="m11 3.800 7.600 1.100a2 2 0 0 1 1.700 2.300l-1.400 9.600a2 2 0 0 1-2 1.700"/>',
  pieces: '<rect x="3" y="10" width="8" height="11" rx="2"/><rect x="13" y="10" width="8" height="11" rx="2"/><path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>',
  flag: '<path d="M6 21V4M6 5c4-2.500 7 2.500 12 0v9c-5 2.500-8-2.500-12 0"/>',
  grip: '<path d="M9 6h.01M15 6h.01M9 12h.01M15 12h.01M9 18h.01M15 18h.01" stroke-width="3"/>',
  camera: '<rect x="3" y="7" width="12" height="11" rx="2.500"/><path d="m15 11 6-3.500v10L15 14"/>',
  hide: '<path d="m6 9 6 6 6-6"/>', show: '<path d="m6 15 6-6 6 6"/>',
  settings: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>',
};
const PIPS = { 1: [[12, 12]], 2: [[8, 8], [16, 16]], 3: [[8, 8], [12, 12], [16, 16]], 4: [[8, 8], [16, 8], [8, 16], [16, 16]], 5: [[8, 8], [16, 8], [12, 12], [8, 16], [16, 16]], 6: [[8, 7.5], [16, 7.5], [8, 12], [16, 12], [8, 16.5], [16, 16.5]] };
const svg = (body) => `<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
export const icon = (name) => svg(PATHS[name] || '');
export const dieFace = (value) => svg(`<rect x="3" y="3" width="18" height="18" rx="5"/>${(PIPS[value] || PIPS[5]).map(([x, y]) => `<circle cx="${x}" cy="${y}" r="1.6" fill="currentColor" stroke="none"/>`).join('')}`);

/** h('div', {class, onclick, html, tip, ...atributos}, hijos...) Los textos siempre entran como nodos de texto. */
export function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(props || {})) {
    if (value === undefined || value === null || value === false) continue;
    if (key === 'class') el.className = value;
    else if (key === 'html') el.innerHTML = value; // solo para SVG propios, nunca datos de usuario
    else if (key === 'tip') { el.dataset.tip = value; if (!props['aria-label']) el.setAttribute('aria-label', value); }
    else if (key.startsWith('on')) el.addEventListener(key.slice(2), value);
    else el.setAttribute(key, value === true ? '' : value);
  }
  el.append(...children.flat().filter((child) => child !== null && child !== undefined && child !== false));
  return el;
}
/** Botón de icono. Deshabilitado usa aria-disabled para que su tooltip siga disponible. */
export function iconButton(name, tip, onclick, { primary, danger, pressed, disabled, label, html } = {}) {
  return h('button', {
    type: 'button', tip, 'data-k': `i-${name}`, // el texto puede cambiar; la clave no, para conservar el foco
    html: html || icon(name),
    class: `icon-btn${primary ? ' primary' : ''}${danger ? ' danger' : ''}${label ? ' labeled' : ''}`,
    'aria-pressed': pressed === undefined ? undefined : String(pressed), 'aria-disabled': disabled ? 'true' : undefined,
    onclick: disabled ? undefined : onclick, 'aria-label': tip,
  }, label ? h('span', {}, label) : null);
}
export function segmented(label, options, value, onpick) {
  return h('div', { class: 'segmented', role: 'group', 'aria-label': label }, options.map((option) => h('button', {
    type: 'button', tip: option.tip, 'data-k': `s-${option.tip}`, html: option.html || icon(option.icon), 'aria-label': option.label || option.tip,
    'aria-pressed': String(option.value === value), onclick: () => onpick(option.value),
  }, option.label ? h('span', {}, option.label) : null)));
}
export const toolbar = (...items) => h('div', { class: 'toolbar', role: 'toolbar', 'aria-label': 'Acciones' }, ...items);
export const initials = (name) => String(name || '?').trim().split(/[\s_-]+/).filter(Boolean).slice(0, 2).map((part) => [...part][0]).join('').toUpperCase();
/** Color de una persona (--p) y tinta que se lee encima (--q, solo si eligió un color propio). */
export const tint = (index) => `--p:var(--p${index % 12});--q:var(--q${index % 12})`;
export const inkOn = (hex) => { const [r, g, b] = [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16)); return r * 0.299 + g * 0.587 + b * 0.114 > 150 ? '#121a17' : '#ffffff'; };
/** Pone en toda la página los colores elegidos; sin lista, vuelven los de siempre. */
export function paintPlayers(players = []) {
  const { style } = document.documentElement;
  for (let index = 0; index < 12; index++) { const color = players[index]?.color; style.setProperty(`--p${index}`, color || ''); style.setProperty(`--q${index}`, color ? inkOn(color) : ''); }
}
export const animalOf = (id) => emojiOf(id) ? { id, name: emojiOf(id), emoji: emojiOf(id) } : ANIMALS.find((animal) => animal.id === id) || ANIMALS[2];
export const animalIcon = (id) => { const animal = animalOf(id); return animal.src ? h('img', { class: 'animal', src: animal.src, alt: animal.name }) : h('span', { class: 'animal', role: 'img', 'aria-label': animal.name }, animal.emoji); };
/** Imagen de perfil que eligió cada quien en la sala: id de la persona → modelo o emoji. */
export const portraits = new Map();
export const avatar = (player, index) => h('span', { class: `avatar a${index % 12}${portraits.has(player.id) ? ' pic' : ''}`, style: tint(index), 'aria-hidden': 'true' }, portraits.has(player.id) ? animalIcon(portraits.get(player.id)) : initials(player.name));
/** La propia se toca para cambiarla; app.js abre el selector. */
export const ownAvatar = (player, index) => h('button', { type: 'button', class: 'avatar-btn', 'data-k': 'avatar', tip: 'Cambiar tu imagen', onclick: () => dispatchEvent(new Event('sobremesa-perfil')) }, avatar(player, index));
/** Número con menos y más; onset recibe el valor ya acotado. */
export function stepper(label, value, min, max, onset, by = 1) {
  const step = (delta) => h('button', { type: 'button', class: 'step', html: icon(delta > 0 ? 'plus' : 'minus'), 'aria-label': `${delta > 0 ? 'Más' : 'Menos'} ${label}`, 'data-k': `${label}${delta}`,
    'aria-disabled': value + delta < min || value + delta > max ? 'true' : undefined, onclick: () => { if (value + delta >= min && value + delta <= max) onset(value + delta); } });
  return h('span', { class: 'stepper', role: 'group', 'aria-label': label }, step(-by), h('b', {}, String(value)), step(by));
}
/** Barra de jugadores común. meta(player,index) devuelve texto o nodo; turn es un id o null. */
/** Jugadores que pasaron a mirar: salen atenuados en la barra. */
export const benched = new Set();
/** Turno de la sala en «Por turnos»; lo usa la barra cuando el juego no lleva el suyo. */
export const table = { turn: null };
export function playersBar(players, { me, turn = null, meta, winner = null, hide } = {}) {
  return h('ul', { class: 'players', 'aria-label': 'Jugadores' }, players.map((player, index) => {
    if (hide?.(player, index)) return null;
    const active = player.id === (turn ?? table.turn);
    const extra = meta?.(player, index);
    return h('li', { class: `player${active ? ' active' : ''}${player.id === me ? ' me' : ''}${[winner].flat().includes(player.id) ? ' winner' : ''}${benched.has(player.id) ? ' out' : ''}`, 'aria-current': active ? 'true' : undefined },
      (player.id === me ? ownAvatar : avatar)(player, index), h('span', { class: 'player-name' }, player.id === me ? 'Tú' : player.name), extra !== undefined && extra !== null ? h('span', { class: 'player-meta' }, extra) : null);
  }));
}
export const status = (text) => h('p', { class: 'status', role: 'status' }, text || '');

// Mientras hay un botón pulsado no se redibuja: se perdería el clic. Lo último pedido se aplica al soltar.
let held = false; const waiting = new Map();
export function settled(key, run) { if (held) waiting.set(key, run); else run(); }
const letGo = () => { held = false; setTimeout(() => { if (held) return; const runs = [...waiting.values()]; waiting.clear(); runs.forEach((run) => run()); }); };
document.addEventListener('pointerdown', () => { held = true; }, true); for (const name of ['pointerup', 'pointercancel']) document.addEventListener(name, letGo, true);
addEventListener('blur', letGo);
// Movimiento: cada pieza lleva data-m con su identidad. Al redibujar se desliza desde donde estaba;
// si es nueva, vuela desde data-from (un selector), gira (data-enter=flip) o aparece.
const centers = (el) => new Map([...el.querySelectorAll('[data-m]')].map((node) => { const r = node.getBoundingClientRect(); return [node.dataset.m, [r.left + r.width / 2, r.top + r.height / 2]]; }));
function glide(el, before) {
  if (!before.size || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const now = centers(el); const timing = { duration: 380, easing: 'cubic-bezier(.2,.8,.2,1)' };
  for (const node of el.querySelectorAll('[data-m]')) {
    const source = node.dataset.from && el.querySelector(node.dataset.from)?.getBoundingClientRect(); const known = before.get(node.dataset.m);
    const old = known || (source ? [source.left + source.width / 2, source.top + source.height / 2] : null);
    if (!old) { node.animate(node.dataset.enter === 'flip' ? [{ transform: 'rotateY(90deg)' }, { transform: 'none' }] : [{ transform: 'scale(.4)', opacity: 0 }, { transform: 'scale(1.12)', opacity: 1, offset: 0.7 }, { transform: 'none' }], { ...timing, duration: 300 }); continue; }
    const scale = node.ownerSVGElement ? node.parentNode.getScreenCTM()?.a || 1 : node.closest('.zoom-view.near') ? node.getBoundingClientRect().width / node.offsetWidth || 1 : 1; const [x, y] = now.get(node.dataset.m); const dx = (old[0] - x) / scale; const dy = (old[1] - y) / scale;
    if (Math.hypot(dx, dy) * scale > 2) node.animate([{ transform: `translate(${dx}px, ${dy}px)`, opacity: known ? 1 : 0.3 }, { transform: 'translate(0, 0)', opacity: 1 }], { ...timing, composite: 'add', duration: known ? 380 : 520 });
  }
}
const swaps = [];
/** Cambios de un marco que vive entre dibujos: se hacen en el próximo mount, ya medidas las posiciones anteriores. */
export const beforeMount = (run) => swaps.push(run);
/** Sustituye el contenido conservando foco, texto y cursor del control activo (data-k). */
export function mount(el, ...nodes) {
  const old = el.contains(document.activeElement) ? document.activeElement : null;
  const key = old?.dataset.k; const range = old && 'selectionStart' in old ? [old.selectionStart, old.selectionEnd] : null;
  hideTip(); const before = centers(el); for (const run of swaps.splice(0)) run();
  el.replaceChildren(...nodes.filter((node) => node !== null)); glide(el, before);
  if (!key) return;
  const next = [...el.querySelectorAll('[data-k]')].find((node) => node.dataset.k === key);
  next?.focus({ preventScroll: true });
  if (range && next?.setSelectionRange && range[0] !== null) next.setSelectionRange(...range);
}

let toastTimer;
export function toast(text, error = false) {
  let box = document.querySelector('.toast');
  if (!box) { box = h('div', { class: 'toast', role: 'status' }); document.body.append(box); }
  box.textContent = text; box.classList.toggle('error', error); box.classList.add('show');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => box.classList.remove('show'), error ? 4500 : 2000);
}
export function dialog(title, ...content) {
  const box = h('dialog', { class: 'dialog', 'aria-label': title },
    h('header', {}, h('h2', {}, title), iconButton('close', 'Cerrar', () => box.close())), ...content);
  box.addEventListener('click', (event) => { if (event.target === box) box.close(); });
  box.addEventListener('close', () => box.remove());
  document.body.append(box); hideTip(); box.showModal();
  return box;
}
export function confirmAction(title, name, label, run) {
  const box = dialog(title, h('button', { type: 'button', class: 'btn danger', html: icon(name), onclick: () => { box.close(); run(); } }, h('span', {}, label)));
}
/** Menú que cuelga de un botón. items: {icon, label, run, off (motivo por el que no se puede), on (elegido), danger}; los nulos se omiten. */
let lastMenu = { key: null, at: 0 };
export function menu(anchor, items) {
  const key = anchor.dataset.k; if (lastMenu.key === key && performance.now() - lastMenu.at < 250) return; // tocar el botón con el menú abierto lo cierra
  const box = h('div', { class: 'menu', popover: 'auto', role: 'menu' }, items.filter(Boolean).map((item) => h('button', { type: 'button', role: item.on === undefined ? 'menuitem' : 'menuitemradio', class: item.danger ? 'danger' : undefined, 'data-k': `m-${item.icon}`, 'aria-checked': item.on === undefined ? undefined : String(item.on), 'aria-disabled': item.off ? 'true' : undefined, html: icon(item.icon),
    onclick: () => { if (item.off) { toast(item.off, true); return; } box.hidePopover(); item.run(); } }, h('span', {}, item.label))));
  box.addEventListener('toggle', (event) => { if (event.newState === 'closed') { lastMenu = { key, at: performance.now() }; box.remove(); } });
  box.addEventListener('keydown', (event) => { const way = { ArrowDown: 1, ArrowUp: -1 }[event.key]; if (!way) return; event.preventDefault(); const list = [...box.children]; list.at((list.indexOf(document.activeElement) + way) % list.length).focus(); });
  hideTip(); document.body.append(box); box.showPopover(); const r = anchor.getBoundingClientRect(); const { clientWidth: w, clientHeight: t } = document.documentElement;
  box.style.left = `${Math.max(8, Math.min(w - box.offsetWidth - 8, r.left + r.width / 2 < w / 2 ? r.left : r.right - box.offsetWidth))}px`; box.style.top = `${Math.max(8, r.top > t / 2 ? r.top - box.offsetHeight - 8 : Math.min(t - box.offsetHeight - 8, r.bottom + 8))}px`; box.firstElementChild?.focus({ preventScroll: true });
}
export const showHistory = (lines) => dialog('Movimientos', h('ol', { class: 'history' }, lines.length ? lines.map((line) => h('li', {}, line)) : h('li', {}, 'Nada todavía')));

// Tooltips: hover con ratón, foco con teclado y presión larga en pantalla táctil.
let tip; let showTimer; let hideTimer; let longPress = false; let clicked = null;
export function hideTip() { clearTimeout(showTimer); clearTimeout(hideTimer); tip?.classList.remove('show'); }
function showTip(target) {
  if (!target.isConnected) return;
  tip ||= h('div', { class: 'tooltip', 'aria-hidden': 'true' });
  (target.closest('dialog') || document.body).append(tip); // dentro del diálogo para quedar en su capa superior
  tip.textContent = target.dataset.tip;
  const r = target.getBoundingClientRect(); const w = tip.offsetWidth; const t = tip.offsetHeight;
  const below = r.top < t + 14;
  tip.style.left = `${Math.max(8, Math.min(document.documentElement.clientWidth - w - 8, r.left + r.width / 2 - w / 2))}px`;
  tip.style.top = `${below ? r.bottom + 8 : r.top - t - 8}px`;
  tip.classList.add('show');
}
const tipOf = (event) => event.target.closest?.('[data-tip]');
document.addEventListener('pointerover', (event) => {
  const target = tipOf(event); if (event.pointerType !== 'mouse' || !target || target.contains(event.relatedTarget)) return;
  hideTip(); if (clicked === target.dataset.tip) return; // recién pulsado: no repetir tras redibujar
  clicked = null; showTimer = setTimeout(() => showTip(target), 300);
});
document.addEventListener('pointerout', (event) => { const target = tipOf(event); if (event.pointerType === 'mouse' && target && !target.contains(event.relatedTarget)) hideTip(); });
document.addEventListener('focusin', (event) => { const target = tipOf(event); if (target?.matches(':focus-visible')) showTip(target); });
document.addEventListener('focusout', hideTip);
document.addEventListener('pointermove', (event) => { if (clicked && event.pointerType === 'mouse' && tipOf(event)?.dataset.tip !== clicked) clicked = null; });
document.addEventListener('pointerdown', (event) => {
  hideTip(); longPress = false; const target = tipOf(event); clicked = event.pointerType === 'mouse' ? target?.dataset.tip ?? null : null;
  if (!target || event.pointerType === 'mouse') return;
  showTimer = setTimeout(() => { longPress = true; showTip(target); navigator.vibrate?.(8); }, 450);
});
document.addEventListener('pointermove', (event) => { if (event.pointerType !== 'mouse' && !longPress && Math.hypot(event.movementX, event.movementY) > 6) clearTimeout(showTimer); });
const release = () => { clearTimeout(showTimer); if (longPress) { hideTimer = setTimeout(hideTip, 1200); setTimeout(() => { longPress = false; }, 60); } };
document.addEventListener('pointerup', release);
document.addEventListener('pointercancel', () => { longPress = false; hideTip(); });
// Una presión larga solo explica el botón; no debe ejecutarlo.
document.addEventListener('click', (event) => { if (longPress) { event.preventDefault(); event.stopImmediatePropagation(); longPress = false; } }, true);
document.addEventListener('contextmenu', (event) => { if (tipOf(event) && event.pointerType !== 'mouse') event.preventDefault(); });
document.addEventListener('keydown', (event) => { if (event.key === 'Escape') hideTip(); });
