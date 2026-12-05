import { useMemo, useState } from 'react';
import { Headphones, MessageSquare, Trash2 } from 'lucide-react';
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
  const svgH = 200;
  const padL = 44;
  const padR = 20;
  const padT = 20;
  const padB = 32;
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

  const dueCount = sorted.filter((s) => s.isDue).length;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-medium text-blue-600 dark:text-blue-400">
            Revisão Inteligente · Algoritmo FSRS v4.5 em tempo real
          </p>
          <h1 className="mt-1 text-2xl sm:text-3xl font-bold tracking-tight text-slate-950 dark:text-white">
            Revise na hora exata antes de esquecer
          </h1>
        </div>
        <p className="font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
          {dueCount} {dueCount === 1 ? 'para revisar agora' : 'para revisar agora'} · {sorted.length}{' '}
          acompanhadas
        </p>
      </div>

      {/* Live FSRS Power-Law Decay Curve for Selected Card */}
      {selectedEntry && (
        <section className="rounded-2xl border border-slate-200/90 bg-white p-6 shadow-[0_1px_3px_rgba(15,23,42,0.04)] dark:border-[#1E2534] dark:bg-[#121620]">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <h2 className="text-base font-bold text-slate-950 dark:text-white">
                Curva de Memória · “{selectedEntry.card.chunk}”
              </h2>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                <span>Estabilidade {selectedEntry.card.stability.toFixed(1)}d</span>
                <span className="mx-2 text-slate-300 dark:text-slate-600" aria-hidden="true">
                  ·
                </span>
                <span>Dificuldade {selectedEntry.card.difficulty.toFixed(1)}/10</span>
                <span className="mx-2 text-slate-300 dark:text-slate-600" aria-hidden="true">
                  ·
                </span>
                <span>
                  Próxima revisão ideal:{' '}
                  <strong className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                    {formatFsrsIntervalPt(selectedEntry.card.intervalDays)}
                  </strong>
                </span>
              </p>
            </div>
            <div className="text-right">
              <span
                className={`font-mono text-xs font-semibold tabular-nums ${
                  selectedEntry.retrievabilityPct <= 85
                    ? 'text-amber-700 dark:text-amber-400'
                    : 'text-emerald-700 dark:text-emerald-400'
                }`}
              >
                Chance de lembrar agora: {selectedEntry.retrievabilityPct}%
              </span>
              <p className="mt-0.5 text-[11px] text-slate-400 dark:text-slate-500">
                Clique em qualquer expressão abaixo para inspecionar a curva
              </p>
            </div>
          </div>

          <div className="mt-5 overflow-x-auto">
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
                      className={
                        isTarget
                          ? 'stroke-amber-500/80 dark:stroke-amber-400/80'
                          : 'stroke-slate-200 dark:stroke-[#1E2534]'
                      }
                      strokeWidth={isTarget ? 1.25 : 1}
                      strokeDasharray={isTarget ? '5 4' : undefined}
                    />
                    <text
                      x={padL - 10}
                      y={y + 4}
                      textAnchor="end"
                      className="fill-slate-400 dark:fill-slate-500 font-mono text-[11px]"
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
                className="fill-amber-700 dark:fill-amber-400 font-mono text-[11px] font-medium"
              >
                Momento ideal de revisão (90%)
              </text>

              {[0, 3, 7, 14, 21].map((d) => (
                <text
                  key={d}
                  x={xForDay(d)}
                  y={svgH - 8}
                  textAnchor="middle"
                  className="fill-slate-400 dark:fill-slate-500 font-mono text-[11px]"
                >
                  {d === 0 ? 'Hoje' : `${d}d`}
                </text>
              ))}

              {/* Reference consolidated curve (S = 14d) */}
              <path
                d={buildFsrsCurve(14)}
                fill="none"
                className="stroke-emerald-500/40 dark:stroke-emerald-400/35"
                strokeWidth={1.75}
              />

              {/* Selected card exact curve */}
              <path
                d={buildFsrsCurve(selectedEntry.card.stability)}
                fill="none"
                className="stroke-blue-600 dark:stroke-blue-400"
                strokeWidth={2.5}
                strokeLinecap="round"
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
                    <circle
                      cx={cx}
                      cy={cy}
                      r={7}
                      className="fill-blue-600/20 dark:fill-blue-400/25"
                    />
                    <circle
                      cx={cx}
                      cy={cy}
                      r={4}
                      className="fill-blue-600 stroke-white dark:fill-blue-400 dark:stroke-[#121620]"
                      strokeWidth={1.5}
                    />
                  </g>
                );
              })()}
            </svg>
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-1 text-[11px] text-slate-500 dark:text-slate-400">
            <span className="inline-flex items-center gap-2">
              <span className="h-0.5 w-4 rounded bg-blue-600 dark:bg-blue-400" aria-hidden="true" />
              <span>Curva atual desta expressão</span>
            </span>
            <span className="inline-flex items-center gap-2">
              <span
                className="h-0.5 w-4 rounded bg-emerald-500/50 dark:bg-emerald-400/45"
                aria-hidden="true"
              />
              <span>Meta de memória longa (14 dias)</span>
            </span>
          </div>
        </section>
      )}

      {/* Critical Queue Cards */}
      {sorted.length === 0 ? (
        <section className="rounded-2xl border border-slate-200/90 bg-white p-12 text-center shadow-[0_1px_3px_rgba(15,23,42,0.04)] dark:border-[#1E2534] dark:bg-[#121620]">
          <p className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Sua fila de revisão está vazia neste idioma
          </p>
          <p className="mt-1.5 text-sm text-slate-500 dark:text-slate-400">
            Pratique em Escuta Ativa ou Fala & Escrita para capturar automaticamente expressões que
            merecem reforço.
          </p>
        </section>
      ) : (
        <div className="divide-y divide-slate-200/80 overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-[0_1px_3px_rgba(15,23,42,0.04)] dark:divide-[#1E2534] dark:border-[#1E2534] dark:bg-[#121620]">
          {sorted.map(({ card, retrievabilityPct, isDue }) => {
            const previews = previewFsrsIntervals(card, nowMs);
            const isSelected = selectedEntry?.card.id === card.id;
            return (
              <article
                key={card.id}
                onClick={() => setSelectedId(card.id)}
                className={`p-5 sm:p-6 transition-colors cursor-pointer ${
                  isSelected
                    ? 'bg-blue-50/45 dark:bg-blue-500/[0.06]'
                    : 'hover:bg-slate-50/80 dark:hover:bg-[#161C29]'
                }`}
              >
                <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                  <div className="space-y-1.5 min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-mono text-base font-semibold text-slate-950 dark:text-white">
                        {card.chunk}
                      </h3>
                      <span className="text-slate-300 dark:text-slate-600" aria-hidden="true">
                        ·
                      </span>
                      <span
                        className={`text-xs font-semibold ${
                          isDue
                            ? 'text-amber-700 dark:text-amber-400'
                            : 'text-emerald-700 dark:text-emerald-400'
                        }`}
                      >
                        {isDue ? 'Pronta para revisar' : 'Memória estável'}
                      </span>
                      <span className="text-slate-300 dark:text-slate-600" aria-hidden="true">
                        ·
                      </span>
                      <span className="text-xs text-slate-600 dark:text-slate-400">
                        {getInterferenceLabelPt(card.interferenceType)}
                      </span>
                      <span className="text-slate-300 dark:text-slate-600" aria-hidden="true">
                        ·
                      </span>
                      <span className="text-xs text-slate-500 dark:text-slate-500">
                        {card.originDomain}
                      </span>
                    </div>

                    <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                      {card.explanationPt}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Contexto anterior: {card.originContextPt}
                    </p>

                    <div className="flex flex-wrap items-center gap-x-5 gap-y-1 pt-1.5 font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
                      <span>
                        Retenção:{' '}
                        <strong className="text-slate-900 dark:text-slate-100">
                          {retrievabilityPct}%
                        </strong>
                      </span>
                      <span>
                        Estabilidade:{' '}
                        <strong className="text-slate-900 dark:text-slate-100">
                          {card.stability.toFixed(1)}d
                        </strong>
                      </span>
                      <span>
                        Dificuldade:{' '}
                        <strong className="text-slate-900 dark:text-slate-100">
                          {card.difficulty.toFixed(1)}
                        </strong>
                      </span>
                      <span>
                        Intervalo:{' '}
                        <strong className="text-slate-900 dark:text-slate-100">
                          {formatFsrsIntervalPt(card.intervalDays)}
                        </strong>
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
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition-colors hover:border-blue-400 hover:text-blue-700 dark:border-[#232B3B] dark:bg-[#0D1119] dark:text-slate-200 dark:hover:border-blue-400/60 dark:hover:text-blue-300 whitespace-nowrap shrink-0"
                    >
                      <Headphones className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Treinar na Escuta</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => onTestInProduction(card)}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-blue-700 dark:bg-blue-500 dark:hover:bg-blue-400 dark:text-slate-950 whitespace-nowrap shrink-0"
                    >
                      <MessageSquare className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Treinar na Fala</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => onDeleteCard(card.id)}
                      aria-label={`Remover ${card.chunk} da fila FSRS`}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-400 transition-colors hover:border-rose-300 hover:text-rose-600 dark:border-[#232B3B] dark:bg-[#0D1119] dark:text-slate-500 dark:hover:border-rose-500/40 dark:hover:text-rose-400 shrink-0"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </div>

                {/* Inline Direct FSRS Rating Strip */}
                <div
                  className="mt-4 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3.5 dark:border-[#1E2534]"
                  onClick={(e) => e.stopPropagation()}
                >
                  <span className="text-xs text-slate-500 dark:text-slate-400 mr-1">
                    Ajustar memória manualmente:
                  </span>
                  {(
                    [
                      {
                        r: 1 as const,
                        label: 'Esqueci',
                        tone: 'hover:border-rose-300 hover:text-rose-700 dark:hover:border-rose-500/50 dark:hover:text-rose-300',
                      },
                      {
                        r: 2 as const,
                        label: 'Difícil',
                        tone: 'hover:border-amber-300 hover:text-amber-700 dark:hover:border-amber-500/50 dark:hover:text-amber-300',
                      },
                      {
                        r: 3 as const,
                        label: 'Bom',
                        tone: 'hover:border-emerald-300 hover:text-emerald-700 dark:hover:border-emerald-500/50 dark:hover:text-emerald-300',
                      },
                      {
                        r: 4 as const,
                        label: 'Fácil',
                        tone: 'hover:border-blue-300 hover:text-blue-700 dark:hover:border-blue-500/50 dark:hover:text-blue-300',
                      },
                    ]
                  ).map((opt) => (
                    <button
                      key={opt.r}
                      type="button"
                      onClick={() => onRateCard(card.id, opt.r)}
                      className={`rounded-lg border border-slate-200 bg-white px-3 py-1 text-xs font-medium text-slate-700 transition-colors dark:border-[#232B3B] dark:bg-[#0D1119] dark:text-slate-300 whitespace-nowrap shrink-0 ${opt.tone}`}
                    >
                      {opt.label}{' '}
                      <span className="font-mono tabular-nums text-slate-400 dark:text-slate-500">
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
