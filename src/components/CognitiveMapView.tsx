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
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs text-zinc-400">
            Diagnóstico Computacional em Tempo Real · {state.language === 'en' ? 'Inglês' : 'Espanhol'}
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-zinc-50">
            Mapa de Lacunas Cognitivas
          </h1>
        </div>
        <button
          type="button"
          onClick={onJumpToFsrs}
          className="self-start text-xs font-medium text-blue-400 hover:text-blue-300 sm:self-end"
        >
          Abrir Fila Crítica FSRS ({diag.dueCriticalCount} pendentes) →
        </button>
      </div>

      {/* 4 Technical Neuroscience KPIs (Zero XP, Zero Gamification) */}
      <section
        aria-label="Métricas cognitivas principais"
        className="grid grid-cols-2 gap-4 lg:grid-cols-4"
      >
        <div className="rounded-xl border border-[#27272a] bg-[#111114] p-5">
          <p className="text-xs text-zinc-400">Velocidade Auditiva Média</p>
          <p className="mt-2 font-mono text-2xl font-semibold tabular-nums text-zinc-50">
            {diag.avgAuditorySpeed.toFixed(2)}x
          </p>
          <p className="mt-1 font-mono text-[11px] tabular-nums text-zinc-500">
            Latência média: {diag.avgLatencySec > 0 ? `${diag.avgLatencySec}s` : '—'}
          </p>
        </div>

        <div className="rounded-xl border border-[#27272a] bg-[#111114] p-5">
          <p className="text-xs text-zinc-400">Naturalidade Nativa Média</p>
          <p className="mt-2 font-mono text-2xl font-semibold tabular-nums text-emerald-400">
            {diag.avgNaturalnessPct}%
          </p>
          <p className="mt-1 text-[11px] text-zinc-500">
            Escala Swain (0–100% vs. decalque L1)
          </p>
        </div>

        <div className="rounded-xl border border-[#27272a] bg-[#111114] p-5">
          <p className="text-xs text-zinc-400">Dominadas vs. Interferência</p>
          <p className="mt-2 font-mono text-2xl font-semibold tabular-nums text-zinc-50">
            <span className="text-emerald-400">{diag.masteredCount}</span>
            <span className="mx-1.5 text-zinc-600">/</span>
            <span className="text-amber-400">{diag.interferenceCount}</span>
          </p>
          <p className="mt-1 text-[11px] text-zinc-500">
            Consolidadas (S &ge; 7d) vs. ativas
          </p>
        </div>

        <div className="rounded-xl border border-[#27272a] bg-[#111114] p-5">
          <p className="text-xs text-zinc-400">Retenção Média FSRS</p>
          <p className="mt-2 font-mono text-2xl font-semibold tabular-nums text-blue-400">
            {diag.avgRetentionPct}%
          </p>
          <p className="mt-1 font-mono text-[11px] tabular-nums text-zinc-500">
            Compreensão auditiva: {diag.avgComprehensionPct}%
          </p>
        </div>
      </section>

      {/* Two-Column Diagnostic Breakdown */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-stretch">
        {/* Left: Auditory Processing Speed & Accuracy Trend */}
        <section className="rounded-xl border border-[#27272a] bg-[#111114] p-6 lg:col-span-7 flex flex-col justify-between">
          <div>
            <h2 className="text-sm font-semibold text-zinc-100">
              Velocidade de Processamento Auditivo
            </h2>
            <p className="mt-1 text-xs text-zinc-400">
              Evolução de precisão de decodificação (%) e velocidade de fala por sessão real
            </p>

            {langAudio.length === 0 ? (
              <p className="mt-8 text-xs text-zinc-500">
                Complete sua primeira sessão de Decodificação Auditiva Pura para traçar a curva de
                processamento.
              </p>
            ) : (
              <div className="mt-5 space-y-4">
                <div className="grid grid-cols-1 gap-2.5">
                  {langAudio.map((rec, idx) => (
                    <div
                      key={rec.id}
                      className="grid grid-cols-12 items-center gap-3 text-xs"
                    >
                      <div className="col-span-4 truncate text-zinc-300">
                        <span className="font-mono text-zinc-500 mr-2">#{idx + 1}</span>
                        <span>{rec.domain}</span>
                      </div>
                      <div className="col-span-5">
                        <div className="h-2 w-full overflow-hidden rounded-full bg-zinc-800">
                          <div
                            className={`h-full rounded-full ${
                              rec.comprehensionScore >= 80
                                ? 'bg-emerald-500'
                                : rec.comprehensionScore >= 60
                                  ? 'bg-blue-500'
                                  : 'bg-amber-500'
                            }`}
                            style={{ width: `${rec.comprehensionScore}%` }}
                          />
                        </div>
                      </div>
                      <div className="col-span-3 text-right font-mono tabular-nums text-zinc-400 whitespace-nowrap">
                        <span className="text-zinc-100">{rec.comprehensionScore}%</span>
                        <span className="mx-1 text-zinc-600">·</span>
                        <span>{rec.playbackSpeed.toFixed(1)}x</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          <p className="mt-6 border-t border-[#27272a] pt-4 text-xs text-zinc-500">
            Objetivo técnico: sustentar &ge;85% de decodificação em velocidade 1.0x–1.2x com no
            máximo 2 reproduções.
          </p>
        </section>

        {/* Right: Mastered vs L1 Portuguese Interference Matrix */}
        <section className="rounded-xl border border-[#27272a] bg-[#111114] p-6 lg:col-span-5 flex flex-col justify-between">
          <div>
            <h2 className="text-sm font-semibold text-zinc-100">
              Estruturas Dominadas vs. Interferência do Português
            </h2>
            <p className="mt-1 text-xs text-zinc-400">
              Distribuição das lacunas ativas por mecanismo de erro cognitivo
            </p>

            <div className="mt-5 space-y-3.5">
              {/* Mastered bar */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-emerald-400">
                    Estruturas consolidadas (FSRS S &ge; 7d)
                  </span>
                  <span className="font-mono tabular-nums text-zinc-300">
                    {diag.masteredCount}
                  </span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-zinc-800">
                  <div
                    className="h-full rounded-full bg-emerald-500"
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
                      <span className="text-zinc-300">{getInterferenceLabelPt(cat)}</span>
                      <span className="font-mono tabular-nums text-zinc-400">{count}</span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-zinc-800">
                      <div
                        className="h-full rounded-full bg-amber-500/90"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <p className="mt-6 border-t border-[#27272a] pt-4 text-xs text-zinc-500">
            Cada lacuna que ultrapassa 7 dias de estabilidade FSRS migra automaticamente para
            estruturas consolidadas.
          </p>
        </section>
      </div>

      {/* Real History of Corrected Errors */}
      <section className="rounded-xl border border-[#27272a] bg-[#111114] overflow-hidden">
        <div className="border-b border-[#27272a] px-6 py-4 flex items-center justify-between">
          <div>
            <h2 className="text-sm font-semibold text-zinc-100">
              Histórico Real de Erros Corrigidos
            </h2>
            <p className="mt-0.5 text-xs text-zinc-400">
              Comparação direta entre interferência original do Português e reescrita nativa
            </p>
          </div>
          <span className="font-mono text-xs tabular-nums text-zinc-500">
            {langErrors.length} registros
          </span>
        </div>

        {langErrors.length === 0 ? (
          <div className="px-6 py-10 text-center text-xs text-zinc-500">
            Nenhum erro corrigido registrado ainda para este idioma.
          </div>
        ) : (
          <div className="divide-y divide-[#27272a]">
            {langErrors.map((err) => (
              <div key={err.id} className="px-6 py-4 space-y-2 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2 text-zinc-400">
                  <div>
                    <span className="font-medium text-zinc-200">{err.domain}</span>
                    <span className="mx-1.5 text-zinc-600" aria-hidden="true">
                      ·
                    </span>
                    <span>{getInterferenceLabelPt(err.interferenceType)}</span>
                    <span className="mx-1.5 text-zinc-600" aria-hidden="true">
                      ·
                    </span>
                    <span>
                      {err.source === 'auditory' ? 'Decodificação Auditiva' : 'Produção Forçada'}
                    </span>
                  </div>
                  <span className="font-mono tabular-nums text-zinc-500">
                    Nota: {err.score}%
                  </span>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 pt-1">
                  <div>
                    <p className="text-[11px] text-zinc-500">Entrada original</p>
                    <p className="mt-0.5 text-rose-300">“{err.originalInput}”</p>
                  </div>
                  <div>
                    <p className="text-[11px] text-zinc-500">Forma nativa consolidada</p>
                    <p className="mt-0.5 text-emerald-300">“{err.nativeForm}”</p>
                  </div>
                </div>

                <p className="text-zinc-400 leading-relaxed">{err.explanationPt}</p>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
