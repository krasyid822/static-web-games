/**
 * UNO Digital Edition — Audio & Microphone UNO Detector
 * Web Audio API synthesized SFX + SpeechRecognition / Amplitude Spike fallback
 */

const STORAGE_KEY = 'uno_audio_prefs_v1';

export class SoundManager {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.volume = 1;
    this._bgmTimer = null;
    this._bgmStep = 0;
    this._loadPrefs();
  }

  _loadPrefs() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (typeof parsed.muted === 'boolean') this.muted = parsed.muted;
        if (typeof parsed.volume === 'number') this.volume = Math.max(0, Math.min(1, parsed.volume));
      }
    } catch {
      // Ignore storage errors
    }
  }

  _savePrefs() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ muted: this.muted, volume: this.volume }));
    } catch {
      // Ignore storage errors
    }
  }

  _ensureCtx() {
    if (this.muted) return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  setMuted(muted) {
    this.muted = Boolean(muted);
    if (this.muted) this.stopLandingBgm();
    this._savePrefs();
  }

  setVolume(vol) {
    this.volume = Math.max(0, Math.min(1, Number(vol)));
    this._savePrefs();
  }

  _tone(freq, duration = 0.12, type = 'sine', gainScale = 0.35, delay = 0) {
    const ctx = this._ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.001, this.volume * gainScale), now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  click() {
    this._tone(520, 0.05, 'triangle', 0.2);
  }

  playCard() {
    this._tone(330, 0.08, 'triangle', 0.28, 0);
    this._tone(495, 0.09, 'sine', 0.22, 0.03);
  }

  drawCard() {
    this._tone(240, 0.09, 'sine', 0.22, 0);
    this._tone(310, 0.07, 'triangle', 0.16, 0.04);
  }

  shuffle() {
    for (let i = 0; i < 5; i++) {
      this._tone(180 + i * 35, 0.04, 'triangle', 0.14, i * 0.045);
    }
  }

  skip() {
    this._tone(440, 0.08, 'sawtooth', 0.18, 0);
    this._tone(220, 0.14, 'sawtooth', 0.18, 0.07);
  }

  reverse() {
    this._tone(340, 0.07, 'triangle', 0.22, 0);
    this._tone(510, 0.07, 'triangle', 0.22, 0.06);
    this._tone(340, 0.09, 'triangle', 0.22, 0.12);
  }

  wild() {
    [392, 493.88, 587.33, 783.99].forEach((f, idx) => {
      this._tone(f, 0.12, 'sine', 0.2, idx * 0.045);
    });
  }

  uno() {
    this._tone(587.33, 0.12, 'triangle', 0.35, 0);
    this._tone(880, 0.24, 'triangle', 0.38, 0.1);
  }

  catch() {
    this._tone(220, 0.14, 'sawtooth', 0.28, 0);
    this._tone(165, 0.22, 'sawtooth', 0.28, 0.11);
  }

  penaltyHit(step = 1) {
    this._tone(190 + Math.min(step, 8) * 48, 0.085, 'triangle', 0.32, 0);
    this._tone(380 + Math.min(step, 8) * 65, 0.055, 'sawtooth', 0.14, 0.015);
  }

  guilty() {
    this._tone(290, 0.12, 'sawtooth', 0.26, 0);
    this._tone(220, 0.14, 'sawtooth', 0.28, 0.1);
    this._tone(155, 0.26, 'sawtooth', 0.3, 0.22);
  }

  innocent() {
    this._tone(523.25, 0.1, 'triangle', 0.24, 0);
    this._tone(659.25, 0.1, 'triangle', 0.24, 0.08);
    this._tone(783.99, 0.18, 'sine', 0.28, 0.16);
  }

  win() {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((f, idx) => {
      this._tone(f, 0.22, 'triangle', 0.3, idx * 0.09);
    });
  }

  startLandingBgm() {
    if (this.muted || this._bgmTimer) return;
    const ctx = this._ensureCtx();
    if (!ctx) return;

    // 16-step Cmaj7 - Am7 - Fmaj7 - G7 arpeggio/bass loop
    const melody = [
      261.63, 329.63, 392.0, 493.88,
      220.0, 261.63, 329.63, 392.0,
      174.61, 220.0, 261.63, 329.63,
      196.0, 246.94, 293.66, 349.23,
    ];
    const bass = [130.81, 110.0, 87.31, 98.0];

    const playStep = () => {
      if (this.muted) {
        this.stopLandingBgm();
        return;
      }
      const c = this._ensureCtx();
      if (!c || c.state !== 'running') return;
      const step = this._bgmStep % melody.length;
      if (step % 4 === 0) {
        this._tone(bass[(step / 4) % bass.length], 0.55, 'triangle', 0.055, 0);
      }
      this._tone(melody[step], 0.34, 'sine', 0.06, 0);
      this._bgmStep = (this._bgmStep + 1) % melody.length;
    };

    playStep();
    this._bgmTimer = setInterval(playStep, 420);
  }

  stopLandingBgm() {
    if (this._bgmTimer) {
      clearInterval(this._bgmTimer);
      this._bgmTimer = null;
    }
  }
}

export class MicUnoDetector {
  constructor({ onUnoDetected, onStatusChange } = {}) {
    this.onUnoDetected = onUnoDetected || (() => {});
    this.onStatusChange = onStatusChange || (() => {});
    this.active = false;
    this.mode = 'none'; // 'speech' | 'amplitude' | 'none'
    this.recognition = null;
    this.stream = null;
    this.audioCtx = null;
    this.rafId = null;
    this.lastTriggerAt = 0;
  }

  static isSupported() {
    return Boolean(
      (window.SpeechRecognition || window.webkitSpeechRecognition) ||
      (navigator.mediaDevices && navigator.mediaDevices.getUserMedia)
    );
  }

  async start() {
    if (this.active) return true;
    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;

    if (SpeechRec) {
      try {
        const rec = new SpeechRec();
        rec.lang = 'en-US';
        rec.continuous = true;
        rec.interimResults = true;
        rec.onresult = (event) => {
          for (let i = event.resultIndex; i < event.results.length; i++) {
            const transcript = (event.results[i][0]?.transcript || '').toLowerCase();
            if (/\buno\b|\booh?no\b|\byou know\b/.test(transcript)) {
              this._trigger('speech');
            }
          }
        };
        rec.onerror = (err) => {
          if (err.error === 'not-allowed' || err.error === 'service-not-allowed') {
            this.onStatusChange('denied');
            this.stop();
          }
        };
        rec.onend = () => {
          if (this.active && this.mode === 'speech') {
            try {
              rec.start();
            } catch {
              // Ignore restart race
            }
          }
        };
        rec.start();
        this.recognition = rec;
        this.active = true;
        this.mode = 'speech';
        this.onStatusChange('speech');
        return true;
      } catch {
        // Fallback to amplitude detection
      }
    }

    return this._startAmplitudeFallback();
  }

  async _startAmplitudeFallback() {
    if (!navigator.mediaDevices?.getUserMedia) {
      this.onStatusChange('unsupported');
      return false;
    }
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      this.audioCtx = new AudioCtx();
      const source = this.audioCtx.createMediaStreamSource(this.stream);
      const analyser = this.audioCtx.createAnalyser();
      analyser.fftSize = 512;
      source.connect(analyser);

      const data = new Uint8Array(analyser.frequencyBinCount);
      this.active = true;
      this.mode = 'amplitude';
      this.onStatusChange('amplitude');

      const tick = () => {
        if (!this.active) return;
        analyser.getByteTimeDomainData(data);
        let peak = 0;
        for (let i = 0; i < data.length; i++) {
          const amp = Math.abs(data[i] - 128) / 128;
          if (amp > peak) peak = amp;
        }
        if (peak > 0.35) {
          this._trigger('amplitude');
        }
        this.rafId = requestAnimationFrame(tick);
      };
      this.rafId = requestAnimationFrame(tick);
      return true;
    } catch {
      this.onStatusChange('denied');
      return false;
    }
  }

  _trigger(source) {
    const now = Date.now();
    if (now - this.lastTriggerAt < 1200) return;
    this.lastTriggerAt = now;
    this.onUnoDetected(source);
  }

  stop() {
    this.active = false;
    this.mode = 'none';
    if (this.recognition) {
      try {
        this.recognition.onend = null;
        this.recognition.stop();
      } catch {
        // Ignore
      }
      this.recognition = null;
    }
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    if (this.stream) {
      this.stream.getTracks().forEach((t) => t.stop());
      this.stream = null;
    }
    if (this.audioCtx) {
      this.audioCtx.close().catch(() => {});
      this.audioCtx = null;
    }
    this.onStatusChange('off');
  }
}
