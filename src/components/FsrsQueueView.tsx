import { useMemo, useState } from 'react';
import { Headphones, MessageSquareCode, Trash2 } from 'lucide-react';
import {
  MS_PER_DAY,
  formatFsrsIntervalPt,
  fsrsRetrievability,
  getInterferenceLabelPt,
  getSortedFsrsQueue,
  previewFsrsIntervals,
} from '../engine/fsrs';
import type { FsrsGapCard, FsrsRating, LanguageCode } from '../types/neural';

interface FsrsQueueViewProps {
  language: LanguageCode;
  queue: FsrsGapCard[];
  onTestInAuditory: (card: FsrsGapCard) => void;
  onTestInProduction: (card: FsrsGapCard) => void;
  onRateCard: (cardId: string, rating: FsrsRating) => void;
  onDeleteCard: (cardId: string) => void;
}

export function FsrsQueueView({
  language,
  queue,
  onTestInAuditory,
  onTestInProduction,
  onRateCard,
  onDeleteCard,
}: FsrsQueueViewProps) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const nowMs = Date.now();

  const sorted = useMemo(
    () => getSortedFsrsQueue(queue, language, nowMs),
    [queue, language, nowMs],
  );

  const selectedEntry =
    sorted.find((e) => e.card.id === selectedId) ?? sorted[0] ?? null;

  // Power-law FSRS v4.5 curve SVG coordinates (0..21 days)
  const svgW = 920;
  const svgH = 190;
  const padL = 44;
  const padR = 20;
  const padT = 18;
  const padB = 30;
  const plotW = svgW - padL - padR;
  const plotH = svgH - padT - padB;
  const maxDays = 21;

  const xForDay = (d: number) => padL + (Math.min(maxDays, Math.max(0, d)) / maxDays) * plotW;
  const yForPct = (p: number) => padT + ((100 - Math.min(100, Math.max(0, p))) / 100) * plotH;

  const buildFsrsCurve = (stability: number) => {
    const pts: string[] = [];
    for (let i = 0; i <= 42; i += 1) {
      const day = (i / 42) * maxDays;
      const pct = fsrsRetrievability(day, stability) * 100;
      pts.push(`${i === 0 ? 'M' : 'L'} ${xForDay(day).toFixed(1)} ${yForPct(pct).toFixed(1)}`);
    }
    return pts.join(' ');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs text-zinc-400">
            Free Spaced Repetition Scheduler v4.5 · Lei de potência R(t, S) = (1 + 19t / 81S)⁻⁰·⁵
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-zinc-50">
            Fila Crítica FSRS & Interleaving
          </h1>
        </div>
        <p className="font-mono text-xs tabular-nums text-zinc-400">
          {sorted.filter((s) => s.isDue).length} críticas agora · {sorted.length} rastreadas
        </p>
      </div>

      {/* Live FSRS Power-Law Decay Curve for Selected Card */}
      {selectedEntry && (
        <section className="rounded-xl border border-[#27272a] bg-[#111114] p-5 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <h2 className="text-sm font-semibold text-zinc-100">
                Curva de Decaimento FSRS · “{selectedEntry.card.chunk}”
              </h2>
              <p className="mt-1 text-xs text-zinc-400">
                <span>Estabilidade S = {selectedEntry.card.stability.toFixed(2)}d</span>
                <span className="mx-2 text-zinc-600" aria-hidden="true">
                  ·
                </span>
                <span>Dificuldade D = {selectedEntry.card.difficulty.toFixed(2)}/10</span>
                <span className="mx-2 text-zinc-600" aria-hidden="true">
                  ·
                </span>
                <span>
                  Próximo intervalo ótimo:{' '}
                  <strong className="font-mono text-zinc-200">
                    {formatFsrsIntervalPt(selectedEntry.card.intervalDays)}
                  </strong>
                </span>
              </p>
            </div>
            <span
              className={`font-mono text-xs font-medium tabular-nums ${
                selectedEntry.retrievabilityPct <= 85 ? 'text-amber-400' : 'text-emerald-400'
              }`}
            >
              Recuperabilidade atual: {selectedEntry.retrievabilityPct}%
            </span>
          </div>

          <div className="mt-4 overflow-x-auto">
            <svg
              viewBox={`0 0 ${svgW} ${svgH}`}
              className="h-auto w-full min-w-[560px]"
              role="img"
              aria-label="Curva matemática FSRS de recuperabilidade de memória ao longo de 21 dias"
            >
              {[100, 90, 80, 50].map((v) => {
                const y = yForPct(v);
                const isTarget = v === 90;
                return (
                  <g key={v}>
                    <line
                      x1={padL}
                      x2={svgW - padR}
                      y1={y}
                      y2={y}
                      stroke={isTarget ? '#f59e0b' : '#27272a'}
                      strokeWidth={isTarget ? 1.2 : 1}
                      strokeDasharray={isTarget ? '4 4' : undefined}
                    />
                    <text
                      x={padL - 8}
                      y={y + 4}
                      textAnchor="end"
                      className="fill-zinc-500 font-mono text-[11px]"
                    >
                      {v}%
                    </text>
                  </g>
                );
              })}

              <text
                x={svgW - padR - 4}
                y={yForPct(90) - 6}
                textAnchor="end"
                className="fill-amber-400 font-mono text-[11px]"
              >
                Alvo FSRS (90%)
              </text>

              {[0, 3, 7, 14, 21].map((d) => (
                <text
                  key={d}
                  x={xForDay(d)}
                  y={svgH - 8}
                  textAnchor="middle"
                  className="fill-zinc-500 font-mono text-[11px]"
                >
                  {d === 0 ? '0d' : `${d}d`}
                </text>
              ))}

              {/* Reference consolidated curve (S = 14d) */}
              <path
                d={buildFsrsCurve(14)}
                fill="none"
                stroke="rgba(16, 185, 129, 0.35)"
                strokeWidth={1.5}
              />

              {/* Selected card exact curve */}
              <path
                d={buildFsrsCurve(selectedEntry.card.stability)}
                fill="none"
                stroke="#3b82f6"
                strokeWidth={2}
              />

              {/* Current elapsed marker */}
              {(() => {
                const elapsed = Math.min(
                  maxDays,
                  Math.max(0, (nowMs - selectedEntry.card.lastReviewedAt) / MS_PER_DAY),
                );
                const cx = xForDay(elapsed);
                const cy = yForPct(selectedEntry.retrievabilityPct);
                return (
                  <g>
                    <circle cx={cx} cy={cy} r={6} fill="#3b82f6" fillOpacity={0.25} />
                    <circle cx={cx} cy={cy} r={3.5} fill="#60a5fa" stroke="#09090b" strokeWidth={1.2} />
                  </g>
                );
              })()}
            </svg>
          </div>
        </section>
      )}

      {/* Critical Queue Cards */}
      {sorted.length === 0 ? (
        <section className="rounded-xl border border-[#27272a] bg-[#111114] p-10 text-center">
          <p className="text-sm font-medium text-zinc-200">
            Nenhuma lacuna cognitiva registrada neste idioma ainda.
          </p>
          <p className="mt-1 text-xs text-zinc-500">
            Complete uma simulação de Decodificação Auditiva ou Produção Forçada para o sistema
            extrair lacunas reais automaticamente.
          </p>
        </section>
      ) : (
        <div className="divide-y divide-[#27272a] overflow-hidden rounded-xl border border-[#27272a] bg-[#111114]">
          {sorted.map(({ card, retrievabilityPct, isDue }) => {
            const previews = previewFsrsIntervals(card, nowMs);
            const isSelected = selectedEntry?.card.id === card.id;
            return (
              <article
                key={card.id}
                onClick={() => setSelectedId(card.id)}
                className={`p-5 transition-colors cursor-pointer ${
                  isSelected ? 'bg-zinc-900/70' : 'hover:bg-zinc-900/40'
                }`}
              >
                <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                  <div className="space-y-1.5 min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-mono text-base font-semibold text-zinc-50">
                        {card.chunk}
                      </h3>
                      <span className="text-zinc-600" aria-hidden="true">
                        ·
                      </span>
                      <span
                        className={`text-xs font-medium ${
                          isDue ? 'text-amber-400' : 'text-emerald-400'
                        }`}
                      >
                        {isDue ? 'Revisão crítica' : 'Estável'}
                      </span>
                      <span className="text-zinc-600" aria-hidden="true">
                        ·
                      </span>
                      <span className="text-xs text-zinc-400">
                        {getInterferenceLabelPt(card.interferenceType)}
                      </span>
                      <span className="text-zinc-600" aria-hidden="true">
                        ·
                      </span>
                      <span className="text-xs text-zinc-500">Origem: {card.originDomain}</span>
                    </div>

                    <p className="text-xs leading-relaxed text-zinc-400">{card.explanationPt}</p>
                    <p className="text-xs text-zinc-500">Contexto anterior: {card.originContextPt}</p>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-1 font-mono text-[11px] tabular-nums text-zinc-400">
                      <span>
                        Retenção: <strong className="text-zinc-200">{retrievabilityPct}%</strong>
                      </span>
                      <span>
                        Estabilidade S: <strong className="text-zinc-200">{card.stability.toFixed(2)}d</strong>
                      </span>
                      <span>
                        Dificuldade D: <strong className="text-zinc-200">{card.difficulty.toFixed(1)}</strong>
                      </span>
                      <span>
                        Intervalo: <strong className="text-zinc-200">{formatFsrsIntervalPt(card.intervalDays)}</strong>
                      </span>
                      <span>
                        Reps/Lapsos: <strong className="text-zinc-200">{card.reps}/{card.lapses}</strong>
                      </span>
                    </div>
                  </div>

                  {/* Interleaving Launch Actions */}
                  <div
                    className="flex flex-wrap items-center gap-2 shrink-0"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <button
                      type="button"
                      onClick={() => onTestInAuditory(card)}
                      className="inline-flex items-center gap-1.5 rounded-md border border-[#27272a] bg-[#09090b] px-3 py-2 text-xs font-medium text-zinc-200 transition-colors hover:border-blue-500/60 hover:text-blue-200 whitespace-nowrap shrink-0"
                    >
                      <Headphones className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Testar em Nova Escuta</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => onTestInProduction(card)}
                      className="inline-flex items-center gap-1.5 rounded-md bg-blue-600 px-3 py-2 text-xs font-medium text-white transition-colors hover:bg-blue-500 whitespace-nowrap shrink-0"
                    >
                      <MessageSquareCode className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Testar em Nova Produção</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => onDeleteCard(card.id)}
                      aria-label={`Remover ${card.chunk} da fila FSRS`}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-[#27272a] bg-[#09090b] text-zinc-500 transition-colors hover:border-rose-500/40 hover:text-rose-400 shrink-0"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </div>

                {/* Inline Direct FSRS Rating Strip */}
                <div
                  className="mt-4 flex flex-wrap items-center gap-2 border-t border-[#27272a]/80 pt-3"
                  onClick={(e) => e.stopPropagation()}
                >
                  <span className="text-[11px] text-zinc-500 mr-1">Recalibrar manualmente:</span>
                  {(
                    [
                      { r: 1 as const, label: 'Esqueci', tone: 'hover:border-rose-500/50 hover:text-rose-300' },
                      { r: 2 as const, label: 'Difícil', tone: 'hover:border-amber-500/50 hover:text-amber-300' },
                      { r: 3 as const, label: 'Bom', tone: 'hover:border-emerald-500/50 hover:text-emerald-300' },
                      { r: 4 as const, label: 'Fácil', tone: 'hover:border-blue-500/50 hover:text-blue-300' },
                    ]
                  ).map((opt) => (
                    <button
                      key={opt.r}
                      type="button"
                      onClick={() => onRateCard(card.id, opt.r)}
                      className={`rounded border border-[#27272a] bg-[#09090b] px-2.5 py-1 text-[11px] text-zinc-300 transition-colors whitespace-nowrap shrink-0 ${opt.tone}`}
                    >
                      {opt.label}{' '}
                      <span className="font-mono tabular-nums text-zinc-500">
                        ({previews[opt.r]})
                      </span>
                    </button>
                  ))}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
