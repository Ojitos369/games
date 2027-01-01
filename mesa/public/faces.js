import { benched, confirmAction, dialog, h, icon, iconButton, mount, playersBar, segmented, showHistory, status, toast, toolbar } from './ui.js';
import { board3d } from './tres.js';
import { frameOf } from './zoom.js';
import { checkDeck, cleanText, isPicture, listDecks, MAX_CARDS, MAX_IMAGE, ORIGINALS, removeDeck, saveDeck } from './mazos-guardados.js';
import { DECKS } from './temas.js';
const local = new WeakMap();
const picture = (card) => h('span', { class: 'face-picture' }, isPicture(card.image) ? h('img', { src: card.image, alt: '' }) : card.image);
/** Imagen y nombre; sin imagen, el nombre ocupa la carta. */
const front = (card) => (card.image ? [picture(card), h('span', { class: 'face-name' }, card.name)] : h('span', { class: 'face-word' }, card.name));
const faceClass = (card) => `face${card.image ? '' : ' word'}`;
const toCards = (list) => list.map(([name, image]) => ({ name, image }));
const cards = (deck) => JSON.stringify(deck.map(({ name, image }) => [name.trim(), image]));

/** Recorta al centro y comprime a 192 px; baja la calidad hasta caber en el límite del servidor. */
function compress(file) {
  return new Promise((resolve, reject) => {
    if (!file.type.startsWith('image/') || file.size > 15 * 1024 * 1024) { reject(new Error('Elige imágenes de hasta 15 MB')); return; }
    const url = URL.createObjectURL(file); const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      const canvas = document.createElement('canvas'); canvas.width = canvas.height = 192; const c = canvas.getContext('2d');
      const scale = Math.max(192 / img.width, 192 / img.height);
      c.fillStyle = '#fff'; c.fillRect(0, 0, 192, 192); c.drawImage(img, (192 - img.width * scale) / 2, (192 - img.height * scale) / 2, img.width * scale, img.height * scale);
      let image; for (const quality of [0.8, 0.65, 0.5, 0.35]) { image = canvas.toDataURL('image/jpeg', quality); if (image.length <= MAX_IMAGE) break; }
      resolve({ name: file.name.replace(/\.[^.]+$/, '').slice(0, 40) || 'Personaje', image });
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('No se pudo abrir la foto')); };
    img.src = url;
  });
}

/** Mazos elegibles: el inicial, los temáticos y los guardados en este dispositivo. */
const choices = (st) => [
  { value: 'o', label: 'Originales', cards: toCards(ORIGINALS) },
  ...DECKS.map((deck) => ({ value: `t:${deck.id}`, label: deck.name, cards: toCards(deck.cards) })),
  ...st.saved.map((deck) => ({ value: `s:${deck.name}`, label: deck.name, cards: deck.cards, saved: deck.name })),
];
const redraw = (st) => { if (st.g.phase === 'config') draw(st); };
const loadSaved = async (st) => { try { st.saved = await listDecks(); } catch { toast('No se pudieron leer los mazos guardados', true); } redraw(st); };

function addNames(st, text) {
  const taken = new Set(st.draft.map((card) => card.name.trim().toLocaleLowerCase('es'))); let skipped = 0;
  for (const line of text.split('\n')) {
    const name = cleanText(line, 40); const key = name.toLocaleLowerCase('es'); if (!name) continue;
    if (taken.has(key) || st.draft.length >= MAX_CARDS) { skipped += 1; continue; }
    taken.add(key); st.draft.push({ name, image: '' });
  }
  if (skipped) toast(`${skipped} sin agregar: repetidos o más de ${MAX_CARDS}`, true);
  redraw(st);
}
function listDialog(st) {
  const area = h('textarea', { rows: 10, placeholder: 'Un nombre por línea', 'aria-label': 'Nombres, uno por línea' });
  const box = dialog('Agregar lista', h('form', { class: 'access', onsubmit: (event) => { event.preventDefault(); box.close(); addNames(st, area.value); } },
    area, h('button', { type: 'submit', class: 'btn primary', html: icon('plus') }, h('span', {}, 'Agregar'))));
  area.focus();
}
function saveDialog(st, current) {
  const input = h('input', { value: current || '', maxlength: 40, required: true, placeholder: 'Nombre del mazo', 'aria-label': 'Nombre del mazo' });
  const save = async (event) => {
    event.preventDefault(); const name = cleanText(input.value, 40); if (!name) return;
    try {
      const deck = checkDeck(st.draft);
      try { await saveDeck(name, deck); } catch { throw new Error('No se pudo guardar en este dispositivo'); }
      box.close(); st.pick = `s:${name}`; toast('Mazo guardado'); await loadSaved(st);
    } catch (reason) { toast(reason.message, true); }
  };
  const box = dialog('Guardar mazo', h('form', { class: 'access', onsubmit: save }, input, h('button', { type: 'submit', class: 'btn primary', html: icon('save') }, h('span', {}, 'Guardar'))));
  input.focus();
}
function deckBar(st) {
  const all = choices(st); st.pick ||= all.find((item) => cards(item.cards) === cards(st.draft))?.value || '';
  const chosen = all.find((item) => item.value === st.pick);
  const choose = (value) => {
    const deck = choices(st).find((item) => item.value === value); if (!deck) return;
    st.pick = value; st.draft = deck.cards.map((card) => ({ ...card })); draw(st);
    st.ctx.send({ type: 'deck', cards: deck.cards });
  };
  const select = h('select', { 'aria-label': 'Mazo', 'data-k': 'deck', onchange: (event) => choose(event.target.value) },
    chosen ? null : h('option', { value: '' }, 'Mazo nuevo'), all.map((item) => h('option', { value: item.value }, item.label)));
  select.value = chosen?.value || '';
  return h('div', { class: 'deck-bar' }, select,
    iconButton('blank', 'Mazo vacío', () => { st.pick = ''; st.draft = []; draw(st); }),
    iconButton('save', 'Guardar mazo', () => saveDialog(st, chosen?.saved)),
    chosen?.saved ? iconButton('trash', 'Borrar mazo guardado', () => confirmAction(`¿Borrar «${chosen.saved}»?`, 'trash', 'Borrar', async () => {
      try { await removeDeck(chosen.saved); st.pick = ''; await loadSaved(st); } catch { toast('No se pudo borrar', true); }
    })) : null);
}

function setup(st) {
  const { el, g, ctx } = st; const host = g.host === ctx.id; const hostName = ctx.players.find((player) => player.id === g.host)?.name || '';
  if (!host) { mount(el, h('div', { class: 'faces' }, g.deck.map((card) => h('div', { class: faceClass(card) }, front(card)))), status(`${hostName} prepara las cartas`)); return; }
  if (!st.saved) { st.saved = []; loadSaved(st); }
  const photos = (multiple, take) => h('input', { type: 'file', accept: 'image/*', multiple, hidden: true, onchange: async (event) => {
    const files = [...event.target.files];
    if (files.length > (multiple ? MAX_CARDS - st.draft.length : 1)) { toast(`Máximo ${MAX_CARDS} cartas`, true); return; }
    const done = await Promise.allSettled(files.map(compress));
    take(done.filter((item) => item.status === 'fulfilled').map((item) => item.value));
    const failed = done.find((item) => item.status === 'rejected'); if (failed) toast(failed.reason.message, true);
    redraw(st);
  } });
  const many = photos(true, (done) => st.draft.push(...done));
  const begin = async () => {
    const deck = st.draft.map((card) => ({ name: card.name.trim(), image: card.image }));
    if (deck.some((card) => !card.name)) { toast('Falta un nombre', true); return; }
    if (new Set(deck.map((card) => card.name.toLocaleLowerCase('es'))).size !== deck.length) { toast('Hay nombres repetidos', true); return; }
    if (deck.length < Math.max(2, ctx.players.length)) { toast('Hace falta una carta por jugador', true); return; }
    if (cards(st.draft) !== cards(g.deck)) await ctx.send({ type: 'deck', cards: deck });
    await ctx.send({ type: 'begin' });
  };
  const edit = (card, index) => {
    const one = photos(false, ([done]) => { if (done) card.image = done.image; });
    return h('div', { class: 'face edit' },
      h('button', { type: 'button', class: 'face-shot', 'data-k': `p${index}`, tip: card.image ? 'Cambiar foto' : 'Poner foto', onclick: () => one.click() }, card.image ? picture(card) : h('span', { class: 'face-picture', html: icon('image') })), one,
      h('input', { value: card.name, maxlength: 40, placeholder: 'Nombre', 'aria-label': `Nombre de la carta ${index + 1}`, 'data-k': `n${index}`, oninput: (event) => { card.name = event.target.value; } }),
      card.image ? h('button', { type: 'button', class: 'face-remove face-clear', html: icon('eraser'), tip: 'Quitar foto', onclick: () => { card.image = ''; draw(st); } }) : null,
      h('button', { type: 'button', class: 'face-remove', html: icon('close'), tip: 'Quitar carta', onclick: () => { st.draft.splice(index, 1); draw(st); } }));
  };
  const add = (key, name, text, onclick) => h('button', { type: 'button', class: 'face-add', 'data-k': key, html: icon(name), onclick }, h('span', {}, text));
  mount(el,
    deckBar(st),
    h('div', { class: 'faces' }, st.draft.map(edit),
      st.draft.length < MAX_CARDS ? [
        add('add-name', 'plus', 'Nombre', () => { st.draft.push({ name: '', image: '' }); draw(st); el.querySelector(`[data-k="n${st.draft.length - 1}"]`)?.focus(); }),
        add('add-list', 'guided', 'Lista', () => listDialog(st)),
        add('add', 'image', 'Fotos', () => many.click()),
      ] : null),
    many, h('button', { type: 'button', class: 'btn primary', 'data-k': 'begin', html: icon('play'), onclick: begin }, h('span', {}, 'Empezar')));
}

/** De quién se está descartando, preguntando y adivinando: cada rival tiene su propio tablero. */
function pickRival(rivals, rival, onpick) { const node = segmented('Tablero de', rivals.map((player) => ({ value: player.id, label: player.name, icon: 'person', tip: `Tablero de ${player.name}` })), rival, onpick); node.classList.add('rivals'); return node; }
function playing(st) {
  const { el, g, ctx } = st; const active = g.phase === 'playing'; const mine = g.turn === ctx.id; const nameOf = (id) => g.players.find((player) => player.id === id)?.name || '';
  const rivals = g.players.filter((player) => player.id !== ctx.id && !benched.has(player.id));
  const rival = g.free ? (rivals.find((player) => player.id === st.rival) || rivals[0])?.id : g.rival;
  const discarded = g.discarded[rival] || []; // lo descartado para el rival elegido
  const choosing = !ctx.watch && g.free && active && (!g.secret || st.tool === 'mine'); const tool = choosing ? 'mine' : st.tool;
  const asked = g.question; const secret = g.deck.find((card) => card.id === g.secret); const canAsk = active && !ctx.watch && rival && !choosing && !asked && (g.free || mine);
  const guess = tool === 'guess' ? g.deck.find((card) => card.id === st.choice) : null;
  const setTool = (value) => { st.tool = value; st.choice = null; draw(st); };
  const tap = (card) => {
    if (ctx.watch) return;
    if (tool === 'mine') { st.tool = 'discard'; ctx.send({ type: 'choose-secret', cardId: card.id }); }
    else if (tool === 'guess') { st.choice = st.choice === card.id ? null : card.id; draw(st); }
    else ctx.send({ type: 'discard', cardId: card.id, rivalId: rival });
  };
  const ask = (event) => { event.preventDefault(); const text = st.question.trim(); if (text.length < 3) return; st.question = ''; draw(st); ctx.send({ type: 'ask', text, rivalId: rival }); };
  const winner = g.winner; const last = g.log?.[0];
  // En 3D se acerca la escena; en la vista plana crecen las cartas y la página se recorre como siempre.
  const grow = (factor) => { st.k = Math.min(4, Math.max(1, (st.k || 1) * factor)); draw(st); }; const k = st.k || 1;
  const board = ctx.tres ? board3d(el, 'faces', {
    cards: g.deck.map((card) => ({
      id: card.id, name: card.name, image: card.image,
      out: tool !== 'mine' && discarded.includes(card.id),
      chosen: guess?.id === card.id || (tool === 'mine' && g.secret === card.id),
    })),
    active, tool, tap,
  }, 'Tablero') : h('div', { class: `faces${k > 1 ? ' near' : ''}`, style: `--k:${k}` }, g.deck.map((card) => { const out = tool !== 'mine' && discarded.includes(card.id);
    return h('button', { type: 'button', 'data-k': card.id, class: `${faceClass(card)}${out ? ' out' : ''}${guess?.id === card.id ? ' chosen' : ''}`, disabled: !active, 'aria-pressed': String(tool === 'guess' ? guess?.id === card.id : out), onclick: () => tap(card) }, front(card)); }));
  const frame = ctx.tres ? frameOf(el) : null; if (frame) { if (frame.node.firstElementChild !== board) frame.node.replaceChildren(board); frame.apply(); }
  const several = g.free && active && !ctx.watch && !choosing && rivals.length > 1;
  mount(el,
    h('div', { class: 'faces-top' }, playersBar(g.players, { me: ctx.id, turn: g.free || !active ? null : g.turn, winner: winner?.id }),
      secret ? h('div', { class: `${faceClass(secret)} secret`, role: 'img', 'aria-label': `Tu personaje: ${secret.name}`, 'data-tip': `Tu personaje: ${secret.name}` }, secret.image ? picture(secret) : front(secret)) : null),
    asked ? h('div', { class: 'question' }, h('p', {}, h('b', {}, `${nameOf(asked.by)}: `), asked.text),
      ctx.watch ? null : h('div', { class: 'answers' }, ['Sí', 'No', 'Tal vez'].map((answer) => h('button', { type: 'button', class: 'btn', 'data-k': answer, onclick: () => ctx.send({ type: 'answer', questionId: asked.id, answer }) }, answer)))) : '',
    several ? pickRival(rivals, rival, (value) => { st.rival = value; st.choice = null; draw(st); }) : '',
    frame ? null : toolbar(iconButton('zoomout', 'Alejar', () => grow(1 / 1.5), { disabled: k <= 1 }), iconButton('zoomin', 'Acercar', () => grow(1.5), { disabled: k >= 4 })),
    frame?.node || board, frame?.tools() ?? null,
    guess ? h('button', { type: 'button', class: 'btn primary', 'data-k': 'guess', html: icon('target'), onclick: () => { setTool('discard'); ctx.send({ type: 'guess', cardId: guess.id, rivalId: rival }); } }, h('span', {}, `${nameOf(rival)} es ${guess.name}`)) : '',
    canAsk && !guess ? h('form', { class: 'ask', onsubmit: ask }, h('input', { value: st.question, maxlength: 120, 'data-k': 'ask', placeholder: `Pregunta a ${nameOf(rival)}`, 'aria-label': `Pregunta a ${nameOf(rival)}`, oninput: (event) => { st.question = event.target.value; } }), h('button', { type: 'submit', class: 'icon-btn primary', tip: 'Preguntar', html: icon('send') })) : '',
    toolbar(active && !choosing && !ctx.watch ? segmented('Al tocar', [{ value: 'discard', icon: 'hide', tip: 'Tocar descarta la carta' }, { value: 'guess', icon: 'target', tip: 'Tocar elige a quién adivinar' }], tool, (value) => { if (value === 'guess' && !g.free && (!mine || asked)) toast('Espera tu turno'); else setTool(value); }) : null,
      g.free && active && secret && !ctx.watch ? iconButton('person', 'Cambiar tu personaje', () => setTool(st.tool === 'mine' ? 'discard' : 'mine'), { pressed: tool === 'mine' }) : null,
      iconButton('history', 'Preguntas y respuestas', () => showHistory((g.log || []).map((item) => `${item.by}: ${item.text}`))), g.host === ctx.id ? iconButton('restart', 'Nueva ronda', () => ctx.send({ type: 'next' }), { primary: g.phase === 'won' }) : null),
    status(winner ? `${winner.id === ctx.id ? 'Ganaste' : `Ganó ${winner.name}`}: era ${winner.card.name}` : choosing ? 'Elige tu personaje' : last ? `${last.by}: ${last.text}` : ''),
  );
}
function draw(st) { if (st.g.phase === 'config') setup(st); else playing(st); }
export function render(el, g, ctx) {
  let st = local.get(el); if (!st) { st = { el, draft: null, tool: 'discard', choice: null, question: '', rival: null, round: g.round }; local.set(el, st); }
  // El anfitrión manda sobre su borrador; los demás copian el mazo de la sala.
  if (!st.draft || g.host !== ctx.id) st.draft = g.deck.map(({ name, image }) => ({ name, image }));
  if (st.round !== g.round || g.phase !== 'playing' || (!g.free && g.turn !== ctx.id)) { st.tool = 'discard'; st.choice = null; } st.round = g.round;
  st.g = g; st.ctx = ctx; draw(st);
}
