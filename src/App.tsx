import { useEffect, useMemo, useState } from 'react';
import { Zap } from 'lucide-react';
import { AuditoryDecodingView } from './components/AuditoryDecodingView';
import { CognitiveMapView } from './components/CognitiveMapView';
import { ForcedProductionView } from './components/ForcedProductionView';
import { FsrsQueueView } from './components/FsrsQueueView';
import {
  computeCognitiveDiagnostics,
  getSortedFsrsQueue,
  ingestCognitiveGaps,
  reviewFsrsCard,
} from './engine/fsrs';
import type {
  AuditoryEvaluation,
  AuditoryScenario,
  FsrsGapCard,
  FsrsRating,
  LanguageCode,
  NeuralAppState,
  ProductionChallenge,
  ProductionEvaluation,
  ProficiencyLevel,
  SimulatorTab,
} from './types/neural';
import { loadNeuralState, saveNeuralState } from './utils/neuralStorage';

const NAV_TABS: Array<{ id: SimulatorTab; label: string }> = [
  { id: 'auditory', label: 'Decodificação Auditiva' },
  { id: 'production', label: 'Produção Forçada' },
  { id: 'fsrs', label: 'Fila FSRS' },
  { id: 'diagnostics', label: 'Mapa Cognitivo' },
];

const LEVEL_OPTIONS: Array<{ value: ProficiencyLevel; label: string }> = [
  { value: 'iniciante', label: 'A2' },
  { value: 'intermediario', label: 'B1–B2' },
  { value: 'avancado', label: 'C1' },
];

export default function App() {
  const [state, setState] = useState<NeuralAppState>(() => loadNeuralState());
  const [activeTab, setActiveTab] = useState<SimulatorTab>('auditory');
  const [interleavedCard, setInterleavedCard] = useState<FsrsGapCard | null>(null);
  const [recentDomains, setRecentDomains] = useState<string[]>([]);

  useEffect(() => {
    saveNeuralState(state);
  }, [state]);

  const diagnostics = useMemo(() => computeCognitiveDiagnostics(state), [state]);
  const sortedQueue = useMemo(
    () => getSortedFsrsQueue(state.fsrsQueue, state.language),
    [state.fsrsQueue, state.language],
  );

  const handleLanguageChange = (language: LanguageCode) => {
    setInterleavedCard(null);
    setState((prev) => ({ ...prev, language }));
  };

  const handleLevelChange = (level: ProficiencyLevel) => {
    setState((prev) => ({ ...prev, level }));
  };

  const handleStartSmartSimulation = () => {
    const nextDue = sortedQueue.find((item) => item.isDue)?.card ?? null;
    setInterleavedCard(nextDue);
    setActiveTab(nextDue?.interferenceType === 'estrutura' ? 'production' : 'auditory');
  };

  const handleAuditoryEvaluated = (payload: {
    scenario: AuditoryScenario;
    evaluation: AuditoryEvaluation;
    userResponse: string;
    playbackSpeed: 0.8 | 1.0 | 1.2;
    listenCount: number;
    latencySec: number;
    decodedWordRatio: number;
  }) => {
    const now = Date.now();
    setRecentDomains((prev) => [...prev.slice(-5), payload.scenario.domain]);

    setState((prev) => {
      const nextQueue = ingestCognitiveGaps(
        prev.fsrsQueue,
        payload.evaluation.extractedGaps,
        prev.language,
        payload.scenario.domain,
        now,
      );

      const newErrorRecords =
        payload.evaluation.missedSegments.length > 0
          ? [
              {
                id: `err-aud-${now}`,
                language: prev.language,
                timestamp: now,
                source: 'auditory' as const,
                domain: payload.scenario.domain,
                interferenceType:
                  payload.evaluation.extractedGaps[0]?.interferenceType ?? 'fonetica',
                originalInput: payload.userResponse,
                nativeForm: payload.scenario.nativeTranscript,
                explanationPt: payload.evaluation.summaryFeedbackPt,
                score: payload.evaluation.comprehensionScore,
              },
            ]
          : [];

      return {
        ...prev,
        fsrsQueue: nextQueue,
        auditoryHistory: [
          ...prev.auditoryHistory.slice(-29),
          {
            id: `aud-${now}`,
            language: prev.language,
            timestamp: now,
            domain: payload.scenario.domain,
            playbackSpeed: payload.playbackSpeed,
            listenCount: payload.listenCount,
            latencySec: payload.latencySec,
            comprehensionScore: payload.evaluation.comprehensionScore,
            decodedWordRatio: payload.decodedWordRatio,
          },
        ],
        correctedErrors: [...newErrorRecords, ...prev.correctedErrors].slice(0, 40),
      };
    });
  };

  const handleProductionEvaluated = (payload: {
    challenge: ProductionChallenge;
    evaluation: ProductionEvaluation;
    userAnswer: string;
  }) => {
    const now = Date.now();
    setRecentDomains((prev) => [...prev.slice(-5), payload.challenge.domain]);

    setState((prev) => {
      const nextQueue = ingestCognitiveGaps(
        prev.fsrsQueue,
        payload.evaluation.extractedGaps,
        prev.language,
        payload.challenge.domain,
        now,
      );

      const firstInterference = payload.evaluation.l1InterferenceAnalysis[0];
      const newErrorRecord = {
        id: `err-out-${now}`,
        language: prev.language,
        timestamp: now,
        source: 'production' as const,
        domain: payload.challenge.domain,
        interferenceType:
          payload.evaluation.extractedGaps[0]?.interferenceType ?? 'estrutura',
        originalInput: firstInterference?.userFragment || payload.userAnswer,
        nativeForm: payload.evaluation.nativeRewrite,
        explanationPt:
          firstInterference?.ptCausePt || payload.evaluation.coachDiagnosisPt,
        score: payload.evaluation.naturalnessScore,
      };

      return {
        ...prev,
        fsrsQueue: nextQueue,
        naturalnessHistory: [
          ...prev.naturalnessHistory.slice(-29),
          { timestamp: now, language: prev.language, score: payload.evaluation.naturalnessScore },
        ],
        correctedErrors: [newErrorRecord, ...prev.correctedErrors].slice(0, 40),
      };
    });
  };

  const handleRateFsrsCard = (cardId: string, rating: FsrsRating) => {
    const now = Date.now();
    setState((prev) => ({
      ...prev,
      fsrsQueue: prev.fsrsQueue.map((card) =>
        card.id === cardId ? reviewFsrsCard(card, rating, now) : card,
      ),
    }));
  };

  const handleDeleteFsrsCard = (cardId: string) => {
    if (interleavedCard?.id === cardId) setInterleavedCard(null);
    setState((prev) => ({
      ...prev,
      fsrsQueue: prev.fsrsQueue.filter((c) => c.id !== cardId),
    }));
  };

  return (
    <div className="min-h-screen bg-[#09090b] text-zinc-100">
      {/* Strict 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-30 border-b border-[#27272a] bg-[#09090b]/95 backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-8 px-4 sm:px-6">
          {/* Zone 1: Single-line Brand Wordmark */}
          <button
            type="button"
            onClick={() => setActiveTab('auditory')}
            className="font-display text-lg font-bold tracking-tight text-zinc-50 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 rounded"
          >
            Sinapse
          </button>

          {/* Zone 2: 4 Single-line Navigation Links */}
          <nav
            aria-label="Navegação principal do simulador"
            className="hidden md:flex items-center gap-6 text-sm font-medium"
          >
            {NAV_TABS.map((tab) => {
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`border-b-2 py-4 transition-colors whitespace-nowrap shrink-0 ${
                    isActive
                      ? 'border-blue-500 text-zinc-50'
                      : 'border-transparent text-zinc-400 hover:text-zinc-100'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: 1 Primary Action */}
          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={handleStartSmartSimulation}
              className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-100 px-3.5 py-2 text-xs font-semibold text-zinc-950 transition-colors hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 whitespace-nowrap shrink-0"
            >
              <Zap className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Nova Simulação</span>
            </button>
          </div>
        </div>
      </header>

      {/* Non-sticky Workspace Sub-Bar (Language, CEFR Level, Live FSRS Summary) */}
      <div className="border-b border-[#27272a] bg-[#0e0e11]">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-2.5 sm:px-6">
          <div className="flex flex-wrap items-center gap-3">
            <div
              className="inline-flex items-center gap-0.5 rounded-md border border-[#27272a] bg-[#09090b] p-0.5"
              role="group"
              aria-label="Selecionar idioma alvo"
            >
              <button
                type="button"
                onClick={() => handleLanguageChange('en')}
                className={`rounded px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  state.language === 'en'
                    ? 'bg-zinc-800 text-zinc-50'
                    : 'text-zinc-500 hover:text-zinc-200'
                }`}
              >
                Inglês
              </button>
              <button
                type="button"
                onClick={() => handleLanguageChange('es')}
                className={`rounded px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  state.language === 'es'
                    ? 'bg-zinc-800 text-zinc-50'
                    : 'text-zinc-500 hover:text-zinc-200'
                }`}
              >
                Espanhol
              </button>
            </div>

            <div
              className="inline-flex items-center gap-0.5 rounded-md border border-[#27272a] bg-[#09090b] p-0.5"
              role="group"
              aria-label="Selecionar nível de complexidade"
            >
              {LEVEL_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => handleLevelChange(opt.value)}
                  className={`rounded px-2.5 py-1 font-mono text-xs transition-colors whitespace-nowrap shrink-0 ${
                    state.level === opt.value
                      ? 'bg-zinc-800 text-zinc-50'
                      : 'text-zinc-500 hover:text-zinc-200'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-2 text-xs text-zinc-400">
            <span className="font-mono tabular-nums text-amber-400">
              {diagnostics.dueCriticalCount} lacunas críticas
            </span>
            <span className="text-zinc-600" aria-hidden="true">
              ·
            </span>
            <span className="font-mono tabular-nums">
              Retenção FSRS {diagnostics.avgRetentionPct}%
            </span>
            <span className="hidden sm:inline text-zinc-600" aria-hidden="true">
              ·
            </span>
            <span className="hidden sm:inline font-mono tabular-nums text-emerald-400">
              Naturalidade {diagnostics.avgNaturalnessPct}%
            </span>
          </div>
        </div>

        {/* Mobile Nav Links */}
        <nav
          aria-label="Navegação móvel"
          className="flex md:hidden items-center gap-1 overflow-x-auto border-t border-[#27272a] px-4 py-2"
        >
          {NAV_TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                activeTab === tab.id
                  ? 'bg-zinc-800 text-zinc-50'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </nav>
      </div>

      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
        {activeTab === 'auditory' && (
          <AuditoryDecodingView
            language={state.language}
            level={state.level}
            interleavedCard={interleavedCard}
            recentDomains={recentDomains}
            onClearInterleavedCard={() => setInterleavedCard(null)}
            onSessionEvaluated={handleAuditoryEvaluated}
            onRateInterleavedCard={handleRateFsrsCard}
          />
        )}

        {activeTab === 'production' && (
          <ForcedProductionView
            language={state.language}
            level={state.level}
            interleavedCard={interleavedCard}
            recentDomains={recentDomains}
            onClearInterleavedCard={() => setInterleavedCard(null)}
            onProductionEvaluated={handleProductionEvaluated}
            onRateInterleavedCard={handleRateFsrsCard}
          />
        )}

        {activeTab === 'fsrs' && (
          <FsrsQueueView
            language={state.language}
            queue={state.fsrsQueue}
            onTestInAuditory={(card) => {
              setInterleavedCard(card);
              setActiveTab('auditory');
            }}
            onTestInProduction={(card) => {
              setInterleavedCard(card);
              setActiveTab('production');
            }}
            onRateCard={handleRateFsrsCard}
            onDeleteCard={handleDeleteFsrsCard}
          />
        )}

        {activeTab === 'diagnostics' && (
          <CognitiveMapView
            state={state}
            onJumpToFsrs={() => setActiveTab('fsrs')}
          />
        )}
      </main>
    </div>
  );
}
