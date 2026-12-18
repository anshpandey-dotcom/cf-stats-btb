import { icons } from './icons.js';
import { keyLabel, ACTION_LABELS } from './keys.js';
import { bindActions } from './Screens.js';
import { DEFAULT_BINDINGS } from '../game/Storage.js';

const TABS = ['graphics', 'controls', 'audio', 'data'];
const VOLUMES = [
  ['master', 'Master'],
  ['music', 'Music'],
  ['engine', 'Engine'],
  ['effects', 'Effects'],
];

export class Settings {
  constructor({ store, input, onQuality, onVolume, onMute, onBack, onReset, toast }) {
    this.store = store;
    this.input = input;
    this.onQuality = onQuality;
    this.onVolume = onVolume;
    this.onMute = onMute;
    this.onReset = onReset;
    this.toast = toast;
    this.tab = 'graphics';
    this.resetArmed = false;

    this.el = document.createElement('section');
    this.el.className = 'screen screen-settings';
    this.el.dataset.screen = 'settings';
    this.el.innerHTML = `
      <div class="card card-wide settings-card">
        <h2>Settings</h2>
        <div class="tabs" role="tablist">
          ${TABS.map((t) => `<button class="tab" role="tab" data-tab="${t}">${t[0].toUpperCase() + t.slice(1)}</button>`).join('')}
        </div>
        <div class="tab-body" data-panel="graphics">
          <div class="field">
            <span class="field-label">Graphics quality</span>
            <div class="segmented" data-ref="quality">
              ${['low', 'medium', 'high'].map((q) => `<button data-quality="${q}">${q[0].toUpperCase() + q.slice(1)}</button>`).join('')}
            </div>
          </div>
          <p class="field-help">Low: lower resolution, fewer trees and raindrops. High: sharper rendering and real-time shadows. Anti-aliasing changes take effect after a reload.</p>
        </div>
        <div class="tab-body" data-panel="controls">
          <label class="field">
            <span class="field-label">Mouse sensitivity <b data-ref="sensValue"></b></span>
            <input type="range" min="0.5" max="2.5" step="0.05" data-ref="sens" />
          </label>
          <div class="field">
            <span class="field-label">Keyboard bindings <small>Click a key, then press the new one. Backspace clears, Esc cancels.</small></span>
            <div class="bindings" data-ref="bindings"></div>
            <button class="btn btn-small" data-action="resetKeys">${icons.repeat}<span>Reset keys</span></button>
          </div>
          <div class="field">
            <span class="field-label">Gamepad (fixed)</span>
            <p class="pad-map"><span class="pad-btn">LS</span> Steer <span class="pad-btn">RT</span> Gas <span class="pad-btn">LT</span> Brake <span class="pad-btn">RB</span> Nitro <span class="pad-btn y">Y</span> Autopilot <span class="pad-btn">Back</span> Next track <span class="pad-btn">Start</span> Pause</p>
          </div>
        </div>
        <div class="tab-body" data-panel="audio">
          ${VOLUMES.map(
            ([k, label]) => `<label class="field slider-field">
              <span class="field-label">${label} <b data-vol-value="${k}"></b></span>
              <input type="range" min="0" max="1" step="0.01" data-vol="${k}" />
            </label>`,
          ).join('')}
          <label class="check">
            <input type="checkbox" data-ref="mute" /><span>Mute everything</span>
          </label>
        </div>
        <div class="tab-body" data-panel="data">
          <dl class="run-stats" data-ref="stats"></dl>
          <p class="field-help">Resetting clears high scores, coins, unlocked cars and all settings on this device.</p>
          <button class="btn btn-danger" data-action="reset">${icons.close}<span data-ref="resetLabel">Reset all data</span></button>
        </div>
        <nav class="menu-buttons row">
          <button class="btn btn-primary" data-action="back">${icons.left}<span>Back</span></button>
        </nav>
      </div>`;

    this.refs = {};
    for (const n of this.el.querySelectorAll('[data-ref]')) this.refs[n.dataset.ref] = n;
    const r = this.refs;

    bindActions(this.el, {
      back: () => {
        this.cancelCapture();
        onBack();
      },
      resetKeys: () => {
        this.store.settings.bindings = structuredClone(DEFAULT_BINDINGS);
        this.input.settings = this.store.settings;
        this.store.save();
        this.renderBindings();
        this.toast.show('Key bindings reset', icons.keyboard);
      },
      reset: () => this.handleReset(),
    });

    this.el.querySelector('.tabs').addEventListener('click', (e) => {
      const tab = e.target.closest('[data-tab]');
      if (tab) this.showTab(tab.dataset.tab);
    });
    r.quality.addEventListener('click', (e) => {
      const b = e.target.closest('[data-quality]');
      if (!b) return;
      this.store.settings.quality = b.dataset.quality;
      this.store.save();
      onQuality(b.dataset.quality);
      this.render();
    });
    r.sens.addEventListener('input', () => {
      this.store.settings.mouseSensitivity = parseFloat(r.sens.value);
      r.sensValue.textContent = `${this.store.settings.mouseSensitivity.toFixed(2)}×`;
    });
    r.sens.addEventListener('change', () => this.store.save());
    for (const input of this.el.querySelectorAll('[data-vol]')) {
      input.addEventListener('input', () => {
        onVolume(input.dataset.vol, parseFloat(input.value));
        this.el.querySelector(`[data-vol-value="${input.dataset.vol}"]`).textContent = `${Math.round(input.value * 100)}%`;
      });
      input.addEventListener('change', () => this.store.save());
    }
    r.mute.addEventListener('change', () => onMute(r.mute.checked));
    r.bindings.addEventListener('click', (e) => {
      const b = e.target.closest('[data-bind]');
      if (b) this.capture(b);
    });
  }

  showTab(tab) {
    this.cancelCapture();
    this.tab = tab;
    for (const t of this.el.querySelectorAll('[data-tab]')) {
      t.classList.toggle('active', t.dataset.tab === tab);
      t.setAttribute('aria-selected', String(t.dataset.tab === tab));
    }
    for (const p of this.el.querySelectorAll('[data-panel]')) p.classList.toggle('active', p.dataset.panel === tab);
  }

  render() {
    const s = this.store.settings;
    const r = this.refs;
    for (const b of r.quality.querySelectorAll('[data-quality]')) b.classList.toggle('active', b.dataset.quality === s.quality);
    r.sens.value = s.mouseSensitivity;
    r.sensValue.textContent = `${Number(s.mouseSensitivity).toFixed(2)}×`;
    for (const input of this.el.querySelectorAll('[data-vol]')) {
      input.value = s.volume[input.dataset.vol];
      this.el.querySelector(`[data-vol-value="${input.dataset.vol}"]`).textContent = `${Math.round(input.value * 100)}%`;
    }
    r.mute.checked = !!s.muted;
    this.renderBindings();
    const st = this.store.data.stats;
    r.stats.innerHTML = `
      <div><dt>Runs</dt><dd>${st.runs}</dd></div>
      <div><dt>Total distance</dt><dd>${(st.totalDistance / 1000).toFixed(1)} km</dd></div>
      <div><dt>Best combo</dt><dd>x${st.bestCombo}</dd></div>
      <div><dt>Coins</dt><dd>${this.store.data.coins}</dd></div>`;
    this.resetArmed = false;
    r.resetLabel.textContent = 'Reset all data';
    this.showTab(this.tab);
  }

  renderBindings() {
    const b = this.store.settings.bindings;
    this.refs.bindings.innerHTML = Object.keys(ACTION_LABELS)
      .map(
        (action) => `<div class="binding-row">
          <span>${ACTION_LABELS[action]}</span>
          <button class="keycap" data-bind="${action}" data-slot="0">${keyLabel(b[action][0])}</button>
          <button class="keycap" data-bind="${action}" data-slot="1">${keyLabel(b[action][1])}</button>
        </div>`,
      )
      .join('');
  }

  capture(button) {
    this.cancelCapture();
    const action = button.dataset.bind;
    const slot = Number(button.dataset.slot);
    button.classList.add('listening');
    button.textContent = 'Press a key…';
    this.capturing = button;
    this.input.captureKey((code) => {
      this.capturing = null;
      if (code !== undefined) {
        const bindings = this.store.settings.bindings;
        if (code) {
          for (const other of Object.keys(bindings)) {
            bindings[other] = bindings[other].map((c, i) => (c === code && !(other === action && i === slot) ? '' : c));
          }
        }
        bindings[action][slot] = code;
        this.store.save();
        if (code) this.toast.show(`${ACTION_LABELS[action]}: ${keyLabel(code)}`, icons.keyboard, 1200);
      }
      this.renderBindings();
      this.refs.bindings.querySelector(`[data-bind="${action}"][data-slot="${slot}"]`)?.focus();
    });
  }

  cancelCapture() {
    if (!this.capturing) return;
    this.input.captureKey(null);
    this.capturing = null;
    this.renderBindings();
  }

  handleReset() {
    if (!this.resetArmed) {
      this.resetArmed = true;
      this.refs.resetLabel.textContent = 'Tap again to confirm';
      setTimeout(() => {
        if (!this.resetArmed) return;
        this.resetArmed = false;
        this.refs.resetLabel.textContent = 'Reset all data';
      }, 3500);
      return;
    }
    this.resetArmed = false;
    this.onReset();
    this.render();
  }
}
