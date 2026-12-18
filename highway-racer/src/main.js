import './style.css';
import { Game } from './game/Game.js';
import { store } from './game/Storage.js';
import { InputManager } from './input/InputManager.js';
import { AudioEngine } from './audio/AudioEngine.js';
import { MusicPlayer } from './audio/MusicPlayer.js';
import { UI } from './ui/UI.js';

const canvas = document.getElementById('scene');
const root = document.getElementById('ui');

function showFatal(message) {
  root.innerHTML = `<div class="fatal"><h1>Highway Rush</h1><p></p></div>`;
  root.querySelector('p').textContent = message;
}

try {
  const input = new InputManager(canvas, store.settings);
  const audio = new AudioEngine(store.settings);
  const game = new Game(canvas, input);
  game.audio = audio;
  const music = new MusicPlayer(audio, store.settings);
  new UI(root, { game, input, audio, music, store });
  if (import.meta.env.DEV) window.__game = { game, input, audio, music, store };
} catch (err) {
  showFatal(/webgl/i.test(String(err && err.message)) ? 'Your browser could not start WebGL. Try enabling hardware acceleration or a different browser.' : 'Something went wrong while starting the game. Please reload the page.');
  throw err;
}
