import React, { useRef, useState } from 'react';
import {
  FileText,
  FileJson,
  Eye,
  RotateCcw,
  Loader2,
  ShieldCheck,
  AlertTriangle,
  Info,
  Clock,
  Mic,
  Video as VideoIcon,
  Image as ImageIcon,
  CheckCircle2,
  X,
} from 'lucide-react';
import {
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Tooltip,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Legend,
  BarChart,
  Bar,
} from 'recharts';
import {
  formatDuration,
  formatFileSize,
  type AudioAnalysisReport,
  type ImageAnalysisReport,
  type MultimodalReport,
  type VideoAnalysisReport,
} from '../types/reports';
import { downloadReportJson, exportMultimodalReportPdf } from '../lib/pdfReport';
import { HudPanel } from './VisualEffects';

const PIE_COLORS = ['#0B2545', '#1D56A8', '#6B88B0', '#9FB4D1', '#C8D6E8'];

interface ReportViewerProps {
  report: MultimodalReport;
  onAnalyzeAnother?: () => void;
  compactModal?: boolean;
  onCloseModal?: () => void;
}

export default function ReportViewer({
  report,
  onAnalyzeAnother,
  compactModal = false,
  onCloseModal,
}: ReportViewerProps) {
  const [exportingPdf, setExportingPdf] = useState(false);
  const [expandedModal, setExpandedModal] = useState(false);
  const detailsAnchorRef = useRef<HTMLDivElement>(null);

  const reportTitle =
    report.analysisType === 'image'
      ? 'Image Analysis Report'
      : report.analysisType === 'audio'
      ? 'Audio Analysis Report'
      : 'Video Analysis Report';

  const TypeIcon =
    report.analysisType === 'image'
      ? ImageIcon
      : report.analysisType === 'audio'
      ? Mic
      : VideoIcon;

  const handleDownloadPdf = async () => {
    setExportingPdf(true);
    try {
      await exportMultimodalReportPdf(report);
    } finally {
      setExportingPdf(false);
    }
  };

  const handleViewFullReport = () => {
    if (compactModal) {
      detailsAnchorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } else {
      setExpandedModal(true);
    }
  };

  const renderContent = (insideModal: boolean) => (
    <div className="space-y-6">
      {/* Report Header & Required Action Bar */}
      <HudPanel
        variant={report.verdict === 'MANIPULATED' ? 'alert' : 'default'}
        className="p-6 space-y-5"
      >
        <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-5">
          <div className="space-y-2 min-w-0">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl liquid-glass-inset text-xs font-mono font-semibold uppercase tracking-wider text-[#123A73]">
                <TypeIcon size={13} />
                {reportTitle}
              </span>
              <span className="px-2.5 py-1 rounded-xl liquid-glass-inset text-[11px] font-mono text-[#536884]">
                ID: {report.reportId}
              </span>
              <VerdictChip verdict={report.verdict} isVideo={report.analysisType === 'video'} />
            </div>

            <h3 className="text-2xl font-heading font-bold text-[#0A1628] break-words">
              {report.fileName}
            </h3>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-mono text-[#536884]">
              <span>Analyzed: {new Date(report.createdAt).toLocaleString()}</span>
              <span>·</span>
              <span>{report.fileType}</span>
              <span>·</span>
              <span>{formatFileSize(report.fileSizeBytes)}</span>
              <span>·</span>
              <span>Risk: {report.riskLevel.toUpperCase()}</span>
            </div>
          </div>

          {/* 4 Required Report Actions */}
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {!insideModal && (
              <button
                type="button"
                onClick={handleViewFullReport}
                className="liquid-btn-glass rounded-xl px-4 py-2.5 text-xs font-mono font-semibold uppercase tracking-wider text-[#0A1628] inline-flex items-center gap-2 cursor-pointer whitespace-nowrap"
              >
                <Eye size={14} className="text-[#123A73]" />
                View Report
              </button>
            )}
            <button
              type="button"
              onClick={handleDownloadPdf}
              disabled={exportingPdf}
              className="liquid-btn-primary rounded-xl px-4 py-2.5 text-xs font-mono font-semibold uppercase tracking-wider inline-flex items-center gap-2 cursor-pointer whitespace-nowrap disabled:opacity-60"
            >
              {exportingPdf ? (
                <Loader2 size={14} className="animate-spin" />
              ) : (
                <FileText size={14} />
              )}
              Download PDF
            </button>
            <button
              type="button"
              onClick={() => downloadReportJson(report)}
              className="liquid-btn-glass rounded-xl px-4 py-2.5 text-xs font-mono font-semibold uppercase tracking-wider text-[#0A1628] inline-flex items-center gap-2 cursor-pointer whitespace-nowrap"
            >
              <FileJson size={14} className="text-[#123A73]" />
              Download JSON
            </button>
            {onAnalyzeAnother && !insideModal && (
              <button
                type="button"
                onClick={onAnalyzeAnother}
                className="liquid-btn-glass rounded-xl px-4 py-2.5 text-xs font-mono font-semibold uppercase tracking-wider text-[#123A73] inline-flex items-center gap-2 cursor-pointer whitespace-nowrap"
              >
                <RotateCcw size={14} />
                Analyse Another File
              </button>
            )}
            {(insideModal || onCloseModal) && (
              <button
                type="button"
                onClick={insideModal ? () => setExpandedModal(false) : onCloseModal}
                className="w-9 h-9 rounded-xl liquid-btn-glass flex items-center justify-center text-[#0A1628] cursor-pointer"
                aria-label="Close report modal"
              >
                <X size={16} />
              </button>
            )}
          </div>
        </div>

        {/* Score Strip + Final Summary */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-3 border-t border-[#16468A]/15">
          <div className="p-4 rounded-2xl liquid-glass-inset">
            <p className="text-[10px] font-mono uppercase tracking-wider text-[#536884]">
              Integrity Score
            </p>
            <p className="text-3xl font-heading font-bold text-[#0A1628] tabular-nums mt-1">
              {report.integrityScore}%
            </p>
          </div>
          <div className="p-4 rounded-2xl liquid-glass-inset">
            <p className="text-[10px] font-mono uppercase tracking-wider text-[#536884]">
              Model Confidence
            </p>
            <p className="text-3xl font-heading font-bold text-[#123A73] tabular-nums mt-1">
              {report.confidenceScore}%
            </p>
          </div>
          <div className="p-4 rounded-2xl liquid-glass-inset">
            <p className="text-[10px] font-mono uppercase tracking-wider text-[#536884]">
              Assessed Risk Level
            </p>
            <p className="text-3xl font-heading font-bold text-[#0A1628] mt-1">
              {report.riskLevel}
            </p>
          </div>
        </div>

        {report.analysisType === 'video' && (
          <div className="p-4 rounded-2xl liquid-glass-inset border border-[#16468A]/25 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-0.5">
              <p className="text-[10px] font-mono uppercase tracking-[0.18em] text-[#536884]">
                Authenticity Determination
              </p>
              <p className="text-xl font-heading font-bold text-[#0A1628]">
                {report.verdict === 'SECURE'
                  ? 'Real Video — Likely Authentic'
                  : report.verdict === 'MANIPULATED'
                  ? 'Fake Video — Likely Manipulated / Deepfake'
                  : 'Suspicious Video — Potential Manipulation Detected'}
              </p>
            </div>
            <span className="text-xs font-mono text-[#123A73] shrink-0">
              {formatDuration(report.videoFileDetails.durationSec)} · {report.videoFileDetails.width} ×{' '}
              {report.videoFileDetails.height}
              {report.videoFileDetails.estimatedFps ? ` · ~${report.videoFileDetails.estimatedFps} fps` : ''}
            </span>
          </div>
        )}

        <div className="p-4 rounded-2xl liquid-glass-inset space-y-1.5">
          <p className="text-xs font-mono font-semibold uppercase tracking-wider text-[#123A73]">
            {report.analysisType === 'video' ? 'Short Video Report Summary' : 'Final Analysis Summary'}
          </p>
          <p className="text-sm text-[#0A1628] leading-relaxed">{report.finalSummary}</p>
        </div>
      </HudPanel>

      {/* Visual Charts Row: Shown for Image & Audio reports only (omitted for Video reports) */}
      {report.analysisType !== 'video' ? (
        <div ref={detailsAnchorRef} className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <HudPanel title="Classification Indicator Breakdown (%)" className="lg:col-span-5 p-5">
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={report.classificationBreakdown}
                  dataKey="value"
                  nameKey="label"
                  cx="50%"
                  cy="48%"
                  innerRadius={48}
                  outerRadius={82}
                  paddingAngle={3}
                >
                  {report.classificationBreakdown.map((entry, index) => (
                    <Cell
                      key={`${entry.label}-${index}`}
                      fill={PIE_COLORS[index % PIE_COLORS.length]}
                    />
                  ))}
                </Pie>
                <Tooltip
                  formatter={(val: unknown) => `${Number(val).toFixed(1)}%`}
                  contentStyle={{
                    backgroundColor: '#FAF8F2',
                    borderColor: 'rgba(22,70,138,0.28)',
                    borderRadius: '12px',
                    fontSize: '12px',
                    color: '#0A1628',
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '11px' }} />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </HudPanel>

        <HudPanel
          title={
            report.analysisType === 'image'
              ? 'Global vs. Skin-Region RGB Channel Intensity'
              : 'Audio Amplitude Envelope Over Time'
          }
          className="lg:col-span-7 p-5"
        >
          <div className="h-64 w-full">
            {report.analysisType === 'image' && (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={report.visualFeatureAnalysis.channelProfile}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(22,70,138,0.14)" />
                  <XAxis dataKey="channel" tick={{ fontSize: 11, fill: '#2B3E58' }} />
                  <YAxis domain={[0, 255]} tick={{ fontSize: 11, fill: '#2B3E58' }} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#FAF8F2',
                      borderColor: 'rgba(22,70,138,0.28)',
                      borderRadius: '12px',
                      fontSize: '12px',
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: '11px' }} />
                  <Bar dataKey="globalMean" name="Full Image Mean (0-255)" fill="#0B2545" radius={[6, 6, 0, 0]} />
                  <Bar dataKey="skinMean" name="Skin-Tone ROI Mean (0-255)" fill="#2563B8" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}

            {report.analysisType === 'audio' && (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={report.amplitudeSeries}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(22,70,138,0.14)" />
                  <XAxis dataKey="label" tick={{ fontSize: 10, fill: '#2B3E58' }} minTickGap={22} />
                  <YAxis tick={{ fontSize: 10, fill: '#2B3E58' }} domain={[0, 100]} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#FAF8F2',
                      borderColor: 'rgba(22,70,138,0.28)',
                      borderRadius: '12px',
                      fontSize: '12px',
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: '11px' }} />
                  <Line
                    type="monotone"
                    dataKey="rms"
                    name="Normalized Amplitude (0-100)"
                    stroke="#123A73"
                    strokeWidth={2.2}
                    dot={false}
                  />
                </LineChart>
              </ResponsiveContainer>
            )}
          </div>
        </HudPanel>
      </div>
      ) : (
        <div ref={detailsAnchorRef} />
      )}

      {/* Modality-Specific Detailed Sections */}
      {report.analysisType === 'image' && <ImageReportSections report={report} />}
      {report.analysisType === 'audio' && <AudioReportSections report={report} />}
      {report.analysisType === 'video' && <VideoReportSections report={report} />}

      {/* Model Confidence Explanation (& Technical Limitations for Image/Audio only) */}
      <div
        className={`grid grid-cols-1 gap-6 ${
          report.analysisType === 'video' ? '' : 'lg:grid-cols-2'
        }`}
      >
        <HudPanel title="Model Confidence & Calibration" className="p-5 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-mono uppercase tracking-wider text-[#536884]">
              Calibrated Confidence Score
            </span>
            <span className="text-lg font-mono font-bold text-[#123A73]">
              {report.confidenceScore}%
            </span>
          </div>
          <div className="h-2.5 rounded-full bg-[#16468A]/12 overflow-hidden">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#0B2545] to-[#2563B8]"
              style={{ width: `${Math.min(100, Math.max(0, report.confidenceScore))}%` }}
            />
          </div>
          <p className="text-sm text-[#2B3E58] leading-relaxed">{report.confidenceExplanation}</p>
        </HudPanel>

        {report.analysisType !== 'video' && (
          <HudPanel title="Technical Limitations & Scope" className="p-5 space-y-2.5">
            {report.limitations.length > 0 ? (
              <ul className="space-y-2">
                {report.limitations.map((lim, i) => (
                  <li key={i} className="flex items-start gap-2.5 text-sm text-[#2B3E58] leading-relaxed">
                    <Info size={15} className="text-[#123A73] shrink-0 mt-0.5" />
                    <span>{lim}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-[#536884]">Standard automated verification constraints apply.</p>
            )}
          </HudPanel>
        )}
      </div>
    </div>
  );

  return (
    <>
      {renderContent(false)}

      {/* Fullscreen "View Report" Inspector Modal */}
      {expandedModal && (
        <div
          className="fixed inset-0 z-50 bg-[#0A1628]/60 backdrop-blur-sm flex items-center justify-center p-4 sm:p-6 overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-label={`Full ${reportTitle}`}
        >
          <div className="w-full max-w-5xl max-h-[90vh] overflow-y-auto custom-scrollbar rounded-3xl bg-[#FAF8F2] border border-[#16468A]/30 shadow-2xl p-5 sm:p-7">
            {renderContent(true)}
          </div>
        </div>
      )}
    </>
  );
}

/* ==================== IMAGE REPORT SECTIONS ==================== */

function ImageReportSections({ report }: { report: ImageAnalysisReport }) {
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <HudPanel title="Uploaded Image Information & Quality" className="p-5 space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            <MetricPill label="Resolution" value={`${report.imageInfo.width} × ${report.imageInfo.height}`} />
            <MetricPill label="Aspect Ratio" value={report.imageInfo.aspectRatio} />
            <MetricPill label="Quality Grade" value={report.imageQualityAssessment.grade} />
            <MetricPill label="Brightness" value={`${report.imageQualityAssessment.brightness} / 255`} />
            <MetricPill label="RMS Contrast" value={`${report.imageQualityAssessment.contrast}`} />
            <MetricPill label="Sharpness" value={`${report.imageQualityAssessment.sharpness} / 100`} />
          </div>
          <p className="text-sm text-[#2B3E58] leading-relaxed">
            {report.imageQualityAssessment.notes}
          </p>
          <p className="text-xs font-mono text-[#536884]">
            Compression 8×8 Blockiness Index: {report.imageQualityAssessment.blockinessIndex}/100
          </p>
        </HudPanel>

        <HudPanel title="Face Detection & Facial Expressions" className="p-5 space-y-3">
          <div className="flex flex-wrap items-center gap-3">
            <span className="px-3 py-1 rounded-xl liquid-glass-inset text-xs font-mono font-semibold text-[#0A1628]">
              {report.faceDetection.facesDetected
                ? `Faces Detected: ${report.faceDetection.estimatedFaceCount}`
                : 'No Human Face Detected'}
            </span>
          </div>
          <p className="text-sm text-[#0A1628] leading-relaxed">{report.faceDetection.summary}</p>
          <div className="pt-2 border-t border-[#16468A]/12 space-y-2">
            <p className="text-xs font-mono font-semibold uppercase tracking-wider text-[#123A73]">
              Facial Expression & Movement Observations
            </p>
            <p className="text-sm text-[#2B3E58]">{report.facialExpressions.summary}</p>
            <p className="text-xs text-[#536884]">
              <strong className="text-[#0A1628]">Visible movements:</strong>{' '}
              {report.facialExpressions.visibleMovements}
            </p>
            {report.facialExpressions.observations.length > 0 && (
              <ul className="space-y-1.5 pt-1">
                {report.facialExpressions.observations.map((obs, idx) => (
                  <li key={idx} className="text-xs text-[#2B3E58] flex items-start gap-2">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#16468A] mt-1.5 shrink-0" />
                    <span>{obs}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </HudPanel>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <HudPanel title="Visual Feature & Skin-Colour Analysis" className="p-5 space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <MetricPill
              label="Skin-Tone Pixel Ratio"
              value={`${report.visualFeatureAnalysis.skinPixelRatio}%`}
            />
            <MetricPill
              label="Skin Luminance Std"
              value={`${report.visualFeatureAnalysis.skinColorVariance}`}
            />
          </div>
          <DetailRow label="Skin-Colour Distribution" value={report.visualFeatureAnalysis.skinColorDistribution} />
          <DetailRow label="Lighting & Texture" value={report.visualFeatureAnalysis.lightingAndTexture} />
        </HudPanel>

        <HudPanel title="Detected Anomalies & Artifacts" className="p-5 space-y-3">
          {report.detectedAnomalies.length > 0 ? (
            <ul className="space-y-2.5">
              {report.detectedAnomalies.map((item, idx) => (
                <li
                  key={idx}
                  className="p-3 rounded-xl liquid-glass-inset flex items-start gap-2.5 text-sm text-[#0A1628]"
                >
                  <AlertTriangle size={15} className="text-[#123A73] shrink-0 mt-0.5" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          ) : (
            <div className="p-4 rounded-xl liquid-glass-inset flex items-center gap-3 text-sm text-[#0A1628]">
              <CheckCircle2 size={18} className="text-[#123A73] shrink-0" />
              <span>No suspicious visual inconsistencies or synthetic image artifacts detected.</span>
            </div>
          )}
        </HudPanel>
      </div>
    </div>
  );
}

/* ==================== AUDIO REPORT SECTIONS ==================== */

function AudioReportSections({ report }: { report: AudioAnalysisReport }) {
  return (
    <div className="space-y-6">
      {/* Transcribed Speech */}
      <HudPanel title="Transcribed Speech (Speech Recognition)" className="p-5 space-y-3">
        <div className="flex flex-wrap items-center gap-3 text-xs font-mono text-[#536884]">
          <span>
            Status:{' '}
            <strong className="text-[#0A1628]">
              {report.transcribedSpeech.available ? 'Speech Transcribed' : 'No Intelligible Speech'}
            </strong>
          </span>
          <span>·</span>
          <span>Language: {report.transcribedSpeech.languageHint}</span>
          <span>·</span>
          <span>Words: {report.transcribedSpeech.wordCount}</span>
        </div>
        <div className="p-4 rounded-2xl liquid-glass-inset text-sm text-[#0A1628] leading-relaxed whitespace-pre-wrap">
          {report.transcribedSpeech.available
            ? report.transcribedSpeech.text
            : report.transcribedSpeech.note || 'No spoken words detected in this audio file.'}
        </div>
      </HudPanel>

      {/* Acoustic & Speech Parameters Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <HudPanel title="Audio File Details & Quality" className="p-5 space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            <MetricPill label="Duration" value={formatDuration(report.audioDetails.durationSec)} />
            <MetricPill label="Sample Rate" value={`${report.audioDetails.sampleRate} Hz`} />
            <MetricPill label="Channels" value={`${report.audioDetails.channels} ch`} />
            <MetricPill label="Quality Grade" value={report.audioQuality.grade} />
            <MetricPill label="Mean Volume" value={`${report.audioQuality.meanVolumeDb} dBFS`} />
            <MetricPill label="Clipping" value={`${report.audioQuality.clippingRatio}%`} />
          </div>
          <p className="text-sm text-[#2B3E58] leading-relaxed">{report.audioQuality.notes}</p>
        </HudPanel>

        <HudPanel title="Pitch, Frequency & Speaking Rate" className="p-5 space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            <MetricPill
              label="Mean Pitch (F0)"
              value={
                report.pitchAndFrequency.estimatedMeanHz
                  ? `${report.pitchAndFrequency.estimatedMeanHz} Hz`
                  : 'N/A'
              }
            />
            <MetricPill
              label="Pitch Range"
              value={
                report.pitchAndFrequency.estimatedMinHz && report.pitchAndFrequency.estimatedMaxHz
                  ? `${report.pitchAndFrequency.estimatedMinHz}–${report.pitchAndFrequency.estimatedMaxHz} Hz`
                  : 'N/A'
              }
            />
            <MetricPill
              label="Speaking Rate"
              value={
                report.speakingRate.estimatedWpm ? `${report.speakingRate.estimatedWpm} WPM` : 'N/A'
              }
            />
          </div>
          <DetailRow label="Pitch & Tone Variation" value={report.pitchAndFrequency.observations} />
          <DetailRow label="Speaking Rate Assessment" value={report.speakingRate.assessment} />
        </HudPanel>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <HudPanel title="Pauses, Speech Patterns & Background Noise" className="p-5 space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            <MetricPill label="Detected Pauses" value={`${report.pausesAndSpeechPatterns.pauseCount}`} />
            <MetricPill
              label="Avg Pause"
              value={`${report.pausesAndSpeechPatterns.averagePauseDurationSec}s`}
            />
            <MetricPill
              label="Noise Level / SNR"
              value={`${report.backgroundNoiseAssessment.level} (${report.backgroundNoiseAssessment.estimatedSnrDb} dB)`}
            />
          </div>
          <DetailRow label="Speech Pattern Observations" value={report.pausesAndSpeechPatterns.observations} />
          <DetailRow
            label="Background Noise Assessment"
            value={`${report.backgroundNoiseAssessment.observations} (Noise floor: ${report.backgroundNoiseAssessment.estimatedNoiseFloorDb} dBFS)`}
          />
        </HudPanel>

        <HudPanel title="Possible Synthetic-Audio Indicators" className="p-5 space-y-3">
          <div className="flex items-center gap-2">
            <span className="px-3 py-1 rounded-xl liquid-glass-inset text-xs font-mono font-semibold text-[#123A73]">
              {report.syntheticAudioIndicators.detected
                ? 'Synthetic Indicators Flagged'
                : 'No Strong Synthetic Indicators'}
            </span>
          </div>
          <p className="text-sm text-[#0A1628] leading-relaxed">
            {report.syntheticAudioIndicators.evidence}
          </p>
          {report.syntheticAudioIndicators.indicators.length > 0 && (
            <ul className="space-y-2 pt-1">
              {report.syntheticAudioIndicators.indicators.map((ind, idx) => (
                <li
                  key={idx}
                  className="p-3 rounded-xl liquid-glass-inset flex items-start gap-2 text-xs text-[#2B3E58]"
                >
                  <AlertTriangle size={14} className="text-[#123A73] shrink-0 mt-0.5" />
                  <span>{ind}</span>
                </li>
              ))}
            </ul>
          )}
        </HudPanel>
      </div>
    </div>
  );
}

/* ==================== VIDEO REPORT SECTIONS (3-4 POINTS PER FEATURE ON SHARED FRAMES, NO GRAPHS) ==================== */

function VideoReportSections({ report }: { report: VideoAnalysisReport }) {
  const sharedTimestamps =
    report.sharedFrameTimestamps && report.sharedFrameTimestamps.length > 0
      ? report.sharedFrameTimestamps
      : report.rgbTimeSeries.map((pt) => pt.label).slice(0, 6);

  const features: Array<{ title: string; points: string[] }> = [
    {
      title: 'Facial Expression Analysis',
      points:
        report.featureBulletPoints?.facialExpression?.length
          ? report.featureBulletPoints.facialExpression.slice(0, 4)
          : [
              report.facialExpressionAnalysis.eyebrowMovement,
              report.facialExpressionAnalysis.eyeOpeningClosing,
              report.facialExpressionAnalysis.mouthAndLipMovement,
              report.facialExpressionAnalysis.headMovement,
            ].filter(Boolean),
    },
    {
      title: 'Eye Movement Analysis',
      points:
        report.featureBulletPoints?.eyeMovement?.length
          ? report.featureBulletPoints.eyeMovement.slice(0, 4)
          : [
              report.eyeMovementAnalysis.eyePositionAndGaze,
              report.eyeMovementAnalysis.interFrameMovement,
              report.eyeMovementAnalysis.blinkingFrequency,
              report.eyeMovementAnalysis.eyeRegionInconsistencies,
            ].filter(Boolean),
    },
    {
      title: 'Skin Colour & Optical Signal',
      points:
        report.featureBulletPoints?.skinColorSignal?.length
          ? report.featureBulletPoints.skinColorSignal.slice(0, 4)
          : [
              report.skinColorAndBloodFlowSignal.rgbChannelVariations,
              report.skinColorAndBloodFlowSignal.greenChannelTemporalNotes,
              report.skinColorAndBloodFlowSignal.lightingAndExposureNotes,
              report.skinColorAndBloodFlowSignal.rppgStatusNote,
            ].filter(Boolean),
    },
    {
      title: 'Temporal & Motion Analysis',
      points:
        report.featureBulletPoints?.temporalMotion?.length
          ? report.featureBulletPoints.temporalMotion.slice(0, 4)
          : [
              report.temporalAndMotionAnalysis.frameToFrameConsistency,
              report.temporalAndMotionAnalysis.movementContinuity,
              report.temporalAndMotionAnalysis.suddenAppearanceChanges,
              `Mean motion delta: ${report.temporalAndMotionAnalysis.meanMotionDelta} · Sudden transitions: ${report.temporalAndMotionAnalysis.suddenTransitionCount}`,
            ].filter(Boolean),
    },
    {
      title: 'Deepfake & Manipulation Indicators',
      points:
        report.featureBulletPoints?.deepfakeIndicators?.length
          ? report.featureBulletPoints.deepfakeIndicators.slice(0, 4)
          : [
              report.deepfakeManipulationIndicators.blendingInconsistencies,
              report.deepfakeManipulationIndicators.facialBoundaryAnomalies,
              report.deepfakeManipulationIndicators.textureAbnormalities,
              report.deepfakeManipulationIndicators.multiIndicatorAssessment,
            ].filter(Boolean),
    },
  ];

  return (
    <div className="space-y-6">
      <HudPanel title="Feature-by-Feature Video Report (Shared Frame Timestamps)" className="p-5 space-y-5">
        {/* Shared Synchronized Frame Timestamps Bar */}
        <div className="p-3.5 rounded-2xl liquid-glass-inset flex flex-wrap items-center gap-2">
          <span className="text-[11px] font-mono font-semibold uppercase tracking-wider text-[#123A73] mr-1">
            Shared Frames Inspected:
          </span>
          {sharedTimestamps.map((ts, idx) => (
            <span
              key={`${ts}-${idx}`}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#0B2545] text-white text-xs font-mono font-semibold tabular-nums"
            >
              <Clock size={11} />
              {ts}
            </span>
          ))}
          <span className="text-xs font-mono text-[#536884] ml-auto">
            {report.faceDetectionResult.facesDetected
              ? `${report.faceDetectionResult.estimatedFaceCount} face(s) detected`
              : 'No face detected'}
          </span>
        </div>

        {/* 3–4 Bullet Points Per Feature */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {features.map((feat) => (
            <div
              key={feat.title}
              className="p-4 rounded-2xl liquid-glass-inset space-y-2.5"
            >
              <p className="text-xs font-mono font-semibold uppercase tracking-wider text-[#123A73]">
                {feat.title}
              </p>
              <ul className="space-y-2">
                {feat.points.slice(0, 4).map((pt, i) => (
                  <li
                    key={i}
                    className="flex items-start gap-2.5 text-sm text-[#2B3E58] leading-relaxed"
                  >
                    <span className="w-1.5 h-1.5 rounded-full bg-[#16468A] mt-2 shrink-0" />
                    <span>{pt}</span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        {/* Timestamped Change Highlights */}
        {report.frameLevelFindings.length > 0 && (
          <div className="pt-1 space-y-2">
            <p className="text-xs font-mono font-semibold uppercase tracking-wider text-[#123A73]">
              Frame Changes at Particular Seconds
            </p>
            <div className="space-y-2">
              {report.frameLevelFindings.slice(0, 5).map((finding, idx) => (
                <div
                  key={`${finding.timestamp}-${idx}`}
                  className="p-3 rounded-xl liquid-glass-inset flex flex-col sm:flex-row sm:items-center gap-2.5"
                >
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#0B2545] text-white text-xs font-mono font-semibold tabular-nums w-fit shrink-0">
                    <Clock size={11} />
                    {finding.timestamp}
                  </span>
                  <p className="text-xs sm:text-sm text-[#0A1628] leading-relaxed">
                    {finding.observation}
                  </p>
                </div>
              ))}
            </div>
          </div>
        )}

      </HudPanel>
    </div>
  );
}

/* ==================== SHARED SUBCOMPONENTS ==================== */

function MetricPill({ label, value }: { label: string; value: string }) {
  return (
    <div className="p-3 rounded-xl liquid-glass-inset">
      <p className="text-[10px] font-mono uppercase tracking-wider text-[#536884] truncate">
        {label}
      </p>
      <p className="text-sm font-mono font-bold text-[#0A1628] mt-0.5 truncate">{value}</p>
    </div>
  );
}

function DetailRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="text-sm leading-relaxed">
      <span className="font-mono text-xs font-semibold uppercase tracking-wider text-[#123A73]">
        {label}:{' '}
      </span>
      <span className="text-[#2B3E58]">{value}</span>
    </div>
  );
}

function VerdictChip({
  verdict,
  isVideo = false,
}: {
  verdict: MultimodalReport['verdict'];
  isVideo?: boolean;
}) {
  if (verdict === 'SECURE') {
    return (
      <span className="inline-flex items-center gap-1 px-3 py-1 rounded-xl liquid-glass-inset border-[#0A1628]/25 text-xs font-mono font-bold uppercase tracking-wider text-[#0A1628]">
        <ShieldCheck size={13} />
        {isVideo ? 'Real' : 'Authentic / Secure'}
      </span>
    );
  }
  if (verdict === 'SUSPICIOUS') {
    return (
      <span className="inline-flex items-center gap-1 px-3 py-1 rounded-xl liquid-glass-inset border-[#16468A]/55 text-xs font-mono font-bold uppercase tracking-wider text-[#0B2545]">
        <AlertTriangle size={13} />
        Suspicious
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 px-3 py-1 rounded-xl liquid-btn-primary text-white text-xs font-mono font-bold uppercase tracking-wider">
      <AlertTriangle size={13} />
      {isVideo ? 'Fake / Manipulated' : 'Manipulated'}
    </span>
  );
}
