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
  RefreshCw,
  Volume2,
  XCircle,
} from 'lucide-react';
import { previewFsrsIntervals } from '../engine/fsrs';
import type {
  FsrsGapCard,
  FsrsRating,
  LanguageCode,
  ProductionChallenge,
  ProductionEvaluation,
  ProficiencyLevel,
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
  interleavedCard,
  recentDomains,
  onClearInterleavedCard,
  onProductionEvaluated,
  onRateInterleavedCard,
}: ForcedProductionViewProps) {
  const [challenge, setChallenge] = useState<ProductionChallenge | null>(null);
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

  const loadNewChallenge = async (targetChunk?: string) => {
    stopNativeAudio();
    recognitionRef.current?.abort();
    setLoading(true);
    setLoadError('');
    setEvaluation(null);
    setEvalError('');
    setAnswer('');
    setValidationError('');
    setRatedCard(false);
    setMicNote('');

    try {
      const next = await fetchOutputChallenge({
        language,
        level,
        targetChunk,
        previousDomains: recentDomains,
      });
      setChallenge(next);
    } catch (err) {
      setLoadError(
        err instanceof Error ? err.message : 'Erro ao gerar desafio de produção.',
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadNewChallenge(interleavedCard?.chunk);
    return () => {
      stopNativeAudio();
      recognitionRef.current?.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [language, level, interleavedCard?.id]);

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
            Fala & Escrita · Produção ativa com 3 expressões obrigatórias
          </p>
          <h1 className="mt-1 text-2xl sm:text-3xl font-bold tracking-tight text-slate-950 dark:text-white">
            Responda como um nativo em situações reais
          </h1>
        </div>

        <div className="flex items-center gap-2.5">
          {interleavedCard && (
            <button
              type="button"
              onClick={onClearInterleavedCard}
              className="rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-600 transition-colors hover:border-slate-300 hover:text-slate-900 dark:border-[#232B3B] dark:bg-[#121620] dark:text-slate-300 dark:hover:border-slate-600 dark:hover:text-white whitespace-nowrap shrink-0"
            >
              Sair da revisão
            </button>
          )}
          <button
            type="button"
            disabled={loading}
            onClick={() => void loadNewChallenge(interleavedCard?.chunk)}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 shadow-xs transition-colors hover:border-slate-300 hover:text-slate-950 disabled:opacity-50 dark:border-[#232B3B] dark:bg-[#121620] dark:text-slate-200 dark:hover:border-slate-600 dark:hover:text-white whitespace-nowrap shrink-0"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            <span>Novo desafio</span>
          </button>
        </div>
      </div>

      {/* Clear 3-Step Guided Progress Bar */}
      <ol
        aria-label="Etapas do treino de produção"
        className="grid grid-cols-1 gap-2 sm:grid-cols-3 rounded-xl border border-slate-200/90 bg-white p-2 shadow-[0_1px_2px_rgba(15,23,42,0.03)] dark:border-[#1E2534] dark:bg-[#121620]"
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
                    ? 'text-slate-700 dark:text-slate-300'
                    : 'text-slate-400 dark:text-slate-500'
              }`}
            >
              <span
                className={`inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full font-mono text-[11px] font-semibold ${
                  isDone
                    ? 'bg-emerald-600 text-white dark:bg-emerald-500 dark:text-slate-950'
                    : isCurrent
                      ? 'bg-blue-600 text-white dark:bg-blue-500 dark:text-slate-950'
                      : 'border border-slate-200 bg-slate-50 text-slate-400 dark:border-[#252E40] dark:bg-[#0D1119] dark:text-slate-500'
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
            <p className="text-amber-800/90 dark:text-slate-300">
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
          className="flex flex-col items-center justify-center rounded-2xl border border-slate-200/90 bg-white px-6 py-20 text-center shadow-[0_1px_2px_rgba(15,23,42,0.03)] dark:border-[#1E2534] dark:bg-[#121620]"
        >
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-blue-50 text-blue-600 dark:bg-blue-500/15 dark:text-blue-400">
            <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
          </div>
          <p className="mt-4 font-display text-base font-semibold text-slate-900 dark:text-slate-100">
            Criando uma conversa real e 3 expressões naturais...
          </p>
          <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
            Calibrando o desafio para destravar sua fluência sem tradução literal.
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
            <span>Não foi possível gerar o desafio agora</span>
          </div>
          <p className="text-sm leading-relaxed text-rose-900/90 dark:text-slate-200">
            {loadError}
          </p>
          <button
            type="button"
            onClick={() => void loadNewChallenge(interleavedCard?.chunk)}
            className="inline-flex items-center gap-2 rounded-lg bg-rose-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-rose-700 dark:bg-rose-500 dark:hover:bg-rose-400 dark:text-slate-950"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Tentar novamente</span>
          </button>
        </section>
      )}

      {!loading && challenge && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
          {/* Left: Problem + Interlocutor + 3 Mandatory Anchors + Composer */}
          <section className="rounded-2xl border border-slate-200/90 bg-white p-6 sm:p-7 shadow-[0_1px_3px_rgba(15,23,42,0.04)] dark:border-[#1E2534] dark:bg-[#121620] lg:col-span-7 space-y-6">
            <div className="space-y-2">
              <p className="text-xs text-slate-500 dark:text-slate-400">
                <span className="font-medium text-slate-700 dark:text-slate-300">
                  {challenge.domain}
                </span>
                <span className="mx-2 text-slate-300 dark:text-slate-600" aria-hidden="true">
                  ·
                </span>
                <span className="font-medium text-blue-600 dark:text-blue-400">
                  {language === 'en' ? 'Responda em Inglês' : 'Responda em Espanhol'}
                </span>
              </p>
              <h2 className="text-xl sm:text-2xl font-bold text-slate-950 dark:text-white">
                {challenge.problemTitlePt}
              </h2>
              <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                {challenge.problemBriefPt}
              </p>
            </div>

            {/* Human Interlocutor Dialogue Card */}
            <div className="flex flex-col gap-3 rounded-xl border border-slate-200/90 bg-[#F4F7FB] p-4 sm:flex-row sm:items-center sm:justify-between dark:border-[#222B3B] dark:bg-[#0D1119]">
              <div className="space-y-1">
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  A outra pessoa disse para você:
                </p>
                <p className="text-sm font-medium leading-relaxed text-slate-900 dark:text-slate-100">
                  “{challenge.counterpartPromptNative}”
                </p>
              </div>
              <button
                type="button"
                onClick={() => speakNativeText(challenge.counterpartPromptNative, language, 0.98)}
                aria-label="Ouvir fala do interlocutor"
                className="inline-flex items-center gap-1.5 self-start rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 shadow-xs transition-colors hover:border-blue-400 hover:text-blue-700 sm:self-center dark:border-[#232B3B] dark:bg-[#121620] dark:text-slate-200 dark:hover:border-blue-400/60 dark:hover:text-blue-300 whitespace-nowrap shrink-0"
              >
                <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Ouvir</span>
              </button>
            </div>

            {/* 3 Mandatory Anchors with Live Completion Tracking */}
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                  Encaixe estas 3 expressões na sua resposta
                </p>
                <span className="font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
                  {usedAnchorsCount} de {anchors.length} usadas
                </span>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                {anchors.map((anchor, idx) => {
                  const detected = normalizedDraft.includes(anchor.chunk.toLowerCase());
                  return (
                    <div
                      key={`${anchor.chunk}-${idx}`}
                      className={`rounded-xl border p-3.5 transition-colors ${
                        detected
                          ? 'border-emerald-300 bg-emerald-50/75 dark:border-emerald-500/45 dark:bg-emerald-500/[0.08]'
                          : 'border-slate-200 bg-[#F9FAFC] dark:border-[#222B3B] dark:bg-[#0D1119]'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span className="font-mono text-xs font-semibold text-slate-950 dark:text-slate-100">
                          {anchor.chunk}
                        </span>
                        {detected ? (
                          <CheckCircle2
                            className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0"
                            aria-hidden="true"
                          />
                        ) : (
                          <span className="text-[10px] font-medium text-slate-400 dark:text-slate-500 shrink-0">
                            Falta
                          </span>
                        )}
                      </div>
                      <p className="mt-1.5 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                        {anchor.nuancePt}
                      </p>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Response Composer */}
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label
                  htmlFor="forced-output-input"
                  className="text-sm font-medium text-slate-800 dark:text-slate-200"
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
                      : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 dark:border-[#232B3B] dark:bg-[#0D1119] dark:text-slate-300 dark:hover:border-slate-600'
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
                    ? 'Escreva ou fale sua resposta natural em Inglês usando as 3 expressões acima...'
                    : 'Escreva ou fale sua resposta natural em Espanhol usando as 3 expressões acima...'
                }
                className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3.5 text-sm leading-relaxed text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/15 disabled:opacity-70 dark:border-[#232B3B] dark:bg-[#0D1119] dark:text-slate-100 dark:placeholder:text-slate-500"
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
                    className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-blue-700 disabled:opacity-50 dark:bg-blue-500 dark:hover:bg-blue-400 dark:text-slate-950 whitespace-nowrap shrink-0"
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
          <aside className="rounded-2xl border border-slate-200/90 bg-white p-6 sm:p-7 shadow-[0_1px_3px_rgba(15,23,42,0.04)] dark:border-[#1E2534] dark:bg-[#121620] lg:col-span-5 space-y-5">
            {!evaluation ? (
              <div className="space-y-4 py-2">
                <div className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-blue-600 dark:bg-blue-500/15 dark:text-blue-400">
                  <MessageSquare className="h-5 w-5" aria-hidden="true" />
                </div>
                <div className="space-y-1.5">
                  <h3 className="text-lg font-bold text-slate-950 dark:text-white">
                    O que você vai receber ao enviar
                  </h3>
                  <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                    Forçar sua própria resposta usando expressões reais revela exatamente onde você
                    ainda está traduzindo do Português palavra por palavra.
                  </p>
                </div>

                <div className="space-y-2.5 border-t border-slate-200/80 pt-4 text-xs leading-relaxed text-slate-600 dark:border-[#1E2534] dark:text-slate-300">
                  <p>
                    <strong className="font-semibold text-slate-900 dark:text-white">
                      Nota de Naturalidade (0 a 100%):
                    </strong>{' '}
                    o quanto sua frase soa como um falante nativo real.
                  </p>
                  <p>
                    <strong className="font-semibold text-slate-900 dark:text-white">
                      Reescrita Nativa com áudio:
                    </strong>{' '}
                    a forma mais fluida de dizer exatamente a sua ideia.
                  </p>
                  <p>
                    <strong className="font-semibold text-slate-900 dark:text-white">
                      Mapa de interferência do Português:
                    </strong>{' '}
                    aponta vícios sutis de tradução para corrigir de vez.
                  </p>
                </div>
              </div>
            ) : (
              <div className="space-y-5">
                {/* Naturalness Score */}
                <div className="border-b border-slate-200/80 pb-4 dark:border-[#1E2534]">
                  <div className="flex items-end justify-between gap-3">
                    <div>
                      <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                        Nota de Naturalidade
                      </p>
                      <p className="mt-1 font-mono text-3xl font-bold tabular-nums text-slate-950 dark:text-white">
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
                  <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-[#1E2534]">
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
                  <p className="mt-3 text-xs leading-relaxed text-slate-700 dark:text-slate-300">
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
                      className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-blue-600 dark:text-slate-400 dark:hover:text-blue-300"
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
                <div className="space-y-2.5 border-t border-slate-200/80 pt-4 dark:border-[#1E2534]">
                  <p className="text-xs font-semibold text-slate-800 dark:text-slate-200">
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
                          <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                            {anc.chunk}
                          </span>
                          <span className="mx-1.5 text-slate-300 dark:text-slate-600">·</span>
                          <span className="text-slate-600 dark:text-slate-400">{anc.notePt}</span>
                        </div>
                      </li>
                    ))}
                  </ul>
                </div>

                {/* L1 Portuguese Interference Analysis */}
                <div className="space-y-2.5 border-t border-slate-200/80 pt-4 dark:border-[#1E2534]">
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
                          className="border-b border-slate-100 pb-3 last:border-0 last:pb-0 text-xs space-y-1 dark:border-[#1E2534]"
                        >
                          <p className="text-rose-700 dark:text-rose-300">
                            <span className="text-slate-500 dark:text-slate-400">Você disse: </span>“
                            {item.userFragment}”
                          </p>
                          <p className="text-slate-600 dark:text-slate-400">{item.ptCausePt}</p>
                          <p className="font-medium text-emerald-700 dark:text-emerald-300">
                            <span className="font-normal text-slate-500 dark:text-slate-400">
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
                    <p className="font-mono text-amber-800 dark:text-slate-300">
                      {evaluation.extractedGaps.map((g) => g.chunk).join(' · ')}
                    </p>
                  </div>
                )}

                {interleavedCard && fsrsPreview && !ratedCard && (
                  <div className="border-t border-slate-200/80 pt-4 space-y-2.5 dark:border-[#1E2534]">
                    <p className="text-xs font-semibold text-slate-800 dark:text-slate-200">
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
                          className={`rounded-lg border bg-white p-2 text-left transition-colors dark:bg-[#0D1119] ${opt.cls}`}
                        >
                          <span className="block text-xs font-semibold">{opt.label}</span>
                          <span className="mt-0.5 block font-mono text-[10px] tabular-nums text-slate-500 dark:text-slate-400">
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
                    void loadNewChallenge(undefined);
                  }}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-3 text-sm font-semibold text-white transition-colors hover:bg-blue-700 dark:bg-blue-500 dark:hover:bg-blue-400 dark:text-slate-950"
                >
                  <span>Próximo desafio de fala e escrita</span>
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
