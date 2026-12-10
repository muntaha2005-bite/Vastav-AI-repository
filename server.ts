import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import { GoogleGenAI, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const ALLOWED_MIME_PREFIXES = ['image/', 'video/', 'audio/'];
const ALLOWED_IMAGE_MIMES = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/webp']);
const ALLOWED_AUDIO_MIMES = new Set([
  'audio/mpeg',
  'audio/mp3',
  'audio/wav',
  'audio/x-wav',
  'audio/wave',
  'audio/mp4',
  'audio/x-m4a',
  'audio/m4a',
  'audio/aac',
  'audio/webm',
  'audio/ogg',
  'audio/flac',
]);

function createAiClient() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('Missing Gemini API key. Please verify your API key in Settings > Secrets.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function normalizeAudioMime(rawMime: string): string {
  const base = rawMime.split(';')[0].trim().toLowerCase();
  if (base === 'audio/mp3') return 'audio/mpeg';
  if (base === 'audio/x-wav' || base === 'audio/wave') return 'audio/wav';
  if (base === 'audio/x-m4a' || base === 'audio/m4a') return 'audio/mp4';
  return base;
}

function normalizeClassification(
  slices: unknown,
  integrityScore: number
): Array<{ label: string; value: number }> {
  if (Array.isArray(slices) && slices.length >= 2) {
    const cleaned = slices
      .slice(0, 5)
      .map((s) => ({
        label: String((s as { label?: string })?.label || 'Category').slice(0, 60),
        value: Math.max(0, Math.min(100, Number((s as { value?: number })?.value) || 0)),
      }))
      .filter((s) => s.value > 0);
    const total = cleaned.reduce((acc, s) => acc + s.value, 0);
    if (total > 0) {
      return cleaned.map((s) => ({
        label: s.label,
        value: Number(((s.value / total) * 100).toFixed(1)),
      }));
    }
  }
  const authPct = Math.max(0, Math.min(100, Math.round(integrityScore)));
  const rem = 100 - authPct;
  const noisePct = Math.round(rem * 0.4);
  const anomPct = Math.max(0, rem - noisePct);
  return [
    { label: 'Consistent / Natural Signals', value: authPct },
    { label: 'Compression / Capture Variance', value: noisePct },
    { label: 'Anomaly / Synthetic Indicators', value: anomPct },
  ].filter((s) => s.value > 0);
}

function extractReadableError(error: unknown, fallback: string): string {
  const raw =
    error && typeof error === 'object' && 'message' in error && typeof (error as { message?: unknown }).message === 'string'
      ? (error as { message: string }).message
      : '';
  if (!raw) return fallback;
  try {
    const parsed = JSON.parse(raw);
    if (parsed?.error?.message) return String(parsed.error.message);
    if (parsed?.message) return String(parsed.message);
  } catch {
    // plain string message
  }
  return raw;
}

async function callWithRetry<T>(fn: () => Promise<T>, maxRetries = 1): Promise<T> {
  let attempt = 0;
  while (true) {
    try {
      return await fn();
    } catch (err: unknown) {
      const status = (err as { status?: number })?.status;
      const retryable = status === 503 || status === 429;
      if (!retryable || attempt >= maxRetries) {
        throw err;
      }
      attempt++;
      await new Promise((resolve) => setTimeout(resolve, 1200 * attempt));
    }
  }
}

function sendRouteError(res: express.Response, error: unknown, label: string) {
  const err = error as { status?: number; message?: string };
  console.error(`${label}:`, err);
  const status =
    typeof err?.status === 'number' && err.status >= 400 && err.status < 600 ? err.status : 500;
  const message = extractReadableError(
    error,
    `An unexpected error occurred during ${label.toLowerCase()}.`
  );
  return res.status(status).json({ error: message });
}

async function startServer() {
  const app = express();

  app.use(express.json({ limit: '45mb' }));

  /* -------------------- LEGACY UNIFIED ENDPOINT (PRESERVED) -------------------- */
  app.post('/api/analyze', async (req, res) => {
    try {
      const { data, mimeType } = req.body ?? {};

      if (typeof data !== 'string' || data.trim().length === 0) {
        return res.status(400).json({ error: 'Missing or invalid media payload.' });
      }

      if (
        typeof mimeType !== 'string' ||
        !ALLOWED_MIME_PREFIXES.some((prefix) => mimeType.startsWith(prefix))
      ) {
        return res.status(400).json({
          error: `Unsupported media type: ${String(mimeType || 'unknown')}. Please upload an image, video, or audio file.`,
        });
      }

      const ai = createAiClient();

      const systemInstruction = `
        You are an expert Digital Forensic Analyst for the "Vastav AI" (Shield of Truth) system.
        Your task is to analyze media (images, video, or audio) for indicators of artificial manipulation, deepfakes, or voice cloning.

        Detection Scope:
        1. Visual Deepfakes: Face-swapping, lip-sync mismatch, unnatural blinking, blending artifacts on facial contours, lighting or texture anomalies.
        2. Video Cloning: Synthetic motion patterns, temporal or frequency mismatch across frames.
        3. Audio Voice Cloning: Robotic cadence, spectral anomalies, lack of natural breath patterns, synthetic timbre.

        Result Requirements:
        - Return a security authenticity score from 0 to 100 (higher means more authentic).
        - Return a confidence value between 0 and 1 (e.g., 0.92).
        - Provide concise, specific forensic findings.
        - Be extremely clear and use simple English in the 'simpleExplanation' field so a non-technical user understands why the media is flagged or authentic.
      `;

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: {
          parts: [
            { inlineData: { data, mimeType } },
            {
              text: 'Perform a deep forensic scan. Is this a deepfake, AI-generated asset, or voice clone? Explain clearly in plain language.',
            },
          ],
        },
        config: {
          systemInstruction,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              score: { type: Type.NUMBER },
              verdict: { type: Type.STRING, enum: ['SECURE', 'SUSPICIOUS', 'MANIPULATED'] },
              confidence: { type: Type.NUMBER },
              findings: { type: Type.ARRAY, items: { type: Type.STRING } },
              simpleExplanation: { type: Type.STRING },
              riskLevel: { type: Type.STRING, enum: ['Low', 'Medium', 'High', 'Critical'] },
            },
            required: ['score', 'verdict', 'confidence', 'findings', 'riskLevel', 'simpleExplanation'],
          },
        },
      });

      const responseText = response.text?.trim();
      if (!responseText) {
        return res.status(502).json({ error: 'Empty response from analysis engine.' });
      }

      return res.json(JSON.parse(responseText));
    } catch (error: unknown) {
      return sendRouteError(res, error, 'Server Forensic Analysis Error');
    }
  });

  /* -------------------- 1. DEDICATED IMAGE SCANNER ENDPOINT -------------------- */
  app.post('/api/analyze/image', async (req, res) => {
    try {
      const { data, mimeType, fileName, metrics } = req.body ?? {};
      const cleanMime = typeof mimeType === 'string' ? mimeType.split(';')[0].trim().toLowerCase() : '';

      if (typeof data !== 'string' || data.trim().length === 0) {
        return res.status(400).json({ error: 'Missing image data payload.' });
      }
      if (data.length > 26_000_000) {
        return res.status(413).json({ error: 'Image payload is too large for analysis.' });
      }
      if (!ALLOWED_IMAGE_MIMES.has(cleanMime)) {
        return res.status(400).json({
          error: `Unsupported image format (${cleanMime || 'unknown'}). Upload JPG, JPEG, PNG, or WEBP.`,
        });
      }

      const ai = createAiClient();
      const safeFileName = String(fileName || 'uploaded_image').slice(0, 200);
      const safeMetrics = typeof metrics === 'object' && metrics !== null ? metrics : {};

      const systemInstruction = `
You are a rigorous Digital Image Forensic Analyst for Vastav AI.
Analyze the submitted image honestly and scientifically using both your visual inspection and the measured pixel statistics provided.

Rules:
1. If NO human face is visible, set facesDetected=false, estimatedFaceCount=0, and clearly explain that facial expression and facial skin-colour observations are not applicable.
2. When faces are visible, describe concrete observable facial expressions, visible facial muscle/lip/eye posture, and visible skin-colour distribution & lighting variations without speculating on intent or hidden mental state.
3. Combine multiple visual cues (lighting consistency, edge blending, skin/hair texture, symmetry, shadows, compression) before flagging manipulation. Never classify an image as manipulated from a single minor compression artifact.
4. Always provide calibrated confidenceScore (0-100), a clear confidenceExplanation, and realistic technical limitations (e.g., single-frame analysis, social-media recompression, lighting conditions).
5. classificationBreakdown must contain 3 percentage slices summing to 100 representing visual indicator distribution (e.g., "Authentic Visual Signals", "Compression & Capture Noise", "Potential Manipulation Indicators").
      `.trim();

      const prompt = `
Analyze this image (${safeFileName}).
Measured client-side pixel telemetry:
${JSON.stringify(safeMetrics, null, 2)}

Provide an objective, structured Image Analysis Report covering face detection, facial expressions, visible skin-colour distribution & visual features, image quality assessment, detected visual anomalies (if any), calibrated confidence, limitations, and final summary.
      `.trim();

      const response = await callWithRetry(() =>
        ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: {
            parts: [
              { inlineData: { data, mimeType: cleanMime === 'image/jpg' ? 'image/jpeg' : cleanMime } },
              { text: prompt },
            ],
          },
        config: {
          systemInstruction,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              verdict: { type: Type.STRING, enum: ['SECURE', 'SUSPICIOUS', 'MANIPULATED'] },
              integrityScore: { type: Type.NUMBER },
              confidenceScore: { type: Type.NUMBER },
              confidenceExplanation: { type: Type.STRING },
              riskLevel: { type: Type.STRING, enum: ['Low', 'Medium', 'High', 'Critical'] },
              facesDetected: { type: Type.BOOLEAN },
              estimatedFaceCount: { type: Type.NUMBER },
              faceDetectionSummary: { type: Type.STRING },
              facialExpressionObservations: { type: Type.ARRAY, items: { type: Type.STRING } },
              visibleFacialMovements: { type: Type.STRING },
              facialExpressionSummary: { type: Type.STRING },
              skinColorDistribution: { type: Type.STRING },
              lightingAndTexture: { type: Type.STRING },
              imageQualityNotes: { type: Type.STRING },
              detectedAnomalies: { type: Type.ARRAY, items: { type: Type.STRING } },
              classificationBreakdown: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    label: { type: Type.STRING },
                    value: { type: Type.NUMBER },
                  },
                  required: ['label', 'value'],
                },
              },
              limitations: { type: Type.ARRAY, items: { type: Type.STRING } },
              finalSummary: { type: Type.STRING },
            },
            required: [
              'verdict',
              'integrityScore',
              'confidenceScore',
              'confidenceExplanation',
              'riskLevel',
              'facesDetected',
              'estimatedFaceCount',
              'faceDetectionSummary',
              'facialExpressionObservations',
              'visibleFacialMovements',
              'facialExpressionSummary',
              'skinColorDistribution',
              'lightingAndTexture',
              'imageQualityNotes',
              'detectedAnomalies',
              'classificationBreakdown',
              'limitations',
              'finalSummary',
            ],
          },
        },
        })
      );

      const text = response.text?.trim();
      if (!text) {
        return res.status(502).json({ error: 'Empty response from image analysis model.' });
      }

      const parsed = JSON.parse(text);
      const integrityScore = Math.max(0, Math.min(100, Math.round(Number(parsed.integrityScore) || 0)));
      const confidenceScore = Math.max(0, Math.min(100, Math.round(Number(parsed.confidenceScore) || 0)));

      return res.json({
        ...parsed,
        integrityScore,
        confidenceScore,
        classificationBreakdown: normalizeClassification(parsed.classificationBreakdown, integrityScore),
      });
    } catch (error: unknown) {
      return sendRouteError(res, error, 'Image Analysis Error');
    }
  });

  /* -------------------- 2. DEDICATED AUDIO ANALYZER ENDPOINT -------------------- */
  app.post('/api/analyze/audio', async (req, res) => {
    try {
      const { data, mimeType, fileName, metrics } = req.body ?? {};
      const baseMime = typeof mimeType === 'string' ? mimeType.split(';')[0].trim().toLowerCase() : '';

      if (typeof data !== 'string' || data.trim().length === 0) {
        return res.status(400).json({ error: 'Missing audio data payload.' });
      }
      if (data.length > 32_000_000) {
        return res.status(413).json({ error: 'Audio payload exceeds the 24 MB upload limit.' });
      }
      if (!ALLOWED_AUDIO_MIMES.has(baseMime)) {
        return res.status(400).json({
          error: `Unsupported audio format (${baseMime || 'unknown'}). Upload MP3, WAV, M4A, WEBM, or OGG.`,
        });
      }

      const normalizedMime = normalizeAudioMime(baseMime);
      const ai = createAiClient();
      const safeFileName = String(fileName || 'audio_recording').slice(0, 200);
      const safeMetrics = (typeof metrics === 'object' && metrics !== null ? metrics : {}) as {
        durationSec?: number;
        activeSpeechDurationSec?: number;
        sampleRate?: number;
        channels?: number;
        estimatedPitchHzMean?: number | null;
        estimatedPitchHzMin?: number | null;
        estimatedPitchHzMax?: number | null;
        pitchVariationHz?: number | null;
        pauseCount?: number;
        totalPauseDurationSec?: number;
        averagePauseDurationSec?: number;
        estimatedNoiseFloorDb?: number;
        estimatedSnrDb?: number;
        meanRmsDb?: number;
        peakDb?: number;
        dynamicRangeDb?: number;
        clippingRatio?: number;
        audioQualityGrade?: string;
      };

      // Step 1: Real Speech-to-Text transcription via dedicated gemini-3.5-transcribe
      let transcriptText = '';
      let transcriptAvailable = false;
      let transcriptNote = '';

      try {
        const sttRes = await callWithRetry(() =>
          ai.models.generateContent({
            model: 'gemini-3.5-transcribe',
            contents: [
              { inlineData: { data, mimeType: normalizedMime } },
              {
                text: 'Transcribe all spoken words verbatim. If there is no intelligible human speech (e.g., silence, music, or noise only), respond with exactly: [NO_SPEECH_DETECTED]',
              },
            ],
          })
        );
        const rawTranscript = sttRes.text?.trim() || '';
        if (rawTranscript && !rawTranscript.includes('[NO_SPEECH_DETECTED]')) {
          transcriptText = rawTranscript.slice(0, 4000);
          transcriptAvailable = true;
        } else {
          transcriptNote = 'No intelligible human speech was detected in this recording.';
        }
      } catch (sttError: unknown) {
        const msg = extractReadableError(sttError, 'Speech transcription service was temporarily unavailable.');
        transcriptNote = `Automatic transcription could not be completed: ${msg}`;
      }

      const words = transcriptAvailable
        ? transcriptText.split(/\s+/).filter((w) => w.replace(/[^a-zA-Z0-9\u0900-\u097F]/g, '').length > 0)
        : [];
      const wordCount = words.length;
      const activeDur = Number(safeMetrics.activeSpeechDurationSec || safeMetrics.durationSec || 0);
      const estimatedWpm =
        wordCount >= 3 && activeDur >= 1.5 ? Math.round((wordCount / activeDur) * 60) : null;

      // Step 2: Acoustic & Synthetic-Voice Forensic Analysis via gemini-4-hydrogen
      const systemInstruction = `
You are an Audio Forensic & Speech Signal Analyst for Vastav AI.
Analyze the submitted audio clip alongside the measured Web Audio DSP metrics and verbatim speech transcript.

Rules:
1. Ground every observation in the actual audio and measured DSP values (duration, pitch Hz, pauses, SNR, noise floor, clipping, transcript word count & WPM).
2. Evaluate vocal cadence, pitch/tone variation, breathing/pauses, room ambience, background noise, and potential synthetic/cloned speech artifacts (e.g., robotic prosody, phase/vocoder smoothness, unnatural silence floors, missing micro-breaths).
3. Never assert synthetic audio without clear acoustic evidence; when uncertain or when audio is short/noisy/compressed, explain the uncertainty honestly.
4. Return calibrated confidenceScore (0-100), confidenceExplanation, explicit technical limitations, and classificationBreakdown (3 slices summing to 100).
      `.trim();

      const prompt = `
Analyze this audio recording (${safeFileName}).
Measured Web Audio DSP metrics:
${JSON.stringify(
  {
    ...safeMetrics,
    waveformPeaks: undefined,
    amplitudeSeries: undefined,
    transcriptWordCount: wordCount,
    computedSpeakingRateWpm: estimatedWpm,
  },
  null,
  2
)}

Verbatim transcript (${transcriptAvailable ? 'available' : 'unavailable'}):
${transcriptAvailable ? transcriptText : transcriptNote}

Return a complete, honest Audio Analysis Report JSON.
      `.trim();

      const response = await callWithRetry(() =>
        ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: {
            parts: [
              { inlineData: { data, mimeType: normalizedMime } },
              { text: prompt },
            ],
          },
        config: {
          systemInstruction,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              verdict: { type: Type.STRING, enum: ['SECURE', 'SUSPICIOUS', 'MANIPULATED'] },
              integrityScore: { type: Type.NUMBER },
              confidenceScore: { type: Type.NUMBER },
              confidenceExplanation: { type: Type.STRING },
              riskLevel: { type: Type.STRING, enum: ['Low', 'Medium', 'High', 'Critical'] },
              languageHint: { type: Type.STRING },
              pitchAndFrequencyObservations: { type: Type.STRING },
              speakingRateAssessment: { type: Type.STRING },
              pausesAndSpeechPatternsObservations: { type: Type.STRING },
              backgroundNoiseLevel: { type: Type.STRING, enum: ['Low', 'Moderate', 'High'] },
              backgroundNoiseObservations: { type: Type.STRING },
              audioQualityNotes: { type: Type.STRING },
              syntheticIndicatorsDetected: { type: Type.BOOLEAN },
              syntheticIndicators: { type: Type.ARRAY, items: { type: Type.STRING } },
              syntheticEvidence: { type: Type.STRING },
              classificationBreakdown: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    label: { type: Type.STRING },
                    value: { type: Type.NUMBER },
                  },
                  required: ['label', 'value'],
                },
              },
              limitations: { type: Type.ARRAY, items: { type: Type.STRING } },
              finalSummary: { type: Type.STRING },
            },
            required: [
              'verdict',
              'integrityScore',
              'confidenceScore',
              'confidenceExplanation',
              'riskLevel',
              'languageHint',
              'pitchAndFrequencyObservations',
              'speakingRateAssessment',
              'pausesAndSpeechPatternsObservations',
              'backgroundNoiseLevel',
              'backgroundNoiseObservations',
              'audioQualityNotes',
              'syntheticIndicatorsDetected',
              'syntheticIndicators',
              'syntheticEvidence',
              'classificationBreakdown',
              'limitations',
              'finalSummary',
            ],
          },
        },
        })
      );

      const text = response.text?.trim();
      if (!text) {
        return res.status(502).json({ error: 'Empty response from audio analysis model.' });
      }

      const parsed = JSON.parse(text);
      const integrityScore = Math.max(0, Math.min(100, Math.round(Number(parsed.integrityScore) || 0)));
      const confidenceScore = Math.max(0, Math.min(100, Math.round(Number(parsed.confidenceScore) || 0)));

      return res.json({
        ...parsed,
        integrityScore,
        confidenceScore,
        transcribedSpeech: {
          available: transcriptAvailable,
          text: transcriptText,
          wordCount,
          languageHint: String(parsed.languageHint || 'Unknown'),
          note: transcriptNote || undefined,
        },
        estimatedWpm,
        classificationBreakdown: normalizeClassification(parsed.classificationBreakdown, integrityScore),
      });
    } catch (error: unknown) {
      return sendRouteError(res, error, 'Audio Analysis Error');
    }
  });

  /* -------------------- 3. DEDICATED ADVANCED VIDEO ANALYZER ENDPOINT -------------------- */
  app.post('/api/analyze/video', async (req, res) => {
    try {
      const { keyframes, fileName, mimeType, metrics } = req.body ?? {};

      if (!Array.isArray(keyframes) || keyframes.length === 0) {
        return res.status(400).json({
          error: 'No video frames were extracted. Please upload a readable MP4, MOV, or WEBM video.',
        });
      }
      if (keyframes.length > 16) {
        return res.status(400).json({ error: 'Too many keyframes submitted (maximum 16).' });
      }

      const validFrames = keyframes.filter(
        (f) =>
          f &&
          typeof f.base64Jpeg === 'string' &&
          f.base64Jpeg.length > 0 &&
          typeof f.timestamp === 'string'
      );
      if (validFrames.length === 0) {
        return res.status(400).json({ error: 'Submitted video keyframes are invalid.' });
      }

      const ai = createAiClient();
      const safeFileName = String(fileName || 'video_clip').slice(0, 200);
      const safeMime = String(mimeType || 'video/mp4').slice(0, 80);
      const safeMetrics = (typeof metrics === 'object' && metrics !== null ? metrics : {}) as Record<
        string,
        unknown
      >;

      // Summarize telemetry concisely for the prompt without blowing context size
      const metricSummary = {
        fileName: safeFileName,
        mimeType: safeMime,
        durationSec: safeMetrics.durationSec,
        width: safeMetrics.width,
        height: safeMetrics.height,
        estimatedFps: safeMetrics.estimatedFps,
        fpsMeasurementNote: safeMetrics.fpsMeasurementNote,
        extractedKeyframeCount: validFrames.length,
        temporalSampleCount: safeMetrics.temporalSampleCount,
        temporalSampleRateHz: safeMetrics.temporalSampleRateHz,
        meanSkinCoveragePercent: safeMetrics.meanSkinCoveragePercent,
        brightnessVariation: safeMetrics.brightnessVariation,
        meanMotionDelta: safeMetrics.meanMotionDelta,
        maxMotionDelta: safeMetrics.maxMotionDelta,
        suddenTransitionCount: safeMetrics.suddenTransitionCount,
        rppgSummary:
          safeMetrics.rppg && typeof safeMetrics.rppg === 'object'
            ? {
                supported: (safeMetrics.rppg as { supported?: boolean }).supported,
                estimatedBpm: (safeMetrics.rppg as { estimatedBpm?: number | null }).estimatedBpm,
                signalSnr: (safeMetrics.rppg as { signalSnr?: number }).signalSnr,
                dominantFrequencyHz: (safeMetrics.rppg as { dominantFrequencyHz?: number | null })
                  .dominantFrequencyHz,
                reason: (safeMetrics.rppg as { reason?: string }).reason,
              }
            : null,
      };

      const sharedTimestamps = validFrames.map((f) => String(f.timestamp));

      const systemInstruction = `
You are a fast, rigorous Multimodal Video Forensic Analyst for Vastav AI.
You are inspecting ONE shared set of ${validFrames.length} synchronized keyframes at these exact timestamps: ${sharedTimestamps.join(', ')}.

RULES (CRITICAL FOR SPEED & CLARITY):
1. Use the EXACT SAME shared frame timestamps (${sharedTimestamps.join(', ')}) across EVERY feature below to describe how each feature stays consistent or changes at particular seconds.
2. For EACH of the 5 feature arrays below, return 3 to 4 short, clear bullet points (each 1 sentence, citing specific timestamps like "At 00:01.2..." when describing changes):
   - facialExpressionPoints (3-4 points): eyebrows, eyes/blinking, mouth/lips, smiling/frowning, head posture across the shared frames.
   - eyeMovementPoints (3-4 points): gaze direction, inter-frame eye movement, blinking/closure, eye-region consistency. NEVER claim deception, lying, intention, or mental state.
   - skinColorSignalPoints (3-4 points): RGB/green-channel colour consistency, lighting/exposure shifts, facial skin tone across frames. NEVER claim direct blood-flow observation or medical pulse accuracy.
   - temporalMotionPoints (3-4 points): frame-to-frame facial consistency, motion continuity, sudden appearance shifts, frame quality.
   - deepfakeIndicatorPoints (3-4 points): blending boundaries, facial contours, texture/eye/mouth consistency, and multi-indicator verdict rationale (never classify as fake from a single cue).
3. finalSummary: 2-3 clear sentences stating whether the video appears Real (authentic) or Fake (manipulated/deepfake) or Suspicious, and why.
4. frameLevelFindings: 3 to 5 concise findings using ONLY timestamps from [${sharedTimestamps.join(', ')}].
5. Keep every point concise and grounded in what is actually visible. If no face is visible, state so honestly.
      `.trim();

      const parts: Array<{ text: string } | { inlineData: { data: string; mimeType: string } }> = [
        {
          text: `Inspect these ${validFrames.length} shared video frames from "${safeFileName}" (timestamps: ${sharedTimestamps.join(', ')}).\nMeasured telemetry:\n${JSON.stringify(metricSummary)}`,
        },
      ];

      for (const frame of validFrames) {
        parts.push({
          text: `Frame ${Number(frame.index) + 1} [${frame.timestamp}]:`,
        });
        parts.push({
          inlineData: {
            data: frame.base64Jpeg,
            mimeType: 'image/jpeg',
          },
        });
      }

      parts.push({
        text: 'Return the fast structured JSON with 3-4 bullet points per feature referencing the shared frame timestamps, plus a short Real/Fake summary.',
      });

      const response = await callWithRetry(() =>
        ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: { parts },
          config: {
            systemInstruction,
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                verdict: { type: Type.STRING, enum: ['SECURE', 'SUSPICIOUS', 'MANIPULATED'] },
                integrityScore: { type: Type.NUMBER },
                confidenceScore: { type: Type.NUMBER },
                confidenceExplanation: { type: Type.STRING },
                riskLevel: { type: Type.STRING, enum: ['Low', 'Medium', 'High', 'Critical'] },
                facesDetected: { type: Type.BOOLEAN },
                estimatedFaceCount: { type: Type.NUMBER },
                faceConsistencyAcrossFrames: { type: Type.STRING },
                facialExpressionPoints: { type: Type.ARRAY, items: { type: Type.STRING } },
                eyeMovementPoints: { type: Type.ARRAY, items: { type: Type.STRING } },
                skinColorSignalPoints: { type: Type.ARRAY, items: { type: Type.STRING } },
                temporalMotionPoints: { type: Type.ARRAY, items: { type: Type.STRING } },
                deepfakeIndicatorPoints: { type: Type.ARRAY, items: { type: Type.STRING } },
                detectedDeepfakeIndicators: { type: Type.ARRAY, items: { type: Type.STRING } },
                frameLevelFindings: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      timestamp: { type: Type.STRING },
                      timeSec: { type: Type.NUMBER },
                      category: {
                        type: Type.STRING,
                        enum: [
                          'facial_expression',
                          'eye_movement',
                          'skin_colour',
                          'temporal_motion',
                          'deepfake_indicator',
                          'quality',
                        ],
                      },
                      observation: { type: Type.STRING },
                      severity: { type: Type.STRING, enum: ['info', 'low', 'medium', 'high'] },
                    },
                    required: ['timestamp', 'timeSec', 'category', 'observation', 'severity'],
                  },
                },
                classificationBreakdown: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      label: { type: Type.STRING },
                      value: { type: Type.NUMBER },
                    },
                    required: ['label', 'value'],
                  },
                },
                limitations: { type: Type.ARRAY, items: { type: Type.STRING } },
                finalSummary: { type: Type.STRING },
              },
              required: [
                'verdict',
                'integrityScore',
                'confidenceScore',
                'confidenceExplanation',
                'riskLevel',
                'facesDetected',
                'estimatedFaceCount',
                'faceConsistencyAcrossFrames',
                'facialExpressionPoints',
                'eyeMovementPoints',
                'skinColorSignalPoints',
                'temporalMotionPoints',
                'deepfakeIndicatorPoints',
                'detectedDeepfakeIndicators',
                'frameLevelFindings',
                'classificationBreakdown',
                'limitations',
                'finalSummary',
              ],
            },
          },
        })
      );

      const text = response.text?.trim();
      if (!text) {
        return res.status(502).json({ error: 'Empty response from video analysis model.' });
      }

      const parsed = JSON.parse(text);
      const integrityScore = Math.max(0, Math.min(100, Math.round(Number(parsed.integrityScore) || 0)));
      const confidenceScore = Math.max(0, Math.min(100, Math.round(Number(parsed.confidenceScore) || 0)));

      return res.json({
        ...parsed,
        integrityScore,
        confidenceScore,
        classificationBreakdown: normalizeClassification(parsed.classificationBreakdown, integrityScore),
      });
    } catch (error: unknown) {
      return sendRouteError(res, error, 'Video Analysis Error');
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Vastav AI server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
