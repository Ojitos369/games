import { dialog, h, icon, iconButton, mount, playersBar, segmented, status, toolbar } from './ui.js';
import { board3d } from './tres.js';
import { LAYOUTS, PAIRS, THEMES, places } from './memorama.js';

function configure(g, ctx) {
  const theme = h('select', {}, THEMES.map((t) => new Option(`${t.icon} ${t.name}`, t.id)));
  const layout = h('select', {}, LAYOUTS.map((l) => new Option(l.name, l.id)));
  const pairs = h('select');
  theme.value = g.theme; layout.value = g.layout;
  function limits() {
    const max = Math.min(PAIRS[1], THEMES.find((t) => t.id === theme.value).values.length);
    const selected = Math.min(max, Number(pairs.value) || g.pairs);
    pairs.replaceChildren();
    for (let n = PAIRS[0]; n <= max; n++) pairs.add(new Option(n, n));
    pairs.value = selected;
  }
  limits();
  theme.addEventListener('change', limits);
  const box = dialog('Tablero', h('div', { class: 'mesa-options' },
    h('label', {}, 'Tema', theme), h('label', {}, 'Parejas', pairs), h('label', {}, 'Acomodo', layout),
    iconButton('check', 'Repartir de nuevo', () => {
      box.close(); ctx.send({ type: 'setup', pairs: Number(pairs.value), theme: theme.value, layout: layout.value });
    }, { primary: true })));
}

// Figura y color distintos por pareja: se reconocen también sin distinguir colores.
const SHAPES = {
  A: ['#c93648', '<circle cx="12" cy="12" r="9"/>'], B: ['#2f62c9', '<rect x="4" y="4" width="16" height="16" rx="3"/>'], C: ['#b87a05', '<path d="m12 2 3 6.5 7 .8-5.2 4.8 1.4 7L12 17.6 5.8 21l1.4-7L2 9.300l7-.8z"/>'], D: ['#2f7d43', '<path d="M12 3 22 20H2z"/>'],
  E: ['#7a45b5', '<path d="m12 2 9 10-9 10-9-10z"/>'], F: ['#b02f6b', '<path d="M12 21C5 16 2 12.5 2 8.500A5 5 0 0 1 12 6a5 5 0 0 1 10 2.500c0 4-3 7.5-10 12.500z"/>'], G: ['#0f7386', '<path d="M9 3h6v6h6v6h-6v6H9v-6H3V9h6z"/>'], H: ['#5b5470', '<path d="M17 3a9.5 9.5 0 1 0 4 13A8 8 0 0 1 17 3z"/>'],
};
const NAMES = { A: 'círculo', B: 'cuadro', C: 'estrella', D: 'triángulo', E: 'rombo', F: 'corazón', G: 'cruz', H: 'luna' };
const shape = (value) => `<svg viewBox="0 0 24 24" fill="${SHAPES[value][0]}" aria-hidden="true">${SHAPES[value][1]}</svg>`;
const tools = new WeakMap();
export function render(el, g, ctx) {
  const tool = tools.get(el) || 'flip'; const free = g.free && !ctx.watch; const mine = g.turn === ctx.id && !ctx.watch; const blocked = g.mismatch.length > 0;
  const step = (player, delta) => h('button', { type: 'button', class: 'step', html: icon(delta > 0 ? 'plus' : 'minus'), tip: `${delta > 0 ? 'Sumar' : 'Restar'} un punto`, 'aria-label': `${delta > 0 ? 'Sumar' : 'Restar'} un punto a ${player.name}`, 'data-k': `${player.id}${delta}`, onclick: () => ctx.send({ type: 'score', playerId: player.id, delta }) });
  const setup = !ctx.watch && (g.free || g.finished || (!g.started && !g.cards.some((card) => card.open || card.found)));
  const pick = (index) => ctx.send({ type: free ? tool : 'flip', index });
  const cards = g.cards.map((card) => ({ ...card,
    label: `Carta ${card.index + 1}${card.value ? `: ${NAMES[card.value] || card.value}` : ''}`,
    disabled: card.removed || (!free && (card.found || card.open || !mine || blocked || g.finished)),
  }));
  const { spots, width, depth } = places(g.layout, cards.length);
  mount(el,
    playersBar(g.players, { me: ctx.id, turn: g.free || g.finished ? null : g.turn, winner: g.winner || [], meta: (player) => (free ? [step(player, -1), String(player.score), step(player, 1)] : String(g.free ? player.score : player.pairs)) }),
    ctx.tres ? board3d(el, 'pairs', { variant: `${g.layout}-${g.pairs}`, deal: `${ctx.deal}-${g.hand}`, cards, spots, width, depth, pick }, 'Tablero')
      : h('div', { class: 'pairs-board', style: `aspect-ratio:${width}/${depth};--side:${100 / width}%` }, cards.map((card) => {
        const [x, z] = spots[card.index];
        return h('button', {
          type: 'button', 'data-k': `c${card.index}`, 'data-m': `c${card.index}${card.value || ''}`, 'data-enter': 'flip',
          class: `pair${card.value ? ' open' : ''}${card.found ? ' found' : ''}${card.removed ? ' removed' : ''}`,
          style: `left:${50 + (x - 0.5) * 100 / width}%;top:${50 + (z - 0.5) * 100 / depth}%`,
          html: SHAPES[card.value] ? shape(card.value) : '', 'aria-label': card.label,
          disabled: card.disabled, onclick: () => pick(card.index),
        }, card.value && !SHAPES[card.value] ? h('span', {}, card.value) : null);
      })),
    setup ? toolbar(free ? segmented('Al tocar', [{ value: 'flip', icon: 'eye', tip: 'Tocar voltea la carta' }, { value: 'remove', icon: 'trash', tip: 'Tocar retira la carta' }], tool, (value) => { tools.set(el, value); render(el, g, ctx); }) : null, free ? iconButton('hide', 'Ocultar todas', () => ctx.send({ type: 'hide' })) : null,
      iconButton('board', 'Configurar tablero', () => configure(g, ctx)))
      : blocked && mine ? h('button', { type: 'button', class: 'btn primary', 'data-k': 'next', html: icon('right'), onclick: () => ctx.send({ type: 'continue' }) }, h('span', {}, 'Seguir')) : '',
    g.finished ? status(!g.winner?.length ? 'Partida abandonada.' : g.players.length === 1 ? `${g.attempts} intentos` : g.winner.length > 1 ? 'Empate' : g.winner[0] === ctx.id ? 'Ganaste' : `Ganó ${g.players.find((player) => player.id === g.winner[0])?.name}`) : '',
  );
}
