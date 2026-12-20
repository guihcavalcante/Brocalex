import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Check,
  CheckCircle2,
  Loader2,
  MessageSquare,
  Mic,
  MicOff,
  Plus,
  RefreshCw,
  Volume2,
  XCircle,
  Zap,
} from 'lucide-react';
import { STUDY_TOPICS, getStarterProductionChallenge } from '../data/starterScenarios';
import { previewFsrsIntervals } from '../engine/fsrs';
import type {
  FsrsGapCard,
  FsrsRating,
  LanguageCode,
  ProductionChallenge,
  ProductionEvaluation,
  ProficiencyLevel,
  StudyTopicId,
} from '../types/neural';
import { evaluateOutputAttempt, fetchOutputChallenge } from '../utils/neuralApi';
import {
  createSpeechRecognition,
  isSpeechRecognitionSupported,
  speakNativeText,
  stopNativeAudio,
  type BrowserSpeechRecognition,
} from '../utils/speech';

interface ForcedProductionViewProps {
  language: LanguageCode;
  level: ProficiencyLevel;
  selectedTopic: StudyTopicId;
  onSelectTopic: (topic: StudyTopicId) => void;
  autoGenerateWithAi: boolean;
  onConsumeAutoGenerate: () => void;
  interleavedCard: FsrsGapCard | null;
  recentDomains: string[];
  onClearInterleavedCard: () => void;
  onProductionEvaluated: (payload: {
    challenge: ProductionChallenge;
    evaluation: ProductionEvaluation;
    userAnswer: string;
  }) => void;
  onRateInterleavedCard: (cardId: string, rating: FsrsRating) => void;
}

export function ForcedProductionView({
  language,
  level,
  selectedTopic,
  onSelectTopic,
  autoGenerateWithAi,
  onConsumeAutoGenerate,
  interleavedCard,
  recentDomains,
  onClearInterleavedCard,
  onProductionEvaluated,
  onRateInterleavedCard,
}: ForcedProductionViewProps) {
  const [challenge, setChallenge] = useState<ProductionChallenge | null>(() =>
    !interleavedCard && !autoGenerateWithAi
      ? getStarterProductionChallenge(language, level, selectedTopic)
      : null,
  );
  const [sourceMode, setSourceMode] = useState<'starter' | 'ai'>('starter');
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState('');

  const [answer, setAnswer] = useState('');
  const [validationError, setValidationError] = useState('');
  const [isRecording, setIsRecording] = useState(false);
  const [micNote, setMicNote] = useState('');

  const [evaluating, setEvaluating] = useState(false);
  const [evalError, setEvalError] = useState('');
  const [evaluation, setEvaluation] = useState<ProductionEvaluation | null>(null);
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
    setLoadError('');
    setEvaluation(null);
    setEvalError('');
    setAnswer('');
    setValidationError('');
    setRatedCard(false);
    setMicNote('');
  };

  const loadInstantStarter = (
    lang: LanguageCode,
    lvl: ProficiencyLevel,
    topic: StudyTopicId,
  ) => {
    resetInteractionState();
    setLoading(false);
    setChallenge(getStarterProductionChallenge(lang, lvl, topic));
    setSourceMode('starter');
  };

  const loadAiChallenge = async (targetChunk?: string, topicOverride?: StudyTopicId) => {
    resetInteractionState();
    setLoading(true);
    const activeTopicId = topicOverride ?? selectedTopic;
    const topicMeta = STUDY_TOPICS.find((t) => t.id === activeTopicId);

    try {
      const next = await fetchOutputChallenge({
        language,
        level,
        targetChunk,
        preferredTopic: topicMeta?.promptLabel,
        previousDomains: recentDomains,
      });
      setChallenge(next);
      setSourceMode('ai');
    } catch (err) {
      setLoadError(
        err instanceof Error ? err.message : 'Erro ao gerar desafio de produção.',
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (interleavedCard || autoGenerateWithAi) {
      if (autoGenerateWithAi) {
        onConsumeAutoGenerate();
      }
      void loadAiChallenge(interleavedCard?.chunk, selectedTopic);
    } else {
      loadInstantStarter(language, level, selectedTopic);
    }

    return () => {
      stopNativeAudio();
      recognitionRef.current?.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [language, level, selectedTopic, interleavedCard?.id]);

  const handleInsertAnchor = (chunk: string) => {
    if (evaluation || evaluating) return;
    if (answer.toLowerCase().includes(chunk.toLowerCase())) return;
    setAnswer((prev) => {
      const trimmed = prev.trimEnd();
      if (!trimmed) return `${chunk} `;
      return `${trimmed} ${chunk} `;
    });
    if (validationError) setValidationError('');
  };

  const handleToggleMic = () => {
    if (isRecording) {
      recognitionRef.current?.stop();
      setIsRecording(false);
      return;
    }
    setMicNote('');
    if (!speechRecSupported) {
      setMicNote('Seu navegador não suporta ditado por voz. Escreva sua resposta abaixo.');
      return;
    }
    try {
      stopNativeAudio();
      const rec = createSpeechRecognition(language);
      if (!rec) {
        setMicNote('Microfone indisponível neste navegador. Continue digitando.');
        return;
      }
      recognitionRef.current = rec;
      setIsRecording(true);
      rec.onresult = (e) => {
        const last = e.results[e.results.length - 1];
        const spoken = last?.[0]?.transcript ?? '';
        if (spoken) {
          setAnswer((prev) => (prev ? `${prev} ${spoken}` : spoken));
          setValidationError('');
        }
      };
      rec.onerror = () => {
        setIsRecording(false);
        setMicNote('Não foi possível acessar o microfone. Digite sua resposta abaixo.');
      };
      rec.onend = () => setIsRecording(false);
      rec.start();
    } catch {
      setIsRecording(false);
      setMicNote('Microfone indisponível neste ambiente. Digite sua resposta abaixo.');
    }
  };

  const handleEvaluate = async () => {
    if (!challenge || evaluating) return;
    if (!answer.trim()) {
      setValidationError(
        'Escreva ou fale sua resposta tentando encaixar as 3 expressões acima antes de analisar.',
      );
      return;
    }

    setValidationError('');
    setEvalError('');
    setEvaluating(true);

    try {
      const result = await evaluateOutputAttempt({
        language,
        level,
        problemBriefPt: challenge.problemBriefPt,
        counterpartPromptNative: challenge.counterpartPromptNative,
        anchors: challenge.anchors.map((a) => a.chunk),
        userAnswer: answer.trim(),
      });
      setEvaluation(result);
      onProductionEvaluated({
        challenge,
        evaluation: result,
        userAnswer: answer.trim(),
      });
    } catch (err) {
      setEvalError(
        err instanceof Error ? err.message : 'Não foi possível avaliar sua resposta agora.',
      );
    } finally {
      setEvaluating(false);
    }
  };

  const normalizedDraft = answer.toLowerCase();
  const anchors = challenge ? challenge.anchors.slice(0, 3) : [];
  const usedAnchorsCount = anchors.filter((a) =>
    normalizedDraft.includes(a.chunk.toLowerCase()),
  ).length;
  const fsrsPreview = interleavedCard ? previewFsrsIntervals(interleavedCard) : null;

  const currentStep = evaluation ? 3 : answer.trim().length > 0 ? 2 : 1;
  const steps = [
    { num: 1, label: 'Entenda a situação' },
    { num: 2, label: 'Encaixe as 3 expressões' },
    { num: 3, label: 'Compare com a fala nativa' },
  ];

  return (
    <div className="space-y-6">
      {/* Studio Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-medium text-blue-600 dark:text-blue-400">
            Fala & Escrita ·{' '}
            {sourceMode === 'starter'
              ? 'Desafio pronto — comece sem espera'
              : `Desafio inédito gerado com IA (${currentTopicOption.label})`}
          </p>
          <h1 className="mt-1 text-2xl sm:text-3xl font-bold tracking-tight text-zinc-950 dark:text-white">
            Responda como um nativo em situações reais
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
            disabled={loading}
            onClick={() => void loadAiChallenge(interleavedCard?.chunk)}
            className="inline-flex items-center gap-2 rounded-lg border border-[#DFDDD6] bg-white px-3.5 py-2 text-xs font-semibold text-zinc-800 shadow-xs transition-colors hover:border-blue-400 hover:text-blue-700 disabled:opacity-50 dark:border-[#262F40] dark:bg-[#151A23] dark:text-zinc-100 dark:hover:border-blue-400/60 dark:hover:text-blue-300 whitespace-nowrap shrink-0"
          >
            {loading ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <Zap className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" aria-hidden="true" />
            )}
            <span>Gerar inédito com IA</span>
          </button>
        </div>
      </div>

      {/* Inline Topic Quick Switcher (0ms instant switch!) */}
      {!interleavedCard && (
        <div
          className="flex flex-wrap items-center gap-2"
          role="group"
          aria-label="Trocar tema do desafio instantaneamente"
        >
          {STUDY_TOPICS.map((topic) => {
            const active = selectedTopic === topic.id;
            return (
              <button
                key={topic.id}
                type="button"
                disabled={loading}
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
        aria-label="Etapas do treino de produção"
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

      {interleavedCard && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-300/80 bg-amber-50/80 px-4 py-3.5 text-xs dark:border-amber-500/35 dark:bg-amber-500/[0.07]">
          <div className="space-y-0.5">
            <p className="font-semibold text-amber-900 dark:text-amber-300">
              Revisão FSRS — sua expressão crítica virou a Âncora #1 deste desafio
            </p>
            <p className="text-amber-800/90 dark:text-zinc-300">
              Reaplique{' '}
              <span className="font-mono font-semibold text-amber-950 dark:text-amber-200">
                “{interleavedCard.chunk}”
              </span>{' '}
              fora do contexto anterior ({interleavedCard.originDomain}).
            </p>
          </div>
          <span className="font-mono tabular-nums font-medium text-amber-800 dark:text-amber-300">
            Estabilidade: {interleavedCard.stability.toFixed(1)}d
          </span>
        </div>
      )}

      {loading && (
        <section
          aria-live="polite"
          className="flex flex-col items-center justify-center rounded-2xl border border-[#E7E5DF] bg-white px-6 py-16 text-center shadow-[0_1px_2px_rgba(24,24,27,0.03)] dark:border-[#232A38] dark:bg-[#151A23]"
        >
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-blue-50 text-blue-600 dark:bg-blue-500/15 dark:text-blue-400">
            <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
          </div>
          <p className="mt-4 font-display text-base font-semibold text-zinc-900 dark:text-zinc-100">
            Criando uma conversa inédita de {currentTopicOption.label.toLowerCase()}...
          </p>
          <p className="mt-1.5 text-xs text-zinc-500 dark:text-zinc-400">
            Montando 3 expressões naturais no modelo rápido do Gemini.
          </p>
        </section>
      )}

      {!loading && loadError && (
        <section
          role="alert"
          className="rounded-2xl border border-rose-200 bg-rose-50/70 p-6 space-y-3 dark:border-rose-500/35 dark:bg-rose-500/[0.07]"
        >
          <div className="flex items-center gap-2 text-sm font-semibold text-rose-800 dark:text-rose-300">
            <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Não foi possível gerar o desafio inédito agora</span>
          </div>
          <p className="text-sm leading-relaxed text-rose-900/90 dark:text-zinc-200">
            {loadError}
          </p>
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => void loadAiChallenge(interleavedCard?.chunk)}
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
              Usar desafio pronto imediato
            </button>
          </div>
        </section>
      )}

      {!loading && challenge && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
          {/* Left: Problem + Interlocutor + 3 Mandatory Anchors + Composer */}
          <section className="rounded-2xl border border-[#E7E5DF] bg-white p-6 sm:p-7 shadow-[0_1px_3px_rgba(24,24,27,0.04)] dark:border-[#232A38] dark:bg-[#151A23] lg:col-span-7 space-y-6">
            <div className="space-y-2">
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                <span className="font-medium text-zinc-700 dark:text-zinc-300">
                  {challenge.domain}
                </span>
                <span className="mx-2 text-zinc-300 dark:text-zinc-600" aria-hidden="true">
                  ·
                </span>
                <span className="font-medium text-blue-600 dark:text-blue-400">
                  {language === 'en' ? 'Responda em Inglês' : 'Responda em Espanhol'}
                </span>
              </p>
              <h2 className="text-xl sm:text-2xl font-bold text-zinc-950 dark:text-white">
                {challenge.problemTitlePt}
              </h2>
              <p className="text-sm leading-relaxed text-zinc-600 dark:text-zinc-300">
                {challenge.problemBriefPt}
              </p>
            </div>

            {/* Human Interlocutor Dialogue Card */}
            <div className="flex flex-col gap-3 rounded-xl border border-[#EBE9E2] bg-[#FAF9F6] p-4 sm:flex-row sm:items-center sm:justify-between dark:border-[#242C3D] dark:bg-[#0E1117]">
              <div className="space-y-1">
                <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                  A outra pessoa disse para você:
                </p>
                <p className="text-sm font-medium leading-relaxed text-zinc-900 dark:text-zinc-100">
                  “{challenge.counterpartPromptNative}”
                </p>
              </div>
              <button
                type="button"
                onClick={() => speakNativeText(challenge.counterpartPromptNative, language, 0.98)}
                aria-label="Ouvir fala do interlocutor"
                className="inline-flex items-center gap-1.5 self-start rounded-lg border border-[#DFDDD6] bg-white px-3.5 py-2 text-xs font-medium text-zinc-700 shadow-xs transition-colors hover:border-blue-400 hover:text-blue-700 sm:self-center dark:border-[#242C3D] dark:bg-[#151A23] dark:text-zinc-200 dark:hover:border-blue-400/60 dark:hover:text-blue-300 whitespace-nowrap shrink-0"
              >
                <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Ouvir</span>
              </button>
            </div>

            {/* 3 Mandatory Anchors — Clickable to quick-insert! */}
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm font-semibold text-zinc-800 dark:text-zinc-200">
                  Encaixe estas 3 expressões na sua resposta
                </p>
                <span className="font-mono text-xs tabular-nums text-zinc-500 dark:text-zinc-400">
                  {usedAnchorsCount} de {anchors.length} usadas
                </span>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                {anchors.map((anchor, idx) => {
                  const detected = normalizedDraft.includes(anchor.chunk.toLowerCase());
                  return (
                    <button
                      key={`${anchor.chunk}-${idx}`}
                      type="button"
                      disabled={Boolean(evaluation) || detected}
                      onClick={() => handleInsertAnchor(anchor.chunk)}
                      title={
                        detected
                          ? 'Expressão já incluída na sua resposta'
                          : 'Clique para inserir esta expressão no rascunho'
                      }
                      className={`rounded-xl border p-3.5 text-left transition-colors disabled:cursor-default ${
                        detected
                          ? 'border-emerald-300 bg-emerald-50/75 dark:border-emerald-500/45 dark:bg-emerald-500/[0.08]'
                          : 'border-[#E7E5DF] bg-[#FAF9F6] hover:border-blue-400 hover:bg-blue-50/40 dark:border-[#242C3D] dark:bg-[#0E1117] dark:hover:border-blue-400/50 dark:hover:bg-blue-500/[0.06]'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span className="font-mono text-xs font-semibold text-zinc-950 dark:text-zinc-100">
                          {anchor.chunk}
                        </span>
                        {detected ? (
                          <CheckCircle2
                            className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0"
                            aria-hidden="true"
                          />
                        ) : (
                          <Plus
                            className="h-3.5 w-3.5 text-zinc-400 dark:text-zinc-500 shrink-0"
                            aria-hidden="true"
                          />
                        )}
                      </div>
                      <p className="mt-1.5 text-xs leading-relaxed text-zinc-600 dark:text-zinc-400">
                        {anchor.nuancePt}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Response Composer */}
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label
                  htmlFor="forced-output-input"
                  className="text-sm font-medium text-zinc-800 dark:text-zinc-200"
                >
                  Sua resposta em {language === 'en' ? 'Inglês' : 'Espanhol'}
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
                id="forced-output-input"
                rows={4}
                disabled={Boolean(evaluation) || evaluating}
                value={answer}
                onChange={(e) => {
                  setAnswer(e.target.value);
                  if (validationError) setValidationError('');
                }}
                placeholder={
                  language === 'en'
                    ? 'Escreva ou fale sua resposta natural em Inglês usando as 3 expressões acima (você pode clicar nelas para inserir)...'
                    : 'Escreva ou fale sua resposta natural em Espanhol usando as 3 expressões acima (você pode clicar nelas para inserir)...'
                }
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
                <div className="flex justify-end pt-1">
                  <button
                    type="button"
                    disabled={evaluating}
                    onClick={() => void handleEvaluate()}
                    className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-blue-700 disabled:opacity-50 dark:bg-blue-500 dark:hover:bg-blue-400 dark:text-zinc-950 whitespace-nowrap shrink-0"
                  >
                    {evaluating ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                        <span>Analisando naturalidade...</span>
                      </>
                    ) : (
                      <>
                        <span>Analisar minha resposta</span>
                        <ArrowRight className="h-4 w-4" aria-hidden="true" />
                      </>
                    )}
                  </button>
                </div>
              )}
            </div>
          </section>

          {/* Right: Structured Evaluation (Naturalness, Native Rewrite, L1 Interference) */}
          <aside className="rounded-2xl border border-[#E7E5DF] bg-white p-6 sm:p-7 shadow-[0_1px_3px_rgba(24,24,27,0.04)] dark:border-[#232A38] dark:bg-[#151A23] lg:col-span-5 space-y-5">
            {!evaluation ? (
              <div className="space-y-4 py-2">
                <div className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-blue-600 dark:bg-blue-500/15 dark:text-blue-400">
                  <MessageSquare className="h-5 w-5" aria-hidden="true" />
                </div>
                <div className="space-y-1.5">
                  <h3 className="text-lg font-bold text-zinc-950 dark:text-white">
                    O que você vai receber ao enviar
                  </h3>
                  <p className="text-sm leading-relaxed text-zinc-600 dark:text-zinc-300">
                    Forçar sua própria resposta usando expressões reais revela exatamente onde você
                    ainda está traduzindo do Português palavra por palavra.
                  </p>
                </div>

                <div className="space-y-2.5 border-t border-[#E7E5DF] pt-4 text-xs leading-relaxed text-zinc-600 dark:border-[#232A38] dark:text-zinc-300">
                  <p>
                    <strong className="font-semibold text-zinc-900 dark:text-white">
                      Nota de Naturalidade (0 a 100%):
                    </strong>{' '}
                    o quanto sua frase soa como um falante nativo real.
                  </p>
                  <p>
                    <strong className="font-semibold text-zinc-900 dark:text-white">
                      Reescrita Nativa com áudio:
                    </strong>{' '}
                    a forma mais fluida de dizer exatamente a sua ideia.
                  </p>
                  <p>
                    <strong className="font-semibold text-zinc-900 dark:text-white">
                      Mapa de interferência do Português:
                    </strong>{' '}
                    aponta vícios sutis de tradução para corrigir de vez.
                  </p>
                </div>
              </div>
            ) : (
              <div className="space-y-5">
                {/* Naturalness Score */}
                <div className="border-b border-[#E7E5DF] pb-4 dark:border-[#232A38]">
                  <div className="flex items-end justify-between gap-3">
                    <div>
                      <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                        Nota de Naturalidade
                      </p>
                      <p className="mt-1 font-mono text-3xl font-bold tabular-nums text-zinc-950 dark:text-white">
                        {evaluation.naturalnessScore}%
                      </p>
                    </div>
                    <span
                      className={`text-xs font-semibold ${
                        evaluation.naturalnessScore >= 85
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : evaluation.naturalnessScore >= 60
                            ? 'text-amber-700 dark:text-amber-400'
                            : 'text-rose-700 dark:text-rose-400'
                      }`}
                    >
                      {evaluation.naturalnessScore >= 85
                        ? 'Soa muito natural'
                        : evaluation.naturalnessScore >= 60
                          ? 'Claro, com traços de PT'
                          : 'Tradução muito literal'}
                    </span>
                  </div>
                  <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-[#EFECE6] dark:bg-[#232A38]">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${
                        evaluation.naturalnessScore >= 85
                          ? 'bg-emerald-600 dark:bg-emerald-400'
                          : evaluation.naturalnessScore >= 60
                            ? 'bg-amber-500 dark:bg-amber-400'
                            : 'bg-rose-600 dark:bg-rose-400'
                      }`}
                      style={{
                        width: `${Math.min(100, Math.max(4, evaluation.naturalnessScore))}%`,
                      }}
                    />
                  </div>
                  <p className="mt-3 text-xs leading-relaxed text-zinc-700 dark:text-zinc-300">
                    {evaluation.coachDiagnosisPt}
                  </p>
                </div>

                {/* Native Rewrite */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                      Como um nativo diria
                    </p>
                    <button
                      type="button"
                      onClick={() => speakNativeText(evaluation.nativeRewrite, language, 0.96)}
                      className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-600 hover:text-blue-600 dark:text-zinc-400 dark:hover:text-blue-300"
                    >
                      <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Ouvir pronúncia</span>
                    </button>
                  </div>
                  <p className="rounded-xl border border-emerald-200 bg-emerald-50/75 p-4 text-sm font-medium leading-relaxed text-emerald-950 dark:border-emerald-500/25 dark:bg-emerald-500/[0.07] dark:text-emerald-100">
                    “{evaluation.nativeRewrite}”
                  </p>
                </div>

                {/* Anchors Verification */}
                <div className="space-y-2.5 border-t border-[#E7E5DF] pt-4 dark:border-[#232A38]">
                  <p className="text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                    Uso das 3 Âncoras
                  </p>
                  <ul className="space-y-2">
                    {evaluation.anchorsEvaluation.map((anc, idx) => (
                      <li key={`${anc.chunk}-${idx}`} className="flex items-start gap-2 text-xs">
                        {anc.usedProperly ? (
                          <CheckCircle2
                            className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400"
                            aria-hidden="true"
                          />
                        ) : (
                          <XCircle
                            className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-600 dark:text-rose-400"
                            aria-hidden="true"
                          />
                        )}
                        <div>
                          <span className="font-mono font-semibold text-zinc-900 dark:text-zinc-100">
                            {anc.chunk}
                          </span>
                          <span className="mx-1.5 text-zinc-300 dark:text-zinc-600">·</span>
                          <span className="text-zinc-600 dark:text-zinc-400">{anc.notePt}</span>
                        </div>
                      </li>
                    ))}
                  </ul>
                </div>

                {/* L1 Portuguese Interference Analysis */}
                <div className="space-y-2.5 border-t border-[#E7E5DF] pt-4 dark:border-[#232A38]">
                  <p className="text-xs font-semibold text-amber-800 dark:text-amber-300">
                    Onde o Português interferiu
                  </p>
                  {evaluation.l1InterferenceAnalysis.length === 0 ? (
                    <p className="text-xs font-medium text-emerald-700 dark:text-emerald-300">
                      Nenhuma tradução artificial do Português detectada nesta resposta.
                    </p>
                  ) : (
                    <ul className="space-y-3">
                      {evaluation.l1InterferenceAnalysis.map((item, idx) => (
                        <li
                          key={`${item.userFragment}-${idx}`}
                          className="border-b border-[#EFECE6] pb-3 last:border-0 last:pb-0 text-xs space-y-1 dark:border-[#232A38]"
                        >
                          <p className="text-rose-700 dark:text-rose-300">
                            <span className="text-zinc-500 dark:text-zinc-400">Você disse: </span>“
                            {item.userFragment}”
                          </p>
                          <p className="text-zinc-600 dark:text-zinc-400">{item.ptCausePt}</p>
                          <p className="font-medium text-emerald-700 dark:text-emerald-300">
                            <span className="font-normal text-zinc-500 dark:text-zinc-400">
                              Mais natural:{' '}
                            </span>
                            “{item.nativeAlternative}”
                          </p>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                {evaluation.extractedGaps.length > 0 && (
                  <div className="rounded-xl border border-amber-300/80 bg-amber-50/75 p-3.5 text-xs space-y-1 dark:border-amber-500/30 dark:bg-amber-500/[0.07]">
                    <p className="font-semibold text-amber-900 dark:text-amber-300">
                      Enviado para Revisão FSRS ({evaluation.extractedGaps.length}{' '}
                      {evaluation.extractedGaps.length === 1 ? 'estrutura' : 'estruturas'})
                    </p>
                    <p className="font-mono text-amber-800 dark:text-zinc-300">
                      {evaluation.extractedGaps.map((g) => g.chunk).join(' · ')}
                    </p>
                  </div>
                )}

                {interleavedCard && fsrsPreview && !ratedCard && (
                  <div className="border-t border-[#E7E5DF] pt-4 space-y-2.5 dark:border-[#232A38]">
                    <p className="text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                      Como foi usar “{interleavedCard.chunk}” aqui?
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

                <button
                  type="button"
                  onClick={() => {
                    onClearInterleavedCard();
                    void loadAiChallenge(undefined);
                  }}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-3 text-sm font-semibold text-white transition-colors hover:bg-blue-700 dark:bg-blue-500 dark:hover:bg-blue-400 dark:text-zinc-950"
                >
                  <Zap className="h-4 w-4" aria-hidden="true" />
                  <span>Gerar próximo desafio inédito com IA</span>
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
