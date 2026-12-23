/* =========================================================
   平移旋转棋 · 程序化 Web Audio 实木与黄铜音效引擎
   ========================================================= */
(function () {
  class SoundEngine {
    constructor() {
      this.ctx = null;
      this.enabled = true;
      try { this.enabled = localStorage.getItem('src_sound_enabled') !== 'false'; } catch {}
    }

    ensureContext() {
      if (!this.enabled) return null;
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (AudioCtx) {
          try { this.ctx = new AudioCtx(); } catch { return null; }
        }
      }
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    }

    toggle() {
      this.enabled = !this.enabled;
      try { localStorage.setItem('src_sound_enabled', String(this.enabled)); } catch {}
      if (this.enabled) this.playWoodClick(1.1);
      return this.enabled;
    }

    // 带通滤波噪声 + 木腔共振：模拟实木落子清脆声
    playWoodClick(pitch = 1.0, volume = 0.28) {
      const ctx = this.ensureContext();
      if (!ctx) return;
      const now = ctx.currentTime;

      // 1. 短促木击噪声脉冲
      const bufLen = Math.floor(ctx.sampleRate * 0.045);
      const buffer = ctx.createBuffer(1, bufLen, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < bufLen; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufLen * 0.22));
      }
      const noise = ctx.createBufferSource();
      noise.buffer = buffer;

      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(1150 * pitch, now);
      filter.Q.setValueAtTime(3.2, now);

      const nGain = ctx.createGain();
      nGain.gain.setValueAtTime(volume, now);
      nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.045);

      noise.connect(filter).connect(nGain).connect(ctx.destination);
      noise.start(now);

      // 2. 木质低频共鸣体
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(240 * pitch, now);
      osc.frequency.exponentialRampToValueAtTime(95 * pitch, now + 0.055);

      const oGain = ctx.createGain();
      oGain.gain.setValueAtTime(volume * 0.55, now);
      oGain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);

      osc.connect(oGain).connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.065);
    }

    playFlip() {
      this.playWoodClick(1.28, 0.26);
      const ctx = this.ensureContext();
      if (!ctx) return;
      const now = ctx.currentTime + 0.03;
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(660, now);
      osc.frequency.exponentialRampToValueAtTime(980, now + 0.07);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.06, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
      osc.connect(g).connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.085);
    }

    playCapture() {
      this.playWoodClick(0.82, 0.42);
      setTimeout(() => this.playWoodClick(1.12, 0.22), 38);
    }

    playBoom() {
      const ctx = this.ensureContext();
      if (!ctx) return;
      const now = ctx.currentTime;

      // 低沉震击
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(150, now);
      osc.frequency.exponentialRampToValueAtTime(34, now + 0.28);

      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(420, now);

      const g = ctx.createGain();
      g.gain.setValueAtTime(0.36, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.3);

      osc.connect(lp).connect(g).connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.32);

      this.playWoodClick(0.65, 0.35);
    }

    playRotate(scale = 1) {
      if (!scale) return this.playWoodClick(.75,.25);
      const ctx = this.ensureContext();
      if (!ctx) return;
      // 模拟黄铜棘轮 4 声脆响 + 沉稳木盘咬合
      [0, 55, 115, 185].forEach((ms, idx) => {
        setTimeout(() => this.playWoodClick(0.9 + idx * 0.11, 0.13), ms*scale);
      });
      setTimeout(() => this.playWoodClick(0.68, 0.32), 305*scale);
    }

    playShift(scale = 1) {
      if (!scale) return this.playWoodClick(1.04,.23);
      const ctx = this.ensureContext();
      if (!ctx) return;
      const now = ctx.currentTime;

      // 木槽摩擦滑轨声
      const bufLen = Math.floor(ctx.sampleRate * 0.22);
      const buffer = ctx.createBuffer(1, bufLen, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < bufLen; i++) {
        const env = Math.sin((i / bufLen) * Math.PI);
        data[i] = (Math.random() * 2 - 1) * env * 0.4;
      }
      const src = ctx.createBufferSource();
      src.buffer = buffer;

      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(480, now);
      bp.frequency.linearRampToValueAtTime(760, now + 0.2);
      bp.Q.setValueAtTime(2.5, now);

      const g = ctx.createGain();
      g.gain.setValueAtTime(0.24, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.22);

      src.connect(bp).connect(g).connect(ctx.destination);
      src.start(now);

      setTimeout(() => this.playWoodClick(1.05, 0.26), 258*scale);
    }

    playPentatonic(notes, stepMs = 85, vol = 0.11) {
      const ctx = this.ensureContext();
      if (!ctx) return;
      notes.forEach((freq, i) => {
        const start = ctx.currentTime + (i * stepMs) / 1000;
        const osc = ctx.createOscillator();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, start);

        const g = ctx.createGain();
        g.gain.setValueAtTime(0.001, start);
        g.gain.linearRampToValueAtTime(vol, start + 0.015);
        g.gain.exponentialRampToValueAtTime(0.0008, start + 0.45);

        osc.connect(g).connect(ctx.destination);
        osc.start(start);
        osc.stop(start + 0.48);
      });
    }

    playColorAssign() {
      // 宫商角徵五声和弦
      this.playPentatonic([523.25, 659.25, 783.99], 75, 0.12);
    }

    playVictory() {
      this.playPentatonic([523.25, 587.33, 659.25, 783.99, 1046.5], 95, 0.14);
    }

    playDefeat() {
      this.playPentatonic([440, 392, 329.63, 261.63], 125, 0.11);
    }
  }

  window.SoundEngine = new SoundEngine();
})();
