/**
 * Web Audio API Acoustic Kamancheh Physical-Modeling Synthesizer,
 * Persian Metronome Woodblock, & Game/Tuner Feedback Chimes.
 *
 * Models the warm, woody, bowed-string timbre of a Persian Kamancheh:
 * - Helmholtz bowed-string oscillators (sawtooth + 0.3 triangle warmth blend)
 * - Bow draw ADSR envelope (0.22s attack, 1.6s sustain, 0.45s wooden decay)
 * - 3-stage Kamancheh body & skin membrane formant filter chain (320Hz, 850Hz, 2500Hz LP)
 * - Delayed organic bow vibrato (4.5Hz sine LFO, ±2 cents, fading in after 0.35s)
 * - Subtle stereo room ambience (0.04s short feedback delay with 0.2 feedback)
 */

export const REFERENCE_TONE_DURATION_MS = 2270; // 0.22s attack + 1.6s sustain + 0.45s release

export type MetronomeAccent = 'strong' | 'medium' | 'weak';

class TunerAudioSynth {
  private ctx: AudioContext | null = null;
  private activeStopFn: (() => void) | null = null;

  private ensureContext(): AudioContext {
    if (!this.ctx || this.ctx.state === 'closed') {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  /**
   * Core bowed Kamancheh tone renderer with configurable envelope timing so both the
   * 2.27s reference tone and shorter ear-training/scale phrases share the authentic timbre.
   */
  private triggerBowedKamancheh(
    frequency: number,
    options: {
      attackSec: number;
      sustainSec: number;
      releaseSec: number;
      peakGain: number;
      vibratoDelaySec: number;
      interruptPrevious: boolean;
    }
  ): void {
    const ctx = this.ensureContext();

    if (options.interruptPrevious && this.activeStopFn) {
      this.activeStopFn();
      this.activeStopFn = null;
    }

    const now = ctx.currentTime;
    const { attackSec, sustainSec, releaseSec, peakGain, vibratoDelaySec } = options;
    const sustainEnd = now + attackSec + sustainSec;
    const noteEnd = sustainEnd + releaseSec;
    const tailEnd = noteEnd + 0.32;

    // 1. Bowed String Oscillators (Helmholtz Motion)
    const sawOsc = ctx.createOscillator();
    sawOsc.type = 'sawtooth';
    sawOsc.frequency.setValueAtTime(frequency, now);

    const sawGain = ctx.createGain();
    sawGain.gain.setValueAtTime(0.7, now);

    const triOsc = ctx.createOscillator();
    triOsc.type = 'triangle';
    triOsc.frequency.setValueAtTime(frequency, now);

    const triGain = ctx.createGain();
    triGain.gain.setValueAtTime(0.3, now);

    // 2. Organic Bow Vibrato LFO (4.5 Hz sine, ±2 cents)
    const lfoOsc = ctx.createOscillator();
    lfoOsc.type = 'sine';
    lfoOsc.frequency.setValueAtTime(4.5, now);

    const lfoDepth = ctx.createGain();
    lfoDepth.gain.setValueAtTime(0, now);
    if (vibratoDelaySec < attackSec + sustainSec) {
      lfoDepth.gain.setValueAtTime(0, now + vibratoDelaySec);
      lfoDepth.gain.linearRampToValueAtTime(
        2.0,
        Math.min(sustainEnd, now + vibratoDelaySec + 0.27)
      );
      lfoDepth.gain.setValueAtTime(2.0, sustainEnd);
      lfoDepth.gain.linearRampToValueAtTime(0.8, noteEnd);
    }

    lfoOsc.connect(lfoDepth);
    lfoDepth.connect(sawOsc.detune);
    lfoDepth.connect(triOsc.detune);

    // 3. Kamancheh Body & Skin Formant Filter Chain
    const bodyFilter = ctx.createBiquadFilter();
    bodyFilter.type = 'peaking';
    bodyFilter.frequency.setValueAtTime(320, now);
    bodyFilter.Q.setValueAtTime(2.0, now);
    bodyFilter.gain.setValueAtTime(6, now);

    const nasalFilter = ctx.createBiquadFilter();
    nasalFilter.type = 'peaking';
    nasalFilter.frequency.setValueAtTime(850, now);
    nasalFilter.Q.setValueAtTime(2.5, now);
    nasalFilter.gain.setValueAtTime(5, now);

    const warmthFilter = ctx.createBiquadFilter();
    warmthFilter.type = 'lowpass';
    warmthFilter.frequency.setValueAtTime(2500, now);
    warmthFilter.Q.setValueAtTime(0.8, now);

    // 4. Bow Attack & Release Envelope (ADSR)
    const envGain = ctx.createGain();
    envGain.gain.setValueAtTime(0.0001, now);
    envGain.gain.linearRampToValueAtTime(peakGain, now + attackSec);
    envGain.gain.linearRampToValueAtTime(peakGain * 0.91, sustainEnd);
    envGain.gain.exponentialRampToValueAtTime(0.0001, noteEnd);

    sawOsc.connect(sawGain);
    triOsc.connect(triGain);
    sawGain.connect(bodyFilter);
    triGain.connect(bodyFilter);
    bodyFilter.connect(nasalFilter);
    nasalFilter.connect(warmthFilter);
    warmthFilter.connect(envGain);

    // 5. Dry + Light Stereo Room Ambience (0.04s short feedback delay, 0.2 feedback)
    const outputBus = ctx.createGain();
    outputBus.gain.setValueAtTime(1.0, now);

    const dryGain = ctx.createGain();
    dryGain.gain.setValueAtTime(0.86, now);
    envGain.connect(dryGain);
    dryGain.connect(outputBus);

    const delayL = ctx.createDelay(0.2);
    delayL.delayTime.setValueAtTime(0.04, now);
    const feedbackL = ctx.createGain();
    feedbackL.gain.setValueAtTime(0.2, now);

    const delayR = ctx.createDelay(0.2);
    delayR.delayTime.setValueAtTime(0.044, now);
    const feedbackR = ctx.createGain();
    feedbackR.gain.setValueAtTime(0.2, now);

    const roomDamping = ctx.createBiquadFilter();
    roomDamping.type = 'lowpass';
    roomDamping.frequency.setValueAtTime(2100, now);

    const wetMerger = ctx.createChannelMerger(2);
    const wetGain = ctx.createGain();
    wetGain.gain.setValueAtTime(0.26, now);

    envGain.connect(roomDamping);

    roomDamping.connect(delayL);
    delayL.connect(feedbackL);
    feedbackL.connect(delayL);
    delayL.connect(wetMerger, 0, 0);

    roomDamping.connect(delayR);
    delayR.connect(feedbackR);
    feedbackR.connect(delayR);
    delayR.connect(wetMerger, 0, 1);

    wetMerger.connect(wetGain);
    wetGain.connect(outputBus);
    outputBus.connect(ctx.destination);

    sawOsc.start(now);
    triOsc.start(now);
    lfoOsc.start(now);

    sawOsc.stop(noteEnd + 0.03);
    triOsc.stop(noteEnd + 0.03);
    lfoOsc.stop(noteEnd + 0.03);

    let cleanedUp = false;
    const cleanupNodes = () => {
      if (cleanedUp) return;
      cleanedUp = true;
      const nodes: AudioNode[] = [
        sawOsc,
        sawGain,
        triOsc,
        triGain,
        lfoOsc,
        lfoDepth,
        bodyFilter,
        nasalFilter,
        warmthFilter,
        envGain,
        dryGain,
        roomDamping,
        delayL,
        feedbackL,
        delayR,
        feedbackR,
        wetMerger,
        wetGain,
        outputBus,
      ];
      for (const node of nodes) {
        try {
          node.disconnect();
        } catch {
          // Ignore already disconnected nodes
        }
      }
    };

    const cleanupTimer = window.setTimeout(() => {
      if (this.activeStopFn === stopNow) {
        this.activeStopFn = null;
      }
      cleanupNodes();
    }, Math.ceil((tailEnd - now) * 1000));

    const stopNow = () => {
      window.clearTimeout(cleanupTimer);
      try {
        const t = ctx.currentTime;
        outputBus.gain.cancelScheduledValues(t);
        outputBus.gain.setValueAtTime(Math.max(0.0001, outputBus.gain.value), t);
        outputBus.gain.exponentialRampToValueAtTime(0.0001, t + 0.045);
        sawOsc.stop(t + 0.055);
        triOsc.stop(t + 0.055);
        lfoOsc.stop(t + 0.055);
      } catch {
        // Ignore if already stopped
      }
      window.setTimeout(cleanupNodes, 80);
    };

    if (options.interruptPrevious) {
      this.activeStopFn = stopNow;
    }
  }

  /**
   * Plays a realistic, warm, woody bowed Persian Kamancheh reference tone.
   * Envelope: 0.22s attack -> 1.6s sustain -> 0.45s natural wooden release (2.27s total).
   */
  public playReferenceTone(frequency: number): void {
    this.triggerBowedKamancheh(frequency, {
      attackSec: 0.22,
      sustainSec: 1.6,
      releaseSec: 0.45,
      peakGain: 0.22,
      vibratoDelaySec: 0.35,
      interruptPrevious: true,
    });
  }

  /**
   * Plays a shorter expressive bowed Kamancheh note for ear-training phrases & scale cues.
   */
  public playPhraseNote(frequency: number, durationSec: number = 0.85): void {
    const attackSec = Math.min(0.14, durationSec * 0.2);
    const releaseSec = Math.min(0.26, durationSec * 0.3);
    const sustainSec = Math.max(0.15, durationSec - attackSec - releaseSec);
    this.triggerBowedKamancheh(frequency, {
      attackSec,
      sustainSec,
      releaseSec,
      peakGain: 0.21,
      vibratoDelaySec: 0.22,
      interruptPrevious: true,
    });
  }

  /**
   * Plays a crisp, woody Persian woodblock click for the Metronome.
   */
  public playMetronomeClick(accent: MetronomeAccent = 'weak'): void {
    const ctx = this.ensureContext();
    const now = ctx.currentTime;

    const baseFreq =
      accent === 'strong' ? 1180 : accent === 'medium' ? 880 : 680;
    const peakGain =
      accent === 'strong' ? 0.26 : accent === 'medium' ? 0.19 : 0.13;

    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(baseFreq * 1.18, now);
    osc.frequency.exponentialRampToValueAtTime(baseFreq * 0.72, now + 0.032);

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(baseFreq, now);
    filter.Q.setValueAtTime(2.8, now);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(peakGain, now + 0.003);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.048);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + 0.055);
    osc.onended = () => {
      osc.disconnect();
      filter.disconnect();
      gain.disconnect();
    };
  }

  /**
   * Plays a subtle, pleasant two-note confirmation chime when a string stays in tune (±4 cents for 300ms).
   */
  public playInTuneChime(): void {
    const ctx = this.ensureContext();
    const now = ctx.currentTime;

    const notes = [
      { freq: 659.25, delay: 0, gainPeak: 0.11, decay: 0.36 },
      { freq: 987.77, delay: 0.07, gainPeak: 0.085, decay: 0.45 },
    ];

    for (const note of notes) {
      const start = now + note.delay;
      const stop = start + note.decay + 0.05;

      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(note.freq, start);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.linearRampToValueAtTime(note.gainPeak, start + 0.014);
      gain.gain.exponentialRampToValueAtTime(0.0001, stop);

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.start(start);
      osc.stop(stop + 0.01);
      osc.onended = () => {
        osc.disconnect();
        gain.disconnect();
      };
    }
  }

  /** Rising combo sparkle chime for mini-game hits */
  public playComboSuccess(combo: number = 1): void {
    const ctx = this.ensureContext();
    const now = ctx.currentTime;
    const semitoneBoost = Math.min(7, Math.max(0, combo - 1));
    const root = 523.25 * Math.pow(2, semitoneBoost / 12);

    const freqs = [root, root * 1.25];
    freqs.forEach((f, idx) => {
      const start = now + idx * 0.055;
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, start);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.linearRampToValueAtTime(0.11, start + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.28);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.3);
      osc.onended = () => {
        osc.disconnect();
        gain.disconnect();
      };
    });
  }

  /** Soft low wooden thud for wrong quiz answers */
  public playSoftMiss(): void {
    const ctx = this.ensureContext();
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(210, now);
    osc.frequency.exponentialRampToValueAtTime(145, now + 0.18);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.12, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.24);
    osc.onended = () => {
      osc.disconnect();
      gain.disconnect();
    };
  }
}

export const tunerSynth = new TunerAudioSynth();
