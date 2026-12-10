import type {
  AudioAnalysisReport,
  AudioClientMetrics,
  ImageAnalysisReport,
  ImageClientMetrics,
  VideoAnalysisReport,
  VideoClientMetrics,
  VideoSampledFrame,
} from '../types/reports';

export interface ForensicAnalysisResponse {
  score: number;
  verdict: 'SECURE' | 'SUSPICIOUS' | 'MANIPULATED';
  confidence: number;
  findings: string[];
  simpleExplanation: string;
  riskLevel: 'Low' | 'Medium' | 'High' | 'Critical';
}

export async function analyzeMedia(file: File, mimeType: string): Promise<ForensicAnalysisResponse> {
  const base64Data = await blobToBase64(file);
  return postJson<ForensicAnalysisResponse>(
    '/api/analyze',
    { data: base64Data, mimeType },
    65_000
  );
}

export function generateReportId(prefix: 'IMG' | 'AUD' | 'VID'): string {
  const ts = Date.now().toString(36).toUpperCase();
  const rand = Math.random().toString(36).slice(2, 6).toUpperCase();
  return `${prefix}-${ts}-${rand}`;
}

export async function analyzeImageReport(params: {
  userId: string;
  fileName: string;
  fileType: string;
  normalizedBase64: string;
  normalizedMimeType: 'image/jpeg' | 'image/png' | 'image/webp';
  metrics: ImageClientMetrics;
}): Promise<ImageAnalysisReport> {
  const ai = await postJson<{
    verdict: 'SECURE' | 'SUSPICIOUS' | 'MANIPULATED';
    integrityScore: number;
    confidenceScore: number;
    confidenceExplanation: string;
    riskLevel: 'Low' | 'Medium' | 'High' | 'Critical';
    facesDetected: boolean;
    estimatedFaceCount: number;
    faceDetectionSummary: string;
    facialExpressionObservations: string[];
    visibleFacialMovements: string;
    facialExpressionSummary: string;
    skinColorDistribution: string;
    lightingAndTexture: string;
    imageQualityNotes: string;
    detectedAnomalies: string[];
    classificationBreakdown: Array<{ label: string; value: number }>;
    limitations: string[];
    finalSummary: string;
  }>(
    '/api/analyze/image',
    {
      data: params.normalizedBase64,
      mimeType: params.normalizedMimeType,
      fileName: params.fileName,
      metrics: params.metrics,
    },
    70_000
  );

  return {
    reportId: generateReportId('IMG'),
    userId: params.userId,
    analysisType: 'image',
    fileName: params.fileName,
    fileType: params.fileType || params.normalizedMimeType,
    fileSizeBytes: params.metrics.fileSizeBytes,
    createdAt: new Date().toISOString(),
    verdict: ai.verdict,
    integrityScore: ai.integrityScore,
    confidenceScore: ai.confidenceScore,
    confidenceExplanation: ai.confidenceExplanation,
    riskLevel: ai.riskLevel,
    classificationBreakdown: ai.classificationBreakdown,
    limitations: ai.limitations,
    finalSummary: ai.finalSummary,
    imageInfo: {
      width: params.metrics.width,
      height: params.metrics.height,
      aspectRatio: params.metrics.aspectRatio,
      format: params.fileType || params.normalizedMimeType,
      fileSizeBytes: params.metrics.fileSizeBytes,
    },
    faceDetection: {
      facesDetected: Boolean(ai.facesDetected),
      estimatedFaceCount: Math.max(0, Math.round(Number(ai.estimatedFaceCount) || 0)),
      summary: ai.faceDetectionSummary,
    },
    facialExpressions: {
      observations: Array.isArray(ai.facialExpressionObservations)
        ? ai.facialExpressionObservations
        : [],
      visibleMovements: ai.visibleFacialMovements,
      summary: ai.facialExpressionSummary,
    },
    visualFeatureAnalysis: {
      skinColorDistribution: ai.skinColorDistribution,
      lightingAndTexture: ai.lightingAndTexture,
      skinPixelRatio: params.metrics.skinPixelRatio,
      skinColorVariance: params.metrics.skinColorVariance,
      channelProfile: params.metrics.channelProfile,
    },
    imageQualityAssessment: {
      grade: params.metrics.qualityGrade,
      brightness: params.metrics.meanBrightness,
      contrast: params.metrics.rmsContrast,
      sharpness: params.metrics.sharpnessScore,
      blockinessIndex: params.metrics.blockinessIndex,
      notes: ai.imageQualityNotes,
    },
    detectedAnomalies: Array.isArray(ai.detectedAnomalies) ? ai.detectedAnomalies : [],
  };
}

export async function analyzeAudioReport(params: {
  userId: string;
  file: File | Blob;
  fileName: string;
  fileType: string;
  metrics: AudioClientMetrics;
}): Promise<AudioAnalysisReport> {
  const base64Data = await blobToBase64(params.file);
  const mimeType = params.fileType || params.file.type || 'audio/webm';

  const ai = await postJson<{
    verdict: 'SECURE' | 'SUSPICIOUS' | 'MANIPULATED';
    integrityScore: number;
    confidenceScore: number;
    confidenceExplanation: string;
    riskLevel: 'Low' | 'Medium' | 'High' | 'Critical';
    transcribedSpeech: {
      available: boolean;
      text: string;
      wordCount: number;
      languageHint: string;
      note?: string;
    };
    estimatedWpm: number | null;
    pitchAndFrequencyObservations: string;
    speakingRateAssessment: string;
    pausesAndSpeechPatternsObservations: string;
    backgroundNoiseLevel: 'Low' | 'Moderate' | 'High';
    backgroundNoiseObservations: string;
    audioQualityNotes: string;
    syntheticIndicatorsDetected: boolean;
    syntheticIndicators: string[];
    syntheticEvidence: string;
    classificationBreakdown: Array<{ label: string; value: number }>;
    limitations: string[];
    finalSummary: string;
  }>(
    '/api/analyze/audio',
    {
      data: base64Data,
      mimeType,
      fileName: params.fileName,
      metrics: params.metrics,
    },
    95_000
  );

  return {
    reportId: generateReportId('AUD'),
    userId: params.userId,
    analysisType: 'audio',
    fileName: params.fileName,
    fileType: mimeType,
    fileSizeBytes: params.metrics.fileSizeBytes,
    createdAt: new Date().toISOString(),
    verdict: ai.verdict,
    integrityScore: ai.integrityScore,
    confidenceScore: ai.confidenceScore,
    confidenceExplanation: ai.confidenceExplanation,
    riskLevel: ai.riskLevel,
    classificationBreakdown: ai.classificationBreakdown,
    limitations: ai.limitations,
    finalSummary: ai.finalSummary,
    audioDetails: {
      format: mimeType,
      durationSec: params.metrics.durationSec,
      sampleRate: params.metrics.sampleRate,
      channels: params.metrics.channels,
      fileSizeBytes: params.metrics.fileSizeBytes,
    },
    transcribedSpeech: ai.transcribedSpeech,
    pitchAndFrequency: {
      estimatedMeanHz: params.metrics.estimatedPitchHzMean,
      estimatedMinHz: params.metrics.estimatedPitchHzMin,
      estimatedMaxHz: params.metrics.estimatedPitchHzMax,
      pitchVariationHz: params.metrics.pitchVariationHz,
      observations: ai.pitchAndFrequencyObservations,
    },
    speakingRate: {
      estimatedWpm: ai.estimatedWpm,
      assessment: ai.speakingRateAssessment,
    },
    pausesAndSpeechPatterns: {
      pauseCount: params.metrics.pauseCount,
      totalPauseDurationSec: params.metrics.totalPauseDurationSec,
      averagePauseDurationSec: params.metrics.averagePauseDurationSec,
      activeSpeechDurationSec: params.metrics.activeSpeechDurationSec,
      observations: ai.pausesAndSpeechPatternsObservations,
    },
    backgroundNoiseAssessment: {
      estimatedNoiseFloorDb: params.metrics.estimatedNoiseFloorDb,
      estimatedSnrDb: params.metrics.estimatedSnrDb,
      level: ai.backgroundNoiseLevel,
      observations: ai.backgroundNoiseObservations,
    },
    audioQuality: {
      grade: params.metrics.audioQualityGrade,
      meanVolumeDb: params.metrics.meanRmsDb,
      peakDb: params.metrics.peakDb,
      dynamicRangeDb: params.metrics.dynamicRangeDb,
      clippingRatio: params.metrics.clippingRatio,
      notes: ai.audioQualityNotes,
    },
    syntheticAudioIndicators: {
      detected: Boolean(ai.syntheticIndicatorsDetected),
      indicators: Array.isArray(ai.syntheticIndicators) ? ai.syntheticIndicators : [],
      evidence: ai.syntheticEvidence,
    },
    amplitudeSeries: params.metrics.amplitudeSeries,
  };
}

export async function analyzeVideoReport(params: {
  userId: string;
  fileName: string;
  fileType: string;
  keyframes: VideoSampledFrame[];
  metrics: VideoClientMetrics;
}): Promise<VideoAnalysisReport> {
  const ai = await postJson<{
    verdict: 'SECURE' | 'SUSPICIOUS' | 'MANIPULATED';
    integrityScore: number;
    confidenceScore: number;
    confidenceExplanation: string;
    riskLevel: 'Low' | 'Medium' | 'High' | 'Critical';
    facesDetected: boolean;
    estimatedFaceCount: number;
    faceConsistencyAcrossFrames: string;
    facialExpressionPoints: string[];
    eyeMovementPoints: string[];
    skinColorSignalPoints: string[];
    temporalMotionPoints: string[];
    deepfakeIndicatorPoints: string[];
    detectedDeepfakeIndicators: string[];
    frameLevelFindings: VideoAnalysisReport['frameLevelFindings'];
    classificationBreakdown: Array<{ label: string; value: number }>;
    limitations: string[];
    finalSummary: string;
  }>(
    '/api/analyze/video',
    {
      keyframes: params.keyframes,
      fileName: params.fileName,
      mimeType: params.fileType || 'video/mp4',
      metrics: params.metrics,
    },
    75_000
  );

  const exprPts = Array.isArray(ai.facialExpressionPoints) ? ai.facialExpressionPoints.slice(0, 4) : [];
  const eyePts = Array.isArray(ai.eyeMovementPoints) ? ai.eyeMovementPoints.slice(0, 4) : [];
  const skinPts = Array.isArray(ai.skinColorSignalPoints) ? ai.skinColorSignalPoints.slice(0, 4) : [];
  const motionPts = Array.isArray(ai.temporalMotionPoints) ? ai.temporalMotionPoints.slice(0, 4) : [];
  const deepfakePts = Array.isArray(ai.deepfakeIndicatorPoints)
    ? ai.deepfakeIndicatorPoints.slice(0, 4)
    : [];

  return {
    reportId: generateReportId('VID'),
    userId: params.userId,
    analysisType: 'video',
    fileName: params.fileName,
    fileType: params.fileType || 'video/mp4',
    fileSizeBytes: params.metrics.fileSizeBytes,
    createdAt: new Date().toISOString(),
    verdict: ai.verdict,
    integrityScore: ai.integrityScore,
    confidenceScore: ai.confidenceScore,
    confidenceExplanation: ai.confidenceExplanation,
    riskLevel: ai.riskLevel,
    classificationBreakdown: ai.classificationBreakdown,
    limitations: Array.isArray(ai.limitations) ? ai.limitations : [],
    finalSummary: ai.finalSummary,
    sharedFrameTimestamps: params.metrics.sharedFrameTimestamps,
    featureBulletPoints: {
      facialExpression: exprPts,
      eyeMovement: eyePts,
      skinColorSignal: skinPts,
      temporalMotion: motionPts,
      deepfakeIndicators: deepfakePts,
    },
    videoFileDetails: {
      format: params.fileType || 'video/mp4',
      durationSec: params.metrics.durationSec,
      width: params.metrics.width,
      height: params.metrics.height,
      estimatedFps: params.metrics.estimatedFps,
      fpsNote: params.metrics.fpsMeasurementNote,
      fileSizeBytes: params.metrics.fileSizeBytes,
      keyframesAnalyzed: params.keyframes.length,
      temporalSamplesAnalyzed: params.metrics.temporalSampleCount,
    },
    faceDetectionResult: {
      facesDetected: Boolean(ai.facesDetected),
      estimatedFaceCount: Math.max(0, Math.round(Number(ai.estimatedFaceCount) || 0)),
      consistencyAcrossFrames: ai.faceConsistencyAcrossFrames,
    },
    facialExpressionAnalysis: {
      eyebrowMovement: exprPts[0] || 'Evaluated across shared frames.',
      eyeOpeningClosing: exprPts[1] || 'Evaluated across shared frames.',
      blinkingFrequency: exprPts[1] || 'Evaluated across shared frames.',
      mouthAndLipMovement: exprPts[2] || 'Evaluated across shared frames.',
      lipSyncObservation: exprPts[2] || 'Evaluated across shared frames.',
      smilingFrowning: exprPts[0] || 'Evaluated across shared frames.',
      headMovement: exprPts[3] || exprPts[0] || 'Evaluated across shared frames.',
      facialMuscleNotes: exprPts.join(' '),
      summary: exprPts.join(' '),
    },
    eyeMovementAnalysis: {
      eyePositionAndGaze: eyePts[0] || 'Evaluated across shared frames.',
      interFrameMovement: eyePts[1] || 'Evaluated across shared frames.',
      blinkingFrequency: eyePts[2] || 'Evaluated across shared frames.',
      eyeClosureDuration: eyePts[2] || 'Evaluated across shared frames.',
      gazeStability: eyePts[0] || 'Evaluated across shared frames.',
      eyeRegionInconsistencies: eyePts[3] || eyePts[1] || 'No major eye-region inconsistencies noted.',
      scientificDisclaimer:
        'Eye movement observations describe visible positioning across shared frames only and do NOT infer deception, intention, or mental state.',
    },
    skinColorAndBloodFlowSignal: {
      rgbChannelVariations: skinPts[0] || 'Measured across shared keyframes.',
      greenChannelTemporalNotes: skinPts[1] || 'Measured across shared keyframes.',
      facialRegionColorChanges: skinPts[2] || 'Measured across shared keyframes.',
      lightingAndExposureNotes: skinPts[3] || skinPts[2] || 'Evaluated across shared keyframes.',
      temporalColorConsistency: skinPts.join(' '),
      rppgSupported: params.metrics.rppg.supported,
      estimatedPulseBpm: params.metrics.rppg.estimatedBpm,
      rppgSnr: params.metrics.rppg.signalSnr,
      rppgStatusNote: params.metrics.rppg.reason,
      medicalDisclaimer: params.metrics.rppg.disclaimer,
    },
    temporalAndMotionAnalysis: {
      frameToFrameConsistency: motionPts[0] || 'Evaluated across shared frames.',
      movementContinuity: motionPts[1] || 'Evaluated across shared frames.',
      suddenAppearanceChanges: motionPts[2] || 'Evaluated across shared frames.',
      motionPatterns: motionPts.join(' '),
      unnaturalTransitions: motionPts[3] || motionPts[2] || 'Evaluated across shared frames.',
      frameQualityNotes: motionPts[3] || 'Evaluated across shared frames.',
      meanMotionDelta: params.metrics.meanMotionDelta,
      suddenTransitionCount: params.metrics.suddenTransitionCount,
    },
    deepfakeManipulationIndicators: {
      blendingInconsistencies: deepfakePts[0] || 'Evaluated across shared frames.',
      facialBoundaryAnomalies: deepfakePts[1] || 'Evaluated across shared frames.',
      lipSyncMismatches: deepfakePts[2] || 'Evaluated across shared frames.',
      temporalInconsistencies: deepfakePts[2] || 'Evaluated across shared frames.',
      textureAbnormalities: deepfakePts[3] || deepfakePts[1] || 'Evaluated across shared frames.',
      eyeMouthAnomalies: deepfakePts[3] || 'Evaluated across shared frames.',
      multiIndicatorAssessment: deepfakePts.join(' '),
      detectedIndicators: Array.isArray(ai.detectedDeepfakeIndicators)
        ? ai.detectedDeepfakeIndicators
        : [],
    },
    frameLevelFindings: Array.isArray(ai.frameLevelFindings) ? ai.frameLevelFindings : [],
    rgbTimeSeries: params.metrics.rgbTimeSeries,
    rppgSignalSeries: params.metrics.rppg.signalSeries,
  };
}

async function postJson<T>(url: string, body: unknown, timeoutMs: number): Promise<T> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    const payload = await response.json().catch(() => null);
    if (!response.ok) {
      const message =
        (payload && typeof payload.error === 'string' && payload.error) ||
        `Analysis request failed with status ${response.status}.`;
      throw new Error(message);
    }
    return payload as T;
  } catch (err: unknown) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new Error('Analysis timed out before the server responded. Try a shorter or smaller file.');
    }
    throw err;
  } finally {
    window.clearTimeout(timer);
  }
}

export function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.readAsDataURL(blob);
    reader.onload = () => {
      const base64String = reader.result?.toString().split(',')[1];
      if (base64String) resolve(base64String);
      else reject(new Error('Failed to encode media file for transmission.'));
    };
    reader.onerror = () => reject(new Error('Failed to read media file.'));
  });
}
