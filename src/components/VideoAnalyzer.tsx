import React, { useState, useRef, useEffect } from 'react';
import {
  Upload,
  Camera,
  Square,
  Video as VideoIcon,
  AlertCircle,
  Loader2,
  RefreshCw,
  Trash2,
  Activity,
} from 'lucide-react';
import { motion } from 'motion/react';
import { useAuth } from '../context/AuthContext';
import { extractVideoFramesAndSignals } from '../lib/videoProcessor';
import { analyzeVideoReport } from '../services/ai';
import { saveMultimodalReport } from '../lib/storage';
import {
  formatDuration,
  formatFileSize,
  type VideoAnalysisReport,
} from '../types/reports';
import { HudPanel } from './VisualEffects';
import ReportViewer from './ReportViewer';

interface VideoQuickMeta {
  durationSec: number;
  width: number;
  height: number;
}

export default function VideoAnalyzer() {
  const { user } = useAuth();
  const [videoBlob, setVideoBlob] = useState<Blob | null>(null);
  const [fileName, setFileName] = useState('');
  const [fileType, setFileType] = useState('');
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [quickMeta, setQuickMeta] = useState<VideoQuickMeta | null>(null);

  const [isRecording, setIsRecording] = useState(false);
  const [recordingSec, setRecordingSec] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [stageText, setStageText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [report, setReport] = useState<VideoAnalysisReport | null>(null);

  const inputRef = useRef<HTMLInputElement>(null);
  const livePreviewRef = useRef<HTMLVideoElement>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (videoUrl) URL.revokeObjectURL(videoUrl);
      stopCameraStream();
      if (timerRef.current) window.clearInterval(timerRef.current);
    };
  }, [videoUrl]);

  const stopCameraStream = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (livePreviewRef.current) {
      livePreviewRef.current.srcObject = null;
    }
  };

  const loadVideoSource = (blob: Blob, name: string, type: string) => {
    setError(null);
    setReport(null);

    if (blob.size > 150 * 1024 * 1024) {
      setError('Video exceeds the 150 MB browser analysis limit.');
      return;
    }

    if (videoUrl) URL.revokeObjectURL(videoUrl);
    const url = URL.createObjectURL(blob);
    setVideoBlob(blob);
    setFileName(name);
    setFileType(type || blob.type || 'video/mp4');
    setVideoUrl(url);
    setQuickMeta(null);
  };

  const handleFileUpload = (file: File) => {
    const valid =
      file.type.startsWith('video/') || /\.(mp4|mov|webm|m4v|ogg|mkv)$/i.test(file.name);
    if (!valid) {
      setError('Unsupported video format. Please upload MP4, MOV, or WEBM.');
      return;
    }
    loadVideoSource(file, file.name, file.type || 'video/mp4');
  };

  const startCameraRecording = async () => {
    setError(null);
    setReport(null);
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setError('Camera video recording is not supported in this browser.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: 'user' },
        audio: true,
      });
      streamRef.current = stream;
      setIsRecording(true);
      setRecordingSec(0);

      // Attach stream after render tick so <video> element is mounted
      window.setTimeout(() => {
        if (livePreviewRef.current && streamRef.current) {
          livePreviewRef.current.srcObject = streamRef.current;
          void livePreviewRef.current.play().catch(() => undefined);
        }
      }, 60);

      const preferredMime = MediaRecorder.isTypeSupported('video/webm;codecs=vp8,opus')
        ? 'video/webm;codecs=vp8,opus'
        : MediaRecorder.isTypeSupported('video/webm')
        ? 'video/webm'
        : '';

      const recorder = preferredMime
        ? new MediaRecorder(stream, { mimeType: preferredMime })
        : new MediaRecorder(stream);

      chunksRef.current = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      recorder.onstop = () => {
        stopCameraStream();
        if (timerRef.current) {
          window.clearInterval(timerRef.current);
          timerRef.current = null;
        }
        setIsRecording(false);
        const mime = recorder.mimeType || 'video/webm';
        const blob = new Blob(chunksRef.current, { type: mime });
        if (blob.size > 0) {
          const ts = new Date().toISOString().slice(11, 19).replace(/:/g, '-');
          loadVideoSource(blob, `camera_capture_${ts}.webm`, mime.split(';')[0]);
        }
      };

      mediaRecorderRef.current = recorder;
      recorder.start(300);
      timerRef.current = window.setInterval(() => {
        setRecordingSec((prev) => prev + 1);
      }, 1000);
    } catch {
      stopCameraStream();
      setIsRecording(false);
      setError('Camera/microphone access was denied or unavailable. Please allow permissions.');
    }
  };

  const stopCameraRecording = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
  };

  const resetAnalyzer = () => {
    if (isRecording) stopCameraRecording();
    if (videoUrl) URL.revokeObjectURL(videoUrl);
    setVideoBlob(null);
    setFileName('');
    setFileType('');
    setVideoUrl(null);
    setQuickMeta(null);
    setReport(null);
    setError(null);
    setProgress(0);
    setStageText('');
    if (inputRef.current) inputRef.current.value = '';
  };

  const handleAnalyzeVideo = async () => {
    if (!videoBlob || !user) return;
    setAnalyzing(true);
    setError(null);
    setProgress(5);
    setStageText('Initializing multi-frame video extractor...');

    try {
      const { metrics, keyframes } = await extractVideoFramesAndSignals(
        videoBlob,
        (pct, stage) => {
          setProgress(pct);
          setStageText(stage);
        }
      );

      setProgress(78);
      setStageText(
        `Inspecting ${keyframes.length} timestamped keyframes for facial expressions, eye movement, skin colour, motion & deepfake indicators...`
      );

      const generated = await analyzeVideoReport({
        userId: user.uid,
        fileName,
        fileType,
        keyframes,
        metrics,
      });

      setProgress(94);
      setStageText('Saving individual Video Analysis Report to your vault...');

      const saved = (await saveMultimodalReport(generated)) as VideoAnalysisReport;
      setProgress(100);
      setReport(saved);
    } catch (err: unknown) {
      setError(
        err instanceof Error
          ? err.message
          : 'Video analysis could not be completed. Ensure the video uses a browser-supported codec (MP4 H.264 / WEBM).'
      );
    } finally {
      setAnalyzing(false);
    }
  };

  if (report) {
    return <ReportViewer report={report} onAnalyzeAnother={resetAnalyzer} />;
  }

  return (
    <div className="space-y-6">
      <HudPanel className="p-6 sm:p-8 space-y-6">
        <div className="border-b border-[#16468A]/15 pb-4 space-y-1">
          <h3 className="text-xl font-heading font-bold text-[#0A1628] flex items-center gap-2">
            <VideoIcon size={20} className="text-[#123A73]" />
            Video Analyzer
          </h3>
          <p className="text-sm text-[#536884]">
            Evaluate multi-frame facial expressions, eye movement, skin-colour &amp; optical rPPG
            signals, motion continuity, and deepfake indicators.
          </p>
        </div>

        {/* Single Hidden File Input for Initial Upload & Change Video */}
        <input
          ref={inputRef}
          type="file"
          accept=".mp4,.mov,.webm,.m4v,video/*"
          className="hidden"
          onChange={(e) => {
            const chosen = e.target.files?.[0];
            if (chosen) handleFileUpload(chosen);
            e.target.value = '';
          }}
        />

        {/* Live Camera Recording Preview OR Single Upload Area + Separate Record Video Option OR Single Video Preview */}
        {isRecording ? (
          <div className="space-y-4">
            <div className="relative rounded-2xl overflow-hidden border border-[#16468A]/35 bg-[#0A1628] aspect-video max-h-[420px] mx-auto flex items-center justify-center">
              <video
                ref={livePreviewRef}
                muted
                playsInline
                autoPlay
                className="w-full h-full object-cover"
              />
              <div className="absolute top-3 left-3 px-3 py-1.5 rounded-xl bg-[#0B2545]/90 text-white text-xs font-mono font-semibold flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-red-400 animate-pulse" />
                REC · {formatDuration(recordingSec)}
              </div>
            </div>
            <div className="flex items-center justify-center gap-3">
              <button
                type="button"
                onClick={stopCameraRecording}
                className="liquid-btn-primary rounded-xl px-6 py-3 text-xs font-mono font-semibold uppercase tracking-wider inline-flex items-center gap-2 cursor-pointer"
              >
                <Square size={14} />
                Stop Recording
              </button>
            </div>
          </div>
        ) : !videoBlob ? (
          <div className="grid grid-cols-1 md:grid-cols-12 gap-5">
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
                if (dropped) handleFileUpload(dropped);
              }}
              onClick={() => inputRef.current?.click()}
              className={`md:col-span-7 rounded-2xl border-2 border-dashed p-10 text-center cursor-pointer transition-all flex flex-col items-center justify-center ${
                isDragging
                  ? 'border-[#16468A] bg-[#16468A]/10'
                  : 'border-[#16468A]/30 liquid-glass-inset hover:border-[#16468A]/60'
              }`}
            >
              <div className="w-14 h-14 rounded-2xl liquid-glass mx-auto mb-3.5 flex items-center justify-center text-[#123A73]">
                <Upload size={24} />
              </div>
              <p className="text-base font-heading font-bold text-[#0A1628]">
                Drag and drop your video here or{' '}
                <span className="text-[#16468A] underline underline-offset-4">Browse Files</span>
              </p>
              <div className="mt-2 space-y-1 text-xs font-mono text-[#536884]">
                <p>Supported formats: MP4, MOV, WEBM</p>
                <p>Maximum file size: 150 MB</p>
              </div>
            </div>

            <div className="md:col-span-5 rounded-2xl liquid-glass-inset p-8 flex flex-col items-center justify-center text-center gap-4 border border-[#16468A]/20">
              <div className="w-14 h-14 rounded-full liquid-glass border-2 border-[#16468A]/40 flex items-center justify-center text-[#123A73]">
                <Camera size={24} />
              </div>
              <div>
                <p className="text-base font-heading font-bold text-[#0A1628]">Record Video</p>
                <p className="text-xs text-[#536884] mt-1">
                  Capture a live clip directly from your camera.
                </p>
              </div>
              <button
                type="button"
                onClick={startCameraRecording}
                className="liquid-btn-primary rounded-xl px-5 py-2.5 text-xs font-mono font-semibold uppercase tracking-wider inline-flex items-center gap-2 cursor-pointer"
              >
                <Camera size={14} />
                Record Video
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-5">
            {/* Single Video Preview + Playback Controls */}
            <div className="rounded-2xl overflow-hidden border border-[#16468A]/25 bg-[#0A1628] max-h-[420px] flex items-center justify-center">
              {videoUrl && (
                <video
                  controls
                  playsInline
                  src={videoUrl}
                  onLoadedMetadata={(e) => {
                    const v = e.currentTarget;
                    setQuickMeta({
                      durationSec: Number.isFinite(v.duration) ? v.duration : 0,
                      width: v.videoWidth || 0,
                      height: v.videoHeight || 0,
                    });
                  }}
                  className="max-h-[400px] w-full object-contain"
                />
              )}
            </div>

            {/* File Details + Change/Remove Controls */}
            <div className="p-4 rounded-2xl liquid-glass-inset flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-sm font-semibold text-[#0A1628] truncate">{fileName}</p>
                <p className="text-xs font-mono text-[#536884]">
                  {formatFileSize(videoBlob.size)}
                  {quickMeta && quickMeta.durationSec > 0
                    ? ` · ${formatDuration(quickMeta.durationSec)}`
                    : ''}
                  {quickMeta && quickMeta.width > 0
                    ? ` · ${quickMeta.width} × ${quickMeta.height}`
                    : ''}
                </p>
              </div>
              {!analyzing && (
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => inputRef.current?.click()}
                    className="liquid-btn-glass rounded-xl px-3.5 py-2 text-xs font-mono uppercase tracking-wider text-[#123A73] inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <RefreshCw size={13} />
                    Change Video
                  </button>
                  <button
                    type="button"
                    onClick={resetAnalyzer}
                    className="liquid-btn-glass rounded-xl px-3.5 py-2 text-xs font-mono uppercase tracking-wider text-[#2B3E58] inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Trash2 size={13} />
                    Remove
                  </button>
                </div>
              )}
            </div>

            {analyzing && (
              <div className="p-4 rounded-2xl liquid-glass-inset space-y-2.5">
                <div className="flex items-center justify-between text-xs font-mono text-[#123A73]">
                  <span className="inline-flex items-center gap-1.5 font-semibold">
                    <Activity size={13} className="animate-pulse" />
                    Multi-Frame &amp; Signal Extraction Pipeline
                  </span>
                  <span className="font-bold tabular-nums">{progress}%</span>
                </div>
                <div className="h-2.5 rounded-full bg-[#16468A]/15 overflow-hidden">
                  <motion.div
                    className="h-full bg-gradient-to-r from-[#0B2545] to-[#2563B8]"
                    animate={{ width: `${progress}%` }}
                    transition={{ duration: 0.25 }}
                  />
                </div>
                <p className="text-xs font-mono text-[#0A1628]">{stageText}</p>
              </div>
            )}

            <button
              type="button"
              onClick={handleAnalyzeVideo}
              disabled={analyzing}
              className="w-full liquid-btn-primary rounded-xl py-3.5 text-sm font-heading font-bold uppercase tracking-[0.12em] flex items-center justify-center gap-2.5 cursor-pointer disabled:opacity-60"
            >
              {analyzing ? (
                <>
                  <Loader2 size={16} className="animate-spin" />
                  Analyzing Video...
                </>
              ) : (
                <>
                  <VideoIcon size={17} />
                  Analyze Video
                </>
              )}
            </button>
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
