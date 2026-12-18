import { icons } from './icons.js';

const BUTTONS = [
  { name: 'left', cls: 'tc-left', html: icons.left, label: 'Steer left' },
  { name: 'right', cls: 'tc-right', html: icons.right, label: 'Steer right' },
  { name: 'brake', cls: 'tc-brake', html: '<span>BRK</span>', label: 'Brake' },
  { name: 'gas', cls: 'tc-gas', html: '<span>GAS</span>', label: 'Accelerate' },
  { name: 'nitro', cls: 'tc-nitro', html: icons.bolt, label: 'Nitro' },
];

export class TouchControls {
  constructor(root, input, { onAutopilot }) {
    this.input = input;
    this.el = document.createElement('div');
    this.el.className = 'touch-controls';
    for (const b of BUTTONS) {
      const btn = document.createElement('button');
      btn.className = `tc ${b.cls}`;
      btn.innerHTML = b.html;
      btn.setAttribute('aria-label', b.label);
      const press = (e) => {
        e.preventDefault();
        if (e.pointerId !== undefined) btn.setPointerCapture?.(e.pointerId);
        btn.classList.add('down');
        input.setTouch(b.name, true);
      };
      const release = (e) => {
        e.preventDefault();
        btn.classList.remove('down');
        input.touch[b.name] = false;
      };
      btn.addEventListener('pointerdown', press);
      btn.addEventListener('pointerup', release);
      btn.addEventListener('pointercancel', release);
      btn.addEventListener('lostpointercapture', release);
      btn.addEventListener('contextmenu', (e) => e.preventDefault());
      this.el.appendChild(btn);
    }
    const auto = document.createElement('button');
    auto.className = 'tc tc-auto';
    auto.innerHTML = `${icons.auto}<span>AUTO</span>`;
    auto.setAttribute('aria-label', 'Toggle autopilot');
    auto.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      input.setDevice('touch');
      onAutopilot();
    });
    this.el.appendChild(auto);
    this.autoBtn = auto;
    root.appendChild(this.el);
  }

  show(visible) {
    this.el.classList.toggle('visible', visible);
    if (!visible) for (const k of Object.keys(this.input.touch)) this.input.touch[k] = false;
  }

  setAutopilot(on) {
    this.autoBtn.classList.toggle('on', on);
  }
}
