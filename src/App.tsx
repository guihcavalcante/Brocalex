import { useEffect, useMemo, useState } from 'react';
import { Moon, Play, Sun } from 'lucide-react';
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
import {
  applyThemeToDocument,
  loadThemeFromBrowser,
  type ThemeMode,
} from './utils/theme';

const NAV_TABS: Array<{ id: SimulatorTab; label: string }> = [
  { id: 'auditory', label: 'Escuta Ativa' },
  { id: 'production', label: 'Fala & Escrita' },
  { id: 'fsrs', label: 'Revisão FSRS' },
  { id: 'diagnostics', label: 'Meu Progresso' },
];

const LEVEL_OPTIONS: Array<{ value: ProficiencyLevel; label: string; title: string }> = [
  { value: 'iniciante', label: 'A2', title: 'Básico sólido — ritmo cotidiano' },
  { value: 'intermediario', label: 'B1–B2', title: 'Intermediário — conversas reais' },
  { value: 'avancado', label: 'C1', title: 'Avançado — fala rápida e expressões nativas' },
];

export default function App() {
  const [state, setState] = useState<NeuralAppState>(() => loadNeuralState());
  const [theme, setTheme] = useState<ThemeMode>(() => loadThemeFromBrowser());
  const [activeTab, setActiveTab] = useState<SimulatorTab>('auditory');
  const [interleavedCard, setInterleavedCard] = useState<FsrsGapCard | null>(null);
  const [recentDomains, setRecentDomains] = useState<string[]>([]);

  useEffect(() => {
    saveNeuralState(state);
  }, [state]);

  useEffect(() => {
    applyThemeToDocument(theme);
  }, [theme]);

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
    <div className="min-h-screen flex flex-col bg-[#F6F8FB] text-slate-900 dark:bg-[#0B0E14] dark:text-slate-100 transition-colors duration-200">
      {/* Strict 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-30 border-b border-slate-200/90 bg-white/90 backdrop-blur-md dark:border-[#1E2534] dark:bg-[#0B0E14]/90">
        <div className="mx-auto flex h-15 max-w-6xl items-center justify-between gap-8 px-4 sm:px-6">
          {/* Zone 1: Brand Wordmark with Custom Neural Wave Mark */}
          <button
            type="button"
            onClick={() => setActiveTab('auditory')}
            className="inline-flex items-center gap-2.5 font-display text-lg font-bold tracking-tight text-slate-950 dark:text-slate-50 whitespace-nowrap shrink-0 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
          >
            <svg
              viewBox="0 0 32 32"
              className="h-7 w-7 shrink-0"
              fill="none"
              aria-hidden="true"
            >
              <rect
                width="32"
                height="32"
                rx="9"
                className="fill-blue-600 dark:fill-blue-500"
              />
              <path
                d="M6.5 17.5h4.2l2.6-7.2 4.4 12.2 2.7-5h5.1"
                stroke="#ffffff"
                strokeWidth="2.3"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
            <span>Sinapse</span>
          </button>

          {/* Zone 2: 4 Human-Clear Single-Line Navigation Links */}
          <nav
            aria-label="Navegação principal do estúdio"
            className="hidden md:flex items-center gap-7 text-sm font-medium"
          >
            {NAV_TABS.map((tab) => {
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`relative py-4.5 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:text-blue-600 dark:focus-visible:text-blue-400 ${
                    isActive
                      ? 'text-slate-950 dark:text-white font-semibold'
                      : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                  }`}
                >
                  <span>{tab.label}</span>
                  {isActive && (
                    <span
                      aria-hidden="true"
                      className="absolute inset-x-0 bottom-0 h-0.5 rounded-full bg-blue-600 dark:bg-blue-400"
                    />
                  )}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: 1 Primary Action */}
          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={handleStartSmartSimulation}
              className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-blue-700 dark:bg-blue-500 dark:hover:bg-blue-400 dark:text-slate-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2 focus-visible:ring-offset-white dark:focus-visible:ring-offset-[#0B0E14] whitespace-nowrap shrink-0"
            >
              <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
              <span>Treino Inteligente</span>
            </button>
          </div>
        </div>
      </header>

      {/* Non-sticky Workspace Control Strip: Language, Level, Theme Toggle & Progress Summary */}
      <div className="border-b border-slate-200/80 bg-white/70 dark:border-[#1B2230] dark:bg-[#0F131C]/90">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-2.5 sm:px-6">
          <div className="flex flex-wrap items-center gap-2.5">
            {/* Target Language Switcher */}
            <div
              className="inline-flex items-center gap-0.5 rounded-lg border border-slate-200 bg-slate-100/80 p-0.5 dark:border-[#232B3B] dark:bg-[#0B0E14]"
              role="group"
              aria-label="Selecionar idioma que você está praticando"
            >
              <button
                type="button"
                onClick={() => handleLanguageChange('en')}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  state.language === 'en'
                    ? 'bg-white text-slate-950 shadow-xs dark:bg-[#1B2333] dark:text-white'
                    : 'text-slate-600 hover:text-slate-950 dark:text-slate-400 dark:hover:text-slate-100'
                }`}
              >
                Inglês
              </button>
              <button
                type="button"
                onClick={() => handleLanguageChange('es')}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  state.language === 'es'
                    ? 'bg-white text-slate-950 shadow-xs dark:bg-[#1B2333] dark:text-white'
                    : 'text-slate-600 hover:text-slate-950 dark:text-slate-400 dark:hover:text-slate-100'
                }`}
              >
                Espanhol
              </button>
            </div>

            {/* CEFR Proficiency Level Switcher */}
            <div
              className="inline-flex items-center gap-0.5 rounded-lg border border-slate-200 bg-slate-100/80 p-0.5 dark:border-[#232B3B] dark:bg-[#0B0E14]"
              role="group"
              aria-label="Selecionar nível de dificuldade"
            >
              {LEVEL_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  title={opt.title}
                  onClick={() => handleLevelChange(opt.value)}
                  className={`rounded-md px-2.5 py-1.5 font-mono text-xs transition-colors whitespace-nowrap shrink-0 ${
                    state.level === opt.value
                      ? 'bg-white font-semibold text-slate-950 shadow-xs dark:bg-[#1B2333] dark:text-white'
                      : 'text-slate-600 hover:text-slate-950 dark:text-slate-400 dark:hover:text-slate-100'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            {/* Light / Dark Theme Switcher */}
            <div
              className="inline-flex items-center gap-0.5 rounded-lg border border-slate-200 bg-slate-100/80 p-0.5 dark:border-[#232B3B] dark:bg-[#0B0E14]"
              role="group"
              aria-label="Alternar tema visual entre claro e escuro"
            >
              <button
                type="button"
                onClick={() => setTheme('light')}
                aria-pressed={theme === 'light'}
                className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  theme === 'light'
                    ? 'bg-white text-slate-950 shadow-xs'
                    : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                }`}
              >
                <Sun className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Claro</span>
              </button>
              <button
                type="button"
                onClick={() => setTheme('dark')}
                aria-pressed={theme === 'dark'}
                className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  theme === 'dark'
                    ? 'bg-[#1B2333] text-white shadow-xs'
                    : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                }`}
              >
                <Moon className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Escuro</span>
              </button>
            </div>
          </div>

          {/* Clean Zero-Pill Live Learning Summary */}
          <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
            <button
              type="button"
              onClick={() => setActiveTab('fsrs')}
              className="font-mono tabular-nums font-medium text-amber-700 hover:text-amber-800 dark:text-amber-400 dark:hover:text-amber-300 transition-colors"
            >
              {diagnostics.dueCriticalCount}{' '}
              {diagnostics.dueCriticalCount === 1 ? 'revisão pendente' : 'revisões pendentes'}
            </button>
            <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">
              ·
            </span>
            <span className="font-mono tabular-nums text-slate-700 dark:text-slate-300">
              Memória {diagnostics.avgRetentionPct}%
            </span>
            <span
              className="hidden sm:inline text-slate-300 dark:text-slate-700"
              aria-hidden="true"
            >
              ·
            </span>
            <span className="hidden sm:inline font-mono tabular-nums font-medium text-emerald-700 dark:text-emerald-400">
              Naturalidade {diagnostics.avgNaturalnessPct}%
            </span>
          </div>
        </div>

        {/* Mobile Nav Links */}
        <nav
          aria-label="Navegação móvel"
          className="flex md:hidden items-center justify-between gap-1 overflow-x-auto border-t border-slate-200/80 px-3 py-2 dark:border-[#1B2230]"
        >
          {NAV_TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`rounded-lg px-2.5 py-2 text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                activeTab === tab.id
                  ? 'bg-blue-600 text-white dark:bg-blue-500 dark:text-slate-950 font-semibold'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-950 dark:text-slate-400 dark:hover:bg-[#171E2C] dark:hover:text-slate-100'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </nav>
      </div>

      {/* Main Studio Workspace */}
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6 sm:py-10">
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

      {/* Quiet Editorial Footer */}
      <footer className="border-t border-slate-200/80 bg-white/60 dark:border-[#1A2130] dark:bg-[#0D1017]">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-5 text-xs text-slate-500 dark:text-slate-400 sm:px-6">
          <p>
            <span className="font-display font-semibold text-slate-800 dark:text-slate-200">
              Sinapse
            </span>{' '}
            · Estúdio de imersão real em Inglês e Espanhol
          </p>
          <p>Seu histórico de memória FSRS fica salvo automaticamente neste navegador.</p>
        </div>
      </footer>
    </div>
  );
}
