import { useEffect, useMemo, useState } from 'react';
import { Moon, Play, Sun } from 'lucide-react';
import { AuditoryDecodingView } from './components/AuditoryDecodingView';
import { CognitiveMapView } from './components/CognitiveMapView';
import { ForcedProductionView } from './components/ForcedProductionView';
import { FsrsQueueView } from './components/FsrsQueueView';
import { HomeHubView } from './components/HomeHubView';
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
  StudyTopicId,
} from './types/neural';
import { loadNeuralState, saveNeuralState } from './utils/neuralStorage';
import {
  applyThemeToDocument,
  loadThemeFromBrowser,
  type ThemeMode,
} from './utils/theme';

const NAV_TABS: Array<{ id: SimulatorTab; label: string }> = [
  { id: 'home', label: 'Início' },
  { id: 'auditory', label: 'Escuta' },
  { id: 'production', label: 'Fala' },
  { id: 'fsrs', label: 'Revisão' },
  { id: 'diagnostics', label: 'Progresso' },
];

const LEVEL_OPTIONS: Array<{ value: ProficiencyLevel; label: string; title: string }> = [
  { value: 'iniciante', label: 'A2', title: 'Básico sólido — ritmo cotidiano' },
  { value: 'intermediario', label: 'B1–B2', title: 'Intermediário — conversas reais' },
  { value: 'avancado', label: 'C1', title: 'Avançado — fala rápida e expressões nativas' },
];

export default function App() {
  const [state, setState] = useState<NeuralAppState>(() => loadNeuralState());
  const [theme, setTheme] = useState<ThemeMode>(() => loadThemeFromBrowser());
  const [activeTab, setActiveTab] = useState<SimulatorTab>('home');
  const [selectedTopic, setSelectedTopic] = useState<StudyTopicId>('livre');
  const [interleavedCard, setInterleavedCard] = useState<FsrsGapCard | null>(null);
  const [pendingAiGen, setPendingAiGen] = useState(false);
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
    setPendingAiGen(false);
    setState((prev) => ({ ...prev, language }));
  };

  const handleLevelChange = (level: ProficiencyLevel) => {
    setState((prev) => ({ ...prev, level }));
  };

  const handleNavigateTab = (tab: SimulatorTab) => {
    setPendingAiGen(false);
    setActiveTab(tab);
  };

  const handleStartAuditory = (options?: { generateWithAi?: boolean; card?: FsrsGapCard }) => {
    setInterleavedCard(options?.card ?? null);
    setPendingAiGen(Boolean(options?.generateWithAi));
    setActiveTab('auditory');
  };

  const handleStartProduction = (options?: { generateWithAi?: boolean; card?: FsrsGapCard }) => {
    setInterleavedCard(options?.card ?? null);
    setPendingAiGen(Boolean(options?.generateWithAi));
    setActiveTab('production');
  };

  const handleStartSmartSimulation = () => {
    const nextDue = sortedQueue.find((item) => item.isDue)?.card ?? null;
    if (nextDue) {
      setInterleavedCard(nextDue);
      setPendingAiGen(true);
      setActiveTab(nextDue.interferenceType === 'estrutura' ? 'production' : 'auditory');
    } else {
      setInterleavedCard(null);
      setPendingAiGen(false);
      setActiveTab('auditory');
    }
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
    <div className="min-h-screen flex flex-col bg-[#FAF9F6] text-zinc-900 dark:bg-[#0E1117] dark:text-zinc-100 transition-colors duration-200">
      {/* Strict 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-30 border-b border-[#E7E5DF] bg-[#FAF9F6]/90 backdrop-blur-md dark:border-[#232A38] dark:bg-[#0E1117]/90">
        <div className="mx-auto flex h-15 max-w-6xl items-center justify-between gap-8 px-4 sm:px-6">
          {/* Zone 1: Brand Wordmark with Custom Neural Wave Mark */}
          <button
            type="button"
            onClick={() => handleNavigateTab('home')}
            className="inline-flex items-center gap-2.5 font-display text-lg font-bold tracking-tight text-zinc-950 dark:text-zinc-50 whitespace-nowrap shrink-0 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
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

          {/* Zone 2: 5 Crisp Single-Word Navigation Links */}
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
                  onClick={() => handleNavigateTab(tab.id)}
                  className={`relative py-4.5 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:text-blue-600 dark:focus-visible:text-blue-400 ${
                    isActive
                      ? 'text-zinc-950 dark:text-white font-semibold'
                      : 'text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100'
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
              className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-blue-700 dark:bg-blue-500 dark:hover:bg-blue-400 dark:text-zinc-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2 focus-visible:ring-offset-[#FAF9F6] dark:focus-visible:ring-offset-[#0E1117] whitespace-nowrap shrink-0"
            >
              <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
              <span>Praticar Agora</span>
            </button>
          </div>
        </div>
      </header>

      {/* Non-sticky Workspace Control Strip: Language, Level, Theme Toggle & Progress Summary */}
      <div className="border-b border-[#E7E5DF] bg-white/80 dark:border-[#1E2534] dark:bg-[#121620]/90">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-2.5 sm:px-6">
          <div className="flex flex-wrap items-center gap-2.5">
            {/* Target Language Switcher */}
            <div
              className="inline-flex items-center gap-0.5 rounded-lg border border-[#E7E5DF] bg-[#F3F1EC] p-0.5 dark:border-[#242C3D] dark:bg-[#0E1117]"
              role="group"
              aria-label="Selecionar idioma que você está praticando"
            >
              <button
                type="button"
                onClick={() => handleLanguageChange('en')}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  state.language === 'en'
                    ? 'bg-white text-zinc-950 shadow-xs dark:bg-[#1E2636] dark:text-white'
                    : 'text-zinc-600 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-zinc-100'
                }`}
              >
                Inglês
              </button>
              <button
                type="button"
                onClick={() => handleLanguageChange('es')}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  state.language === 'es'
                    ? 'bg-white text-zinc-950 shadow-xs dark:bg-[#1E2636] dark:text-white'
                    : 'text-zinc-600 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-zinc-100'
                }`}
              >
                Espanhol
              </button>
            </div>

            {/* CEFR Proficiency Level Switcher */}
            <div
              className="inline-flex items-center gap-0.5 rounded-lg border border-[#E7E5DF] bg-[#F3F1EC] p-0.5 dark:border-[#242C3D] dark:bg-[#0E1117]"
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
                      ? 'bg-white font-semibold text-zinc-950 shadow-xs dark:bg-[#1E2636] dark:text-white'
                      : 'text-zinc-600 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-zinc-100'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            {/* Light / Dark Theme Switcher */}
            <div
              className="inline-flex items-center gap-0.5 rounded-lg border border-[#E7E5DF] bg-[#F3F1EC] p-0.5 dark:border-[#242C3D] dark:bg-[#0E1117]"
              role="group"
              aria-label="Alternar tema visual entre claro e escuro"
            >
              <button
                type="button"
                onClick={() => setTheme('light')}
                aria-pressed={theme === 'light'}
                className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  theme === 'light'
                    ? 'bg-white text-zinc-950 shadow-xs'
                    : 'text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100'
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
                    ? 'bg-[#1E2636] text-white shadow-xs'
                    : 'text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100'
                }`}
              >
                <Moon className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Escuro</span>
              </button>
            </div>
          </div>

          {/* Clean Zero-Pill Live Learning Summary */}
          <div className="flex items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400">
            <button
              type="button"
              onClick={() => handleNavigateTab('fsrs')}
              className="font-mono tabular-nums font-medium text-amber-700 hover:text-amber-800 dark:text-amber-400 dark:hover:text-amber-300 transition-colors"
            >
              {diagnostics.dueCriticalCount}{' '}
              {diagnostics.dueCriticalCount === 1 ? 'revisão pendente' : 'revisões pendentes'}
            </button>
            <span className="text-zinc-300 dark:text-zinc-700" aria-hidden="true">
              ·
            </span>
            <span className="font-mono tabular-nums text-zinc-700 dark:text-zinc-300">
              Memória {diagnostics.avgRetentionPct}%
            </span>
            <span
              className="hidden sm:inline text-zinc-300 dark:text-zinc-700"
              aria-hidden="true"
            >
              ·
            </span>
            <span className="hidden sm:inline font-mono tabular-nums font-medium text-emerald-700 dark:text-emerald-400">
              Naturalidade {diagnostics.avgNaturalnessPct}%
            </span>
          </div>
        </div>

        {/* Mobile Nav Links — 5 crisp single-word tabs that fit 390px cleanly */}
        <nav
          aria-label="Navegação móvel"
          className="grid grid-cols-5 gap-1 border-t border-[#E7E5DF] px-2.5 py-2 md:hidden dark:border-[#1E2534]"
        >
          {NAV_TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => handleNavigateTab(tab.id)}
              className={`rounded-lg px-1.5 py-2 text-center text-[11px] font-medium transition-colors whitespace-nowrap ${
                activeTab === tab.id
                  ? 'bg-blue-600 text-white dark:bg-blue-500 dark:text-zinc-950 font-semibold'
                  : 'text-zinc-600 hover:bg-[#F3F1EC] hover:text-zinc-950 dark:text-zinc-400 dark:hover:bg-[#1B2230] dark:hover:text-zinc-100'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </nav>
      </div>

      {/* Main Studio Workspace */}
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6 sm:py-10">
        {activeTab === 'home' && (
          <HomeHubView
            state={state}
            selectedTopic={selectedTopic}
            onSelectTopic={setSelectedTopic}
            onStartAuditory={handleStartAuditory}
            onStartProduction={handleStartProduction}
            onOpenFsrs={() => handleNavigateTab('fsrs')}
            onOpenProgress={() => handleNavigateTab('diagnostics')}
          />
        )}

        {activeTab === 'auditory' && (
          <AuditoryDecodingView
            language={state.language}
            level={state.level}
            selectedTopic={selectedTopic}
            onSelectTopic={setSelectedTopic}
            autoGenerateWithAi={pendingAiGen}
            onConsumeAutoGenerate={() => setPendingAiGen(false)}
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
            selectedTopic={selectedTopic}
            onSelectTopic={setSelectedTopic}
            autoGenerateWithAi={pendingAiGen}
            onConsumeAutoGenerate={() => setPendingAiGen(false)}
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
            onTestInAuditory={(card) => handleStartAuditory({ card, generateWithAi: true })}
            onTestInProduction={(card) => handleStartProduction({ card, generateWithAi: true })}
            onRateCard={handleRateFsrsCard}
            onDeleteCard={handleDeleteFsrsCard}
          />
        )}

        {activeTab === 'diagnostics' && (
          <CognitiveMapView
            state={state}
            onJumpToFsrs={() => handleNavigateTab('fsrs')}
          />
        )}
      </main>

      {/* Quiet Editorial Footer */}
      <footer className="border-t border-[#E7E5DF] bg-white/70 dark:border-[#1E2534] dark:bg-[#10141D]">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-5 text-xs text-zinc-500 dark:text-zinc-400 sm:px-6">
          <p>
            <span className="font-display font-semibold text-zinc-800 dark:text-zinc-200">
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
