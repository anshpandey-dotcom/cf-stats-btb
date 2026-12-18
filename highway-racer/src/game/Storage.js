const KEY = 'highway-racer:v1';

export const DEFAULT_BINDINGS = {
  left: ['KeyA', 'ArrowLeft'],
  right: ['KeyD', 'ArrowRight'],
  accelerate: ['KeyW', 'ArrowUp'],
  brake: ['KeyS', 'ArrowDown'],
  nitro: ['ShiftLeft', 'ShiftRight'],
  pause: ['Escape', ''],
  autopilot: ['KeyT', ''],
  mute: ['KeyM', ''],
  nextTrack: ['KeyN', ''],
  playPause: ['KeyP', ''],
};

function defaults() {
  return {
    settings: {
      quality: 'medium',
      mouseSensitivity: 1,
      volume: { master: 0.8, music: 0.6, engine: 0.5, effects: 0.8 },
      muted: false,
      bindings: structuredClone(DEFAULT_BINDINGS),
      musicPanelOpen: false,
      shuffle: false,
      repeat: 'all',
      lastStation: 0,
    },
    highScores: [],
    coins: 0,
    owned: { models: ['sedan'], colors: ['crimson'] },
    selected: { model: 'sedan', color: 'crimson' },
    stats: { runs: 0, bestCombo: 0, totalDistance: 0 },
  };
}

function merge(base, saved) {
  if (!saved || typeof saved !== 'object') return base;
  for (const key of Object.keys(base)) {
    if (!(key in saved)) continue;
    const b = base[key];
    const s = saved[key];
    if (b && typeof b === 'object' && !Array.isArray(b)) base[key] = merge(b, s);
    else if (Array.isArray(b) === Array.isArray(s) && typeof b === typeof s) base[key] = s;
  }
  return base;
}

class Store {
  constructor() {
    this.data = defaults();
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) this.data = merge(defaults(), JSON.parse(raw));
    } catch {
      this.data = defaults();
    }
    for (const action of Object.keys(DEFAULT_BINDINGS)) {
      const b = this.data.settings.bindings[action];
      if (!Array.isArray(b) || b.length !== 2) this.data.settings.bindings[action] = [...DEFAULT_BINDINGS[action]];
    }
  }

  get settings() {
    return this.data.settings;
  }

  save() {
    try {
      localStorage.setItem(KEY, JSON.stringify(this.data));
    } catch {
      return false;
    }
    return true;
  }

  addScore(entry) {
    const list = this.data.highScores;
    list.push(entry);
    list.sort((a, b) => b.score - a.score);
    list.length = Math.min(list.length, 10);
    this.save();
    return list.indexOf(entry);
  }

  get bestScore() {
    return this.data.highScores[0]?.score || 0;
  }

  reset() {
    this.data = defaults();
    this.save();
  }
}

export const store = new Store();
