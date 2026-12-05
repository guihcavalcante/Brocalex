import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  EyeOff,
  Loader2,
  Mic,
  MicOff,
  RefreshCw,
  Volume2,
} from 'lucide-react';
import { computeAuditoryTokenDiff } from '../engine/auditoryDiff';
import { previewFsrsIntervals } from '../engine/fsrs';
import type {
  AuditoryEvaluation,
  AuditoryScenario,
  FsrsGapCard,
  FsrsRating,
  LanguageCode,
  ProficiencyLevel,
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

const SPEEDS: Array<0.8 | 1.0 | 1.2> = [0.8, 1.0, 1.2];

export function AuditoryDecodingView({
  language,
  level,
  interleavedCard,
  recentDomains,
  onClearInterleavedCard,
  onSessionEvaluated,
  onRateInterleavedCard,
}: AuditoryDecodingViewProps) {
  const [scenario, setScenario] = useState<AuditoryScenario | null>(null);
  const [loadingScenario, setLoadingScenario] = useState(false);
  const [scenarioError, setScenarioError] = useState('');

  const [speed, setSpeed] = useState<0.8 | 1.0 | 1.2>(1.0);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [listenCount, setListenCount] = useState(0);
  const [firstListenAt, setFirstListenAt] = useState<number | null>(null);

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

  const loadNewScenario = async (targetChunk?: string) => {
    stopNativeAudio();
    recognitionRef.current?.abort();
    setLoadingScenario(true);
    setScenarioError('');
    setEvaluation(null);
    setEvalError('');
    setUserInput('');
    setValidationError('');
    setListenCount(0);
    setFirstListenAt(null);
    setRatedCard(false);
    setMicNote('');

    try {
      const next = await fetchAuditoryScenario({
        language,
        level,
        targetChunk,
        previousDomains: recentDomains,
      });
      setScenario(next);
    } catch (err) {
      setScenarioError(
        err instanceof Error ? err.message : 'Não foi possível gerar o cenário auditivo.',
      );
    } finally {
      setLoadingScenario(false);
    }
  };

  useEffect(() => {
    void loadNewScenario(interleavedCard?.chunk);
    return () => {
      stopNativeAudio();
      recognitionRef.current?.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [language, level, interleavedCard?.id]);

  const handlePlayAudio = (overrideSpeed?: 0.8 | 1.0 | 1.2) => {
    if (!scenario) return;
    const rate = overrideSpeed ?? speed;
    if (!firstListenAt) setFirstListenAt(Date.now());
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
      setMicNote('Reconhecimento de voz indisponível neste navegador. Digite o que você entendeu.');
      return;
    }
    try {
      stopNativeAudio();
      const rec = createSpeechRecognition(language);
      if (!rec) {
        setMicNote('Não foi possível acessar o microfone. Continue via texto.');
        return;
      }
      recognitionRef.current = rec;
      setIsRecording(true);
      rec.onresult = (e) => {
        const last = e.results[e.results.length - 1];
        const spoken = last?.[0]?.transcript ?? '';
        if (spoken) {
          setUserInput(spoken);
          setValidationError('');
        }
      };
      rec.onerror = () => {
        setIsRecording(false);
        setMicNote('Microfone bloqueado ou sem áudio detectado. Digite sua decodificação.');
      };
      rec.onend = () => setIsRecording(false);
      rec.start();
    } catch {
      setIsRecording(false);
      setMicNote('Microfone indisponível neste ambiente. Digite sua decodificação.');
    }
  };

  const handleSubmitDecoding = async () => {
    if (!scenario || evaluating) return;
    if (!userInput.trim()) {
      setValidationError(
        'Escreva ou fale o que você decodificou antes de revelar a transcrição.',
      );
      return;
    }

    setValidationError('');
    setEvalError('');
    setEvaluating(true);

    const latencySec = firstListenAt
      ? Math.max(1, Math.round(((Date.now() - firstListenAt) / 1000) * 10) / 10)
      : 10;

    try {
      const result = await evaluateAuditoryAttempt({
        language,
        level,
        nativeTranscript: scenario.nativeTranscript,
        userResponse: userInput.trim(),
      });
      setEvaluation(result);
      const tokenDiff = computeAuditoryTokenDiff(scenario.nativeTranscript, userInput);
      onSessionEvaluated({
        scenario,
        evaluation: result,
        userResponse: userInput.trim(),
        playbackSpeed: speed,
        listenCount: Math.max(1, listenCount),
        latencySec,
        decodedWordRatio: tokenDiff.decodedRatio,
      });
    } catch (err) {
      setEvalError(
        err instanceof Error ? err.message : 'Falha ao avaliar sua decodificação no Gemini.',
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

  return (
    <div className="space-y-6">
      {/* Section Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs text-zinc-400">
            Córtex Auditivo · Transcrição 100% oculta até sua tentativa
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-zinc-50">
            Decodificação Auditiva Pura
          </h1>
        </div>

        <div className="flex items-center gap-2.5">
          {interleavedCard && (
            <button
              type="button"
              onClick={() => {
                onClearInterleavedCard();
              }}
              className="rounded-md border border-[#27272a] bg-[#111114] px-3 py-2 text-xs text-zinc-400 transition-colors hover:text-zinc-100 whitespace-nowrap shrink-0"
            >
              Sair da revisão FSRS
            </button>
          )}
          <button
            type="button"
            disabled={loadingScenario}
            onClick={() => void loadNewScenario(interleavedCard?.chunk)}
            className="inline-flex items-center gap-2 rounded-md border border-[#27272a] bg-[#111114] px-3.5 py-2 text-xs font-medium text-zinc-200 transition-colors hover:border-zinc-600 hover:text-white disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${loadingScenario ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            <span>Gerar nova situação</span>
          </button>
        </div>
      </div>

      {/* Interleaving Banner when targeting an extracted FSRS gap */}
      {interleavedCard && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-500/35 bg-amber-500/[0.06] px-4 py-3 text-xs">
          <div className="space-y-0.5">
            <p className="font-medium text-amber-300">
              Modo Interleaving FSRS Ativo · Novo contexto para estrutura crítica
            </p>
            <p className="text-zinc-300">
              Alvo oculto no áudio:{' '}
              <span className="font-mono text-amber-200">“{interleavedCard.chunk}”</span> ·
              Contexto original: {interleavedCard.originDomain}
            </p>
          </div>
          <span className="font-mono tabular-nums text-amber-300">
            S = {interleavedCard.stability.toFixed(2)}d · D = {interleavedCard.difficulty.toFixed(1)}
          </span>
        </div>
      )}

      {/* Loading State */}
      {loadingScenario && (
        <section
          aria-live="polite"
          className="flex flex-col items-center justify-center rounded-xl border border-[#27272a] bg-[#111114] px-6 py-16 text-center"
        >
          <Loader2 className="h-6 w-6 animate-spin text-blue-400" aria-hidden="true" />
          <p className="mt-3 text-sm font-medium text-zinc-200">
            Sintetizando micro-situação tensa inédita no Gemini...
          </p>
          <p className="mt-1 text-xs text-zinc-500">
            Calibrando prosódia, vocabulário idiomático e contexto de alta pressão
          </p>
        </section>
      )}

      {/* API Error State */}
      {!loadingScenario && scenarioError && (
        <section
          role="alert"
          className="rounded-xl border border-rose-500/40 bg-rose-500/[0.06] p-6 space-y-3"
        >
          <div className="flex items-center gap-2 text-sm font-medium text-rose-300">
            <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Erro na geração dinâmica via Gemini</span>
          </div>
          <p className="text-sm text-zinc-200">{scenarioError}</p>
          <button
            type="button"
            onClick={() => void loadNewScenario(interleavedCard?.chunk)}
            className="inline-flex items-center gap-2 rounded-md border border-rose-400/40 bg-rose-500/15 px-4 py-2 text-xs font-medium text-rose-100 hover:bg-rose-500/25"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Tentar novamente</span>
          </button>
        </section>
      )}

      {/* Active Auditory Scenario */}
      {!loadingScenario && scenario && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
          {/* Left Stage: Audio Controls & Blind Decoding Input */}
          <section className="rounded-xl border border-[#27272a] bg-[#111114] p-6 lg:col-span-7 space-y-6">
            <div className="space-y-2">
              <p className="text-xs text-zinc-400">
                <span>{scenario.domain}</span>
                <span className="mx-2 text-zinc-600" aria-hidden="true">
                  ·
                </span>
                <span>Interlocutor: {scenario.speakerRolePt}</span>
                <span className="mx-2 text-zinc-600" aria-hidden="true">
                  ·
                </span>
                <span className="font-mono text-zinc-300 uppercase">{scenario.language}</span>
              </p>
              <h2 className="text-xl font-semibold text-zinc-50">{scenario.situationTitlePt}</h2>
              <p className="text-sm leading-relaxed text-zinc-400">{scenario.settingBriefPt}</p>
            </div>

            {/* Audio Console — Zero Transcript Shown */}
            <div className="rounded-lg border border-[#27272a] bg-[#09090b] p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2 text-xs text-zinc-400">
                  <EyeOff className="h-3.5 w-3.5 text-zinc-500" aria-hidden="true" />
                  <span>
                    {evaluation
                      ? 'Transcrição desbloqueada após tentativa'
                      : 'Transcrição bloqueada — decodifique apenas pelo som'}
                  </span>
                </div>
                <span className="font-mono text-xs tabular-nums text-zinc-500">
                  Reproduções: {listenCount}
                </span>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => handlePlayAudio()}
                  className="inline-flex items-center gap-2 rounded-lg bg-zinc-100 px-4 py-2.5 text-sm font-semibold text-zinc-950 transition-colors hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 whitespace-nowrap shrink-0"
                >
                  <Volume2
                    className={`h-4 w-4 ${isSpeaking ? 'text-blue-600' : 'text-zinc-900'}`}
                    aria-hidden="true"
                  />
                  <span>
                    {isSpeaking
                      ? 'Reproduzindo áudio nativo...'
                      : listenCount > 0
                        ? 'Ouvir novamente'
                        : 'Reproduzir áudio nativo'}
                  </span>
                </button>

                <div
                  className="inline-flex items-center rounded-lg border border-[#27272a] bg-[#111114] p-1"
                  role="group"
                  aria-label="Velocidade da reprodução auditiva"
                >
                  {SPEEDS.map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => {
                        setSpeed(s);
                        if (listenCount > 0) handlePlayAudio(s);
                      }}
                      className={`rounded-md px-2.5 py-1 font-mono text-xs tabular-nums transition-colors ${
                        speed === s
                          ? 'bg-zinc-800 text-zinc-50 font-medium'
                          : 'text-zinc-500 hover:text-zinc-200'
                      }`}
                    >
                      {s.toFixed(1)}x
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* User Decoding Input */}
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="auditory-decode-input"
                  className="text-xs font-medium text-zinc-300"
                >
                  Escreva ou fale exatamente o que você captou (no idioma original ou em Português)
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
                      <span>Parar voz</span>
                    </>
                  ) : (
                    <>
                      <Mic className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Falar resposta</span>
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
                placeholder="Digite os fatos, números, intenções ou transcreva o que ouviu..."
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
                    onClick={() => void handleSubmitDecoding()}
                    className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-blue-500 disabled:opacity-50 whitespace-nowrap shrink-0"
                  >
                    {evaluating ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                        <span>Analisando decodificação...</span>
                      </>
                    ) : (
                      <>
                        <span>Submeter e revelar transcrição</span>
                        <ArrowRight className="h-4 w-4" aria-hidden="true" />
                      </>
                    )}
                  </button>
                </div>
              )}
            </div>
          </section>

          {/* Right Stage: Revealed Auditory Diagnosis */}
          <aside className="rounded-xl border border-[#27272a] bg-[#111114] p-6 lg:col-span-5 space-y-5">
            {!evaluation ? (
              <div className="space-y-3 py-6">
                <p className="text-xs font-medium text-zinc-400">Protocolo Neuro-Auditivo</p>
                <h3 className="text-base font-semibold text-zinc-100">
                  Por que o texto está oculto?
                </h3>
                <p className="text-sm leading-relaxed text-zinc-400">
                  Ler enquanto ouve faz o córtex visual dominar o processamento e mascara suas
                  lacunas fonéticas reais. Ouça em 1.0x ou 1.2x, registre o que captou e só então
                  revele onde exatamente o sinal falhou.
                </p>
                <div className="border-t border-[#27272a] pt-4 text-xs text-zinc-500 space-y-1.5">
                  <p>1. Reproduza o áudio sem apoio visual.</p>
                  <p>2. Anote ou fale tudo que conseguiu decodificar.</p>
                  <p>3. O sistema destaca pontos cegos fonéticos e alimenta o FSRS.</p>
                </div>
              </div>
            ) : (
              <div className="space-y-5">
                {/* Comprehension Score Header */}
                <div className="flex items-start justify-between gap-4 border-b border-[#27272a] pb-4">
                  <div>
                    <p className="text-xs text-zinc-400">Precisão de Decodificação</p>
                    <p className="mt-1 font-mono text-3xl font-semibold tabular-nums text-zinc-50">
                      {evaluation.comprehensionScore}%
                    </p>
                  </div>
                  <div className="text-right text-xs">
                    <span
                      className={`font-medium ${
                        evaluation.comprehensionScore >= 80
                          ? 'text-emerald-400'
                          : evaluation.comprehensionScore >= 55
                            ? 'text-amber-400'
                            : 'text-rose-400'
                      }`}
                    >
                      {evaluation.comprehensionScore >= 80
                        ? 'Decodificação sólida'
                        : evaluation.comprehensionScore >= 55
                          ? 'Lacunas parciais'
                          : 'Ponto cego auditivo'}
                    </span>
                    <p className="mt-1 font-mono tabular-nums text-zinc-500">
                      Velocidade: {speed.toFixed(1)}x
                    </p>
                  </div>
                </div>

                {/* Revealed Transcript with Word-Level Diff */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs text-zinc-400">
                    <span className="font-medium text-zinc-300">Transcrição Revelada</span>
                    <span>Verde: captado · Vermelho: não decodificado</span>
                  </div>
                  <p className="rounded-lg border border-[#27272a] bg-[#09090b] p-4 text-sm leading-relaxed">
                    {wordDiff
                      ? wordDiff.tokens.map((tok, i) => (
                          <span key={`${tok.word}-${i}`}>
                            <span
                              className={
                                tok.decoded
                                  ? 'text-emerald-300'
                                  : 'text-rose-300 underline decoration-rose-500/70 underline-offset-4'
                              }
                            >
                              {tok.word}
                            </span>{' '}
                          </span>
                        ))
                      : scenario.nativeTranscript}
                  </p>
                </div>

                {/* Diagnostic Summary */}
                <p className="text-sm leading-relaxed text-zinc-300">
                  {evaluation.summaryFeedbackPt}
                </p>

                {/* Missed Segments */}
                {evaluation.missedSegments.length > 0 && (
                  <div className="space-y-2.5 border-t border-[#27272a] pt-4">
                    <p className="text-xs font-medium text-rose-300">
                      Sons e segmentos não decodificados
                    </p>
                    <ul className="space-y-2.5">
                      {evaluation.missedSegments.map((seg, i) => (
                        <li
                          key={`${seg.segment}-${i}`}
                          className="border-b border-[#27272a] pb-2.5 last:border-0 last:pb-0 text-xs"
                        >
                          <p className="font-mono font-medium text-zinc-100">“{seg.segment}”</p>
                          <p className="mt-0.5 text-zinc-400">{seg.reasonPt}</p>
                          <p className="mt-0.5 text-blue-300">{seg.phoneticTipPt}</p>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {/* Auto-Extracted FSRS Notification */}
                {evaluation.extractedGaps.length > 0 && (
                  <div className="rounded-lg border border-amber-500/30 bg-amber-500/[0.06] p-3.5 text-xs space-y-1">
                    <p className="font-medium text-amber-300">
                      {evaluation.extractedGaps.length} lacuna(s) enviada(s) automaticamente à Fila
                      Crítica FSRS
                    </p>
                    <p className="text-zinc-300">
                      {evaluation.extractedGaps.map((g) => g.chunk).join(' · ')}
                    </p>
                  </div>
                )}

                {/* FSRS Rating if this was an Interleaved Review */}
                {interleavedCard && fsrsPreview && !ratedCard && (
                  <div className="border-t border-[#27272a] pt-4 space-y-2.5">
                    <p className="text-xs font-medium text-zinc-300">
                      Atualizar estabilidade FSRS de “{interleavedCard.chunk}”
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

                {ratedCard && (
                  <div className="flex items-center gap-2 text-xs text-emerald-400">
                    <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                    <span>Intervalo FSRS atualizado com sucesso.</span>
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => {
                    onClearInterleavedCard();
                    void loadNewScenario(undefined);
                  }}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-zinc-100 px-4 py-2.5 text-sm font-semibold text-zinc-950 transition-colors hover:bg-white"
                >
                  <span>Próxima simulação auditiva</span>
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
