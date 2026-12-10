import React, { useState, useRef, useEffect } from 'react';
import {
  Upload,
  Mic,
  Square,
  AudioLines,
  AlertCircle,
  Loader2,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import { motion } from 'motion/react';
import { useAuth } from '../context/AuthContext';
import { extractAudioMetrics } from '../lib/audioProcessor';
import { analyzeAudioReport } from '../services/ai';
import { saveMultimodalReport } from '../lib/storage';
import {
  formatDuration,
  formatFileSize,
  type AudioAnalysisReport,
  type AudioClientMetrics,
} from '../types/reports';
import { HudPanel } from './VisualEffects';
import ReportViewer from './ReportViewer';

export default function AudioAnalyzer() {
  const { user } = useAuth();
  const [audioBlob, setAudioBlob] = useState<Blob | null>(null);
  const [fileName, setFileName] = useState('');
  const [fileType, setFileType] = useState('');
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [metrics, setMetrics] = useState<AudioClientMetrics | null>(null);

  const [isRecording, setIsRecording] = useState(false);
  const [recordingSec, setRecordingSec] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [stageText, setStageText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [report, setReport] = useState<AudioAnalysisReport | null>(null);

  const inputRef = useRef<HTMLInputElement>(null);
  const waveformCanvasRef = useRef<HTMLCanvasElement>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (audioUrl) URL.revokeObjectURL(audioUrl);
      stopMicrophoneStream();
      if (timerRef.current) window.clearInterval(timerRef.current);
    };
  }, [audioUrl]);

  // Draw crisp Canvas waveform visualization from real decoded peaks
  useEffect(() => {
    const canvas = waveformCanvasRef.current;
    if (!canvas || !metrics?.waveformPeaks?.length) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;
    const width = canvas.clientWidth || 600;
    const height = canvas.clientHeight || 110;
    canvas.width = width * dpr;
    canvas.height = height * dpr;
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, width, height);

    const peaks = metrics.waveformPeaks;
    const barW = Math.max(2, (width - 16) / peaks.length - 2);
    const step = (width - 16) / peaks.length;
    const midY = height / 2;

    // Subtle centerline
    ctx.strokeStyle = 'rgba(22, 70, 138, 0.2)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(8, midY);
    ctx.lineTo(width - 8, midY);
    ctx.stroke();

    peaks.forEach((amp, idx) => {
      const clamped = Math.max(0.05, Math.min(1, amp));
      const barH = clamped * (height - 20);
      const x = 8 + idx * step;
      const y = midY - barH / 2;
      const grad = ctx.createLinearGradient(0, y, 0, y + barH);
      grad.addColorStop(0, '#0B2545');
      grad.addColorStop(0.5, '#1D56A8');
      grad.addColorStop(1, '#0B2545');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.roundRect(x, y, barW, barH, 3);
      ctx.fill();
    });
  }, [metrics]);

  const stopMicrophoneStream = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
  };

  const loadAudioSource = async (blob: Blob, name: string, type: string) => {
    setError(null);
    setReport(null);

    if (blob.size > 24 * 1024 * 1024) {
      setError('Audio file exceeds the 24 MB upload limit.');
      return;
    }

    if (audioUrl) URL.revokeObjectURL(audioUrl);
    const url = URL.createObjectURL(blob);
    setAudioBlob(blob);
    setFileName(name);
    setFileType(type || blob.type || 'audio/webm');
    setAudioUrl(url);
    setMetrics(null);

    try {
      const extracted = await extractAudioMetrics(blob, blob.size);
      setMetrics(extracted);
    } catch (err: unknown) {
      setError(
        err instanceof Error
          ? err.message
          : 'Could not decode this audio format in the browser. Try MP3, WAV, M4A, OGG, or WEBM.'
      );
    }
  };

  const handleFileUpload = (file: File) => {
    const valid =
      file.type.startsWith('audio/') || /\.(mp3|wav|m4a|ogg|webm|aac|flac)$/i.test(file.name);
    if (!valid) {
      setError('Unsupported audio format. Please upload MP3, WAV, M4A, WEBM, or OGG.');
      return;
    }
    void loadAudioSource(file, file.name, file.type || 'audio/mpeg');
  };

  const startRecording = async () => {
    setError(null);
    setReport(null);
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setError('Microphone recording is not supported in this browser.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;

      const preferredMime = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : MediaRecorder.isTypeSupported('audio/webm')
        ? 'audio/webm'
        : '';

      const recorder = preferredMime
        ? new MediaRecorder(stream, { mimeType: preferredMime })
        : new MediaRecorder(stream);

      chunksRef.current = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      recorder.onstop = () => {
        stopMicrophoneStream();
        if (timerRef.current) {
          window.clearInterval(timerRef.current);
          timerRef.current = null;
        }
        setIsRecording(false);
        const mime = recorder.mimeType || 'audio/webm';
        const blob = new Blob(chunksRef.current, { type: mime });
        if (blob.size > 0) {
          const ts = new Date().toISOString().slice(11, 19).replace(/:/g, '-');
          void loadAudioSource(blob, `mic_recording_${ts}.webm`, mime.split(';')[0]);
        }
      };

      mediaRecorderRef.current = recorder;
      setRecordingSec(0);
      setIsRecording(true);
      recorder.start(250);
      timerRef.current = window.setInterval(() => {
        setRecordingSec((prev) => prev + 1);
      }, 1000);
    } catch {
      setError('Microphone access was denied or unavailable. Please allow microphone permission.');
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
  };

  const resetAnalyzer = () => {
    if (isRecording) stopRecording();
    if (audioUrl) URL.revokeObjectURL(audioUrl);
    setAudioBlob(null);
    setFileName('');
    setFileType('');
    setAudioUrl(null);
    setMetrics(null);
    setReport(null);
    setError(null);
    setProgress(0);
    setStageText('');
    if (inputRef.current) inputRef.current.value = '';
  };

  const handleAnalyzeAudio = async () => {
    if (!audioBlob || !user) return;
    setAnalyzing(true);
    setError(null);
    setProgress(18);
    setStageText('Extracting acoustic DSP telemetry (pitch, pauses, SNR)...');

    try {
      const dsp = metrics ?? (await extractAudioMetrics(audioBlob, audioBlob.size));
      setMetrics(dsp);

      setProgress(48);
      setStageText('Transcribing speech and inspecting vocal patterns & synthetic indicators...');

      const generated = await analyzeAudioReport({
        userId: user.uid,
        file: audioBlob,
        fileName,
        fileType,
        metrics: dsp,
      });

      setProgress(88);
      setStageText('Saving individual Audio Analysis Report to your vault...');

      const saved = (await saveMultimodalReport(generated)) as AudioAnalysisReport;
      setProgress(100);
      setReport(saved);
    } catch (err: unknown) {
      setError(
        err instanceof Error
          ? err.message
          : 'Audio analysis failed. Please check the recording and try again.'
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
            <AudioLines size={20} className="text-[#123A73]" />
            Audio Analyzer
          </h3>
          <p className="text-sm text-[#536884]">
            Evaluate speech transcription, pitch, speaking rate, pauses, background noise, and
            synthetic-voice indicators.
          </p>
        </div>

        {/* Single Hidden File Input for Initial Upload & Change Audio */}
        <input
          ref={inputRef}
          type="file"
          accept=".mp3,.wav,.m4a,.ogg,.webm,.aac,.flac,audio/*"
          className="hidden"
          onChange={(e) => {
            const chosen = e.target.files?.[0];
            if (chosen) handleFileUpload(chosen);
            e.target.value = '';
          }}
        />

        {/* Active Recording State OR Single Upload Area + Separate Record Audio Option OR Single Audio Preview */}
        {isRecording ? (
          <div className="rounded-2xl liquid-glass-inset p-10 flex flex-col items-center justify-center text-center gap-4 border border-[#16468A]/25">
            <div className="w-16 h-16 rounded-full flex items-center justify-center border-2 border-[#123A73] bg-[#123A73] text-white animate-pulse">
              <Mic size={26} />
            </div>
            <div>
              <p className="text-base font-heading font-bold text-[#0A1628]">
                Recording Audio · {formatDuration(recordingSec)}
              </p>
              <p className="text-xs text-[#536884] mt-1">
                Speak clearly into your microphone, then stop when ready to review.
              </p>
            </div>
            <button
              type="button"
              onClick={stopRecording}
              className="liquid-btn-primary rounded-xl px-6 py-2.5 text-xs font-mono font-semibold uppercase tracking-wider inline-flex items-center gap-2 cursor-pointer"
            >
              <Square size={13} />
              Stop Recording
            </button>
          </div>
        ) : !audioBlob ? (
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
                Drag and drop your audio here or{' '}
                <span className="text-[#16468A] underline underline-offset-4">Browse Files</span>
              </p>
              <div className="mt-2 space-y-1 text-xs font-mono text-[#536884]">
                <p>Supported formats: MP3, WAV, M4A, WEBM, OGG</p>
                <p>Maximum file size: 24 MB</p>
              </div>
            </div>

            <div className="md:col-span-5 rounded-2xl liquid-glass-inset p-8 flex flex-col items-center justify-center text-center gap-4 border border-[#16468A]/20">
              <div className="w-14 h-14 rounded-full flex items-center justify-center border-2 border-[#16468A]/40 liquid-glass text-[#123A73]">
                <Mic size={24} />
              </div>
              <div>
                <p className="text-base font-heading font-bold text-[#0A1628]">Record Audio</p>
                <p className="text-xs text-[#536884] mt-1">
                  Capture live speech directly from your microphone.
                </p>
              </div>
              <button
                type="button"
                onClick={startRecording}
                className="liquid-btn-primary rounded-xl px-5 py-2.5 text-xs font-mono font-semibold uppercase tracking-wider inline-flex items-center gap-2 cursor-pointer"
              >
                <Mic size={14} />
                Record Audio
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-5">
            {/* Single Audio Preview + Waveform Visualization */}
            <div className="p-5 rounded-2xl liquid-glass-inset space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                <div>
                  <p className="text-sm font-semibold text-[#0A1628] break-all">{fileName}</p>
                  <p className="text-xs font-mono text-[#536884]">
                    {fileType} · {formatFileSize(audioBlob.size)}
                    {metrics ? ` · Duration ${formatDuration(metrics.durationSec)}` : ''}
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
                      Change Audio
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

              {/* Waveform Canvas */}
              <div className="rounded-xl bg-[#FAF8F2]/80 border border-[#16468A]/18 p-2">
                <canvas
                  ref={waveformCanvasRef}
                  className="w-full h-28 block"
                  aria-label="Audio waveform visualization"
                />
              </div>

              {audioUrl && <audio controls src={audioUrl} className="w-full h-10" />}
            </div>

            {metrics && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <MiniMetric label="Duration" value={formatDuration(metrics.durationSec)} />
                <MiniMetric
                  label="Est. Pitch (F0)"
                  value={metrics.estimatedPitchHzMean ? `${metrics.estimatedPitchHzMean} Hz` : 'N/A'}
                />
                <MiniMetric label="Detected Pauses" value={`${metrics.pauseCount}`} />
                <MiniMetric label="Estimated SNR" value={`${metrics.estimatedSnrDb} dB`} />
              </div>
            )}

            {analyzing && (
              <div className="p-4 rounded-2xl liquid-glass-inset space-y-2">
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
            )}

            <button
              type="button"
              onClick={handleAnalyzeAudio}
              disabled={analyzing || !metrics}
              className="w-full liquid-btn-primary rounded-xl py-3.5 text-sm font-heading font-bold uppercase tracking-[0.12em] flex items-center justify-center gap-2.5 cursor-pointer disabled:opacity-60"
            >
              {analyzing ? (
                <>
                  <Loader2 size={16} className="animate-spin" />
                  Analyzing Audio...
                </>
              ) : (
                <>
                  <AudioLines size={17} />
                  Analyze Audio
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

function MiniMetric({ label, value }: { label: string; value: string }) {
  return (
    <div className="p-3 rounded-xl liquid-glass-inset">
      <p className="text-[10px] font-mono uppercase tracking-wider text-[#536884]">{label}</p>
      <p className="text-xs font-mono font-bold text-[#0A1628] mt-0.5">{value}</p>
    </div>
  );
}
