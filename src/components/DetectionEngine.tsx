import React, { useEffect, useState } from 'react';
import { Image as ImageIcon, Mic, Video as VideoIcon } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import type { AnalysisType } from '../types/reports';
import ImageScanner from './ImageScanner';
import AudioAnalyzer from './AudioAnalyzer';
import VideoAnalyzer from './VideoAnalyzer';

interface DetectionEngineProps {
  initialTab?: AnalysisType;
}

const MODULES: Array<{
  id: AnalysisType;
  label: string;
  subtitle: string;
  icon: React.ComponentType<{ size?: number }>;
}> = [
  {
    id: 'image',
    label: 'Image Scanner',
    subtitle: 'Faces, expressions, skin tone, quality & artifacts',
    icon: ImageIcon,
  },
  {
    id: 'audio',
    label: 'Audio Analyzer',
    subtitle: 'Speech-to-text, pitch, pauses, noise & voice cloning',
    icon: Mic,
  },
  {
    id: 'video',
    label: 'Video Analyzer',
    subtitle: 'Expressions, eye gaze, RGB/rPPG, motion & deepfakes',
    icon: VideoIcon,
  },
];

export default function DetectionEngine({ initialTab = 'image' }: DetectionEngineProps) {
  const [activeTab, setActiveTab] = useState<AnalysisType>(initialTab);

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);

  return (
    <div className="space-y-7 pb-12">
      {/* Scanner Header */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div className="space-y-1.5">
          <p className="text-xs font-mono font-semibold uppercase tracking-[0.2em] text-[#123A73]">
            Multimodal AI Forensic Suite
          </p>
          <h2 className="text-3xl font-heading font-bold tracking-tight text-[#0A1628]">
            Media Scanner
          </h2>
          <p className="text-sm text-[#536884] max-w-2xl">
            Select an analyzer below to inspect your media and generate a standalone forensic report.
          </p>
        </div>

        {/* Spring-Sliding 3-Module Switcher */}
        <div className="flex flex-wrap items-center gap-1.5 p-1.5 rounded-2xl liquid-glass w-fit">
          {MODULES.map((mod) => {
            const Icon = mod.icon;
            const active = activeTab === mod.id;
            return (
              <button
                key={mod.id}
                type="button"
                onClick={() => setActiveTab(mod.id)}
                className={`relative px-4 py-2.5 rounded-xl text-sm font-semibold tracking-[0.03em] inline-flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'text-white'
                    : 'text-[#2B3E58] hover:text-[#0A1628] hover:bg-[#16468A]/10'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="multimodal-scanner-tab"
                    transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                    className="absolute inset-0 rounded-xl liquid-btn-primary pointer-events-none"
                  />
                )}
                <span className="relative z-10 inline-flex items-center gap-2">
                  <Icon size={15} />
                  {mod.label}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Active Modality Module */}
      <AnimatePresence mode="wait">
        <motion.div
          key={activeTab}
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -10 }}
          transition={{ duration: 0.2 }}
        >
          {activeTab === 'image' && <ImageScanner />}
          {activeTab === 'audio' && <AudioAnalyzer />}
          {activeTab === 'video' && <VideoAnalyzer />}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}
