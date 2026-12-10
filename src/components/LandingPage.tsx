import React, { useState } from 'react';
import {
  Shield,
  ChevronRight,
  Eye,
  AudioWaveform,
  FileText,
  Film,
  ScanFace,
  ArrowUpRight,
  Lock,
} from 'lucide-react';
import { motion } from 'motion/react';
import {
  CircuitBackground,
  HudPanel,
  NavyRadarHud,
  HudDivider,
  Card3D,
  HudCursorReticle,
  PanelEntrance,
} from './VisualEffects';
import biometricScanImg from '../assets/images/navy_biometric_scan_1796849402409.jpg';
import voiceCloneImg from '../assets/images/voice_clone_waveform_1796852053435.jpg';
import videoForensicsImg from '../assets/images/video_frame_forensics_1796852053952.jpg';
import firDossierImg from '../assets/images/fir_forensic_dossier_1796852054380.jpg';

const LOGO_SRC = '/assets/aistudio/WhatsApp_Image_2026-12-10_at_12.11.31_AM_9ac23b12.jpeg';
const REAL_VS_DEEPFAKE_SRC = '/assets/aistudio/image_bed104ef.png';

type ComparisonFocus = 'ocular' | 'skin' | 'contours';

const COMPARISON_INSIGHTS: Record<
  ComparisonFocus,
  { label: string; title: string; detail: string }
> = {
  ocular: {
    label: 'Ocular Geometry',
    title: 'Asymmetric Iris Reflection & Eyelid Alignment',
    detail:
      'Synthetic generators frequently introduce subtle pupil eccentricity, mismatched specular catchlights, and slight eyelid curvature drift invisible at a casual glance.',
  },
  skin: {
    label: 'Skin Micro-Texture',
    title: 'Over-Smoothed Pore Frequency & Blending Seams',
    detail:
      'Authentic camera sensors preserve organic skin grain and micro-shadows, whereas neural face swaps flatten fine high-frequency detail around the cheeks and brow.',
  },
  contours: {
    label: 'Jawline & Hair',
    title: 'Boundary Transition & Ambient Shadow Coherence',
    detail:
      'Vastav AI cross-checks hair-strand edge sharpness, neck illumination falloff, and cheek contour proportions to expose blended synthetic overlays.',
  },
};

export default function LandingPage({ onOpenLogin }: { onOpenLogin: () => void }) {
  const [focus, setFocus] = useState<ComparisonFocus>('ocular');
  const activeInsight = COMPARISON_INSIGHTS[focus];

  return (
    <div className="min-h-screen bg-[#FAF8F2] text-[#0A1628] selection:bg-[#16468A]/20 selection:text-[#0A1628] relative overflow-x-hidden">
      <CircuitBackground animated />
      <HudCursorReticle enabled />

      {/* Strict 3-Zone Ivory & Navy Liquid-Glass Top Bar */}
      <header className="fixed top-0 inset-x-0 z-50 h-20 liquid-chrome border-b border-[#16468A]/20">
        <div className="max-w-7xl mx-auto px-6 lg:px-10 h-full flex items-center justify-between gap-8">
          {/* Zone 1: Brand Wordmark */}
          <a
            href="#top"
            className="flex items-center gap-3 whitespace-nowrap shrink-0 group"
          >
            <div className="w-10 h-10 rounded-full overflow-hidden border border-[#16468A]/55 bg-white shadow-[0_0_16px_rgba(22,70,138,0.22)] shrink-0">
              <img
                src={LOGO_SRC}
                alt="Vastav AI Seal"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover scale-[1.03]"
              />
            </div>
            <span className="text-xl font-heading font-bold tracking-[0.12em] uppercase text-[#0A1628] group-hover:text-[#123A73] transition-colors">
              Vastav AI
            </span>
          </a>

          {/* Primary Liquid-Glass CTA */}
          <div className="shrink-0">
            <button
              onClick={onOpenLogin}
              className="liquid-btn-primary rounded-xl px-6 py-2.5 text-sm font-bold tracking-[0.06em] whitespace-nowrap shrink-0 cursor-pointer"
            >
              Sign In
            </button>
          </div>
        </div>
      </header>

      {/* Hero Section with Real vs. Deepfake Showcase */}
      <section id="top" className="relative z-10 pt-32 pb-20 px-6 lg:px-10">
        <div className="max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
          {/* Left Hero Copy */}
          <div className="lg:col-span-6 space-y-7">
            <div className="text-xs font-mono font-semibold tracking-[0.2em] uppercase text-[#123A73]">
              <span className="font-heading">Vastav AI</span> · Shield of Truth · Multi-Modal Cyber Forensics
            </div>

            <motion.h1
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
              className="font-heading font-bold tracking-tight text-[#0A1628] leading-[1.06] max-w-2xl"
              style={{
                fontSize: 'clamp(2.35rem, 4.5vw, 4rem)',
                textWrap: 'balance',
              }}
            >
              Detect Deepfakes. Verify what&apos;s{' '}
              <span className="text-[#16468A] drop-shadow-[0_0_20px_rgba(22,70,138,0.2)]">
                Real
              </span>
            </motion.h1>

            <p className="text-base lg:text-lg text-[#2B3E58] max-w-xl leading-relaxed">
              Vastav AI analyzes images, videos, and audio to detect deepfakes, manipulated media,
              and cloned voices.
            </p>

            <div className="flex flex-wrap items-center gap-4 pt-1">
              <button
                onClick={onOpenLogin}
                className="liquid-btn-primary rounded-2xl px-8 py-4 text-sm font-bold tracking-[0.06em] inline-flex items-center gap-3 cursor-pointer whitespace-nowrap"
              >
                Start Forensic Scan
                <ChevronRight size={18} />
              </button>

              <a
                href="#capabilities"
                className="liquid-btn-glass rounded-2xl px-7 py-4 text-sm font-semibold tracking-[0.04em] inline-flex items-center gap-2 whitespace-nowrap"
              >
                Explore Forensics
                <ArrowUpRight size={16} className="text-[#123A73]" />
              </a>
            </div>

            <div className="pt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs font-accent text-[#536884]">
              <span className="font-accent">Images, Video &amp; Audio up to 25 MB</span>
              <span aria-hidden="true" className="text-[#16468A]">·</span>
              <span className="font-accent">Monochrome F.I.R. PDF Export</span>
              <span aria-hidden="true" className="text-[#16468A]">·</span>
              <span className="font-accent">Private Cloud Vault</span>
            </div>
          </div>

          {/* Right Hero Focal Anchor: Real vs. Deepfake Forensic Exhibit */}
          <div id="comparison" className="lg:col-span-6 scroll-mt-28">
            <Card3D>
              <HudPanel
                withScanLine
                entrance="bottom-right"
                delay={0.08}
                className="p-4 sm:p-5 space-y-4"
              >
                <div className="relative rounded-2xl overflow-hidden border border-[#16468A]/35 bg-white shadow-[0_12px_30px_rgba(11,37,69,0.12)]">
                  <img
                    src={REAL_VS_DEEPFAKE_SRC}
                    alt="Side-by-side forensic comparison showing an authentic real portrait next to an AI-generated deepfake portrait"
                    referrerPolicy="no-referrer"
                    className="w-full h-auto object-cover block"
                  />
                </div>

                {/* Interactive Forensic Inspection Focus Tabs */}
                <div className="p-4 rounded-2xl liquid-glass-inset space-y-3">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {(Object.keys(COMPARISON_INSIGHTS) as ComparisonFocus[]).map((key) => {
                      const active = focus === key;
                      return (
                        <button
                          key={key}
                          type="button"
                          onClick={() => setFocus(key)}
                          className={`relative px-3.5 py-1.5 rounded-xl text-xs font-semibold tracking-[0.04em] transition-colors cursor-pointer whitespace-nowrap ${
                            active
                              ? 'text-white'
                              : 'text-[#2B3E58] hover:text-[#0A1628] hover:bg-[#16468A]/10'
                          }`}
                        >
                          {active && (
                            <motion.span
                              layoutId="landing-focus-slider"
                              transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                              className="absolute inset-0 rounded-xl liquid-btn-primary pointer-events-none"
                            />
                          )}
                          <span className="relative z-10">
                            {COMPARISON_INSIGHTS[key].label}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                  <div className="space-y-1">
                    <p className="text-sm font-heading font-bold text-[#0A1628]">
                      {activeInsight.title}
                    </p>
                    <p className="text-xs text-[#2B3E58] leading-relaxed">
                      {activeInsight.detail}
                    </p>
                  </div>
                </div>
              </HudPanel>
            </Card3D>
          </div>
        </div>
      </section>

      <div className="max-w-7xl mx-auto px-6 lg:px-10 relative z-10">
        <HudDivider />
      </div>

      {/* Visual Capabilities Showcase (Asymmetric Bento Gallery) */}
      <section id="capabilities" className="relative z-10 py-24 px-6 lg:px-10">
        <div className="max-w-7xl mx-auto space-y-12">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
            <p className="text-sm text-[#536884] max-w-md leading-relaxed">
              Every uploaded file is examined across multiple forensic dimensions before generating
              a structured verdict and official F.I.R. PDF.
            </p>
          </div>

          {/* 4-Card Visual Forensic Gallery */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
            {/* 01. Visual Deepfake & Biometric Mesh (7 cols) */}
            <VisualCapabilityCard
              className="lg:col-span-7"
              index="01"
              entrance="bottom-left"
              delay={0}
              icon={<Eye size={18} />}
              title="Biometric Facial Topography & Deepfake Scan"
              description="Maps facial contour alignment, iris reflection coherence, skin micro-texture, and subtle neural blending edges left by face-swap and diffusion models."
              imageSrc={biometricScanImg}
              imageAlt="Navy blue wireframe biometric facial topography scan visualization"
              caption="3D facial landmark coherence & synthesis boundary audit"
            />

            {/* 02. Voice Clone Inspection (5 cols) */}
            <VisualCapabilityCard
              className="lg:col-span-5"
              index="02"
              entrance="bottom-right"
              delay={0.1}
              icon={<AudioWaveform size={18} />}
              title="Voice Clone & Harmonic Spectrogram"
              description="Examines vocal recordings for unnatural frequency cutoffs, robotic cadence, phase discontinuities, and missing breath intervals found in cloned speech."
              imageSrc={voiceCloneImg}
              imageAlt="Forensic audio spectrogram comparing natural human speech against synthetic voice clone artifacts"
              caption="Harmonic spectrum & breath cadence inspection"
            />

            {/* 03. Temporal Video Analysis (5 cols) */}
            <VisualCapabilityCard
              className="lg:col-span-5"
              index="03"
              entrance="bottom-left"
              delay={0.05}
              icon={<Film size={18} />}
              title="Temporal Video Motion Forensics"
              description="Tracks frame-to-frame optical flow, lip-synchronization drift, and micro-expression glitches across MP4 and MOV footage."
              imageSrc={videoForensicsImg}
              imageAlt="Sequential video frame timeline with navy blue facial tracking and optical motion grids"
              caption="Frame sequence optical flow & lip-sync verification"
            />

            {/* 04. Official Monochrome F.I.R. Export (7 cols) */}
            <VisualCapabilityCard
              className="lg:col-span-7"
              index="04"
              entrance="bottom-right"
              delay={0.14}
              icon={<FileText size={18} />}
              title="Digital Report Export"
              description="Get simple report PDF showing the uploaded photo, video, or audio is real or fake, along with the analysis report."
              imageSrc={firDossierImg}
              imageAlt="Printed black-and-white formal forensic verification report dossier on an ivory stone desk"
              caption="Print-ready black-and-white F.I.R. annexure with signature lines"
            />
          </div>
        </div>
      </section>

      <div className="max-w-7xl mx-auto px-6 lg:px-10 relative z-10">
        <HudDivider />
      </div>

      {/* 4-Stage Forensic Pipeline */}
      <section id="pipeline" className="relative z-10 py-24 px-6 lg:px-10">
        <div className="max-w-7xl mx-auto space-y-12">
          <div className="max-w-2xl space-y-3">
            <p className="text-xs font-mono font-semibold uppercase tracking-[0.2em] text-[#123A73]">
              Verification Workflow
            </p>
            <h2 className="text-3xl lg:text-4xl font-heading font-bold tracking-tight text-[#0A1628]">
              Four-Stage Forensic Analysis Pipeline
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 relative">
            <PipelineStep
              step="01"
              entrance="bottom-left"
              delay={0}
              title="Media Ingestion"
              description="Upload an image, audio clip, or video file directly from your device into the encrypted scanning terminal."
            />
            <PipelineStep
              step="02"
              entrance="bottom-right"
              delay={0.08}
              title="Signal Inspection"
              description="Our server-side Gemini forensic engine inspects visual geometry, lighting cues, and acoustic signatures."
            />
            <PipelineStep
              step="03"
              entrance="bottom-left"
              delay={0.16}
              title="Structured Verdict"
              description="Receive an authenticity index, risk classification, certainty rating, and clear plain-English findings."
            />
            <PipelineStep
              step="04"
              entrance="bottom-right"
              delay={0.24}
              title="Vault & F.I.R. Export"
              description="Preserve records permanently in your private cloud vault and download a monochrome F.I.R. PDF anytime."
            />
          </div>
        </div>
      </section>

      <div className="max-w-7xl mx-auto px-6 lg:px-10 relative z-10">
        <HudDivider />
      </div>

      {/* Shield of Truth Assurance & Radar Section */}
      <section id="documentation" className="relative z-10 py-24 px-6 lg:px-10">
        <div className="max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
          <div className="lg:col-span-5">
            <HudPanel
              withScanLine
              className="h-full p-8 flex flex-col items-center justify-between gap-8"
            >
              <div className="w-full flex items-center justify-between text-[11px] font-mono uppercase tracking-[0.16em] text-[#536884]">
                <span>Vastav Core</span>
                <span className="text-[#123A73] font-semibold">Shield of Truth</span>
              </div>

              <NavyRadarHud size={260} scanning>
                <div className="w-24 h-24 rounded-full overflow-hidden border-2 border-[#16468A] bg-white shadow-[0_0_32px_rgba(22,70,138,0.3)]">
                  <img
                    src={LOGO_SRC}
                    alt="Vastav AI Shield of Truth Emblem"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover scale-[1.03]"
                  />
                </div>
              </NavyRadarHud>

              <div className="w-full p-4 rounded-2xl liquid-glass-inset grid grid-cols-3 gap-4 text-center">
                <div>
                  <p className="text-lg font-heading font-bold text-[#0A1628] tabular-nums">3</p>
                  <p className="text-[11px] font-mono text-[#536884] uppercase tracking-wider">
                    Modalities
                  </p>
                </div>
                <div className="border-x border-[#16468A]/20">
                  <p className="text-lg font-heading font-bold text-[#123A73] tabular-nums">
                    25 MB
                  </p>
                  <p className="text-[11px] font-mono text-[#536884] uppercase tracking-wider">
                    Max Asset
                  </p>
                </div>
                <div>
                  <p className="text-lg font-heading font-bold text-[#0A1628] tabular-nums">
                    F.I.R.
                  </p>
                  <p className="text-[11px] font-mono text-[#536884] uppercase tracking-wider">
                    PDF Ready
                  </p>
                </div>
              </div>
            </HudPanel>
          </div>

          <div className="lg:col-span-7 flex flex-col justify-between gap-8">
            <div className="space-y-4">
              <p className="text-xs font-mono font-semibold uppercase tracking-[0.2em] text-[#123A73]">
                Detect · Investigate · Verify · Protect
              </p>
              <h2
                className="text-3xl lg:text-4xl font-heading font-bold tracking-tight text-[#0A1628]"
                style={{ textWrap: 'balance' }}
              >
                Built for Clarity Under High-Stakes Scrutiny
              </h2>
              <p className="text-base text-[#2B3E58] leading-relaxed">
                Technical probabilities alone are never enough during an investigation. Vastav AI
                pairs quantitative integrity metrics with plain-language briefings, persistent
                account-isolated cloud storage, and formal monochrome F.I.R. annexures.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <HudPanel interactive entrance="bottom-right" delay={0} className="p-5 space-y-2.5">
                <div className="w-10 h-10 rounded-xl liquid-glass-inset flex items-center justify-center text-[#123A73]">
                  <ScanFace size={20} />
                </div>
                <h3 className="text-sm font-heading font-semibold text-[#0A1628]">
                  Plain-English Briefings
                </h3>
                <p className="text-xs text-[#2B3E58] leading-relaxed">
                  Translates complex visual and acoustic cues into clear explanations anyone can
                  verify immediately.
                </p>
              </HudPanel>

              <HudPanel interactive entrance="bottom-right" delay={0.09} className="p-5 space-y-2.5">
                <div className="w-10 h-10 rounded-xl liquid-glass-inset flex items-center justify-center text-[#123A73]">
                  <Shield size={20} />
                </div>
                <h3 className="text-sm font-heading font-semibold text-[#0A1628]">
                  Formal F.I.R. Format
                </h3>
                <p className="text-xs text-[#2B3E58] leading-relaxed">
                  Exports numbered black-and-white documents with reference IDs, exhibit metadata,
                  and signature lines.
                </p>
              </HudPanel>

              <HudPanel interactive entrance="bottom-right" delay={0.18} className="p-5 space-y-2.5">
                <div className="w-10 h-10 rounded-xl liquid-glass-inset flex items-center justify-center text-[#123A73]">
                  <Lock size={20} />
                </div>
                <h3 className="text-sm font-heading font-semibold text-[#0A1628]">
                  Persistent Cloud Vault
                </h3>
                <p className="text-xs text-[#2B3E58] leading-relaxed">
                  Remembers your account and keeps every past forensic scan safely archived whenever
                  you return.
                </p>
              </HudPanel>
            </div>

            <div>
              <button
                onClick={onOpenLogin}
                className="liquid-btn-primary rounded-2xl px-8 py-4 text-sm font-bold tracking-[0.06em] inline-flex items-center gap-3 cursor-pointer whitespace-nowrap"
              >
                Sign In to Vastav AI Console
                <ChevronRight size={18} />
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Frosted Ivory Liquid-Glass Footer */}
      <footer className="relative z-10 border-t border-[#16468A]/20 liquid-chrome py-10 px-6 lg:px-10">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-6">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-full overflow-hidden border border-[#16468A]/50 bg-white">
              <img
                src={LOGO_SRC}
                alt="Vastav AI"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover scale-[1.03]"
              />
            </div>
            <span className="text-sm font-heading font-semibold tracking-wide text-[#0A1628]">
              Vastav AI — Shield of Truth
            </span>
          </div>

          <div className="flex items-center gap-6 text-xs text-[#536884]">
            <a href="#comparison" className="hover:text-[#123A73] transition-colors">
              Real vs. Deepfake
            </a>
            <a href="#capabilities" className="hover:text-[#123A73] transition-colors">
              Capabilities
            </a>
            <a href="#pipeline" className="hover:text-[#123A73] transition-colors">
              Pipeline
            </a>
            <button
              onClick={onOpenLogin}
              className="text-[#123A73] font-semibold hover:text-[#0A1628] transition-colors cursor-pointer"
            >
              Sign In
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}

function VisualCapabilityCard({
  className = '',
  index,
  icon,
  title,
  description,
  imageSrc,
  imageAlt,
  caption,
  entrance = 'bottom-left',
  delay = 0,
}: {
  className?: string;
  index: string;
  icon: React.ReactNode;
  title: string;
  description: string;
  imageSrc: string;
  imageAlt: string;
  caption: string;
  entrance?: PanelEntrance;
  delay?: number;
}) {
  return (
    <HudPanel
      interactive
      entrance={entrance}
      delay={delay}
      className={`p-4 sm:p-5 flex flex-col justify-between gap-5 ${className}`}
    >
      <div className="relative aspect-[16/10] w-full rounded-2xl overflow-hidden bg-[#071428] border border-[#16468A]/30 group">
        <img
          src={imageSrc}
          alt={imageAlt}
          referrerPolicy="no-referrer"
          className="w-full h-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.03]"
        />
        <div className="absolute inset-x-0 bottom-0 px-4 py-3 bg-gradient-to-t from-[#071428]/95 via-[#071428]/70 to-transparent">
          <p className="text-[11px] font-mono text-[#DCEBFF] tracking-wide">{caption}</p>
        </div>
      </div>

      <div className="px-1 pb-1 space-y-2.5">
        <div className="flex items-center justify-between gap-3">
          <span className="text-xs font-mono font-bold text-[#123A73] tabular-nums">
            {index}.
          </span>
          <div className="w-9 h-9 rounded-xl liquid-glass-inset flex items-center justify-center text-[#123A73] shrink-0">
            {icon}
          </div>
        </div>
        <h3 className="text-xl font-heading font-bold text-[#0A1628] leading-snug">{title}</h3>
        <p className="text-sm text-[#2B3E58] leading-relaxed">{description}</p>
      </div>
    </HudPanel>
  );
}

function PipelineStep({
  step,
  title,
  description,
  entrance = 'bottom-left',
  delay = 0,
}: {
  step: string;
  title: string;
  description: string;
  entrance?: PanelEntrance;
  delay?: number;
}) {
  return (
    <HudPanel interactive entrance={entrance} delay={delay} className="p-6 space-y-4">
      <div className="flex items-center justify-between">
        <span className="text-2xl font-mono font-bold text-[#123A73] tabular-nums">
          {step}
        </span>
        <span className="h-px flex-1 ml-4 bg-gradient-to-r from-[#16468A]/55 to-transparent" />
      </div>
      <h3 className="text-lg font-heading font-bold text-[#0A1628]">{title}</h3>
      <p className="text-sm text-[#2B3E58] leading-relaxed">{description}</p>
    </HudPanel>
  );
}
