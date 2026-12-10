import React, { useState, useRef, useEffect } from 'react';
import {
  Upload,
  Image as ImageIcon,
  ScanSearch,
  AlertCircle,
  Loader2,
  Trash2,
  RefreshCw,
} from 'lucide-react';
import { motion } from 'motion/react';
import { useAuth } from '../context/AuthContext';
import { extractImageMetrics } from '../lib/imageProcessor';
import { analyzeImageReport } from '../services/ai';
import { saveMultimodalReport } from '../lib/storage';
import { formatFileSize, type ImageAnalysisReport, type ImageClientMetrics } from '../types/reports';
import { HudPanel, NavyRadarHud } from './VisualEffects';
import ReportViewer from './ReportViewer';

const ACCEPTED_IMAGE_TYPES = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];

export default function ImageScanner() {
  const { user } = useAuth();
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [previewMetrics, setPreviewMetrics] = useState<ImageClientMetrics | null>(null);
  const [normalizedPayload, setNormalizedPayload] = useState<{
    base64: string;
    mimeType: 'image/jpeg' | 'image/png' | 'image/webp';
  } | null>(null);

  const [isDragging, setIsDragging] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [progress, setProgress] = useState(0);
  const [stageText, setStageText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [report, setReport] = useState<ImageAnalysisReport | null>(null);

  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  const handleSelectFile = async (selected: File) => {
    setError(null);
    setReport(null);

    const lowerName = selected.name.toLowerCase();
    const validExt = /\.(jpe?g|png|webp)$/.test(lowerName);
    if (!ACCEPTED_IMAGE_TYPES.includes(selected.type.toLowerCase()) && !validExt) {
      setError('Unsupported image format. Please select a JPG, JPEG, PNG, or WEBP image.');
      return;
    }

    if (selected.size > 20 * 1024 * 1024) {
      setError('Image exceeds the 20 MB maximum file size.');
      return;
    }

    if (previewUrl) URL.revokeObjectURL(previewUrl);
    const url = URL.createObjectURL(selected);
    setFile(selected);
    setPreviewUrl(url);
    setPreviewMetrics(null);
    setNormalizedPayload(null);

    try {
      const extracted = await extractImageMetrics(selected);
      setPreviewMetrics(extracted.metrics);
      setNormalizedPayload({
        base64: extracted.normalizedBase64,
        mimeType: extracted.normalizedMimeType,
      });
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to decode selected image.');
    }
  };

  const resetScanner = () => {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setFile(null);
    setPreviewUrl(null);
    setPreviewMetrics(null);
    setNormalizedPayload(null);
    setReport(null);
    setError(null);
    setProgress(0);
    setStageText('');
    if (inputRef.current) inputRef.current.value = '';
  };

  const handleAnalyzeImage = async () => {
    if (!file || !user) return;
    setScanning(true);
    setError(null);
    setProgress(15);
    setStageText('Running pixel-level quality, sharpness & skin-colour analysis...');

    try {
      let metrics = previewMetrics;
      let payload = normalizedPayload;
      if (!metrics || !payload) {
        const extracted = await extractImageMetrics(file);
        metrics = extracted.metrics;
        payload = {
          base64: extracted.normalizedBase64,
          mimeType: extracted.normalizedMimeType,
        };
        setPreviewMetrics(metrics);
        setNormalizedPayload(payload);
      }

      setProgress(48);
      setStageText('Inspecting visible faces, expressions & visual artifacts with AI vision...');

      const generatedReport = await analyzeImageReport({
        userId: user.uid,
        fileName: file.name,
        fileType: file.type || payload.mimeType,
        normalizedBase64: payload.base64,
        normalizedMimeType: payload.mimeType,
        metrics,
      });

      setProgress(86);
      setStageText('Saving individual Image Analysis Report to your vault...');

      const saved = (await saveMultimodalReport(generatedReport)) as ImageAnalysisReport;
      setProgress(100);
      setReport(saved);
    } catch (err: unknown) {
      setError(
        err instanceof Error
          ? err.message
          : 'Image analysis failed. Please verify the image and try again.'
      );
    } finally {
      setScanning(false);
    }
  };

  if (report) {
    return <ReportViewer report={report} onAnalyzeAnother={resetScanner} />;
  }

  return (
    <div className="space-y-6">
      <HudPanel className="p-6 sm:p-8 space-y-6">
        <div className="border-b border-[#16468A]/15 pb-4 space-y-1">
          <h3 className="text-xl font-heading font-bold text-[#0A1628] flex items-center gap-2">
            <ImageIcon size={20} className="text-[#123A73]" />
            Image Scanner
          </h3>
          <p className="text-sm text-[#536884]">
            Evaluate visible faces, expressions, skin-colour distribution, image quality, and visual
            manipulation artifacts.
          </p>
        </div>

        {/* Single Hidden File Input for Initial Upload & Change Image */}
        <input
          ref={inputRef}
          type="file"
          accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
          className="hidden"
          onChange={(e) => {
            const chosen = e.target.files?.[0];
            if (chosen) void handleSelectFile(chosen);
            e.target.value = '';
          }}
        />

        {/* Single Drag-and-Drop Upload Area OR Single Image Preview */}
        {!file ? (
          <div
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                inputRef.current?.click();
              }
            }}
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setIsDragging(false);
              const dropped = e.dataTransfer.files?.[0];
              if (dropped) void handleSelectFile(dropped);
            }}
            onClick={() => inputRef.current?.click()}
            className={`rounded-2xl border-2 border-dashed p-12 text-center cursor-pointer transition-all ${
              isDragging
                ? 'border-[#16468A] bg-[#16468A]/10'
                : 'border-[#16468A]/30 liquid-glass-inset hover:border-[#16468A]/60'
            }`}
          >
            <div className="w-16 h-16 rounded-2xl liquid-glass mx-auto mb-4 flex items-center justify-center text-[#123A73]">
              <Upload size={26} />
            </div>
            <p className="text-base font-heading font-bold text-[#0A1628]">
              Drag and drop your image here or{' '}
              <span className="text-[#16468A] underline underline-offset-4">Browse Files</span>
            </p>
            <div className="mt-2.5 space-y-1 text-xs font-mono text-[#536884]">
              <p>Supported formats: JPG, JPEG, PNG, WEBP</p>
              <p>Maximum file size: 20 MB</p>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Single Image Preview */}
            <div className="lg:col-span-7 relative rounded-2xl overflow-hidden border border-[#16468A]/25 bg-[#0A1628]/5 flex items-center justify-center min-h-[280px] max-h-[420px]">
              {previewUrl && (
                <img
                  src={previewUrl}
                  alt={file.name}
                  className="max-h-[400px] w-auto object-contain"
                />
              )}
              {scanning && (
                <div className="absolute inset-0 bg-[#FAF8F2]/85 backdrop-blur-sm flex flex-col items-center justify-center gap-4 p-6 text-center">
                  <NavyRadarHud size={128} scanning>
                    <ScanSearch size={26} className="text-[#123A73]" />
                  </NavyRadarHud>
                  <div className="w-full max-w-xs space-y-2">
                    <div className="h-2 rounded-full bg-[#16468A]/15 overflow-hidden">
                      <motion.div
                        className="h-full bg-gradient-to-r from-[#0B2545] to-[#2563B8]"
                        animate={{ width: `${progress}%` }}
                        transition={{ duration: 0.3 }}
                      />
                    </div>
                    <p className="text-xs font-mono text-[#0A1628] font-semibold">
                      {progress}% — {stageText}
                    </p>
                  </div>
                </div>
              )}
            </div>

            {/* Preview Details, Change/Remove Controls & Single Analyze Image Button */}
            <div className="lg:col-span-5 space-y-4">
              <div className="p-4 rounded-2xl liquid-glass-inset space-y-3">
                <div className="space-y-1">
                  <p className="text-xs font-mono uppercase tracking-wider text-[#123A73] font-semibold">
                    Selected Image
                  </p>
                  <p className="text-sm font-semibold text-[#0A1628] break-all">{file.name}</p>
                  <p className="text-xs font-mono text-[#536884]">
                    {file.type || 'image'} · {formatFileSize(file.size)}
                  </p>
                </div>

                {!scanning && (
                  <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-[#16468A]/12">
                    <button
                      type="button"
                      onClick={() => inputRef.current?.click()}
                      className="liquid-btn-glass rounded-xl px-3.5 py-2 text-xs font-mono uppercase tracking-wider text-[#123A73] inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <RefreshCw size={13} />
                      Change Image
                    </button>
                    <button
                      type="button"
                      onClick={resetScanner}
                      className="liquid-btn-glass rounded-xl px-3.5 py-2 text-xs font-mono uppercase tracking-wider text-[#2B3E58] inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Trash2 size={13} />
                      Remove
                    </button>
                  </div>
                )}
              </div>

              {previewMetrics && (
                <div className="grid grid-cols-2 gap-3">
                  <MiniMetric
                    label="Dimensions"
                    value={`${previewMetrics.width} × ${previewMetrics.height}`}
                  />
                  <MiniMetric label="Quality Est." value={previewMetrics.qualityGrade} />
                  <MiniMetric label="Brightness" value={`${previewMetrics.meanBrightness}/255`} />
                  <MiniMetric label="Sharpness" value={`${previewMetrics.sharpnessScore}/100`} />
                  <MiniMetric label="RMS Contrast" value={`${previewMetrics.rmsContrast}`} />
                  <MiniMetric
                    label="Skin-Tone ROI"
                    value={`${previewMetrics.skinPixelRatio}%`}
                  />
                </div>
              )}

              <button
                type="button"
                onClick={handleAnalyzeImage}
                disabled={scanning}
                className="w-full liquid-btn-primary rounded-xl py-3.5 text-sm font-heading font-bold uppercase tracking-[0.12em] flex items-center justify-center gap-2.5 cursor-pointer disabled:opacity-60"
              >
                {scanning ? (
                  <>
                    <Loader2 size={16} className="animate-spin" />
                    Analyzing Image...
                  </>
                ) : (
                  <>
                    <ScanSearch size={17} />
                    Analyze Image
                  </>
                )}
              </button>
            </div>
          </div>
        )}

        {error && (
          <div className="p-4 rounded-2xl liquid-glass-alert flex items-start gap-3 text-sm text-[#0A1628]">
            <AlertCircle size={18} className="text-[#123A73] shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}
      </HudPanel>
    </div>
  );
}

function MiniMetric({ label, value }: { label: string; value: string }) {
  return (
    <div className="p-3 rounded-xl liquid-glass-inset">
      <p className="text-[10px] font-mono uppercase tracking-wider text-[#536884]">{label}</p>
      <p className="text-xs font-mono font-bold text-[#0A1628] mt-0.5">{value}</p>
    </div>
  );
}
