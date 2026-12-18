import { keyLabel } from './keys.js';
import { icons } from './icons.js';

const kbd = (code) => `<kbd>${keyLabel(code)}</kbd>`;
const keys = (binding) => binding.filter(Boolean).map(kbd).join('');
const pad = (label, cls = '') => `<span class="pad-btn ${cls}">${label}</span>`;
const item = (input, text) => `<span class="hint">${input}<em>${text}</em></span>`;

export function controlHints(device, bindings, context = 'play') {
  if (device === 'gamepad') {
    if (context === 'menu') return [item(pad('LS') + pad('D-pad'), 'Navigate'), item(pad('A', 'a'), 'Select'), item(pad('B', 'b'), 'Back')].join('');
    return [
      item(pad('LS'), 'Steer'),
      item(pad('RT'), 'Gas'),
      item(pad('LT'), 'Brake'),
      item(pad('RB'), 'Nitro'),
      item(pad('Y', 'y'), 'Autopilot'),
      item(pad('Start'), 'Pause'),
    ].join('');
  }
  if (device === 'touch') {
    if (context === 'menu') return item(`<span class="hint-icon">${icons.touch}</span>`, 'Tap to choose');
    return [
      item(`<span class="touch-chip">${icons.left}${icons.right}</span>`, 'Steer'),
      item('<span class="touch-chip">GAS</span>', 'Accelerate'),
      item('<span class="touch-chip">BRK</span>', 'Brake'),
      item(`<span class="touch-chip">${icons.bolt}</span>`, 'Nitro'),
    ].join('');
  }
  if (device === 'mouse') {
    if (context === 'menu') return item(`<span class="hint-icon">${icons.mouse}</span>`, 'Click to choose');
    return [
      item(`<span class="hint-icon">${icons.mouse}</span>`, 'Move to steer'),
      item('<span class="mouse-btn">L</span>', 'Gas'),
      item('<span class="mouse-btn">R</span>', 'Brake'),
      item(keys(bindings.nitro), 'Nitro'),
      item(keys(bindings.pause), 'Pause'),
    ].join('');
  }
  if (context === 'menu') return [item(kbd('ArrowUp') + kbd('ArrowDown'), 'Navigate'), item(kbd('Enter'), 'Select'), item(kbd('Escape'), 'Back')].join('');
  return [
    item(keys([bindings.left[0], bindings.right[0]]) + '<i>/</i>' + keys([bindings.left[1], bindings.right[1]]), 'Steer'),
    item(keys(bindings.accelerate), 'Gas'),
    item(keys(bindings.brake), 'Brake'),
    item(keys(bindings.nitro.slice(0, 1)), 'Nitro'),
    item(keys(bindings.autopilot), 'Autopilot'),
    item(keys(bindings.pause), 'Pause'),
  ].join('');
}

export const DEVICE_NAMES = { keyboard: 'Keyboard', mouse: 'Mouse', gamepad: 'Gamepad', touch: 'Touch' };
