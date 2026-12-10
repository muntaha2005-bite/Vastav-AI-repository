import { jsPDF } from 'jspdf';
import {
  formatDuration,
  formatFileSize,
  type MultimodalReport,
} from '../types/reports';

export interface ForensicReportData {
  fileName: string;
  fileType: string;
  fileSizeBytes: number;
  score: number;
  verdict: 'SECURE' | 'SUSPICIOUS' | 'MANIPULATED';
  confidence: number;
  riskLevel: 'Low' | 'Medium' | 'High' | 'Critical';
  findings: string[];
  simpleExplanation: string;
  scannedAt?: Date;
}

const LOGO_URL = '/assets/aistudio/WhatsApp_Image_2026-12-10_at_12.11.31_AM_9ac23b12.jpeg';

async function loadMonochromeCircularLogoDataUrl(): Promise<string | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    const timeout = window.setTimeout(() => resolve(null), 3000);

    img.onload = () => {
      window.clearTimeout(timeout);
      try {
        const size = 240;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(null);
          return;
        }

        ctx.beginPath();
        ctx.arc(size / 2, size / 2, size / 2, 0, Math.PI * 2);
        ctx.closePath();
        ctx.clip();
        ctx.drawImage(img, 0, 0, size, size);

        // Convert every pixel strictly to grayscale (zero color)
        const imageData = ctx.getImageData(0, 0, size, size);
        const pixels = imageData.data;
        for (let i = 0; i < pixels.length; i += 4) {
          const lum = Math.round(
            0.299 * pixels[i] + 0.587 * pixels[i + 1] + 0.114 * pixels[i + 2]
          );
          pixels[i] = lum;
          pixels[i + 1] = lum;
          pixels[i + 2] = lum;
        }
        ctx.putImageData(imageData, 0, 0);

        resolve(canvas.toDataURL('image/png'));
      } catch {
        resolve(null);
      }
    };

    img.onerror = () => {
      window.clearTimeout(timeout);
      resolve(null);
    };

    img.src = LOGO_URL;
  });
}

function getIncidentClassification(verdict: ForensicReportData['verdict']): string {
  switch (verdict) {
    case 'MANIPULATED':
      return 'Suspected Synthetic / Deepfake Media Manipulation (Digital Forgery / Impersonation)';
    case 'SUSPICIOUS':
      return 'Suspected Media Alteration — Preliminary Anomalies Requiring Detailed Investigation';
    case 'SECURE':
      return 'Digital Media Authenticity Verification — No Synthetic Manipulation Detected';
  }
}

export function downloadReportJson(report: MultimodalReport): void {
  const jsonText = JSON.stringify(report, null, 2);
  const blob = new Blob([jsonText], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `VASTAV_AI_${report.analysisType.toUpperCase()}_REPORT_${report.reportId}.json`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function exportMultimodalReportPdf(report: MultimodalReport): Promise<void> {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'pt',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 42;
  const contentWidth = pageWidth - margin * 2;
  const scannedDate = new Date(report.createdAt);
  const logoDataUrl = await loadMonochromeCircularLogoDataUrl();

  const drawPageBorder = () => {
    doc.setDrawColor(0, 0, 0);
    doc.setLineWidth(1);
    doc.rect(24, 24, pageWidth - 48, pageHeight - 48);
  };

  const ensureSpace = (requiredHeight: number, currentY: number): number => {
    if (currentY + requiredHeight > pageHeight - 58) {
      doc.addPage();
      drawPageBorder();
      return margin + 18;
    }
    return currentY;
  };

  drawPageBorder();

  const typeLabel =
    report.analysisType === 'image'
      ? 'IMAGE ANALYSIS REPORT'
      : report.analysisType === 'audio'
      ? 'AUDIO ANALYSIS REPORT'
      : 'VIDEO ANALYSIS REPORT';

  let y = 38;
  if (logoDataUrl) {
    doc.addImage(logoDataUrl, 'PNG', margin, y, 54, 54);
  }

  doc.setTextColor(0, 0, 0);
  doc.setFont('times', 'bold');
  doc.setFontSize(14.5);
  doc.text(`VASTAV AI — INDIVIDUAL ${typeLabel}`, pageWidth / 2 + 16, y + 18, { align: 'center' });

  doc.setFont('times', 'bold');
  doc.setFontSize(9.5);
  doc.text(
    'DIGITAL FORENSIC VERIFICATION & SIGNAL TELEMETRY ANNEXURE (MONOCHROME OFFICIAL COPY)',
    pageWidth / 2 + 16,
    y + 33,
    { align: 'center' }
  );

  doc.setFont('times', 'normal');
  doc.setFontSize(8.8);
  doc.text(
    `Report ID: ${report.reportId}  |  Generated: ${scannedDate.toLocaleString()}`,
    pageWidth / 2 + 16,
    y + 47,
    { align: 'center' }
  );

  y += 64;
  doc.setDrawColor(0, 0, 0);
  doc.setLineWidth(1.5);
  doc.line(margin, y, pageWidth - margin, y);
  doc.setLineWidth(0.5);
  doc.line(margin, y + 3, pageWidth - margin, y + 3);
  y += 14;

  const drawSectionHeader = (title: string) => {
    y = ensureSpace(28, y);
    doc.setFillColor(240, 240, 240);
    doc.setDrawColor(0, 0, 0);
    doc.setLineWidth(0.75);
    doc.rect(margin, y, contentWidth, 20, 'FD');
    doc.setTextColor(0, 0, 0);
    doc.setFont('times', 'bold');
    doc.setFontSize(9.5);
    doc.text(title, margin + 8, y + 13.5);
    y += 20;
  };

  const drawRow = (label: string, value: string) => {
    const labelColW = 185;
    const valueColW = contentWidth - labelColW;
    doc.setFont('times', 'normal');
    doc.setFontSize(9.2);
    const wrapped = doc.splitTextToSize(value || 'N/A', valueColW - 14);
    const rowH = Math.max(20, wrapped.length * 12.5 + 9);
    y = ensureSpace(rowH + 4, y);
    doc.setDrawColor(0, 0, 0);
    doc.setLineWidth(0.5);
    doc.rect(margin, y, labelColW, rowH);
    doc.rect(margin + labelColW, y, valueColW, rowH);
    doc.setFont('times', 'bold');
    doc.text(label, margin + 7, y + 13.5);
    doc.setFont('times', 'normal');
    doc.text(wrapped, margin + labelColW + 7, y + 13.5);
    y += rowH;
  };

  const drawTextBox = (text: string, italic = false) => {
    doc.setFont('times', italic ? 'italic' : 'normal');
    doc.setFontSize(9.3);
    const lines = doc.splitTextToSize(text || 'N/A', contentWidth - 16);
    const boxH = Math.max(26, lines.length * 13 + 12);
    y = ensureSpace(boxH + 4, y);
    doc.setDrawColor(0, 0, 0);
    doc.setLineWidth(0.5);
    doc.rect(margin, y, contentWidth, boxH);
    doc.text(lines, margin + 8, y + 14.5);
    y += boxH;
  };

  // Section 1: Registration & Determination
  drawSectionHeader('SECTION I — REPORT IDENTIFICATION & DETERMINATION');
  drawRow('Report ID', report.reportId);
  drawRow('Analysis Type', typeLabel);
  drawRow('Input File Name', report.fileName);
  drawRow('Media Format / Size', `${report.fileType} (${formatFileSize(report.fileSizeBytes)})`);
  drawRow('Analysis Date & Time', scannedDate.toLocaleString());
  drawRow('Final Result / Verdict', `[ ${report.verdict} ] — Risk Level: ${report.riskLevel.toUpperCase()}`);
  drawRow('Integrity Index', `${report.integrityScore}%`);
  drawRow('Model Confidence', `${report.confidenceScore}% — ${report.confidenceExplanation}`);
  if (report.classificationBreakdown.length > 0) {
    drawRow(
      'Classification Breakdown',
      report.classificationBreakdown.map((c) => `${c.label}: ${c.value}%`).join('  |  ')
    );
  }
  y += 10;

  if (report.analysisType === 'image') {
    drawSectionHeader('SECTION II — UPLOADED IMAGE INFORMATION & QUALITY');
    drawRow('Resolution / Aspect Ratio', `${report.imageInfo.width} x ${report.imageInfo.height} px (${report.imageInfo.aspectRatio})`);
    drawRow('Quality Grade', report.imageQualityAssessment.grade);
    drawRow(
      'Measured Pixel Metrics',
      `Brightness: ${report.imageQualityAssessment.brightness}/255 | Contrast: ${report.imageQualityAssessment.contrast} | Sharpness: ${report.imageQualityAssessment.sharpness}/100 | Compression Blockiness: ${report.imageQualityAssessment.blockinessIndex}/100`
    );
    drawRow('Image Quality Notes', report.imageQualityAssessment.notes);
    y += 10;

    drawSectionHeader('SECTION III — FACE DETECTION, EXPRESSIONS & VISUAL FEATURES');
    drawRow(
      'Face Detection Result',
      `${report.faceDetection.facesDetected ? `Detected (${report.faceDetection.estimatedFaceCount})` : 'No face detected'} — ${report.faceDetection.summary}`
    );
    drawRow('Facial Expressions', report.facialExpressions.summary);
    drawRow('Visible Facial Movements', report.facialExpressions.visibleMovements);
    if (report.facialExpressions.observations.length > 0) {
      drawRow('Expression Observations', report.facialExpressions.observations.join('; '));
    }
    drawRow(
      'Skin-Colour Distribution',
      `Skin-tone ROI: ${report.visualFeatureAnalysis.skinPixelRatio}% | Luminance Std: ${report.visualFeatureAnalysis.skinColorVariance} — ${report.visualFeatureAnalysis.skinColorDistribution}`
    );
    drawRow('Lighting & Texture', report.visualFeatureAnalysis.lightingAndTexture);
    y += 10;

    drawSectionHeader('SECTION IV — DETECTED ANOMALIES');
    const anomalies = report.detectedAnomalies.length
      ? report.detectedAnomalies
      : ['No suspicious visual inconsistencies or manipulation artifacts were identified.'];
    anomalies.forEach((a, i) => drawTextBox(`${i + 1}. ${a}`));
    y += 10;
  } else if (report.analysisType === 'audio') {
    drawSectionHeader('SECTION II — AUDIO FILE DETAILS & QUALITY METRICS');
    drawRow('Duration', `${formatDuration(report.audioDetails.durationSec)} (${report.audioDetails.durationSec}s)`);
    drawRow('Sample Rate / Channels', `${report.audioDetails.sampleRate} Hz | ${report.audioDetails.channels} ch`);
    drawRow(
      'Audio Quality & Levels',
      `Grade: ${report.audioQuality.grade} | Mean Volume: ${report.audioQuality.meanVolumeDb} dBFS | Peak: ${report.audioQuality.peakDb} dBFS | Dynamic Range: ${report.audioQuality.dynamicRangeDb} dB | Clipping: ${report.audioQuality.clippingRatio}%`
    );
    drawRow('Quality Assessment', report.audioQuality.notes);
    y += 10;

    drawSectionHeader('SECTION III — TRANSCRIBED SPEECH');
    drawTextBox(
      report.transcribedSpeech.available
        ? `[Language: ${report.transcribedSpeech.languageHint} | Words: ${report.transcribedSpeech.wordCount}]\n${report.transcribedSpeech.text}`
        : report.transcribedSpeech.note || 'No intelligible speech transcribed.'
    );
    y += 10;

    drawSectionHeader('SECTION IV — PITCH, SPEAKING RATE, PAUSES & BACKGROUND NOISE');
    drawRow(
      'Pitch & Frequency (F0)',
      `${
        report.pitchAndFrequency.estimatedMeanHz
          ? `Mean ${report.pitchAndFrequency.estimatedMeanHz} Hz (Range ${report.pitchAndFrequency.estimatedMinHz}–${report.pitchAndFrequency.estimatedMaxHz} Hz, Std ${report.pitchAndFrequency.pitchVariationHz} Hz)`
          : 'Pitch F0 unavailable (insufficient voiced segments)'
      } — ${report.pitchAndFrequency.observations}`
    );
    drawRow(
      'Speaking Rate',
      `${report.speakingRate.estimatedWpm ? `~${report.speakingRate.estimatedWpm} WPM` : 'N/A'} — ${report.speakingRate.assessment}`
    );
    drawRow(
      'Pauses & Speech Patterns',
      `Pauses: ${report.pausesAndSpeechPatterns.pauseCount} (Total ${report.pausesAndSpeechPatterns.totalPauseDurationSec}s, Avg ${report.pausesAndSpeechPatterns.averagePauseDurationSec}s, Active Speech ${report.pausesAndSpeechPatterns.activeSpeechDurationSec}s) — ${report.pausesAndSpeechPatterns.observations}`
    );
    drawRow(
      'Background Noise',
      `Level: ${report.backgroundNoiseAssessment.level} | Noise Floor: ${report.backgroundNoiseAssessment.estimatedNoiseFloorDb} dBFS | Est. SNR: ${report.backgroundNoiseAssessment.estimatedSnrDb} dB — ${report.backgroundNoiseAssessment.observations}`
    );
    y += 10;

    drawSectionHeader('SECTION V — POSSIBLE SYNTHETIC-AUDIO INDICATORS');
    drawRow('Indicators Detected', report.syntheticAudioIndicators.detected ? 'YES — Review Evidence' : 'None Confirmed');
    drawRow('Supporting Evidence', report.syntheticAudioIndicators.evidence);
    if (report.syntheticAudioIndicators.indicators.length > 0) {
      report.syntheticAudioIndicators.indicators.forEach((ind, i) => drawTextBox(`${i + 1}. ${ind}`));
    }
    y += 10;
  } else {
    drawSectionHeader('SECTION II — VIDEO FILE DETAILS & FACE DETECTION');
    drawRow('Duration / Resolution', `${formatDuration(report.videoFileDetails.durationSec)} (${report.videoFileDetails.durationSec}s) | ${report.videoFileDetails.width} x ${report.videoFileDetails.height} px`);
    drawRow(
      'Frame Rate & Sampling',
      `${report.videoFileDetails.estimatedFps ? `~${report.videoFileDetails.estimatedFps} fps` : 'FPS not exposed'} (${report.videoFileDetails.fpsNote}) | ${report.videoFileDetails.keyframesAnalyzed} keyframes & ${report.videoFileDetails.temporalSamplesAnalyzed} temporal samples`
    );
    drawRow(
      'Face Detection Result',
      `${report.faceDetectionResult.facesDetected ? `Detected (${report.faceDetectionResult.estimatedFaceCount})` : 'No face detected'} — ${report.faceDetectionResult.consistencyAcrossFrames}`
    );
    y += 10;

    drawSectionHeader('SECTION III — FACIAL EXPRESSION ANALYSIS');
    drawRow('Eyebrow Movement', report.facialExpressionAnalysis.eyebrowMovement);
    drawRow('Eye Opening & Closing', report.facialExpressionAnalysis.eyeOpeningClosing);
    drawRow('Blinking Frequency', report.facialExpressionAnalysis.blinkingFrequency);
    drawRow('Mouth & Lip Movement', report.facialExpressionAnalysis.mouthAndLipMovement);
    drawRow('Lip Synchronization', report.facialExpressionAnalysis.lipSyncObservation);
    drawRow('Smiling / Frowning', report.facialExpressionAnalysis.smilingFrowning);
    drawRow('Head & Facial Muscles', `${report.facialExpressionAnalysis.headMovement} | ${report.facialExpressionAnalysis.facialMuscleNotes}`);
    drawRow('Expression Summary', report.facialExpressionAnalysis.summary);
    y += 10;

    drawSectionHeader('SECTION IV — EYE MOVEMENT ANALYSIS');
    drawRow('Eye Position & Gaze', report.eyeMovementAnalysis.eyePositionAndGaze);
    drawRow('Inter-Frame Eye Movement', report.eyeMovementAnalysis.interFrameMovement);
    drawRow('Blinking & Closure Duration', `${report.eyeMovementAnalysis.blinkingFrequency} | Closure: ${report.eyeMovementAnalysis.eyeClosureDuration}`);
    drawRow('Gaze Stability', report.eyeMovementAnalysis.gazeStability);
    drawRow('Eye-Region Inconsistencies', report.eyeMovementAnalysis.eyeRegionInconsistencies);
    drawTextBox(`Scientific Notice: ${report.eyeMovementAnalysis.scientificDisclaimer}`, true);
    y += 10;

    drawSectionHeader('SECTION V — SKIN COLOUR & BLOOD-FLOW-RELATED SIGNAL (rPPG)');
    drawRow('RGB Channel Variations', report.skinColorAndBloodFlowSignal.rgbChannelVariations);
    drawRow('Green-Channel Temporal Signal', report.skinColorAndBloodFlowSignal.greenChannelTemporalNotes);
    drawRow('Facial Region & Lighting', `${report.skinColorAndBloodFlowSignal.facialRegionColorChanges} | Exposure: ${report.skinColorAndBloodFlowSignal.lightingAndExposureNotes}`);
    drawRow('Temporal Colour Consistency', report.skinColorAndBloodFlowSignal.temporalColorConsistency);
    drawRow(
      'Estimated Optical rPPG Pulse',
      report.skinColorAndBloodFlowSignal.rppgSupported && report.skinColorAndBloodFlowSignal.estimatedPulseBpm
        ? `~${report.skinColorAndBloodFlowSignal.estimatedPulseBpm} BPM equivalent (Spectral SNR: ${report.skinColorAndBloodFlowSignal.rppgSnr}) — ${report.skinColorAndBloodFlowSignal.rppgStatusNote}`
        : `Unavailable / Insufficient Signal Quality — ${report.skinColorAndBloodFlowSignal.rppgStatusNote}`
    );
    drawTextBox(`Medical & Optical Disclaimer: ${report.skinColorAndBloodFlowSignal.medicalDisclaimer}`, true);
    y += 10;

    drawSectionHeader('SECTION VI — TEMPORAL, MOTION & DEEPFAKE MANIPULATION ANALYSIS');
    drawRow('Frame-to-Frame Consistency', report.temporalAndMotionAnalysis.frameToFrameConsistency);
    drawRow('Movement Continuity', `${report.temporalAndMotionAnalysis.movementContinuity} (Mean motion delta: ${report.temporalAndMotionAnalysis.meanMotionDelta}, Sudden transitions: ${report.temporalAndMotionAnalysis.suddenTransitionCount})`);
    drawRow('Sudden Changes & Transitions', `${report.temporalAndMotionAnalysis.suddenAppearanceChanges} | ${report.temporalAndMotionAnalysis.unnaturalTransitions}`);
    drawRow('Blending & Facial Boundaries', `${report.deepfakeManipulationIndicators.blendingInconsistencies} | ${report.deepfakeManipulationIndicators.facialBoundaryAnomalies}`);
    drawRow('Texture, Eye & Mouth Anomalies', `${report.deepfakeManipulationIndicators.textureAbnormalities} | ${report.deepfakeManipulationIndicators.eyeMouthAnomalies}`);
    drawRow('Multi-Indicator Assessment', report.deepfakeManipulationIndicators.multiIndicatorAssessment);
    y += 10;

    drawSectionHeader('SECTION VII — FRAME-LEVEL FINDINGS WITH TIMESTAMPS');
    if (report.frameLevelFindings.length === 0) {
      drawTextBox('No timestamped frame-level anomalies were recorded.');
    } else {
      report.frameLevelFindings.forEach((f) => {
        drawTextBox(`[${f.timestamp}] (${f.category.replace(/_/g, ' ').toUpperCase()} | ${f.severity.toUpperCase()}) — ${f.observation}`);
      });
    }
    y += 10;
  }

  // Final Summary (& Limitations for Image/Audio reports only)
  drawSectionHeader(
    report.analysisType === 'video'
      ? 'FINAL ANALYSIS SUMMARY'
      : 'FINAL ANALYSIS SUMMARY & TECHNICAL LIMITATIONS'
  );
  drawRow('Final Summary', report.finalSummary);
  if (report.analysisType !== 'video') {
    const limText = report.limitations.length
      ? report.limitations.map((l, idx) => `(${idx + 1}) ${l}`).join('  ')
      : 'Standard automated multimodal analysis constraints apply.';
    drawRow('Technical Limitations', limText);
  }

  // Page footer
  const pageCount = doc.getNumberOfPages();
  for (let p = 1; p <= pageCount; p++) {
    doc.setPage(p);
    doc.setTextColor(60, 60, 60);
    doc.setFont('times', 'normal');
    doc.setFontSize(8);
    doc.text(
      `VASTAV AI — ${typeLabel} (${report.reportId})  |  MONOCHROME OFFICIAL COPY`,
      margin,
      pageHeight - 32
    );
    doc.text(`Page ${p} of ${pageCount}`, pageWidth - margin, pageHeight - 32, { align: 'right' });
  }

  doc.save(`VASTAV_AI_${report.analysisType.toUpperCase()}_REPORT_${report.reportId}.pdf`);
}

export async function exportForensicReportPdf(data: ForensicReportData): Promise<void> {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'pt',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 42;
  const contentWidth = pageWidth - margin * 2;
  const scannedDate = data.scannedAt ?? new Date();
  const firNumber = `VST/FIR/${scannedDate.getFullYear()}/${scannedDate.getTime().toString(36).toUpperCase()}`;

  const logoDataUrl = await loadMonochromeCircularLogoDataUrl();

  const ensureSpace = (requiredHeight: number, currentY: number): number => {
    if (currentY + requiredHeight > pageHeight - 58) {
      doc.addPage();
      drawPageBorder();
      return margin + 18;
    }
    return currentY;
  };

  const drawPageBorder = () => {
    doc.setDrawColor(0, 0, 0);
    doc.setLineWidth(1);
    doc.rect(24, 24, pageWidth - 48, pageHeight - 48);
  };

  drawPageBorder();

  let y = 38;

  if (logoDataUrl) {
    doc.addImage(logoDataUrl, 'PNG', margin, y, 58, 58);
  }

  doc.setTextColor(0, 0, 0);
  doc.setFont('times', 'bold');
  doc.setFontSize(15);
  doc.text('FIRST INFORMATION REPORT (F.I.R.)', pageWidth / 2 + 16, y + 18, {
    align: 'center',
  });

  doc.setFont('times', 'bold');
  doc.setFontSize(10);
  doc.text(
    'DIGITAL FORENSIC & NEURAL SIGNATURE REPORT (EXTERNAL ANNEXURE)',
    pageWidth / 2 + 16,
    y + 34,
    { align: 'center' }
  );

  doc.setFont('times', 'normal');
  doc.setFontSize(9);
  doc.text(
    'Issued by: VASTAV AI — SHIELD OF TRUTH  |  Detect. Investigate. Verify. Protect.',
    pageWidth / 2 + 16,
    y + 49,
    { align: 'center' }
  );

  y += 68;

  doc.setDrawColor(0, 0, 0);
  doc.setLineWidth(1.5);
  doc.line(margin, y, pageWidth - margin, y);
  doc.setLineWidth(0.5);
  doc.line(margin, y + 3, pageWidth - margin, y + 3);
  y += 16;

  const drawSectionHeader = (title: string) => {
    y = ensureSpace(28, y);
    doc.setFillColor(240, 240, 240);
    doc.setDrawColor(0, 0, 0);
    doc.setLineWidth(0.75);
    doc.rect(margin, y, contentWidth, 20, 'FD');

    doc.setTextColor(0, 0, 0);
    doc.setFont('times', 'bold');
    doc.setFontSize(10);
    doc.text(title, margin + 8, y + 13.5);
    y += 20;
  };

  const drawFirRow = (num: string, label: string, value: string) => {
    const labelColW = 195;
    const valueColW = contentWidth - labelColW;

    doc.setFont('times', 'normal');
    doc.setFontSize(9.5);
    const wrappedValue = doc.splitTextToSize(value || 'N/A', valueColW - 14);
    const rowHeight = Math.max(22, wrappedValue.length * 13 + 10);

    y = ensureSpace(rowHeight + 4, y);

    doc.setDrawColor(0, 0, 0);
    doc.setLineWidth(0.5);
    doc.rect(margin, y, labelColW, rowHeight);
    doc.rect(margin + labelColW, y, valueColW, rowHeight);

    doc.setTextColor(0, 0, 0);
    doc.setFont('times', 'bold');
    doc.setFontSize(9.5);
    doc.text(`${num}. ${label}`, margin + 7, y + 14.5);

    doc.setFont('times', 'normal');
    doc.text(wrappedValue, margin + labelColW + 7, y + 14.5);

    y += rowHeight;
  };

  drawSectionHeader('SECTION I — REPORT REGISTRATION PARTICULARS');
  drawFirRow('1', 'F.I.R. / Reference Number', firNumber);
  drawFirRow('2', 'Date & Time of Recording', scannedDate.toLocaleString());
  drawFirRow('3', 'Forensic Reporting Unit', 'Vastav AI — Shield of Truth (Neural Verification Node)');
  drawFirRow('4', 'Nature of Incident / Category', getIncidentClassification(data.verdict));

  y += 12;

  const fileSizeLabel =
    data.fileSizeBytes >= 1024 * 1024
      ? `${(data.fileSizeBytes / (1024 * 1024)).toFixed(2)} MB (${data.fileSizeBytes.toLocaleString()} bytes)`
      : `${Math.max(1, Math.round(data.fileSizeBytes / 1024))} KB (${data.fileSizeBytes.toLocaleString()} bytes)`;

  drawSectionHeader('SECTION II — PARTICULARS OF SUBMITTED DIGITAL EXHIBIT');
  drawFirRow('5', 'Exhibit / Source File Name', data.fileName || 'Unnamed Media Asset');
  drawFirRow('6', 'Media Format / MIME Type', data.fileType || 'Unspecified');
  drawFirRow('7', 'Recorded Asset Size', fileSizeLabel);
  drawFirRow('8', 'Verification Protocol', 'Multi-Modal Neural Forensic Analysis (Gemini 4 Flash)');

  y += 12;

  const normalizedConfidence =
    data.confidence <= 1 ? data.confidence * 100 : Math.min(100, data.confidence);
  const clampedScore = Math.max(0, Math.min(100, Number(data.score) || 0));

  drawSectionHeader('SECTION III — FORENSIC DETERMINATION & TECHNICAL METRICS');
  drawFirRow('9', 'Forensic Verdict', `[ ${data.verdict} ]`);
  drawFirRow('10', 'Assessed Risk Level', data.riskLevel.toUpperCase());
  drawFirRow('11', 'Neural Integrity Index', `${clampedScore.toFixed(0)} / 100 (${clampedScore.toFixed(0)}%)`);
  drawFirRow('12', 'Probe Certainty Level', `${normalizedConfidence.toFixed(1)}%`);

  y += 12;

  drawSectionHeader('SECTION IV — STATEMENT OF FORENSIC SUMMARY (ITEM 13)');
  doc.setFont('times', 'normal');
  doc.setFontSize(10);
  const summaryLines = doc.splitTextToSize(
    data.simpleExplanation || 'No narrative summary recorded.',
    contentWidth - 18
  );
  const summaryHeight = Math.max(44, summaryLines.length * 14 + 18);
  y = ensureSpace(summaryHeight + 6, y);

  doc.setDrawColor(0, 0, 0);
  doc.setLineWidth(0.5);
  doc.rect(margin, y, contentWidth, summaryHeight);
  doc.setTextColor(0, 0, 0);
  doc.text(summaryLines, margin + 9, y + 16);
  y += summaryHeight + 12;

  drawSectionHeader('SECTION V — RECORDED FORENSIC MARKERS & OBSERVATIONS (ITEM 14)');
  const findings = data.findings?.length
    ? data.findings
    : ['No distinct synthetic anomalies were flagged during automated inspection.'];

  findings.forEach((finding, index) => {
    doc.setFont('times', 'normal');
    doc.setFontSize(9.5);
    const labelPrefix = `14.${index + 1}  `;
    const wrappedFinding = doc.splitTextToSize(`${labelPrefix}${finding}`, contentWidth - 18);
    const boxHeight = Math.max(24, wrappedFinding.length * 13.5 + 12);

    y = ensureSpace(boxHeight + 4, y);
    doc.setDrawColor(0, 0, 0);
    doc.setLineWidth(0.5);
    doc.rect(margin, y, contentWidth, boxHeight);

    doc.setTextColor(0, 0, 0);
    doc.text(wrappedFinding, margin + 9, y + 15);
    y += boxHeight;
  });

  y += 14;

  const sigBlockHeight = 118;
  y = ensureSpace(sigBlockHeight + 10, y);

  drawSectionHeader('SECTION VI — CERTIFICATION & AUTHORIZED SIGNATURES (ITEM 15)');
  doc.setDrawColor(0, 0, 0);
  doc.setLineWidth(0.5);
  doc.rect(margin, y, contentWidth, 98);

  doc.setTextColor(0, 0, 0);
  doc.setFont('times', 'italic');
  doc.setFontSize(8.8);
  const certText = doc.splitTextToSize(
    'Certified that the digital exhibit described above was inspected via the Vastav AI forensic pipeline. This monochrome F.I.R. annexure records the exact automated neural signature output generated at the stated date and time for official documentation and chain-of-custody reference.',
    contentWidth - 18
  );
  doc.text(certText, margin + 9, y + 15);

  const sigLineY = y + 68;
  const colMid = margin + contentWidth / 2;

  doc.setLineWidth(0.5);
  doc.line(margin + 16, sigLineY, colMid - 18, sigLineY);
  doc.line(colMid + 18, sigLineY, pageWidth - margin - 16, sigLineY);

  doc.setFont('times', 'bold');
  doc.setFontSize(8.5);
  doc.text('Signature of Complainant / Submitting Officer', margin + 16, sigLineY + 12);
  doc.text('Signature of Forensic Analyst / Verifying Officer', colMid + 18, sigLineY + 12);

  doc.setFont('times', 'normal');
  doc.setFontSize(8);
  doc.text('Name / Rank / Badge No.: _____________________', margin + 16, sigLineY + 23);
  doc.text('Seal / Unit: Vastav AI — Shield of Truth', colMid + 18, sigLineY + 23);

  const pageCount = doc.getNumberOfPages();
  for (let p = 1; p <= pageCount; p++) {
    doc.setPage(p);
    doc.setTextColor(60, 60, 60);
    doc.setFont('times', 'normal');
    doc.setFontSize(8);
    doc.text(
      `VASTAV AI — F.I.R. DIGITAL FORENSIC RECORD (${firNumber})  |  MONOCHROME OFFICIAL COPY`,
      margin,
      pageHeight - 32
    );
    doc.text(`Page ${p} of ${pageCount}`, pageWidth - margin, pageHeight - 32, {
      align: 'right',
    });
  }

  const timestamp = scannedDate.toISOString().replace(/[:.]/g, '-');
  doc.save(`VASTAV_AI_FIR_REPORT_${timestamp}.pdf`);
}
