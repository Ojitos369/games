// Selector de emojis con buscador y categorías. También acepta pegar cualquiera desde el teclado del teléfono.
import { dialog, h, toast } from './ui.js';
import { EMOJI_CATS } from './emojis.js';
const plain = (text) => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
const isPicture = (text) => /\p{Extended_Pictographic}|\p{Regional_Indicator}|\u20e3/u.test(text);
export function emojiDialog(onpick) {
  const list = h('div', { class: 'emoji-list' }); const choose = (emoji) => { box.close(); onpick(emoji); };
  const button = (emoji, words) => h('button', { type: 'button', 'data-k': `e-${emoji}`, 'aria-label': words.split(' ')[0] || emoji, onclick: () => choose(emoji) }, emoji);
  const show = (cats) => list.replaceChildren(...cats.filter((cat) => cat.emojis.length).flatMap((cat) => [h('h3', { id: `emo-${cat.id}` }, cat.name), h('div', { class: 'emoji-grid' }, cat.emojis.map(([emoji, words]) => button(emoji, words)))]));
  const search = h('input', { type: 'search', placeholder: 'Busca o pega un emoji', 'aria-label': 'Busca o pega un emoji', autocomplete: 'off', oninput: () => {
    const text = search.value.trim(); if (isPicture(text)) { const [first] = [...new Intl.Segmenter('es', { granularity: 'grapheme' }).segment(text)]; list.replaceChildren(h('div', { class: 'emoji-grid' }, button(first.segment, 'Usar este emoji'))); return; }
    const words = plain(text); show(words ? EMOJI_CATS.map((cat) => ({ ...cat, emojis: cat.emojis.filter(([, keys]) => plain(keys).includes(words)) })) : EMOJI_CATS); if (!list.childElementCount) list.append(h('p', { class: 'status' }, 'Sin resultados: pega el emoji desde tu teclado'));
  } });
  const tabs = h('div', { class: 'emoji-tabs', role: 'group', 'aria-label': 'Categorías' }, EMOJI_CATS.map((cat) => h('button', { type: 'button', tip: cat.name, 'data-k': `t-${cat.id}`, onclick: () => { search.value = ''; show(EMOJI_CATS); list.querySelector(`#emo-${cat.id}`).scrollIntoView({ block: 'start' }); } }, cat.icon)));
  show(EMOJI_CATS); const box = dialog('Emojis', search, tabs, list); box.classList.add('emoji-dialog');
}
