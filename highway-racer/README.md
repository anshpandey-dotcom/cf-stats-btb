# Highway Rush

An endless 3D highway driving game that runs in the browser. Weave through traffic on a 4-lane highway, chain near misses into combos, grab coins and spend them in the garage. The radio is synthesized live in the browser, and you can add your own MP3/OGG files.

Built with Vite, vanilla JavaScript (ES modules), Three.js and the Web Audio API. There is no backend: settings, high scores, coins and unlocks are stored in `localStorage`.

## Run it

```bash
npm install
npm run dev
```

Open the URL Vite prints (usually http://localhost:5173).

```bash
npm run build     # production build in dist/
npm run preview   # serve the production build
```

The build uses relative paths, so you can host `dist/` from any static host or subfolder.

## How to play

- Speed rises the further you drive. Score = distance in meters + bonuses.
- **Near miss**: pass close beside a car without touching it. Each one adds to your combo multiplier (up to x10). The combo resets if you go 3.2 seconds without a near miss.
- **Nitro** gives a big burst of speed. The meter refills slowly while you are not using it.
- **Coins** add 10 points each and are kept after the run. Spend them in the **Garage** on 4 cars (with different grip, nitro and top speed) and 6 paint jobs.
- **Autopilot** keeps the car in a lane and changes lanes on its own to avoid traffic. While it is on, distance scores at 25% and near misses do not count. Runs that used it are tagged `AUTO` in the high scores. The main menu runs the same autopilot as a demo in the background.
- The world cycles between day and night (headlights switch on in the dark), and rain rolls in now and then.
- One crash ends the run.

## Controls

The game switches to whichever input you touched last, right away. The on-screen hints and the device icon in the HUD change to match it.

### Keyboard (keys can be changed in Settings › Controls)

| Action | Keys |
| --- | --- |
| Steer | `A` / `D` or `←` / `→` |
| Accelerate | `W` or `↑` |
| Brake | `S` or `↓` |
| Nitro | `Shift` |
| Autopilot on/off | `T` |
| Pause / back | `Esc` |
| Mute everything | `M` |
| Next track | `N` |
| Play / pause music | `P` |

In menus: `↑` / `↓` to move, `Enter` to select, `Esc` to go back.

### Mouse

- Move the cursor left or right to steer (sensitivity in Settings › Controls).
- Left button: accelerate. Right button: brake (the right-click menu is disabled over the game).
- Nitro, pause and the hotkeys stay on the keyboard.

### Gamepad (standard layout, for example Xbox or PlayStation)

| Action | Button |
| --- | --- |
| Steer | Left stick (or D-pad) |
| Accelerate | RT |
| Brake | LT |
| Nitro | RB |
| Autopilot | Y / Triangle |
| Next track | Back / Select |
| Pause | Start / Options |

In menus: left stick or D-pad to move, A to select, B to go back. If the gamepad disconnects during a run, the game pauses.

### Touch

On phones and tablets, on-screen buttons appear while you drive: steer left/right, brake, gas, nitro and AUTO (autopilot). The pause button is at the top right.

The game also pauses on its own when you switch tabs or the window loses focus.

## Music and sound

- **Built-in radio**: three looping tracks generated in real time with Web Audio, so the game needs no audio files:
  - *Chill FM*: lo-fi
  - *Neon Highway*: synthwave
  - *Redline Radio*: rock
- **Your music**: open the music panel (bottom right) and use **Add MP3 / OGG files**. Files are played from local object URLs and never leave your device. They only last for the current session.
- The panel has play/pause, previous, next, shuffle, repeat (all / one / off), volume and the playlist.
- Settings › Audio has separate Master, Music, Engine and Effects volumes, plus a mute switch.
- The engine sound is made from oscillators, with fake gear shifts and pitch that follows your speed. Nitro, near misses, coins and crashes have their own sound effects.
- The road edge lights and the night-sky glow pulse with the bass of whatever is playing, your own files included.
- Browsers block sound until you interact with the page, so audio starts on your first click, tap or key press.

## Settings

- **Graphics**: Low / Medium / High. This changes resolution, tree and raindrop counts, headlight count, and real-time shadows (High only). Anti-aliasing changes take effect after a reload.
- **Controls**: mouse sensitivity, key remapping (two keys per action; Backspace clears a key, Esc cancels).
- **Audio**: volume sliders and mute.
- **Data**: stats, and a reset that clears scores, coins, unlocks and settings.

## Project structure

```
highway-racer/
├── index.html
├── vite.config.js
├── public/favicon.svg
└── src/
    ├── main.js               Startup: wires the game, input, audio and UI together
    ├── style.css             All UI styling (responsive)
    ├── game/
    │   ├── Game.js           Game loop, states, scoring, collisions, camera
    │   ├── World.js          Sky, road, roadside scenery, day/night, rain, beat-reactive lights
    │   ├── Player.js         Player car physics, nitro, headlights
    │   ├── Traffic.js        Pooled traffic cars, spawning, lane changes, near-miss detection
    │   ├── Coins.js          Pooled coins (one InstancedMesh)
    │   ├── Autopilot.js      Lane picking and speed control for autopilot and the menu demo
    │   ├── Effects.js        Speed lines and camera shake
    │   ├── CarFactory.js     Low-poly cars built from Three.js primitives
    │   ├── Storage.js        localStorage save data and default key bindings
    │   └── constants.js      Tuning values and quality presets
    ├── input/
    │   └── InputManager.js   Keyboard, mouse, gamepad and touch with automatic switching
    ├── audio/
    │   ├── AudioEngine.js    AudioContext, volume buses, unlock on first input, bass analyser
    │   ├── EngineSound.js    Synthesized engine
    │   ├── Sfx.js            Nitro, near-miss, coin, crash and UI sounds
    │   ├── Stations.js       The three procedural radio stations
    │   └── MusicPlayer.js    Playlist, shuffle/repeat, uploaded files
    └── ui/
        ├── UI.js             Screen stack, menu navigation, glue between game and UI
        ├── HUD.js            Speed, score, combo, nitro, coins, input icon, hints
        ├── MusicPanel.js     Collapsible music player
        ├── Screens.js        Main menu, pause, game over, high scores
        ├── Garage.js         Car and paint shop
        ├── Settings.js       Settings tabs and key remapping
        ├── TouchControls.js  On-screen buttons for touch devices
        ├── Toast.js          Short notifications
        ├── hints.js          Control hints for each input device
        ├── keys.js           Key names and action labels
        └── icons.js          Inline SVG icons
```

## Performance notes

- Movement uses delta time, and the simulation runs in fixed steps of at most 1/60 s, so speed and collisions don't depend on frame rate.
- Traffic cars and coins come from fixed pools and are reused. Each car is merged into two meshes, and coins are one `InstancedMesh`.
- The road and roadside objects never respawn. The road texture scrolls, and the instanced scenery groups shift in a repeating loop.
- A typical frame is about 45 draw calls.
