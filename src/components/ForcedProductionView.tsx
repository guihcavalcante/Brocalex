import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Loader2,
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
        err instanceof Error ? err.message : 'Erro ao gerar desafio de produção forçada.',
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
      setMicNote('Reconhecimento de voz não disponível neste navegador. Escreva sua resposta.');
      return;
    }
    try {
      stopNativeAudio();
      const rec = createSpeechRecognition(language);
      if (!rec) {
        setMicNote('Microfone indisponível. Continue via texto.');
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
        setMicNote('Microfone bloqueado ou inativo. Digite sua resposta abaixo.');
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
        'Produza sua resposta no idioma alvo incorporando as 3 âncoras antes de analisar.',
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
        err instanceof Error ? err.message : 'Não foi possível avaliar sua produção no Gemini.',
      );
    } finally {
      setEvaluating(false);
    }
  };

  const normalizedDraft = answer.toLowerCase();
  const fsrsPreview = interleavedCard ? previewFsrsIntervals(interleavedCard) : null;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs text-zinc-400">
            Hipótese de Produção de Swain · 3 âncoras obrigatórias em contexto de pressão
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-zinc-50">
            Produção Forçada sob Contexto
          </h1>
        </div>

        <div className="flex items-center gap-2.5">
          {interleavedCard && (
            <button
              type="button"
              onClick={onClearInterleavedCard}
              className="rounded-md border border-[#27272a] bg-[#111114] px-3 py-2 text-xs text-zinc-400 hover:text-zinc-100 whitespace-nowrap shrink-0"
            >
              Sair da revisão FSRS
            </button>
          )}
          <button
            type="button"
            disabled={loading}
            onClick={() => void loadNewChallenge(interleavedCard?.chunk)}
            className="inline-flex items-center gap-2 rounded-md border border-[#27272a] bg-[#111114] px-3.5 py-2 text-xs font-medium text-zinc-200 transition-colors hover:border-zinc-600 hover:text-white disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
            <span>Novo desafio</span>
          </button>
        </div>
      </div>

      {interleavedCard && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-500/35 bg-amber-500/[0.06] px-4 py-3 text-xs">
          <div>
            <p className="font-medium text-amber-300">
              Interleaving FSRS · Âncora #1 injetada em novo problema
            </p>
            <p className="text-zinc-300">
              Reaplique <span className="font-mono text-amber-200">“{interleavedCard.chunk}”</span>{' '}
              fora do contexto original ({interleavedCard.originDomain}).
            </p>
          </div>
          <span className="font-mono tabular-nums text-amber-300">
            S = {interleavedCard.stability.toFixed(2)}d
          </span>
        </div>
      )}

      {loading && (
        <section
          aria-live="polite"
          className="flex flex-col items-center justify-center rounded-xl border border-[#27272a] bg-[#111114] px-6 py-16 text-center"
        >
          <Loader2 className="h-6 w-6 animate-spin text-blue-400" aria-hidden="true" />
          <p className="mt-3 text-sm font-medium text-zinc-200">
            Gerando cenário de negociação e 3 âncoras idiomáticas no Gemini...
          </p>
        </section>
      )}

      {!loading && loadError && (
        <section
          role="alert"
          className="rounded-xl border border-rose-500/40 bg-rose-500/[0.06] p-6 space-y-3"
        >
          <div className="flex items-center gap-2 text-sm font-medium text-rose-300">
            <AlertCircle className="h-4 w-4" aria-hidden="true" />
            <span>Erro ao gerar desafio via Gemini</span>
          </div>
          <p className="text-sm text-zinc-200">{loadError}</p>
          <button
            type="button"
            onClick={() => void loadNewChallenge(interleavedCard?.chunk)}
            className="inline-flex items-center gap-2 rounded-md border border-rose-400/40 bg-rose-500/15 px-4 py-2 text-xs font-medium text-rose-100 hover:bg-rose-500/25"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Tentar novamente</span>
          </button>
        </section>
      )}

      {!loading && challenge && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
          {/* Left: Problem + 3 Mandatory Anchors + Composer */}
          <section className="rounded-xl border border-[#27272a] bg-[#111114] p-6 lg:col-span-7 space-y-6">
            <div className="space-y-2">
              <p className="text-xs text-zinc-400">
                <span>{challenge.domain}</span>
                <span className="mx-2 text-zinc-600" aria-hidden="true">
                  ·
                </span>
                <span>{language === 'en' ? 'Responder em Inglês' : 'Responder em Espanhol'}</span>
              </p>
              <h2 className="text-xl font-semibold text-zinc-50">{challenge.problemTitlePt}</h2>
              <p className="text-sm leading-relaxed text-zinc-400">{challenge.problemBriefPt}</p>
            </div>

            {/* Interlocutor Prompt */}
            <div className="flex flex-col gap-3 rounded-lg border border-[#27272a] bg-[#09090b] p-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="space-y-1">
                <p className="text-[11px] font-medium text-zinc-500">Interlocutor nativo disse</p>
                <p className="text-sm font-medium leading-relaxed text-zinc-100">
                  “{challenge.counterpartPromptNative}”
                </p>
              </div>
              <button
                type="button"
                onClick={() => speakNativeText(challenge.counterpartPromptNative, language, 0.98)}
                aria-label="Ouvir fala do interlocutor"
                className="inline-flex items-center gap-1.5 self-start rounded-md border border-[#27272a] bg-[#111114] px-3 py-1.5 text-xs text-zinc-300 hover:border-zinc-600 hover:text-white sm:self-center whitespace-nowrap shrink-0"
              >
                <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Ouvir</span>
              </button>
            </div>

            {/* 3 Mandatory Anchors */}
            <div className="space-y-3">
              <p className="text-xs font-medium text-zinc-300">
                3 Âncoras Obrigatórias (encaixe todas na sua resposta)
              </p>
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                {challenge.anchors.slice(0, 3).map((anchor, idx) => {
                  const detected = normalizedDraft.includes(anchor.chunk.toLowerCase());
                  return (
                    <div
                      key={`${anchor.chunk}-${idx}`}
                      className={`rounded-lg border p-3 transition-colors ${
                        detected
                          ? 'border-emerald-500/50 bg-emerald-500/[0.06]'
                          : 'border-[#27272a] bg-[#09090b]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="font-mono text-xs font-semibold text-zinc-100">
                          {anchor.chunk}
                        </span>
                        {detected && (
                          <CheckCircle2
                            className="h-3.5 w-3.5 text-emerald-400 shrink-0"
                            aria-hidden="true"
                          />
                        )}
                      </div>
                      <p className="mt-1.5 text-[11px] leading-relaxed text-zinc-400">
                        {anchor.nuancePt}
                      </p>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Response Composer */}
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <label htmlFor="forced-output-input" className="text-xs font-medium text-zinc-300">
                  Sua resposta em {language === 'en' ? 'Inglês' : 'Espanhol'}
                </label>
                <button
                  type="button"
                  disabled={Boolean(evaluation)}
                  onClick={handleToggleMic}
                  className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-medium transition-colors disabled:opacity-40 whitespace-nowrap shrink-0 ${
                    isRecording
                      ? 'border-rose-500/60 bg-rose-500/15 text-rose-200'
                      : 'border-[#27272a] bg-[#09090b] text-zinc-300 hover:border-zinc-600'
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
                      <span>Responder por voz</span>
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
                    ? 'Formulate your natural response weaving in all 3 anchors...'
                    : 'Formula tu respuesta natural integrando las 3 anclas...'
                }
                className="w-full rounded-lg border border-[#27272a] bg-[#09090b] px-4 py-3 text-sm leading-relaxed text-zinc-100 placeholder:text-zinc-600 focus:border-blue-500 focus:outline-none disabled:opacity-70"
              />

              {micNote && <p className="text-xs text-amber-400">{micNote}</p>}
              {validationError && (
                <p role="alert" className="text-xs text-amber-400">
                  {validationError}
                </p>
              )}
              {evalError && (
                <p role="alert" className="text-xs text-rose-400">
                  {evalError}
                </p>
              )}

              {!evaluation && (
                <div className="flex justify-end pt-1">
                  <button
                    type="button"
                    disabled={evaluating}
                    onClick={() => void handleEvaluate()}
                    className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-blue-500 disabled:opacity-50 whitespace-nowrap shrink-0"
                  >
                    {evaluating ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                        <span>Analisando naturalidade e L1...</span>
                      </>
                    ) : (
                      <>
                        <span>Analisar produção no Gemini</span>
                        <ArrowRight className="h-4 w-4" aria-hidden="true" />
                      </>
                    )}
                  </button>
                </div>
              )}
            </div>
          </section>

          {/* Right: Structured Evaluation (Naturalness, Native Rewrite, L1 Interference) */}
          <aside className="rounded-xl border border-[#27272a] bg-[#111114] p-6 lg:col-span-5 space-y-5">
            {!evaluation ? (
              <div className="space-y-3 py-6">
                <p className="text-xs font-medium text-zinc-400">Output Hypothesis (Swain)</p>
                <h3 className="text-base font-semibold text-zinc-100">
                  Diagnóstico de Naturalidade & Interferência L1
                </h3>
                <p className="text-sm leading-relaxed text-zinc-400">
                  Ao forçar a produção ativa com restrições reais (as 3 âncoras), o cérebro expõe
                  exatamente onde o Português ainda sequestra sua sintaxe.
                </p>
                <div className="border-t border-[#27272a] pt-4 text-xs text-zinc-500 space-y-1.5">
                  <p>• Nota de Naturalidade Nativa (0 a 100%)</p>
                  <p>• Reescrita Nativa com áudio prosódico</p>
                  <p>• Mapa exato de interferência do Português</p>
                </div>
              </div>
            ) : (
              <div className="space-y-5">
                {/* Naturalness Score */}
                <div className="border-b border-[#27272a] pb-4">
                  <div className="flex items-end justify-between">
                    <div>
                      <p className="text-xs text-zinc-400">Nota de Naturalidade</p>
                      <p className="mt-1 font-mono text-3xl font-semibold tabular-nums text-zinc-50">
                        {evaluation.naturalnessScore}%
                      </p>
                    </div>
                    <span
                      className={`text-xs font-medium ${
                        evaluation.naturalnessScore >= 85
                          ? 'text-emerald-400'
                          : evaluation.naturalnessScore >= 60
                            ? 'text-amber-400'
                            : 'text-rose-400'
                      }`}
                    >
                      {evaluation.naturalnessScore >= 85
                        ? 'Fluência nativa'
                        : evaluation.naturalnessScore >= 60
                          ? 'Compreensível com traços de PT'
                          : 'Alta interferência literal'}
                    </span>
                  </div>
                  <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-zinc-800">
                    <div
                      className={`h-full transition-all duration-300 ${
                        evaluation.naturalnessScore >= 85
                          ? 'bg-emerald-500'
                          : evaluation.naturalnessScore >= 60
                            ? 'bg-amber-500'
                            : 'bg-rose-500'
                      }`}
                      style={{ width: `${Math.min(100, Math.max(0, evaluation.naturalnessScore))}%` }}
                    />
                  </div>
                  <p className="mt-3 text-xs leading-relaxed text-zinc-300">
                    {evaluation.coachDiagnosisPt}
                  </p>
                </div>

                {/* Native Rewrite */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-medium text-emerald-400">Reescrita Nativa</p>
                    <button
                      type="button"
                      onClick={() => speakNativeText(evaluation.nativeRewrite, language, 0.96)}
                      className="inline-flex items-center gap-1 text-xs text-zinc-400 hover:text-zinc-100"
                    >
                      <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Ouvir</span>
                    </button>
                  </div>
                  <p className="rounded-lg border border-emerald-500/25 bg-emerald-500/[0.05] p-3.5 text-sm leading-relaxed text-emerald-100">
                    “{evaluation.nativeRewrite}”
                  </p>
                </div>

                {/* Anchors Verification */}
                <div className="space-y-2 border-t border-[#27272a] pt-4">
                  <p className="text-xs font-medium text-zinc-300">Uso das 3 Âncoras</p>
                  <ul className="space-y-2">
                    {evaluation.anchorsEvaluation.map((anc, idx) => (
                      <li key={`${anc.chunk}-${idx}`} className="flex items-start gap-2 text-xs">
                        {anc.usedProperly ? (
                          <CheckCircle2
                            className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400"
                            aria-hidden="true"
                          />
                        ) : (
                          <XCircle
                            className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-400"
                            aria-hidden="true"
                          />
                        )}
                        <div>
                          <span className="font-mono font-medium text-zinc-100">{anc.chunk}</span>
                          <span className="mx-1.5 text-zinc-600">·</span>
                          <span className="text-zinc-400">{anc.notePt}</span>
                        </div>
                      </li>
                    ))}
                  </ul>
                </div>

                {/* L1 Portuguese Interference Analysis */}
                <div className="space-y-2.5 border-t border-[#27272a] pt-4">
                  <p className="text-xs font-medium text-amber-300">
                    Análise de Interferência do Português (L1)
                  </p>
                  {evaluation.l1InterferenceAnalysis.length === 0 ? (
                    <p className="text-xs text-emerald-300">
                      Nenhuma transferência artificial do português detectada nesta produção.
                    </p>
                  ) : (
                    <ul className="space-y-3">
                      {evaluation.l1InterferenceAnalysis.map((item, idx) => (
                        <li
                          key={`${item.userFragment}-${idx}`}
                          className="border-b border-[#27272a] pb-2.5 last:border-0 last:pb-0 text-xs space-y-1"
                        >
                          <p className="text-rose-300">
                            <span className="text-zinc-500">Produzido: </span>“{item.userFragment}”
                          </p>
                          <p className="text-zinc-400">{item.ptCausePt}</p>
                          <p className="text-emerald-300">
                            <span className="text-zinc-500">Nativo: </span>“{item.nativeAlternative}”
                          </p>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                {evaluation.extractedGaps.length > 0 && (
                  <div className="rounded-lg border border-amber-500/30 bg-amber-500/[0.06] p-3.5 text-xs space-y-1">
                    <p className="font-medium text-amber-300">
                      {evaluation.extractedGaps.length} estrutura(s) enviada(s) à Fila Crítica FSRS
                    </p>
                    <p className="text-zinc-300">
                      {evaluation.extractedGaps.map((g) => g.chunk).join(' · ')}
                    </p>
                  </div>
                )}

                {interleavedCard && fsrsPreview && !ratedCard && (
                  <div className="border-t border-[#27272a] pt-4 space-y-2.5">
                    <p className="text-xs font-medium text-zinc-300">
                      Recalibrar FSRS para “{interleavedCard.chunk}”
                    </p>
                    <div className="grid grid-cols-4 gap-2">
                      {(
                        [
                          { r: 1 as const, label: 'Esqueci', cls: 'text-rose-300 border-rose-500/35' },
                          { r: 2 as const, label: 'Difícil', cls: 'text-amber-300 border-amber-500/35' },
                          { r: 3 as const, label: 'Bom', cls: 'text-emerald-300 border-emerald-500/35' },
                          { r: 4 as const, label: 'Fácil', cls: 'text-blue-300 border-blue-500/35' },
                        ]
                      ).map((opt) => (
                        <button
                          key={opt.r}
                          type="button"
                          onClick={() => {
                            onRateInterleavedCard(interleavedCard.id, opt.r);
                            setRatedCard(true);
                          }}
                          className={`rounded-md border bg-[#09090b] p-2 text-left transition-colors hover:bg-zinc-900 ${opt.cls}`}
                        >
                          <span className="block text-xs font-medium">{opt.label}</span>
                          <span className="mt-0.5 block font-mono text-[10px] tabular-nums text-zinc-400">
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
                  className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-zinc-100 px-4 py-2.5 text-sm font-semibold text-zinc-950 transition-colors hover:bg-white"
                >
                  <span>Próximo desafio de produção</span>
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
