export type MusicTrackId = 'main' | 'explore' | 'combat' | 'custom';

export interface MusicState {
  playing: boolean;
  muted: boolean;
  volume: number;
  track: MusicTrackId;
  customTrackName: string | null;
  hasCustomTrack: boolean;
}

const DB_NAME = 'titanes_audio_store_v1';
const STORE_NAME = 'tracks';
const CUSTOM_KEY = 'user_theme';

function openAudioDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(STORE_NAME)) {
        req.result.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function saveCustomAudioBlob(name: string, blob: Blob): Promise<void> {
  try {
    const db = await openAudioDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put({ name, blob }, CUSTOM_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // Non-fatal: custom audio stays active in current session even if storage is restricted
  }
}

async function loadSavedCustomAudio(): Promise<{ name: string; blob: Blob } | null> {
  try {
    const db = await openAudioDb();
    const record = await new Promise<{ name: string; blob: Blob } | null>((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(CUSTOM_KEY);
      req.onsuccess = () => resolve((req.result as { name: string; blob: Blob }) || null);
      req.onerror = () => resolve(null);
    });
    db.close();
    return record;
  } catch {
    return null;
  }
}

function makeDistortionCurve(amount = 82): Float32Array<ArrayBuffer> {
  const nSamples = 1024;
  const buffer = new ArrayBuffer(nSamples * 4);
  const curve = new Float32Array(buffer);
  const deg = Math.PI / 180;
  for (let i = 0; i < nSamples; i++) {
    const x = (i * 2) / nSamples - 1;
    curve[i] = ((3 + amount) * x * 20 * deg) / (Math.PI + amount * Math.abs(x));
  }
  return curve;
}

// Heavy industrial E-minor rock/orchestral hero theme (16th-note grid per bar)
const MAIN_LEAD_BARS: Array<Array<number | null>> = [
  [52, null, 52, 55, 59, null, 57, 55, 52, null, 52, 55, 64, null, 62, 59],
  [52, null, 52, 55, 59, null, 60, 59, 57, null, 55, 52, 55, 57, 59, null],
  [48, null, 48, 52, 55, null, 57, 55, 50, null, 50, 54, 57, null, 59, 62],
  [64, null, 64, 62, 59, null, 57, 55, 52, null, 55, 52, 50, null, 52, null]
];

const EXPLORE_LEAD_BARS: Array<Array<number | null>> = [
  [52, null, null, 59, null, null, 64, null, 62, null, null, 59, null, null, 55, null],
  [48, null, null, 55, null, null, 60, null, 59, null, null, 57, null, null, 52, null]
];

const COMBAT_LEAD_BARS: Array<Array<number | null>> = [
  [52, 52, 64, null, 52, 55, 59, null, 52, 52, 62, null, 59, 57, 55, null],
  [48, 48, 60, null, 48, 52, 55, null, 50, 50, 62, null, 59, 57, 54, null]
];

const BASS_ROOTS = [40, 40, 36, 38]; // E2, E2, C2, D2

function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

class SoundtrackEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private fxBus: GainNode | null = null;
  private shaper: WaveShaperNode | null = null;
  private stepTimer: number | null = null;
  private stepIndex = 0;

  private audioEl: HTMLAudioElement | null = null;
  private customObjectUrl: string | null = null;
  private customTrackName: string | null = null;

  private playing = false;
  private muted = false;
  private volume = 0.58;
  private track: MusicTrackId = 'main';
  private listeners = new Set<(state: MusicState) => void>();

  constructor() {
    if (typeof window !== 'undefined') {
      void this.restoreSavedCustomTrack();
    }
  }

  private async restoreSavedCustomTrack() {
    const saved = await loadSavedCustomAudio();
    if (!saved?.blob) return;
    this.attachCustomBlob(saved.name, saved.blob, false);
    this.track = 'custom';
    this.emit();
  }

  private attachCustomBlob(name: string, blob: Blob, autoPlay: boolean) {
    if (this.customObjectUrl) {
      URL.revokeObjectURL(this.customObjectUrl);
    }
    this.customObjectUrl = URL.createObjectURL(blob);
    this.customTrackName = name;
    if (!this.audioEl) {
      this.audioEl = new Audio();
      this.audioEl.loop = true;
      this.audioEl.preload = 'auto';
    }
    this.audioEl.src = this.customObjectUrl;
    this.audioEl.volume = this.muted ? 0 : this.volume;

    if (autoPlay) {
      this.track = 'custom';
      this.play();
    }
    this.emit();
  }

  public subscribe(fn: (state: MusicState) => void): () => void {
    this.listeners.add(fn);
    fn(this.getState());
    return () => {
      this.listeners.delete(fn);
    };
  }

  public getState(): MusicState {
    return {
      playing: this.playing,
      muted: this.muted,
      volume: this.volume,
      track: this.track,
      customTrackName: this.customTrackName,
      hasCustomTrack: Boolean(this.customObjectUrl)
    };
  }

  private emit() {
    const snap = this.getState();
    for (const fn of this.listeners) fn(snap);
  }

  public unlock() {
    if (this.track === 'custom' && this.playing && this.audioEl && this.audioEl.paused) {
      this.audioEl.play().catch(() => {});
      return;
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  private ensureWebAudio(): boolean {
    if (typeof window === 'undefined') return false;
    if (!this.ctx) {
      const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return false;
      this.ctx = new Ctor();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : this.volume;
      this.masterGain.connect(this.ctx.destination);

      // Subtle cinematic cavern echo send
      const delay = this.ctx.createDelay(0.6);
      delay.delayTime.value = 0.24;
      const fb = this.ctx.createGain();
      fb.gain.value = 0.26;
      const damp = this.ctx.createBiquadFilter();
      damp.type = 'lowpass';
      damp.frequency.value = 1800;

      this.fxBus = this.ctx.createGain();
      this.fxBus.gain.value = 0.34;
      this.fxBus.connect(delay);
      delay.connect(damp);
      damp.connect(fb);
      fb.connect(delay);
      damp.connect(this.masterGain);

      this.shaper = this.ctx.createWaveShaper();
      this.shaper.curve = makeDistortionCurve(82);
      this.shaper.oversample = '2x';
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return true;
  }

  public async loadCustomFile(file: File): Promise<boolean> {
    if (!file) return false;
    await saveCustomAudioBlob(file.name, file);
    this.attachCustomBlob(file.name, file, true);
    return true;
  }

  public setTrack(next: MusicTrackId) {
    if (next === 'custom' && !this.customObjectUrl) return;
    const wasPlaying = this.playing;
    this.stopInternal();
    this.track = next;
    if (wasPlaying) {
      this.play();
    } else {
      this.emit();
    }
  }

  public setMuted(muted: boolean) {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : this.volume, this.ctx.currentTime, 0.04);
    }
    if (this.audioEl) {
      this.audioEl.volume = muted ? 0 : this.volume;
    }
    this.emit();
  }

  public setVolume(vol: number) {
    this.volume = Math.max(0, Math.min(1, vol));
    if (this.masterGain && this.ctx && !this.muted) {
      this.masterGain.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.04);
    }
    if (this.audioEl) {
      this.audioEl.volume = this.muted ? 0 : this.volume;
    }
    this.emit();
  }

  public play() {
    this.playing = true;
    if (this.track === 'custom' && this.audioEl) {
      this.stopSynthTimer();
      this.audioEl.volume = this.muted ? 0 : this.volume;
      this.audioEl.play().catch(() => {});
      this.emit();
      return;
    }

    if (this.audioEl && !this.audioEl.paused) {
      this.audioEl.pause();
    }
    if (!this.ensureWebAudio()) {
      this.emit();
      return;
    }
    this.startSynthLoop();
    this.emit();
  }

  public pause() {
    this.stopInternal();
    this.playing = false;
    this.emit();
  }

  public togglePlay() {
    if (this.playing) this.pause();
    else this.play();
  }

  private stopSynthTimer() {
    if (this.stepTimer !== null) {
      window.clearInterval(this.stepTimer);
      this.stepTimer = null;
    }
  }

  private stopInternal() {
    this.stopSynthTimer();
    if (this.audioEl && !this.audioEl.paused) {
      this.audioEl.pause();
    }
  }

  private startSynthLoop() {
    this.stopSynthTimer();
    const bpm = this.track === 'combat' ? 136 : this.track === 'explore' ? 104 : 124;
    const stepMs = (60 / bpm / 4) * 1000;
    this.triggerStep();
    this.stepTimer = window.setInterval(() => {
      if (this.playing && this.track !== 'custom') this.triggerStep();
    }, stepMs);
  }

  private triggerStep() {
    const ctx = this.ctx;
    const master = this.masterGain;
    if (!ctx || !master || this.muted) {
      this.stepIndex = (this.stepIndex + 1) % 64;
      return;
    }
    if (ctx.state === 'suspended') return;

    const now = ctx.currentTime + 0.01;
    const barIdx = Math.floor(this.stepIndex / 16);
    const stepInBar = this.stepIndex % 16;
    const rootMidi = BASS_ROOTS[barIdx % BASS_ROOTS.length];

    // 1. Taiko / Industrial Kick on beats + syncopated drive
    if (stepInBar % 4 === 0 || (this.track === 'combat' && stepInBar === 14)) {
      const kick = ctx.createOscillator();
      const kGain = ctx.createGain();
      kick.type = 'sine';
      kick.frequency.setValueAtTime(124, now);
      kick.frequency.exponentialRampToValueAtTime(34, now + 0.22);
      kGain.gain.setValueAtTime(0.34, now);
      kGain.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
      kick.connect(kGain);
      kGain.connect(master);
      kick.start(now);
      kick.stop(now + 0.26);
    }

    // 2. Metallic Shatterdome Anvil / Snare on 4 & 12
    if (stepInBar === 4 || stepInBar === 12) {
      const anvil = ctx.createOscillator();
      const anvil2 = ctx.createOscillator();
      const aGain = ctx.createGain();
      anvil.type = 'triangle';
      anvil2.type = 'square';
      anvil.frequency.setValueAtTime(240, now);
      anvil.frequency.exponentialRampToValueAtTime(92, now + 0.15);
      anvil2.frequency.setValueAtTime(420, now);
      anvil2.frequency.exponentialRampToValueAtTime(135, now + 0.12);
      aGain.gain.setValueAtTime(0.11, now);
      aGain.gain.exponentialRampToValueAtTime(0.001, now + 0.17);
      anvil.connect(aGain);
      anvil2.connect(aGain);
      aGain.connect(master);
      if (this.fxBus) aGain.connect(this.fxBus);
      anvil.start(now);
      anvil2.start(now);
      anvil.stop(now + 0.18);
      anvil2.stop(now + 0.18);
    }

    // 3. Driving Bass / Cello Ostinato
    if (stepInBar % 2 === 0) {
      const bass = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const bGain = ctx.createGain();
      bass.type = 'sawtooth';
      const noteFreq = midiToFreq(stepInBar === 14 ? rootMidi + 3 : rootMidi);
      bass.frequency.setValueAtTime(noteFreq, now);
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(stepInBar === 0 ? 580 : 360, now);
      bGain.gain.setValueAtTime(stepInBar === 0 ? 0.18 : 0.11, now);
      bGain.gain.exponentialRampToValueAtTime(0.002, now + 0.19);
      bass.connect(filter);
      filter.connect(bGain);
      bGain.connect(master);
      bass.start(now);
      bass.stop(now + 0.2);
    }

    // 4. Overdriven Electric Guitar + Hero Octave Lead Motif
    const bars =
      this.track === 'combat'
        ? COMBAT_LEAD_BARS
        : this.track === 'explore'
          ? EXPLORE_LEAD_BARS
          : MAIN_LEAD_BARS;
    const leadNote = bars[barIdx % bars.length][stepInBar];
    if (leadNote !== null && this.shaper) {
      const osc = ctx.createOscillator();
      const sub = ctx.createOscillator();
      const oct = ctx.createOscillator();
      const toneFilter = ctx.createBiquadFilter();
      const lGain = ctx.createGain();
      const freq = midiToFreq(leadNote);
      osc.type = 'sawtooth';
      sub.type = 'square';
      oct.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, now);
      sub.frequency.setValueAtTime(freq * 1.004, now);
      oct.frequency.setValueAtTime(freq * 2.0, now);

      toneFilter.type = 'lowpass';
      toneFilter.frequency.setValueAtTime(2200, now);
      toneFilter.Q.setValueAtTime(2.6, now);

      lGain.gain.setValueAtTime(0.001, now);
      lGain.gain.linearRampToValueAtTime(0.075, now + 0.015);
      lGain.gain.exponentialRampToValueAtTime(0.002, now + 0.25);

      osc.connect(this.shaper);
      sub.connect(this.shaper);
      oct.connect(this.shaper);
      this.shaper.connect(toneFilter);
      toneFilter.connect(lGain);
      lGain.connect(master);
      if (this.fxBus) lGain.connect(this.fxBus);

      osc.start(now);
      sub.start(now);
      oct.start(now);
      osc.stop(now + 0.26);
      sub.stop(now + 0.26);
      oct.stop(now + 0.26);
    }

    // 5. Orchestral Brass Swell at start of every bar
    if (stepInBar === 0 && barIdx % 2 === 0) {
      for (const offset of [0, 7, 12]) {
        const brass = ctx.createOscillator();
        const bFilter = ctx.createBiquadFilter();
        const brGain = ctx.createGain();
        brass.type = 'sawtooth';
        brass.frequency.setValueAtTime(midiToFreq(rootMidi + 12 + offset), now);
        bFilter.type = 'lowpass';
        bFilter.frequency.setValueAtTime(840, now);
        brGain.gain.setValueAtTime(0.001, now);
        brGain.gain.linearRampToValueAtTime(offset === 12 ? 0.035 : 0.055, now + 0.16);
        brGain.gain.exponentialRampToValueAtTime(0.002, now + 1.3);
        brass.connect(bFilter);
        bFilter.connect(brGain);
        brGain.connect(master);
        if (this.fxBus) brGain.connect(this.fxBus);
        brass.start(now);
        brass.stop(now + 1.35);
      }
    }

    this.stepIndex = (this.stepIndex + 1) % 64;
  }
}

export const musicEngine = new SoundtrackEngine();
