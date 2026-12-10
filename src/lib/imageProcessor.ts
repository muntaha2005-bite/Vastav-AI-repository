import type { ImageClientMetrics } from '../types/reports';

/**
 * Computes real pixel-level image quality, brightness, contrast, Laplacian sharpness,
 * YCbCr skin-colour distribution, spatial colour variance, and 8x8 JPEG blockiness
 * metrics using an offscreen HTML5 Canvas.
 */
export async function extractImageMetrics(file: File): Promise<{
  metrics: ImageClientMetrics;
  normalizedBase64: string;
  normalizedMimeType: 'image/jpeg' | 'image/png' | 'image/webp';
}> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await loadImageElement(objectUrl);
    const origWidth = img.naturalWidth || img.width;
    const origHeight = img.naturalHeight || img.height;

    if (!origWidth || !origHeight) {
      throw new Error('Unable to read image dimensions. Ensure the file is a valid image.');
    }

    // Downsample analysis canvas to max 512px on longest side for fast, deterministic DSP
    const maxAnalysisDim = 512;
    const scale = Math.min(1, maxAnalysisDim / Math.max(origWidth, origHeight));
    const width = Math.max(16, Math.round(origWidth * scale));
    const height = Math.max(16, Math.round(origHeight * scale));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) {
      throw new Error('Canvas 2D context is unavailable in this browser.');
    }

    ctx.drawImage(img, 0, 0, width, height);
    const { data } = ctx.getImageData(0, 0, width, height);
    const totalPixels = width * height;

    const gray = new Float32Array(totalPixels);
    let sumR = 0;
    let sumG = 0;
    let sumB = 0;
    let sumGray = 0;

    let skinCount = 0;
    let skinR = 0;
    let skinG = 0;
    let skinB = 0;
    let skinLumSum = 0;
    let skinLumSqSum = 0;

    for (let i = 0, p = 0; i < data.length; i += 4, p++) {
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;
      gray[p] = lum;

      sumR += r;
      sumG += g;
      sumB += b;
      sumGray += lum;

      // Standard YCbCr skin-tone chrominance range (Chai & Ngan)
      const cb = 128 - 0.168736 * r - 0.331264 * g + 0.5 * b;
      const cr = 128 + 0.5 * r - 0.418688 * g - 0.081312 * b;
      if (lum > 45 && cb >= 77 && cb <= 127 && cr >= 133 && cr <= 173) {
        skinCount++;
        skinR += r;
        skinG += g;
        skinB += b;
        skinLumSum += lum;
        skinLumSqSum += lum * lum;
      }
    }

    const meanBrightness = sumGray / totalPixels;
    const meanR = sumR / totalPixels;
    const meanG = sumG / totalPixels;
    const meanB = sumB / totalPixels;

    // RMS Contrast
    let varSum = 0;
    for (let p = 0; p < totalPixels; p++) {
      const diff = gray[p] - meanBrightness;
      varSum += diff * diff;
    }
    const rmsContrast = Math.sqrt(varSum / totalPixels);

    // Laplacian variance for sharpness
    let lapSum = 0;
    let lapSqSum = 0;
    let lapCount = 0;
    for (let y = 1; y < height - 1; y++) {
      const row = y * width;
      for (let x = 1; x < width - 1; x++) {
        const idx = row + x;
        const lap =
          -4 * gray[idx] +
          gray[idx - 1] +
          gray[idx + 1] +
          gray[idx - width] +
          gray[idx + width];
        lapSum += lap;
        lapSqSum += lap * lap;
        lapCount++;
      }
    }
    const lapMean = lapCount > 0 ? lapSum / lapCount : 0;
    const lapVariance = lapCount > 0 ? Math.max(0, lapSqSum / lapCount - lapMean * lapMean) : 0;
    // Log-compressed 0-100 sharpness score (typical sharp photos sit around 55-95)
    const sharpnessScore = Math.min(100, Math.max(0, Math.round((Math.log10(lapVariance + 1) / 3.2) * 100)));

    // 8x8 block-boundary gradient ratio to estimate JPEG compression blockiness
    let boundaryDiff = 0;
    let boundaryCount = 0;
    let interiorDiff = 0;
    let interiorCount = 0;
    for (let y = 0; y < height; y++) {
      const row = y * width;
      for (let x = 1; x < width; x++) {
        const diff = Math.abs(gray[row + x] - gray[row + x - 1]);
        if (x % 8 === 0) {
          boundaryDiff += diff;
          boundaryCount++;
        } else {
          interiorDiff += diff;
          interiorCount++;
        }
      }
    }
    const meanBoundary = boundaryCount > 0 ? boundaryDiff / boundaryCount : 0;
    const meanInterior = interiorCount > 0 ? interiorDiff / interiorCount : 1;
    const blockRatio = meanInterior > 0.5 ? meanBoundary / meanInterior : 1;
    const blockinessIndex = Math.min(100, Math.max(0, Math.round((blockRatio - 0.9) * 140)));

    const skinPixelRatio = Number(((skinCount / totalPixels) * 100).toFixed(1));
    const skinMeanR = skinCount > 0 ? Math.round(skinR / skinCount) : 0;
    const skinMeanG = skinCount > 0 ? Math.round(skinG / skinCount) : 0;
    const skinMeanB = skinCount > 0 ? Math.round(skinB / skinCount) : 0;
    const skinLumMean = skinCount > 0 ? skinLumSum / skinCount : 0;
    const skinColorVariance =
      skinCount > 10
        ? Number(Math.sqrt(Math.max(0, skinLumSqSum / skinCount - skinLumMean * skinLumMean)).toFixed(1))
        : 0;

    // Quality grade from measured resolution, sharpness, exposure & contrast
    let qualityPoints = 0;
    if (origWidth >= 1000 || origHeight >= 1000) qualityPoints += 30;
    else if (origWidth >= 500 || origHeight >= 500) qualityPoints += 20;
    else qualityPoints += 8;

    if (sharpnessScore >= 65) qualityPoints += 30;
    else if (sharpnessScore >= 40) qualityPoints += 20;
    else qualityPoints += 8;

    if (meanBrightness >= 55 && meanBrightness <= 215) qualityPoints += 20;
    else qualityPoints += 8;

    if (rmsContrast >= 32) qualityPoints += 20;
    else if (rmsContrast >= 18) qualityPoints += 12;
    else qualityPoints += 5;

    const qualityGrade: ImageClientMetrics['qualityGrade'] =
      qualityPoints >= 85
        ? 'High'
        : qualityPoints >= 65
        ? 'Good'
        : qualityPoints >= 45
        ? 'Fair'
        : 'Poor';

    const gcdVal = gcd(origWidth, origHeight);
    const aspectRatio = `${Math.round(origWidth / gcdVal)}:${Math.round(origHeight / gcdVal)}`;

    // Prepare upload-ready image (cap at 1600px JPEG/original to keep API payloads crisp and fast)
    const { base64, mimeType } = await prepareImageForUpload(img, file, origWidth, origHeight);

    const metrics: ImageClientMetrics = {
      width: origWidth,
      height: origHeight,
      aspectRatio,
      fileSizeBytes: file.size,
      meanBrightness: Number(meanBrightness.toFixed(1)),
      rmsContrast: Number(rmsContrast.toFixed(1)),
      sharpnessScore,
      meanR: Math.round(meanR),
      meanG: Math.round(meanG),
      meanB: Math.round(meanB),
      skinPixelRatio,
      skinMeanR,
      skinMeanG,
      skinMeanB,
      skinColorVariance,
      blockinessIndex,
      qualityGrade,
      channelProfile: [
        { channel: 'Red', globalMean: Math.round(meanR), skinMean: skinMeanR },
        { channel: 'Green', globalMean: Math.round(meanG), skinMean: skinMeanG },
        { channel: 'Blue', globalMean: Math.round(meanB), skinMean: skinMeanB },
      ],
    };

    return {
      metrics,
      normalizedBase64: base64,
      normalizedMimeType: mimeType,
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Failed to decode image file.'));
    img.src = src;
  });
}

async function prepareImageForUpload(
  img: HTMLImageElement,
  file: File,
  origWidth: number,
  origHeight: number
): Promise<{ base64: string; mimeType: 'image/jpeg' | 'image/png' | 'image/webp' }> {
  const maxUploadDim = 1600;
  const needsResize = origWidth > maxUploadDim || origHeight > maxUploadDim || file.size > 6 * 1024 * 1024;
  const supportedMime =
    file.type === 'image/png' || file.type === 'image/webp' || file.type === 'image/jpeg'
      ? file.type
      : 'image/jpeg';

  if (!needsResize && file.type) {
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(new Error('Failed to read image file.'));
      reader.readAsDataURL(file);
    });
    const base64 = dataUrl.split(',')[1];
    if (base64) {
      return { base64, mimeType: supportedMime };
    }
  }

  const scale = Math.min(1, maxUploadDim / Math.max(origWidth, origHeight));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(origWidth * scale));
  canvas.height = Math.max(1, Math.round(origHeight * scale));
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Unable to prepare image for upload.');
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  const dataUrl = canvas.toDataURL('image/jpeg', 0.9);
  return { base64: dataUrl.split(',')[1] || '', mimeType: 'image/jpeg' };
}

function gcd(a: number, b: number): number {
  let x = Math.abs(a);
  let y = Math.abs(b);
  while (y !== 0) {
    const t = y;
    y = x % y;
    x = t;
  }
  return x || 1;
}
