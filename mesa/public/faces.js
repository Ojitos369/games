import { benched, h, icon, iconButton, mount, playersBar, segmented, showHistory, status, toast, toolbar } from './ui.js';
import { board3d } from './tres.js';
const local = new WeakMap(); const MAX_CARDS = 24;
const JPEG = /^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/]+={0,2}$/;
const picture = (card) => h('span', { class: 'face-picture' }, JPEG.test(card.image) ? h('img', { src: card.image, alt: '' }) : card.image);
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
      let image; for (const quality of [0.8, 0.65, 0.5, 0.35]) { image = canvas.toDataURL('image/jpeg', quality); if (image.length <= 80_000) break; }
      resolve({ name: file.name.replace(/\.[^.]+$/, '').slice(0, 40) || 'Personaje', image });
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('No se pudo abrir la foto')); };
    img.src = url;
  });
}

function setup(st) {
  const { el, g, ctx } = st; const host = g.host === ctx.id; const hostName = ctx.players.find((player) => player.id === g.host)?.name || '';
  if (!host) { mount(el, h('div', { class: 'faces' }, g.deck.map((card) => h('div', { class: 'face' }, picture(card), h('span', { class: 'face-name' }, card.name)))), status(`${hostName} prepara las cartas`)); return; }
  const file = h('input', { type: 'file', accept: 'image/*', multiple: true, hidden: true, onchange: async () => {
    const files = [...file.files];
    if (files.length > MAX_CARDS - st.draft.length) { toast(`Máximo ${MAX_CARDS} cartas`, true); return; }
    const done = await Promise.allSettled(files.map(compress));
    st.draft.push(...done.filter((item) => item.status === 'fulfilled').map((item) => item.value));
    const failed = done.find((item) => item.status === 'rejected'); if (failed) toast(failed.reason.message, true);
    if (st.g.phase === 'config') draw(st);
  } });
  const begin = async () => {
    const deck = st.draft.map((card) => ({ name: card.name.trim(), image: card.image }));
    if (deck.some((card) => !card.name)) { toast('Falta un nombre', true); return; }
    if (new Set(deck.map((card) => card.name.toLocaleLowerCase('es'))).size !== deck.length) { toast('Hay nombres repetidos', true); return; }
    if (deck.length < ctx.players.length) { toast('Hace falta una carta por jugador', true); return; }
    if (cards(st.draft) !== cards(g.deck)) await ctx.send({ type: 'deck', cards: deck });
    await ctx.send({ type: 'begin' });
  };
  mount(el,
    h('div', { class: 'faces' }, st.draft.map((card, index) => h('div', { class: 'face edit' }, picture(card),
      h('input', { value: card.name, maxlength: 40, 'aria-label': `Nombre de la carta ${index + 1}`, 'data-k': `n${index}`, oninput: (event) => { card.name = event.target.value; } }),
      st.draft.length > 2 ? h('button', { type: 'button', class: 'face-remove', html: icon('close'), tip: 'Quitar', 'aria-label': `Quitar ${card.name}`, onclick: () => { st.draft.splice(index, 1); draw(st); } }) : null)),
    st.draft.length < MAX_CARDS ? h('button', { type: 'button', class: 'face-add', 'data-k': 'add', html: icon('image'), onclick: () => file.click() }, h('span', {}, 'Fotos')) : null),
    file, h('button', { type: 'button', class: 'btn primary', 'data-k': 'begin', html: icon('play'), onclick: begin }, h('span', {}, 'Empezar')));
}

function playing(st) {
  const { el, g, ctx } = st; const active = g.phase === 'playing'; const mine = g.turn === ctx.id; const nameOf = (id) => g.players.find((player) => player.id === id)?.name || '';
  const rivals = g.players.filter((player) => player.id !== ctx.id && !benched.has(player.id));
  const rival = g.free ? (rivals.find((player) => player.id === st.rival) || rivals[0])?.id : g.rival;
  const choosing = !ctx.watch && g.free && active && (!g.secret || st.tool === 'mine'); const tool = choosing ? 'mine' : st.tool;
  const asked = g.question; const secret = g.deck.find((card) => card.id === g.secret); const canAsk = active && !ctx.watch && rival && !choosing && !asked && (g.free || mine);
  const guess = tool === 'guess' ? g.deck.find((card) => card.id === st.choice) : null;
  const setTool = (value) => { st.tool = value; st.choice = null; draw(st); };
  const tap = (card) => {
    if (ctx.watch) return;
    if (tool === 'mine') { st.tool = 'discard'; ctx.send({ type: 'choose-secret', cardId: card.id }); }
    else if (tool === 'guess') { st.choice = st.choice === card.id ? null : card.id; draw(st); }
    else ctx.send({ type: 'discard', cardId: card.id });
  };
  const ask = (event) => { event.preventDefault(); const text = st.question.trim(); if (text.length < 3) return; st.question = ''; draw(st); ctx.send({ type: 'ask', text, rivalId: rival }); };
  const winner = g.winner; const last = g.log?.[0];
  mount(el,
    h('div', { class: 'faces-top' }, playersBar(g.players, { me: ctx.id, turn: g.free || !active ? null : g.turn, winner: winner?.id }),
      secret ? h('div', { class: 'face secret', role: 'img', 'aria-label': `Tu personaje: ${secret.name}`, 'data-tip': `Tu personaje: ${secret.name}` }, picture(secret)) : null),
    asked ? h('div', { class: 'question' }, h('p', {}, h('b', {}, `${nameOf(asked.by)}: `), asked.text),
      ctx.watch ? null : h('div', { class: 'answers' }, ['Sí', 'No', 'Tal vez'].map((answer) => h('button', { type: 'button', class: 'btn', 'data-k': answer, onclick: () => ctx.send({ type: 'answer', questionId: asked.id, answer }) }, answer)))) : '',
    ctx.tres ? board3d(el, 'faces', {
      cards: g.deck.map((card) => ({
        id: card.id, name: card.name, image: card.image,
        out: tool !== 'mine' && g.discarded.includes(card.id),
        chosen: guess?.id === card.id || (tool === 'mine' && g.secret === card.id),
      })),
      active, tool, tap,
    }, 'Tablero') : h('div', { class: 'faces' }, g.deck.map((card) => { const out = tool !== 'mine' && g.discarded.includes(card.id);
      return h('button', { type: 'button', 'data-k': card.id, class: `face${out ? ' out' : ''}${guess?.id === card.id ? ' chosen' : ''}`, disabled: !active, 'aria-pressed': String(tool === 'guess' ? guess?.id === card.id : out), onclick: () => tap(card) }, picture(card), h('span', { class: 'face-name' }, card.name)); })),
    guess ? h('button', { type: 'button', class: 'btn primary', 'data-k': 'guess', html: icon('target'), onclick: () => { setTool('discard'); ctx.send({ type: 'guess', cardId: guess.id, rivalId: rival }); } }, h('span', {}, `${nameOf(rival)} es ${guess.name}`)) : '',
    canAsk && g.free && rivals.length > 1 ? segmented('Rival', rivals.map((player) => ({ value: player.id, label: player.name, html: ' ', tip: `Preguntar a ${player.name}` })), rival, (value) => { st.rival = value; draw(st); }) : '',
    canAsk && !guess ? h('form', { class: 'ask', onsubmit: ask }, h('input', { value: st.question, maxlength: 120, 'data-k': 'ask', placeholder: `Pregunta a ${nameOf(rival)}`, 'aria-label': `Pregunta a ${nameOf(rival)}`, oninput: (event) => { st.question = event.target.value; } }), h('button', { type: 'submit', class: 'icon-btn primary', tip: 'Preguntar', html: icon('send') })) : '',
    toolbar(active && !choosing && !ctx.watch ? segmented('Al tocar', [{ value: 'discard', icon: 'hide', tip: 'Tocar descarta la carta' }, { value: 'guess', icon: 'target', tip: 'Tocar elige a quién adivinar' }], tool, (value) => { if (value === 'guess' && !g.free && (!mine || asked)) toast('Espera tu turno'); else setTool(value); }) : null,
      g.free && active && secret && !ctx.watch ? iconButton('person', 'Cambiar tu personaje', () => setTool(st.tool === 'mine' ? 'discard' : 'mine'), { pressed: tool === 'mine' }) : null,
      iconButton('history', 'Preguntas y respuestas', () => showHistory((g.log || []).map((item) => `${item.by}: ${item.text}`))), g.host === ctx.id ? iconButton('restart', 'Nueva ronda', () => ctx.send({ type: 'next' }), { primary: g.phase === 'won' }) : null),
    status(winner ? `${winner.id === ctx.id ? 'Ganaste' : `Ganó ${winner.name}`}: era ${winner.card.name}` : choosing ? 'Elige tu personaje' : last ? `${last.by}: ${last.text}` : ''),
  );
}
function draw(st) { if (st.g.phase === 'config') setup(st); else playing(st); }
export function render(el, g, ctx) {
  let st = local.get(el); if (!st) { st = { el, draft: [], signature: null, tool: 'discard', choice: null, question: '', rival: null, round: g.round }; local.set(el, st); }
  const signature = cards(g.deck); if (signature !== st.signature) { st.signature = signature; st.draft = g.deck.map(({ name, image }) => ({ name, image })); }
  if (st.round !== g.round || g.phase !== 'playing' || (!g.free && g.turn !== ctx.id)) { st.tool = 'discard'; st.choice = null; } st.round = g.round;
  st.g = g; st.ctx = ctx; draw(st);
}
