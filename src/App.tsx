import { useEffect, useMemo, useState } from 'react';
import { ConsentModal } from './components/ConsentModal';
import { CrisisBanner } from './components/CrisisBanner';
import { Hero, type HeroLayerSummary } from './components/Hero';
import { Interviewer } from './components/Interviewer';
import { LayerAiReport } from './components/LayerAiReport';
import { LayerDriftRadar } from './components/LayerDriftRadar';
import { LayerRail, type RailLayerItem } from './components/LayerRail';
import { LayerSilentSignals } from './components/LayerSilentSignals';
import { LayerVoiceFingerprint } from './components/LayerVoiceFingerprint';
import { Nav } from './components/Nav';
import { Privacy } from './components/Privacy';
import { Ribbon3D } from './components/Ribbon3D';
import { useBaseline } from './hooks/useBaseline';
import { useRecorder } from './hooks/useRecorder';
import type { InterviewReport, SupportedLanguage } from './lib/types';

export default function App() {
  const [demoRibbonOn, setDemoRibbonOn] = useState(false);
  const [crisisOpen, setCrisisOpen] = useState(false);
  const [language, setLanguage] = useState<SupportedLanguage>('en-IN');
  const [activeLayer, setActiveLayer] = useState<number>(1);
  const [continueContext, setContinueContext] = useState<{
    seq: number;
    report: InterviewReport | null;
  }>({ seq: 0, report: null });

  const baselineState = useBaseline(() => setCrisisOpen(true));
  const recorder = useRecorder((features, context) => {
    baselineState.addCheckIn(features, context);
  });

  const layerSummaries: HeroLayerSummary[] = useMemo(() => {
    const hasAny = baselineState.history.length > 0;
    const calibrated = baselineState.baseline.calibrated;
    const hasReport = Boolean(baselineState.activeItem);
    return [
      {
        number: 1,
        name: 'Voice Fingerprint',
        lit: hasAny || recorder.status === 'recording',
        status: recorder.status === 'recording' ? 'Active' : calibrated ? 'Ready' : 'Needs 7',
      },
      {
        number: 2,
        name: 'Drift Radar',
        lit: calibrated,
        status: calibrated ? 'Ready' : 'Needs 7',
      },
      {
        number: 3,
        name: 'Silent Signals',
        lit: hasAny,
        status: hasAny ? 'Ready' : 'Locked',
      },
      {
        number: 4,
        name: 'AI Report',
        lit: hasReport || Boolean(baselineState.generatingKind),
        status: baselineState.generatingKind ? 'Active' : hasReport ? 'Ready' : 'Locked',
      },
    ];
  }, [
    baselineState.activeItem,
    baselineState.baseline.calibrated,
    baselineState.generatingKind,
    baselineState.history.length,
    recorder.status,
  ]);

  const railItems: RailLayerItem[] = useMemo(
    () => [
      ...layerSummaries.map((l) => ({
        number: l.number,
        name: l.name,
        targetId: `layer-${l.number}`,
        status:
          l.status === 'Needs 7'
            ? ('Needs 7 check-ins' as const)
            : (l.status as RailLayerItem['status']),
        lit: l.lit,
      })),
      { number: 5, name: 'Assistant', targetId: 'interviewer', status: 'Ready', lit: true },
      { number: 6, name: 'Memory & Trust', targetId: 'privacy', status: 'Ready', lit: true },
    ],
    [layerSummaries],
  );

  useEffect(() => {
    const onScroll = () => {
      const mid = window.innerHeight * 0.45;
      const targets: Array<[number, string]> = [
        [1, 'layer-1'],
        [2, 'layer-2'],
        [3, 'layer-3'],
        [4, 'layer-4'],
        [5, 'interviewer'],
        [6, 'privacy'],
      ];
      for (const [num, id] of targets) {
        const el = document.getElementById(id);
        if (!el) continue;
        const r = el.getBoundingClientRect();
        if (r.top <= mid && r.bottom >= mid) {
          setActiveLayer(num);
          break;
        }
      }
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const elements = Array.from(document.querySelectorAll('.rv'));
    if (reduced || typeof IntersectionObserver === 'undefined') {
      elements.forEach((el) => el.classList.add('show'));
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('show');
            io.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.08 },
    );
    elements.forEach((el) => io.observe(el));

    const canHover = window.matchMedia('(hover: hover)').matches;
    if (!canHover) return () => io.disconnect();

    const cleanups: (() => void)[] = [];
    document.querySelectorAll<HTMLElement>('.mag').forEach((btn) => {
      const onMove = (e: PointerEvent) => {
        const r = btn.getBoundingClientRect();
        btn.style.transform = `translate(${(e.clientX - r.left - r.width / 2) * 0.18}px, ${(e.clientY - r.top - r.height / 2) * 0.28}px)`;
      };
      const onLeave = () => { btn.style.transform = ''; };
      btn.addEventListener('pointermove', onMove);
      btn.addEventListener('pointerleave', onLeave);
      cleanups.push(() => {
        btn.removeEventListener('pointermove', onMove);
        btn.removeEventListener('pointerleave', onLeave);
      });
    });

    return () => {
      io.disconnect();
      cleanups.forEach((fn) => fn());
    };
  }, []);

  const hasAnyData =
    baselineState.history.length > 0 ||
    baselineState.memory.length > 0 ||
    baselineState.interviewReports.length > 0;

  return (
    <>
      <Nav />
      <Ribbon3D listening={demoRibbonOn || recorder.status === 'recording'} micRms={recorder.liveRms} />
      <LayerRail items={railItems} activeLayer={activeLayer} />

      <main>
        <Hero
          demoRibbonOn={demoRibbonOn}
          onToggleDemoRibbon={() => setDemoRibbonOn((v) => !v)}
          layers={layerSummaries}
        />

        <section id="layers" className="wrap space-y-7 pb-10">
          <LayerVoiceFingerprint
            history={baselineState.history}
            baseline={baselineState.baseline}
            isSampleData={baselineState.isSampleData}
            status={recorder.status}
            remainingSec={recorder.remainingSec}
            progress={recorder.progress}
            message={recorder.message}
            lastFeatures={recorder.lastFeatures}
            waveformCanvasRef={recorder.waveformCanvasRef}
            onRequestStart={recorder.openConsent}
            onStopEarly={recorder.stopEarly}
            onLoadDemo={baselineState.loadSampleData}
          />
          <LayerDriftRadar history={baselineState.history} baseline={baselineState.baseline} onLoadDemo={baselineState.loadSampleData} />
          <LayerSilentSignals history={baselineState.history} onLoadDemo={baselineState.loadSampleData} />
          <LayerAiReport
            voiceReports={baselineState.reports}
            interviewReports={baselineState.interviewReports}
            activeItem={baselineState.activeItem}
            generatingKind={baselineState.generatingKind}
            generationStep={baselineState.generationStep}
            scrollSeq={baselineState.reportScrollSeq}
            onSelectReport={baselineState.selectReport}
            onDeleteReport={baselineState.deleteSavedReport}
            onRegenerate={baselineState.regenerateActiveReport}
            onContinueTalking={(report) => setContinueContext((prev) => ({ seq: prev.seq + 1, report }))}
            onLoadDemo={baselineState.loadSampleData}
          />
        </section>

        <Interviewer
          language={language}
          onLanguageChange={setLanguage}
          memory={baselineState.memory}
          memoryEnabled={baselineState.memoryEnabled}
          onToggleMemoryEnabled={baselineState.toggleMemoryEnabled}
          onUpsertMemory={baselineState.upsertMemoryThemes}
          onRemoveMemory={baselineState.removeMemoryTheme}
          onCrisisDetected={() => setCrisisOpen(true)}
          onFinishInterview={baselineState.generateInterviewReportNow}
          latestInterviewReport={baselineState.interviewReports[0] ?? null}
          continueContext={continueContext}
        />
        <Privacy hasData={hasAnyData} onExportJson={baselineState.exportDataJson} onDeleteAll={baselineState.deleteAllData} />
      </main>

      <footer className="py-9 text-sm text-[#80505D]">
        <div className="wrap flex flex-wrap justify-between gap-4 border-t border-[#581B32]/15 pt-6">
          <span>Aarohi · voice wellbeing companion</span>
          <span>
            A wellbeing tool, not a medical diagnosis. If you are in distress, call Tele-MANAS{' '}
            <a href="tel:14416" className="font-semibold text-[#581B32] underline">14416</a> (India).
          </span>
        </div>
      </footer>

      <ConsentModal open={recorder.status === 'consent'} onCancel={recorder.cancelConsent} onConfirm={(ctx) => void recorder.startAfterConsent(ctx)} />
      <CrisisBanner open={crisisOpen} onClose={() => setCrisisOpen(false)} />
    </>
  );
}
