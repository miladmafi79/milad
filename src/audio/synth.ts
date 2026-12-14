/**
 * Web Audio API Acoustic Kamancheh Physical-Modeling Reference Tone Synthesizer
 * & In-Tune Confirmation Chime.
 *
 * Models the warm, woody, bowed-string timbre of a Persian Kamancheh:
 * - Helmholtz bowed-string oscillators (sawtooth + 0.3 triangle warmth blend)
 * - Bow draw ADSR envelope (0.22s attack, 1.6s sustain, 0.45s wooden decay)
 * - 3-stage Kamancheh body & skin membrane formant filter chain (320Hz, 850Hz, 2500Hz LP)
 * - Delayed organic bow vibrato (4.5Hz sine LFO, ±2 cents, fading in after 0.35s)
 * - Subtle stereo room ambience (0.04s short feedback delay with 0.2 feedback)
 */

export const REFERENCE_TONE_DURATION_MS = 2270; // 0.22s attack + 1.6s sustain + 0.45s release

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
   * Plays a realistic, warm, woody bowed Persian Kamancheh reference tone.
   * Envelope: 0.22s attack -> 1.6s sustain -> 0.45s natural wooden release (2.27s total).
   */
  public playReferenceTone(frequency: number): void {
    const ctx = this.ensureContext();

    // Gracefully silence any previous tone without clicks
    if (this.activeStopFn) {
      this.activeStopFn();
      this.activeStopFn = null;
    }

    const now = ctx.currentTime;
    const attackSec = 0.22;
    const sustainSec = 1.6;
    const releaseSec = 0.45;
    const sustainEnd = now + attackSec + sustainSec; // now + 1.82s
    const noteEnd = sustainEnd + releaseSec; // now + 2.27s
    const tailEnd = noteEnd + 0.32; // extra room ambience tail before cleanup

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

    // 2. Organic Bow Vibrato LFO (4.5 Hz sine, ±2 cents, fading in after 0.35s)
    const lfoOsc = ctx.createOscillator();
    lfoOsc.type = 'sine';
    lfoOsc.frequency.setValueAtTime(4.5, now);

    const lfoDepth = ctx.createGain();
    lfoDepth.gain.setValueAtTime(0, now);
    lfoDepth.gain.setValueAtTime(0, now + 0.35);
    lfoDepth.gain.linearRampToValueAtTime(2.0, now + 0.62);
    // Ease vibrato slightly during final release
    lfoDepth.gain.setValueAtTime(2.0, sustainEnd);
    lfoDepth.gain.linearRampToValueAtTime(0.8, noteEnd);

    lfoOsc.connect(lfoDepth);
    lfoDepth.connect(sawOsc.detune);
    lfoDepth.connect(triOsc.detune);

    // 3. Kamancheh Body & Skin Formant Filter Chain
    // Body resonance (small spherical wooden resonator)
    const bodyFilter = ctx.createBiquadFilter();
    bodyFilter.type = 'peaking';
    bodyFilter.frequency.setValueAtTime(320, now);
    bodyFilter.Q.setValueAtTime(2.0, now);
    bodyFilter.gain.setValueAtTime(6, now);

    // Nasal bowed-string & stretched skin membrane formant
    const nasalFilter = ctx.createBiquadFilter();
    nasalFilter.type = 'peaking';
    nasalFilter.frequency.setValueAtTime(850, now);
    nasalFilter.Q.setValueAtTime(2.5, now);
    nasalFilter.gain.setValueAtTime(5, now);

    // Warmth low-pass filter to tame harsh upper digital harmonics
    const warmthFilter = ctx.createBiquadFilter();
    warmthFilter.type = 'lowpass';
    warmthFilter.frequency.setValueAtTime(2500, now);
    warmthFilter.Q.setValueAtTime(0.8, now);

    // 4. Bow Attack & Release Envelope (ADSR)
    const envGain = ctx.createGain();
    envGain.gain.setValueAtTime(0.0001, now);
    // Smooth bow-draw fade-in (0.22s)
    envGain.gain.linearRampToValueAtTime(0.22, now + attackSec);
    // Steady bowed sustain (1.6s) with subtle natural breath
    envGain.gain.linearRampToValueAtTime(0.2, sustainEnd);
    // Natural wooden decay (0.45s)
    envGain.gain.exponentialRampToValueAtTime(0.0001, noteEnd);

    // Wire oscillators -> formant chain -> envelope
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

    // Subtle stereo acoustic room reflections (Left 0.04s, Right 0.044s)
    const delayL = ctx.createDelay(0.2);
    delayL.delayTime.setValueAtTime(0.04, now);
    const feedbackL = ctx.createGain();
    feedbackL.gain.setValueAtTime(0.2, now);

    const delayR = ctx.createDelay(0.2);
    delayR.delayTime.setValueAtTime(0.044, now);
    const feedbackR = ctx.createGain();
    feedbackR.gain.setValueAtTime(0.2, now);

    // Gentle acoustic wall absorption filter inside wet path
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

    // Start oscillators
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

    this.activeStopFn = stopNow;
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
}

export const tunerSynth = new TunerAudioSynth();
