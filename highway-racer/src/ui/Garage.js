import { icons } from './icons.js';
import { PLAYER_MODELS, PLAYER_COLORS } from '../game/CarFactory.js';
import { bindActions } from './Screens.js';

const STAT_MAX = { handling: 1.3, nitro: 1.35, top: 1.14 };

const hex = (n) => `#${n.toString(16).padStart(6, '0')}`;
const bar = (label, value, max) => `<span class="stat"><em>${label}</em><i style="--v:${Math.round((value / max) * 100)}%"></i></span>`;

export class Garage {
  constructor({ store, onPreview, onPurchase, onBack, toast }) {
    this.store = store;
    this.onPreview = onPreview;
    this.onPurchase = onPurchase;
    this.toast = toast;
    this.el = document.createElement('section');
    this.el.className = 'screen screen-garage';
    this.el.dataset.screen = 'garage';
    this.el.innerHTML = `
      <div class="garage-panel">
        <header class="garage-head">
          <h2>Garage</h2>
          <span class="wallet">${icons.coin}<b data-ref="coins">0</b></span>
        </header>
        <h3>Cars</h3>
        <div class="garage-models" data-ref="models"></div>
        <h3>Paint</h3>
        <div class="garage-colors" data-ref="colors"></div>
        <nav class="menu-buttons row">
          <button class="btn btn-primary" data-action="back">${icons.left}<span>Done</span></button>
        </nav>
      </div>`;
    this.refs = {};
    for (const n of this.el.querySelectorAll('[data-ref]')) this.refs[n.dataset.ref] = n;
    bindActions(this.el, { back: onBack });
    this.refs.models.addEventListener('click', (e) => {
      const card = e.target.closest('[data-model]');
      if (card) this.choose('models', card.dataset.model);
    });
    this.refs.colors.addEventListener('click', (e) => {
      const sw = e.target.closest('[data-color]');
      if (sw) this.choose('colors', sw.dataset.color);
    });
  }

  choose(kind, id) {
    const data = this.store.data;
    const list = kind === 'models' ? PLAYER_MODELS : PLAYER_COLORS;
    const item = list.find((x) => x.id === id);
    if (!item) return;
    const key = kind === 'models' ? 'model' : 'color';
    if (!data.owned[kind].includes(id)) {
      if (data.coins < item.price) {
        this.toast.show(`Need ${item.price - data.coins} more coins for ${item.name}`, icons.lock);
        const node = this.el.querySelector(`[data-${key}="${id}"]`);
        node?.classList.remove('shake');
        void node?.offsetWidth;
        node?.classList.add('shake');
        return;
      }
      data.coins -= item.price;
      data.owned[kind].push(id);
      this.toast.show(`Unlocked ${item.name}!`, icons.check);
      this.onPurchase();
    }
    data.selected[key] = id;
    this.store.save();
    this.onPreview(data.selected.model, data.selected.color);
    this.render();
    this.el.querySelector(`[data-${key}="${id}"]`)?.focus();
  }

  render() {
    const data = this.store.data;
    this.refs.coins.textContent = data.coins.toLocaleString();
    this.refs.models.innerHTML = PLAYER_MODELS.map((m) => {
      const owned = data.owned.models.includes(m.id);
      const selected = data.selected.model === m.id;
      const status = selected ? `${icons.check}Selected` : owned ? 'Owned' : `${icons.coin}${m.price}`;
      return `<button class="model-card ${selected ? 'selected' : ''} ${owned ? '' : 'locked'}" data-model="${m.id}">
        <span class="model-name">${m.name}</span>
        ${bar('Grip', m.handling, STAT_MAX.handling)}
        ${bar('Nitro', m.nitro, STAT_MAX.nitro)}
        ${bar('Speed', m.top, STAT_MAX.top)}
        <span class="model-status">${status}</span>
      </button>`;
    }).join('');
    this.refs.colors.innerHTML = PLAYER_COLORS.map((c) => {
      const owned = data.owned.colors.includes(c.id);
      const selected = data.selected.color === c.id;
      return `<button class="swatch ${selected ? 'selected' : ''} ${owned ? '' : 'locked'}" data-color="${c.id}" style="--c:${hex(c.hex)};--a:${hex(c.accent)}" aria-label="${c.name}${owned ? '' : `, ${c.price} coins`}">
        <span class="swatch-chip"></span>
        <span class="swatch-name">${c.name}</span>
        <span class="swatch-price">${owned ? (selected ? icons.check : '') : `${icons.coin}${c.price}`}</span>
      </button>`;
    }).join('');
  }
}
