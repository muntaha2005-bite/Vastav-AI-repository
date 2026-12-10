import {
  formatDuration,
  type RgbTimePoint,
  type RppgSignalPoint,
  type VideoClientMetrics,
  type VideoSampledFrame,
} from '../types/reports';

export interface VideoExtractionResult {
  metrics: VideoClientMetrics;
  keyframes: VideoSampledFrame[];
}

/**
 * Fast single-pass browser video extractor.
 * Extracts ONE unified set of shared timestamped frames (5-6 evenly spaced moments)
 * and computes both the JPEG keyframes AND the RGB / skin-tone / brightness / motion /
 * green-channel optical metrics on those EXACT same frames so every analysis feature
 * inspects the same moments in seconds without slow multi-pass video seeking.
 */
export async function extractVideoFramesAndSignals(
  file: File | Blob,
  onProgress?: (percent: number, stage: string) => void
): Promise<VideoExtractionResult> {
  const objectUrl = URL.createObjectURL(file);
  const video = document.createElement('video');
  video.muted = true;
  video.playsInline = true;
  video.preload = 'metadata';
  video.src = objectUrl;

  try {
    onProgress?.(10, 'Reading video metadata...');
    await waitForVideoMetadata(video);

    let durationSec = video.duration;
    if (!Number.isFinite(durationSec) || durationSec <= 0) {
      await seekVideo(video, 1e6).catch(() => undefined);
      durationSec = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 0;
      await seekVideo(video, 0).catch(() => undefined);
    }
    if (!Number.isFinite(durationSec) || durationSec <= 0.1) {
      throw new Error('Could not determine a valid video duration. Ensure the video file is readable.');
    }

    const width = video.videoWidth || 640;
    const height = video.videoHeight || 360;

    // Single shared set of 5–6 evenly distributed frames for fast, synchronized analysis
    const sharedFrameCount = durationSec < 3 ? 4 : 6;
    const keyframes: VideoSampledFrame[] = [];
    const sharedFrameTimestamps: string[] = [];

    // Compact 384px JPEG canvas for fast upload & rapid Gemini vision processing
    const keyCanvas = document.createElement('canvas');
    const keyScale = Math.min(1, 384 / Math.max(width, height));
    keyCanvas.width = Math.max(128, Math.round(width * keyScale));
    keyCanvas.height = Math.max(96, Math.round(height * keyScale));
    const keyCtx = keyCanvas.getContext('2d', { willReadFrequently: true });
    if (!keyCtx) throw new Error('Canvas 2D context is unavailable.');

    // Lightweight 128px signal canvas sampled from the exact same seeked frame (0 extra seeks!)
    const sigCanvas = document.createElement('canvas');
    sigCanvas.width = 128;
    sigCanvas.height = Math.max(72, Math.round((height / width) * 128));
    const sigCtx = sigCanvas.getContext('2d', { willReadFrequently: true });
    if (!sigCtx) throw new Error('Signal canvas unavailable.');

    const rgbTimeSeries: RgbTimePoint[] = [];
    const skinGreenRaw: number[] = [];
    const sampleTimes: number[] = [];
    const brightnessValues: number[] = [];
    const motionDeltas: number[] = [];
    let skinCoverageSum = 0;
    let prevGray: Float32Array | null = null;

    const roiX0 = Math.floor(sigCanvas.width * 0.2);
    const roiX1 = Math.floor(sigCanvas.width * 0.8);
    const roiY0 = Math.floor(sigCanvas.height * 0.1);
    const roiY1 = Math.floor(sigCanvas.height * 0.85);

    for (let i = 0; i < sharedFrameCount; i++) {
      const frac = (i + 0.5) / sharedFrameCount;
      const t = Math.min(Math.max(0, durationSec - 0.04), frac * durationSec);
      const ts = formatDuration(t);

      await seekVideo(video, t);

      // 1) Encode shared keyframe
      keyCtx.drawImage(video, 0, 0, keyCanvas.width, keyCanvas.height);
      const dataUrl = keyCanvas.toDataURL('image/jpeg', 0.68);
      const base64Jpeg = dataUrl.split(',')[1] || '';

      keyframes.push({
        index: i,
        timeSec: Number(t.toFixed(2)),
        timestamp: ts,
        base64Jpeg,
      });
      sharedFrameTimestamps.push(ts);

      // 2) Measure RGB, skin-tone, brightness & motion delta from the EXACT same frame
      sigCtx.drawImage(video, 0, 0, sigCanvas.width, sigCanvas.height);
      const imgData = sigCtx.getImageData(0, 0, sigCanvas.width, sigCanvas.height).data;
      const totalPx = sigCanvas.width * sigCanvas.height;
      const gray = new Float32Array(totalPx);

      let frameR = 0;
      let frameG = 0;
      let frameB = 0;
      let frameBright = 0;
      let skinPx = 0;
      let skinR = 0;
      let skinG = 0;
      let skinB = 0;
      let roiPxTotal = 0;

      for (let y = 0; y < sigCanvas.height; y++) {
        for (let x = 0; x < sigCanvas.width; x++) {
          const p = y * sigCanvas.width + x;
          const idx = p * 4;
          const r = imgData[idx];
          const g = imgData[idx + 1];
          const b = imgData[idx + 2];
          const lum = 0.299 * r + 0.587 * g + 0.114 * b;
          gray[p] = lum;

          frameR += r;
          frameG += g;
          frameB += b;
          frameBright += lum;

          if (x >= roiX0 && x <= roiX1 && y >= roiY0 && y <= roiY1) {
            roiPxTotal++;
            const cb = 128 - 0.168736 * r - 0.331264 * g + 0.5 * b;
            const cr = 128 + 0.5 * r - 0.418688 * g - 0.081312 * b;
            if (lum > 45 && cb >= 77 && cb <= 127 && cr >= 133 && cr <= 173) {
              skinPx++;
              skinR += r;
              skinG += g;
              skinB += b;
            }
          }
        }
      }

      let motionDelta = 0;
      if (prevGray) {
        let diffSum = 0;
        for (let p = 0; p < totalPx; p++) {
          diffSum += Math.abs(gray[p] - prevGray[p]);
        }
        motionDelta = Number((diffSum / totalPx).toFixed(2));
      }
      prevGray = gray;

      const skinCoverage = roiPxTotal > 0 ? (skinPx / roiPxTotal) * 100 : 0;
      skinCoverageSum += skinCoverage;

      const meanR = skinPx >= 24 ? skinR / skinPx : frameR / totalPx;
      const meanG = skinPx >= 24 ? skinG / skinPx : frameG / totalPx;
      const meanB = skinPx >= 24 ? skinB / skinPx : frameB / totalPx;
      const meanBright = frameBright / totalPx;

      rgbTimeSeries.push({
        timeSec: Number(t.toFixed(2)),
        label: ts,
        r: Number(meanR.toFixed(1)),
        g: Number(meanG.toFixed(1)),
        b: Number(meanB.toFixed(1)),
        brightness: Number(meanBright.toFixed(1)),
        motionDelta,
      });

      skinGreenRaw.push(meanG);
      sampleTimes.push(t);
      brightnessValues.push(meanBright);
      if (i > 0) motionDeltas.push(motionDelta);

      onProgress?.(
        18 + Math.round(((i + 1) / sharedFrameCount) * 42),
        `Captured shared frame ${i + 1}/${sharedFrameCount} at ${ts}...`
      );
    }

    const meanSkinCoveragePercent = Number((skinCoverageSum / sharedFrameCount).toFixed(1));
    const meanBrightness =
      brightnessValues.reduce((a, b) => a + b, 0) / Math.max(1, brightnessValues.length);
    const brightnessVariation = Number(
      Math.sqrt(
        brightnessValues.reduce((acc, v) => acc + (v - meanBrightness) * (v - meanBrightness), 0) /
          Math.max(1, brightnessValues.length)
      ).toFixed(2)
    );

    const meanMotionDelta =
      motionDeltas.length > 0
        ? Number((motionDeltas.reduce((a, b) => a + b, 0) / motionDeltas.length).toFixed(2))
        : 0;
    const maxMotionDelta =
      motionDeltas.length > 0 ? Number(Math.max(...motionDeltas).toFixed(2)) : 0;

    const transitionThreshold = Math.max(22, meanMotionDelta * 2.5);
    const suddenTransitionCount = motionDeltas.filter((d) => d > transitionThreshold).length;

    const spanSec =
      sampleTimes.length >= 2 ? sampleTimes[sampleTimes.length - 1] - sampleTimes[0] : durationSec;
    const temporalSampleRateHz =
      spanSec > 0 ? Number((sharedFrameCount / spanSec).toFixed(2)) : 0;

    const meanG = skinGreenRaw.reduce((a, b) => a + b, 0) / Math.max(1, skinGreenRaw.length);
    const signalSeries: RppgSignalPoint[] = skinGreenRaw.map((val, i) => ({
      timeSec: Number((sampleTimes[i] ?? 0).toFixed(2)),
      label: sharedFrameTimestamps[i] ?? formatDuration(sampleTimes[i] ?? 0),
      greenRaw: Number(val.toFixed(2)),
      filteredSignal: Number((val - meanG).toFixed(3)),
    }));

    const rppgDisclaimer =
      'Optical skin-colour analysis inspects green-channel variations across shared keyframes only. It does NOT directly observe blood pumping or provide a medically validated pulse reading.';

    const metrics: VideoClientMetrics = {
      durationSec: Number(durationSec.toFixed(2)),
      width,
      height,
      estimatedFps: null,
      fpsMeasurementNote: `Fast single-pass mode analyzed ${sharedFrameCount} shared frames (${sharedFrameTimestamps.join(', ')}).`,
      fileSizeBytes: file.size,
      extractedKeyframeCount: keyframes.length,
      temporalSampleCount: sharedFrameCount,
      temporalSampleRateHz,
      sharedFrameTimestamps,
      meanSkinCoveragePercent,
      brightnessVariation,
      meanMotionDelta,
      maxMotionDelta,
      suddenTransitionCount,
      rgbTimeSeries,
      rppg: {
        supported: false,
        estimatedBpm: null,
        signalSnr: 0,
        dominantFrequencyHz: null,
        reason: `Fast shared-frame mode samples ${sharedFrameCount} synchronized frames (${temporalSampleRateHz} Hz) across the video for rapid analysis; high-frequency pulse-rate estimation requires continuous >= 15 fps sampling.`,
        disclaimer: rppgDisclaimer,
        signalSeries,
      },
    };

    return { metrics, keyframes };
  } finally {
    video.pause();
    video.removeAttribute('src');
    video.load();
    URL.revokeObjectURL(objectUrl);
  }
}

function waitForVideoMetadata(video: HTMLVideoElement): Promise<void> {
  return new Promise((resolve, reject) => {
    const timer = window.setTimeout(() => {
      reject(new Error('Timed out while loading video metadata.'));
    }, 10000);

    const onLoaded = () => {
      window.clearTimeout(timer);
      resolve();
    };
    const onError = () => {
      window.clearTimeout(timer);
      reject(new Error('Unsupported or unreadable video format in this browser.'));
    };

    if (video.readyState >= 1) {
      window.clearTimeout(timer);
      resolve();
      return;
    }

    video.addEventListener('loadedmetadata', onLoaded, { once: true });
    video.addEventListener('error', onError, { once: true });
  });
}

function seekVideo(video: HTMLVideoElement, timeSec: number): Promise<void> {
  return new Promise((resolve, reject) => {
    if (Math.abs(video.currentTime - timeSec) < 0.01 && video.readyState >= 2) {
      resolve();
      return;
    }
    const timer = window.setTimeout(() => {
      video.removeEventListener('seeked', onSeeked);
      resolve();
    }, 2000);

    const onSeeked = () => {
      window.clearTimeout(timer);
      resolve();
    };
    const onError = () => {
      window.clearTimeout(timer);
      reject(new Error('Failed to seek video frame.'));
    };

    video.addEventListener('seeked', onSeeked, { once: true });
    video.addEventListener('error', onError, { once: true });
    video.currentTime = timeSec;
  });
}
