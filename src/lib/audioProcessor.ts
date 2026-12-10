import { formatDuration, type AudioAmplitudePoint, type AudioClientMetrics } from '../types/reports';

/**
 * Decodes an uploaded or recorded audio file via the Web Audio API and computes real
 * acoustic metrics: duration, sample rate, channels, waveform peaks, amplitude over time,
 * pause/silence segmentation, noise floor / SNR, clipping ratio, zero-crossing rate,
 * and autocorrelation fundamental pitch (F0 in Hz) across voiced frames.
 */
export async function extractAudioMetrics(file: File | Blob, fileSizeBytes?: number): Promise<AudioClientMetrics> {
  const arrayBuffer = await file.arrayBuffer();
  const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) {
    throw new Error('Web Audio API is not supported in this browser.');
  }

  const audioCtx = new AudioCtx();
  try {
    const audioBuffer = await audioCtx.decodeAudioData(arrayBuffer.slice(0));
    const sampleRate = audioBuffer.sampleRate;
    const channels = audioBuffer.numberOfChannels;
    const durationSec = audioBuffer.duration;
    const length = audioBuffer.length;

    if (!length || !Number.isFinite(durationSec) || durationSec <= 0) {
      throw new Error('Decoded audio stream is empty.');
    }

    // Mix down to mono float buffer
    const mono = new Float32Array(length);
    for (let ch = 0; ch < channels; ch++) {
      const chData = audioBuffer.getChannelData(ch);
      for (let i = 0; i < length; i++) {
        mono[i] += chData[i] / channels;
      }
    }

    // Global RMS, peak, clipping, zero-crossing rate
    let sumSq = 0;
    let peak = 0;
    let clippedSamples = 0;
    let zeroCrossings = 0;
    for (let i = 0; i < length; i++) {
      const s = mono[i];
      const abs = Math.abs(s);
      sumSq += s * s;
      if (abs > peak) peak = abs;
      if (abs >= 0.99) clippedSamples++;
      if (i > 0 && ((mono[i - 1] >= 0 && s < 0) || (mono[i - 1] < 0 && s >= 0))) {
        zeroCrossings++;
      }
    }
    const globalRms = Math.sqrt(sumSq / length);
    const meanRmsDb = linearToDb(globalRms);
    const peakDb = linearToDb(peak);
    const clippingRatio = Number(((clippedSamples / length) * 100).toFixed(2));
    const zeroCrossingRate = Number((zeroCrossings / durationSec).toFixed(1));

    // Waveform peaks (96 bins) for visual waveform renderer
    const peakBins = 96;
    const samplesPerBin = Math.max(1, Math.floor(length / peakBins));
    const waveformPeaks: number[] = [];
    for (let b = 0; b < peakBins; b++) {
      const start = b * samplesPerBin;
      const end = Math.min(length, start + samplesPerBin);
      let binMax = 0;
      for (let i = start; i < end; i++) {
        const a = Math.abs(mono[i]);
        if (a > binMax) binMax = a;
      }
      waveformPeaks.push(Number(binMax.toFixed(3)));
    }

    // Short-time frame energy (50ms windows) for pause detection, SNR & noise floor
    const frameSize = Math.max(256, Math.floor(sampleRate * 0.05));
    const frameCount = Math.max(1, Math.floor(length / frameSize));
    const frameRmsDb: number[] = [];
    const frameRmsLinear: number[] = [];

    for (let f = 0; f < frameCount; f++) {
      const start = f * frameSize;
      const end = Math.min(length, start + frameSize);
      let fSumSq = 0;
      for (let i = start; i < end; i++) {
        fSumSq += mono[i] * mono[i];
      }
      const rms = Math.sqrt(fSumSq / Math.max(1, end - start));
      frameRmsLinear.push(rms);
      frameRmsDb.push(linearToDb(rms));
    }

    // Sort frame dB values to estimate noise floor (15th percentile) & active signal (85th percentile)
    const sortedDb = [...frameRmsDb].sort((a, b) => a - b);
    const p15 = sortedDb[Math.floor(sortedDb.length * 0.15)] ?? -60;
    const p85 = sortedDb[Math.floor(sortedDb.length * 0.85)] ?? meanRmsDb;
    const estimatedNoiseFloorDb = Number(p15.toFixed(1));
    const estimatedSnrDb = Number(Math.max(0, p85 - p15).toFixed(1));
    const dynamicRangeDb = Number(Math.max(0, peakDb - estimatedNoiseFloorDb).toFixed(1));

    // Pause / silence segmentation: frames below dynamic threshold for >= 250ms (5 frames)
    const silenceThresholdDb = Math.max(-48, Math.min(p85 - 16, p15 + 6));
    let pauseCount = 0;
    let totalPauseFrames = 0;
    let currentSilentRun = 0;
    let speechStarted = false;

    for (let f = 0; f < frameRmsDb.length; f++) {
      const isSilent = frameRmsDb[f] <= silenceThresholdDb;
      if (!isSilent) {
        if (speechStarted && currentSilentRun >= 5) {
          pauseCount++;
          totalPauseFrames += currentSilentRun;
        }
        speechStarted = true;
        currentSilentRun = 0;
      } else if (speechStarted) {
        currentSilentRun++;
      }
    }

    const frameDurationSec = frameSize / sampleRate;
    const totalPauseDurationSec = Number((totalPauseFrames * frameDurationSec).toFixed(2));
    const averagePauseDurationSec =
      pauseCount > 0 ? Number((totalPauseDurationSec / pauseCount).toFixed(2)) : 0;
    const activeFrames = frameRmsDb.filter((db) => db > silenceThresholdDb).length;
    const activeSpeechDurationSec = Number((activeFrames * frameDurationSec).toFixed(2));

    // Downsampled amplitude curve (up to 60 points) for Recharts LineChart
    const targetPoints = Math.min(60, frameCount);
    const amplitudeSeries: AudioAmplitudePoint[] = [];
    for (let i = 0; i < targetPoints; i++) {
      const startIdx = Math.floor((i * frameCount) / targetPoints);
      const endIdx = Math.max(startIdx + 1, Math.floor(((i + 1) * frameCount) / targetPoints));
      let avgLin = 0;
      let avgDb = 0;
      for (let j = startIdx; j < endIdx && j < frameCount; j++) {
        avgLin += frameRmsLinear[j];
        avgDb += frameRmsDb[j];
      }
      const count = Math.max(1, endIdx - startIdx);
      const timeSec = Number((((startIdx + endIdx) / 2) * frameDurationSec).toFixed(2));
      amplitudeSeries.push({
        timeSec,
        label: formatDuration(timeSec),
        rms: Number(Math.min(100, (avgLin / count) * 260).toFixed(1)),
        db: Number((avgDb / count).toFixed(1)),
      });
    }

    // Autocorrelation pitch estimation (F0: 70Hz - 420Hz human voice range) over up to 80 voiced frames
    const pitchSamples: number[] = [];
    const pitchWin = Math.min(2048, Math.max(512, Math.floor(sampleRate * 0.04)));
    const minLag = Math.max(20, Math.floor(sampleRate / 420));
    const maxLag = Math.min(pitchWin - 2, Math.floor(sampleRate / 70));
    const pitchStep = Math.max(pitchWin, Math.floor(length / 80));

    for (let offset = 0; offset + pitchWin < length; offset += pitchStep) {
      let winEnergy = 0;
      for (let i = 0; i < pitchWin; i++) {
        const v = mono[offset + i];
        winEnergy += v * v;
      }
      const winRms = Math.sqrt(winEnergy / pitchWin);
      if (linearToDb(winRms) <= silenceThresholdDb + 3) continue;

      let bestLag = -1;
      let bestCorr = 0;
      for (let lag = minLag; lag <= maxLag; lag++) {
        let corr = 0;
        let normA = 0;
        let normB = 0;
        const n = pitchWin - lag;
        for (let i = 0; i < n; i += 2) {
          const a = mono[offset + i];
          const b = mono[offset + i + lag];
          corr += a * b;
          normA += a * a;
          normB += b * b;
        }
        const denom = Math.sqrt(normA * normB);
        const normalized = denom > 1e-6 ? corr / denom : 0;
        if (normalized > bestCorr) {
          bestCorr = normalized;
          bestLag = lag;
        }
      }

      if (bestLag > 0 && bestCorr >= 0.55) {
        const hz = sampleRate / bestLag;
        if (hz >= 70 && hz <= 420) {
          pitchSamples.push(hz);
        }
      }
    }

    let estimatedPitchHzMean: number | null = null;
    let estimatedPitchHzMin: number | null = null;
    let estimatedPitchHzMax: number | null = null;
    let pitchVariationHz: number | null = null;

    if (pitchSamples.length >= 3) {
      pitchSamples.sort((a, b) => a - b);
      // Trim 10% extreme outliers for robust speech F0 statistics
      const trim = Math.floor(pitchSamples.length * 0.1);
      const trimmed = pitchSamples.slice(trim, Math.max(trim + 1, pitchSamples.length - trim));
      const mean = trimmed.reduce((a, b) => a + b, 0) / trimmed.length;
      const variance = trimmed.reduce((acc, v) => acc + (v - mean) * (v - mean), 0) / trimmed.length;
      estimatedPitchHzMean = Number(mean.toFixed(1));
      estimatedPitchHzMin = Number(trimmed[0].toFixed(1));
      estimatedPitchHzMax = Number(trimmed[trimmed.length - 1].toFixed(1));
      pitchVariationHz = Number(Math.sqrt(variance).toFixed(1));
    }

    // Audio quality rating based on sample rate, SNR, and clipping
    let qPoints = 0;
    if (sampleRate >= 44100) qPoints += 30;
    else if (sampleRate >= 22050) qPoints += 20;
    else qPoints += 10;

    if (estimatedSnrDb >= 28) qPoints += 40;
    else if (estimatedSnrDb >= 18) qPoints += 28;
    else if (estimatedSnrDb >= 10) qPoints += 16;
    else qPoints += 6;

    if (clippingRatio < 0.2) qPoints += 30;
    else if (clippingRatio < 1.5) qPoints += 18;
    else qPoints += 5;

    const audioQualityGrade: AudioClientMetrics['audioQualityGrade'] =
      qPoints >= 88
        ? 'Studio'
        : qPoints >= 68
        ? 'Good'
        : qPoints >= 45
        ? 'Fair'
        : 'Poor';

    return {
      durationSec: Number(durationSec.toFixed(2)),
      sampleRate,
      channels,
      fileSizeBytes: fileSizeBytes ?? file.size,
      meanRmsDb: Number(meanRmsDb.toFixed(1)),
      peakDb: Number(peakDb.toFixed(1)),
      dynamicRangeDb,
      estimatedNoiseFloorDb,
      estimatedSnrDb,
      clippingRatio,
      pauseCount,
      totalPauseDurationSec,
      averagePauseDurationSec,
      activeSpeechDurationSec,
      estimatedPitchHzMean,
      estimatedPitchHzMin,
      estimatedPitchHzMax,
      pitchVariationHz,
      zeroCrossingRate,
      audioQualityGrade,
      waveformPeaks,
      amplitudeSeries,
    };
  } finally {
    await audioCtx.close().catch(() => undefined);
  }
}

function linearToDb(value: number): number {
  if (value <= 1e-5) return -60;
  return Math.max(-60, Math.min(0, 20 * Math.log10(value)));
}
