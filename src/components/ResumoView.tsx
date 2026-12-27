import { ChevronLeft, ChevronRight, Utensils } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Language, PeriodGranularity, UI_TEXT } from '../i18n/translations';
import {
  CashFlowSeriesPoint,
  CategoryExpenseSlice,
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
  summary: MonthlySummary;
  cashFlowSeries: CashFlowSeriesPoint[];
  categoryExpenses: CategoryExpenseSlice[];
  hasBenefitAccount: boolean;
  onInspectCategory: (categoryId: string) => void;
  onOpenBenefitLedger: () => void;
  onOpenGoals: () => void;
}

function CashFlowTooltip({
  active,
  payload,
  label,
  lang,
}: {
  active?: boolean;
  payload?: Array<{ payload?: CashFlowSeriesPoint }>;
  label?: string;
  lang: Language;
}) {
  if (!active || !payload || payload.length === 0) return null;
  const pt = payload[0].payload;
  if (!pt) return null;
  const t = UI_TEXT[lang].charts;
  return (
    <div className="bg-white dark:bg-[#1B231A] border border-[#E2E5DF] dark:border-[#344332] rounded-xl px-3.5 py-2.5 shadow-sm text-xs">
      <p className="font-semibold text-[#161B15] dark:text-[#EAF0E7] mb-1.5">
        {label}
      </p>
      <div className="space-y-1 tabular-nums">
        <div className="flex items-center justify-between gap-4">
          <span className="text-[#5A6357] dark:text-[#9BA896]">{t.income}</span>
          <span className="font-mono font-medium text-[#2E6F40] dark:text-[#6EE792]">
            {formatCentsBRL(pt.receitasCents)}
          </span>
        </div>
        <div className="flex items-center justify-between gap-4">
          <span className="text-[#5A6357] dark:text-[#9BA896]">{t.expense}</span>
          <span className="font-mono font-medium text-[#B91C1C] dark:text-[#F87171]">
            {formatCentsBRL(pt.despesasCents)}
          </span>
        </div>
      </div>
    </div>
  );
}

function CategoryTooltip({
  active,
  payload,
  lang,
}: {
  active?: boolean;
  payload?: Array<{ payload?: CategoryExpenseSlice }>;
  lang: Language;
}) {
  const item = payload?.[0]?.payload;
  if (!active || !item) return null;
  const t = UI_TEXT[lang].ledger;
  return (
    <div className="bg-white dark:bg-[#1B231A] border border-[#E2E5DF] dark:border-[#344332] rounded-xl px-3 py-2 shadow-sm text-xs">
      <p className="font-semibold text-[#161B15] dark:text-[#EAF0E7]">
        {item.name}
      </p>
      <p className="font-mono font-medium text-[#161B15] dark:text-[#EAF0E7] mt-0.5 tabular-nums">
        {formatCentsBRL(item.totalCents)} ({formatPercentage(item.percentage, 1)})
      </p>
      <p className="text-[#5A6357] dark:text-[#9BA896] mt-0.5 tabular-nums">
        {item.count} {item.count === 1 ? t.singleCount : t.pluralCount}
      </p>
    </div>
  );
}

const GRANULARITY_ORDER: PeriodGranularity[] = ['day', 'week', 'month', 'year'];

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
  summary,
  cashFlowSeries,
  categoryExpenses,
  hasBenefitAccount,
  onInspectCategory,
  onOpenBenefitLedger,
  onOpenGoals,
}: ResumoViewProps) {
  const t = UI_TEXT[lang];
  const today = todayISO();
  const totalCashExpensePlanned =
    summary.cashExpensePaidCents + summary.cashExpensePendingCents;
  const totalCashExpenseForDonut = categoryExpenses.reduce(
    (sum, item) => sum + item.totalCents,
    0
  );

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

  const gridColor = isDark ? '#2A3428' : '#E2E5DF';
  const tickColor = isDark ? '#9BA896' : '#5A6357';
  const cursorFill = isDark ? '#22301E' : '#EEF2EC';

  return (
    <div className="space-y-6">
      {/* Seletor de granularidade (Dia | Semana | Mês | Ano) + navegação */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2.5">
            <div
              role="tablist"
              aria-label={periodContextLabel}
              className="inline-flex p-0.5 rounded-xl bg-[#EAECE7] dark:bg-[#1C241B] border border-[#E2E5DF] dark:border-[#2A3528]"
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
                      ? 'bg-white dark:bg-[#2A3926] text-[#161B15] dark:text-[#EAF0E7] shadow-xs'
                      : 'text-[#5A6357] dark:text-[#9BA896] hover:text-[#161B15] dark:hover:text-[#EAF0E7]'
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
                className="text-xs font-medium text-[#3F5A36] dark:text-[#86C976] hover:underline underline-offset-4 cursor-pointer"
              >
                {t.period.today}
              </button>
            )}
          </div>

          <div>
            <p className="text-xs text-[#5A6357] dark:text-[#9BA896]">
              {periodContextLabel}
            </p>
            <div className="mt-1 inline-flex items-center gap-2">
              <button
                type="button"
                onClick={() => handleStep(-1)}
                aria-label={t.period.prev}
                className="h-9 w-9 inline-flex items-center justify-center rounded-lg bg-white dark:bg-[#171E16] border border-[#E2E5DF] dark:border-[#2A3528] text-[#5A6357] dark:text-[#9BA896] hover:text-[#161B15] dark:hover:text-[#EAF0E7] hover:border-[#C8D4C2] dark:hover:border-[#496342] cursor-pointer"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <h2 className="text-lg font-semibold text-[#161B15] dark:text-[#EAF0E7] min-w-[180px] text-center">
                {periodHeading}
              </h2>
              <button
                type="button"
                onClick={() => handleStep(1)}
                aria-label={t.period.next}
                className="h-9 w-9 inline-flex items-center justify-center rounded-lg bg-white dark:bg-[#171E16] border border-[#E2E5DF] dark:border-[#2A3528] text-[#5A6357] dark:text-[#9BA896] hover:text-[#161B15] dark:hover:text-[#EAF0E7] hover:border-[#C8D4C2] dark:hover:border-[#496342] cursor-pointer"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>

        <p className="text-xs text-[#5A6357] dark:text-[#9BA896] tabular-nums">
          {t.period.realizedCashBalance}:{' '}
          <span
            className={`font-mono font-semibold ${
              summary.realizedCashBalanceCents >= 0
                ? 'text-[#161B15] dark:text-[#EAF0E7]'
                : 'text-[#B91C1C] dark:text-[#F87171]'
            }`}
          >
            {formatCentsBRL(summary.realizedCashBalanceCents)}
          </span>
        </p>
      </div>

      {/* KPIs do período */}
      <section
        aria-label={periodContextLabel}
        className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-3.5"
      >
        <article className="bg-white dark:bg-[#171E16] border border-[#E2E5DF] dark:border-[#2A3528] rounded-xl p-4">
          <p className="text-xs font-medium text-[#5A6357] dark:text-[#9BA896]">
            {t.kpi.cashIncome}
          </p>
          <p className="mt-2 font-mono text-xl font-semibold text-[#2E6F40] dark:text-[#6EE792] tabular-nums">
            {formatCentsBRL(summary.cashIncomePaidCents)}
          </p>
          <p className="mt-1.5 text-[11px] text-[#5A6357] dark:text-[#9BA896] tabular-nums">
            {summary.cashIncomePendingCents > 0
              ? `${t.kpi.pendingSub} ${formatCentsBRL(summary.cashIncomePendingCents)}`
              : t.kpi.noPendingVoucher}
          </p>
        </article>

        <article className="bg-white dark:bg-[#171E16] border border-[#E2E5DF] dark:border-[#2A3528] rounded-xl p-4">
          <p className="text-xs font-medium text-[#5A6357] dark:text-[#9BA896]">
            {t.kpi.paidExpenses}
          </p>
          <p className="mt-2 font-mono text-xl font-semibold text-[#161B15] dark:text-[#EAF0E7] tabular-nums">
            {formatCentsBRL(summary.cashExpensePaidCents)}
          </p>
          <p className="mt-1.5 text-[11px] text-[#5A6357] dark:text-[#9BA896] tabular-nums">
            {t.kpi.plannedTotal} {formatCentsBRL(totalCashExpensePlanned)}
          </p>
        </article>

        <article className="bg-white dark:bg-[#171E16] border border-[#E2E5DF] dark:border-[#2A3528] rounded-xl p-4">
          <p className="text-xs font-medium text-[#5A6357] dark:text-[#9BA896]">
            {t.kpi.pendingExpenses}
          </p>
          <p className="mt-2 font-mono text-xl font-semibold text-[#B45309] dark:text-[#FBBF24] tabular-nums">
            {formatCentsBRL(summary.cashExpensePendingCents)}
          </p>
          <p className="mt-1.5 text-[11px] text-[#5A6357] dark:text-[#9BA896]">
            {summary.cashExpensePendingCents > 0
              ? t.kpi.notLeftBalance
              : t.kpi.noOpenBills}
          </p>
        </article>

        <article className="bg-white dark:bg-[#171E16] border border-[#E2E5DF] dark:border-[#2A3528] rounded-xl p-4">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-medium text-[#5A6357] dark:text-[#9BA896]">
              {t.kpi.savedGoals}
            </p>
            <button
              type="button"
              onClick={onOpenGoals}
              className="text-[11px] font-medium text-[#3F5A36] dark:text-[#86C976] hover:underline cursor-pointer"
            >
              {t.kpi.see}
            </button>
          </div>
          <p className="mt-2 font-mono text-xl font-semibold text-[#3F5A36] dark:text-[#86C976] tabular-nums">
            {formatCentsBRL(summary.netSavedToGoalsCents)}
          </p>
          <p className="mt-1.5 text-[11px] text-[#5A6357] dark:text-[#9BA896] tabular-nums">
            {t.kpi.totalAccumulated} {formatCentsBRL(summary.totalGoalsBalanceCents)}
          </p>
        </article>

        <article className="bg-[#EEF2EC] dark:bg-[#22301E] border border-[#C8D4C2] dark:border-[#3A4D35] rounded-xl p-4">
          <p className="text-xs font-medium text-[#23331E] dark:text-[#D5E6CE]">
            {t.kpi.freeSurplus}
          </p>
          <p
            className={`mt-2 font-mono text-xl font-semibold tabular-nums ${
              summary.freeSurplusPlannedCents >= 0
                ? 'text-[#23331E] dark:text-[#EAF0E7]'
                : 'text-[#B91C1C] dark:text-[#F87171]'
            }`}
          >
            {formatCentsBRL(summary.freeSurplusPlannedCents)}
          </p>
          <p className="mt-1.5 text-[11px] text-[#455640] dark:text-[#B4C7AC]">
            {t.kpi.surplusDesc}
          </p>
        </article>
      </section>

      {/* Bloco separado: Vale-alimentação */}
      {hasBenefitAccount && (
        <section className="bg-white dark:bg-[#171E16] border border-[#E2E5DF] dark:border-[#2A3528] rounded-xl px-5 py-4 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <Utensils
              className="h-4 w-4 text-[#4F6272] dark:text-[#8FB0CC] shrink-0"
              aria-hidden="true"
            />
            <div className="min-w-0">
              <p className="text-sm font-medium text-[#161B15] dark:text-[#EAF0E7]">
                {t.kpi.benefitTitle}
              </p>
              <p className="text-xs text-[#5A6357] dark:text-[#9BA896] mt-0.5 tabular-nums">
                {t.kpi.benefitCredit} {formatCentsBRL(summary.benefitIncomeCents)}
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
              </p>
            </div>
          </div>
          <div className="flex items-center gap-4 shrink-0">
            <div className="text-right">
              <p className="text-[11px] text-[#5A6357] dark:text-[#9BA896]">
                {t.kpi.benefitBalance}
              </p>
              <p className="font-mono text-base font-semibold text-[#4F6272] dark:text-[#8FB0CC] tabular-nums">
                {formatCentsBRL(summary.realizedBenefitBalanceCents)}
              </p>
            </div>
            <button
              type="button"
              onClick={onOpenBenefitLedger}
              className="text-xs font-medium text-[#3F5A36] dark:text-[#86C976] hover:underline underline-offset-4 cursor-pointer whitespace-nowrap"
            >
              {t.kpi.statement}
            </button>
          </div>
        </section>
      )}

      {/* EXATAMENTE 2 gráficos na tela inicial */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Gráfico 1: Despesas por categoria */}
        <section className="lg:col-span-5 bg-white dark:bg-[#171E16] border border-[#E2E5DF] dark:border-[#2A3528] rounded-xl p-5 flex flex-col">
          <div className="mb-4">
            <h3 className="text-base font-semibold text-[#161B15] dark:text-[#EAF0E7]">
              {t.charts.byCategory}
            </h3>
            <p className="text-xs text-[#5A6357] dark:text-[#9BA896] mt-0.5">
              {t.charts.byCategorySub}
            </p>
          </div>

          {categoryExpenses.length === 0 ? (
            <div className="flex-1 min-h-[220px] flex items-center justify-center text-sm text-[#5A6357] dark:text-[#9BA896] text-center">
              {t.charts.noExpenses}
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-center flex-1">
              <div className="sm:col-span-5 h-[190px] relative">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={categoryExpenses.slice(0, 6)}
                      dataKey="totalCents"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={50}
                      outerRadius={76}
                      paddingAngle={2}
                      strokeWidth={0}
                      onClick={(_d, index: number) => {
                        const item = categoryExpenses[index];
                        if (item && item.categoryId !== 'uncategorized') {
                          onInspectCategory(item.categoryId);
                        }
                      }}
                      className="cursor-pointer focus:outline-none"
                    >
                      {categoryExpenses.slice(0, 6).map((slice) => (
                        <Cell key={slice.categoryId} fill={slice.color} />
                      ))}
                    </Pie>
                    <Tooltip content={<CategoryTooltip lang={lang} />} />
                  </PieChart>
                </ResponsiveContainer>
                <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center px-2">
                  <span className="text-[11px] text-[#5A6357] dark:text-[#9BA896]">
                    {t.charts.total}
                  </span>
                  <span className="font-mono text-xs font-semibold text-[#161B15] dark:text-[#EAF0E7] tabular-nums">
                    {formatCentsCompact(totalCashExpenseForDonut)}
                  </span>
                </div>
              </div>

              <div className="sm:col-span-7 space-y-2 max-h-[220px] overflow-y-auto table-scroll pr-1">
                {categoryExpenses.slice(0, 6).map((slice) => (
                  <button
                    key={slice.categoryId}
                    type="button"
                    onClick={() => {
                      if (slice.categoryId !== 'uncategorized') {
                        onInspectCategory(slice.categoryId);
                      }
                    }}
                    className="w-full text-left px-2 py-1.5 rounded-lg hover:bg-[#F6F7F5] dark:hover:bg-[#1F291E] transition-colors cursor-pointer"
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="flex items-center gap-2 min-w-0 font-medium text-[#161B15] dark:text-[#EAF0E7]">
                        <span
                          className="h-2.5 w-2.5 rounded-xs shrink-0"
                          style={{ backgroundColor: slice.color }}
                          aria-hidden="true"
                        />
                        <span className="truncate">{slice.name}</span>
                      </span>
                      <span className="font-mono text-[#5A6357] dark:text-[#9BA896] tabular-nums shrink-0">
                        {formatPercentage(slice.percentage, 0)}
                      </span>
                    </div>
                    <div className="mt-1 flex items-center justify-between gap-2">
                      <div className="h-1.5 flex-1 bg-[#EEF0EC] dark:bg-[#273125] rounded-full overflow-hidden">
                        <div
                          className="h-full rounded-full"
                          style={{
                            width: `${Math.min(100, slice.percentage)}%`,
                            backgroundColor: slice.color,
                          }}
                        />
                      </div>
                      <span className="font-mono text-[11px] text-[#5A6357] dark:text-[#9BA896] tabular-nums shrink-0">
                        {formatCentsBRL(slice.totalCents)}
                      </span>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}
        </section>

        {/* Gráfico 2: Fluxo mensal */}
        <section className="lg:col-span-7 bg-white dark:bg-[#171E16] border border-[#E2E5DF] dark:border-[#2A3528] rounded-xl p-5 flex flex-col">
          <div className="flex flex-wrap items-baseline justify-between gap-2 mb-4">
            <div>
              <h3 className="text-base font-semibold text-[#161B15] dark:text-[#EAF0E7]">
                {granularity === 'year'
                  ? `${t.charts.cashFlow} · ${anchorYear}`
                  : t.charts.cashFlow}
              </h3>
              <p className="text-xs text-[#5A6357] dark:text-[#9BA896] mt-0.5">
                {granularity === 'year'
                  ? t.charts.cashFlowYearSub
                  : t.charts.cashFlowSub}
              </p>
            </div>
            <div className="flex items-center gap-4 text-xs text-[#5A6357] dark:text-[#9BA896]">
              <span className="inline-flex items-center gap-1.5">
                <span
                  className="h-2.5 w-2.5 rounded-xs bg-[#3F5A36] dark:bg-[#6EA861]"
                  aria-hidden="true"
                />
                {t.charts.income}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span
                  className="h-2.5 w-2.5 rounded-xs bg-[#B91C1C] dark:bg-[#DC5A5A]"
                  aria-hidden="true"
                />
                {t.charts.expense}
              </span>
            </div>
          </div>

          <div className="h-[240px] w-full">
            <ResponsiveContainer width="100%" height="100%">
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
                  width={72}
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: tickColor, fontSize: 11 }}
                  tickFormatter={(v) =>
                    formatCentsCompact(Math.round(Number(v) * 100))
                  }
                />
                <Tooltip
                  cursor={{ fill: cursorFill, opacity: 0.7 }}
                  content={<CashFlowTooltip lang={lang} />}
                />
                <Bar
                  dataKey="receitas"
                  name={t.charts.income}
                  fill={isDark ? '#6EA861' : '#3F5A36'}
                  radius={[4, 4, 0, 0]}
                  maxBarSize={granularity === 'year' ? 18 : 28}
                />
                <Bar
                  dataKey="despesas"
                  name={t.charts.expense}
                  fill={isDark ? '#DC5A5A' : '#B91C1C'}
                  radius={[4, 4, 0, 0]}
                  maxBarSize={granularity === 'year' ? 18 : 28}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>
      </div>
    </div>
  );
}
