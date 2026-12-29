import { useEffect, useState } from 'react';
import {
  Activity,
  AreaChart as AreaChartIcon,
  BarChart3,
  ChevronLeft,
  ChevronRight,
  LayoutGrid,
  PieChart as PieChartIcon,
  Utensils,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Line,
  Pie,
  PieChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  Treemap,
  XAxis,
  YAxis,
} from 'recharts';
import { Language, PeriodGranularity, UI_TEXT } from '../i18n/translations';
import {
  AccountSnapshotSlice,
  CashFlowSeriesPoint,
  CategoryExpenseSlice,
  ExpenseScope,
  PaymentMethodExpenseSlice,
} from '../services/financeMath';
import { MonthlySummary } from '../types/finance';
import {
  addDaysISO,
  addMonthsToCompetence,
  formatCompetenceFullLocalized,
  formatDayLabelLocalized,
  formatWeekRangeLocalized,
  getWeekBoundsISO,
  todayISO,
} from '../utils/dates';
import { formatPercentage } from '../utils/labels';
import { formatCentsBRL, formatCentsCompact } from '../utils/money';

type ExpenseChartType = 'donut' | 'bars' | 'treemap';
type ExpenseDimension = 'category' | 'payment';
type FlowChartType = 'bars' | 'area' | 'line';
type DetailTab = 'payment' | 'accounts' | 'balance';

const STORAGE_KEYS = {
  expenseType: 'finplan_expense_chart_type',
  expenseDim: 'finplan_expense_dim',
  flowType: 'finplan_flow_chart_type',
  detailTab: 'finplan_detail_tab',
};

function readStored<T extends string>(
  key: string,
  allowed: readonly T[],
  fallback: T
): T {
  try {
    const val = window.localStorage.getItem(key) as T | null;
    if (val && allowed.includes(val)) return val;
  } catch {
    // ignore storage errors
  }
  return fallback;
}

interface ResumoViewProps {
  lang: Language;
  isDark: boolean;
  granularity: PeriodGranularity;
  onChangeGranularity: (g: PeriodGranularity) => void;
  anchorDateISO: string;
  onChangeAnchorDate: (nextISO: string) => void;
  monthKey: string;
  onChangeMonth: (next: string) => void;
  anchorYear: number;
  onChangeAnchorYear: (year: number) => void;
  expenseScope: ExpenseScope;
  onChangeExpenseScope: (scope: ExpenseScope) => void;
  summary: MonthlySummary;
  cashFlowSeries: CashFlowSeriesPoint[];
  categoryExpenses: CategoryExpenseSlice[];
  paymentMethodExpenses: PaymentMethodExpenseSlice[];
  accountSnapshots: AccountSnapshotSlice[];
  hasBenefitAccount: boolean;
  nextBenefitCredit?: { competenceMonth: string; amountCents: number } | null;
  onInspectCategory: (categoryId: string) => void;
  onInspectAccount: (accountId: string) => void;
  onOpenBenefitLedger: () => void;
  onOpenGoals: () => void;
}

interface BreakdownItem {
  id: string;
  name: string;
  color: string;
  totalCents: number;
  totalReais: number;
  percentage: number;
  count: number;
  clickable: boolean;
}

function CashFlowTooltip({
  active,
  payload,
  label,
  lang,
  showNet,
}: {
  active?: boolean;
  payload?: Array<{ payload?: CashFlowSeriesPoint }>;
  label?: string;
  lang: Language;
  showNet?: boolean;
}) {
  if (!active || !payload || payload.length === 0) return null;
  const pt = payload[0].payload;
  if (!pt) return null;
  const t = UI_TEXT[lang].charts;
  return (
    <div className="bg-[#FAF6EE] dark:bg-[#1F2128] border border-[#DFD6C5] dark:border-[#363A46] rounded-xl px-3.5 py-2.5 shadow-sm text-xs">
      <p className="font-semibold text-[#1F211B] dark:text-[#F1F2F4] mb-1.5">
        {label}
      </p>
      <div className="space-y-1 tabular-nums">
        <div className="flex items-center justify-between gap-4">
          <span className="text-[#625F53] dark:text-[#A1A5B0]">{t.income}</span>
          <span className="font-mono font-medium text-[#2E6F40] dark:text-[#6EE792]">
            {formatCentsBRL(pt.receitasCents)}
          </span>
        </div>
        <div className="flex items-center justify-between gap-4">
          <span className="text-[#625F53] dark:text-[#A1A5B0]">{t.expense}</span>
          <span className="font-mono font-medium text-[#B91C1C] dark:text-[#F87171]">
            {formatCentsBRL(pt.despesasCents)}
          </span>
        </div>
        {showNet && (
          <>
            <div className="border-t border-[#DFD6C5] dark:border-[#2E313B] my-1 pt-1 flex items-center justify-between gap-4">
              <span className="text-[#625F53] dark:text-[#A1A5B0]">
                {t.netMonth}
              </span>
              <span
                className={`font-mono font-semibold ${
                  pt.saldoCents >= 0
                    ? 'text-[#2E6F40] dark:text-[#6EE792]'
                    : 'text-[#B91C1C] dark:text-[#F87171]'
                }`}
              >
                {formatCentsBRL(pt.saldoCents)}
              </span>
            </div>
            <div className="flex items-center justify-between gap-4">
              <span className="text-[#625F53] dark:text-[#A1A5B0]">
                {t.netCumulative}
              </span>
              <span className="font-mono font-medium text-[#1F211B] dark:text-[#F1F2F4]">
                {formatCentsBRL(pt.saldoAcumuladoCents)}
              </span>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

function BreakdownTooltip({
  active,
  payload,
  lang,
}: {
  active?: boolean;
  payload?: Array<{ payload?: BreakdownItem }>;
  lang: Language;
}) {
  const item = payload?.[0]?.payload;
  if (!active || !item) return null;
  const t = UI_TEXT[lang].ledger;
  return (
    <div className="bg-[#FAF6EE] dark:bg-[#1F2128] border border-[#DFD6C5] dark:border-[#363A46] rounded-xl px-3 py-2 shadow-sm text-xs">
      <p className="font-semibold text-[#1F211B] dark:text-[#F1F2F4]">
        {item.name}
      </p>
      <p className="font-mono font-medium text-[#1F211B] dark:text-[#F1F2F4] mt-0.5 tabular-nums">
        {formatCentsBRL(item.totalCents)} ({formatPercentage(item.percentage, 1)})
      </p>
      <p className="text-[#625F53] dark:text-[#A1A5B0] mt-0.5 tabular-nums">
        {item.count} {item.count === 1 ? t.singleCount : t.pluralCount}
      </p>
    </div>
  );
}

function AccountSnapshotTooltip({
  active,
  payload,
  lang,
}: {
  active?: boolean;
  payload?: Array<{ payload?: AccountSnapshotSlice }>;
  lang: Language;
}) {
  const item = payload?.[0]?.payload;
  if (!active || !item) return null;
  const t = UI_TEXT[lang].charts;
  return (
    <div className="bg-[#FAF6EE] dark:bg-[#1F2128] border border-[#DFD6C5] dark:border-[#363A46] rounded-xl px-3.5 py-2.5 shadow-sm text-xs">
      <p className="font-semibold text-[#1F211B] dark:text-[#F1F2F4] mb-1.5">
        {item.name}
      </p>
      <div className="space-y-1 tabular-nums">
        <div className="flex items-center justify-between gap-4">
          <span className="text-[#625F53] dark:text-[#A1A5B0]">
            {t.realized}
          </span>
          <span className="font-mono font-medium text-[#1F211B] dark:text-[#F1F2F4]">
            {formatCentsBRL(item.realizedCents)}
          </span>
        </div>
        <div className="flex items-center justify-between gap-4">
          <span className="text-[#625F53] dark:text-[#A1A5B0]">
            {t.projected}
          </span>
          <span className="font-mono font-medium text-[#3F5A36] dark:text-[#93C5FD]">
            {formatCentsBRL(item.projectedCents)}
          </span>
        </div>
      </div>
    </div>
  );
}

interface CustomTreemapNodeProps {
  x?: number;
  y?: number;
  width?: number;
  height?: number;
  id?: string;
  name?: string;
  color?: string;
  totalCents?: number;
  percentage?: number;
  clickable?: boolean;
  isDark: boolean;
  onSelectId?: (id: string) => void;
}

function CustomTreemapNode({
  x = 0,
  y = 0,
  width = 0,
  height = 0,
  id,
  name,
  color,
  totalCents,
  percentage,
  clickable,
  isDark,
  onSelectId,
}: CustomTreemapNodeProps) {
  if (width <= 4 || height <= 4) return null;
  const showName = width >= 66 && height >= 36;
  const showValue = width >= 72 && height >= 52;
  const strokeColor = isDark ? '#16171B' : '#FAF6EE';
  const canClick = Boolean(clickable && id && onSelectId);
  return (
    <g
      onClick={canClick ? () => onSelectId?.(id as string) : undefined}
      style={{ cursor: canClick ? 'pointer' : 'default' }}
    >
      <rect
        x={x + 1.5}
        y={y + 1.5}
        width={Math.max(0, width - 3)}
        height={Math.max(0, height - 3)}
        rx={8}
        ry={8}
        fill={color ?? '#3F5A36'}
        stroke={strokeColor}
        strokeWidth={2}
        opacity={0.92}
      />
      {showName && (
        <text
          x={x + 10}
          y={y + 20}
          fill="#FAF6EE"
          fontSize={12}
          fontWeight={600}
        >
          {name && name.length > Math.floor((width - 18) / 7)
            ? `${name.slice(0, Math.max(3, Math.floor((width - 22) / 7)))}…`
            : name}
        </text>
      )}
      {showValue && typeof totalCents === 'number' && (
        <text
          x={x + 10}
          y={y + 37}
          fill="#F3EDE2"
          fontSize={11}
          fontFamily="monospace"
          opacity={0.92}
        >
          {formatCentsCompact(totalCents)} · {formatPercentage(percentage ?? 0, 0)}
        </text>
      )}
    </g>
  );
}

const GRANULARITY_ORDER: PeriodGranularity[] = ['day', 'week', 'month', 'year'];
const SCOPE_ORDER: ExpenseScope[] = ['all', 'main', 'benefit'];

export function ResumoView({
  lang,
  isDark,
  granularity,
  onChangeGranularity,
  anchorDateISO,
  onChangeAnchorDate,
  monthKey,
  onChangeMonth,
  anchorYear,
  onChangeAnchorYear,
  expenseScope,
  onChangeExpenseScope,
  summary,
  cashFlowSeries,
  categoryExpenses,
  paymentMethodExpenses,
  accountSnapshots,
  hasBenefitAccount,
  nextBenefitCredit = null,
  onInspectCategory,
  onInspectAccount,
  onOpenBenefitLedger,
  onOpenGoals,
}: ResumoViewProps) {
  const t = UI_TEXT[lang];
  const today = todayISO();

  const [expenseChartType, setExpenseChartType] = useState<ExpenseChartType>(
    () =>
      readStored(
        STORAGE_KEYS.expenseType,
        ['donut', 'bars', 'treemap'] as const,
        'donut'
      )
  );
  const [expenseDim, setExpenseDim] = useState<ExpenseDimension>(() =>
    readStored(STORAGE_KEYS.expenseDim, ['category', 'payment'] as const, 'category')
  );
  const [flowChartType, setFlowChartType] = useState<FlowChartType>(() =>
    readStored(STORAGE_KEYS.flowType, ['bars', 'area', 'line'] as const, 'bars')
  );
  const [detailTab, setDetailTab] = useState<DetailTab>(() =>
    readStored(
      STORAGE_KEYS.detailTab,
      ['payment', 'accounts', 'balance'] as const,
      'payment'
    )
  );

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEYS.expenseType, expenseChartType);
      window.localStorage.setItem(STORAGE_KEYS.expenseDim, expenseDim);
      window.localStorage.setItem(STORAGE_KEYS.flowType, flowChartType);
      window.localStorage.setItem(STORAGE_KEYS.detailTab, detailTab);
    } catch {
      // ignore storage errors
    }
  }, [expenseChartType, expenseDim, flowChartType, detailTab]);

  const totalCashExpensePlanned =
    summary.cashExpensePaidCents + summary.cashExpensePendingCents;

  const breakdownItems: BreakdownItem[] =
    expenseDim === 'category'
      ? categoryExpenses.slice(0, 8).map((c) => ({
          id: c.categoryId,
          name: c.name,
          color: c.color,
          totalCents: c.totalCents,
          totalReais: c.totalCents / 100,
          percentage: c.percentage,
          count: c.count,
          clickable: c.categoryId !== 'uncategorized',
        }))
      : paymentMethodExpenses.map((p) => ({
          id: p.method,
          name: p.name,
          color: p.color,
          totalCents: p.totalCents,
          totalReais: p.totalCents / 100,
          percentage: p.percentage,
          count: p.count,
          clickable: false,
        }));

  const totalBreakdownCents = (
    expenseDim === 'category' ? categoryExpenses : paymentMethodExpenses
  ).reduce((sum, item) => sum + item.totalCents, 0);

  const totalPaymentCents = paymentMethodExpenses.reduce(
    (sum, item) => sum + item.totalCents,
    0
  );

  const handleBreakdownClick = (item: BreakdownItem) => {
    if (expenseDim === 'category' && item.clickable) {
      onInspectCategory(item.id);
    }
  };

  const periodContextLabel =
    granularity === 'day'
      ? t.period.labelDay
      : granularity === 'week'
        ? t.period.labelWeek
        : granularity === 'year'
          ? t.period.labelYear
          : t.period.labelMonth;

  const periodHeading = (() => {
    if (granularity === 'day') {
      return formatDayLabelLocalized(anchorDateISO, lang);
    }
    if (granularity === 'week') {
      const bounds = getWeekBoundsISO(anchorDateISO);
      return formatWeekRangeLocalized(bounds.start, bounds.end, lang);
    }
    if (granularity === 'year') {
      return String(anchorYear);
    }
    return formatCompetenceFullLocalized(monthKey, lang);
  })();

  const handleStep = (delta: number) => {
    if (granularity === 'day') {
      onChangeAnchorDate(addDaysISO(anchorDateISO, delta));
    } else if (granularity === 'week') {
      onChangeAnchorDate(addDaysISO(anchorDateISO, delta * 7));
    } else if (granularity === 'year') {
      onChangeAnchorYear(anchorYear + delta);
    } else {
      onChangeMonth(addMonthsToCompetence(monthKey, delta));
    }
  };

  const showTodayShortcut =
    (granularity === 'day' && anchorDateISO !== today) ||
    (granularity === 'week' &&
      getWeekBoundsISO(anchorDateISO).start !== getWeekBoundsISO(today).start);

  const breakdownSubtitle =
    expenseScope === 'benefit'
      ? t.charts.byCategorySubBenefit
      : expenseScope === 'main'
        ? t.charts.byCategorySubMain
        : t.charts.byCategorySubAll;

  const emptyBreakdownText =
    expenseScope === 'benefit'
      ? t.charts.noExpensesBenefit
      : expenseScope === 'main'
        ? t.charts.noExpensesMain
        : t.charts.noExpenses;

  const flowSubtitle =
    granularity === 'year'
      ? t.charts.cashFlowYearSub
      : expenseScope === 'benefit'
        ? t.charts.cashFlowSubBenefit
        : expenseScope === 'main'
          ? t.charts.cashFlowSubMain
          : t.charts.cashFlowSubAll;

  const gridColor = isDark ? '#282A33' : '#DFD6C5';
  const tickColor = isDark ? '#A1A5B0' : '#625F53';
  const cursorFill = isDark ? '#23262F' : '#E8EDE2';
  const incomeColor = isDark ? '#34D399' : '#3F5A36';
  const expenseColor = isDark ? '#F87171' : '#B91C1C';
  const netColor = isDark ? '#60A5FA' : '#3B5C78';
  const projectedColor = isDark ? '#94A3B8' : '#6B8E5E';

  const scopeLabel = (s: ExpenseScope) =>
    s === 'all'
      ? t.charts.scopeAll
      : s === 'main'
        ? t.charts.scopeMain
        : t.charts.scopeBenefit;

  return (
    <div className="space-y-6">
      {/* Seletor de granularidade (Dia | Semana | Mês | Ano) + navegação */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2.5">
            <div
              role="tablist"
              aria-label={periodContextLabel}
              className="inline-flex p-0.5 rounded-xl bg-[#E8E0D1] dark:bg-[#1F2128] border border-[#DFD6C5] dark:border-[#282A33]"
            >
              {GRANULARITY_ORDER.map((g) => (
                <button
                  key={g}
                  role="tab"
                  type="button"
                  aria-selected={granularity === g}
                  onClick={() => onChangeGranularity(g)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                    granularity === g
                      ? 'bg-[#FAF6EE] dark:bg-[#2B2E39] text-[#1F211B] dark:text-[#F1F2F4] shadow-xs'
                      : 'text-[#625F53] dark:text-[#A1A5B0] hover:text-[#1F211B] dark:hover:text-[#F1F2F4]'
                  }`}
                >
                  {t.period[g]}
                </button>
              ))}
            </div>

            {showTodayShortcut && (
              <button
                type="button"
                onClick={() => onChangeAnchorDate(today)}
                className="text-xs font-medium text-[#3F5A36] dark:text-[#93C5FD] hover:underline underline-offset-4 cursor-pointer whitespace-nowrap"
              >
                {t.period.today}
              </button>
            )}
          </div>

          <div>
            <p className="text-xs text-[#625F53] dark:text-[#A1A5B0]">
              {periodContextLabel}
            </p>
            <div className="mt-1 inline-flex items-center gap-2">
              <button
                type="button"
                onClick={() => handleStep(-1)}
                aria-label={t.period.prev}
                className="h-9 w-9 inline-flex items-center justify-center rounded-lg bg-[#FAF6EE] dark:bg-[#16171B] border border-[#DFD6C5] dark:border-[#282A33] text-[#625F53] dark:text-[#A1A5B0] hover:text-[#1F211B] dark:hover:text-[#F1F2F4] hover:border-[#C3CEB8] dark:hover:border-[#4A4F5E] cursor-pointer"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <h2 className="text-lg font-semibold text-[#1F211B] dark:text-[#F1F2F4] min-w-[180px] text-center">
                {periodHeading}
              </h2>
              <button
                type="button"
                onClick={() => handleStep(1)}
                aria-label={t.period.next}
                className="h-9 w-9 inline-flex items-center justify-center rounded-lg bg-[#FAF6EE] dark:bg-[#16171B] border border-[#DFD6C5] dark:border-[#282A33] text-[#625F53] dark:text-[#A1A5B0] hover:text-[#1F211B] dark:hover:text-[#F1F2F4] hover:border-[#C3CEB8] dark:hover:border-[#4A4F5E] cursor-pointer"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>

        <div className="text-left sm:text-right text-xs text-[#625F53] dark:text-[#A1A5B0] tabular-nums">
          <p>
            {t.period.realizedCashBalance}:{' '}
            <span
              className={`font-mono font-semibold ${
                summary.realizedCashBalanceCents >= 0
                  ? 'text-[#1F211B] dark:text-[#F1F2F4]'
                  : 'text-[#B91C1C] dark:text-[#F87171]'
              }`}
            >
              {formatCentsBRL(summary.realizedCashBalanceCents)}
            </span>
          </p>
          {(summary.cashIncomePendingCents > 0 ||
            summary.cashExpensePendingCents > 0) && (
            <p className="mt-0.5 text-[11px]">
              {lang === 'en'
                ? 'After pending:'
                : 'Previsto após pendentes:'}{' '}
              <span
                className={`font-mono font-medium ${
                  summary.realizedCashBalanceCents +
                    summary.cashIncomePendingCents -
                    summary.cashExpensePendingCents >=
                  0
                    ? 'text-[#3F5A36] dark:text-[#93C5FD]'
                    : 'text-[#B91C1C] dark:text-[#F87171]'
                }`}
              >
                {formatCentsBRL(
                  summary.realizedCashBalanceCents +
                    summary.cashIncomePendingCents -
                    summary.cashExpensePendingCents
                )}
              </span>
            </p>
          )}
        </div>
      </div>

      {/* KPIs do período */}
      <section
        aria-label={periodContextLabel}
        className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-3.5"
      >
        <article className="bg-[#FAF6EE] dark:bg-[#16171B] border border-[#DFD6C5] dark:border-[#282A33] rounded-xl p-4">
          <p className="text-xs font-medium text-[#625F53] dark:text-[#A1A5B0]">
            {t.kpi.cashIncome}
          </p>
          <p className="mt-2 font-mono text-xl font-semibold text-[#2E6F40] dark:text-[#6EE792] tabular-nums">
            {formatCentsBRL(summary.cashIncomePaidCents)}
          </p>
          <p className="mt-1.5 text-[11px] text-[#625F53] dark:text-[#A1A5B0] tabular-nums">
            {summary.cashIncomePendingCents > 0
              ? `${t.kpi.pendingSub} ${formatCentsBRL(summary.cashIncomePendingCents)}`
              : t.kpi.noPendingVoucher}
          </p>
        </article>

        <article className="bg-[#FAF6EE] dark:bg-[#16171B] border border-[#DFD6C5] dark:border-[#282A33] rounded-xl p-4">
          <p className="text-xs font-medium text-[#625F53] dark:text-[#A1A5B0]">
            {t.kpi.paidExpenses}
          </p>
          <p className="mt-2 font-mono text-xl font-semibold text-[#1F211B] dark:text-[#F1F2F4] tabular-nums">
            {formatCentsBRL(summary.cashExpensePaidCents)}
          </p>
          <p className="mt-1.5 text-[11px] text-[#625F53] dark:text-[#A1A5B0] tabular-nums">
            {t.kpi.plannedTotal} {formatCentsBRL(totalCashExpensePlanned)}
          </p>
        </article>

        <article className="bg-[#FAF6EE] dark:bg-[#16171B] border border-[#DFD6C5] dark:border-[#282A33] rounded-xl p-4">
          <p className="text-xs font-medium text-[#625F53] dark:text-[#A1A5B0]">
            {t.kpi.pendingExpenses}
          </p>
          <p className="mt-2 font-mono text-xl font-semibold text-[#B45309] dark:text-[#FBBF24] tabular-nums">
            {formatCentsBRL(summary.cashExpensePendingCents)}
          </p>
          <p className="mt-1.5 text-[11px] text-[#625F53] dark:text-[#A1A5B0]">
            {summary.cashExpensePendingCents > 0
              ? t.kpi.notLeftBalance
              : t.kpi.noOpenBills}
          </p>
        </article>

        <article className="bg-[#FAF6EE] dark:bg-[#16171B] border border-[#DFD6C5] dark:border-[#282A33] rounded-xl p-4">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-medium text-[#625F53] dark:text-[#A1A5B0]">
              {t.kpi.savedGoals}
            </p>
            <button
              type="button"
              onClick={onOpenGoals}
              className="text-[11px] font-medium text-[#3F5A36] dark:text-[#93C5FD] hover:underline cursor-pointer"
            >
              {t.kpi.see}
            </button>
          </div>
          <p className="mt-2 font-mono text-xl font-semibold text-[#3F5A36] dark:text-[#93C5FD] tabular-nums">
            {formatCentsBRL(summary.netSavedToGoalsCents)}
          </p>
          <p className="mt-1.5 text-[11px] text-[#625F53] dark:text-[#A1A5B0] tabular-nums">
            {t.kpi.totalAccumulated} {formatCentsBRL(summary.totalGoalsBalanceCents)}
          </p>
        </article>

        <article className="bg-[#E8EDE2] dark:bg-[#22252E] border border-[#C3CEB8] dark:border-[#3B3F4D] rounded-xl p-4">
          <p className="text-xs font-medium text-[#23331E] dark:text-[#E5E7EB]">
            {t.kpi.freeSurplus}
          </p>
          <p
            className={`mt-2 font-mono text-xl font-semibold tabular-nums ${
              summary.freeSurplusPlannedCents >= 0
                ? 'text-[#23331E] dark:text-[#F1F2F4]'
                : 'text-[#B91C1C] dark:text-[#F87171]'
            }`}
          >
            {formatCentsBRL(summary.freeSurplusPlannedCents)}
          </p>
          <p className="mt-1.5 text-[11px] text-[#455640] dark:text-[#B8BCC6]">
            {t.kpi.surplusDesc}
          </p>
        </article>
      </section>

      {/* Bloco separado: Vale-alimentação */}
      {hasBenefitAccount && (
        <section className="bg-[#FAF6EE] dark:bg-[#16171B] border border-[#DFD6C5] dark:border-[#282A33] rounded-xl px-5 py-4 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <Utensils
              className="h-4 w-4 text-[#4F6272] dark:text-[#8FB0CC] shrink-0"
              aria-hidden="true"
            />
            <div className="min-w-0">
              <p className="text-sm font-medium text-[#1F211B] dark:text-[#F1F2F4]">
                {t.kpi.benefitTitle}
              </p>
              <p className="text-xs text-[#625F53] dark:text-[#A1A5B0] mt-0.5 tabular-nums">
                {t.kpi.benefitCredit} {formatCentsBRL(summary.benefitIncomeCents)}
                {summary.benefitIncomePendingCents > 0 && (
                  <>
                    {' '}
                    <span className="text-[#B45309] dark:text-[#FBBF24]">
                      ({t.kpi.pendingSub}{' '}
                      {formatCentsBRL(summary.benefitIncomePendingCents)})
                    </span>
                  </>
                )}
                <span aria-hidden="true"> · </span>
                {t.kpi.benefitPaid}{' '}
                {formatCentsBRL(summary.benefitExpensePaidCents)}
                {summary.benefitExpensePendingCents > 0 && (
                  <>
                    <span aria-hidden="true"> · </span>
                    {t.kpi.pendingSub}{' '}
                    {formatCentsBRL(summary.benefitExpensePendingCents)}
                  </>
                )}
                {summary.benefitIncomeCents === 0 &&
                  summary.benefitExpensePaidCents === 0 &&
                  summary.benefitExpensePendingCents === 0 &&
                  nextBenefitCredit && (
                    <>
                      <span aria-hidden="true"> · </span>
                      <span className="text-[#3F5A36] dark:text-[#93C5FD] font-medium">
                        {t.kpi.benefitNextCredit}{' '}
                        {formatCentsBRL(nextBenefitCredit.amountCents)} (
                        {formatCompetenceFullLocalized(
                          nextBenefitCredit.competenceMonth,
                          lang
                        )}
                        )
                      </span>
                    </>
                  )}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-4 shrink-0">
            <div className="text-right">
              <p className="text-[11px] text-[#625F53] dark:text-[#A1A5B0]">
                {t.kpi.benefitBalance}
              </p>
              <p className="font-mono text-base font-semibold text-[#4F6272] dark:text-[#8FB0CC] tabular-nums">
                {formatCentsBRL(summary.realizedBenefitBalanceCents)}
              </p>
              {summary.projectedBenefitBalanceCents !==
                summary.realizedBenefitBalanceCents && (
                <p className="text-[11px] text-[#625F53] dark:text-[#A1A5B0] tabular-nums">
                  {t.kpi.benefitProjected}{' '}
                  <span className="font-mono font-medium text-[#1F211B] dark:text-[#F1F2F4]">
                    {formatCentsBRL(summary.projectedBenefitBalanceCents)}
                  </span>
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={onOpenBenefitLedger}
              className="text-xs font-medium text-[#3F5A36] dark:text-[#93C5FD] hover:underline underline-offset-4 cursor-pointer whitespace-nowrap"
            >
              {t.kpi.statement}
            </button>
          </div>
        </section>
      )}

      {/* Barra de filtro de escopo dos gráficos (Tudo | Sem vale | Só vale) */}
      {hasBenefitAccount && (
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <span className="text-xs font-medium text-[#625F53] dark:text-[#A1A5B0]">
            {t.charts.filterLabel}
          </span>
          <div
            role="tablist"
            aria-label={t.charts.filterLabel}
            className="inline-flex p-0.5 rounded-xl bg-[#E8E0D1] dark:bg-[#1F2128] border border-[#DFD6C5] dark:border-[#282A33]"
          >
            {SCOPE_ORDER.map((s) => (
              <button
                key={s}
                role="tab"
                type="button"
                aria-selected={expenseScope === s}
                onClick={() => onChangeExpenseScope(s)}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  expenseScope === s
                    ? 'bg-[#FAF6EE] dark:bg-[#2B2E39] text-[#1F211B] dark:text-[#F1F2F4] shadow-xs'
                    : 'text-[#625F53] dark:text-[#A1A5B0] hover:text-[#1F211B] dark:hover:text-[#F1F2F4]'
                }`}
              >
                {scopeLabel(s)}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Linha 1: 2 gráficos principais com alternadores de tipo */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        {/* Gráfico 1: Despesas (por categoria ou por forma de pagamento) · Rosca | Barras | Mapa */}
        <section className="lg:col-span-5 bg-[#FAF6EE] dark:bg-[#16171B] border border-[#DFD6C5] dark:border-[#282A33] rounded-xl p-5 flex flex-col">
          <div className="flex flex-wrap items-start justify-between gap-2 mb-3">
            <div className="min-w-0">
              <h3 className="text-base font-semibold text-[#1F211B] dark:text-[#F1F2F4]">
                {expenseDim === 'category'
                  ? t.charts.byCategory
                  : t.charts.byPayment}
              </h3>
              <p className="text-xs text-[#625F53] dark:text-[#A1A5B0] mt-0.5">
                {breakdownSubtitle}
              </p>
            </div>
            <div
              role="group"
              aria-label={t.charts.byCategory}
              className="inline-flex p-0.5 rounded-lg bg-[#E8E0D1] dark:bg-[#1F2128] border border-[#DFD6C5] dark:border-[#282A33] shrink-0"
            >
              {(
                [
                  { id: 'donut', label: t.charts.typeDonut, Icon: PieChartIcon },
                  { id: 'bars', label: t.charts.typeBars, Icon: BarChart3 },
                  { id: 'treemap', label: t.charts.typeTreemap, Icon: LayoutGrid },
                ] as const
              ).map(({ id, label, Icon }) => (
                <button
                  key={id}
                  type="button"
                  title={label}
                  aria-label={label}
                  aria-pressed={expenseChartType === id}
                  onClick={() => setExpenseChartType(id)}
                  className={`h-7 w-7 inline-flex items-center justify-center rounded-md transition-colors cursor-pointer ${
                    expenseChartType === id
                      ? 'bg-[#FAF6EE] dark:bg-[#2B2E39] text-[#1F211B] dark:text-[#F1F2F4] shadow-xs'
                      : 'text-[#625F53] dark:text-[#A1A5B0] hover:text-[#1F211B] dark:hover:text-[#F1F2F4]'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                </button>
              ))}
            </div>
          </div>

          <div className="mb-3 flex items-center justify-between gap-2">
            <div
              role="tablist"
              className="inline-flex p-0.5 rounded-lg bg-[#EFE9DC] dark:bg-[#1E2027] border border-[#DFD6C5] dark:border-[#282A33]"
            >
              <button
                role="tab"
                type="button"
                aria-selected={expenseDim === 'category'}
                onClick={() => setExpenseDim('category')}
                className={`px-2.5 py-1 text-[11px] font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  expenseDim === 'category'
                    ? 'bg-[#FAF6EE] dark:bg-[#2B2E39] text-[#1F211B] dark:text-[#F1F2F4] shadow-xs'
                    : 'text-[#625F53] dark:text-[#A1A5B0] hover:text-[#1F211B] dark:hover:text-[#F1F2F4]'
                }`}
              >
                {t.charts.dimCategory}
              </button>
              <button
                role="tab"
                type="button"
                aria-selected={expenseDim === 'payment'}
                onClick={() => setExpenseDim('payment')}
                className={`px-2.5 py-1 text-[11px] font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  expenseDim === 'payment'
                    ? 'bg-[#FAF6EE] dark:bg-[#2B2E39] text-[#1F211B] dark:text-[#F1F2F4] shadow-xs'
                    : 'text-[#625F53] dark:text-[#A1A5B0] hover:text-[#1F211B] dark:hover:text-[#F1F2F4]'
                }`}
              >
                {t.charts.dimPayment}
              </button>
            </div>

            {breakdownItems.length > 0 && (
              <span className="font-mono text-xs font-semibold text-[#1F211B] dark:text-[#F1F2F4] tabular-nums">
                {formatCentsBRL(totalBreakdownCents)}
              </span>
            )}
          </div>

          {breakdownItems.length === 0 ? (
            <div className="flex-1 min-h-[220px] flex items-center justify-center text-sm text-[#625F53] dark:text-[#A1A5B0] text-center px-4">
              {emptyBreakdownText}
            </div>
          ) : expenseChartType === 'donut' ? (
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-center flex-1">
              <div className="sm:col-span-5 h-[196px] relative">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={breakdownItems.slice(0, 6)}
                      dataKey="totalCents"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={50}
                      outerRadius={76}
                      paddingAngle={2}
                      strokeWidth={0}
                      onClick={(_d, index: number) => {
                        const item = breakdownItems[index];
                        if (item) handleBreakdownClick(item);
                      }}
                      className={
                        expenseDim === 'category'
                          ? 'cursor-pointer focus:outline-none'
                          : 'focus:outline-none'
                      }
                    >
                      {breakdownItems.slice(0, 6).map((slice) => (
                        <Cell key={slice.id} fill={slice.color} />
                      ))}
                    </Pie>
                    <Tooltip content={<BreakdownTooltip lang={lang} />} />
                  </PieChart>
                </ResponsiveContainer>
                <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center px-2">
                  <span className="text-[11px] text-[#625F53] dark:text-[#A1A5B0]">
                    {t.charts.total}
                  </span>
                  <span className="font-mono text-xs font-semibold text-[#1F211B] dark:text-[#F1F2F4] tabular-nums">
                    {formatCentsCompact(totalBreakdownCents)}
                  </span>
                </div>
              </div>

              <div className="sm:col-span-7 space-y-1.5 max-h-[220px] overflow-y-auto table-scroll pr-1">
                {breakdownItems.slice(0, 6).map((slice) => (
                  <button
                    key={slice.id}
                    type="button"
                    disabled={!slice.clickable}
                    onClick={() => handleBreakdownClick(slice)}
                    className={`w-full text-left px-2 py-1.5 rounded-lg transition-colors ${
                      slice.clickable
                        ? 'hover:bg-[#EFE9DC] dark:hover:bg-[#23262F] cursor-pointer'
                        : 'cursor-default'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="flex items-center gap-2 min-w-0 font-medium text-[#1F211B] dark:text-[#F1F2F4]">
                        <span
                          className="h-2.5 w-2.5 rounded-xs shrink-0"
                          style={{ backgroundColor: slice.color }}
                          aria-hidden="true"
                        />
                        <span className="truncate">{slice.name}</span>
                      </span>
                      <span className="font-mono text-[#625F53] dark:text-[#A1A5B0] tabular-nums shrink-0">
                        {formatPercentage(slice.percentage, 0)}
                      </span>
                    </div>
                    <div className="mt-1 flex items-center justify-between gap-2">
                      <div className="h-1.5 flex-1 bg-[#E8E0D1] dark:bg-[#282A33] rounded-full overflow-hidden">
                        <div
                          className="h-full rounded-full"
                          style={{
                            width: `${Math.min(100, slice.percentage)}%`,
                            backgroundColor: slice.color,
                          }}
                        />
                      </div>
                      <span className="font-mono text-[11px] text-[#625F53] dark:text-[#A1A5B0] tabular-nums shrink-0">
                        {formatCentsBRL(slice.totalCents)}
                      </span>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          ) : expenseChartType === 'bars' ? (
            <div className="flex-1 min-h-[220px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={breakdownItems.slice(0, 7)}
                  layout="vertical"
                  margin={{ top: 4, right: 16, left: 4, bottom: 4 }}
                >
                  <CartesianGrid
                    strokeDasharray="3 3"
                    horizontal={false}
                    stroke={gridColor}
                  />
                  <XAxis
                    type="number"
                    axisLine={false}
                    tickLine={false}
                    tick={{ fill: tickColor, fontSize: 11 }}
                    tickFormatter={(v) =>
                      formatCentsCompact(Math.round(Number(v) * 100))
                    }
                  />
                  <YAxis
                    type="category"
                    dataKey="name"
                    width={96}
                    axisLine={false}
                    tickLine={false}
                    tick={{ fill: tickColor, fontSize: 11 }}
                    tickFormatter={(val: string) =>
                      val.length > 13 ? `${val.slice(0, 12)}…` : val
                    }
                  />
                  <Tooltip
                    cursor={{ fill: cursorFill, opacity: 0.7 }}
                    content={<BreakdownTooltip lang={lang} />}
                  />
                  <Bar
                    dataKey="totalReais"
                    radius={[0, 6, 6, 0]}
                    maxBarSize={24}
                    onClick={(_d, index: number) => {
                      const item = breakdownItems[index];
                      if (item) handleBreakdownClick(item);
                    }}
                    className={
                      expenseDim === 'category' ? 'cursor-pointer' : undefined
                    }
                  >
                    {breakdownItems.slice(0, 7).map((entry) => (
                      <Cell key={entry.id} fill={entry.color} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="flex-1 min-h-[220px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <Treemap
                  data={breakdownItems.map((item) => ({
                    ...item,
                    size: item.totalCents,
                  }))}
                  dataKey="size"
                  aspectRatio={4 / 3}
                  stroke={isDark ? '#16171B' : '#FAF6EE'}
                  isAnimationActive={false}
                  content={
                    <CustomTreemapNode
                      isDark={isDark}
                      onSelectId={
                        expenseDim === 'category' ? onInspectCategory : undefined
                      }
                    />
                  }
                >
                  <Tooltip content={<BreakdownTooltip lang={lang} />} />
                </Treemap>
              </ResponsiveContainer>
            </div>
          )}

          {expenseDim === 'category' && breakdownItems.length > 0 && (
            <p className="mt-2.5 text-[11px] text-[#625F53] dark:text-[#A1A5B0]">
              {t.charts.seeTransactionsHint}
            </p>
          )}
        </section>

        {/* Gráfico 2: Fluxo mensal · Barras | Área | Linhas */}
        <section className="lg:col-span-7 bg-[#FAF6EE] dark:bg-[#16171B] border border-[#DFD6C5] dark:border-[#282A33] rounded-xl p-5 flex flex-col">
          <div className="flex flex-wrap items-start justify-between gap-2 mb-3">
            <div>
              <h3 className="text-base font-semibold text-[#1F211B] dark:text-[#F1F2F4]">
                {granularity === 'year'
                  ? `${t.charts.cashFlow} · ${anchorYear}`
                  : t.charts.cashFlow}
              </h3>
              <p className="text-xs text-[#625F53] dark:text-[#A1A5B0] mt-0.5">
                {flowSubtitle}
              </p>
            </div>

            <div
              role="group"
              aria-label={t.charts.cashFlow}
              className="inline-flex p-0.5 rounded-lg bg-[#E8E0D1] dark:bg-[#1F2128] border border-[#DFD6C5] dark:border-[#282A33] shrink-0"
            >
              {(
                [
                  { id: 'bars', label: t.charts.typeBars, Icon: BarChart3 },
                  { id: 'area', label: t.charts.typeArea, Icon: AreaChartIcon },
                  { id: 'line', label: t.charts.typeLine, Icon: Activity },
                ] as const
              ).map(({ id, label, Icon }) => (
                <button
                  key={id}
                  type="button"
                  title={label}
                  aria-label={label}
                  aria-pressed={flowChartType === id}
                  onClick={() => setFlowChartType(id)}
                  className={`h-7 w-7 inline-flex items-center justify-center rounded-md transition-colors cursor-pointer ${
                    flowChartType === id
                      ? 'bg-[#FAF6EE] dark:bg-[#2B2E39] text-[#1F211B] dark:text-[#F1F2F4] shadow-xs'
                      : 'text-[#625F53] dark:text-[#A1A5B0] hover:text-[#1F211B] dark:hover:text-[#F1F2F4]'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-4 text-xs text-[#625F53] dark:text-[#A1A5B0] mb-3">
            <span className="inline-flex items-center gap-1.5">
              <span
                className="h-2.5 w-2.5 rounded-xs"
                style={{ backgroundColor: incomeColor }}
                aria-hidden="true"
              />
              {t.charts.income}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span
                className="h-2.5 w-2.5 rounded-xs"
                style={{ backgroundColor: expenseColor }}
                aria-hidden="true"
              />
              {t.charts.expense}
            </span>
            {flowChartType === 'line' && (
              <span className="inline-flex items-center gap-1.5">
                <span
                  className="h-0.5 w-3.5 rounded-full"
                  style={{ backgroundColor: netColor }}
                  aria-hidden="true"
                />
                {t.charts.netMonth}
              </span>
            )}
          </div>

          <div className="h-[250px] w-full flex-1">
            <ResponsiveContainer width="100%" height="100%">
              {flowChartType === 'bars' ? (
                <BarChart
                  data={cashFlowSeries}
                  margin={{ top: 10, right: 8, left: 0, bottom: 0 }}
                  barGap={granularity === 'year' ? 2 : 6}
                >
                  <CartesianGrid
                    strokeDasharray="3 3"
                    vertical={false}
                    stroke={gridColor}
                  />
                  <XAxis
                    dataKey="label"
                    axisLine={false}
                    tickLine={false}
                    tick={{ fill: tickColor, fontSize: 11 }}
                  />
                  <YAxis
                    width={70}
                    axisLine={false}
                    tickLine={false}
                    tick={{ fill: tickColor, fontSize: 11 }}
                    tickFormatter={(v) =>
                      formatCentsCompact(Math.round(Number(v) * 100))
                    }
                  />
                  <Tooltip
                    cursor={{ fill: cursorFill, opacity: 0.7 }}
                    content={<CashFlowTooltip lang={lang} showNet />}
                  />
                  <Bar
                    dataKey="receitas"
                    name={t.charts.income}
                    fill={incomeColor}
                    radius={[4, 4, 0, 0]}
                    maxBarSize={granularity === 'year' ? 18 : 28}
                  />
                  <Bar
                    dataKey="despesas"
                    name={t.charts.expense}
                    fill={expenseColor}
                    radius={[4, 4, 0, 0]}
                    maxBarSize={granularity === 'year' ? 18 : 28}
                  />
                </BarChart>
              ) : flowChartType === 'area' ? (
                <AreaChart
                  data={cashFlowSeries}
                  margin={{ top: 10, right: 12, left: 0, bottom: 0 }}
                >
                  <defs>
                    <linearGradient id="fpIncomeGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor={incomeColor} stopOpacity={0.35} />
                      <stop offset="95%" stopColor={incomeColor} stopOpacity={0.02} />
                    </linearGradient>
                    <linearGradient id="fpExpenseGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor={expenseColor} stopOpacity={0.3} />
                      <stop offset="95%" stopColor={expenseColor} stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid
                    strokeDasharray="3 3"
                    vertical={false}
                    stroke={gridColor}
                  />
                  <XAxis
                    dataKey="label"
                    axisLine={false}
                    tickLine={false}
                    tick={{ fill: tickColor, fontSize: 11 }}
                  />
                  <YAxis
                    width={70}
                    axisLine={false}
                    tickLine={false}
                    tick={{ fill: tickColor, fontSize: 11 }}
                    tickFormatter={(v) =>
                      formatCentsCompact(Math.round(Number(v) * 100))
                    }
                  />
                  <Tooltip content={<CashFlowTooltip lang={lang} showNet />} />
                  <Area
                    type="monotone"
                    dataKey="receitas"
                    stroke={incomeColor}
                    strokeWidth={2}
                    fill="url(#fpIncomeGrad)"
                    activeDot={{ r: 5 }}
                  />
                  <Area
                    type="monotone"
                    dataKey="despesas"
                    stroke={expenseColor}
                    strokeWidth={2}
                    fill="url(#fpExpenseGrad)"
                    activeDot={{ r: 5 }}
                  />
                </AreaChart>
              ) : (
                <ComposedChart
                  data={cashFlowSeries}
                  margin={{ top: 10, right: 12, left: 0, bottom: 0 }}
                >
                  <CartesianGrid
                    strokeDasharray="3 3"
                    vertical={false}
                    stroke={gridColor}
                  />
                  <XAxis
                    dataKey="label"
                    axisLine={false}
                    tickLine={false}
                    tick={{ fill: tickColor, fontSize: 11 }}
                  />
                  <YAxis
                    width={70}
                    axisLine={false}
                    tickLine={false}
                    tick={{ fill: tickColor, fontSize: 11 }}
                    tickFormatter={(v) =>
                      formatCentsCompact(Math.round(Number(v) * 100))
                    }
                  />
                  <ReferenceLine y={0} stroke={gridColor} />
                  <Tooltip
                    cursor={{ fill: cursorFill, opacity: 0.5 }}
                    content={<CashFlowTooltip lang={lang} showNet />}
                  />
                  <Bar
                    dataKey="receitas"
                    fill={incomeColor}
                    opacity={0.78}
                    radius={[4, 4, 0, 0]}
                    maxBarSize={granularity === 'year' ? 14 : 22}
                  />
                  <Bar
                    dataKey="despesas"
                    fill={expenseColor}
                    opacity={0.78}
                    radius={[4, 4, 0, 0]}
                    maxBarSize={granularity === 'year' ? 14 : 22}
                  />
                  <Line
                    type="monotone"
                    dataKey="saldo"
                    stroke={netColor}
                    strokeWidth={2.5}
                    dot={{ r: 4, fill: netColor, strokeWidth: 0 }}
                    activeDot={{ r: 6 }}
                  />
                </ComposedChart>
              )}
            </ResponsiveContainer>
          </div>
        </section>
      </div>

      {/* Linha 2: Visão detalhada (Formas de pagamento | Saldo por conta | Saldo líquido) */}
      <section className="bg-[#FAF6EE] dark:bg-[#16171B] border border-[#DFD6C5] dark:border-[#282A33] rounded-xl p-5">
        <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
          <div>
            <h3 className="text-base font-semibold text-[#1F211B] dark:text-[#F1F2F4]">
              {t.charts.detailTitle}
            </h3>
            <p className="text-xs text-[#625F53] dark:text-[#A1A5B0] mt-0.5">
              {detailTab === 'payment'
                ? t.charts.detailSubPayment
                : detailTab === 'accounts'
                  ? t.charts.detailSubAccounts
                  : t.charts.detailSubBalance}
            </p>
          </div>

          <div
            role="tablist"
            aria-label={t.charts.detailTitle}
            className="inline-flex p-0.5 rounded-xl bg-[#E8E0D1] dark:bg-[#1F2128] border border-[#DFD6C5] dark:border-[#282A33] max-w-full overflow-x-auto table-scroll"
          >
            {(
              [
                { id: 'payment', label: t.charts.tabPayment },
                { id: 'accounts', label: t.charts.tabAccounts },
                { id: 'balance', label: t.charts.tabBalance },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                role="tab"
                type="button"
                aria-selected={detailTab === tab.id}
                onClick={() => setDetailTab(tab.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  detailTab === tab.id
                    ? 'bg-[#FAF6EE] dark:bg-[#2B2E39] text-[#1F211B] dark:text-[#F1F2F4] shadow-xs'
                    : 'text-[#625F53] dark:text-[#A1A5B0] hover:text-[#1F211B] dark:hover:text-[#F1F2F4]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {detailTab === 'payment' ? (
          paymentMethodExpenses.length === 0 ? (
            <div className="min-h-[160px] flex items-center justify-center text-sm text-[#625F53] dark:text-[#A1A5B0] text-center">
              {emptyBreakdownText}
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
              <div className="lg:col-span-7 h-[220px]">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={paymentMethodExpenses.map((p) => ({
                      id: p.method,
                      name: p.name,
                      color: p.color,
                      totalCents: p.totalCents,
                      totalReais: p.totalCents / 100,
                      percentage: p.percentage,
                      count: p.count,
                      clickable: false,
                    }))}
                    layout="vertical"
                    margin={{ top: 4, right: 18, left: 6, bottom: 4 }}
                  >
                    <CartesianGrid
                      strokeDasharray="3 3"
                      horizontal={false}
                      stroke={gridColor}
                    />
                    <XAxis
                      type="number"
                      axisLine={false}
                      tickLine={false}
                      tick={{ fill: tickColor, fontSize: 11 }}
                      tickFormatter={(v) =>
                        formatCentsCompact(Math.round(Number(v) * 100))
                      }
                    />
                    <YAxis
                      type="category"
                      dataKey="name"
                      width={118}
                      axisLine={false}
                      tickLine={false}
                      tick={{ fill: tickColor, fontSize: 12 }}
                    />
                    <Tooltip
                      cursor={{ fill: cursorFill, opacity: 0.7 }}
                      content={<BreakdownTooltip lang={lang} />}
                    />
                    <Bar
                      dataKey="totalReais"
                      radius={[0, 6, 6, 0]}
                      maxBarSize={26}
                    >
                      {paymentMethodExpenses.map((entry) => (
                        <Cell key={entry.method} fill={entry.color} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>

              <div className="lg:col-span-5 divide-y divide-[#DFD6C5] dark:divide-[#282A33]">
                {paymentMethodExpenses.map((pm) => (
                  <div
                    key={pm.method}
                    className="py-2.5 flex items-center justify-between gap-3 text-xs"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className="h-2.5 w-2.5 rounded-xs shrink-0"
                        style={{ backgroundColor: pm.color }}
                        aria-hidden="true"
                      />
                      <div className="min-w-0">
                        <p className="font-medium text-[#1F211B] dark:text-[#F1F2F4] truncate">
                          {pm.name}
                        </p>
                        <p className="text-[11px] text-[#625F53] dark:text-[#A1A5B0] tabular-nums">
                          {pm.count}{' '}
                          {pm.count === 1
                            ? t.ledger.singleCount
                            : t.ledger.pluralCount}
                          {' · '}
                          {formatPercentage(pm.percentage, 1)}
                        </p>
                      </div>
                    </div>
                    <span className="font-mono font-semibold text-[#1F211B] dark:text-[#F1F2F4] tabular-nums shrink-0">
                      {formatCentsBRL(pm.totalCents)}
                    </span>
                  </div>
                ))}
                <div className="pt-2.5 flex items-center justify-between gap-3 text-xs">
                  <span className="font-medium text-[#625F53] dark:text-[#A1A5B0]">
                    {t.charts.total}
                  </span>
                  <span className="font-mono font-semibold text-[#1F211B] dark:text-[#F1F2F4] tabular-nums">
                    {formatCentsBRL(totalPaymentCents)}
                  </span>
                </div>
              </div>
            </div>
          )
        ) : detailTab === 'accounts' ? (
          accountSnapshots.length === 0 ? (
            <div className="min-h-[160px] flex items-center justify-center text-sm text-[#625F53] dark:text-[#A1A5B0] text-center">
              {t.charts.noAccounts}
            </div>
          ) : (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-4 text-xs text-[#625F53] dark:text-[#A1A5B0]">
                <span className="inline-flex items-center gap-1.5">
                  <span
                    className="h-2.5 w-2.5 rounded-xs"
                    style={{ backgroundColor: incomeColor }}
                    aria-hidden="true"
                  />
                  {t.charts.realized}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span
                    className="h-2.5 w-2.5 rounded-xs"
                    style={{ backgroundColor: projectedColor }}
                    aria-hidden="true"
                  />
                  {t.charts.projected}
                </span>
              </div>

              <div className="h-[240px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={accountSnapshots}
                    margin={{ top: 10, right: 12, left: 0, bottom: 4 }}
                    barGap={6}
                  >
                    <CartesianGrid
                      strokeDasharray="3 3"
                      vertical={false}
                      stroke={gridColor}
                    />
                    <XAxis
                      dataKey="name"
                      axisLine={false}
                      tickLine={false}
                      tick={{ fill: tickColor, fontSize: 11 }}
                      tickFormatter={(val: string) =>
                        val.length > 14 ? `${val.slice(0, 13)}…` : val
                      }
                    />
                    <YAxis
                      width={74}
                      axisLine={false}
                      tickLine={false}
                      tick={{ fill: tickColor, fontSize: 11 }}
                      tickFormatter={(v) =>
                        formatCentsCompact(Math.round(Number(v) * 100))
                      }
                    />
                    <ReferenceLine y={0} stroke={gridColor} />
                    <Tooltip
                      cursor={{ fill: cursorFill, opacity: 0.7 }}
                      content={<AccountSnapshotTooltip lang={lang} />}
                    />
                    <Bar
                      dataKey="realized"
                      fill={incomeColor}
                      radius={[4, 4, 0, 0]}
                      maxBarSize={28}
                      onClick={(_d, index: number) => {
                        const acc = accountSnapshots[index];
                        if (acc) onInspectAccount(acc.accountId);
                      }}
                      className="cursor-pointer"
                    />
                    <Bar
                      dataKey="projected"
                      fill={projectedColor}
                      opacity={0.75}
                      radius={[4, 4, 0, 0]}
                      maxBarSize={28}
                      onClick={(_d, index: number) => {
                        const acc = accountSnapshots[index];
                        if (acc) onInspectAccount(acc.accountId);
                      }}
                      className="cursor-pointer"
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
              <p className="text-[11px] text-[#625F53] dark:text-[#A1A5B0]">
                {t.charts.seeTransactionsHint}
              </p>
            </div>
          )
        ) : (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-4 text-xs text-[#625F53] dark:text-[#A1A5B0]">
              <span className="inline-flex items-center gap-1.5">
                <span
                  className="h-2.5 w-2.5 rounded-xs"
                  style={{ backgroundColor: netColor }}
                  aria-hidden="true"
                />
                {t.charts.netCumulative}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span
                  className="h-2.5 w-2.5 rounded-xs"
                  style={{ backgroundColor: incomeColor }}
                  aria-hidden="true"
                />
                {t.charts.netMonth}
              </span>
            </div>

            <div className="h-[240px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart
                  data={cashFlowSeries}
                  margin={{ top: 10, right: 12, left: 0, bottom: 0 }}
                >
                  <defs>
                    <linearGradient id="fpCumGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor={netColor} stopOpacity={0.3} />
                      <stop offset="95%" stopColor={netColor} stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid
                    strokeDasharray="3 3"
                    vertical={false}
                    stroke={gridColor}
                  />
                  <XAxis
                    dataKey="label"
                    axisLine={false}
                    tickLine={false}
                    tick={{ fill: tickColor, fontSize: 11 }}
                  />
                  <YAxis
                    width={74}
                    axisLine={false}
                    tickLine={false}
                    tick={{ fill: tickColor, fontSize: 11 }}
                    tickFormatter={(v) =>
                      formatCentsCompact(Math.round(Number(v) * 100))
                    }
                  />
                  <ReferenceLine y={0} stroke={gridColor} />
                  <Tooltip
                    cursor={{ fill: cursorFill, opacity: 0.6 }}
                    content={<CashFlowTooltip lang={lang} showNet />}
                  />
                  <Area
                    type="monotone"
                    dataKey="saldoAcumulado"
                    stroke={netColor}
                    strokeWidth={2}
                    fill="url(#fpCumGrad)"
                  />
                  <Bar
                    dataKey="saldo"
                    radius={[4, 4, 0, 0]}
                    maxBarSize={granularity === 'year' ? 18 : 28}
                  >
                    {cashFlowSeries.map((pt) => (
                      <Cell
                        key={pt.monthKey}
                        fill={pt.saldoCents >= 0 ? incomeColor : expenseColor}
                      />
                    ))}
                  </Bar>
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
