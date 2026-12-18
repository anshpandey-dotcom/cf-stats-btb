const NAMED = {
  ArrowLeft: '←',
  ArrowRight: '→',
  ArrowUp: '↑',
  ArrowDown: '↓',
  ShiftLeft: 'L-Shift',
  ShiftRight: 'R-Shift',
  ControlLeft: 'L-Ctrl',
  ControlRight: 'R-Ctrl',
  AltLeft: 'L-Alt',
  AltRight: 'R-Alt',
  MetaLeft: 'L-Meta',
  MetaRight: 'R-Meta',
  Escape: 'Esc',
  Space: 'Space',
  Enter: 'Enter',
  Tab: 'Tab',
  Backquote: '`',
  Minus: '-',
  Equal: '=',
  BracketLeft: '[',
  BracketRight: ']',
  Semicolon: ';',
  Quote: "'",
  Backslash: '\\',
  Comma: ',',
  Period: '.',
  Slash: '/',
  CapsLock: 'Caps',
};

export function keyLabel(code) {
  if (!code) return '—';
  if (NAMED[code]) return NAMED[code];
  if (code.startsWith('Key')) return code.slice(3);
  if (code.startsWith('Digit')) return code.slice(5);
  if (code.startsWith('Numpad')) return 'Num ' + code.slice(6);
  return code;
}

export function bindingLabel(binding) {
  return binding.filter(Boolean).map(keyLabel).join(' / ') || '—';
}

export const ACTION_LABELS = {
  left: 'Steer left',
  right: 'Steer right',
  accelerate: 'Accelerate',
  brake: 'Brake',
  nitro: 'Nitro',
  pause: 'Pause',
  autopilot: 'Autopilot',
  mute: 'Mute all',
  nextTrack: 'Next track',
  playPause: 'Play / pause music',
};
