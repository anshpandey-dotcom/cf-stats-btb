import { icons, deviceIcon } from './icons.js';
import { controlHints, DEVICE_NAMES } from './hints.js';
import { NEAR_MISS } from '../game/constants.js';

export class HUD {
  constructor(root, { onPause }) {
    this.el = document.createElement('div');
    this.el.className = 'hud';
    this.el.innerHTML = `
      <div class="hud-score">
        <div class="hud-label">Score</div>
        <div class="hud-value" data-ref="score">0</div>
        <div class="hud-sub"><span data-ref="distance">0.00 km</span> · Best <span data-ref="best">0</span></div>
      </div>
      <div class="hud-center">
        <div class="combo" data-ref="combo">
          <span class="combo-x">x<b data-ref="comboValue">1</b></span>
          <span class="combo-label">Combo</span>
          <span class="combo-bar"><i data-ref="comboBar"></i></span>
        </div>
        <div class="auto-badge" data-ref="auto">${icons.auto}<span>Autopilot</span></div>
        <div class="popups" data-ref="popups"></div>
      </div>
      <div class="hud-right">
        <div class="hud-coins">${icons.coin}<span data-ref="coins">0</span></div>
        <div class="hud-device" data-ref="device" title="Active input">${icons.keyboard}</div>
        <button class="hud-pause" data-ref="pause" aria-label="Pause">${icons.pauseBtn}</button>
      </div>
      <div class="hud-gauges">
        <div class="speedo">
          <span class="speed-value" data-ref="speed">0</span><span class="speed-unit">km/h</span>
        </div>
        <div class="nitro" data-ref="nitroWrap">
          <span class="nitro-icon">${icons.bolt}</span>
          <span class="nitro-track"><i data-ref="nitro"></i></span>
        </div>
      </div>
      <div class="hud-hints" data-ref="hints"></div>
    `;
    root.appendChild(this.el);
    this.refs = {};
    for (const node of this.el.querySelectorAll('[data-ref]')) this.refs[node.dataset.ref] = node;
    this.refs.pause.addEventListener('click', onPause);
    this.cache = {};
    this.hintTimer = 0;
  }

  set(key, value, fn) {
    if (this.cache[key] === value) return;
    this.cache[key] = value;
    fn(value);
  }

  show(visible) {
    this.el.classList.toggle('visible', visible);
  }

  setDevice(device, bindings) {
    this.refs.device.innerHTML = deviceIcon(device);
    this.refs.device.title = `Active input: ${DEVICE_NAMES[device]}`;
    this.refs.hints.innerHTML = controlHints(device, bindings, 'play');
    this.showHints();
  }

  showHints(seconds = 7) {
    this.hintTimer = seconds;
    this.refs.hints.classList.add('visible');
  }

  setAutopilot(on) {
    this.refs.auto.classList.toggle('visible', on);
  }

  update(dt, game, best) {
    const run = game.run;
    const r = this.refs;
    this.set('score', game.score, (v) => (r.score.textContent = v.toLocaleString()));
    this.set('distance', Math.floor(run.distance / 10), (v) => (r.distance.textContent = `${(v / 100).toFixed(2)} km`));
    this.set('best', Math.max(best, game.score), (v) => (r.best.textContent = v.toLocaleString()));
    this.set('coins', run.coins, (v) => (r.coins.textContent = v));
    this.set('speed', Math.round(game.player.speed * 3.6), (v) => (r.speed.textContent = v));
    this.set('nitro', Math.round(game.player.nitro * 100), (v) => (r.nitro.style.transform = `scaleX(${v / 100})`));
    this.set('nitroOn', game.player.nitroActive, (v) => r.nitroWrap.classList.toggle('active', v));
    this.set('nitroReady', game.player.nitro > 0.15, (v) => r.nitroWrap.classList.toggle('empty', !v));
    this.set('combo', run.combo, (v) => {
      r.combo.classList.toggle('visible', v > 0);
      r.comboValue.textContent = v;
      r.combo.classList.remove('bump');
      void r.combo.offsetWidth;
      if (v > 0) r.combo.classList.add('bump');
    });
    if (run.combo > 0) r.comboBar.style.transform = `scaleX(${Math.max(0, run.comboTimer / NEAR_MISS.comboWindow)})`;
    if (this.hintTimer > 0 && game.state === 'playing') {
      this.hintTimer -= dt;
      if (this.hintTimer <= 0) r.hints.classList.remove('visible');
    }
  }

  popup(text, kind = 'miss') {
    const el = document.createElement('div');
    el.className = `popup popup-${kind}`;
    el.textContent = text;
    this.refs.popups.appendChild(el);
    setTimeout(() => el.remove(), 1100);
    while (this.refs.popups.children.length > 4) this.refs.popups.firstChild.remove();
  }
}
