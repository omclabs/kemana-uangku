import { signedFmt, cellFmt, totalFmt } from '../../lib/format';
import { trimCompactDecimals } from '../../lib/format';
import { WEEKDAYS } from '../../lib/dateUtils';

function chartLabel(value: number): string {
  const abs = Math.abs(value);
  const minus = Math.round(value) < 0 ? '-' : '';
  if (abs >= 1_000_000) return `${minus}${trimCompactDecimals(abs / 1_000_000, 1)} jt`;
  if (abs >= 1_000) return `${minus}${Math.round(abs / 1_000)} rb`;
  return `${minus}${Math.round(abs)}`;
}

export interface MonthStat {
  year: number;
  month: number;
  label: string;
  deposit: number;
  withdrawal: number;
  balance: number;
}

export interface DayCell {
  date: Date;
  day: number;
  inMonth: boolean;
  isToday: boolean;
  deposit: number;
  withdrawal: number;
}

export interface WeekRange {
  key: string;
  label: string;
  start: Date;
  end: Date;
  deposit: number;
  withdrawal: number;
}

export interface YearMonth {
  year: number;
  month: number;
  label: string;
  range: string;
  deposit: number;
  withdrawal: number;
  weeks: WeekRange[];
}


const CHART_LEFT = 40;
const CHART_WIDTH = 264;
const CHART_HEIGHT = 110;
const CHART_BOTTOM = 46;

function niceScale(max: number): number {
  if (max <= 0) return 1_000_000;
  const magnitude = Math.pow(10, Math.floor(Math.log10(max)));
  const normalized = max / magnitude;
  return (normalized <= 1 ? 1 : normalized <= 2 ? 2 : normalized <= 5 ? 5 : 10) * magnitude;
}

function YAxis({ scale }: { scale: number }) {
  return (
    <>
      {[0, 0.25, 0.5, 0.75, 1].map((fraction) => (
        <g key={fraction}>
          <line x1={CHART_LEFT} y1={CHART_HEIGHT - fraction * CHART_HEIGHT} x2={CHART_LEFT + CHART_WIDTH} y2={CHART_HEIGHT - fraction * CHART_HEIGHT} stroke="var(--line)" strokeWidth="1" />
          <text x={CHART_LEFT - 4} y={CHART_HEIGHT - fraction * CHART_HEIGHT + 3.5} textAnchor="end" fontSize="9.5" fill="var(--muted)" fontFamily="inherit">
            {chartLabel(scale * fraction)}
          </text>
        </g>
      ))}
    </>
  );
}

export function LineChart({ stats }: { stats: MonthStat[] }) {
  if (stats.length === 0) return null;

  const maxBalance = Math.max(...stats.map((stat) => stat.balance), 0);
  const scale = niceScale(maxBalance);
  const step = stats.length > 1 ? CHART_WIDTH / (stats.length - 1) : CHART_WIDTH;
  const points = stats.map((stat, index) => ({
    x: CHART_LEFT + index * step,
    y: CHART_HEIGHT - Math.max(0, stat.balance / scale) * CHART_HEIGHT,
    ...stat,
  }));
  const polyline = points.map((point) => `${point.x.toFixed(1)},${point.y.toFixed(1)}`).join(' ');
  const area = [
    ...points.map((point) => `${point.x.toFixed(1)},${point.y.toFixed(1)}`),
    `${(CHART_LEFT + CHART_WIDTH).toFixed(1)},${CHART_HEIGHT}`,
    `${CHART_LEFT},${CHART_HEIGHT}`,
  ].join(' ');

  return (
    <svg viewBox={`0 0 ${CHART_LEFT + CHART_WIDTH + 8} ${CHART_HEIGHT + CHART_BOTTOM}`} className="mx-auto w-full max-w-[370px] overflow-visible" role="img" aria-label="Tren saldo">
      <YAxis scale={scale} />
      <polygon points={area} fill="var(--accent)" opacity="0.1" />
      <polyline points={polyline} fill="none" stroke="var(--accent)" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
      {points.map((point, index) => (
        <circle key={index} cx={point.x} cy={point.y} r={4} fill={index === points.length - 1 ? 'var(--accent)' : 'var(--surface)'} stroke="var(--accent)" strokeWidth="2" />
      ))}
      {points.map((point, index) => (
        <g key={`label-${index}`}>
          <text x={point.x} y={CHART_HEIGHT + 16} textAnchor="middle" fontSize="10" fill="var(--muted)" fontFamily="inherit">{point.label}</text>
          <text x={point.x} y={CHART_HEIGHT + 30} textAnchor="middle" fontSize="10" fill="var(--accent)" fontFamily="inherit" fontWeight="700">{chartLabel(point.balance)}</text>
        </g>
      ))}
    </svg>
  );
}

export function BarChart({ stats }: { stats: MonthStat[] }) {
  if (stats.length === 0) return null;

  const maxValue = Math.max(...stats.flatMap((stat) => [stat.deposit, stat.withdrawal]), 0);
  const scale = niceScale(maxValue);
  const groupWidth = CHART_WIDTH / stats.length;
  const barWidth = Math.min(12, groupWidth / 3);
  const gap = 3;

  return (
    <svg viewBox={`0 0 ${CHART_LEFT + CHART_WIDTH + 8} ${CHART_HEIGHT + CHART_BOTTOM}`} className="mx-auto w-full max-w-[370px] overflow-visible" role="img" aria-label="Pemasukan dan pengeluaran per bulan">
      <YAxis scale={scale} />
      {stats.map((stat, index) => {
        const centerX = CHART_LEFT + index * groupWidth + groupWidth / 2;
        const depositHeight = Math.max(0, (stat.deposit / scale) * CHART_HEIGHT);
        const withdrawalHeight = Math.max(0, (stat.withdrawal / scale) * CHART_HEIGHT);
        return (
          <g key={index}>
            <rect x={centerX - barWidth - gap / 2} y={CHART_HEIGHT - depositHeight} width={barWidth} height={depositHeight} rx="2" fill="var(--income)" opacity="0.85" />
            <rect x={centerX + gap / 2} y={CHART_HEIGHT - withdrawalHeight} width={barWidth} height={withdrawalHeight} rx="2" fill="var(--expense)" opacity="0.85" />
            <text x={centerX} y={CHART_HEIGHT + 16} textAnchor="middle" fontSize="10" fill="var(--muted)" fontFamily="inherit">{stat.label}</text>
            <text x={centerX} y={CHART_HEIGHT + 29} textAnchor="middle" fontSize="9.5" fill="var(--income)" fontFamily="inherit" fontWeight="700">{chartLabel(stat.deposit)}</text>
            <text x={centerX} y={CHART_HEIGHT + 41} textAnchor="middle" fontSize="9.5" fill="var(--expense)" fontFamily="inherit" fontWeight="700">{chartLabel(stat.withdrawal)}</text>
          </g>
        );
      })}
    </svg>
  );
}

function SummaryRow({ income, expense, total }: { income: number; expense: number; total: number }) {
  const items = [
    { label: 'Masuk', value: totalFmt(income), cls: 'text-income' },
    { label: 'Keluar', value: totalFmt(expense), cls: 'text-expense' },
    { label: 'Selisih', value: total === 0 ? '0' : signedFmt(total).replace('Rp ', ''), cls: total >= 0 ? 'text-income' : 'text-expense' },
  ];
  return (
    <div className="grid grid-cols-3 gap-2 border-b border-line px-4 py-3">
      {items.map((item) => (
        <div key={item.label}>
          <p className="text-xs font-medium text-muted">{item.label}</p>
          <p className={`text-sm font-extrabold tabular-nums ${item.cls}`}>{item.value}</p>
        </div>
      ))}
    </div>
  );
}

export function CalendarView({ cells, summary }: { cells: DayCell[]; summary: { income: number; expense: number } }) {
  const total = summary.income - summary.expense;
  const weeks: DayCell[][] = [];
  for (let index = 0; index < cells.length; index += 7) {
    weeks.push(cells.slice(index, index + 7));
  }

  return (
    <div>
      <SummaryRow income={summary.income} expense={summary.expense} total={total} />

      <div className="grid grid-cols-7 border-b border-line bg-surface-2">
        {WEEKDAYS.map((weekday, index) => (
          <div key={weekday} className={`py-1.5 text-center text-xs font-bold ${index === 6 ? 'text-accent' : 'text-muted'}`}>
            {weekday}
          </div>
        ))}
      </div>

      {weeks.map((week, weekIndex) => (
        <div key={weekIndex} className="grid grid-cols-7 border-b border-line last:border-b-0">
          {week.map((cell, cellIndex) => {
            const net = cell.deposit - cell.withdrawal;
            return (
              <div
                key={cellIndex}
                className={`min-h-20 overflow-hidden px-1 py-1 ${cellIndex < 6 ? 'border-r border-line' : ''} ${cell.inMonth ? '' : 'opacity-40'} ${cell.isToday ? 'bg-surface-2' : ''}`}
              >
                {cell.isToday ? (
                  <span className="inline-flex h-5 min-w-5 items-center justify-center rounded bg-brand px-1 text-xs font-extrabold leading-none text-white">{cell.day}</span>
                ) : (
                  <span className={`block text-xs ${cell.inMonth ? 'font-bold' : 'font-medium'} ${cellIndex === 6 ? 'text-accent' : cell.inMonth ? 'text-ink' : 'text-muted'}`}>{cell.day}</span>
                )}
                {cell.deposit !== 0 && <p className="mt-0.5 text-right text-[10px] font-bold leading-tight tabular-nums text-income">{cellFmt(cell.deposit)}</p>}
                {cell.withdrawal !== 0 && <p className="text-right text-[10px] font-bold leading-tight tabular-nums text-expense">{cellFmt(cell.withdrawal)}</p>}
                {cell.deposit !== 0 && cell.withdrawal !== 0 && (
                  <p className="text-right text-[10px] leading-tight tabular-nums text-muted">{signedFmt(net).replace('Rp ', '')}</p>
                )}
              </div>
            );
          })}
        </div>
      ))}
    </div>
  );
}

export function MonthlyView({ months, expandedMonth }: { months: YearMonth[]; expandedMonth: number }) {
  const totalIncome = months.reduce((sum, month) => sum + month.deposit, 0);
  const totalExpenses = months.reduce((sum, month) => sum + month.withdrawal, 0);
  const totalNet = totalIncome - totalExpenses;
  const today = new Date();

  const monthRow = (month: YearMonth, expanded: boolean) => {
    const net = month.deposit - month.withdrawal;
    return (
      <div className={`flex items-start gap-3 border-b border-line px-4 py-3 ${expanded ? 'bg-surface-2' : ''}`}>
        <div className="min-w-0 flex-1">
          <p className={`text-sm text-ink ${expanded ? 'font-extrabold' : 'font-bold'}`}>{month.label}</p>
          {expanded && <p className="text-xs font-medium text-muted">{month.range}</p>}
        </div>
        <p className={`w-28 text-right text-xs font-bold tabular-nums ${month.deposit > 0 ? 'text-income' : 'text-muted'}`}>Rp {totalFmt(month.deposit)}</p>
        <div className="w-28 text-right">
          <p className={`text-xs font-bold tabular-nums ${month.withdrawal > 0 ? 'text-expense' : 'text-muted'}`}>Rp {totalFmt(month.withdrawal)}</p>
          <p className={`text-xs font-semibold tabular-nums ${net > 0 ? 'text-income' : 'text-muted'}`}>{signedFmt(net)}</p>
        </div>
      </div>
    );
  };

  return (
    <div>
      <SummaryRow income={totalIncome} expense={totalExpenses} total={totalNet} />

      <div className="flex items-center gap-3 border-b border-line bg-surface-2 px-4 py-1.5 text-xs font-bold text-muted">
        <span className="flex-1" />
        <span className="w-28 text-right">Masuk</span>
        <span className="w-28 text-right">Keluar · Selisih</span>
      </div>

      {months.map((month) => {
        const expanded = month.month === expandedMonth;
        if (!expanded) return <div key={month.month}>{monthRow(month, false)}</div>;

        return (
          <div key={month.month}>
            {monthRow(month, true)}
            {month.weeks.map((week) => {
              const net = week.deposit - week.withdrawal;
              const current = today >= week.start && today <= week.end;
              return (
                <div key={week.key} className={`flex items-center gap-3 border-b border-line py-2.5 pl-7 pr-4 ${current ? 'bg-expense-soft' : ''}`}>
                  <p className={`min-w-0 flex-1 whitespace-nowrap text-xs ${current ? 'font-bold text-ink' : 'font-semibold text-muted'}`}>{week.label}</p>
                  <p className={`w-28 text-right text-xs font-bold tabular-nums ${week.deposit > 0 ? 'text-income' : 'text-muted'}`}>Rp {totalFmt(week.deposit)}</p>
                  <div className="w-28 text-right">
                    <p className={`text-xs font-bold tabular-nums ${week.withdrawal > 0 ? 'text-expense' : 'text-ink'}`}>Rp {totalFmt(week.withdrawal)}</p>
                    <p className="text-xs font-semibold tabular-nums text-muted">{signedFmt(net)}</p>
                  </div>
                </div>
              );
            })}
          </div>
        );
      })}
    </div>
  );
}
