export type AnalysisType = 'image' | 'audio' | 'video';

export type ForensicVerdict = 'SECURE' | 'SUSPICIOUS' | 'MANIPULATED';
export type ForensicRiskLevel = 'Low' | 'Medium' | 'High' | 'Critical';

export interface ClassificationSlice {
  label: string;
  value: number; // 0-100 percentage
}

export interface RgbTimePoint {
  timeSec: number;
  label: string;
  r: number;
  g: number;
  b: number;
  brightness: number;
  motionDelta: number;
}

export interface RppgSignalPoint {
  timeSec: number;
  label: string;
  greenRaw: number;
  filteredSignal: number;
}

export interface AudioAmplitudePoint {
  timeSec: number;
  label: string;
  rms: number; // 0-100 normalized amplitude
  db: number; // -60 to 0 dBFS
}

export interface ImageChannelDistributionPoint {
  channel: string;
  globalMean: number;
  skinMean: number;
}

export interface VideoTimestampFinding {
  timestamp: string;
  timeSec: number;
  category:
    | 'facial_expression'
    | 'eye_movement'
    | 'skin_colour'
    | 'temporal_motion'
    | 'deepfake_indicator'
    | 'quality';
  observation: string;
  severity: 'info' | 'low' | 'medium' | 'high';
}

export interface ReportBase {
  reportId: string;
  userId: string;
  analysisType: AnalysisType;
  fileName: string;
  fileType: string;
  fileSizeBytes: number;
  createdAt: string;
  verdict: ForensicVerdict;
  integrityScore: number; // 0-100 authenticity/integrity index
  confidenceScore: number; // 0-100 model confidence
  confidenceExplanation: string;
  riskLevel: ForensicRiskLevel;
  classificationBreakdown: ClassificationSlice[];
  limitations: string[];
  finalSummary: string;
  pendingSync?: boolean;
}

/* ==================== IMAGE ANALYSIS REPORT ==================== */

export interface ImageClientMetrics {
  width: number;
  height: number;
  aspectRatio: string;
  fileSizeBytes: number;
  meanBrightness: number; // 0-255
  rmsContrast: number; // 0-128
  sharpnessScore: number; // 0-100 normalized Laplacian variance
  meanR: number;
  meanG: number;
  meanB: number;
  skinPixelRatio: number; // 0-100%
  skinMeanR: number;
  skinMeanG: number;
  skinMeanB: number;
  skinColorVariance: number; // std dev of luminance in skin region
  blockinessIndex: number; // 0-100 JPEG compression grid indicator
  qualityGrade: 'Poor' | 'Fair' | 'Good' | 'High';
  channelProfile: ImageChannelDistributionPoint[];
}

export interface ImageAnalysisReport extends ReportBase {
  analysisType: 'image';
  imageInfo: {
    width: number;
    height: number;
    aspectRatio: string;
    format: string;
    fileSizeBytes: number;
  };
  faceDetection: {
    facesDetected: boolean;
    estimatedFaceCount: number;
    summary: string;
  };
  facialExpressions: {
    observations: string[];
    visibleMovements: string;
    summary: string;
  };
  visualFeatureAnalysis: {
    skinColorDistribution: string;
    lightingAndTexture: string;
    skinPixelRatio: number;
    skinColorVariance: number;
    channelProfile: ImageChannelDistributionPoint[];
  };
  imageQualityAssessment: {
    grade: 'Poor' | 'Fair' | 'Good' | 'High';
    brightness: number;
    contrast: number;
    sharpness: number;
    blockinessIndex: number;
    notes: string;
  };
  detectedAnomalies: string[];
}

/* ==================== AUDIO ANALYSIS REPORT ==================== */

export interface AudioClientMetrics {
  durationSec: number;
  sampleRate: number;
  channels: number;
  fileSizeBytes: number;
  meanRmsDb: number;
  peakDb: number;
  dynamicRangeDb: number;
  estimatedNoiseFloorDb: number;
  estimatedSnrDb: number;
  clippingRatio: number; // 0-100%
  pauseCount: number;
  totalPauseDurationSec: number;
  averagePauseDurationSec: number;
  activeSpeechDurationSec: number;
  estimatedPitchHzMean: number | null;
  estimatedPitchHzMin: number | null;
  estimatedPitchHzMax: number | null;
  pitchVariationHz: number | null;
  zeroCrossingRate: number;
  audioQualityGrade: 'Poor' | 'Fair' | 'Good' | 'Studio';
  waveformPeaks: number[]; // bounded <= 96 values (0..1)
  amplitudeSeries: AudioAmplitudePoint[]; // bounded <= 60 points
}

export interface AudioAnalysisReport extends ReportBase {
  analysisType: 'audio';
  audioDetails: {
    format: string;
    durationSec: number;
    sampleRate: number;
    channels: number;
    fileSizeBytes: number;
  };
  transcribedSpeech: {
    available: boolean;
    text: string;
    wordCount: number;
    languageHint: string;
    note?: string;
  };
  pitchAndFrequency: {
    estimatedMeanHz: number | null;
    estimatedMinHz: number | null;
    estimatedMaxHz: number | null;
    pitchVariationHz: number | null;
    observations: string;
  };
  speakingRate: {
    estimatedWpm: number | null;
    assessment: string;
  };
  pausesAndSpeechPatterns: {
    pauseCount: number;
    totalPauseDurationSec: number;
    averagePauseDurationSec: number;
    activeSpeechDurationSec: number;
    observations: string;
  };
  backgroundNoiseAssessment: {
    estimatedNoiseFloorDb: number;
    estimatedSnrDb: number;
    level: 'Low' | 'Moderate' | 'High';
    observations: string;
  };
  audioQuality: {
    grade: 'Poor' | 'Fair' | 'Good' | 'Studio';
    meanVolumeDb: number;
    peakDb: number;
    dynamicRangeDb: number;
    clippingRatio: number;
    notes: string;
  };
  syntheticAudioIndicators: {
    detected: boolean;
    indicators: string[];
    evidence: string;
  };
  amplitudeSeries: AudioAmplitudePoint[];
}

/* ==================== VIDEO ANALYSIS REPORT ==================== */

export interface VideoSampledFrame {
  index: number;
  timeSec: number;
  timestamp: string;
  base64Jpeg: string;
}

export interface VideoClientMetrics {
  durationSec: number;
  width: number;
  height: number;
  estimatedFps: number | null;
  fpsMeasurementNote: string;
  fileSizeBytes: number;
  extractedKeyframeCount: number;
  temporalSampleCount: number;
  temporalSampleRateHz: number;
  sharedFrameTimestamps: string[];
  meanSkinCoveragePercent: number;
  brightnessVariation: number;
  meanMotionDelta: number;
  maxMotionDelta: number;
  suddenTransitionCount: number;
  rgbTimeSeries: RgbTimePoint[]; // bounded <= 48 points
  rppg: {
    supported: boolean;
    estimatedBpm: number | null;
    signalSnr: number;
    dominantFrequencyHz: number | null;
    reason: string;
    disclaimer: string;
    signalSeries: RppgSignalPoint[]; // bounded <= 48 points
  };
}

export interface VideoAnalysisReport extends ReportBase {
  analysisType: 'video';
  videoFileDetails: {
    format: string;
    durationSec: number;
    width: number;
    height: number;
    estimatedFps: number | null;
    fpsNote: string;
    fileSizeBytes: number;
    keyframesAnalyzed: number;
    temporalSamplesAnalyzed: number;
  };
  faceDetectionResult: {
    facesDetected: boolean;
    estimatedFaceCount: number;
    consistencyAcrossFrames: string;
  };
  facialExpressionAnalysis: {
    eyebrowMovement: string;
    eyeOpeningClosing: string;
    blinkingFrequency: string;
    mouthAndLipMovement: string;
    lipSyncObservation: string;
    smilingFrowning: string;
    headMovement: string;
    facialMuscleNotes: string;
    summary: string;
  };
  eyeMovementAnalysis: {
    eyePositionAndGaze: string;
    interFrameMovement: string;
    blinkingFrequency: string;
    eyeClosureDuration: string;
    gazeStability: string;
    eyeRegionInconsistencies: string;
    scientificDisclaimer: string;
  };
  skinColorAndBloodFlowSignal: {
    rgbChannelVariations: string;
    greenChannelTemporalNotes: string;
    facialRegionColorChanges: string;
    lightingAndExposureNotes: string;
    temporalColorConsistency: string;
    rppgSupported: boolean;
    estimatedPulseBpm: number | null;
    rppgSnr: number;
    rppgStatusNote: string;
    medicalDisclaimer: string;
  };
  temporalAndMotionAnalysis: {
    frameToFrameConsistency: string;
    movementContinuity: string;
    suddenAppearanceChanges: string;
    motionPatterns: string;
    unnaturalTransitions: string;
    frameQualityNotes: string;
    meanMotionDelta: number;
    suddenTransitionCount: number;
  };
  deepfakeManipulationIndicators: {
    blendingInconsistencies: string;
    facialBoundaryAnomalies: string;
    lipSyncMismatches: string;
    temporalInconsistencies: string;
    textureAbnormalities: string;
    eyeMouthAnomalies: string;
    multiIndicatorAssessment: string;
    detectedIndicators: string[];
  };
  frameLevelFindings: VideoTimestampFinding[];
  sharedFrameTimestamps?: string[];
  featureBulletPoints?: {
    facialExpression: string[];
    eyeMovement: string[];
    skinColorSignal: string[];
    temporalMotion: string[];
    deepfakeIndicators: string[];
  };
  rgbTimeSeries: RgbTimePoint[];
  rppgSignalSeries: RppgSignalPoint[];
}

export type MultimodalReport =
  | ImageAnalysisReport
  | AudioAnalysisReport
  | VideoAnalysisReport;

export function formatDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '00:00';
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  const tenths = Math.floor((seconds % 1) * 10);
  const mm = String(mins).padStart(2, '0');
  const ss = String(secs).padStart(2, '0');
  return seconds < 60 ? `${mm}:${ss}.${tenths}` : `${mm}:${ss}`;
}

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return 'N/A';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}
