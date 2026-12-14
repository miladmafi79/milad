/**
 * Pure TypeScript YIN Pitch Detection Algorithm (de Cheveigné & Kawahara, 2002)
 * Tuned specifically for bowed string instruments (Kamancheh) with 4096-sample frames.
 * Includes RMS noise gate, bowed-string 2nd-harmonic octave guard, and 4-frame moving average smoother.
 */

export interface YinDetectionResult {
  /** Detected fundamental frequency in Hz, or null if below noise gate / low confidence */
  frequency: number | null;
  /** Pitch clarity / confidence in [0, 1] */
  confidence: number;
  /** Frame RMS amplitude in [0, 1] */
  rms: number;
  /** Whether the frame passed the RMS noise gate */
  isAboveGate: boolean;
}

export interface YinOptions {
  /** Minimum detectable frequency in Hz (default 80 Hz) */
  minFreq?: number;
  /** Maximum detectable frequency in Hz (default 1200 Hz) */
  maxFreq?: number;
  /** Absolute CMNDF threshold (lower = stricter against harmonics, default 0.13) */
  threshold?: number;
  /** Minimum RMS amplitude required to pass the noise gate (default 0.012) */
  rmsThreshold?: number;
}

export const YIN_BUFFER_SIZE = 4096;

/** Compute Root Mean Square (RMS) amplitude of an audio frame */
export function computeRMS(buffer: Float32Array): number {
  let sumSquares = 0;
  for (let i = 0; i < buffer.length; i++) {
    const sample = buffer[i];
    sumSquares += sample * sample;
  }
  return Math.sqrt(sumSquares / buffer.length);
}

/**
 * Reusable YIN detector with pre-allocated scratch buffers so zero garbage is allocated
 * during 60fps requestAnimationFrame audio processing.
 */
export class YinPitchDetector {
  private readonly halfSize: number;
  private readonly difference: Float32Array;
  private readonly cmndf: Float32Array;

  constructor(bufferSize: number = YIN_BUFFER_SIZE) {
    this.halfSize = Math.floor(bufferSize / 2);
    this.difference = new Float32Array(this.halfSize);
    this.cmndf = new Float32Array(this.halfSize);
  }

  public detect(
    buffer: Float32Array,
    sampleRate: number,
    options: YinOptions = {}
  ): YinDetectionResult {
    const {
      minFreq = 80,
      maxFreq = 1200,
      threshold = 0.13,
      rmsThreshold = 0.012,
    } = options;

    const rms = computeRMS(buffer);
    if (rms < rmsThreshold) {
      return {
        frequency: null,
        confidence: 0,
        rms,
        isAboveGate: false,
      };
    }

    const halfSize = Math.min(this.halfSize, Math.floor(buffer.length / 2));
    const tauMin = Math.max(2, Math.floor(sampleRate / maxFreq));
    const tauMax = Math.min(halfSize - 2, Math.ceil(sampleRate / minFreq));

    if (tauMin >= tauMax) {
      return { frequency: null, confidence: 0, rms, isAboveGate: true };
    }

    const diff = this.difference;
    const cmndf = this.cmndf;

    // Step 1: Difference function d(tau)
    // Remove DC offset from buffer mean to avoid bias on cheap mobile microphones
    let mean = 0;
    for (let i = 0; i < buffer.length; i++) {
      mean += buffer[i];
    }
    mean /= buffer.length;

    diff[0] = 0;
    cmndf[0] = 1;
    let runningSum = 0;

    for (let tau = 1; tau <= tauMax + 1; tau++) {
      let sum = 0;
      for (let j = 0; j < halfSize; j++) {
        const delta = buffer[j] - mean - (buffer[j + tau] - mean);
        sum += delta * delta;
      }
      diff[tau] = sum;

      // Step 2: Cumulative mean normalized difference function d'(tau)
      runningSum += sum;
      cmndf[tau] = runningSum === 0 ? 1 : (sum * tau) / runningSum;
    }

    // Step 3: Absolute threshold — locate first dip below threshold within [tauMin, tauMax]
    let tauEstimate = -1;
    for (let tau = tauMin; tau <= tauMax; tau++) {
      if (cmndf[tau] < threshold) {
        while (tau + 1 <= tauMax && cmndf[tau + 1] < cmndf[tau]) {
          tau++;
        }
        tauEstimate = tau;
        break;
      }
    }

    // Fallback: if nothing dipped below strict threshold, accept global min only if still clean (< 0.22)
    if (tauEstimate === -1) {
      let minVal = Infinity;
      let minTau = -1;
      for (let tau = tauMin; tau <= tauMax; tau++) {
        if (cmndf[tau] < minVal) {
          minVal = cmndf[tau];
          minTau = tau;
        }
      }
      if (minVal < 0.22 && minTau > tauMin && minTau < tauMax) {
        tauEstimate = minTau;
      } else {
        return {
          frequency: null,
          confidence: Math.max(0, 1 - minVal),
          rms,
          isAboveGate: true,
        };
      }
    }

    // Bowed-string 2nd-harmonic octave guard:
    // Bowed strings (like Kamancheh) can radiate a strong 2nd harmonic (period T/2).
    // If double the period (2 * tau) is still inside [tauMin, tauMax] and has an even deeper
    // or comparable valley while tauEstimate is noticeably imperfect, prefer the true fundamental.
    const doubleTau = tauEstimate * 2;
    if (doubleTau <= tauMax - 1 && cmndf[tauEstimate] > 0.05) {
      // Search a tiny local neighborhood around 2 * tau for the exact valley
      let bestDoubleTau = doubleTau;
      let bestDoubleVal = cmndf[doubleTau];
      for (let k = -2; k <= 2; k++) {
        const candidate = doubleTau + k;
        if (candidate >= tauMin && candidate <= tauMax && cmndf[candidate] < bestDoubleVal) {
          bestDoubleVal = cmndf[candidate];
          bestDoubleTau = candidate;
        }
      }
      if (bestDoubleVal < cmndf[tauEstimate] * 0.72) {
        tauEstimate = bestDoubleTau;
      }
    }

    // Step 4: Parabolic interpolation for sub-sample frequency precision
    const s0 = cmndf[tauEstimate - 1];
    const s1 = cmndf[tauEstimate];
    const s2 = cmndf[tauEstimate + 1];
    const denominator = 2 * (2 * s1 - s2 - s0);
    let betterTau = tauEstimate;
    if (Math.abs(denominator) > 1e-10) {
      const shift = (s2 - s0) / denominator;
      if (Math.abs(shift) <= 1) {
        betterTau = tauEstimate + shift;
      }
    }

    const frequency = sampleRate / betterTau;
    const confidence = Math.max(0, Math.min(1, 1 - s1));

    if (!Number.isFinite(frequency) || frequency < minFreq || frequency > maxFreq) {
      return { frequency: null, confidence: 0, rms, isAboveGate: true };
    }

    return {
      frequency,
      confidence,
      rms,
      isAboveGate: true,
    };
  }
}

/**
 * 4-Frame Moving Average Filter for smoothing bow micro-vibrations.
 * Automatically resets on large pitch jumps (> 120 cents) so switching strings feels instant.
 */
export class FrequencyMovingAverage {
  private readonly windowSize: number;
  private readonly history: number[] = [];

  constructor(windowSize: number = 4) {
    this.windowSize = windowSize;
  }

  public push(frequency: number): number {
    if (this.history.length > 0) {
      const last = this.history[this.history.length - 1];
      const jumpCents = Math.abs(1200 * Math.log2(frequency / last));
      if (jumpCents > 120) {
        this.history.length = 0;
      }
    }

    this.history.push(frequency);
    if (this.history.length > this.windowSize) {
      this.history.shift();
    }

    let sum = 0;
    for (let i = 0; i < this.history.length; i++) {
      sum += this.history[i];
    }
    return sum / this.history.length;
  }

  public reset(): void {
    this.history.length = 0;
  }
}
