import { icons } from './icons.js';

export class MusicPanel {
  constructor(root, { player, settings, onVolume, onSave, toast }) {
    this.player = player;
    this.settings = settings;
    this.onVolume = onVolume;
    this.onSave = onSave;
    this.toast = toast;
    this.el = document.createElement('div');
    this.el.className = 'music-panel';
    this.el.innerHTML = `
      <div class="mp-bar">
        <button class="mp-toggle" data-ref="toggle" aria-expanded="false" aria-label="Show music player">
          <span class="mp-eq" data-ref="eq"><i></i><i></i><i></i><i></i></span>
          <span class="mp-title" data-ref="title">Radio</span>
          <span class="mp-chevron">${icons.chevron}</span>
        </button>
        <button class="mp-btn mp-mini" data-ref="miniPlay" aria-label="Play or pause">${icons.play}</button>
      </div>
      <div class="mp-body">
        <div class="mp-now">
          <div class="mp-art" data-ref="art">${icons.music}</div>
          <div class="mp-meta">
            <div class="mp-name" data-ref="name">—</div>
            <div class="mp-kind" data-ref="kind">Radio station</div>
          </div>
        </div>
        <div class="mp-controls">
          <button class="mp-btn" data-ref="shuffle" aria-label="Shuffle">${icons.shuffle}</button>
          <button class="mp-btn" data-ref="prev" aria-label="Previous track">${icons.prev}</button>
          <button class="mp-btn mp-play" data-ref="play" aria-label="Play or pause">${icons.play}</button>
          <button class="mp-btn" data-ref="next" aria-label="Next track">${icons.next}</button>
          <button class="mp-btn" data-ref="repeat" aria-label="Repeat">${icons.repeat}</button>
        </div>
        <label class="mp-volume">
          <span data-ref="volIcon">${icons.volume}</span>
          <input type="range" min="0" max="1" step="0.01" data-ref="volume" aria-label="Music volume" />
        </label>
        <ol class="mp-list" data-ref="list"></ol>
        <label class="mp-upload">
          ${icons.upload}<span>Add MP3 / OGG files</span>
          <input type="file" accept="audio/mpeg,audio/ogg,.mp3,.ogg,.oga" multiple data-ref="file" />
        </label>
        <p class="mp-note">Files stay on this device. Nothing is uploaded.</p>
      </div>
    `;
    root.appendChild(this.el);
    this.refs = {};
    for (const node of this.el.querySelectorAll('[data-ref]')) this.refs[node.dataset.ref] = node;
    const r = this.refs;

    r.toggle.addEventListener('click', () => this.setOpen(!this.open));
    r.play.addEventListener('click', () => player.toggle());
    r.miniPlay.addEventListener('click', () => player.toggle());
    r.next.addEventListener('click', () => player.next());
    r.prev.addEventListener('click', () => player.prev());
    r.shuffle.addEventListener('click', () => {
      player.toggleShuffle();
      onSave();
    });
    r.repeat.addEventListener('click', () => {
      player.cycleRepeat();
      onSave();
    });
    r.volume.value = settings.volume.music;
    r.volume.addEventListener('input', () => onVolume('music', parseFloat(r.volume.value)));
    r.volume.addEventListener('change', onSave);
    r.file.addEventListener('change', () => {
      if (!r.file.files.length) return;
      const { added, rejected } = player.addFiles(r.file.files);
      if (added) toast.show(`Added ${added} track${added > 1 ? 's' : ''}`, icons.music);
      if (rejected) toast.show(`${rejected} file${rejected > 1 ? 's' : ''} skipped (MP3/OGG only)`, icons.close);
      r.file.value = '';
    });
    r.list.addEventListener('click', (e) => {
      const remove = e.target.closest('[data-remove]');
      if (remove) {
        e.stopPropagation();
        player.removeTrack(Number(remove.dataset.remove));
        return;
      }
      const row = e.target.closest('[data-index]');
      if (row) player.select(Number(row.dataset.index));
    });
    r.list.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      const row = e.target.closest('[data-index]');
      if (row && e.target === row) {
        e.preventDefault();
        player.select(Number(row.dataset.index));
      }
    });

    this.setOpen(!!settings.musicPanelOpen, false);
    player.onChange((s) => this.render(s));
  }

  setOpen(open, save = true) {
    this.open = open;
    this.el.classList.toggle('open', open);
    this.refs.toggle.setAttribute('aria-expanded', String(open));
    this.settings.musicPanelOpen = open;
    if (save) this.onSave();
  }

  syncVolume() {
    this.refs.volume.value = this.settings.volume.music;
    this.refs.volIcon.innerHTML = this.settings.muted || this.settings.volume.music === 0 ? icons.muted : icons.volume;
  }

  render(s) {
    const r = this.refs;
    if (s.error) this.toast.show(s.error, icons.close);
    const name = s.track ? s.track.name : '—';
    r.title.textContent = s.track ? s.track.short : 'Radio';
    r.name.textContent = name;
    r.kind.textContent = s.track && s.track.kind === 'file' ? 'Your music' : 'Built-in radio station';
    r.play.innerHTML = s.playing ? icons.pause : icons.play;
    r.miniPlay.innerHTML = s.playing ? icons.pause : icons.play;
    r.eq.classList.toggle('on', s.playing && !s.pending);
    r.shuffle.classList.toggle('on', s.shuffle);
    r.repeat.classList.toggle('on', s.repeat !== 'off');
    r.repeat.innerHTML = s.repeat === 'one' ? icons.repeatOne : icons.repeat;
    r.repeat.title = `Repeat: ${s.repeat}`;
    r.list.innerHTML = s.tracks
      .map(
        (t, i) => `<li data-index="${i}" class="${i === s.index ? 'current' : ''}" tabindex="0">
          <span class="mp-li-icon">${t.kind === 'file' ? icons.music : icons.auto}</span>
          <span class="mp-li-name"></span>
          ${t.kind === 'file' ? `<button class="mp-remove" data-remove="${i}" aria-label="Remove track">${icons.close}</button>` : ''}
        </li>`,
      )
      .join('');
    r.list.querySelectorAll('.mp-li-name').forEach((n, i) => (n.textContent = s.tracks[i].name));
    this.syncVolume();
  }

  pulse(bass) {
    this.el.style.setProperty('--bass', bass.toFixed(3));
  }

  setCompact(compact) {
    this.el.classList.toggle('compact', compact);
  }
}
