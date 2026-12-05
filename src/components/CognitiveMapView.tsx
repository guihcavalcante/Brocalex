import {
  computeCognitiveDiagnostics,
  getInterferenceLabelPt,
} from '../engine/fsrs';
import type { InterferenceCategory, NeuralAppState } from '../types/neural';

interface CognitiveMapViewProps {
  state: NeuralAppState;
  onJumpToFsrs: () => void;
}

const CATEGORIES: InterferenceCategory[] = [
  'estrutura',
  'fonetica',
  'falso_cognato',
  'vocabulario',
];

export function CognitiveMapView({ state, onJumpToFsrs }: CognitiveMapViewProps) {
  const nowMs = Date.now();
  const diag = computeCognitiveDiagnostics(state, nowMs);
  const langAudio = state.auditoryHistory
    .filter((a) => a.language === state.language)
    .slice(-8);
  const langErrors = state.correctedErrors
    .filter((e) => e.language === state.language)
    .slice(0, 10);

  const totalGapTracked = Math.max(1, diag.masteredCount + diag.interferenceCount);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-medium text-blue-600 dark:text-blue-400">
            Meu Progresso · Diagnóstico real em {state.language === 'en' ? 'Inglês' : 'Espanhol'}
          </p>
          <h1 className="mt-1 text-2xl sm:text-3xl font-bold tracking-tight text-slate-950 dark:text-white">
            Mapa de Fluência e Lacunas
          </h1>
        </div>
        <button
          type="button"
          onClick={onJumpToFsrs}
          className="self-start text-xs font-semibold text-blue-600 transition-colors hover:text-blue-700 dark:text-blue-400 dark:hover:text-blue-300 sm:self-end"
        >
          Ir para Revisão FSRS ({diag.dueCriticalCount}{' '}
          {diag.dueCriticalCount === 1 ? 'pendente' : 'pendentes'}) →
        </button>
      </div>

      {/* 4 Clear Neuroscience KPIs */}
      <section
        aria-label="Indicadores principais de progresso"
        className="grid grid-cols-2 gap-4 lg:grid-cols-4"
      >
        <div className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)] dark:border-[#1E2534] dark:bg-[#121620]">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Ritmo de Escuta
          </p>
          <p className="mt-2 font-mono text-2xl sm:text-3xl font-bold tabular-nums text-slate-950 dark:text-white">
            {diag.avgAuditorySpeed.toFixed(2)}x
          </p>
          <p className="mt-1.5 font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
            Tempo médio: {diag.avgLatencySec > 0 ? `${diag.avgLatencySec}s` : '—'}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)] dark:border-[#1E2534] dark:bg-[#121620]">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Naturalidade na Fala
          </p>
          <p className="mt-2 font-mono text-2xl sm:text-3xl font-bold tabular-nums text-emerald-700 dark:text-emerald-400">
            {diag.avgNaturalnessPct}%
          </p>
          <p className="mt-1.5 text-[11px] text-slate-500 dark:text-slate-400">
            Proximidade de um nativo real
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)] dark:border-[#1E2534] dark:bg-[#121620]">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Dominadas vs. Em Treino
          </p>
          <p className="mt-2 font-mono text-2xl sm:text-3xl font-bold tabular-nums">
            <span className="text-emerald-700 dark:text-emerald-400">{diag.masteredCount}</span>
            <span className="mx-1.5 text-slate-300 dark:text-slate-600">/</span>
            <span className="text-amber-700 dark:text-amber-400">{diag.interferenceCount}</span>
          </p>
          <p className="mt-1.5 text-[11px] text-slate-500 dark:text-slate-400">
            Consolidadas (7+ dias) vs. ativas
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)] dark:border-[#1E2534] dark:bg-[#121620]">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Retenção na Memória
          </p>
          <p className="mt-2 font-mono text-2xl sm:text-3xl font-bold tabular-nums text-blue-600 dark:text-blue-400">
            {diag.avgRetentionPct}%
          </p>
          <p className="mt-1.5 font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
            Compreensão média: {diag.avgComprehensionPct}%
          </p>
        </div>
      </section>

      {/* Two-Column Diagnostic Breakdown */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-stretch">
        {/* Left: Auditory Processing Speed & Accuracy Trend */}
        <section className="rounded-2xl border border-slate-200/90 bg-white p-6 shadow-[0_1px_3px_rgba(15,23,42,0.04)] dark:border-[#1E2534] dark:bg-[#121620] lg:col-span-7 flex flex-col justify-between">
          <div>
            <h2 className="text-base font-bold text-slate-950 dark:text-white">
              Evolução da Escuta Ativa
            </h2>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Precisão de entendimento (%) e velocidade de fala nas suas últimas sessões
            </p>

            {langAudio.length === 0 ? (
              <p className="mt-8 text-sm text-slate-500 dark:text-slate-400">
                Complete sua primeira prática de Escuta Ativa para começar a acompanhar sua evolução
                aqui.
              </p>
            ) : (
              <div className="mt-5 space-y-3">
                {langAudio.map((rec, idx) => (
                  <div
                    key={rec.id}
                    className="grid grid-cols-12 items-center gap-3 text-xs"
                  >
                    <div className="col-span-4 truncate text-slate-700 dark:text-slate-300">
                      <span className="font-mono text-slate-400 dark:text-slate-500 mr-2">
                        #{idx + 1}
                      </span>
                      <span className="font-medium">{rec.domain}</span>
                    </div>
                    <div className="col-span-5">
                      <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-[#1E2534]">
                        <div
                          className={`h-full rounded-full transition-all duration-300 ${
                            rec.comprehensionScore >= 80
                              ? 'bg-emerald-600 dark:bg-emerald-400'
                              : rec.comprehensionScore >= 60
                                ? 'bg-blue-600 dark:bg-blue-400'
                                : 'bg-amber-500 dark:bg-amber-400'
                          }`}
                          style={{ width: `${rec.comprehensionScore}%` }}
                        />
                      </div>
                    </div>
                    <div className="col-span-3 text-right font-mono tabular-nums text-slate-500 dark:text-slate-400 whitespace-nowrap">
                      <span className="font-semibold text-slate-900 dark:text-slate-100">
                        {rec.comprehensionScore}%
                      </span>
                      <span className="mx-1 text-slate-300 dark:text-slate-600">·</span>
                      <span>{rec.playbackSpeed.toFixed(1)}x</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <p className="mt-6 border-t border-slate-100 pt-4 text-xs text-slate-500 dark:border-[#1E2534] dark:text-slate-400">
            Meta recomendada: manter &ge;85% de compreensão em velocidade 1.0x–1.2x ouvindo até 2
            vezes.
          </p>
        </section>

        {/* Right: Mastered vs L1 Portuguese Interference Matrix */}
        <section className="rounded-2xl border border-slate-200/90 bg-white p-6 shadow-[0_1px_3px_rgba(15,23,42,0.04)] dark:border-[#1E2534] dark:bg-[#121620] lg:col-span-5 flex flex-col justify-between">
          <div>
            <h2 className="text-base font-bold text-slate-950 dark:text-white">
              Onde o Português ainda interfere
            </h2>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Estruturas já consolidadas comparadas aos pontos ativos de melhoria
            </p>

            <div className="mt-5 space-y-4">
              {/* Mastered bar */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                    Estruturas consolidadas (7+ dias)
                  </span>
                  <span className="font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                    {diag.masteredCount}
                  </span>
                </div>
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-[#1E2534]">
                  <div
                    className="h-full rounded-full bg-emerald-600 dark:bg-emerald-400"
                    style={{
                      width: `${Math.round((diag.masteredCount / totalGapTracked) * 100)}%`,
                    }}
                  />
                </div>
              </div>

              {/* 4 L1 Interference Categories */}
              {CATEGORIES.map((cat) => {
                const count = diag.interferenceBreakdown[cat];
                const pct = Math.round((count / totalGapTracked) * 100);
                return (
                  <div key={cat} className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-slate-700 dark:text-slate-300">
                        {getInterferenceLabelPt(cat)}
                      </span>
                      <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
                        {count}
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-[#1E2534]">
                      <div
                        className="h-full rounded-full bg-amber-500 dark:bg-amber-400"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <p className="mt-6 border-t border-slate-100 pt-4 text-xs text-slate-500 dark:border-[#1E2534] dark:text-slate-400">
            Quando uma expressão atinge 7 dias de estabilidade no FSRS, ela passa automaticamente
            para o grupo consolidado.
          </p>
        </section>
      </div>

      {/* Real History of Corrected Errors */}
      <section className="overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-[0_1px_3px_rgba(15,23,42,0.04)] dark:border-[#1E2534] dark:bg-[#121620]">
        <div className="flex items-center justify-between border-b border-slate-200/80 px-6 py-4 dark:border-[#1E2534]">
          <div>
            <h2 className="text-base font-bold text-slate-950 dark:text-white">
              Histórico de Correções Reais
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Antes e depois das suas frases para você enxergar sua evolução na prática
            </p>
          </div>
          <span className="font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
            {langErrors.length} {langErrors.length === 1 ? 'registro' : 'registros'}
          </span>
        </div>

        {langErrors.length === 0 ? (
          <div className="px-6 py-12 text-center text-sm text-slate-500 dark:text-slate-400">
            Nenhuma correção registrada ainda neste idioma. Complete um treino para ver seu
            histórico aqui.
          </div>
        ) : (
          <div className="divide-y divide-slate-200/80 dark:divide-[#1E2534]">
            {langErrors.map((err) => (
              <div key={err.id} className="px-6 py-5 space-y-3 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2 text-slate-500 dark:text-slate-400">
                  <div>
                    <span className="font-semibold text-slate-900 dark:text-slate-100">
                      {err.domain}
                    </span>
                    <span className="mx-1.5 text-slate-300 dark:text-slate-600" aria-hidden="true">
                      ·
                    </span>
                    <span>{getInterferenceLabelPt(err.interferenceType)}</span>
                    <span className="mx-1.5 text-slate-300 dark:text-slate-600" aria-hidden="true">
                      ·
                    </span>
                    <span>
                      {err.source === 'auditory' ? 'Escuta Ativa' : 'Fala & Escrita'}
                    </span>
                  </div>
                  <span className="font-mono font-medium tabular-nums text-slate-600 dark:text-slate-400">
                    Nota: {err.score}%
                  </span>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="rounded-xl border border-rose-200/80 bg-rose-50/50 p-3.5 dark:border-rose-500/20 dark:bg-rose-500/[0.05]">
                    <p className="text-[11px] font-medium text-rose-700/80 dark:text-rose-400/90">
                      O que você produziu
                    </p>
                    <p className="mt-1 text-sm text-rose-950 dark:text-rose-200">
                      “{err.originalInput}”
                    </p>
                  </div>
                  <div className="rounded-xl border border-emerald-200/80 bg-emerald-50/50 p-3.5 dark:border-emerald-500/20 dark:bg-emerald-500/[0.05]">
                    <p className="text-[11px] font-medium text-emerald-700/80 dark:text-emerald-400/90">
                      Forma nativa consolidada
                    </p>
                    <p className="mt-1 text-sm font-medium text-emerald-950 dark:text-emerald-200">
                      “{err.nativeForm}”
                    </p>
                  </div>
                </div>

                <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                  {err.explanationPt}
                </p>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
