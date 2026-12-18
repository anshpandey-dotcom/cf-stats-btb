const EDGE_ACTIONS = ['pause', 'autopilot', 'mute', 'nextTrack', 'playPause'];
const BLOCK_DEFAULT = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Tab']);
const DEADZONE = 0.16;
const PAD = { A: 0, B: 1, X: 2, Y: 3, LB: 4, RB: 5, LT: 6, RT: 7, BACK: 8, START: 9, UP: 12, DOWN: 13, LEFT: 14, RIGHT: 15 };

function applyDeadzone(v) {
  const a = Math.abs(v);
  if (a < DEADZONE) return 0;
  return Math.sign(v) * Math.min(1, (a - DEADZONE) / (1 - DEADZONE));
}

export class InputManager {
  constructor(canvas, settings) {
    this.canvas = canvas;
    this.settings = settings;
    this.listeners = new Map();
    this.keys = new Set();
    this.mouse = { x: 0.5, left: false, right: false, travel: 0 };
    this.touch = { left: false, right: false, gas: false, brake: false, nitro: false };
    this.padIndex = null;
    this.padPrev = [];
    this.padConnected = false;
    this.navHeld = null;
    this.navTimer = 0;
    this.uiMode = true;
    this.capture = null;
    this.touchCapable = matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 0;
    this.active = matchMedia('(pointer: coarse)').matches ? 'touch' : 'keyboard';
    this.controls = { steer: 0, steerTarget: null, throttle: 0, brake: 0, nitro: false };
    this.bind();
  }

  on(name, fn) {
    if (!this.listeners.has(name)) this.listeners.set(name, new Set());
    this.listeners.get(name).add(fn);
    return () => this.listeners.get(name).delete(fn);
  }

  emit(name, payload) {
    const set = this.listeners.get(name);
    if (set) for (const fn of set) fn(payload);
  }

  setDevice(device) {
    if (this.active === device) return;
    this.active = device;
    if (device !== 'mouse') {
      this.mouse.left = false;
      this.mouse.right = false;
    }
    this.emit('device', device);
  }

  bind() {
    window.addEventListener('keydown', (e) => this.onKeyDown(e));
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
    window.addEventListener('blur', () => this.clearHeld());

    window.addEventListener('pointermove', (e) => {
      if (e.pointerType !== 'mouse') return;
      this.mouse.x = e.clientX / window.innerWidth;
      this.mouse.travel += Math.abs(e.movementX) + Math.abs(e.movementY);
      if (this.mouse.travel > 40) this.setDevice('mouse');
    });
    window.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'touch' || e.pointerType === 'pen') this.setDevice('touch');
      else if (e.pointerType === 'mouse') {
        this.mouse.x = e.clientX / window.innerWidth;
        if (e.target === this.canvas) this.setDevice('mouse');
      }
    });
    this.canvas.addEventListener('mousedown', (e) => {
      if (e.button === 0) this.mouse.left = true;
      if (e.button === 2) this.mouse.right = true;
    });
    window.addEventListener('mouseup', (e) => {
      if (e.button === 0) this.mouse.left = false;
      if (e.button === 2) this.mouse.right = false;
    });
    this.canvas.addEventListener('contextmenu', (e) => e.preventDefault());

    window.addEventListener('gamepadconnected', (e) => {
      if (this.padIndex === null) this.padIndex = e.gamepad.index;
      this.padConnected = true;
      this.emit('gamepad', { connected: true, id: e.gamepad.id });
    });
    window.addEventListener('gamepaddisconnected', (e) => {
      if (e.gamepad.index !== this.padIndex) return;
      this.padIndex = null;
      this.padConnected = false;
      this.padPrev = [];
      if (this.active === 'gamepad') this.setDevice('keyboard');
      this.emit('gamepad', { connected: false, id: e.gamepad.id });
    });
  }

  clearHeld() {
    this.keys.clear();
    this.mouse.left = false;
    this.mouse.right = false;
    for (const k of Object.keys(this.touch)) this.touch[k] = false;
  }

  captureKey(callback) {
    this.capture = callback;
  }

  onKeyDown(e) {
    if (this.capture) {
      e.preventDefault();
      const cb = this.capture;
      this.capture = null;
      if (e.code === 'Escape') cb(undefined);
      else if (e.code === 'Backspace' || e.code === 'Delete') cb('');
      else cb(e.code);
      return;
    }
    const tag = e.target && e.target.tagName;
    if (tag === 'INPUT' && e.target.type !== 'range' && e.target.type !== 'checkbox') return;
    const vertical = e.code === 'ArrowUp' || e.code === 'ArrowDown';
    if (this.uiMode && vertical) e.preventDefault();
    else if (BLOCK_DEFAULT.has(e.code) && !(tag === 'INPUT' || tag === 'SELECT' || (this.uiMode && tag === 'BUTTON'))) e.preventDefault();
    this.setDevice('keyboard');
    this.keys.add(e.code);
    if (this.uiMode && vertical) this.emit('nav', e.code === 'ArrowUp' ? 'up' : 'down');
    if (e.repeat) return;
    const bindings = this.settings.bindings;
    for (const action of EDGE_ACTIONS) {
      if (bindings[action].includes(e.code)) {
        e.preventDefault();
        this.emit('action', action);
      }
    }
  }

  held(action) {
    const [a, b] = this.settings.bindings[action];
    return (a && this.keys.has(a)) || (b && this.keys.has(b));
  }

  setTouch(name, pressed) {
    this.touch[name] = pressed;
    this.setDevice('touch');
  }

  pollGamepad(dt) {
    if (!navigator.getGamepads) return null;
    let pads;
    try {
      pads = navigator.getGamepads();
    } catch {
      return null;
    }
    let pad = this.padIndex !== null ? pads[this.padIndex] : null;
    if (!pad) {
      pad = Array.from(pads).find((p) => p && p.connected) || null;
      if (pad) {
        this.padIndex = pad.index;
        this.padConnected = true;
      }
    }
    if (!pad) return null;

    const pressed = pad.buttons.map((b) => b.pressed || b.value > 0.5);
    const was = (i) => !!this.padPrev[i];
    const down = (i) => pressed[i] && !was(i);
    const stickX = applyDeadzone(pad.axes[0] || 0);
    const stickY = applyDeadzone(pad.axes[1] || 0);

    if (pressed.some(Boolean) || Math.abs(stickX) > 0.3 || Math.abs(stickY) > 0.3) this.setDevice('gamepad');

    if (down(PAD.START)) this.emit('action', 'pause');
    if (down(PAD.Y)) this.emit('action', 'autopilot');
    if (down(PAD.BACK)) this.emit('action', 'nextTrack');

    if (this.uiMode && this.active === 'gamepad') {
      let dir = null;
      if (pressed[PAD.UP] || stickY < -0.6) dir = 'up';
      else if (pressed[PAD.DOWN] || stickY > 0.6) dir = 'down';
      else if (pressed[PAD.LEFT] || stickX < -0.6) dir = 'left';
      else if (pressed[PAD.RIGHT] || stickX > 0.6) dir = 'right';
      if (dir !== this.navHeld) {
        this.navHeld = dir;
        this.navTimer = 0.35;
        if (dir) this.emit('nav', dir);
      } else if (dir) {
        this.navTimer -= dt;
        if (this.navTimer <= 0) {
          this.navTimer = 0.14;
          this.emit('nav', dir);
        }
      }
      if (down(PAD.A)) this.emit('confirm');
      if (down(PAD.B)) this.emit('back');
    }

    this.padPrev = pressed;
    return {
      steer: stickX || (pressed[PAD.RIGHT] ? 1 : 0) - (pressed[PAD.LEFT] ? 1 : 0),
      throttle: pad.buttons[PAD.RT] ? pad.buttons[PAD.RT].value : 0,
      brake: pad.buttons[PAD.LT] ? pad.buttons[PAD.LT].value : 0,
      nitro: !!pressed[PAD.RB],
    };
  }

  update(dt) {
    this.mouse.travel = Math.max(0, this.mouse.travel - dt * 150);
    const pad = this.pollGamepad(dt);
    const c = this.controls;
    const kbSteer = (this.held('right') ? 1 : 0) - (this.held('left') ? 1 : 0);
    const touchSteer = (this.touch.right ? 1 : 0) - (this.touch.left ? 1 : 0);

    c.steer = Math.max(-1, Math.min(1, kbSteer + touchSteer + (pad ? pad.steer : 0)));
    c.throttle = Math.max(this.held('accelerate') ? 1 : 0, this.touch.gas ? 1 : 0, pad ? pad.throttle : 0);
    c.brake = Math.max(this.held('brake') ? 1 : 0, this.touch.brake ? 1 : 0, pad ? pad.brake : 0);
    c.nitro = this.held('nitro') || this.touch.nitro || (pad ? pad.nitro : false);
    c.steerTarget = null;

    if (this.active === 'mouse') {
      if (this.mouse.left) c.throttle = 1;
      if (this.mouse.right) c.brake = 1;
      if (kbSteer === 0) {
        const sens = this.settings.mouseSensitivity;
        c.steerTarget = Math.max(-1, Math.min(1, (this.mouse.x * 2 - 1) * sens));
      }
    }
    return c;
  }
}
