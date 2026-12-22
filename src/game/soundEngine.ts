import { SpellDefinition } from './types';

export class AnimeSoundEngine {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private chargeOsc: OscillatorNode | null = null;
  private chargeGain: GainNode | null = null;
  private ambientSource: AudioBufferSourceNode | null = null;
  private ambientGain: GainNode | null = null;
  public enabled = true;
  public voiceEnabled = true;

  private ensureContext(): AudioContext | null {
    if (!this.enabled) return null;
    if (!this.ctx) {
      const AC =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    if (!this.noiseBuffer && this.ctx) {
      const length = this.ctx.sampleRate * 2.5;
      const buf = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < length; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      this.noiseBuffer = buf;
    }
    return this.ctx;
  }

  public unlock() {
    const ctx = this.ensureContext();
    if (ctx && !this.ambientSource && this.noiseBuffer) {
      try {
        const src = ctx.createBufferSource();
        src.buffer = this.noiseBuffer;
        src.loop = true;
        const filter = ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.value = 260;
        const g = ctx.createGain();
        g.gain.value = 0.018;
        src.connect(filter);
        filter.connect(g);
        g.connect(ctx.destination);
        src.start();
        this.ambientSource = src;
        this.ambientGain = g;
      } catch {
        // ignore ambient startup errors
      }
    }
  }

  public setMuted(muted: boolean) {
    this.enabled = !muted;
    if (this.ambientGain && this.ctx) {
      this.ambientGain.gain.setTargetAtTime(
        muted ? 0.0001 : 0.018,
        this.ctx.currentTime,
        0.1,
      );
    }
    if (muted) this.updateChargeHum(false, 0);
  }

  public playFootstep(isRoad = false) {
    const ctx = this.ensureContext();
    if (!ctx || !this.noiseBuffer) return;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = isRoad ? 580 + Math.random() * 140 : 280 + Math.random() * 90;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.065, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    src.connect(filter);
    filter.connect(g);
    g.connect(ctx.destination);
    src.start(now);
    src.stop(now + 0.11);
  }

  public playSwipeSlash() {
    const ctx = this.ensureContext();
    if (!ctx || !this.noiseBuffer) return;
    const now = ctx.currentTime;

    // Fast metallic katana whoosh
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = 3.2;
    filter.frequency.setValueAtTime(2800, now);
    filter.frequency.exponentialRampToValueAtTime(480, now + 0.19);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.28, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    src.connect(filter);
    filter.connect(g);
    g.connect(ctx.destination);
    src.start(now);
    src.stop(now + 0.24);

    // High steel chime
    const osc = ctx.createOscillator();
    const og = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(1680 + Math.random() * 420, now);
    osc.frequency.exponentialRampToValueAtTime(420, now + 0.16);
    og.gain.setValueAtTime(0.09, now);
    og.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    osc.connect(og);
    og.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.2);
  }

  public playTeleport() {
    const ctx = this.ensureContext();
    if (!ctx || !this.noiseBuffer) return;
    const now = ctx.currentTime;

    // Electric Hiraishin / Instant Transmission zip sweep
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(320, now);
    osc.frequency.exponentialRampToValueAtTime(2200, now + 0.08);
    osc.frequency.exponentialRampToValueAtTime(180, now + 0.26);
    g.gain.setValueAtTime(0.18, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.3);

    // Crisp airy warp snap
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = 2.4;
    filter.frequency.setValueAtTime(3600, now);
    filter.frequency.exponentialRampToValueAtTime(320, now + 0.22);
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0.24, now);
    ng.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    src.connect(filter);
    filter.connect(ng);
    ng.connect(ctx.destination);
    src.start(now);
    src.stop(now + 0.25);

    // Deep arrival thump
    const sub = ctx.createOscillator();
    const sg = ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(160, now + 0.03);
    sub.frequency.exponentialRampToValueAtTime(42, now + 0.28);
    sg.gain.setValueAtTime(0.32, now + 0.03);
    sg.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
    sub.connect(sg);
    sg.connect(ctx.destination);
    sub.start(now + 0.03);
    sub.stop(now + 0.32);
  }

  public playTeleportVoice() {
    if (!this.enabled || !this.voiceEnabled || typeof window === 'undefined') return;
    if (!('speechSynthesis' in window)) return;
    try {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance('瞬間移動!');
      const voices = window.speechSynthesis.getVoices();
      const jpVoice = voices.find((v) => v.lang.toLowerCase().startsWith('ja'));
      if (jpVoice) {
        utter.voice = jpVoice;
        utter.lang = jpVoice.lang;
      } else {
        utter.lang = 'ja-JP';
      }
      utter.pitch = 1.05;
      utter.rate = 1.25;
      utter.volume = 0.9;
      window.speechSynthesis.speak(utter);
    } catch {
      // ignore speech synthesis restrictions
    }
  }

  public playUiSelect() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.exponentialRampToValueAtTime(780, now + 0.06);
    g.gain.setValueAtTime(0.07, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.09);
  }

  public playMilestoneChime() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const notes = [440, 554.37, 659.25, 880];
    notes.forEach((hz, i) => {
      const t = ctx.currentTime + i * 0.08;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.value = hz;
      g.gain.setValueAtTime(0.11, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.35);
      osc.connect(g);
      g.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.36);
    });
  }

  public updateChargeHum(active: boolean, progress: number, spell?: SpellDefinition) {
    if (!active || !this.enabled) {
      if (this.chargeGain && this.ctx) {
        this.chargeGain.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.08);
      }
      return;
    }
    const ctx = this.ensureContext();
    if (!ctx) return;

    if (!this.chargeOsc || !this.chargeGain) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 460;

      gain.gain.value = 0.0001;
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      osc.start();

      this.chargeOsc = osc;
      this.chargeGain = gain;
    }

    const baseFreq =
      spell?.id === 'hollow_purple'
        ? 85
        : spell?.id === 'lightning_blade'
          ? 210
          : spell?.id === 'domain_expansion'
            ? 58
            : spell?.id === 'meteor_drop'
              ? 68
              : 105;

    this.chargeOsc.frequency.setTargetAtTime(
      baseFreq + progress * 260,
      ctx.currentTime,
      0.06,
    );
    this.chargeGain.gain.setTargetAtTime(
      0.025 + progress * 0.09,
      ctx.currentTime,
      0.06,
    );
  }

  public playSpellVoice(spell: SpellDefinition) {
    if (!this.enabled || !this.voiceEnabled || typeof window === 'undefined') return;
    if (!('speechSynthesis' in window)) return;

    try {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(spell.voiceLine);
      const voices = window.speechSynthesis.getVoices();
      const jpVoice = voices.find((v) => v.lang.toLowerCase().startsWith('ja'));
      if (jpVoice) {
        utter.voice = jpVoice;
        utter.lang = jpVoice.lang;
      } else {
        utter.lang = 'ja-JP';
      }

      switch (spell.id) {
        case 'solar_pillar':
          utter.pitch = 0.85;
          utter.rate = 0.92;
          break;
        case 'hollow_purple':
          utter.pitch = 0.78;
          utter.rate = 0.86;
          break;
        case 'crimson_slash':
          utter.pitch = 0.68;
          utter.rate = 1.18;
          break;
        case 'domain_expansion':
        case 'quake_shatter':
          utter.pitch = 0.6;
          utter.rate = 0.78;
          break;
        case 'meteor_drop':
          utter.pitch = 0.7;
          utter.rate = 0.82;
          break;
        case 'rasengan':
        case 'lightning_blade':
          utter.pitch = 1.12;
          utter.rate = 1.12;
          break;
        default:
          utter.pitch = 0.82;
          utter.rate = 0.98;
      }
      utter.volume = 0.95;
      window.speechSynthesis.speak(utter);
    } catch {
      // ignore speech synthesis restrictions
    }
  }

  public playImpact(spell: SpellDefinition) {
    const ctx = this.ensureContext();
    if (!ctx || !this.noiseBuffer) return;

    const now = ctx.currentTime;

    // 1. Sub-bass anime taiko/impact drop
    const sub = ctx.createOscillator();
    const subGain = ctx.createGain();
    sub.type = 'sine';
    const startHz =
      spell.id === 'domain_expansion' || spell.id === 'quake_shatter'
        ? 135
        : spell.id === 'meteor_drop'
          ? 160
          : spell.id === 'crimson_slash'
            ? 240
            : 190;
    sub.frequency.setValueAtTime(startHz, now);
    sub.frequency.exponentialRampToValueAtTime(26, now + 0.78);

    subGain.gain.setValueAtTime(0.48, now);
    subGain.gain.exponentialRampToValueAtTime(0.001, now + 0.95);
    sub.connect(subGain);
    subGain.connect(ctx.destination);
    sub.start(now);
    sub.stop(now + 1.0);

    // 2. Heavy dark blast rumble
    const noise = ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type =
      spell.id === 'crimson_slash' || spell.id === 'lightning_blade'
        ? 'bandpass'
        : 'lowpass';
    filter.frequency.setValueAtTime(
      spell.id === 'lightning_blade'
        ? 2200
        : spell.id === 'crimson_slash'
          ? 1600
          : 920,
      now,
    );
    filter.frequency.exponentialRampToValueAtTime(95, now + 1.3);

    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.45, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 1.35);

    noise.connect(filter);
    filter.connect(nGain);
    nGain.connect(ctx.destination);
    noise.start(now);
    noise.stop(now + 1.4);

    // 3. Signature harmonic layer
    const accent = ctx.createOscillator();
    const accentGain = ctx.createGain();
    if (spell.id === 'solar_pillar') {
      accent.type = 'triangle';
      accent.frequency.setValueAtTime(523.25, now);
      accent.frequency.exponentialRampToValueAtTime(261.63, now + 0.85);
      accentGain.gain.setValueAtTime(0.18, now);
      accentGain.gain.exponentialRampToValueAtTime(0.001, now + 1.0);
    } else if (spell.id === 'quake_shatter') {
      // Glass-cracking resonant shatter
      accent.type = 'square';
      accent.frequency.setValueAtTime(1180, now);
      accent.frequency.exponentialRampToValueAtTime(95, now + 0.55);
      accentGain.gain.setValueAtTime(0.16, now);
      accentGain.gain.exponentialRampToValueAtTime(0.001, now + 0.62);
    } else if (spell.id === 'meteor_drop') {
      accent.type = 'sawtooth';
      accent.frequency.setValueAtTime(320, now);
      accent.frequency.exponentialRampToValueAtTime(42, now + 1.1);
      accentGain.gain.setValueAtTime(0.22, now);
      accentGain.gain.exponentialRampToValueAtTime(0.001, now + 1.2);
    } else if (spell.id === 'lightning_blade') {
      accent.type = 'sawtooth';
      accent.frequency.setValueAtTime(1400, now);
      accent.frequency.exponentialRampToValueAtTime(180, now + 0.35);
      accentGain.gain.setValueAtTime(0.14, now);
      accentGain.gain.exponentialRampToValueAtTime(0.001, now + 0.38);
    } else if (spell.id === 'crimson_slash') {
      accent.type = 'square';
      accent.frequency.setValueAtTime(980, now);
      accent.frequency.exponentialRampToValueAtTime(140, now + 0.24);
      accentGain.gain.setValueAtTime(0.14, now);
      accentGain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
    } else if (
      spell.id === 'titan_colossus' ||
      spell.id === 'titan_inferno' ||
      spell.id === 'titan_armor'
    ) {
      // Deep seismic Titan roar + chest rumble
      accent.type = 'sawtooth';
      accent.frequency.setValueAtTime(spell.id === 'titan_inferno' ? 92 : 112, now);
      accent.frequency.exponentialRampToValueAtTime(34, now + 1.25);
      accentGain.gain.setValueAtTime(0.28, now);
      accentGain.gain.exponentialRampToValueAtTime(0.001, now + 1.32);
    } else if (spell.id === 'bird_phoenix') {
      // Soaring mythic Phoenix shriek
      accent.type = 'sawtooth';
      accent.frequency.setValueAtTime(1320, now);
      accent.frequency.exponentialRampToValueAtTime(2040, now + 0.14);
      accent.frequency.exponentialRampToValueAtTime(520, now + 0.72);
      accentGain.gain.setValueAtTime(0.14, now);
      accentGain.gain.exponentialRampToValueAtTime(0.001, now + 0.8);
    } else if (spell.id === 'bird_crows') {
      // Layered eerie crow caw flutter
      accent.type = 'square';
      accent.frequency.setValueAtTime(640, now);
      accent.frequency.exponentialRampToValueAtTime(380, now + 0.18);
      accentGain.gain.setValueAtTime(0.11, now);
      accentGain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    } else if (spell.id === 'bird_thunder') {
      // High-voltage Thunderbird thunderclap crack
      accent.type = 'sawtooth';
      accent.frequency.setValueAtTime(2100, now);
      accent.frequency.exponentialRampToValueAtTime(88, now + 0.6);
      accentGain.gain.setValueAtTime(0.2, now);
      accentGain.gain.exponentialRampToValueAtTime(0.001, now + 0.68);
    } else if (spell.id === 'elem_fire') {
      accent.type = 'sawtooth';
      accent.frequency.setValueAtTime(420, now);
      accent.frequency.exponentialRampToValueAtTime(75, now + 0.9);
      accentGain.gain.setValueAtTime(0.22, now);
      accentGain.gain.exponentialRampToValueAtTime(0.001, now + 0.95);
    } else if (spell.id === 'elem_water') {
      accent.type = 'sine';
      accent.frequency.setValueAtTime(260, now);
      accent.frequency.exponentialRampToValueAtTime(620, now + 0.16);
      accent.frequency.exponentialRampToValueAtTime(95, now + 0.85);
      accentGain.gain.setValueAtTime(0.2, now);
      accentGain.gain.exponentialRampToValueAtTime(0.001, now + 0.9);
    } else if (spell.id === 'elem_earth') {
      accent.type = 'square';
      accent.frequency.setValueAtTime(110, now);
      accent.frequency.exponentialRampToValueAtTime(32, now + 0.95);
      accentGain.gain.setValueAtTime(0.26, now);
      accentGain.gain.exponentialRampToValueAtTime(0.001, now + 1.0);
    } else if (spell.id === 'elem_wind') {
      accent.type = 'triangle';
      accent.frequency.setValueAtTime(920, now);
      accent.frequency.exponentialRampToValueAtTime(240, now + 0.72);
      accentGain.gain.setValueAtTime(0.18, now);
      accentGain.gain.exponentialRampToValueAtTime(0.001, now + 0.78);
    } else if (spell.id === 'beast_wolf') {
      accent.type = 'sawtooth';
      accent.frequency.setValueAtTime(420, now);
      accent.frequency.exponentialRampToValueAtTime(760, now + 0.2);
      accent.frequency.exponentialRampToValueAtTime(240, now + 0.72);
      accentGain.gain.setValueAtTime(0.17, now);
      accentGain.gain.exponentialRampToValueAtTime(0.001, now + 0.78);
    } else if (spell.id === 'beast_dragon' || spell.id === 'beast_turtle') {
      accent.type = 'sawtooth';
      accent.frequency.setValueAtTime(spell.id === 'beast_dragon' ? 148 : 84, now);
      accent.frequency.exponentialRampToValueAtTime(30, now + 1.2);
      accentGain.gain.setValueAtTime(0.26, now);
      accentGain.gain.exponentialRampToValueAtTime(0.001, now + 1.25);
    } else if (spell.id === 'beast_nine_tails') {
      accent.type = 'sawtooth';
      accent.frequency.setValueAtTime(860, now);
      accent.frequency.exponentialRampToValueAtTime(1450, now + 0.14);
      accent.frequency.exponentialRampToValueAtTime(120, now + 0.9);
      accentGain.gain.setValueAtTime(0.2, now);
      accentGain.gain.exponentialRampToValueAtTime(0.001, now + 0.96);
    } else if (spell.id === 'shadow_clone') {
      // Iconic Kage Bunshin crisp smoke pop!
      accent.type = 'triangle';
      accent.frequency.setValueAtTime(640, now);
      accent.frequency.exponentialRampToValueAtTime(160, now + 0.14);
      accentGain.gain.setValueAtTime(0.26, now);
      accentGain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    } else {
      accent.type = 'triangle';
      accent.frequency.setValueAtTime(280, now);
      accent.frequency.exponentialRampToValueAtTime(65, now + 0.8);
      accentGain.gain.setValueAtTime(0.2, now);
      accentGain.gain.exponentialRampToValueAtTime(0.001, now + 0.9);
    }
    accent.connect(accentGain);
    accentGain.connect(ctx.destination);
    accent.start(now);
    accent.stop(now + 1.35);
  }

  public playDebrisClatter() {
    const ctx = this.ensureContext();
    if (!ctx || !this.noiseBuffer) return;
    const now = ctx.currentTime + 0.12;
    for (let i = 0; i < 4; i++) {
      const t = now + i * 0.12;
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 300 + i * 165;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.13, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
      src.connect(filter);
      filter.connect(g);
      g.connect(ctx.destination);
      src.start(t);
      src.stop(t + 0.18);
    }
  }

  public dispose() {
    try {
      this.chargeOsc?.stop();
      this.ambientSource?.stop();
      this.ctx?.close();
    } catch {
      // ignore
    }
    this.chargeOsc = null;
    this.chargeGain = null;
    this.ambientSource = null;
    this.ambientGain = null;
    this.ctx = null;
  }
}
