import type { ReactNode } from "react";
import { ChartHover } from "@/components/analytics/chart-hover";

/**
 * Analitika grafiklari — serverda chiziladigan SVG (tashqi kutubxona va skriptsiz o'qiladi). Qoidalar: bitta o'q (ikki
 * o'lchovli grafik yo'q), ustun ≤ 24 px va 4 px yumaloq uchi, chiziq 2 px, belgilar orasida 2 px yuza oralig'i, panjara
 * ingichka va sokin, matn rangi — matn tokenlari (seriya rangi faqat belgida). Seriya ranglari `--chart-1…5`
 * (globals.css; yorug' va qorong'i mavzu uchun alohida tekshirilgan palitra). Har grafik ostida jadval ko'rinishi.
 */

export interface SeriesDef {
  key: string;
  label: string;
  color: string;
  values: number[];
}

const W = 640;
const H = 240;
const PAD = { left: 48, right: 16, top: 16, bottom: 30 };
const plotW = W - PAD.left - PAD.right;
const plotH = H - PAD.top - PAD.bottom;

/** O'q uchun «toza» yuqori chegara va 4 bo'lak (0 / 5 / 10 / 15 / 20 kabi). */
export function niceScale(max: number): { top: number; ticks: number[] } {
  if (max <= 0) return { top: 4, ticks: [0, 1, 2, 3, 4] };
  const rough = max / 4;
  const power = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * power).find((s) => s >= rough) ?? 10 * power;
  const niceStep = Math.max(1, Math.ceil(step));
  return { top: niceStep * 4, ticks: [0, 1, 2, 3, 4].map((i) => i * niceStep) };
}

/** Ko'p nuqtada X yorliqlari ~6 tadan oshmasin (birinchi va oxirgisi doim). */
function labelIndexes(count: number, max = 6): Set<number> {
  if (count <= max) return new Set(Array.from({ length: count }, (_, i) => i));
  const step = (count - 1) / (max - 1);
  return new Set(Array.from({ length: max }, (_, i) => Math.round(i * step)));
}

function Axes({ ticks, top, labels, format }: { ticks: number[]; top: number; labels: string[]; format: (n: number) => string }) {
  const shown = labelIndexes(labels.length);
  const band = plotW / Math.max(1, labels.length);
  return (
    <g aria-hidden="true">
      {ticks.map((tick) => {
        const y = PAD.top + plotH - (tick / top) * plotH;
        return (
          <g key={tick}>
            <line x1={PAD.left} x2={W - PAD.right} y1={y} y2={y} stroke="var(--border)" strokeWidth={1} />
            <text x={PAD.left - 8} y={y + 4} textAnchor="end" className="fill-muted text-[11px] tabular-nums">
              {format(tick)}
            </text>
          </g>
        );
      })}
      {labels.map((label, i) =>
        shown.has(i) ? (
          <text key={i} x={PAD.left + band * i + band / 2} y={H - 8} textAnchor="middle" className="fill-muted text-[11px]">
            {label}
          </text>
        ) : null,
      )}
    </g>
  );
}

/** Ustun: tagi to'g'ri, uchi 4 px yumaloq. */
function columnPath(x: number, y: number, width: number, height: number, round: boolean): string {
  if (height <= 0) return "";
  const r = round ? Math.min(4, width / 2, height) : 0;
  return `M${x},${y + height}V${y + r}Q${x},${y} ${x + r},${y}H${x + width - r}Q${x + width},${y} ${x + width},${y + r}V${y + height}Z`;
}

function Frame({ title, desc, children, table, legend }: { title: string; desc: string; children: ReactNode; table: ReactNode; legend?: ReactNode }) {
  return (
    <figure className="min-w-0">
      {legend}
      <ChartHover>
        <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${title}. ${desc}`} className="block h-auto w-full overflow-visible">
          {children}
        </svg>
      </ChartHover>
      {table}
    </figure>
  );
}

export function Legend({ series }: { series: { key: string; label: string; color: string; line?: boolean }[] }) {
  return (
    <ul className="mb-2 flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted">
      {series.map((s) => (
        <li key={s.key} className="inline-flex items-center gap-2">
          <span aria-hidden="true" className={s.line ? "inline-block h-0.5 w-4 rounded-full" : "inline-block size-3 rounded-[3px]"} style={{ background: s.color }} />
          {s.label}
        </li>
      ))}
    </ul>
  );
}

export function DataTable({ caption, name, head, rows }: { caption: string; name: string; head: string[]; rows: (string | number)[][] }) {
  return (
    <details className="mt-2 text-sm print:hidden">
      <summary className="inline-flex min-h-11 cursor-pointer items-center text-muted hover:text-ink">{caption}</summary>
      {/* Aylanadigan maydon klaviatura bilan ham ochiladi (Tab → strelkalar). */}
      <div className="max-h-72 overflow-auto rounded-md focus-visible:outline-2 focus-visible:outline-primary" tabIndex={0} role="region" aria-label={`${name}: ${caption}`}>
        <table className="w-full text-left tabular-nums">
          <thead>
            <tr className="border-b border-line">
              {head.map((cell) => (
                <th key={cell} scope="col" className="py-1.5 pr-4 font-medium">
                  {cell}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, i) => (
              <tr key={i} className="border-b border-line/60">
                {row.map((cell, j) => (j === 0 ? <th key={j} scope="row" className="py-1 pr-4 font-normal">{cell}</th> : <td key={j} className="py-1 pr-4">{cell}</td>))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}

/** Bitta seriyali ustunli grafik (masalan, har bo'lakda yangi ro'yxatdan o'tganlar). */
export function ColumnChart({ title, desc, labels, tips, values, color, format, tableCaption, valueLabel }: {
  title: string;
  desc: string;
  labels: string[];
  tips: string[];
  values: number[];
  color: string;
  format: (n: number) => string;
  tableCaption: string;
  valueLabel: string;
}) {
  const { top, ticks } = niceScale(Math.max(0, ...values));
  const band = plotW / Math.max(1, values.length);
  const width = Math.min(24, Math.max(2, band - 2));
  const peak = values.indexOf(Math.max(...values));
  return (
    <Frame title={title} desc={desc} table={<DataTable caption={tableCaption} name={title} head={["", valueLabel]} rows={values.map((v, i) => [tips[i] ?? labels[i] ?? "", format(v)])} />}>
      <Axes ticks={ticks} top={top} labels={labels} format={format} />
      {values.map((value, i) => {
        const h = (value / top) * plotH;
        const x = PAD.left + band * i + (band - width) / 2;
        return (
          <g key={i} data-tip={`${tips[i] ?? labels[i]}\n${color}\t${valueLabel}\t${format(value)}`}>
            <rect x={PAD.left + band * i} y={PAD.top} width={band} height={plotH} fill="transparent" />
            <path d={columnPath(x, PAD.top + plotH - h, width, h, true)} fill={color} />
          </g>
        );
      })}
      {values[peak]! > 0 && (
        <text x={PAD.left + band * peak + band / 2} y={PAD.top + plotH - (values[peak]! / top) * plotH - 6} textAnchor="middle" className="fill-ink text-[11px] font-medium tabular-nums">
          {format(values[peak]!)}
        </text>
      )}
    </Frame>
  );
}

/** Chiziqli grafik (bitta o'q): 1 seriya — yengil maydon bilan; bir nechta — legend bilan. Oxirgi qiymat yozib qo'yiladi. */
export function LineChart({ title, desc, labels, tips, series, format, tableCaption }: {
  title: string;
  desc: string;
  labels: string[];
  tips: string[];
  series: SeriesDef[];
  format: (n: number) => string;
  tableCaption: string;
}) {
  const { top, ticks } = niceScale(Math.max(0, ...series.flatMap((s) => s.values)));
  const count = labels.length;
  const band = plotW / Math.max(1, count);
  const x = (i: number) => PAD.left + band * i + band / 2;
  const y = (v: number) => PAD.top + plotH - (v / top) * plotH;
  const single = series.length === 1;
  return (
    <Frame
      title={title}
      desc={desc}
      legend={single ? undefined : <Legend series={series.map((s) => ({ ...s, line: true }))} />}
      table={<DataTable caption={tableCaption} name={title} head={["", ...series.map((s) => s.label)]} rows={labels.map((_, i) => [tips[i] ?? labels[i] ?? "", ...series.map((s) => format(s.values[i] ?? 0))])} />}
    >
      <Axes ticks={ticks} top={top} labels={labels} format={format} />
      {series.map((s) => {
        const points = s.values.map((v, i) => `${x(i)},${y(v)}`).join(" ");
        const last = s.values.length - 1;
        return (
          <g key={s.key}>
            {single && count > 1 && <polygon points={`${x(0)},${PAD.top + plotH} ${points} ${x(last)},${PAD.top + plotH}`} fill={s.color} opacity={0.1} />}
            {count > 1 ? (
              <polyline points={points} fill="none" stroke={s.color} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
            ) : null}
            {last >= 0 && <circle cx={x(last)} cy={y(s.values[last]!)} r={4} fill={s.color} stroke="var(--surface)" strokeWidth={2} />}
          </g>
        );
      })}
      {single && series[0] && series[0].values.length > 0 && (
        <text x={x(count - 1) - 6} y={y(series[0].values[count - 1]!) - 10} textAnchor="end" className="fill-ink text-[11px] font-medium tabular-nums">
          {format(series[0].values[count - 1]!)}
        </text>
      )}
      {/* Kursor X ni topadi: har bo'lak uchun to'liq balandlikdagi shaffof nishon — barcha seriyalar qiymati. */}
      {labels.map((_, i) => (
        <rect
          key={i}
          x={PAD.left + band * i}
          y={PAD.top}
          width={band}
          height={plotH}
          fill="transparent"
          data-tip={[tips[i] ?? labels[i], ...series.map((s) => `${s.color}\t${s.label}\t${format(s.values[i] ?? 0)}`)].join("\n")}
        />
      ))}
    </Frame>
  );
}

/** Ustma-ust ustunlar (masalan, modullar bo'yicha ishlar): segmentlar orasida 2 px yuza oralig'i, legend doim. */
export function StackedColumns({ title, desc, labels, tips, series, format, tableCaption, totalLabel }: {
  title: string;
  desc: string;
  labels: string[];
  tips: string[];
  series: SeriesDef[];
  format: (n: number) => string;
  tableCaption: string;
  totalLabel: string;
}) {
  const totals = labels.map((_, i) => series.reduce((sum, s) => sum + (s.values[i] ?? 0), 0));
  const { top, ticks } = niceScale(Math.max(0, ...totals));
  const band = plotW / Math.max(1, labels.length);
  const width = Math.min(24, Math.max(2, band - 2));
  return (
    <Frame
      title={title}
      desc={desc}
      legend={<Legend series={series} />}
      table={
        <DataTable
          name={title}
          caption={tableCaption}
          head={["", ...series.map((s) => s.label), totalLabel]}
          rows={labels.map((_, i) => [tips[i] ?? labels[i] ?? "", ...series.map((s) => format(s.values[i] ?? 0)), format(totals[i]!)])}
        />
      }
    >
      <Axes ticks={ticks} top={top} labels={labels} format={format} />
      {labels.map((_, i) => {
        let base = PAD.top + plotH;
        const x = PAD.left + band * i + (band - width) / 2;
        const visible = series.filter((s) => (s.values[i] ?? 0) > 0);
        return (
          <g key={i} data-tip={[tips[i] ?? labels[i], ...series.map((s) => `${s.color}\t${s.label}\t${format(s.values[i] ?? 0)}`), `\t${totalLabel}\t${format(totals[i]!)}`].join("\n")}>
            <rect x={PAD.left + band * i} y={PAD.top} width={band} height={plotH} fill="transparent" />
            {visible.map((s, j) => {
              const h = ((s.values[i] ?? 0) / top) * plotH;
              const gap = j < visible.length - 1 && h > 3 ? 2 : 0;
              const yTop = base - h;
              const path = columnPath(x, yTop + (j === visible.length - 1 ? 0 : gap), width, h - gap, j === visible.length - 1);
              base = yTop;
              return <path key={s.key} d={path} fill={s.color} />;
            })}
          </g>
        );
      })}
    </Frame>
  );
}

/** Gorizontal ustunlar ro'yxati (taqsimot): HTML — uzun guruh nomlari ham o'qiladi; qiymat ustun uchida. */
export function BarList({ items, color, format, empty, label }: { items: { label: string; n: number }[]; color: string; format: (n: number) => string; empty: string; label: string }) {
  if (items.length === 0) return <p className="text-[0.95rem] text-muted">{empty}</p>;
  const max = Math.max(1, ...items.map((item) => item.n));
  return (
    <ul aria-label={label} className="grid gap-2">
      {items.map((item) => (
        <li key={item.label} className="grid grid-cols-[minmax(0,10rem)_1fr] items-center gap-3 text-sm sm:grid-cols-[minmax(0,14rem)_1fr]">
          <span className="truncate" title={item.label}>
            {item.label}
          </span>
          <span className="flex items-center gap-2">
            <span aria-hidden="true" className="block h-3 rounded-r-[4px]" style={{ width: `${Math.max(2, (item.n / max) * 100)}%`, maxWidth: "calc(100% - 3.5rem)", background: color }} />
            <span className="tabular-nums font-medium">{format(item.n)}</span>
          </span>
        </li>
      ))}
    </ul>
  );
}
