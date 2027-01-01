const STYLE = `
.faces-game{--cream:#fffaf0;--ink:#252239;--violet:#7146ed;--soft:#eee8ff;box-sizing:border-box;background:var(--cream);color:var(--ink);font:15px/1.45 system-ui,sans-serif;padding:clamp(12px,3vw,24px);border-radius:20px;min-width:0}
.faces-game *{box-sizing:border-box}
.faces-game h1,.faces-game h2,.faces-game p{margin:0}
.faces-game .fg-head{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;margin-bottom:18px}
.faces-game .fg-kicker{color:var(--violet);font-weight:800;font-size:12px;letter-spacing:.1em;text-transform:uppercase}
.faces-game h1{font-size:clamp(27px,5vw,42px);line-height:1.1}
.faces-game h2{font-size:19px}
.faces-game .fg-layout{display:grid;grid-template-columns:minmax(0,1fr) minmax(220px,290px);gap:16px;align-items:start}
.faces-game .fg-panel{background:white;border:2px solid var(--ink);border-radius:18px;box-shadow:4px 4px 0 var(--ink);padding:16px;min-width:0}
.faces-game .fg-stack{display:grid;gap:12px}
.faces-game .fg-row{display:flex;gap:8px;flex-wrap:wrap;align-items:center}
.faces-game .fg-note{background:var(--soft);border-radius:12px;padding:11px 13px;overflow-wrap:anywhere}
.faces-game .fg-muted{color:#625d78;font-size:13px}
.faces-game .fg-btn{font:inherit;font-weight:750;background:var(--violet);color:white;border:2px solid var(--ink);border-radius:11px;padding:9px 13px;cursor:pointer}
.faces-game .fg-btn.fg-alt{background:white;color:var(--ink)}
.faces-game button:disabled{opacity:.48;cursor:not-allowed}
.faces-game :focus-visible{outline:3px solid var(--violet);outline-offset:3px}
.faces-game .fg-input{font:inherit;color:var(--ink);background:white;border:2px solid var(--ink);border-radius:10px;padding:9px;min-width:0;width:100%}
.faces-game .fg-board{display:grid;grid-template-columns:repeat(auto-fill,minmax(100px,1fr));gap:10px}
.faces-game .fg-tile{display:block;min-width:0;border:2px solid var(--ink);border-radius:13px;background:var(--cream);padding:0;overflow:hidden;color:var(--ink);text-align:left;font:inherit}
.faces-game button.fg-tile{cursor:pointer}
.faces-game .fg-picture{display:grid;place-items:center;width:100%;aspect-ratio:1;background:var(--soft);font-size:clamp(28px,6vw,55px);overflow:hidden}
.faces-game .fg-picture img{width:100%;height:100%;object-fit:cover}
.faces-game .fg-label{display:block;padding:7px;font-weight:750;font-size:13px;overflow-wrap:anywhere}
.faces-game .fg-out{opacity:.42;filter:grayscale(1)}
.faces-game .fg-selected{outline:3px solid var(--violet);outline-offset:1px;background:var(--soft)}
.faces-game .fg-edit{display:grid;gap:6px;align-content:start}
.faces-game .fg-edit .fg-btn{padding:5px;font-size:12px}
.faces-game .fg-log{padding:0;margin:0;list-style:none;display:grid;gap:8px}
.faces-game .fg-log li{border-bottom:1px dashed #c8c1df;padding-bottom:7px;font-size:13px;overflow-wrap:anywhere}
.faces-game .fg-error{color:#9d2d43;font-weight:700}
.faces-game .fg-file{display:none}
@media(max-width:720px){.faces-game .fg-layout{grid-template-columns:1fr}.faces-game .fg-panel{padding:12px;box-shadow:3px 3px 0 var(--ink)}.faces-game .fg-board{grid-template-columns:repeat(auto-fill,minmax(85px,1fr));gap:8px}.faces-game .fg-btn{min-height:42px}}
`;
const states = new WeakMap();
const avatars = new Set(['🌼','🧢','🦊','🎈','🌙','🍀','⭐','🎒']);
function node(tag, className, text) {
  const n = document.createElement(tag);
  if (className) n.className = className;
  if (text != null) n.textContent = text;
  return n;
}
function button(text, fn, alt = false, disabled = false) {
  const b = node('button', 'fg-btn' + (alt ? ' fg-alt' : ''), text);
  b.type = 'button'; b.disabled = disabled; b.addEventListener('click', fn); return b;
}
function picture(card) {
  const p = node('span', 'fg-picture');
  if (typeof card.image === 'string' && /^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/]+={0,2}$/.test(card.image)) {
    const img = node('img'); img.alt = ''; img.src = card.image; p.append(img);
  } else p.textContent = avatars.has(card.image) ? card.image : '🙂';
  return p;
}
function panel() { return node('section', 'fg-panel fg-stack'); }
function note(text) { return node('p', 'fg-note', text); }
function input(value, placeholder, max) {
  const n = node('input', 'fg-input'); n.value = value; n.placeholder = placeholder; n.maxLength = max; return n;
}
function send(st, a) {
  try {
    const result = st.ctx.send(a);
    if (result?.catch) result.catch(err => { st.error = err?.message || 'No se pudo enviar.'; draw(st); });
  } catch (err) { st.error = err?.message || 'No se pudo enviar.'; draw(st); }
}
function compress(file) {
  return new Promise((resolve, reject) => {
    if (!file.type.startsWith('image/') || file.size > 15 * 1024 * 1024) {
      reject(new Error('Elige imágenes de hasta 15 MB.')); return;
    }
    const url = URL.createObjectURL(file);
    const img = new Image();
    const finish = () => URL.revokeObjectURL(url);
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas'); canvas.width = 128; canvas.height = 128;
        const c = canvas.getContext('2d');
        const scale = Math.max(128 / img.width, 128 / img.height);
        c.fillStyle = '#eee8ff'; c.fillRect(0, 0, 128, 128);
        c.drawImage(img, (128-img.width*scale)/2, (128-img.height*scale)/2, img.width*scale, img.height*scale);
        const image = canvas.toDataURL('image/jpeg', .72);
        resolve({ name: file.name.replace(/\.[^.]+$/, '').slice(0, 40) || 'Personaje', image });
      } catch { reject(new Error('No se pudo convertir la foto.')); }
      finally { finish(); }
    };
    img.onerror = () => { finish(); reject(new Error('No se pudo abrir la foto.')); };
    img.src = url;
  });
}
function draw(st) {
  const { el, g, ctx } = st;
  const root = node('div', 'faces-game');
  const head = node('header', 'fg-head');
  const title = node('div');
  title.append(node('p', 'fg-kicker', 'Mesa · Caras'), node('h1', '', '¿Quién se esconde?'),
    node('p', 'fg-muted', 'Ronda ' + g.round + ' · ' + (ctx.players.find(p => p.id === ctx.id)?.name || 'Jugador')));
  head.append(title);
  const host = g.host === ctx.id;
  const playing = g.phase === 'playing';
  const mine = g.turn === ctx.id;
  const dirty = JSON.stringify(st.draft) !== st.signature;
  if (g.phase === 'config' && host)
    head.append(button('Empezar partida', () => send(st, { type: 'begin' }), false, dirty || ctx.players.length < 2));
  if (g.phase === 'won' && host)
    head.append(button('Nueva ronda', () => send(st, { type: 'next' })));
  root.append(head);
  const layout = node('div', 'fg-layout'), boardPanel = panel(), side = panel();
  const board = node('div', 'fg-board');
  if (g.phase === 'config') {
    boardPanel.append(node('h2', '', host ? 'Prepara el mazo' : 'Mazo de la sala'));
    boardPanel.append(note(host ? 'Edita los nombres o añade fotos. Guarda el mazo antes de empezar.' : 'La persona anfitriona prepara el mazo.'));
    if (host) {
      const file = node('input', 'fg-file'); file.type = 'file'; file.accept = 'image/*'; file.multiple = true;
      file.addEventListener('change', async () => {
        const files = [...file.files];
        try {
          if (files.length > 24 - st.draft.length) throw new Error('El mazo admite hasta 24 personajes.');
          const added = await Promise.all(files.map(compress));
          st.draft.push(...added); st.error = ''; draw(st);
        } catch (err) { st.error = err.message; draw(st); }
      });
      boardPanel.append(button('Añadir fotos', () => file.click(), true), file);
    }
    const cards = host ? st.draft : g.deck;
    cards.forEach((card, i) => {
      if (!host) {
        const tile = node('div', 'fg-tile'); tile.append(picture(card), node('span', 'fg-label', card.name)); board.append(tile); return;
      }
      const edit = node('div', 'fg-edit');
      const tile = node('div', 'fg-tile'); tile.append(picture(card));
      const name = input(card.name, 'Nombre', 40); name.setAttribute('aria-label', 'Nombre del personaje ' + (i+1));
      name.addEventListener('input', () => { card.name = name.value; updateSave(); });
      edit.append(tile, name, button('Quitar', () => { st.draft.splice(i, 1); draw(st); }, true, st.draft.length <= 2));
      board.append(edit);
    });
    boardPanel.append(board);
    if (host) {
      const save = button('Guardar mazo', () => {
        if (st.draft.some(c => !c.name.trim()) || new Set(st.draft.map(c => c.name.trim().toLocaleLowerCase('es'))).size !== st.draft.length) {
          st.error = 'Usa nombres distintos y completos.'; draw(st); return;
        }
        st.error = ''; send(st, { type: 'deck', cards: st.draft.map(c => ({ name: c.name.trim(), image: c.image })) });
      }, false, !dirty);
      function updateSave() {
        save.disabled = JSON.stringify(st.draft) === st.signature;
        const start = head.querySelector('button');
        if (start) start.disabled = !save.disabled || ctx.players.length < 2;
      }
      boardPanel.append(save);
      if (dirty) head.querySelector('button').disabled = true;
    }
  } else {
    const rivalName = g.rivalName || 'el siguiente rival';
    boardPanel.append(node('h2', '', st.guessing ? 'Elige tu intento' : 'Tu tablero privado'));
    boardPanel.append(note(st.guessing ? '¿Qué personaje tiene ' + rivalName + '? Puedes elegir cualquier carta.' :
      'Toca una carta para descartarla o recuperarla. Solo tú ves tus descartes.'));
    g.deck.forEach(card => {
      const out = g.discarded.includes(card.id);
      const tile = node('button', 'fg-tile' + (!st.guessing && out ? ' fg-out' : '') +
        (st.guessing && st.choice === card.id ? ' fg-selected' : ''));
      tile.type = 'button'; tile.append(picture(card), node('span', 'fg-label', card.name));
      tile.disabled = !playing;
      if (playing) tile.setAttribute('aria-pressed', String(st.guessing ? st.choice === card.id : out));
      tile.addEventListener('click', () => {
        if (st.guessing) { st.choice = card.id; draw(st); }
        else send(st, { type: 'discard', cardId: card.id });
      });
      board.append(tile);
    });
    boardPanel.append(board);
    if (st.guessing && playing) {
      boardPanel.append(button('Confirmar intento', () => {
        const cardId = st.choice; st.guessing = false; st.choice = null; draw(st);
        send(st, { type: 'guess', cardId });
      }, false, !st.choice || !mine || !!g.question), button('Cancelar', () => { st.guessing = false; st.choice = null; draw(st); }, true));
    }
    const own = g.deck.find(c => c.id === g.secret);
    if (own) side.append(note('Tu personaje secreto es ' + own.name + '. Responde preguntas sobre él.'));
    if (playing) {
      side.append(node('h2', '', mine ? 'Tu turno' : 'Turno de ' + (ctx.players.find(p => p.id === g.turn)?.name || 'otro jugador')));
      if (g.question) {
        side.append(note((ctx.players.find(p => p.id === g.question.by)?.name || 'Rival') + ' pregunta a ' + (ctx.players.find(p => p.id === g.question.to)?.name || 'su rival') + ': ' + g.question.text));
        if (g.question.to === ctx.id) {
          const row = node('div', 'fg-row');
          ['Sí','No','Tal vez'].forEach(answer => row.append(button(answer, () => send(st, { type: 'answer', answer }), true)));
          side.append(row);
        } else side.append(node('p', 'fg-muted', 'Esperando la respuesta del rival señalado.'));
      } else if (mine) {
        side.append(note('Tu rival es ' + rivalName + '. Pregunta sobre su personaje o intenta adivinarlo.'));
        const question = input(st.question, '¿Tiene sombrero?', 120);
        question.setAttribute('aria-label', 'Pregunta para el rival');
        question.addEventListener('input', () => { st.question = question.value; });
        side.append(question, button('Preguntar', () => {
          if (question.value.trim().length < 3) { st.error = 'Escribe al menos 3 caracteres.'; draw(st); return; }
          st.error = ''; st.question = ''; st.guessing = false;
          send(st, { type: 'ask', text: question.value });
        }), button('Adivinar personaje', () => { st.guessing = true; st.choice = null; draw(st); }, true));
      } else side.append(node('p', 'fg-muted', 'Espera tu turno.'));
    } else if (g.phase === 'won') side.append(note('Ganó ' + (g.winner?.name || 'un jugador') + '. Personaje: ' + (g.winner?.card?.name || '')));
  }
  side.append(node('h2', '', 'Actividad'));
  const log = node('ul', 'fg-log');
  for (const item of g.log ?? []) log.append(node('li', '', item.by + ' · ' + item.text));
  if (!log.childElementCount) log.append(node('li', 'fg-muted', 'Aquí aparecerá la actividad.'));
  side.append(log);
  if (st.error) {
    const error = node('p', 'fg-error', st.error); error.setAttribute('role', 'alert'); side.append(error);
    side.append(button('Cerrar aviso', () => { st.error = ''; draw(st); }, true));
  }
  layout.append(boardPanel, side); root.append(layout); el.replaceChildren(root);
}
export function render(el, g, ctx) {
  if (!document.getElementById('faces-style')) {
    const style = node('style'); style.id = 'faces-style'; style.textContent = STYLE; document.head.append(style);
  }
  let st = states.get(el);
  if (!st || st.ctx.id !== ctx.id) {
    st = { ctx, g, signature: '', draft: [], guessing: false, choice: null, question: '', error: '' };
    states.set(el, st);
  }
  const signature = JSON.stringify(g.deck);
  if (signature !== st.signature) {
    st.signature = signature; st.draft = g.deck.map(c => ({ ...c }));
  }
  if (st.g.round !== g.round || st.g.phase !== g.phase || g.turn !== ctx.id || g.question) {
    st.guessing = false; st.choice = null; st.question = '';
  }
  st.g = g; st.ctx = ctx; draw(st);
}
