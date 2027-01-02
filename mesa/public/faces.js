// Adivina quién: el tablero de un rival ocupa la mesa; tu personaje y el cambio de rival a la izquierda, descartes y arriesgar a la derecha.
import { avatar, benched, confirmAction, dialog, h, icon, iconButton, menu, toast } from './ui.js';
import { edge, hud, rule } from './marco.js';
import { board3d } from './tres.js';
import { frameOf } from './zoom.js';
import { checkDeck, cleanText, isPicture, listDecks, MAX_CARDS, MAX_IMAGE, ORIGINALS, removeDeck, saveDeck } from './mazos-guardados.js';
import { DECKS } from './temas.js';
const local = new WeakMap(); const wide = matchMedia('(orientation: landscape)'); let shown = null;
wide.addEventListener('change', () => { if (shown?.el.isConnected) draw(shown); }); // el aviso cambia de lugar y el tablero de filas
const ASK = icon('').replace('></svg>', '><path d="M5 4h14a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-6l-5 4v-4H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z"/><path d="M9.800 8.600a2.200 2.200 0 1 1 3.400 1.900c-.8.5-1.200.8-1.200 1.500M12 14.300v.01"/></svg>');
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
/** Lo enviado se reconoce al volver, para no pisar lo que se esté editando. */
const sendDeck = (st, deck) => { st.sent.push(cards(deck)); st.ctx.send({ type: 'deck', cards: deck }); };
function deckBar(st) {
  const all = choices(st); st.pick ||= all.find((item) => cards(item.cards) === cards(st.draft))?.value || '';
  const chosen = all.find((item) => item.value === st.pick);
  const choose = (value) => {
    const deck = choices(st).find((item) => item.value === value); if (!deck) return;
    st.pick = value; st.draft = deck.cards.map((card) => ({ ...card })); draw(st);
    sendDeck(st, deck.cards);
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
  const frame = frameOf(el); frame.show(board3d(el, 'faces', { cards: g.deck, active: false, tap() {} }, 'Personajes'));
  const show = (over) => { const at = el.querySelector('.faces-setup .faces')?.scrollTop; hud(el, ctx, { frame, turn: null, over, ...(over ? { note: '' } : sayAt(`${hostName} prepara las cartas`)), history: () => lines(g) }); if (at) el.querySelector('.faces-setup .faces').scrollTop = at; };
  if (!host) { show(null); return; }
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
  const begin = () => {
    const deck = st.draft.map((card) => ({ name: card.name.trim(), image: card.image }));
    if (deck.some((card) => !card.name)) { toast('Falta un nombre', true); return; }
    if (new Set(deck.map((card) => card.name.toLocaleLowerCase('es'))).size !== deck.length) { toast('Hay nombres repetidos', true); return; }
    if (deck.length < Math.max(2, ctx.players.length)) { toast('Hace falta una carta por jugador', true); return; }
    if (cards(deck) !== cards(g.deck)) sendDeck(st, deck);
    ctx.send({ type: 'begin' });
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
  show(h('div', { class: 'faces-setup' },
    deckBar(st),
    h('div', { class: 'faces' }, st.draft.map(edit),
      st.draft.length < MAX_CARDS ? [
        add('add-name', 'plus', 'Nombre', () => { st.draft.push({ name: '', image: '' }); draw(st); el.querySelector(`[data-k="n${st.draft.length - 1}"]`)?.focus(); }),
        add('add-list', 'guided', 'Lista', () => listDialog(st)),
        add('add', 'image', 'Fotos', () => many.click()),
      ] : null),
    many, h('button', { type: 'button', class: 'btn primary', 'data-k': 'begin', html: icon('play'), onclick: begin }, h('span', {}, 'Empezar'))));
}

const lines = (g) => (g.log || []).map((item) => `${item.by}: ${item.text}`);
/** El aviso va arriba en pantallas anchas; en las altas, entre las esquinas de abajo, que ya ocupan ese alto. */
const sayAt = (node) => (wide.matches ? { note: node, call: null } : { note: '', call: h('div', { class: 'faces-say' }, node && h('div', { class: 'say', role: 'status' }, node)) });
/** Lo último que se supo de un rival: pregunta y respuesta, o quién se arriesgó. */
function saidNode(said, about, g, me) {
  const who = (id) => (id === me ? 'Tú' : g.players.find((player) => player.id === id)?.name || ''); const pill = (text, tone) => h('b', { class: `say-answer ${tone}` }, text);
  if (said.card) return said.correct && g.free && said.by !== me ? `${who(said.by)} acertó el personaje de ${about === me ? 'ti' : who(about)}` : [h('small', {}, `${who(said.by)}: ${about === me ? 'tú' : who(about)} es…`), h('span', {}, `${said.card.name} `, pill(said.correct ? 'Sí' : 'No', said.correct ? 'yes' : 'no'))];
  return [h('small', {}, `${who(said.by)} → ${about === me ? 'ti' : who(about)}`), h('span', {}, `${said.text} `, pill(said.answer ?? '…', { Sí: 'yes', No: 'no' }[said.answer] || ''))];
}
function playing(st) {
  const { el, g, ctx } = st; const active = g.phase === 'playing'; const mine = ctx.free ? !ctx.turns || ctx.turn === ctx.id : g.turn === ctx.id; const seat = (id) => g.players.findIndex((player) => player.id === id); const nameOf = (id) => g.players[seat(id)]?.name || '';
  const rivals = g.players.filter((player) => player.id !== ctx.id && !benched.has(player.id));
  const rival = g.free ? (rivals.find((player) => player.id === st.rival) || rivals[0])?.id : g.rival;
  const discarded = g.discarded[rival] || []; // lo descartado para el rival elegido
  const plays = active && !ctx.watch; const choosing = plays && g.free && (!g.secret || st.tool === 'mine'); const tool = choosing ? 'mine' : st.tool;
  const asked = plays && g.question?.to === ctx.id ? g.question : null; const secret = g.deck.find((card) => card.id === g.secret); const can = plays && rival && !choosing && mine && (g.free || !g.question);
  const guess = tool === 'guess' ? g.deck.find((card) => card.id === st.choice) : null;
  const setTool = (value) => { st.tool = value; st.choice = null; draw(st); };
  const look = (id) => { st.rival = id; st.choice = null; draw(st); };
  const tap = (card) => {
    if (ctx.watch) return;
    if (tool === 'mine') { st.tool = 'discard'; ctx.send({ type: 'choose-secret', cardId: card.id }); }
    else if (tool === 'guess') { st.choice = st.choice === card.id ? null : card.id; draw(st); }
    else ctx.send({ type: 'discard', cardId: card.id, rivalId: rival });
  };
  const askDialog = () => {
    const input = h('input', { value: st.question, maxlength: 120, minlength: 3, required: true, placeholder: '¿Tiene…?', autocomplete: 'off', 'aria-label': `Pregunta a ${nameOf(rival)}`, oninput: () => { st.question = input.value; } });
    const box = dialog(`Pregunta a ${nameOf(rival)}`, h('form', { class: 'access', onsubmit: (event) => { event.preventDefault(); const text = input.value.trim(); if (text.length < 3) return; st.question = ''; box.close(); ctx.send({ type: 'ask', text, rivalId: rival }); } },
      input, h('button', { type: 'submit', class: 'btn primary', html: icon('send') }, h('span', {}, 'Preguntar')))); input.focus();
  };
  const plate = ctx.watch ? null : choosing ? { text: 'Elige tu personaje', seat: seat(ctx.id) } : rival ? { text: tool === 'guess' ? `¿Quién es ${nameOf(rival)}?` : `Tablero de ${nameOf(rival)}`, seat: seat(rival) } : null;
  const frame = frameOf(el); frame.show(board3d(el, 'faces', {
    cards: g.deck.map((card) => ({
      id: card.id, name: card.name, image: card.image,
      out: tool !== 'mine' && discarded.includes(card.id),
      chosen: guess?.id === card.id || (tool === 'mine' && g.secret === card.id),
    })),
    active, tool, tap, plate,
  }, plate?.text || 'Tablero'));
  // En libre interesa lo último del rival que se mira; en guiado, lo último de la mesa.
  const about = g.free && !ctx.watch ? rival : Object.keys(g.said || {}).sort((a, b) => g.said[b].at - g.said[a].at)[0]; const said = g.said?.[about];
  const hit = plays && g.free && said?.correct && said.by === ctx.id && st.seen[about] !== said.at; const next = g.host === ctx.id ? iconButton('restart', 'Siguiente ronda', () => ctx.send({ type: 'next' }), { primary: true, label: 'Siguiente ronda' }) : null;
  const result = (title, card, id) => [h('h2', {}, title), h('div', { class: `${faceClass(card)} face-big` }, front(card)), h('p', {}, `${id === ctx.id ? 'Eras' : `${nameOf(id)} era`} ${card.name}`)];
  const winner = g.winner; const say = sayAt(said && !asked && !winner && !hit ? saidNode(said, about, g, ctx.id) : null);
  const swap = () => { const node = edge('users', `Tablero de ${nameOf(rival)}: cambiar de rival`, (event) => menu(event.currentTarget, rivals.map((player) => ({ icon: 'person', label: player.name, on: player.id === rival, run: () => look(player.id) }))), { badge: '⇄' }); node.querySelector('.ico').replaceWith(avatar(g.players[seat(rival)], seat(rival))); return node; };
  const own = () => (st.hush ? edge('eye', 'Ver tu personaje', () => { st.hush = false; draw(st); }) : h('button', { type: 'button', class: `edge face-mine${secret.image ? '' : ' word'}`, 'data-k': 'i-eye', tip: `Tu personaje: ${secret.name}. Toca para ocultarlo`, onclick: () => { st.hush = true; draw(st); } }, front(secret)));
  const up = discarded.length ? null : st.cleared[rival]; const lift = (list) => ctx.send({ type: 'discards', rivalId: rival, cards: list });
  const close = (event) => event.currentTarget.closest('dialog').close();
  hud(el, ctx, { frame, players: g.players, turn: active ? undefined : null, winner: winner?.id, ...say, ...(asked ? { call: h('div', { class: 'question' }, h('p', {}, h('b', {}, `${nameOf(asked.by)}: `), asked.text),
      h('div', { class: 'answers' }, ['Sí', 'No', 'Tal vez', 'No sé'].map((answer) => h('button', { type: 'button', class: 'btn', 'data-k': answer, onclick: () => ctx.send({ type: 'answer', questionId: asked.id, answer }) }, answer)))) } : null),
    badge: (player) => (player.id === rival && !choosing && !ctx.watch ? h('span', { class: 'face-looking', html: icon('eye'), 'data-tip': 'Ves su tablero' }) : null),
    detail: (player) => (player.id === ctx.id
      ? [secret && !st.hush ? h('div', { class: `${faceClass(secret)} face-big` }, front(secret)) : null, !g.free && g.rivalName ? rule('Adivinas a', g.rivalName) : null,
        plays && g.free && secret ? h('div', {}, iconButton('person', 'Cambiar tu personaje', (event) => { close(event); setTool('mine'); }, { label: 'Cambiar tu personaje' })) : null]
      : ctx.watch || (!g.free && player.id !== g.rival) || benched.has(player.id) ? [] : [rule('Te quedan en su tablero', String(g.deck.length - (g.discarded[player.id] || []).length)),
        g.free && active ? h('div', {}, iconButton('eye', `Ver el tablero de ${player.name}`, (event) => { close(event); st.tool = 'discard'; look(player.id); }, { label: 'Ver su tablero', primary: player.id !== rival })) : null]),
    rules: () => [g.host === ctx.id ? rule('Ronda', iconButton('restart', 'Siguiente ronda', (event) => { close(event); ctx.send({ type: 'next' }); }, { label: 'Siguiente' })) : null], history: () => lines(g),
    over: winner ? [...result(winner.id === ctx.id ? '¡Ganaste!' : `Ganó ${winner.name}`, winner.card, winner.rival), next]
      : hit ? [...result('¡Acertaste!', said.card, about), h('div', { class: 'rules-foot' }, iconButton('check', 'Seguir en esta ronda', () => { st.seen[about] = said.at; draw(st); }, { label: 'Seguir', primary: !next }), next)] : null,
    left: plays ? [secret ? own() : null, g.free && rivals.length > 1 && !choosing ? swap() : null] : null,
    center: !plays || asked ? null : choosing ? (secret ? edge('close', 'Dejar tu personaje como estaba', () => setTool('discard')) : null)
      : guess ? h('button', { type: 'button', class: 'btn primary face-guess', 'data-k': 'guess', html: icon('check'), onclick: () => { setTool('discard'); ctx.send({ type: 'guess', cardId: guess.id, rivalId: rival }); } }, h('span', {}, `${nameOf(rival)} es ${guess.name}`))
        : tool === 'guess' ? null : edge('ask', can ? `Preguntar a ${nameOf(rival)}` : 'Espera tu turno para preguntar', askDialog, { html: ASK, primary: can, disabled: !can }),
    right: plays && !choosing && rival ? [edge(up ? 'undo' : 'eraser', up ? 'Recuperar lo descartado' : 'Levantar todo el tablero', () => { if (up) lift(up); else { st.cleared[rival] = discarded; lift([]); } }, { disabled: !up && !discarded.length }),
      tool === 'guess' ? edge('close', 'Ya no arriesgar', () => setTool('discard')) : edge('target', can ? `Arriesgar: ${nameOf(rival)} es…` : 'Espera tu turno para arriesgar', () => setTool('guess'), { disabled: !can })] : null });
}
function draw(st) { shown = st; if (st.g.phase === 'config') setup(st); else playing(st); }
export function render(el, g, ctx) {
  let st = local.get(el); if (!st) { st = { el, draft: null, tool: 'discard', choice: null, question: '', rival: null, hush: false, sent: [], cleared: {}, seen: Object.fromEntries(Object.entries(g.said || {}).map(([id, item]) => [id, item.at])) }; local.set(el, st); }
  // El anfitrión manda sobre su borrador; los demás copian el mazo de la sala. Si la sala cambió sin que él lo pidiera (reiniciar turno), manda la sala.
  const key = cards(g.deck); const sent = st.sent.indexOf(key); const strange = key !== st.key && sent < 0; if (sent >= 0) st.sent.splice(0, sent + 1); st.key = key;
  if (!st.draft || g.host !== ctx.id || strange) { st.draft = g.deck.map(({ name, image }) => ({ name, image })); st.pick = ''; }
  const round = `${ctx.deal}-${g.round}`; if (st.round !== round) { st.rival = null; st.cleared = {}; }
  if (st.round !== round || g.phase !== 'playing' || (!g.free && g.turn !== ctx.id)) { st.tool = 'discard'; st.choice = null; } st.round = round;
  st.g = g; st.ctx = ctx; draw(st);
}
