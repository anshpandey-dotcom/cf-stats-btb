import { HUD } from './HUD.js';
import { Toast } from './Toast.js';
import { TouchControls } from './TouchControls.js';
import { MusicPanel } from './MusicPanel.js';
import { Garage } from './Garage.js';
import { Settings } from './Settings.js';
import { buildMenu, buildPause, buildGameOver, buildScores } from './Screens.js';
import { controlHints, DEVICE_NAMES } from './hints.js';
import { icons, deviceIcon } from './icons.js';

const FOCUSABLE = 'button:not([disabled]), input:not([type="file"]), [tabindex="0"]';

export class UI {
  constructor(root, { game, input, audio, music, store }) {
    this.root = root;
    this.game = game;
    this.input = input;
    this.audio = audio;
    this.music = music;
    this.store = store;
    this.stack = [];

    this.toast = new Toast(root);
    this.hud = new HUD(root, { onPause: () => this.pauseGame('Paused') });
    this.touch = new TouchControls(root, input, { onAutopilot: () => game.toggleAutopilot() });

    this.menu = buildMenu({
      play: () => this.startGame(),
      garage: () => this.openGarage(),
      settings: () => this.push('settings'),
      scores: () => this.push('scores'),
    });
    this.pauseScreen = buildPause({
      resume: () => this.resumeGame(),
      restart: () => this.startGame(),
      settings: () => this.push('settings'),
      quit: () => this.goMenu(),
    });
    this.gameOver = buildGameOver({
      restart: () => this.startGame(),
      garage: () => this.openGarage(),
      menu: () => this.goMenu(),
    });
    this.scores = buildScores({ back: () => this.back() });
    this.garage = new Garage({
      store,
      toast: this.toast,
      onPreview: (model, color) => game.setLook(model, color),
      onPurchase: () => audio.play('purchase'),
      onBack: () => this.back(),
    });
    this.settings = new Settings({
      store,
      input,
      toast: this.toast,
      onQuality: (q) => game.applyQuality(q),
      onVolume: (key, value) => this.setVolume(key, value),
      onMute: (muted) => {
        store.settings.muted = muted;
        audio.applyVolumes();
        store.save();
        this.musicPanel.syncVolume();
      },
      onReset: () => this.resetData(),
      onBack: () => this.back(),
    });

    this.screens = {
      menu: this.menu.el,
      pause: this.pauseScreen.el,
      gameover: this.gameOver.el,
      scores: this.scores.el,
      garage: this.garage.el,
      settings: this.settings.el,
    };
    this.screenLayer = document.createElement('div');
    this.screenLayer.className = 'screens';
    for (const el of Object.values(this.screens)) this.screenLayer.appendChild(el);
    root.appendChild(this.screenLayer);

    this.musicPanel = new MusicPanel(root, {
      player: music,
      settings: store.settings,
      toast: this.toast,
      onVolume: (key, value) => this.setVolume(key, value),
      onSave: () => store.save(),
    });

    this.wire();
    this.setScreen('menu');
    this.onDevice(input.active);
    this.refreshMenu();
  }

  wire() {
    const { game, input, audio, music } = this;

    input.on('device', (d) => this.onDevice(d));
    input.on('action', (a) => this.onAction(a));
    input.on('nav', (dir) => this.navigate(dir));
    input.on('confirm', () => {
      const el = document.activeElement;
      if (el && el !== document.body && this.root.contains(el)) el.click();
      else this.navigate('down');
    });
    input.on('back', () => this.onBack());
    input.on('gamepad', ({ connected }) => {
      this.toast.show(connected ? 'Gamepad connected' : 'Gamepad disconnected', icons.gamepad);
      if (!connected) this.pauseGame('Gamepad disconnected');
    });

    document.addEventListener('visibilitychange', () => {
      if (document.hidden) this.pauseGame('Paused while the tab was hidden');
    });
    window.addEventListener('blur', () => {
      if (game.state === 'playing' && input.active !== 'gamepad') this.pauseGame('Window lost focus');
    });

    game.on('state', ({ state }) => this.onState(state));
    game.on('nearmiss', ({ points, combo, side }) => {
      this.hud.popup(`Near miss +${points}`, 'miss');
      if (combo > 1 && combo % 5 === 0) this.hud.popup(`x${combo} streak!`, 'combo');
      audio.play('nearMiss', side);
    });
    game.on('coin', () => audio.play('coin'));
    game.on('crash', () => audio.play('crash'));
    game.on('nitro', (on) => {
      if (on) audio.play('nitro');
    });
    game.on('autopilot', (on) => {
      this.hud.setAutopilot(on);
      this.touch.setAutopilot(on);
      const changed = this.autopilotShown !== on;
      this.autopilotShown = on;
      if (changed && game.state === 'playing') this.toast.show(on ? 'Autopilot on · score x0.25' : 'Autopilot off', icons.auto);
    });
    game.on('gameover', (result) => {
      this.gameOver.fill(result);
      this.setScreen('gameover');
    });
    game.on('frame', (dt) => {
      if (game.state === 'playing' || game.state === 'crashing') this.hud.update(dt, game, this.store.bestScore);
      this.musicPanel.pulse(audio.bass);
      audio.update(dt);
    });

    music.onChange((s) => {
      if (this.lastTrack !== s.track && s.track && audio.ready && s.playing) {
        if (this.lastTrack !== undefined) this.toast.show(s.track.name, icons.music, 2200);
      }
      this.lastTrack = s.track;
    });

    this.root.addEventListener('click', (e) => {
      if (e.target.closest('button')) audio.play('click');
    });
  }

  onDevice(device) {
    const bindings = this.store.settings.bindings;
    document.body.dataset.device = device;
    this.hud.setDevice(device, bindings);
    this.menu.refs.hints.innerHTML = `<span class="device-chip">${deviceIcon(device)}${DEVICE_NAMES[device]}</span>${controlHints(device, bindings, 'menu')}<span class="hint-sep"></span>${controlHints(device, bindings, 'play')}`;
    this.updateTouchVisibility();
    if (device !== 'mouse' && device !== 'touch' && this.stack.length && !this.screenHasFocus()) this.focusFirst();
  }

  onAction(action) {
    const { game, music, audio } = this;
    if (action === 'pause') {
      if (game.state === 'playing') this.pauseGame('Paused');
      else this.onBack();
      return;
    }
    if (action === 'autopilot') {
      game.toggleAutopilot();
      return;
    }
    if (action === 'mute') {
      const muted = audio.toggleMute();
      this.store.save();
      this.musicPanel.syncVolume();
      this.toast.show(muted ? 'Muted' : 'Sound on', muted ? icons.muted : icons.volume);
      return;
    }
    if (action === 'nextTrack') {
      music.next();
      this.toast.show(`Next: ${music.current.name}`, icons.next);
      return;
    }
    if (action === 'playPause') {
      const playing = music.toggle();
      this.toast.show(playing ? `Playing: ${music.current.name}` : 'Music paused', playing ? icons.play : icons.pause);
    }
  }

  onBack() {
    const top = this.stack[this.stack.length - 1];
    if (!top) return;
    if (top === 'pause') this.resumeGame();
    else if (top === 'settings' || top === 'scores' || top === 'garage') this.back();
  }

  onState(state) {
    const playing = state === 'playing' || state === 'crashing';
    this.hud.show(playing);
    this.input.uiMode = !playing;
    this.updateTouchVisibility();
    document.body.dataset.state = state;
    this.musicPanel.setCompact(playing);
    if (state === 'playing') this.hud.showHints(this.game.run.distance < 5 ? 8 : 3);
  }

  updateTouchVisibility() {
    const playing = this.game.state === 'playing';
    this.touch.show(playing && this.input.active === 'touch');
  }

  setScreen(name) {
    this.stack = name ? [name] : [];
    this.renderScreens();
  }

  push(name) {
    this.stack.push(name);
    this.renderScreens();
  }

  back() {
    const top = this.stack.pop();
    if (top === 'garage') {
      if (this.game.state === 'garage') this.game.closeGarage();
      if (!this.stack.length) this.stack.push('menu');
    }
    if (!this.stack.length) this.stack.push('menu');
    this.renderScreens();
  }

  renderScreens() {
    const top = this.stack[this.stack.length - 1];
    for (const [name, el] of Object.entries(this.screens)) el.classList.toggle('active', name === top);
    if (top === 'menu') this.refreshMenu();
    if (top === 'scores') this.scores.fill(this.store.data.highScores);
    if (top === 'settings') this.settings.render();
    if (top === 'garage') this.garage.render();
    this.input.uiMode = !!top;
    if (top) requestAnimationFrame(() => this.focusFirst());
  }

  refreshMenu() {
    this.menu.refs.coins.textContent = this.store.data.coins.toLocaleString();
    this.menu.refs.best.textContent = this.store.bestScore.toLocaleString();
  }

  activeScreen() {
    const top = this.stack[this.stack.length - 1];
    return top ? this.screens[top] : null;
  }

  screenHasFocus() {
    const screen = this.activeScreen();
    return screen && screen.contains(document.activeElement);
  }

  focusables() {
    const screen = this.activeScreen();
    if (!screen) return [];
    return Array.from(screen.querySelectorAll(FOCUSABLE)).filter((el) => el.offsetParent !== null);
  }

  focusFirst() {
    if (this.input.active === 'mouse' || this.input.active === 'touch') return;
    const list = this.focusables();
    const preferred = list.find((el) => el.classList.contains('btn-primary')) || list[0];
    preferred?.focus({ preventScroll: false });
  }

  navigate(dir) {
    const list = this.focusables();
    if (!list.length) return;
    const current = document.activeElement;
    const idx = list.indexOf(current);
    if (current && current.type === 'range' && (dir === 'left' || dir === 'right')) {
      const step = parseFloat(current.step) || 0.05;
      const v = parseFloat(current.value) + (dir === 'right' ? step * 5 : -step * 5);
      current.value = Math.min(parseFloat(current.max), Math.max(parseFloat(current.min), v));
      current.dispatchEvent(new Event('input', { bubbles: true }));
      current.dispatchEvent(new Event('change', { bubbles: true }));
      return;
    }
    if (idx === -1) {
      (list.find((el) => el.classList.contains('btn-primary')) || list[0]).focus();
      return;
    }
    const forward = dir === 'down' || dir === 'right';
    const next = list[(idx + (forward ? 1 : -1) + list.length) % list.length];
    next.focus();
    next.scrollIntoView({ block: 'nearest' });
  }

  setVolume(key, value) {
    this.store.settings.volume[key] = value;
    if (value > 0 && this.store.settings.muted && key === 'master') this.store.settings.muted = false;
    this.audio.applyVolumes();
    this.musicPanel.syncVolume();
  }

  startGame() {
    this.setScreen(null);
    this.game.startRun();
  }

  resumeGame() {
    this.setScreen(null);
    this.game.resume();
  }

  pauseGame(reason) {
    if (!this.game.pause()) return;
    this.pauseScreen.refs.reason.textContent = reason === 'Paused' ? '' : reason;
    this.setScreen('pause');
  }

  goMenu() {
    this.game.toMenu();
    this.setScreen('menu');
  }

  openGarage() {
    this.game.openGarage();
    this.setScreen('garage');
  }

  resetData() {
    this.store.reset();
    const s = this.store.settings;
    this.input.settings = s;
    this.audio.settings = s;
    this.music.settings = s;
    this.musicPanel.settings = s;
    this.audio.applyVolumes();
    this.game.applyQuality(s.quality);
    this.game.setLook(this.store.data.selected.model, this.store.data.selected.color);
    this.musicPanel.syncVolume();
    this.onDevice(this.input.active);
    this.toast.show('All data reset', icons.check);
  }
}
