import { SpellDefinition, SpellId } from './types';

interface AnimeVoiceProfile {
  jp: string;
  pitch: number;
  rate: number;
  archetype: 'deep' | 'hero' | 'sharp' | 'beast' | 'calm';
  lang?: 'ja' | 'en';
}

const ANIME_JP_SCRIPT: Record<SpellId, AnimeVoiceProfile> = {
  solar_pillar: { jp: '天罰！光よ、砕け！', pitch: 0.72, rate: 0.94, archetype: 'deep' },
  hollow_purple: { jp: '虚式、むらさき！', pitch: 0.78, rate: 0.88, archetype: 'calm' },
  crimson_slash: { jp: '解！', pitch: 0.68, rate: 1.24, archetype: 'sharp' },
  flame_arrow: { jp: 'フーガ！燃やせ！', pitch: 0.7, rate: 0.96, archetype: 'deep' },
  almighty_push: { jp: '神羅天征！', pitch: 0.68, rate: 0.86, archetype: 'deep' },
  lightning_blade: { jp: '千鳥！いけ！', pitch: 1.08, rate: 1.18, archetype: 'sharp' },
  rasengan: { jp: '螺旋丸！', pitch: 1.14, rate: 1.16, archetype: 'hero' },
  domain_expansion: { jp: '領域展開！無量空処！', pitch: 0.64, rate: 0.8, archetype: 'deep' },
  meteor_drop: { jp: '天碍震星！', pitch: 0.64, rate: 0.82, archetype: 'deep' },
  quake_shatter: { jp: 'グラグラ！砕けろ！', pitch: 0.6, rate: 0.84, archetype: 'beast' },
  spirit_bomb: { jp: '元気玉！', pitch: 1.12, rate: 1.04, archetype: 'hero' },
  amaterasu: { jp: '天照！', pitch: 0.72, rate: 0.92, archetype: 'calm' },
  susanoo_blade: { jp: '完成体、須佐能乎！切れ！', pitch: 0.68, rate: 0.92, archetype: 'deep' },
  ice_dragon: { jp: '氷輪丸！凍れ！', pitch: 0.88, rate: 0.98, archetype: 'calm' },
  black_hole: { jp: '闇に落ちろ！', pitch: 0.58, rate: 0.82, archetype: 'beast' },
  bijuu_bomb: { jp: '尾獣玉！', pitch: 0.56, rate: 0.88, archetype: 'beast' },
  elem_fire: { jp: '火遁！豪火滅却！', pitch: 0.74, rate: 0.98, archetype: 'deep' },
  elem_water: { jp: '水遁！大瀑布の術！', pitch: 0.96, rate: 1.06, archetype: 'hero' },
  elem_earth: { jp: '土遁！岩柱！', pitch: 0.66, rate: 0.92, archetype: 'deep' },
  elem_wind: { jp: '風遁！竜巻！', pitch: 1.06, rate: 1.12, archetype: 'sharp' },
  titan_colossus: { jp: '超大型巨人！', pitch: 0.54, rate: 0.82, archetype: 'beast' },
  titan_inferno: { jp: '豪火の巨人！燃えろ！', pitch: 0.56, rate: 0.86, archetype: 'beast' },
  titan_armor: { jp: '鎧の巨人！突撃！', pitch: 0.62, rate: 0.94, archetype: 'beast' },
  bird_phoenix: { jp: '不死鳥！鳳凰の舞！', pitch: 1.04, rate: 1.06, archetype: 'hero' },
  bird_crows: { jp: 'カラスよ！万華鏡！', pitch: 0.74, rate: 0.9, archetype: 'calm' },
  bird_thunder: { jp: '雷鳥！麒麟よ、落ちろ！', pitch: 0.98, rate: 1.1, archetype: 'sharp' },
  beast_wolf: { jp: '銀狼！氷の牙！', pitch: 0.88, rate: 1.06, archetype: 'sharp' },
  beast_dragon: { jp: '青龍！空から砕け！', pitch: 0.68, rate: 0.9, archetype: 'deep' },
  beast_nine_tails: { jp: '九尾！咆哮！', pitch: 0.56, rate: 0.88, archetype: 'beast' },
  beast_turtle: { jp: '玄武！大地を揺らせ！', pitch: 0.6, rate: 0.84, archetype: 'deep' },
  shadow_clone: { jp: '影分身の術！', pitch: 1.12, rate: 1.22, archetype: 'hero' },
  flight_mode: { jp: 'Take flight!', pitch: 1.05, rate: 1.15, archetype: 'hero', lang: 'en' },
  marvel_ironman: { jp: 'I am Iron Man!', pitch: 0.86, rate: 1.02, archetype: 'calm', lang: 'en' },
  marvel_thor: { jp: 'Bring me Thanos!', pitch: 0.66, rate: 1.05, archetype: 'deep', lang: 'en' },
  marvel_hulk: { jp: 'Hulk Smash!', pitch: 0.52, rate: 0.86, archetype: 'beast', lang: 'en' },
  marvel_cap: { jp: 'Avengers, assemble!', pitch: 0.82, rate: 1.02, archetype: 'hero', lang: 'en' },
  marvel_strange: { jp: 'By the Vishanti!', pitch: 0.74, rate: 0.98, archetype: 'calm', lang: 'en' },
  marvel_wanda: { jp: 'You are in my Hex!', pitch: 1.14, rate: 0.98, archetype: 'sharp', lang: 'en' },
  marvel_spiderman: { jp: 'Thwip! Maximum web!', pitch: 1.18, rate: 1.18, archetype: 'hero', lang: 'en' },
  marvel_panther: { jp: 'Wakanda forever!', pitch: 0.76, rate: 0.98, archetype: 'deep', lang: 'en' },
  marvel_thanos: { jp: 'I am inevitable!', pitch: 0.56, rate: 0.82, archetype: 'beast', lang: 'en' },
  marvel_antman: { jp: 'Going big!', pitch: 1.04, rate: 1.1, archetype: 'hero', lang: 'en' },
  marvel_wolverine: { jp: 'Berserker barrage!', pitch: 0.62, rate: 1.12, archetype: 'beast', lang: 'en' },
  marvel_groot: { jp: 'I am Groot!', pitch: 0.6, rate: 0.88, archetype: 'deep', lang: 'en' },
  marvel_supreme: { jp: 'I am the Sorcerer Supreme!', pitch: 0.7, rate: 0.94, archetype: 'deep', lang: 'en' },
};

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
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.getVoices();
      } catch {
        // ignore
      }
    }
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

  private pickBestVoice(langPrefix: 'ja' | 'en'): SpeechSynthesisVoice | null {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return null;
    const voices = window.speechSynthesis.getVoices();
    const filtered = voices.filter((v) => v.lang.toLowerCase().startsWith(langPrefix));
    if (filtered.length === 0) return null;
    const preferred =
      langPrefix === 'ja'
        ? ['keita', 'ichiro', 'otoya', 'hattori', 'google 日本語', 'natural', 'kyoko', 'o-ren']
        : ['daniel', 'andrew', 'guy', 'christopher', 'google us english', 'alex', 'natural', 'samantha'];
    for (const kw of preferred) {
      const match = filtered.find((v) => v.name.toLowerCase().includes(kw));
      if (match) return match;
    }
    return filtered[0];
  }

  private pickBestJapaneseVoice(): SpeechSynthesisVoice | null {
    return this.pickBestVoice('ja');
  }

  /** Layered dramatic anime battle-cry formant aura burst (works even when TTS voices are absent!). */
  private playAnimeVoiceAura(archetype: AnimeVoiceProfile['archetype']) {
    const ctx = this.ensureContext();
    if (!ctx || !this.noiseBuffer) return;
    const now = ctx.currentTime;

    const baseHz =
      archetype === 'beast'
        ? 108
        : archetype === 'deep'
          ? 135
          : archetype === 'calm'
            ? 175
            : archetype === 'sharp'
              ? 235
              : 215;

    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(baseHz * 0.92, now);
    osc.frequency.exponentialRampToValueAtTime(baseHz * 1.28, now + 0.08);
    osc.frequency.exponentialRampToValueAtTime(baseHz * 0.78, now + 0.28);

    const formant = ctx.createBiquadFilter();
    formant.type = 'bandpass';
    formant.Q.value = 3.8;
    formant.frequency.setValueAtTime(archetype === 'sharp' ? 1280 : 860, now);
    formant.frequency.exponentialRampToValueAtTime(archetype === 'beast' ? 420 : 620, now + 0.26);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.085, now + 0.04);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.32);

    osc.connect(formant);
    formant.connect(g);
    g.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.34);
  }

  /** Swirling high-voltage rising coil + crackling snaps while sky lightning gathers before blasting! */
  public playLightningGatherSound() {
    const ctx = this.ensureContext();
    if (!ctx || !this.noiseBuffer) return;
    const now = ctx.currentTime;

    // Rising spiraling electric whine
    const coil = ctx.createOscillator();
    const coilGain = ctx.createGain();
    coil.type = 'sawtooth';
    coil.frequency.setValueAtTime(220, now);
    coil.frequency.exponentialRampToValueAtTime(1920, now + 0.56);
    coil.frequency.exponentialRampToValueAtTime(110, now + 0.66);
    const hp = ctx.createBiquadFilter();
    hp.type = 'bandpass';
    hp.Q.value = 2.6;
    hp.frequency.setValueAtTime(600, now);
    hp.frequency.exponentialRampToValueAtTime(3600, now + 0.56);
    coilGain.gain.setValueAtTime(0.05, now);
    coilGain.gain.linearRampToValueAtTime(0.22, now + 0.52);
    coilGain.gain.exponentialRampToValueAtTime(0.001, now + 0.68);
    coil.connect(hp);
    hp.connect(coilGain);
    coilGain.connect(ctx.destination);
    coil.start(now);
    coil.stop(now + 0.7);

    // 7 rapid circling static snaps leading into the drop
    for (let i = 0; i < 7; i++) {
      const t = now + i * 0.075;
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.Q.value = 4.2;
      bp.frequency.value = 1800 + i * 420 + Math.random() * 350;
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(0.11 + i * 0.015, t);
      ng.gain.exponentialRampToValueAtTime(0.001, t + 0.055);
      src.connect(bp);
      bp.connect(ng);
      ng.connect(ctx.destination);
      src.start(t);
      src.stop(t + 0.06);
    }
  }

  public playTeleportVoice() {
    if (!this.enabled || !this.voiceEnabled || typeof window === 'undefined') return;
    this.playAnimeVoiceAura('sharp');
    if (!('speechSynthesis' in window)) return;
    try {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance('瞬間移動！');
      const jpVoice = this.pickBestJapaneseVoice();
      if (jpVoice) {
        utter.voice = jpVoice;
        utter.lang = jpVoice.lang;
      } else {
        utter.lang = 'ja-JP';
      }
      utter.pitch = 1.05;
      utter.rate = 1.24;
      utter.volume = 0.95;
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
    const profile = ANIME_JP_SCRIPT[spell.id] ?? {
      jp: spell.voiceLine,
      pitch: 0.85,
      rate: 1.0,
      archetype: 'hero' as const,
    };

    // Always fire subtle dramatic battle-cry energy resonance alongside real Japanese voice
    this.playAnimeVoiceAura(profile.archetype);

    if (!('speechSynthesis' in window)) return;
    try {
      window.speechSynthesis.cancel();
      const targetLang = profile.lang ?? 'ja';
      const utter = new SpeechSynthesisUtterance(profile.jp);
      const voice = this.pickBestVoice(targetLang);
      if (voice) {
        utter.voice = voice;
        utter.lang = voice.lang;
      } else {
        utter.lang = targetLang === 'ja' ? 'ja-JP' : 'en-US';
      }
      utter.pitch = profile.pitch;
      utter.rate = profile.rate;
      utter.volume = 1.0;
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
    } else if (spell.id === 'marvel_ironman') {
      // Repulsor turbine whine + plasma boom
      accent.type = 'sawtooth';
      accent.frequency.setValueAtTime(1400, now);
      accent.frequency.exponentialRampToValueAtTime(340, now + 0.45);
      accentGain.gain.setValueAtTime(0.22, now);
      accentGain.gain.exponentialRampToValueAtTime(0.001, now + 0.52);
    } else if (spell.id === 'marvel_cap') {
      // Vibranium metallic shield ring ping!
      accent.type = 'triangle';
      accent.frequency.setValueAtTime(1860, now);
      accent.frequency.exponentialRampToValueAtTime(1120, now + 0.35);
      accentGain.gain.setValueAtTime(0.24, now);
      accentGain.gain.exponentialRampToValueAtTime(0.001, now + 0.42);
    } else if (spell.id === 'marvel_hulk') {
      // Colossal Hulk ground seismic roar
      accent.type = 'sawtooth';
      accent.frequency.setValueAtTime(98, now);
      accent.frequency.exponentialRampToValueAtTime(24, now + 1.35);
      accentGain.gain.setValueAtTime(0.32, now);
      accentGain.gain.exponentialRampToValueAtTime(0.001, now + 1.4);
    } else if (spell.id === 'marvel_strange') {
      // Mystic mandala chime sweep
      accent.type = 'sine';
      accent.frequency.setValueAtTime(980, now);
      accent.frequency.exponentialRampToValueAtTime(1960, now + 0.18);
      accent.frequency.exponentialRampToValueAtTime(420, now + 0.85);
      accentGain.gain.setValueAtTime(0.18, now);
      accentGain.gain.exponentialRampToValueAtTime(0.001, now + 0.9);
    } else if (spell.id === 'marvel_spiderman') {
      // Crisp Web Thwip snap!
      accent.type = 'square';
      accent.frequency.setValueAtTime(2600, now);
      accent.frequency.exponentialRampToValueAtTime(280, now + 0.11);
      accentGain.gain.setValueAtTime(0.2, now);
      accentGain.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
    } else if (spell.id === 'marvel_thanos') {
      // Golden Infinity Snap cosmic chime + abyssal drop!
      accent.type = 'triangle';
      accent.frequency.setValueAtTime(2400, now);
      accent.frequency.exponentialRampToValueAtTime(42, now + 1.15);
      accentGain.gain.setValueAtTime(0.28, now);
      accentGain.gain.exponentialRampToValueAtTime(0.001, now + 1.2);
    } else if (spell.id === 'marvel_wolverine') {
      // Adamantium triple-blade SNIKT!
      accent.type = 'sawtooth';
      accent.frequency.setValueAtTime(3400, now);
      accent.frequency.exponentialRampToValueAtTime(620, now + 0.18);
      accentGain.gain.setValueAtTime(0.2, now);
      accentGain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    } else if (spell.id === 'marvel_groot') {
      accent.type = 'sawtooth';
      accent.frequency.setValueAtTime(118, now);
      accent.frequency.exponentialRampToValueAtTime(46, now + 0.95);
      accentGain.gain.setValueAtTime(0.24, now);
      accentGain.gain.exponentialRampToValueAtTime(0.001, now + 1.0);
    } else if (spell.id === 'marvel_supreme') {
      // Royal cosmic chime + soaring golden chord drop!
      accent.type = 'triangle';
      accent.frequency.setValueAtTime(1046.5, now);
      accent.frequency.exponentialRampToValueAtTime(1567.98, now + 0.16);
      accent.frequency.exponentialRampToValueAtTime(130.81, now + 1.25);
      accentGain.gain.setValueAtTime(0.28, now);
      accentGain.gain.exponentialRampToValueAtTime(0.001, now + 1.32);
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
