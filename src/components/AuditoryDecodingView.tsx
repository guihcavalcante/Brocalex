import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Check,
  CheckCircle2,
  EyeOff,
  Headphones,
  Lightbulb,
  Loader2,
  Mic,
  MicOff,
  RefreshCw,
  Volume2,
  Zap,
} from 'lucide-react';
import { STUDY_TOPICS, getStarterAuditoryScenario } from '../data/starterScenarios';
import { computeAuditoryTokenDiff } from '../engine/auditoryDiff';
import { previewFsrsIntervals } from '../engine/fsrs';
import type {
  AuditoryEvaluation,
  AuditoryScenario,
  FsrsGapCard,
  FsrsRating,
  LanguageCode,
  ProficiencyLevel,
  StudyTopicId,
} from '../types/neural';
import { evaluateAuditoryAttempt, fetchAuditoryScenario } from '../utils/neuralApi';
import {
  createSpeechRecognition,
  isSpeechRecognitionSupported,
  speakNativeText,
  stopNativeAudio,
  type BrowserSpeechRecognition,
} from '../utils/speech';

interface AuditoryDecodingViewProps {
  language: LanguageCode;
  level: ProficiencyLevel;
  selectedTopic: StudyTopicId;
  onSelectTopic: (topic: StudyTopicId) => void;
  autoGenerateWithAi: boolean;
  onConsumeAutoGenerate: () => void;
  interleavedCard: FsrsGapCard | null;
  recentDomains: string[];
  onClearInterleavedCard: () => void;
  onSessionEvaluated: (payload: {
    scenario: AuditoryScenario;
    evaluation: AuditoryEvaluation;
    userResponse: string;
    playbackSpeed: 0.8 | 1.0 | 1.2;
    listenCount: number;
    latencySec: number;
    decodedWordRatio: number;
  }) => void;
  onRateInterleavedCard: (cardId: string, rating: FsrsRating) => void;
}

const SPEED_OPTIONS: ReadonlyArray<{ value: 0.8 | 1.0 | 1.2; label: string; hint: string }> = [
  { value: 0.8, label: '0.8x', hint: 'Mais devagar' },
  { value: 1.0, label: '1.0x', hint: 'Natural' },
  { value: 1.2, label: '1.2x', hint: 'Rápido' },
];

const WAVEFORM_HEIGHTS = [38, 62, 46, 86, 70, 52, 95, 64, 80, 48, 90, 58, 72, 44, 66, 36];

export function AuditoryDecodingView({
  language,
  level,
  selectedTopic,
  onSelectTopic,
  autoGenerateWithAi,
  onConsumeAutoGenerate,
  interleavedCard,
  recentDomains,
  onClearInterleavedCard,
  onSessionEvaluated,
  onRateInterleavedCard,
}: AuditoryDecodingViewProps) {
  const [scenario, setScenario] = useState<AuditoryScenario | null>(() =>
    !interleavedCard && !autoGenerateWithAi
      ? getStarterAuditoryScenario(language, level, selectedTopic)
      : null,
  );
  const [sourceMode, setSourceMode] = useState<'starter' | 'ai'>('starter');
  const [loadingScenario, setLoadingScenario] = useState(false);
  const [scenarioError, setScenarioError] = useState('');

  const [speed, setSpeed] = useState<0.8 | 1.0 | 1.2>(1.0);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [listenCount, setListenCount] = useState(0);
  const [firstListenAt, setFirstListenAt] = useState<number | null>(null);
  const [showHint, setShowHint] = useState(false);

  const [userInput, setUserInput] = useState('');
  const [validationError, setValidationError] = useState('');
  const [isRecording, setIsRecording] = useState(false);
  const [micNote, setMicNote] = useState('');

  const [evaluating, setEvaluating] = useState(false);
  const [evalError, setEvalError] = useState('');
  const [evaluation, setEvaluation] = useState<AuditoryEvaluation | null>(null);
  const [ratedCard, setRatedCard] = useState(false);

  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null);
  const speechRecSupported = useMemo(() => isSpeechRecognitionSupported(), []);

  const currentTopicOption = useMemo(
    () => STUDY_TOPICS.find((t) => t.id === selectedTopic) ?? STUDY_TOPICS[0],
    [selectedTopic],
  );

  const resetInteractionState = () => {
    stopNativeAudio();
    recognitionRef.current?.abort();
    setIsSpeaking(false);
    setScenarioError('');
    setEvaluation(null);
    setEvalError('');
    setUserInput('');
    setValidationError('');
    setListenCount(0);
    setFirstListenAt(null);
    setRatedCard(false);
    setMicNote('');
    setShowHint(false);
  };

  const loadInstantStarter = (
    lang: LanguageCode,
    lvl: ProficiencyLevel,
    topic: StudyTopicId,
  ) => {
    resetInteractionState();
    setLoadingScenario(false);
    setScenario(getStarterAuditoryScenario(lang, lvl, topic));
    setSourceMode('starter');
  };

  const loadAiScenario = async (targetChunk?: string, topicOverride?: StudyTopicId) => {
    resetInteractionState();
    setLoadingScenario(true);
    const activeTopicId = topicOverride ?? selectedTopic;
    const topicMeta = STUDY_TOPICS.find((t) => t.id === activeTopicId);

    try {
      const next = await fetchAuditoryScenario({
        language,
        level,
        targetChunk,
        preferredTopic: topicMeta?.promptLabel,
        previousDomains: recentDomains,
      });
      setScenario(next);
      setSourceMode('ai');
    } catch (err) {
      setScenarioError(
        err instanceof Error ? err.message : 'Falha ao gerar cenário auditivo no Gemini.',
      );
    } finally {
      setLoadingScenario(false);
    }
  };

  useEffect(() => {
    if (interleavedCard || autoGenerateWithAi) {
      if (autoGenerateWithAi) {
        onConsumeAutoGenerate();
      }
      void loadAiScenario(interleavedCard?.chunk, selectedTopic);
    } else {
      loadInstantStarter(language, level, selectedTopic);
    }

    return () => {
      stopNativeAudio();
      recognitionRef.current?.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [language, level, selectedTopic, interleavedCard?.id]);

  const handlePlayAudio = (overrideSpeed?: 0.8 | 1.0 | 1.2) => {
    if (!scenario) return;
    const rate = overrideSpeed ?? speed;
    const now = Date.now();
    if (!firstListenAt) setFirstListenAt(now);
    setListenCount((c) => c + 1);
    speakNativeText(
      scenario.nativeTranscript,
      language,
      rate,
      () => setIsSpeaking(true),
      () => setIsSpeaking(false),
    );
  };

  const handleToggleMic = () => {
    if (isRecording) {
      recognitionRef.current?.stop();
      setIsRecording(false);
      return;
    }
    setMicNote('');
    if (!speechRecSupported) {
      setMicNote('Seu navegador não suporta ditado por voz. Pode digitar sua resposta abaixo.');
      return;
    }
    try {
      stopNativeAudio();
      const rec = createSpeechRecognition(language);
      if (!rec) {
        setMicNote('Microfone indisponível neste navegador. Pode continuar digitando.');
        return;
      }
      recognitionRef.current = rec;
      setIsRecording(true);
      rec.onresult = (e) => {
        const last = e.results[e.results.length - 1];
        const spoken = last?.[0]?.transcript ?? '';
        if (spoken) {
          setUserInput((prev) => (prev ? `${prev} ${spoken}` : spoken));
          setValidationError('');
        }
      };
      rec.onerror = () => {
        setIsRecording(false);
        setMicNote('Não foi possível acessar o microfone. Digite o que você entendeu abaixo.');
      };
      rec.onend = () => {
        setIsRecording(false);
      };
      rec.start();
    } catch {
      setIsRecording(false);
      setMicNote('Microfone bloqueado neste ambiente. Pode digitar abaixo.');
    }
  };

  const handleSubmitDecoding = async () => {
    if (!scenario || evaluating) return;
    if (!userInput.trim()) {
      setValidationError(
        'Escreva ou fale o que você entendeu antes de revelar o texto — tentar lembrar primeiro é o que fortalece seu ouvido.',
      );
      return;
    }

    setValidationError('');
    setEvalError('');
    setEvaluating(true);
    stopNativeAudio();

    try {
      const result = await evaluateAuditoryAttempt({
        language,
        level,
        nativeTranscript: scenario.nativeTranscript,
        userResponse: userInput.trim(),
      });
      const diff = computeAuditoryTokenDiff(scenario.nativeTranscript, userInput.trim());
      const latencySec = firstListenAt
        ? Math.min(180, Math.max(1, Math.round((Date.now() - firstListenAt) / 1000)))
        : 15;

      setEvaluation(result);
      onSessionEvaluated({
        scenario,
        evaluation: result,
        userResponse: userInput.trim(),
        playbackSpeed: speed,
        listenCount: Math.max(1, listenCount),
        latencySec,
        decodedWordRatio: diff.decodedRatio,
      });
    } catch (err) {
      setEvalError(
        err instanceof Error ? err.message : 'Erro ao avaliar sua decodificação no Gemini.',
      );
    } finally {
      setEvaluating(false);
    }
  };

  const wordDiff = useMemo(() => {
    if (!scenario || !evaluation) return null;
    return computeAuditoryTokenDiff(scenario.nativeTranscript, userInput);
  }, [scenario, evaluation, userInput]);

  const fsrsPreview = interleavedCard ? previewFsrsIntervals(interleavedCard) : null;
  const firstHintChunk = scenario?.keyChunks[0] ?? null;

  const currentStep = evaluation ? 3 : listenCount > 0 ? 2 : 1;
  const steps = [
    { num: 1, label: 'Ouça sem ler o texto' },
    { num: 2, label: 'Conte o que entendeu' },
    { num: 3, label: 'Veja o diagnóstico' },
  ];

  return (
    <div className="space-y-6">
      {/* Studio Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-medium text-blue-600 dark:text-blue-400">
            Escuta Ativa ·{' '}
            {sourceMode === 'starter'
              ? 'Prática pronta com áudio imediato'
              : `Situação inédita gerada com IA (${currentTopicOption.label})`}
          </p>
          <h1 className="mt-1 text-2xl sm:text-3xl font-bold tracking-tight text-zinc-950 dark:text-white">
            Entenda situações reais pelo som
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {interleavedCard && (
            <button
              type="button"
              onClick={onClearInterleavedCard}
              className="rounded-lg border border-[#DFDDD6] bg-white px-3.5 py-2 text-xs font-medium text-zinc-600 transition-colors hover:border-zinc-400 hover:text-zinc-900 dark:border-[#232A38] dark:bg-[#151A23] dark:text-zinc-300 dark:hover:border-zinc-500 dark:hover:text-white whitespace-nowrap shrink-0"
            >
              Sair da revisão
            </button>
          )}
          <button
            type="button"
            disabled={loadingScenario}
            onClick={() => void loadAiScenario(interleavedCard?.chunk)}
            className="inline-flex items-center gap-2 rounded-lg border border-[#DFDDD6] bg-white px-3.5 py-2 text-xs font-semibold text-zinc-800 shadow-xs transition-colors hover:border-blue-400 hover:text-blue-700 disabled:opacity-50 dark:border-[#262F40] dark:bg-[#151A23] dark:text-zinc-100 dark:hover:border-blue-400/60 dark:hover:text-blue-300 whitespace-nowrap shrink-0"
          >
            {loadingScenario ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <Zap className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" aria-hidden="true" />
            )}
            <span>Gerar inédita com IA</span>
          </button>
        </div>
      </div>

      {/* Inline Topic Quick Switcher (0ms instant switch!) */}
      {!interleavedCard && (
        <div
          className="flex flex-wrap items-center gap-2"
          role="group"
          aria-label="Trocar tema da escuta instantaneamente"
        >
          {STUDY_TOPICS.map((topic) => {
            const active = selectedTopic === topic.id;
            return (
              <button
                key={topic.id}
                type="button"
                disabled={loadingScenario}
                onClick={() => onSelectTopic(topic.id)}
                className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'border-blue-600 bg-blue-600 text-white dark:border-blue-400 dark:bg-blue-500 dark:text-zinc-950 font-semibold'
                    : 'border-[#E7E5DF] bg-white text-zinc-600 hover:border-zinc-400 hover:text-zinc-950 dark:border-[#232A38] dark:bg-[#151A23] dark:text-zinc-300 dark:hover:border-zinc-500 dark:hover:text-white'
                }`}
              >
                {topic.label}
              </button>
            );
          })}
        </div>
      )}

      {/* Clear 3-Step Guided Progress Bar */}
      <ol
        aria-label="Etapas do treino de escuta ativa"
        className="grid grid-cols-1 gap-2 sm:grid-cols-3 rounded-xl border border-[#E7E5DF] bg-white p-2 shadow-[0_1px_2px_rgba(24,24,27,0.03)] dark:border-[#232A38] dark:bg-[#151A23]"
      >
        {steps.map((step) => {
          const isDone = currentStep > step.num || (step.num === 3 && Boolean(evaluation));
          const isCurrent = currentStep === step.num && !isDone;
          return (
            <li
              key={step.num}
              className={`flex items-center gap-3 rounded-lg px-3.5 py-2.5 text-xs transition-colors ${
                isCurrent
                  ? 'bg-blue-50/90 text-blue-950 dark:bg-blue-500/12 dark:text-blue-100'
                  : isDone
                    ? 'text-zinc-700 dark:text-zinc-300'
                    : 'text-zinc-400 dark:text-zinc-500'
              }`}
            >
              <span
                className={`inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full font-mono text-[11px] font-semibold ${
                  isDone
                    ? 'bg-emerald-600 text-white dark:bg-emerald-500 dark:text-zinc-950'
                    : isCurrent
                      ? 'bg-blue-600 text-white dark:bg-blue-500 dark:text-zinc-950'
                      : 'border border-[#E7E5DF] bg-[#FAF9F6] text-zinc-400 dark:border-[#262F40] dark:bg-[#0E1117] dark:text-zinc-500'
                }`}
              >
                {isDone ? <Check className="h-3.5 w-3.5" aria-hidden="true" /> : step.num}
              </span>
              <span className={isCurrent ? 'font-semibold' : 'font-medium'}>{step.label}</span>
            </li>
          );
        })}
      </ol>

      {/* Interleaving Banner when targeting an extracted FSRS gap */}
      {interleavedCard && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-300/80 bg-amber-50/80 px-4 py-3.5 text-xs dark:border-amber-500/35 dark:bg-amber-500/[0.07]">
          <div className="space-y-0.5">
            <p className="font-semibold text-amber-900 dark:text-amber-300">
              Revisão inteligente FSRS ativa — expressão testada em uma situação totalmente nova
            </p>
            <p className="text-amber-800/90 dark:text-zinc-300">
              Expressão escondida no áudio:{' '}
              <span className="font-mono font-semibold text-amber-950 dark:text-amber-200">
                “{interleavedCard.chunk}”
              </span>{' '}
              · Vista antes em {interleavedCard.originDomain}
            </p>
          </div>
          <span className="font-mono tabular-nums font-medium text-amber-800 dark:text-amber-300">
            Estabilidade: {interleavedCard.stability.toFixed(1)}d
          </span>
        </div>
      )}

      {/* Loading State (only when user explicitly generates with AI or reviews an FSRS card) */}
      {loadingScenario && (
        <section
          aria-live="polite"
          className="flex flex-col items-center justify-center rounded-2xl border border-[#E7E5DF] bg-white px-6 py-16 text-center shadow-[0_1px_2px_rgba(24,24,27,0.03)] dark:border-[#232A38] dark:bg-[#151A23]"
        >
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-blue-50 text-blue-600 dark:bg-blue-500/15 dark:text-blue-400">
            <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
          </div>
          <p className="mt-4 font-display text-base font-semibold text-zinc-900 dark:text-zinc-100">
            Criando uma situação inédita de {currentTopicOption.label.toLowerCase()}...
          </p>
          <p className="mt-1.5 max-w-md text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">
            Gerando diálogo natural e ritmo autêntico no modelo rápido do Gemini.
          </p>
        </section>
      )}

      {/* API Error State (honest error + retry OR switch to instant starter) */}
      {!loadingScenario && scenarioError && (
        <section
          role="alert"
          className="rounded-2xl border border-rose-200 bg-rose-50/70 p-6 space-y-3 dark:border-rose-500/35 dark:bg-rose-500/[0.07]"
        >
          <div className="flex items-center gap-2 text-sm font-semibold text-rose-800 dark:text-rose-300">
            <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Não foi possível gerar a situação inédita agora</span>
          </div>
          <p className="text-sm leading-relaxed text-rose-900/90 dark:text-zinc-200">
            {scenarioError}
          </p>
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => void loadAiScenario(interleavedCard?.chunk)}
              className="inline-flex items-center gap-2 rounded-lg bg-rose-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-rose-700 dark:bg-rose-500 dark:hover:bg-rose-400 dark:text-zinc-950"
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Tentar novamente com IA</span>
            </button>
            <button
              type="button"
              onClick={() => {
                onClearInterleavedCard();
                loadInstantStarter(language, level, selectedTopic);
              }}
              className="rounded-lg border border-[#DFDDD6] bg-white px-4 py-2 text-xs font-medium text-zinc-700 transition-colors hover:bg-[#FAF9F6] dark:border-[#262F40] dark:bg-[#151A23] dark:text-zinc-200"
            >
              Usar prática pronta imediata
            </button>
          </div>
        </section>
      )}

      {/* Active Auditory Studio */}
      {!loadingScenario && scenario && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
          {/* Left Stage: Audio Studio & Decoding Response */}
          <section className="rounded-2xl border border-[#E7E5DF] bg-white p-6 sm:p-7 shadow-[0_1px_3px_rgba(24,24,27,0.04)] dark:border-[#232A38] dark:bg-[#151A23] lg:col-span-7 space-y-6">
            <div className="space-y-2">
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                <span className="font-medium text-zinc-700 dark:text-zinc-300">
                  {scenario.domain}
                </span>
                <span className="mx-2 text-zinc-300 dark:text-zinc-600" aria-hidden="true">
                  ·
                </span>
                <span>Quem fala: {scenario.speakerRolePt}</span>
                <span className="mx-2 text-zinc-300 dark:text-zinc-600" aria-hidden="true">
                  ·
                </span>
                <span className="font-mono font-medium uppercase text-blue-600 dark:text-blue-400">
                  {scenario.language === 'en' ? 'Inglês' : 'Espanhol'}
                </span>
              </p>
              <h2 className="text-xl sm:text-2xl font-bold text-zinc-950 dark:text-white">
                {scenario.situationTitlePt}
              </h2>
              <p className="text-sm leading-relaxed text-zinc-600 dark:text-zinc-300">
                {scenario.settingBriefPt}
              </p>
            </div>

            {/* Tactile Acoustic Audio Player — Transcript Hidden */}
            <div className="rounded-xl border border-[#EBE9E2] bg-[#FAF9F6] p-5 space-y-5 dark:border-[#242C3D] dark:bg-[#0E1117]">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2 text-xs text-zinc-600 dark:text-zinc-300">
                  <EyeOff
                    className="h-3.5 w-3.5 text-zinc-400 dark:text-zinc-500"
                    aria-hidden="true"
                  />
                  <span>
                    {evaluation
                      ? 'Texto liberado no painel ao lado'
                      : 'Texto escondido de propósito — foque apenas no som'}
                  </span>
                </div>
                <span className="font-mono text-xs tabular-nums text-zinc-500 dark:text-zinc-400">
                  {listenCount === 0
                    ? 'Pronto para ouvir'
                    : listenCount === 1
                      ? 'Ouvido 1 vez'
                      : `Ouvido ${listenCount} vezes`}
                </span>
              </div>

              {/* Expressive Acoustic Waveform Bars */}
              <div
                aria-hidden="true"
                className="flex h-12 items-center justify-center gap-1.5 px-2"
              >
                {WAVEFORM_HEIGHTS.map((h, i) => (
                  <span
                    key={i}
                    className={`w-1.5 rounded-full transition-colors duration-200 ${
                      isSpeaking
                        ? 'animate-sinapse-wave bg-blue-600 dark:bg-blue-400'
                        : listenCount > 0
                          ? 'bg-blue-500/45 dark:bg-blue-400/40'
                          : 'bg-zinc-300 dark:bg-zinc-700'
                    }`}
                    style={{
                      height: `${h}%`,
                      animationDelay: isSpeaking ? `${(i % 6) * 0.11}s` : undefined,
                    }}
                  />
                ))}
              </div>

              {/* Player Controls */}
              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => handlePlayAudio()}
                  className="inline-flex items-center gap-2.5 rounded-xl bg-blue-600 px-5 py-3 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-blue-700 dark:bg-blue-500 dark:hover:bg-blue-400 dark:text-zinc-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 whitespace-nowrap shrink-0"
                >
                  <Volume2 className="h-4 w-4" aria-hidden="true" />
                  <span>
                    {isSpeaking
                      ? 'Reproduzindo áudio...'
                      : listenCount > 0
                        ? 'Ouvir novamente'
                        : 'Ouvir áudio nativo'}
                  </span>
                </button>

                <div
                  className="inline-flex items-center gap-0.5 rounded-lg border border-[#E7E5DF] bg-white p-1 dark:border-[#242C3D] dark:bg-[#151A23]"
                  role="group"
                  aria-label="Velocidade da fala nativa"
                >
                  {SPEED_OPTIONS.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      title={opt.hint}
                      onClick={() => {
                        setSpeed(opt.value);
                        if (listenCount > 0) handlePlayAudio(opt.value);
                      }}
                      className={`rounded-md px-3 py-1.5 font-mono text-xs tabular-nums transition-colors whitespace-nowrap shrink-0 ${
                        speed === opt.value
                          ? 'bg-zinc-900 text-white font-semibold dark:bg-zinc-100 dark:text-zinc-950'
                          : 'text-zinc-600 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-white'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Optional Gentle Listening Hint (reveals 1 key expression without spoiling full text) */}
              {!evaluation && firstHintChunk && (
                <div className="border-t border-[#E7E5DF] pt-3.5 dark:border-[#232A38]">
                  {!showHint ? (
                    <button
                      type="button"
                      onClick={() => setShowHint(true)}
                      className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-700 transition-colors hover:text-amber-800 dark:text-amber-400 dark:hover:text-amber-300"
                    >
                      <Lightbulb className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Travou em algum trecho? Ver 1 pista de expressão</span>
                    </button>
                  ) : (
                    <div className="flex flex-wrap items-baseline justify-between gap-2 text-xs">
                      <p className="text-zinc-700 dark:text-zinc-300">
                        <span className="font-semibold text-amber-800 dark:text-amber-300">
                          Pista:
                        </span>{' '}
                        repare em{' '}
                        <span className="font-mono font-semibold text-zinc-950 dark:text-white">
                          “{firstHintChunk.phrase}”
                        </span>{' '}
                        ({firstHintChunk.meaningPt}) — {firstHintChunk.phoneticFocusPt}
                      </p>
                      <button
                        type="button"
                        onClick={() => setShowHint(false)}
                        className="text-zinc-500 hover:text-zinc-800 dark:text-zinc-400 dark:hover:text-zinc-200 whitespace-nowrap"
                      >
                        Ocultar
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Step 2: User Decoding Response */}
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label
                  htmlFor="auditory-decode-input"
                  className="text-sm font-medium text-zinc-800 dark:text-zinc-200"
                >
                  O que você entendeu do áudio?
                </label>
                <button
                  type="button"
                  disabled={Boolean(evaluation)}
                  onClick={handleToggleMic}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors disabled:opacity-40 whitespace-nowrap shrink-0 ${
                    isRecording
                      ? 'border-rose-400 bg-rose-50 text-rose-700 dark:border-rose-500/60 dark:bg-rose-500/15 dark:text-rose-200'
                      : 'border-[#DFDDD6] bg-white text-zinc-700 hover:border-zinc-400 dark:border-[#242C3D] dark:bg-[#0E1117] dark:text-zinc-300 dark:hover:border-zinc-500'
                  }`}
                >
                  {isRecording ? (
                    <>
                      <MicOff className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Parar microfone</span>
                    </>
                  ) : (
                    <>
                      <Mic className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Responder falando</span>
                    </>
                  )}
                </button>
              </div>

              <textarea
                id="auditory-decode-input"
                rows={4}
                disabled={Boolean(evaluation) || evaluating}
                value={userInput}
                onChange={(e) => {
                  setUserInput(e.target.value);
                  if (validationError) setValidationError('');
                }}
                placeholder="Pode escrever em Português o sentido geral ou transcrever as palavras que reconheceu..."
                className="w-full rounded-xl border border-[#DFDDD6] bg-white px-4 py-3.5 text-sm leading-relaxed text-zinc-900 placeholder:text-zinc-400 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/15 disabled:opacity-70 dark:border-[#242C3D] dark:bg-[#0E1117] dark:text-zinc-100 dark:placeholder:text-zinc-500"
              />

              {micNote && (
                <p className="text-xs text-amber-700 dark:text-amber-400">{micNote}</p>
              )}
              {validationError && (
                <p role="alert" className="text-xs font-medium text-amber-700 dark:text-amber-400">
                  {validationError}
                </p>
              )}
              {evalError && (
                <p role="alert" className="text-xs font-medium text-rose-700 dark:text-rose-400">
                  {evalError}
                </p>
              )}

              {!evaluation && (
                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    Não precisa acertar 100% — seus erros treinam sua memória.
                  </p>
                  <button
                    type="button"
                    disabled={evaluating}
                    onClick={() => void handleSubmitDecoding()}
                    className="inline-flex items-center gap-2 rounded-xl bg-zinc-900 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-zinc-800 disabled:opacity-50 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-100 whitespace-nowrap shrink-0"
                  >
                    {evaluating ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                        <span>Avaliando sua escuta...</span>
                      </>
                    ) : (
                      <>
                        <span>Conferir e revelar texto</span>
                        <ArrowRight className="h-4 w-4" aria-hidden="true" />
                      </>
                    )}
                  </button>
                </div>
              )}
            </div>
          </section>

          {/* Right Stage: Friendly Pre-Eval Guide OR Revealed Auditory Diagnosis */}
          <aside className="rounded-2xl border border-[#E7E5DF] bg-white p-6 sm:p-7 shadow-[0_1px_3px_rgba(24,24,27,0.04)] dark:border-[#232A38] dark:bg-[#151A23] lg:col-span-5 space-y-5">
            {!evaluation ? (
              <div className="space-y-4 py-2">
                <div className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-blue-600 dark:bg-blue-500/15 dark:text-blue-400">
                  <Headphones className="h-5 w-5" aria-hidden="true" />
                </div>
                <div className="space-y-1.5">
                  <h3 className="text-lg font-bold text-zinc-950 dark:text-white">
                    Como aproveitar melhor este treino
                  </h3>
                  <p className="text-sm leading-relaxed text-zinc-600 dark:text-zinc-300">
                    Quando você lê a legenda junto com o áudio, seu cérebro usa a visão como muleta
                    e esconde quais sons você realmente não reconhece.
                  </p>
                </div>

                <div className="space-y-3 border-t border-[#E7E5DF] pt-4 text-xs leading-relaxed text-zinc-600 dark:border-[#232A38] dark:text-zinc-300">
                  <p>
                    <strong className="font-semibold text-zinc-900 dark:text-white">
                      1. Comece em 1.0x:
                    </strong>{' '}
                    ouça uma ou duas vezes no ritmo natural antes de reduzir para 0.8x.
                  </p>
                  <p>
                    <strong className="font-semibold text-zinc-900 dark:text-white">
                      2. Escreva o que pegou:
                    </strong>{' '}
                    vale resumir em Português ou transcrever trechos no idioma original.
                  </p>
                  <p>
                    <strong className="font-semibold text-zinc-900 dark:text-white">
                      3. Revisão automática:
                    </strong>{' '}
                    os trechos difíceis vão direto para sua fila FSRS para reaparecerem na hora certa.
                  </p>
                </div>
              </div>
            ) : (
              <div className="space-y-5">
                {/* Score Summary */}
                <div className="border-b border-[#E7E5DF] pb-4 dark:border-[#232A38]">
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                        Compreensão Auditiva
                      </p>
                      <p className="mt-1 font-mono text-3xl font-bold tabular-nums text-zinc-950 dark:text-white">
                        {evaluation.comprehensionScore}%
                      </p>
                    </div>
                    <div className="text-right text-xs">
                      <span
                        className={`font-semibold ${
                          evaluation.comprehensionScore >= 80
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : evaluation.comprehensionScore >= 55
                              ? 'text-amber-700 dark:text-amber-400'
                              : 'text-rose-700 dark:text-rose-400'
                        }`}
                      >
                        {evaluation.comprehensionScore >= 80
                          ? 'Escuta muito sólida'
                          : evaluation.comprehensionScore >= 55
                            ? 'Boa base com lacunas'
                            : 'Ponto cego auditivo'}
                      </span>
                      <p className="mt-1 font-mono tabular-nums text-zinc-500 dark:text-zinc-400">
                        Ritmo: {speed.toFixed(1)}x
                      </p>
                    </div>
                  </div>
                  <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-[#EFECE6] dark:bg-[#232A38]">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${
                        evaluation.comprehensionScore >= 80
                          ? 'bg-emerald-600 dark:bg-emerald-400'
                          : evaluation.comprehensionScore >= 55
                            ? 'bg-amber-500 dark:bg-amber-400'
                            : 'bg-rose-600 dark:bg-rose-400'
                      }`}
                      style={{
                        width: `${Math.min(100, Math.max(4, evaluation.comprehensionScore))}%`,
                      }}
                    />
                  </div>
                </div>

                {/* Revealed Transcript with Word-Level Highlight */}
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-zinc-800 dark:text-zinc-200">
                      Transcrição revelada
                    </span>
                    <span className="text-zinc-500 dark:text-zinc-400">
                      Verde: captado · Sublinhado: escapou
                    </span>
                  </div>
                  <p className="rounded-xl border border-[#E7E5DF] bg-[#FAF9F6] p-4 text-sm leading-relaxed dark:border-[#242C3D] dark:bg-[#0E1117]">
                    {wordDiff
                      ? wordDiff.tokens.map((tok, i) => (
                          <span key={`${tok.word}-${i}`}>
                            <span
                              className={
                                tok.decoded
                                  ? 'font-medium text-emerald-700 dark:text-emerald-300'
                                  : 'font-medium text-rose-700 underline decoration-rose-500/80 decoration-2 underline-offset-4 dark:text-rose-300'
                              }
                            >
                              {tok.word}
                            </span>{' '}
                          </span>
                        ))
                      : scenario.nativeTranscript}
                  </p>
                </div>

                {/* Human Coach Summary */}
                <p className="text-sm leading-relaxed text-zinc-700 dark:text-zinc-300">
                  {evaluation.summaryFeedbackPt}
                </p>

                {/* Missed Segments & Phonetic Tips */}
                {evaluation.missedSegments.length > 0 && (
                  <div className="space-y-2.5 border-t border-[#E7E5DF] pt-4 dark:border-[#232A38]">
                    <p className="text-xs font-semibold text-rose-700 dark:text-rose-300">
                      Trechos que merecem atenção no ouvido
                    </p>
                    <ul className="space-y-3">
                      {evaluation.missedSegments.map((seg, i) => (
                        <li
                          key={`${seg.segment}-${i}`}
                          className="border-b border-[#EFECE6] pb-3 last:border-0 last:pb-0 text-xs dark:border-[#232A38]"
                        >
                          <p className="font-mono font-semibold text-zinc-900 dark:text-zinc-100">
                            “{seg.segment}”
                          </p>
                          <p className="mt-0.5 text-zinc-600 dark:text-zinc-400">
                            {seg.reasonPt}
                          </p>
                          <p className="mt-1 font-medium text-blue-700 dark:text-blue-300">
                            Dica de pronúncia: {seg.phoneticTipPt}
                          </p>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {/* Auto-Extracted FSRS Notification */}
                {evaluation.extractedGaps.length > 0 && (
                  <div className="rounded-xl border border-amber-300/80 bg-amber-50/75 p-3.5 text-xs space-y-1 dark:border-amber-500/30 dark:bg-amber-500/[0.07]">
                    <p className="font-semibold text-amber-900 dark:text-amber-300">
                      Salvo na sua Revisão FSRS ({evaluation.extractedGaps.length}{' '}
                      {evaluation.extractedGaps.length === 1 ? 'expressão' : 'expressões'})
                    </p>
                    <p className="font-mono text-amber-800 dark:text-zinc-300">
                      {evaluation.extractedGaps.map((g) => g.chunk).join(' · ')}
                    </p>
                  </div>
                )}

                {/* FSRS Rating if this was an Interleaved Review */}
                {interleavedCard && fsrsPreview && !ratedCard && (
                  <div className="border-t border-[#E7E5DF] pt-4 space-y-2.5 dark:border-[#232A38]">
                    <p className="text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                      Como foi reconhecer “{interleavedCard.chunk}”?
                    </p>
                    <div className="grid grid-cols-4 gap-2">
                      {(
                        [
                          {
                            r: 1 as const,
                            label: 'Esqueci',
                            cls: 'text-rose-700 border-rose-200 hover:bg-rose-50 dark:text-rose-300 dark:border-rose-500/35 dark:hover:bg-rose-500/10',
                          },
                          {
                            r: 2 as const,
                            label: 'Difícil',
                            cls: 'text-amber-700 border-amber-200 hover:bg-amber-50 dark:text-amber-300 dark:border-amber-500/35 dark:hover:bg-amber-500/10',
                          },
                          {
                            r: 3 as const,
                            label: 'Bom',
                            cls: 'text-emerald-700 border-emerald-200 hover:bg-emerald-50 dark:text-emerald-300 dark:border-emerald-500/35 dark:hover:bg-emerald-500/10',
                          },
                          {
                            r: 4 as const,
                            label: 'Fácil',
                            cls: 'text-blue-700 border-blue-200 hover:bg-blue-50 dark:text-blue-300 dark:border-blue-500/35 dark:hover:bg-blue-500/10',
                          },
                        ]
                      ).map((opt) => (
                        <button
                          key={opt.r}
                          type="button"
                          onClick={() => {
                            onRateInterleavedCard(interleavedCard.id, opt.r);
                            setRatedCard(true);
                          }}
                          className={`rounded-lg border bg-white p-2 text-left transition-colors dark:bg-[#0E1117] ${opt.cls}`}
                        >
                          <span className="block text-xs font-semibold">{opt.label}</span>
                          <span className="mt-0.5 block font-mono text-[10px] tabular-nums text-zinc-500 dark:text-zinc-400">
                            {fsrsPreview[opt.r]}
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {ratedCard && (
                  <div className="flex items-center gap-2 text-xs font-medium text-emerald-700 dark:text-emerald-400">
                    <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                    <span>Próxima revisão FSRS reagendada com sucesso.</span>
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => {
                    onClearInterleavedCard();
                    void loadAiScenario(undefined);
                  }}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-3 text-sm font-semibold text-white transition-colors hover:bg-blue-700 dark:bg-blue-500 dark:hover:bg-blue-400 dark:text-zinc-950"
                >
                  <Zap className="h-4 w-4" aria-hidden="true" />
                  <span>Gerar próxima situação inédita com IA</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            )}
          </aside>
        </div>
      )}
    </div>
  );
}
