import { icons } from './icons.js';

function section(name, html) {
  const el = document.createElement('section');
  el.className = `screen screen-${name}`;
  el.dataset.screen = name;
  el.innerHTML = html;
  return el;
}

function refs(el) {
  const out = {};
  for (const node of el.querySelectorAll('[data-ref]')) out[node.dataset.ref] = node;
  return out;
}

export function buildMenu(actions) {
  const el = section(
    'menu',
    `<div class="menu-panel">
      <h1 class="logo"><span>Highway</span><b>Rush</b></h1>
      <p class="tagline">Endless lanes. Close calls. Loud radio.</p>
      <nav class="menu-buttons">
        <button class="btn btn-primary" data-action="play">${icons.flag}<span>Play</span></button>
        <button class="btn" data-action="garage">${icons.car}<span>Garage</span></button>
        <button class="btn" data-action="settings">${icons.gear}<span>Settings</span></button>
        <button class="btn" data-action="scores">${icons.trophy}<span>High Scores</span></button>
      </nav>
      <div class="menu-stats">
        <span>${icons.coin}<b data-ref="coins">0</b></span>
        <span>${icons.trophy}Best <b data-ref="best">0</b></span>
      </div>
    </div>
    <div class="menu-hints" data-ref="hints"></div>
    <div class="demo-tag">${icons.auto}Autopilot demo</div>`,
  );
  bindActions(el, actions);
  return { el, refs: refs(el) };
}

export function buildPause(actions) {
  const el = section(
    'pause',
    `<div class="card">
      <h2>Paused</h2>
      <p class="card-sub" data-ref="reason"></p>
      <nav class="menu-buttons">
        <button class="btn btn-primary" data-action="resume">${icons.play}<span>Resume</span></button>
        <button class="btn" data-action="restart">${icons.repeat}<span>Restart</span></button>
        <button class="btn" data-action="settings">${icons.gear}<span>Settings</span></button>
        <button class="btn" data-action="quit">${icons.close}<span>Quit to menu</span></button>
      </nav>
    </div>`,
  );
  bindActions(el, actions);
  return { el, refs: refs(el) };
}

export function buildGameOver(actions) {
  const el = section(
    'gameover',
    `<div class="card card-wide">
      <h2 class="crash-title">Wrecked</h2>
      <div class="final-score">
        <span class="hud-label">Score</span>
        <b data-ref="score">0</b>
        <span class="new-best" data-ref="newBest">New best!</span>
      </div>
      <div class="best-line">Best <b data-ref="best">0</b></div>
      <dl class="run-stats">
        <div><dt>Distance</dt><dd data-ref="distance">0</dd></div>
        <div><dt>Top speed</dt><dd data-ref="top">0</dd></div>
        <div><dt>Near misses</dt><dd data-ref="misses">0</dd></div>
        <div><dt>Best combo</dt><dd data-ref="combo">0</dd></div>
        <div><dt>Coins</dt><dd data-ref="coins">0</dd></div>
      </dl>
      <p class="card-sub" data-ref="autoNote">Autopilot was used: distance scored at 25%.</p>
      <nav class="menu-buttons row">
        <button class="btn btn-primary" data-action="restart">${icons.repeat}<span>Restart</span></button>
        <button class="btn" data-action="garage">${icons.car}<span>Garage</span></button>
        <button class="btn" data-action="menu">${icons.flag}<span>Menu</span></button>
      </nav>
    </div>`,
  );
  bindActions(el, actions);
  const r = refs(el);
  return {
    el,
    refs: r,
    fill({ score, best, isBest, run }) {
      r.score.textContent = score.toLocaleString();
      r.best.textContent = best.toLocaleString();
      r.newBest.classList.toggle('visible', isBest);
      r.distance.textContent = `${(run.distance / 1000).toFixed(2)} km`;
      r.top.textContent = `${Math.round(run.topSpeed * 3.6)} km/h`;
      r.misses.textContent = run.nearMisses;
      r.combo.textContent = `x${run.bestCombo}`;
      r.coins.textContent = `+${run.coins}`;
      r.autoNote.style.display = run.autopilotUsed ? '' : 'none';
    },
  };
}

export function buildScores(actions) {
  const el = section(
    'scores',
    `<div class="card card-wide">
      <h2>High Scores</h2>
      <div class="table-wrap"><table class="scores">
        <thead><tr><th>#</th><th>Score</th><th>Distance</th><th>Combo</th><th>Car</th><th>Date</th></tr></thead>
        <tbody data-ref="body"></tbody>
      </table></div>
      <p class="card-sub" data-ref="empty">No runs yet. Hit the road!</p>
      <nav class="menu-buttons row">
        <button class="btn btn-primary" data-action="back">${icons.left}<span>Back</span></button>
      </nav>
    </div>`,
  );
  bindActions(el, actions);
  const r = refs(el);
  return {
    el,
    refs: r,
    fill(list) {
      r.empty.style.display = list.length ? 'none' : '';
      r.body.innerHTML = list
        .map(
          (s, i) => `<tr>
            <td>${i + 1}</td>
            <td><b>${s.score.toLocaleString()}</b>${s.auto ? '<span class="tag">AUTO</span>' : ''}</td>
            <td>${(s.distance / 1000).toFixed(2)} km</td>
            <td>x${s.combo}</td>
            <td>${s.car}</td>
            <td>${new Date(s.date).toLocaleDateString()}</td>
          </tr>`,
        )
        .join('');
    },
  };
}

export function bindActions(el, actions) {
  el.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-action]');
    if (!btn || !el.contains(btn)) return;
    const fn = actions[btn.dataset.action];
    if (fn) fn(btn);
  });
}
