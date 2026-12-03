// audio.js — procedural WebAudio: engine hum that follows speed, countdown
// beeps, a drift hiss and a little finish jingle. No audio files to load.

export class SoundEngine {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.engineOsc = null;
    this.engineGain = null;
  }

  ensure() {
    if (this.ctx || this.muted) return;
    try {
      this.ctx = new (window.AudioContext || window.webkitAudioContext)();
      this.engineOsc = this.ctx.createOscillator();
      this.engineOsc.type = 'sawtooth';
      this.engineGain = this.ctx.createGain();
      this.engineGain.gain.value = 0;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 720;
      this.engineOsc.connect(filter).connect(this.engineGain).connect(this.ctx.destination);
      this.engineOsc.start();
    } catch {
      this.ctx = null; // sound is a garnish; the race goes on without it
    }
  }

  beep(freq = 440, seconds = 0.16, gain = 0.12) {
    if (!this.ctx || this.muted) return;
    const osc = this.ctx.createOscillator(), g = this.ctx.createGain();
    osc.type = 'square';
    osc.frequency.value = freq;
    g.gain.setValueAtTime(gain, this.ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + seconds);
    osc.connect(g).connect(this.ctx.destination);
    osc.start();
    osc.stop(this.ctx.currentTime + seconds);
  }

  jingle() {
    [523, 659, 784, 1047].forEach((freq, i) => setTimeout(() => this.beep(freq, 0.28, 0.1), i * 150));
  }

  engine(speedRatio, drifting, racing) {
    if (!this.ctx || !this.engineOsc) return;
    const target = this.muted || !racing ? 0 : 0.018 + speedRatio * 0.05;
    this.engineGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.08);
    this.engineOsc.frequency.setTargetAtTime(62 + speedRatio * 210 + (drifting ? 26 : 0), this.ctx.currentTime, 0.06);
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.muted && this.engineGain) this.engineGain.gain.value = 0;
    return this.muted;
  }
}
