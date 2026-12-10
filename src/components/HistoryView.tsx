import React, { useState, useEffect, useRef } from 'react';
import {
  FileVideo,
  FileImage,
  FileAudio,
  Trash2,
  Search,
  Download,
  FileJson,
  Eye,
  Loader2,
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import type { DocumentData, QueryDocumentSnapshot } from 'firebase/firestore';
import { useAuth } from '../context/AuthContext';
import {
  subscribeScans,
  loadOlderScans,
  deleteScan,
  clearScans,
  getMultimodalReport,
  ScanRecord,
} from '../lib/storage';
import { HudPanel } from './VisualEffects';
import {
  downloadReportJson,
  exportForensicReportPdf,
  exportMultimodalReportPdf,
} from '../lib/pdfReport';
import type { AnalysisType, MultimodalReport } from '../types/reports';
import ReportViewer from './ReportViewer';

function inferType(fileType: string): AnalysisType {
  if (fileType?.startsWith('video')) return 'video';
  if (fileType?.startsWith('audio')) return 'audio';
  return 'image';
}

export default function HistoryView() {
  const { user } = useAuth();
  const [liveHistory, setLiveHistory] = useState<ScanRecord[]>([]);
  const [olderHistory, setOlderHistory] = useState<ScanRecord[]>([]);
  const [lastDoc, setLastDoc] = useState<QueryDocumentSnapshot<DocumentData> | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const hasLoadedOlderRef = useRef(false);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<'ALL' | 'SECURE' | 'SUSPICIOUS' | 'MANIPULATED'>('ALL');
  const [typeFilter, setTypeFilter] = useState<'ALL' | AnalysisType>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [confirmingPurge, setConfirmingPurge] = useState(false);
  const [exportingId, setExportingId] = useState<string | null>(null);
  const [openingReportId, setOpeningReportId] = useState<string | null>(null);
  const [selectedReport, setSelectedReport] = useState<MultimodalReport | null>(null);
  const [reportNotice, setReportNotice] = useState<string | null>(null);

  useEffect(() => {
    if (!user) return;
    hasLoadedOlderRef.current = false;
    setOlderHistory([]);

    const unsubscribe = subscribeScans(user.uid, (items, meta) => {
      setLiveHistory(items);
      if (meta && !hasLoadedOlderRef.current) {
        setLastDoc(meta.lastDoc);
        setHasMore(meta.hasMore);
      }
      setLoading(false);
    });

    return () => unsubscribe();
  }, [user]);

  const liveIds = new Set(liveHistory.map((item) => item.id));
  const history = [
    ...liveHistory,
    ...olderHistory.filter((item) => !liveIds.has(item.id)),
  ];

  const handleLoadMore = async () => {
    if (!user || !lastDoc || loadingMore) return;
    setLoadingMore(true);
    try {
      const page = await loadOlderScans(user.uid, lastDoc);
      hasLoadedOlderRef.current = true;
      setOlderHistory((prev) => {
        const seen = new Set(prev.map((item) => item.id));
        return [...prev, ...page.items.filter((item) => !seen.has(item.id))];
      });
      setLastDoc(page.lastDoc);
      setHasMore(page.hasMore);
    } catch (err) {
      console.error('Failed to load older scans:', err);
    } finally {
      setLoadingMore(false);
    }
  };

  const clearHistory = async () => {
    if (!user) return;
    try {
      await clearScans(user.uid);
    } catch (err) {
      console.error('Failed to clear scan archive:', err);
    } finally {
      setConfirmingPurge(false);
    }
  };

  const deleteItem = async (id: string) => {
    try {
      await deleteScan(id);
      setOlderHistory((prev) => prev.filter((item) => item.id !== id));
    } catch (err) {
      console.error('Failed to delete scan record:', err);
    }
  };

  const openFullReport = async (item: ScanRecord) => {
    if (!user) return;
    setOpeningReportId(item.id);
    setReportNotice(null);
    try {
      const full = await getMultimodalReport(user.uid, item.id);
      if (full) {
        setSelectedReport(full);
      } else {
        setReportNotice(
          `"${item.fileName}" is a legacy scan summary without extended multimodal charts. You can still export its PDF or JSON summary below.`
        );
      }
    } finally {
      setOpeningReportId(null);
    }
  };

  const exportItemPdf = async (item: ScanRecord) => {
    setExportingId(item.id);
    try {
      if (user) {
        const full = await getMultimodalReport(user.uid, item.id);
        if (full) {
          await exportMultimodalReportPdf(full);
          return;
        }
      }
      await exportForensicReportPdf({
        fileName: item.fileName,
        fileType: item.fileType,
        fileSizeBytes: 0,
        score: item.score,
        verdict: item.verdict,
        confidence: item.confidence,
        riskLevel: item.riskLevel,
        findings: item.findings,
        simpleExplanation:
          item.simpleExplanation ||
          `Recorded forensic assessment: ${item.verdict} with ${item.score}% integrity index.`,
        scannedAt: new Date(item.createdAt),
      });
    } finally {
      setExportingId(null);
    }
  };

  const exportItemJson = async (item: ScanRecord) => {
    if (user) {
      const full = await getMultimodalReport(user.uid, item.id);
      if (full) {
        downloadReportJson(full);
        return;
      }
    }
    const blob = new Blob([JSON.stringify(item, null, 2)], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `VASTAV_AI_SCAN_${item.id}.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const filteredHistory = history.filter((item) => {
    const matchesVerdict = filter === 'ALL' || item.verdict === filter;
    const matchesType = typeFilter === 'ALL' || inferType(item.fileType) === typeFilter;
    const matchesQuery =
      searchQuery.trim() === '' ||
      item.fileName.toLowerCase().includes(searchQuery.trim().toLowerCase());
    return matchesVerdict && matchesType && matchesQuery;
  });

  return (
    <div className="space-y-8 pb-12">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div className="space-y-1.5">
          <p className="text-xs font-mono font-semibold uppercase tracking-[0.2em] text-[#123A73]">
            Cloud Forensic Vault
          </p>
          <h2 className="text-3xl font-heading font-bold tracking-tight text-[#0A1628]">
            Scan Archive
          </h2>
          <p className="text-sm text-[#536884]">
            Review past individual Image, Audio, and Video analysis reports, inspect charts, or
            export any record as PDF or JSON.
          </p>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          {history.length > 0 && !confirmingPurge && (
            <button
              onClick={() => setConfirmingPurge(true)}
              className="liquid-btn-glass rounded-xl px-5 py-2.5 text-xs font-mono font-semibold uppercase tracking-wider text-[#123A73] hover:text-[#0A1628] cursor-pointer whitespace-nowrap"
            >
              Clear Archive
            </button>
          )}
          {history.length > 0 && confirmingPurge && (
            <div className="flex items-center gap-2">
              <button
                onClick={clearHistory}
                className="liquid-btn-primary rounded-xl px-4 py-2.5 text-xs font-mono uppercase tracking-wider cursor-pointer whitespace-nowrap"
              >
                Confirm Clear
              </button>
              <button
                onClick={() => setConfirmingPurge(false)}
                className="liquid-btn-glass rounded-xl px-4 py-2.5 text-xs font-mono uppercase tracking-wider cursor-pointer whitespace-nowrap"
              >
                Cancel
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Liquid-Glass Filter Toolbar */}
      <div className="flex flex-col gap-4">
        <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-1.5 p-1.5 rounded-2xl liquid-glass w-fit">
            <FilterTab label="All" active={filter === 'ALL'} onClick={() => setFilter('ALL')} />
            <FilterTab label="Secure" active={filter === 'SECURE'} onClick={() => setFilter('SECURE')} />
            <FilterTab
              label="Suspicious"
              active={filter === 'SUSPICIOUS'}
              onClick={() => setFilter('SUSPICIOUS')}
            />
            <FilterTab
              label="Manipulated"
              active={filter === 'MANIPULATED'}
              onClick={() => setFilter('MANIPULATED')}
            />
          </div>

          <div className="relative w-full md:w-72">
            <Search
              size={15}
              className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#536884] pointer-events-none z-10"
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by file name..."
              className="w-full h-11 pl-10 pr-4 rounded-xl liquid-input text-sm text-[#0A1628] placeholder:text-[#7A8FA8]"
            />
          </div>
        </div>

        {/* Modality Type Filter Strip */}
        <div className="flex flex-wrap items-center gap-2">
          {(['ALL', 'image', 'audio', 'video'] as const).map((t) => {
            const active = typeFilter === t;
            const label =
              t === 'ALL'
                ? 'All Report Types'
                : t === 'image'
                ? 'Image Reports'
                : t === 'audio'
                ? 'Audio Reports'
                : 'Video Reports';
            return (
              <button
                key={t}
                type="button"
                onClick={() => setTypeFilter(t)}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-mono font-semibold uppercase tracking-wider cursor-pointer transition-colors ${
                  active ? 'liquid-btn-primary text-white' : 'liquid-btn-glass text-[#2B3E58]'
                }`}
              >
                {label}
              </button>
            );
          })}
        </div>
      </div>

      {reportNotice && (
        <div className="p-4 rounded-2xl liquid-glass-inset border border-[#16468A]/25 text-xs font-mono text-[#123A73] flex items-center justify-between gap-4">
          <span>{reportNotice}</span>
          <button
            type="button"
            onClick={() => setReportNotice(null)}
            className="underline cursor-pointer shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Archive Records */}
      <AnimatePresence mode="popLayout">
        {loading ? (
          <HudPanel className="p-16 text-center">
            <p className="text-xs font-mono uppercase tracking-[0.2em] text-[#536884]">
              Loading archive...
            </p>
          </HudPanel>
        ) : filteredHistory.length === 0 ? (
          <HudPanel className="p-16 text-center space-y-3">
            <p className="text-lg font-heading font-semibold text-[#0A1628]">No Matching Records</p>
            <p className="text-sm text-[#536884] max-w-sm mx-auto">
              {history.length === 0
                ? 'Your completed media scans will appear here automatically.'
                : 'No scans match the selected filter or search term.'}
            </p>
          </HudPanel>
        ) : (
          <div className="space-y-3">
            {filteredHistory.map((item, idx) => {
              const kind = inferType(item.fileType);
              return (
                <motion.div key={item.id} layout exit={{ opacity: 0, x: 40, y: -20 }}>
                  <HudPanel
                    interactive
                    entrance={idx % 2 === 0 ? 'bottom-left' : 'bottom-right'}
                    delay={Math.min(idx * 0.05, 0.25)}
                    className="p-5"
                  >
                    <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-5">
                      <div className="flex items-center gap-4 min-w-0">
                        <div className="w-11 h-11 rounded-2xl liquid-glass-inset flex items-center justify-center text-[#123A73] shrink-0">
                          {kind === 'video' ? (
                            <FileVideo size={20} />
                          ) : kind === 'audio' ? (
                            <FileAudio size={20} />
                          ) : (
                            <FileImage size={20} />
                          )}
                        </div>
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="text-base font-heading font-semibold text-[#0A1628] truncate max-w-[240px] sm:max-w-sm">
                              {item.fileName}
                            </h3>
                            <span className="px-2 py-0.5 rounded-lg liquid-glass-inset text-[10px] font-mono uppercase tracking-wider text-[#123A73]">
                              {kind} report
                            </span>
                          </div>
                          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-mono text-[#536884] tabular-nums">
                            <span>{new Date(item.createdAt).toLocaleString()}</span>
                            <span aria-hidden="true" className="text-[#16468A]">
                              ·
                            </span>
                            <span>ID {item.id.slice(-10).toUpperCase()}</span>
                            {item.pendingSync && (
                              <>
                                <span aria-hidden="true" className="text-[#16468A]">
                                  ·
                                </span>
                                <span className="text-[#123A73] font-semibold">
                                  Pending email verification sync
                                </span>
                              </>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-3.5 w-full md:w-auto justify-between md:justify-end shrink-0">
                        <div className="text-left md:text-right">
                          <p className="text-[10px] font-mono uppercase tracking-wider text-[#536884]">
                            Integrity
                          </p>
                          <p className="text-lg font-mono font-bold text-[#0A1628] tabular-nums">
                            {item.score}%
                          </p>
                        </div>

                        <VerdictBadge verdict={item.verdict} />

                        <div className="flex items-center gap-1.5">
                          <button
                            onClick={() => openFullReport(item)}
                            disabled={openingReportId === item.id}
                            title="View individual report"
                            aria-label={`View full report for ${item.fileName}`}
                            className="h-9 px-3 rounded-xl liquid-btn-glass text-[#123A73] hover:text-[#0A1628] inline-flex items-center gap-1.5 text-xs font-mono font-semibold cursor-pointer disabled:opacity-50"
                          >
                            {openingReportId === item.id ? (
                              <Loader2 size={14} className="animate-spin" />
                            ) : (
                              <Eye size={14} />
                            )}
                            <span className="hidden sm:inline">View</span>
                          </button>

                          <button
                            onClick={() => exportItemPdf(item)}
                            disabled={exportingId === item.id}
                            title="Download PDF Report"
                            aria-label={`Download PDF report for ${item.fileName}`}
                            className="w-9 h-9 rounded-xl liquid-btn-glass text-[#2B3E58] hover:text-[#0A1628] flex items-center justify-center cursor-pointer disabled:opacity-50"
                          >
                            {exportingId === item.id ? (
                              <Loader2 size={15} className="animate-spin text-[#123A73]" />
                            ) : (
                              <Download size={15} />
                            )}
                          </button>

                          <button
                            onClick={() => exportItemJson(item)}
                            title="Download JSON Report"
                            aria-label={`Download JSON report for ${item.fileName}`}
                            className="w-9 h-9 rounded-xl liquid-btn-glass text-[#2B3E58] hover:text-[#0A1628] flex items-center justify-center cursor-pointer"
                          >
                            <FileJson size={15} />
                          </button>

                          <button
                            onClick={() => deleteItem(item.id)}
                            title="Delete record"
                            aria-label={`Delete ${item.fileName}`}
                            className="w-9 h-9 rounded-xl liquid-btn-glass text-[#536884] hover:text-[#123A73] flex items-center justify-center cursor-pointer"
                          >
                            <Trash2 size={15} />
                          </button>
                        </div>
                      </div>
                    </div>
                  </HudPanel>
                </motion.div>
              );
            })}

            {hasMore && (
              <div className="pt-4 flex justify-center">
                <button
                  type="button"
                  onClick={handleLoadMore}
                  disabled={loadingMore}
                  className="liquid-btn-glass rounded-xl px-6 py-2.5 text-xs font-mono font-semibold uppercase tracking-wider text-[#0A1628] inline-flex items-center gap-2 cursor-pointer disabled:opacity-60"
                >
                  {loadingMore ? (
                    <>
                      <Loader2 size={14} className="animate-spin text-[#123A73]" />
                      Loading Older Records...
                    </>
                  ) : (
                    'Load Older Records'
                  )}
                </button>
              </div>
            )}
          </div>
        )}
      </AnimatePresence>

      {/* Saved Individual Report Modal */}
      {selectedReport && (
        <div
          className="fixed inset-0 z-50 bg-[#0A1628]/60 backdrop-blur-sm flex items-center justify-center p-4 sm:p-6 overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-label="Saved Individual Analysis Report"
        >
          <div className="w-full max-w-5xl max-h-[90vh] overflow-y-auto custom-scrollbar rounded-3xl bg-[#FAF8F2] border border-[#16468A]/30 shadow-2xl p-5 sm:p-7">
            <ReportViewer
              report={selectedReport}
              compactModal
              onCloseModal={() => setSelectedReport(null)}
            />
          </div>
        </div>
      )}
    </div>
  );
}

function FilterTab({
  label,
  active,
  onClick,
}: {
  label: string;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      className={`relative px-4 py-2 rounded-xl text-sm font-semibold tracking-[0.03em] transition-colors whitespace-nowrap cursor-pointer ${
        active
          ? 'text-white'
          : 'text-[#2B3E58] hover:text-[#0A1628] hover:bg-[#16468A]/10'
      }`}
    >
      {active && (
        <motion.span
          layoutId="history-filter-slider"
          transition={{ type: 'spring', stiffness: 460, damping: 34 }}
          className="absolute inset-0 rounded-xl liquid-btn-primary pointer-events-none"
        />
      )}
      <span className="relative z-10">{label}</span>
    </button>
  );
}

function VerdictBadge({ verdict }: { verdict: ScanRecord['verdict'] }) {
  if (verdict === 'SECURE') {
    return (
      <span className="px-3 py-1 rounded-xl text-[11px] font-mono font-semibold uppercase tracking-wider liquid-glass-inset border-[#0A1628]/25 text-[#0A1628] whitespace-nowrap">
        Secure
      </span>
    );
  }
  if (verdict === 'SUSPICIOUS') {
    return (
      <span className="px-3 py-1 rounded-xl text-[11px] font-mono font-semibold uppercase tracking-wider liquid-glass-inset border-[#16468A]/55 text-[#0B2545] whitespace-nowrap">
        Suspicious
      </span>
    );
  }
  return (
    <span className="px-3 py-1 rounded-xl text-[11px] font-mono font-semibold uppercase tracking-wider liquid-btn-primary text-white whitespace-nowrap">
      Manipulated
    </span>
  );
}
