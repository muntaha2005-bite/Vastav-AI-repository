import {
  collection,
  deleteDoc,
  doc,
  DocumentData,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  QueryDocumentSnapshot,
  serverTimestamp,
  setDoc,
  startAfter,
  Timestamp,
  where,
  writeBatch,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from './firebase';
import type {
  AnalysisType,
  AudioAnalysisReport,
  ImageAnalysisReport,
  MultimodalReport,
  VideoAnalysisReport,
} from '../types/reports';

export interface ScanRecord {
  id: string;
  userId: string;
  fileName: string;
  fileType: string;
  verdict: 'SECURE' | 'SUSPICIOUS' | 'MANIPULATED';
  score: number;
  confidence: number;
  riskLevel: 'Low' | 'Medium' | 'High' | 'Critical';
  findings: string[];
  simpleExplanation?: string;
  createdAt: string;
  pendingSync?: boolean;
}

export interface ScanPageResult {
  items: ScanRecord[];
  lastDoc: QueryDocumentSnapshot<DocumentData> | null;
  hasMore: boolean;
}

const LEGACY_SCANS_COLLECTION = 'scans';
const PAGE_SIZE = 50;
const PENDING_EVENT = 'vastav:pending-scans-updated';

function userScansCollection(userId: string) {
  return collection(db, 'users', userId, 'scans');
}

function userReportsCollection(userId: string) {
  return collection(db, 'users', userId, 'reports');
}

function pendingKey(userId: string) {
  return `vastav_pending_scans_v1_${userId}`;
}

function pendingReportsKey(userId: string) {
  return `vastav_pending_reports_v1_${userId}`;
}

function sanitizeId(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
  return cleaned.length > 0 ? cleaned : `scan_${Date.now()}`;
}

function toIsoDate(value: unknown): string {
  if (value instanceof Timestamp) {
    return value.toDate().toISOString();
  }
  if (
    value &&
    typeof value === 'object' &&
    'toDate' in value &&
    typeof (value as { toDate: () => Date }).toDate === 'function'
  ) {
    return (value as { toDate: () => Date }).toDate().toISOString();
  }
  if (typeof value === 'string' && value.length > 0) {
    return value;
  }
  return new Date().toISOString();
}

function mapDocToScan(
  docSnap: QueryDocumentSnapshot<DocumentData>,
  fallbackUserId: string
): ScanRecord {
  const data = docSnap.data();
  return {
    id: String(data.id ?? docSnap.id),
    userId: String(data.userId ?? fallbackUserId),
    fileName: String(data.fileName ?? 'Untitled'),
    fileType: String(data.fileType ?? 'image/jpeg'),
    verdict: (data.verdict as ScanRecord['verdict']) ?? 'SUSPICIOUS',
    score: Number(data.score ?? 0),
    confidence: Number(data.confidence ?? 0),
    riskLevel: (data.riskLevel as ScanRecord['riskLevel']) ?? 'Medium',
    findings: Array.isArray(data.findings) ? data.findings.map(String) : [],
    simpleExplanation:
      typeof data.simpleExplanation === 'string' ? data.simpleExplanation : '',
    createdAt: toIsoDate(data.createdAt),
    pendingSync: false,
  };
}

function readPendingScans(userId: string): ScanRecord[] {
  try {
    const raw = window.localStorage.getItem(pendingKey(userId));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.map((item) => ({ ...item, pendingSync: true }))
      : [];
  } catch {
    return [];
  }
}

function writePendingScans(userId: string, items: ScanRecord[]): void {
  try {
    if (items.length === 0) {
      window.localStorage.removeItem(pendingKey(userId));
    } else {
      window.localStorage.setItem(pendingKey(userId), JSON.stringify(items));
    }
  } catch {
    // ignore storage quota errors
  }
  window.dispatchEvent(new CustomEvent(PENDING_EVENT));
}

function readPendingReports(userId: string): MultimodalReport[] {
  try {
    const raw = window.localStorage.getItem(pendingReportsKey(userId));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.map((item) => ({ ...item, pendingSync: true }))
      : [];
  } catch {
    return [];
  }
}

function writePendingReports(userId: string, items: MultimodalReport[]): void {
  try {
    if (items.length === 0) {
      window.localStorage.removeItem(pendingReportsKey(userId));
    } else {
      window.localStorage.setItem(pendingReportsKey(userId), JSON.stringify(items.slice(0, 20)));
    }
  } catch {
    // ignore storage quota errors
  }
}

const E164_PHONE_REGEX = /^\+[1-9]\d{6,14}$/;

function isVerifiedAccount(): boolean {
  const currentUser = auth.currentUser;
  return Boolean(currentUser && (currentUser.emailVerified || currentUser.phoneNumber));
}

async function ensureOwnerProfileDoc(): Promise<void> {
  const currentUser = auth.currentUser;
  if (!currentUser || !isVerifiedAccount() || (!currentUser.email && !currentUser.phoneNumber)) {
    return;
  }

  const userRef = doc(db, 'users', currentUser.uid);
  const path = `users/${currentUser.uid}`;
  try {
    const snap = await getDoc(userRef);
    if (!snap.exists()) {
      const displayName = (
        currentUser.displayName?.trim() ||
        currentUser.email?.split('@')[0] ||
        currentUser.phoneNumber ||
        'Forensic Analyst'
      ).slice(0, 120);
      const payload: Record<string, unknown> = {
        uid: currentUser.uid,
        displayName,
        circuitMotion: true,
        cursorReticle: true,
        createdAt: serverTimestamp(),
        lastLoginAt: serverTimestamp(),
      };
      if (currentUser.email) {
        payload.email = currentUser.email.slice(0, 256);
      }
      if (currentUser.phoneNumber && E164_PHONE_REGEX.test(currentUser.phoneNumber)) {
        payload.phoneNumber = currentUser.phoneNumber.slice(0, 32);
      }
      if (currentUser.photoURL) {
        payload.photoURL = currentUser.photoURL.slice(0, 500);
      }
      await setDoc(userRef, payload);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

function clampScanRecord(
  scan: Omit<ScanRecord, 'createdAt'> & { createdAt?: string },
  uid: string
): ScanRecord {
  return {
    id: sanitizeId(scan.id),
    userId: uid,
    fileName: String(scan.fileName || 'media_file').slice(0, 256),
    fileType: String(scan.fileType || 'application/octet-stream').slice(0, 128),
    verdict: scan.verdict,
    score: Math.max(0, Math.min(100, Number(scan.score) || 0)),
    confidence: Math.max(0, Math.min(100, Number(scan.confidence) || 0)),
    riskLevel: scan.riskLevel,
    findings: (Array.isArray(scan.findings) ? scan.findings : [])
      .slice(0, 25)
      .map((item) => String(item).slice(0, 500)),
    simpleExplanation: String(scan.simpleExplanation ?? '').slice(0, 2000),
    createdAt: scan.createdAt ?? new Date().toISOString(),
  };
}

function stripUndefinedDeep<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => stripUndefinedDeep(item)) as unknown as T;
  }
  if (value !== null && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v !== undefined) {
        out[k] = stripUndefinedDeep(v);
      }
    }
    return out as T;
  }
  return value;
}

function buildFirestoreReportPayload(report: MultimodalReport, uid: string): Record<string, unknown> {
  const safeId = sanitizeId(report.reportId);
  let details: Record<string, unknown> = {};

  if (report.analysisType === 'image') {
    details = {
      imageInfo: report.imageInfo,
      faceDetection: report.faceDetection,
      facialExpressions: report.facialExpressions,
      visualFeatureAnalysis: report.visualFeatureAnalysis,
      imageQualityAssessment: report.imageQualityAssessment,
      detectedAnomalies: report.detectedAnomalies.slice(0, 20),
    };
  } else if (report.analysisType === 'audio') {
    details = {
      audioDetails: report.audioDetails,
      transcribedSpeech: report.transcribedSpeech,
      pitchAndFrequency: report.pitchAndFrequency,
      speakingRate: report.speakingRate,
      pausesAndSpeechPatterns: report.pausesAndSpeechPatterns,
      backgroundNoiseAssessment: report.backgroundNoiseAssessment,
      audioQuality: report.audioQuality,
      syntheticAudioIndicators: report.syntheticAudioIndicators,
      amplitudeSeries: report.amplitudeSeries.slice(0, 60),
    };
  } else {
    details = {
      videoFileDetails: report.videoFileDetails,
      faceDetectionResult: report.faceDetectionResult,
      facialExpressionAnalysis: report.facialExpressionAnalysis,
      eyeMovementAnalysis: report.eyeMovementAnalysis,
      skinColorAndBloodFlowSignal: report.skinColorAndBloodFlowSignal,
      temporalAndMotionAnalysis: report.temporalAndMotionAnalysis,
      deepfakeManipulationIndicators: report.deepfakeManipulationIndicators,
      frameLevelFindings: report.frameLevelFindings.slice(0, 20),
      sharedFrameTimestamps: report.sharedFrameTimestamps?.slice(0, 12),
      featureBulletPoints: report.featureBulletPoints,
      rgbTimeSeries: report.rgbTimeSeries.slice(0, 48),
      rppgSignalSeries: report.rppgSignalSeries.slice(0, 48),
    };
  }

  return stripUndefinedDeep({
    reportId: safeId,
    userId: uid,
    analysisType: report.analysisType,
    fileName: String(report.fileName || 'media_file').slice(0, 256),
    fileType: String(report.fileType || 'application/octet-stream').slice(0, 128),
    fileSizeBytes: Math.max(0, Math.round(Number(report.fileSizeBytes) || 0)),
    verdict: report.verdict,
    integrityScore: Math.max(0, Math.min(100, Math.round(Number(report.integrityScore) || 0))),
    confidenceScore: Math.max(0, Math.min(100, Math.round(Number(report.confidenceScore) || 0))),
    confidenceExplanation: String(report.confidenceExplanation || '').slice(0, 1500),
    riskLevel: report.riskLevel,
    classificationBreakdown: (report.classificationBreakdown || []).slice(0, 10),
    limitations: (report.limitations || [])
      .slice(0, 20)
      .map((item) => String(item).slice(0, 600)),
    finalSummary: String(report.finalSummary || '').slice(0, 3000),
    details,
  });
}

function hydrateReportFromDoc(data: DocumentData, docId: string, fallbackUserId: string): MultimodalReport | null {
  const analysisType = data.analysisType as AnalysisType;
  const details = (data.details && typeof data.details === 'object' ? data.details : {}) as Record<
    string,
    unknown
  >;

  const base = {
    reportId: String(data.reportId ?? docId),
    userId: String(data.userId ?? fallbackUserId),
    fileName: String(data.fileName ?? 'Untitled'),
    fileType: String(data.fileType ?? 'application/octet-stream'),
    fileSizeBytes: Number(data.fileSizeBytes ?? 0),
    createdAt: toIsoDate(data.createdAt),
    verdict: (data.verdict as MultimodalReport['verdict']) ?? 'SUSPICIOUS',
    integrityScore: Number(data.integrityScore ?? 0),
    confidenceScore: Number(data.confidenceScore ?? 0),
    confidenceExplanation: String(data.confidenceExplanation ?? ''),
    riskLevel: (data.riskLevel as MultimodalReport['riskLevel']) ?? 'Medium',
    classificationBreakdown: Array.isArray(data.classificationBreakdown)
      ? data.classificationBreakdown
      : [],
    limitations: Array.isArray(data.limitations) ? data.limitations.map(String) : [],
    finalSummary: String(data.finalSummary ?? ''),
    pendingSync: false,
  };

  if (analysisType === 'image') {
    return {
      ...base,
      analysisType: 'image',
      imageInfo: details.imageInfo as ImageAnalysisReport['imageInfo'],
      faceDetection: details.faceDetection as ImageAnalysisReport['faceDetection'],
      facialExpressions: details.facialExpressions as ImageAnalysisReport['facialExpressions'],
      visualFeatureAnalysis:
        details.visualFeatureAnalysis as ImageAnalysisReport['visualFeatureAnalysis'],
      imageQualityAssessment:
        details.imageQualityAssessment as ImageAnalysisReport['imageQualityAssessment'],
      detectedAnomalies: Array.isArray(details.detectedAnomalies)
        ? (details.detectedAnomalies as string[])
        : [],
    };
  }

  if (analysisType === 'audio') {
    return {
      ...base,
      analysisType: 'audio',
      audioDetails: details.audioDetails as AudioAnalysisReport['audioDetails'],
      transcribedSpeech: details.transcribedSpeech as AudioAnalysisReport['transcribedSpeech'],
      pitchAndFrequency: details.pitchAndFrequency as AudioAnalysisReport['pitchAndFrequency'],
      speakingRate: details.speakingRate as AudioAnalysisReport['speakingRate'],
      pausesAndSpeechPatterns:
        details.pausesAndSpeechPatterns as AudioAnalysisReport['pausesAndSpeechPatterns'],
      backgroundNoiseAssessment:
        details.backgroundNoiseAssessment as AudioAnalysisReport['backgroundNoiseAssessment'],
      audioQuality: details.audioQuality as AudioAnalysisReport['audioQuality'],
      syntheticAudioIndicators:
        details.syntheticAudioIndicators as AudioAnalysisReport['syntheticAudioIndicators'],
      amplitudeSeries: Array.isArray(details.amplitudeSeries)
        ? (details.amplitudeSeries as AudioAnalysisReport['amplitudeSeries'])
        : [],
    };
  }

  if (analysisType === 'video') {
    return {
      ...base,
      analysisType: 'video',
      videoFileDetails: details.videoFileDetails as VideoAnalysisReport['videoFileDetails'],
      faceDetectionResult: details.faceDetectionResult as VideoAnalysisReport['faceDetectionResult'],
      facialExpressionAnalysis:
        details.facialExpressionAnalysis as VideoAnalysisReport['facialExpressionAnalysis'],
      eyeMovementAnalysis: details.eyeMovementAnalysis as VideoAnalysisReport['eyeMovementAnalysis'],
      skinColorAndBloodFlowSignal:
        details.skinColorAndBloodFlowSignal as VideoAnalysisReport['skinColorAndBloodFlowSignal'],
      temporalAndMotionAnalysis:
        details.temporalAndMotionAnalysis as VideoAnalysisReport['temporalAndMotionAnalysis'],
      deepfakeManipulationIndicators:
        details.deepfakeManipulationIndicators as VideoAnalysisReport['deepfakeManipulationIndicators'],
      frameLevelFindings: Array.isArray(details.frameLevelFindings)
        ? (details.frameLevelFindings as VideoAnalysisReport['frameLevelFindings'])
        : [],
      sharedFrameTimestamps: Array.isArray(details.sharedFrameTimestamps)
        ? (details.sharedFrameTimestamps as string[])
        : undefined,
      featureBulletPoints:
        details.featureBulletPoints && typeof details.featureBulletPoints === 'object'
          ? (details.featureBulletPoints as VideoAnalysisReport['featureBulletPoints'])
          : undefined,
      rgbTimeSeries: Array.isArray(details.rgbTimeSeries)
        ? (details.rgbTimeSeries as VideoAnalysisReport['rgbTimeSeries'])
        : [],
      rppgSignalSeries: Array.isArray(details.rppgSignalSeries)
        ? (details.rppgSignalSeries as VideoAnalysisReport['rppgSignalSeries'])
        : [],
    };
  }

  return null;
}

function summarizeReportForScanVault(report: MultimodalReport): string[] {
  if (report.analysisType === 'image') {
    return [
      `Face detection: ${report.faceDetection.summary}`,
      `Image quality (${report.imageQualityAssessment.grade}): ${report.imageQualityAssessment.notes}`,
      ...report.detectedAnomalies.slice(0, 4),
    ].filter(Boolean);
  }
  if (report.analysisType === 'audio') {
    return [
      `Audio quality (${report.audioQuality.grade}): ${report.audioQuality.notes}`,
      report.speakingRate.estimatedWpm
        ? `Speaking rate: ~${report.speakingRate.estimatedWpm} WPM — ${report.speakingRate.assessment}`
        : `Speech rate: ${report.speakingRate.assessment}`,
      ...report.syntheticAudioIndicators.indicators.slice(0, 4),
    ].filter(Boolean);
  }
  return [
    `Face consistency: ${report.faceDetectionResult.consistencyAcrossFrames}`,
    `rPPG optical signal: ${
      report.skinColorAndBloodFlowSignal.rppgSupported &&
      report.skinColorAndBloodFlowSignal.estimatedPulseBpm
        ? `Estimated ~${report.skinColorAndBloodFlowSignal.estimatedPulseBpm} BPM (non-medical optical estimate)`
        : 'Not reliably supported for this clip'
    }`,
    ...report.deepfakeManipulationIndicators.detectedIndicators.slice(0, 4),
  ].filter(Boolean);
}

/**
 * Persists an individual Image, Audio, or Video report into users/{uid}/reports/{reportId}
 * AND saves a linked summary record into users/{uid}/scans/{reportId} so the Command Center
 * KPIs and Scan Archive remain completely synchronized.
 */
export async function saveMultimodalReport(
  report: MultimodalReport
): Promise<MultimodalReport> {
  const currentUser = auth.currentUser;
  const uid = currentUser?.uid ?? report.userId;
  const safeId = sanitizeId(report.reportId);
  const normalizedReport: MultimodalReport = {
    ...report,
    reportId: safeId,
    userId: uid,
  };

  // Save linked summary scan record
  await saveScan({
    id: safeId,
    userId: uid,
    fileName: normalizedReport.fileName,
    fileType: normalizedReport.fileType,
    verdict: normalizedReport.verdict,
    score: normalizedReport.integrityScore,
    confidence: normalizedReport.confidenceScore,
    riskLevel: normalizedReport.riskLevel,
    findings: summarizeReportForScanVault(normalizedReport),
    simpleExplanation: normalizedReport.finalSummary,
    createdAt: normalizedReport.createdAt,
  });

  if (!currentUser || !isVerifiedAccount()) {
    const queued = readPendingReports(uid).filter((r) => r.reportId !== safeId);
    writePendingReports(uid, [{ ...normalizedReport, pendingSync: true }, ...queued]);
    return { ...normalizedReport, pendingSync: true };
  }

  await ensureOwnerProfileDoc();
  const payload = buildFirestoreReportPayload(normalizedReport, currentUser.uid);
  const docPath = `users/${currentUser.uid}/reports/${safeId}`;
  try {
    await setDoc(doc(db, 'users', currentUser.uid, 'reports', safeId), {
      ...payload,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, docPath);
  }

  return { ...normalizedReport, pendingSync: false };
}

export async function getMultimodalReport(
  userId: string,
  reportId: string
): Promise<MultimodalReport | null> {
  const safeId = sanitizeId(reportId);

  // Check local pending buffer first (handles pre-verification records)
  const localMatch = readPendingReports(userId).find((item) => item.reportId === safeId);
  if (localMatch) return localMatch;

  if (!auth.currentUser || auth.currentUser.uid !== userId) return null;

  const docPath = `users/${userId}/reports/${safeId}`;
  try {
    const snap = await getDoc(doc(db, 'users', userId, 'reports', safeId));
    if (!snap.exists()) return null;
    return hydrateReportFromDoc(snap.data(), snap.id, userId);
  } catch (error) {
    // Legacy scans created before multimodal reports will simply not have a report doc
    console.warn(`Could not fetch detailed report at ${docPath}:`, error);
    return null;
  }
}

export async function saveScan(
  scan: Omit<ScanRecord, 'createdAt'> & { createdAt?: string }
): Promise<ScanRecord> {
  const currentUser = auth.currentUser;
  const uid = currentUser?.uid ?? scan.userId;
  const record = clampScanRecord(scan, uid);

  if (!currentUser || !isVerifiedAccount()) {
    const queued = readPendingScans(uid).filter((item) => item.id !== record.id);
    writePendingScans(uid, [{ ...record, pendingSync: true }, ...queued]);
    return { ...record, pendingSync: true };
  }

  await ensureOwnerProfileDoc();

  const docPath = `users/${currentUser.uid}/scans/${record.id}`;
  try {
    await setDoc(doc(db, 'users', currentUser.uid, 'scans', record.id), {
      id: record.id,
      userId: currentUser.uid,
      fileName: record.fileName,
      fileType: record.fileType,
      verdict: record.verdict,
      score: record.score,
      confidence: record.confidence,
      riskLevel: record.riskLevel,
      findings: record.findings,
      simpleExplanation: record.simpleExplanation ?? '',
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, docPath);
  }

  return record;
}

/**
 * Flush any locally buffered scans & individual reports created before email verification
 * into the user's permanent Firestore vault.
 */
export async function flushPendingScans(userId: string): Promise<void> {
  const currentUser = auth.currentUser;
  if (!currentUser || currentUser.uid !== userId || !isVerifiedAccount()) return;

  const pending = readPendingScans(userId);
  const pendingReports = readPendingReports(userId);
  if (pending.length === 0 && pendingReports.length === 0) return;

  await ensureOwnerProfileDoc();

  const remainingScans: ScanRecord[] = [];
  for (const item of pending) {
    const clean = clampScanRecord(item, userId);
    try {
      await setDoc(doc(db, 'users', userId, 'scans', clean.id), {
        id: clean.id,
        userId,
        fileName: clean.fileName,
        fileType: clean.fileType,
        verdict: clean.verdict,
        score: clean.score,
        confidence: clean.confidence,
        riskLevel: clean.riskLevel,
        findings: clean.findings,
        simpleExplanation: clean.simpleExplanation ?? '',
        createdAt: serverTimestamp(),
      });
    } catch {
      remainingScans.push(item);
    }
  }
  writePendingScans(userId, remainingScans);

  const remainingReports: MultimodalReport[] = [];
  for (const rep of pendingReports) {
    const safeId = sanitizeId(rep.reportId);
    try {
      const payload = buildFirestoreReportPayload(rep, userId);
      await setDoc(doc(db, 'users', userId, 'reports', safeId), {
        ...payload,
        createdAt: serverTimestamp(),
      });
    } catch {
      remainingReports.push(rep);
    }
  }
  writePendingReports(userId, remainingReports);
}

/**
 * Transparently migrate any legacy top-level scans into users/{uid}/scans so
 * previously recorded scans remain intact forever.
 */
export async function migrateLegacyScans(userId: string): Promise<void> {
  const currentUser = auth.currentUser;
  if (!currentUser || currentUser.uid !== userId || !isVerifiedAccount()) return;

  try {
    const legacyQuery = query(
      collection(db, LEGACY_SCANS_COLLECTION),
      where('userId', '==', userId),
      limit(PAGE_SIZE)
    );
    const snapshot = await getDocs(legacyQuery);
    if (snapshot.empty) return;

    await ensureOwnerProfileDoc();

    for (const legacyDoc of snapshot.docs) {
      const mapped = mapDocToScan(legacyDoc, userId);
      const clean = clampScanRecord(mapped, userId);
      const targetRef = doc(db, 'users', userId, 'scans', clean.id);
      const existingTarget = await getDoc(targetRef);
      if (!existingTarget.exists()) {
        await setDoc(targetRef, {
          id: clean.id,
          userId,
          fileName: clean.fileName,
          fileType: clean.fileType,
          verdict: clean.verdict,
          score: clean.score,
          confidence: clean.confidence,
          riskLevel: clean.riskLevel,
          findings: clean.findings,
          simpleExplanation: clean.simpleExplanation ?? '',
          createdAt: serverTimestamp(),
        });
      }
      await deleteDoc(legacyDoc.ref);
    }
  } catch (err) {
    console.warn('Legacy scan migration skipped:', err);
  }
}

export async function deleteScan(scanId: string): Promise<void> {
  const currentUser = auth.currentUser;
  if (!currentUser) return;
  const safeId = sanitizeId(scanId);

  const pending = readPendingScans(currentUser.uid);
  if (pending.some((item) => item.id === safeId)) {
    writePendingScans(
      currentUser.uid,
      pending.filter((item) => item.id !== safeId)
    );
  }

  const pendingReps = readPendingReports(currentUser.uid);
  if (pendingReps.some((item) => item.reportId === safeId)) {
    writePendingReports(
      currentUser.uid,
      pendingReps.filter((item) => item.reportId !== safeId)
    );
  }

  if (!isVerifiedAccount()) return;

  const docPath = `users/${currentUser.uid}/scans/${safeId}`;
  try {
    await deleteDoc(doc(db, 'users', currentUser.uid, 'scans', safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, docPath);
  }

  // Best-effort cleanup of linked individual report doc if present
  try {
    await deleteDoc(doc(db, 'users', currentUser.uid, 'reports', safeId));
  } catch {
    // Ignore if legacy scan had no detailed report doc
  }
}

export async function clearScans(userId: string): Promise<void> {
  writePendingScans(userId, []);
  writePendingReports(userId, []);
  if (!isVerifiedAccount()) return;

  const path = `users/${userId}/scans`;
  try {
    while (true) {
      const q = query(userScansCollection(userId), limit(PAGE_SIZE));
      const snapshot = await getDocs(q);
      if (snapshot.empty) break;
      const batch = writeBatch(db);
      snapshot.docs.forEach((docSnap) => {
        batch.delete(docSnap.ref);
      });
      await batch.commit();
      if (snapshot.size < PAGE_SIZE) break;
    }

    while (true) {
      const rq = query(userReportsCollection(userId), limit(PAGE_SIZE));
      const rSnap = await getDocs(rq);
      if (rSnap.empty) break;
      const batch = writeBatch(db);
      rSnap.docs.forEach((docSnap) => {
        batch.delete(docSnap.ref);
      });
      await batch.commit();
      if (rSnap.size < PAGE_SIZE) break;
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export function subscribeScans(
  userId: string,
  callback: (
    scans: ScanRecord[],
    meta?: { lastDoc: QueryDocumentSnapshot<DocumentData> | null; hasMore: boolean }
  ) => void
): () => void {
  if (!userId || !auth.currentUser) {
    callback([], { lastDoc: null, hasMore: false });
    return () => {};
  }

  let latestCloud: ScanRecord[] = [];
  let latestMeta: { lastDoc: QueryDocumentSnapshot<DocumentData> | null; hasMore: boolean } = {
    lastDoc: null,
    hasMore: false,
  };

  const emitMerged = () => {
    const cloudIds = new Set(latestCloud.map((item) => item.id));
    const pending = readPendingScans(userId).filter((item) => !cloudIds.has(item.id));
    const merged = [...pending, ...latestCloud].sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
    callback(merged, latestMeta);
  };

  const path = `users/${userId}/scans`;
  const liveQuery = query(
    userScansCollection(userId),
    orderBy('createdAt', 'desc'),
    limit(PAGE_SIZE)
  );

  const unsubscribe = onSnapshot(
    liveQuery,
    (snapshot) => {
      latestCloud = snapshot.docs.map((docSnap) => mapDocToScan(docSnap, userId));
      latestMeta = {
        lastDoc: snapshot.docs.length > 0 ? snapshot.docs[snapshot.docs.length - 1] : null,
        hasMore: snapshot.docs.length === PAGE_SIZE,
      };
      emitMerged();
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );

  const handlePendingUpdate = () => emitMerged();
  window.addEventListener(PENDING_EVENT, handlePendingUpdate);

  return () => {
    unsubscribe();
    window.removeEventListener(PENDING_EVENT, handlePendingUpdate);
  };
}

export async function loadOlderScans(
  userId: string,
  cursorDoc: QueryDocumentSnapshot<DocumentData>
): Promise<ScanPageResult> {
  if (!userId || !auth.currentUser) {
    return { items: [], lastDoc: null, hasMore: false };
  }

  const path = `users/${userId}/scans`;
  try {
    const nextQuery = query(
      userScansCollection(userId),
      orderBy('createdAt', 'desc'),
      startAfter(cursorDoc),
      limit(PAGE_SIZE)
    );
    const snapshot = await getDocs(nextQuery);
    return {
      items: snapshot.docs.map((docSnap) => mapDocToScan(docSnap, userId)),
      lastDoc: snapshot.docs.length > 0 ? snapshot.docs[snapshot.docs.length - 1] : null,
      hasMore: snapshot.docs.length === PAGE_SIZE,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}
