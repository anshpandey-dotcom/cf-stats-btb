import { Station, STATION_DEFS } from './Stations.js';

const ACCEPTED = /\.(mp3|ogg|oga)$/i;

export class MusicPlayer {
  constructor(audio, settings) {
    this.audio = audio;
    this.settings = settings;
    this.listeners = new Set();
    this.tracks = STATION_DEFS.map((def) => ({ kind: 'station', name: def.name, short: def.short, station: new Station(def) }));
    this.index = Math.min(settings.lastStation || 0, this.tracks.length - 1);
    this.playing = false;
    this.wantPlaying = true;
    this.history = [];
    this.element = null;
    this.audio.onReady(() => {
      if (this.wantPlaying) this.startCurrent();
    });
  }

  onChange(fn) {
    this.listeners.add(fn);
    fn(this.snapshot());
  }

  emit() {
    const snap = this.snapshot();
    for (const fn of this.listeners) fn(snap);
  }

  snapshot() {
    return {
      track: this.tracks[this.index],
      index: this.index,
      playing: this.playing || (!this.audio.ready && this.wantPlaying),
      shuffle: this.settings.shuffle,
      repeat: this.settings.repeat,
      tracks: this.tracks,
      pending: !this.audio.ready,
    };
  }

  get current() {
    return this.tracks[this.index];
  }

  ensureElement() {
    if (this.element) return this.element;
    const el = new Audio();
    el.preload = 'auto';
    el.addEventListener('ended', () => this.handleEnded());
    el.addEventListener('error', () => {
      if (this.current.kind !== 'file' || !el.getAttribute('src')) return;
      this.emitError(`Can't play "${this.current.name}"`);
      this.removeTrack(this.index, true);
    });
    const source = this.audio.ctx.createMediaElementSource(el);
    source.connect(this.audio.musicIn);
    this.element = el;
    return el;
  }

  emitError(message) {
    for (const fn of this.listeners) fn({ ...this.snapshot(), error: message });
  }

  stopCurrent() {
    const t = this.current;
    if (!t) return;
    if (t.kind === 'station') t.station.stop();
    else if (this.element) this.element.pause();
    this.playing = false;
  }

  startCurrent(restart = true) {
    if (!this.audio.ready) {
      this.wantPlaying = true;
      this.emit();
      return;
    }
    const t = this.current;
    if (t.kind === 'station') {
      t.station.start(this.audio.ctx, this.audio.musicIn, this.audio.noise);
      this.settings.lastStation = this.index;
      this.playing = true;
    } else {
      const el = this.ensureElement();
      if (el.getAttribute('src') !== t.url) {
        el.src = t.url;
      } else if (restart) {
        el.currentTime = 0;
      }
      this.playing = true;
      el.play().catch(() => {
        this.playing = false;
        this.emit();
      });
    }
    this.wantPlaying = true;
    this.emit();
  }

  select(index) {
    if (index < 0 || index >= this.tracks.length) return;
    if (index !== this.index) this.history.push(this.index);
    this.stopCurrent();
    this.index = index;
    this.startCurrent(true);
  }

  play() {
    if (this.playing) return;
    this.startCurrent(false);
  }

  pause() {
    this.stopCurrent();
    this.wantPlaying = false;
    this.emit();
  }

  toggle() {
    if (this.playing || (!this.audio.ready && this.wantPlaying)) this.pause();
    else this.play();
    return this.playing || this.wantPlaying;
  }

  pickNext() {
    const n = this.tracks.length;
    if (this.settings.shuffle && n > 1) {
      let i = this.index;
      while (i === this.index) i = Math.floor(Math.random() * n);
      return i;
    }
    return (this.index + 1) % n;
  }

  next() {
    this.select(this.pickNext());
  }

  prev() {
    const t = this.current;
    if (t.kind === 'file' && this.element && this.element.currentTime > 3) {
      this.element.currentTime = 0;
      return;
    }
    if (this.settings.shuffle && this.history.length) {
      const i = this.history.pop();
      this.stopCurrent();
      this.index = Math.min(i, this.tracks.length - 1);
      this.startCurrent(true);
      return;
    }
    this.select((this.index - 1 + this.tracks.length) % this.tracks.length);
  }

  handleEnded() {
    const repeat = this.settings.repeat;
    if (repeat === 'one') {
      this.element.currentTime = 0;
      this.element.play().catch(() => {});
      return;
    }
    const isLast = this.index === this.tracks.length - 1;
    if (repeat === 'off' && isLast && !this.settings.shuffle) {
      this.playing = false;
      this.wantPlaying = false;
      this.emit();
      return;
    }
    this.next();
  }

  toggleShuffle() {
    this.settings.shuffle = !this.settings.shuffle;
    this.emit();
  }

  cycleRepeat() {
    const order = ['all', 'one', 'off'];
    this.settings.repeat = order[(order.indexOf(this.settings.repeat) + 1) % order.length];
    this.emit();
  }

  addFiles(fileList) {
    const probe = document.createElement('audio');
    let added = 0;
    let rejected = 0;
    for (const file of fileList) {
      const typeOk = /audio\/(mpeg|mp3|ogg)/.test(file.type) || ACCEPTED.test(file.name);
      const canPlay = probe.canPlayType(file.type || (/\.mp3$/i.test(file.name) ? 'audio/mpeg' : 'audio/ogg'));
      if (!typeOk || !canPlay) {
        rejected++;
        continue;
      }
      const name = file.name.replace(/\.[^.]+$/, '');
      this.tracks.push({ kind: 'file', name, short: name, url: URL.createObjectURL(file) });
      added++;
    }
    const firstNew = this.tracks.length - added;
    if (added) this.select(firstNew);
    else this.emit();
    return { added, rejected };
  }

  removeTrack(index, skipToNext = false) {
    const t = this.tracks[index];
    if (!t || t.kind !== 'file') return;
    const wasCurrent = index === this.index;
    const wasPlaying = this.playing;
    if (wasCurrent) this.stopCurrent();
    if (wasCurrent && this.element) {
      this.element.removeAttribute('src');
      this.element.load();
    }
    URL.revokeObjectURL(t.url);
    this.tracks.splice(index, 1);
    this.history = this.history.filter((i) => i !== index).map((i) => (i > index ? i - 1 : i));
    if (index < this.index) this.index--;
    if (this.index >= this.tracks.length) this.index = 0;
    if (wasCurrent && (wasPlaying || skipToNext)) this.startCurrent(true);
    else this.emit();
  }
}
