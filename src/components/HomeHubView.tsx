import { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Check,
  Clock,
  Headphones,
  MessageSquare,
  RotateCcw,
  Volume2,
  Zap,
} from 'lucide-react';
import heroStudioImg from '../assets/images/studio_hero_immersion_1797804596264.jpg';
import listeningStudioImg from '../assets/images/scene_listening_studio_1797804596512.jpg';
import speakingStudioImg from '../assets/images/scene_speaking_dialogue_1797804596088.jpg';
import { STUDY_TOPICS, getWarmupChunks } from '../data/starterScenarios';
import { computeCognitiveDiagnostics, getSortedFsrsQueue } from '../engine/fsrs';
import type {
  FsrsGapCard,
  LanguageCode,
  NeuralAppState,
  StudyTopicId,
} from '../types/neural';
import { speakNativeText } from '../utils/speech';

interface HomeHubViewProps {
  state: NeuralAppState;
  selectedTopic: StudyTopicId;
  onSelectTopic: (topic: StudyTopicId) => void;
  onStartAuditory: (options?: { generateWithAi?: boolean; card?: FsrsGapCard }) => void;
  onStartProduction: (options?: { generateWithAi?: boolean; card?: FsrsGapCard }) => void;
  onOpenFsrs: () => void;
  onOpenProgress: () => void;
}

export function HomeHubView({
  state,
  selectedTopic,
  onSelectTopic,
  onStartAuditory,
  onStartProduction,
  onOpenFsrs,
  onOpenProgress,
}: HomeHubViewProps) {
  const diagnostics = useMemo(() => computeCognitiveDiagnostics(state), [state]);
  const sortedQueue = useMemo(
    () => getSortedFsrsQueue(state.fsrsQueue, state.language),
    [state.fsrsQueue, state.language],
  );
  const nextDueEntry = sortedQueue.find((item) => item.isDue) ?? sortedQueue[0] ?? null;

  // Interactive 15-second Audio Warm-Up state (zero API wait!)
  const warmupList = useMemo(() => getWarmupChunks(state.language), [state.language]);
  const [warmupIdx, setWarmupIdx] = useState(0);
  const [revealedWarmup, setRevealedWarmup] = useState(false);
  const [warmupDoneCount, setWarmupDoneCount] = useState(0);
  const [isSpeakingWarmup, setIsSpeakingWarmup] = useState(false);

  useEffect(() => {
    setWarmupIdx(0);
    setRevealedWarmup(false);
  }, [state.language]);

  const currentWarmup = warmupList[warmupIdx % warmupList.length];

  const handlePlayWarmup = () => {
    if (!currentWarmup) return;
    speakNativeText(
      currentWarmup.exampleNative,
      state.language,
      0.95,
      () => setIsSpeakingWarmup(true),
      () => setIsSpeakingWarmup(false),
    );
  };

  const handleNextWarmup = (remembered: boolean) => {
    if (remembered) {
      setWarmupDoneCount((c) => c + 1);
    }
    setRevealedWarmup(false);
    setWarmupIdx((i) => (i + 1) % warmupList.length);
  };

  const langLabel: Record<LanguageCode, string> = {
    en: 'Inglês',
    es: 'Espanhol',
  };

  return (
    <div className="space-y-8 sm:space-y-10">
      {/* Hero Split — Warm Editorial Welcome + Full-Height Studio Artwork */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-stretch">
        {/* Left: Calm Focus, Topic Selection & Instant Launch */}
        <div className="flex flex-col justify-between rounded-2xl border border-[#E7E5DF] bg-white p-6 sm:p-8 shadow-[0_1px_3px_rgba(24,24,27,0.04)] dark:border-[#232A38] dark:bg-[#151A23] lg:col-span-7 space-y-6">
          <div className="space-y-3">
            <p className="text-xs font-medium text-blue-600 dark:text-blue-400">
              Estúdio de {langLabel[state.language]} · Pronto na hora, sem espera
            </p>
            <h1 className="text-3xl sm:text-4xl font-bold tracking-tight leading-[1.12] text-zinc-950 dark:text-zinc-50">
              Treine seu ouvido e pense direto em {langLabel[state.language]}.
            </h1>
            <p className="max-w-xl text-sm sm:text-[15px] leading-relaxed text-zinc-600 dark:text-zinc-300">
              Escolha uma situação do dia a dia e comece em segundos — com áudio nativo imediato,
              correção inteligente sob demanda e revisão na hora exata antes de esquecer.
            </p>
          </div>

          {/* Interactive Topic Selector */}
          <div className="space-y-2.5">
            <p className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">
              Qual clima ou situação você quer praticar hoje?
            </p>
            <div
              className="flex flex-wrap gap-2"
              role="group"
              aria-label="Escolher tema da prática"
            >
              {STUDY_TOPICS.map((topic) => {
                const active = selectedTopic === topic.id;
                return (
                  <button
                    key={topic.id}
                    type="button"
                    onClick={() => onSelectTopic(topic.id)}
                    className={`rounded-lg border px-3.5 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                      active
                        ? 'border-blue-600 bg-blue-600 text-white shadow-xs dark:border-blue-400 dark:bg-blue-500 dark:text-zinc-950 font-semibold'
                        : 'border-[#E7E5DF] bg-[#FAF9F6] text-zinc-700 hover:border-zinc-400 hover:text-zinc-950 dark:border-[#262F40] dark:bg-[#0E1117] dark:text-zinc-300 dark:hover:border-zinc-500 dark:hover:text-white'
                    }`}
                  >
                    {topic.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Primary & Secondary Actions */}
          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button
              type="button"
              onClick={() => onStartAuditory({ generateWithAi: false })}
              className="inline-flex items-center gap-2.5 rounded-xl bg-blue-600 px-5 py-3 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-blue-700 dark:bg-blue-500 dark:hover:bg-blue-400 dark:text-zinc-950 whitespace-nowrap shrink-0"
            >
              <Headphones className="h-4 w-4" aria-hidden="true" />
              <span>Começar Escuta Agora</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={() => onStartProduction({ generateWithAi: false })}
              className="inline-flex items-center gap-2 rounded-xl border border-[#DFDDD6] bg-white px-4 py-3 text-sm font-semibold text-zinc-800 transition-colors hover:border-zinc-400 hover:bg-[#FAF9F6] dark:border-[#2A3346] dark:bg-[#1B2230] dark:text-zinc-100 dark:hover:border-zinc-500 whitespace-nowrap shrink-0"
            >
              <MessageSquare className="h-4 w-4 text-blue-600 dark:text-blue-400" aria-hidden="true" />
              <span>Praticar Fala & Escrita</span>
            </button>
          </div>
        </div>

        {/* Right: Editorial Illustration + Next FSRS Focus Card */}
        <div className="relative overflow-hidden rounded-2xl border border-[#E7E5DF] bg-[#ECEAE4] dark:border-[#232A38] dark:bg-[#151A23] lg:col-span-5 min-h-[300px] lg:min-h-0 flex flex-col justify-end">
          <img
            src={heroStudioImg}
            alt="Mesa de estudos iluminada com fones de ouvido, caderno aberto, café e ondas sonoras"
            referrerPolicy="no-referrer"
            className="absolute inset-0 h-full w-full object-cover"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-t from-zinc-950/90 via-zinc-950/35 to-zinc-950/10"
          />

          <div className="relative z-10 p-6 space-y-3 text-white">
            {nextDueEntry ? (
              <>
                <div className="flex items-center justify-between gap-2 text-xs text-amber-300 font-medium">
                  <span className="inline-flex items-center gap-1.5">
                    <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Próxima expressão para fixar</span>
                  </span>
                  <span className="font-mono tabular-nums">
                    Retenção {nextDueEntry.retrievabilityPct}%
                  </span>
                </div>
                <div>
                  <p className="font-mono text-lg font-semibold text-white">
                    “{nextDueEntry.card.chunk}”
                  </p>
                  <p className="mt-0.5 text-xs leading-relaxed text-zinc-200 line-clamp-2">
                    {nextDueEntry.card.explanationPt}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => onStartAuditory({ card: nextDueEntry.card, generateWithAi: true })}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-white px-3.5 py-2 text-xs font-semibold text-zinc-950 transition-colors hover:bg-zinc-100 whitespace-nowrap shrink-0"
                  >
                    <Zap className="h-3.5 w-3.5 text-blue-600" aria-hidden="true" />
                    <span>Treinar com IA em novo contexto</span>
                  </button>
                  <button
                    type="button"
                    onClick={onOpenFsrs}
                    className="rounded-lg bg-white/15 px-3 py-2 text-xs font-medium text-white backdrop-blur-sm transition-colors hover:bg-white/25 whitespace-nowrap shrink-0"
                  >
                    Ver fila ({diagnostics.dueCriticalCount})
                  </button>
                </div>
              </>
            ) : (
              <>
                <p className="text-xs font-medium text-emerald-300">Memória em dia</p>
                <p className="font-display text-lg font-semibold text-white">
                  Tudo consolidado por enquanto — explore uma nova conversa real.
                </p>
              </>
            )}
          </div>
        </div>
      </section>

      {/* Interactive 15-Second Audio Warm-Up (Zero Latency, Immediately Playable!) */}
      {currentWarmup && (
        <section className="rounded-2xl border border-[#E7E5DF] bg-white p-6 sm:p-7 shadow-[0_1px_3px_rgba(24,24,27,0.04)] dark:border-[#232A38] dark:bg-[#151A23]">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-xs font-medium text-amber-700 dark:text-amber-400">
                Aquecimento relâmpago · 15 segundos para destravar o ouvido
              </p>
              <h2 className="mt-0.5 text-lg font-bold text-zinc-950 dark:text-zinc-50">
                Você reconhece esta expressão na fala real?
              </h2>
            </div>
            <p className="font-mono text-xs tabular-nums text-zinc-500 dark:text-zinc-400">
              {warmupIdx + 1}/{warmupList.length}
              {warmupDoneCount > 0 ? ` · ${warmupDoneCount} dominadas hoje` : ''}
            </p>
          </div>

          <div className="mt-5 grid grid-cols-1 gap-5 lg:grid-cols-12 items-center">
            <div className="rounded-xl border border-[#EBE9E2] bg-[#FAF9F6] p-5 dark:border-[#242C3D] dark:bg-[#0E1117] lg:col-span-7 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="font-mono text-xl font-bold text-zinc-950 dark:text-white">
                  “{currentWarmup.chunk}”
                </p>
                <button
                  type="button"
                  onClick={handlePlayWarmup}
                  className="inline-flex items-center gap-2 rounded-lg bg-zinc-900 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-950 dark:hover:bg-white whitespace-nowrap shrink-0"
                >
                  <Volume2
                    className={`h-3.5 w-3.5 ${isSpeakingWarmup ? 'text-blue-400 dark:text-blue-600' : ''}`}
                    aria-hidden="true"
                  />
                  <span>{isSpeakingWarmup ? 'Reproduzindo...' : 'Ouvir em frase real'}</span>
                </button>
              </div>
              <p className="text-sm leading-relaxed text-zinc-700 dark:text-zinc-300">
                {currentWarmup.exampleNative}
              </p>
            </div>

            <div className="lg:col-span-5">
              {!revealedWarmup ? (
                <div className="space-y-3">
                  <p className="text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">
                    Ouça a frase, tente lembrar o sentido mentalmente por 2 segundos e então revele a
                    resposta.
                  </p>
                  <button
                    type="button"
                    onClick={() => setRevealedWarmup(true)}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-blue-200 bg-blue-50/80 px-4 py-3 text-sm font-semibold text-blue-800 transition-colors hover:bg-blue-100/80 dark:border-blue-500/30 dark:bg-blue-500/12 dark:text-blue-200 dark:hover:bg-blue-500/20"
                  >
                    <span>Revelar sentido e dica de pronúncia</span>
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="space-y-1">
                    <p className="text-sm font-semibold text-emerald-700 dark:text-emerald-400">
                      {currentWarmup.meaningPt}
                    </p>
                    <p className="text-xs leading-relaxed text-zinc-600 dark:text-zinc-300">
                      {currentWarmup.tipPt}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => handleNextWarmup(true)}
                      className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-emerald-700 dark:bg-emerald-500 dark:text-zinc-950 whitespace-nowrap"
                    >
                      <Check className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Lembrei! Próxima</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleNextWarmup(false)}
                      className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#DFDDD6] bg-white px-3.5 py-2 text-xs font-medium text-zinc-700 transition-colors hover:bg-[#FAF9F6] dark:border-[#2A3346] dark:bg-[#1B2230] dark:text-zinc-200 whitespace-nowrap"
                    >
                      <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Outra expressão</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </section>
      )}

      {/* Two Visual Studio Mode Cards */}
      <section aria-label="Modos de prática" className="grid grid-cols-1 gap-6 md:grid-cols-2">
        <article className="group flex flex-col overflow-hidden rounded-2xl border border-[#E7E5DF] bg-white shadow-[0_1px_3px_rgba(24,24,27,0.04)] transition-colors hover:border-blue-300 dark:border-[#232A38] dark:bg-[#151A23] dark:hover:border-blue-500/50">
          <div className="relative aspect-[16/9] w-full overflow-hidden bg-[#ECEAE4] dark:bg-[#1C2331]">
            <img
              src={listeningStudioImg}
              alt="Ilustração de fones de ouvido com ondas sonoras azuis diante da janela de um aeroporto ao amanhecer"
              referrerPolicy="no-referrer"
              className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
            />
          </div>
          <div className="flex flex-1 flex-col justify-between p-6 space-y-4">
            <div className="space-y-1.5">
              <p className="text-xs font-medium text-blue-600 dark:text-blue-400">
                01. Escuta sem legenda
              </p>
              <h3 className="text-xl font-bold text-zinc-950 dark:text-white">
                Estúdio de Escuta Ativa
              </h3>
              <p className="text-sm leading-relaxed text-zinc-600 dark:text-zinc-300">
                Ouça diálogos reais em 0.8x, 1.0x ou 1.2x sem apoio visual. Depois conte o que
                entendeu e descubra exatamente quais palavras e ligações sonoras escaparam.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => onStartAuditory({ generateWithAi: false })}
                className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-900 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-950 dark:hover:bg-white whitespace-nowrap"
              >
                <span>Abrir prática pronta</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => onStartAuditory({ generateWithAi: true })}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#DFDDD6] px-3.5 py-2 text-xs font-medium text-zinc-700 transition-colors hover:border-blue-400 hover:text-blue-700 dark:border-[#2A3346] dark:text-zinc-300 dark:hover:border-blue-400/60 dark:hover:text-blue-300 whitespace-nowrap"
              >
                <Zap className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Criar inédita com IA</span>
              </button>
            </div>
          </div>
        </article>

        <article className="group flex flex-col overflow-hidden rounded-2xl border border-[#E7E5DF] bg-white shadow-[0_1px_3px_rgba(24,24,27,0.04)] transition-colors hover:border-blue-300 dark:border-[#232A38] dark:bg-[#151A23] dark:hover:border-blue-500/50">
          <div className="relative aspect-[16/9] w-full overflow-hidden bg-[#ECEAE4] dark:bg-[#1C2331]">
            <img
              src={speakingStudioImg}
              alt="Ilustração editorial de duas pessoas conversando com naturalidade em um café iluminado"
              referrerPolicy="no-referrer"
              className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
            />
          </div>
          <div className="flex flex-1 flex-col justify-between p-6 space-y-4">
            <div className="space-y-1.5">
              <p className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
                02. Produção com âncoras reais
              </p>
              <h3 className="text-xl font-bold text-zinc-950 dark:text-white">
                Estúdio de Fala & Escrita
              </h3>
              <p className="text-sm leading-relaxed text-zinc-600 dark:text-zinc-300">
                Responda a situações reais usando 3 expressões obrigatórias. Receba sua nota de
                naturalidade, como um nativo diria e onde o Português interferiu.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => onStartProduction({ generateWithAi: false })}
                className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-900 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-950 dark:hover:bg-white whitespace-nowrap"
              >
                <span>Abrir desafio pronto</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => onStartProduction({ generateWithAi: true })}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#DFDDD6] px-3.5 py-2 text-xs font-medium text-zinc-700 transition-colors hover:border-blue-400 hover:text-blue-700 dark:border-[#2A3346] dark:text-zinc-300 dark:hover:border-blue-400/60 dark:hover:text-blue-300 whitespace-nowrap"
              >
                <Zap className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Criar inédito com IA</span>
              </button>
            </div>
          </div>
        </article>
      </section>

      {/* Compact Horizontal Progress Strip */}
      <section className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#E7E5DF] bg-white px-6 py-5 shadow-[0_1px_2px_rgba(24,24,27,0.03)] dark:border-[#232A38] dark:bg-[#151A23]">
        <div className="flex flex-wrap items-center gap-x-8 gap-y-3">
          <div>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">Retenção FSRS</p>
            <p className="font-mono text-xl font-bold tabular-nums text-blue-600 dark:text-blue-400">
              {diagnostics.avgRetentionPct}%
            </p>
          </div>
          <div>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">Naturalidade</p>
            <p className="font-mono text-xl font-bold tabular-nums text-emerald-700 dark:text-emerald-400">
              {diagnostics.avgNaturalnessPct}%
            </p>
          </div>
          <div>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">Ritmo auditivo</p>
            <p className="font-mono text-xl font-bold tabular-nums text-zinc-950 dark:text-zinc-50">
              {diagnostics.avgAuditorySpeed.toFixed(2)}x
            </p>
          </div>
          <div>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">Expressões dominadas</p>
            <p className="font-mono text-xl font-bold tabular-nums text-zinc-950 dark:text-zinc-50">
              {diagnostics.masteredCount}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onOpenProgress}
          className="text-xs font-semibold text-blue-600 transition-colors hover:text-blue-700 dark:text-blue-400 dark:hover:text-blue-300 whitespace-nowrap"
        >
          Ver mapa completo de fluência →
        </button>
      </section>
    </div>
  );
}
