import {
  Account,
  Category,
  MonthlySummary,
  PaymentMethod,
  Transaction,
} from '../types/finance';
import {
  addMonthsToCompetence,
  formatCompetenceShort,
  formatCompetenceShortLocalized,
  getWeekBoundsISO,
} from '../utils/dates';
import {
  PAYMENT_METHOD_LABELS_I18N,
  type Language,
  type PeriodGranularity,
} from '../i18n/translations';

export type ExpenseScope = 'all' | 'main' | 'benefit';

function matchesExpenseScope(
  accountType: Account['type'] | undefined,
  scope: ExpenseScope
): boolean {
  if (scope === 'all') return true;
  if (scope === 'benefit') return accountType === 'benefit';
  return accountType !== 'benefit';
}

const PAYMENT_METHOD_COLORS: Record<PaymentMethod, string> = {
  pix: '#2E6F40',
  credit: '#6B4E71',
  debit: '#0F766E',
  benefit: '#4F6272',
  cash: '#8C6D46',
  transfer: '#3F5A36',
  other: '#64748B',
};

export interface AccountBalanceInfo {
  accountId: string;
  realizedBalanceCents: number;
  projectedBalanceCents: number;
}

/**
 * Calcula saldo realizado (somente pagos) e previsto (pagos + pendentes) por conta.
 * Em transferências: sai da conta de origem e entra na conta de destino.
 * Em cartão de crédito: despesa aumenta a fatura (deixa saldo negativo);
 * pagamento da fatura via transferência liquida o saldo de volta para zero.
 */
export function calculateAccountBalances(
  accounts: Account[],
  transactions: Transaction[],
  upToCompetenceMonth?: string
): Map<string, AccountBalanceInfo> {
  const map = new Map<string, AccountBalanceInfo>();

  for (const acc of accounts) {
    map.set(acc.id, {
      accountId: acc.id,
      realizedBalanceCents: acc.initial_balance_cents,
      projectedBalanceCents: acc.initial_balance_cents,
    });
  }

  for (const tx of transactions) {
    if (upToCompetenceMonth && tx.competence_month > upToCompetenceMonth) {
      continue;
    }
    const isPaid = tx.status === 'paid';
    const origin = map.get(tx.account_id);

    if (tx.type === 'income') {
      if (origin) {
        origin.projectedBalanceCents += tx.amount_cents;
        if (isPaid) origin.realizedBalanceCents += tx.amount_cents;
      }
    } else if (tx.type === 'expense') {
      if (origin) {
        origin.projectedBalanceCents -= tx.amount_cents;
        if (isPaid) origin.realizedBalanceCents -= tx.amount_cents;
      }
    } else if (tx.type === 'transfer') {
      const dest = tx.destination_account_id
        ? map.get(tx.destination_account_id)
        : undefined;
      if (origin) {
        origin.projectedBalanceCents -= tx.amount_cents;
        if (isPaid) origin.realizedBalanceCents -= tx.amount_cents;
      }
      if (dest) {
        dest.projectedBalanceCents += tx.amount_cents;
        if (isPaid) dest.realizedBalanceCents += tx.amount_cents;
      }
    }
  }

  return map;
}

/**
 * Resumo financeiro do mês separando rigorosamente:
 *  - Dinheiro (checking/cash/credit_card)
 *  - Vale-alimentação (benefit) — NUNCA somado como salário em dinheiro
 *  - Caixinhas (savings_goal) — transferências não viram despesa
 *  - Pagos vs Pendentes
 */
export function calculateMonthlySummary(
  monthKey: string,
  accounts: Account[],
  transactions: Transaction[]
): MonthlySummary {
  const accountById = new Map(accounts.map((a) => [a.id, a]));
  const balances = calculateAccountBalances(accounts, transactions, monthKey);

  let cashIncomePaidCents = 0;
  let cashIncomePendingCents = 0;
  let cashExpensePaidCents = 0;
  let cashExpensePendingCents = 0;

  let benefitIncomeCents = 0;
  let benefitExpensePaidCents = 0;
  let benefitExpensePendingCents = 0;

  let savedToGoalsCents = 0;
  let withdrawnFromGoalsCents = 0;

  for (const tx of transactions) {
    if (tx.competence_month !== monthKey) continue;

    const originAcc = accountById.get(tx.account_id);
    const destAcc = tx.destination_account_id
      ? accountById.get(tx.destination_account_id)
      : undefined;

    if (tx.type === 'income') {
      if (originAcc?.type === 'benefit') {
        benefitIncomeCents += tx.amount_cents;
      } else if (originAcc?.type !== 'savings_goal') {
        if (tx.status === 'paid') cashIncomePaidCents += tx.amount_cents;
        else cashIncomePendingCents += tx.amount_cents;
      }
    } else if (tx.type === 'expense') {
      if (originAcc?.type === 'benefit') {
        if (tx.status === 'paid') benefitExpensePaidCents += tx.amount_cents;
        else benefitExpensePendingCents += tx.amount_cents;
      } else {
        if (tx.status === 'paid') cashExpensePaidCents += tx.amount_cents;
        else cashExpensePendingCents += tx.amount_cents;
      }
    } else if (tx.type === 'transfer') {
      // Transferência NUNCA entra em receita nem em despesa
      const fromGoal = originAcc?.type === 'savings_goal';
      const toGoal = destAcc?.type === 'savings_goal';
      if (!fromGoal && toGoal) {
        savedToGoalsCents += tx.amount_cents;
      } else if (fromGoal && !toGoal) {
        withdrawnFromGoalsCents += tx.amount_cents;
      }
    }
  }

  let realizedCashBalanceCents = 0;
  let realizedBenefitBalanceCents = 0;
  let totalGoalsBalanceCents = 0;

  for (const acc of accounts) {
    if (acc.archived_at) continue;
    const bal = balances.get(acc.id)?.realizedBalanceCents ?? 0;
    if (acc.type === 'checking' || acc.type === 'cash' || acc.type === 'credit_card') {
      realizedCashBalanceCents += bal;
    } else if (acc.type === 'benefit') {
      realizedBenefitBalanceCents += bal;
    } else if (acc.type === 'savings_goal') {
      totalGoalsBalanceCents += bal;
    }
  }

  const netSavedToGoalsCents = savedToGoalsCents - withdrawnFromGoalsCents;
  const totalCashIncome = cashIncomePaidCents + cashIncomePendingCents;
  const totalCashExpense = cashExpensePaidCents + cashExpensePendingCents;
  const freeSurplusPlannedCents =
    totalCashIncome - totalCashExpense - netSavedToGoalsCents;

  return {
    monthKey,
    cashIncomePaidCents,
    cashIncomePendingCents,
    cashExpensePaidCents,
    cashExpensePendingCents,
    benefitIncomeCents,
    benefitExpensePaidCents,
    benefitExpensePendingCents,
    savedToGoalsCents,
    withdrawnFromGoalsCents,
    netSavedToGoalsCents,
    freeSurplusPlannedCents,
    realizedCashBalanceCents,
    realizedBenefitBalanceCents,
    totalGoalsBalanceCents,
  };
}

export interface CashFlowSeriesPoint {
  monthKey: string;
  label: string;
  receitas: number; // reais apenas para eixo do Recharts
  despesas: number;
  saldo: number;
  saldoAcumulado: number;
  receitasCents: number;
  despesasCents: number;
  saldoCents: number;
  saldoAcumuladoCents: number;
}

/**
 * Fluxo dos últimos N meses (exclui transferências).
 * Aceita escopo: 'all' (tudo), 'main' (sem vale) ou 'benefit' (só vale).
 */
export function calculateCashFlowSeries(
  anchorMonthKey: string,
  monthsCount: number,
  accounts: Account[],
  transactions: Transaction[],
  scope: ExpenseScope = 'all'
): CashFlowSeriesPoint[] {
  const accountById = new Map(accounts.map((a) => [a.id, a]));
  const points: CashFlowSeriesPoint[] = [];
  let runningCents = 0;

  for (let offset = -(monthsCount - 1); offset <= 0; offset += 1) {
    const monthKey = addMonthsToCompetence(anchorMonthKey, offset);
    let inc = 0;
    let exp = 0;

    for (const tx of transactions) {
      if (tx.competence_month !== monthKey) continue;
      if (tx.type === 'transfer') continue;
      const acc = accountById.get(tx.account_id);
      if (!matchesExpenseScope(acc?.type, scope)) continue;
      if (tx.type === 'income') inc += tx.amount_cents;
      else if (tx.type === 'expense') exp += tx.amount_cents;
    }

    const saldoCents = inc - exp;
    runningCents += saldoCents;

    points.push({
      monthKey,
      label: formatCompetenceShort(monthKey),
      receitasCents: inc,
      despesasCents: exp,
      saldoCents,
      saldoAcumuladoCents: runningCents,
      receitas: inc / 100,
      despesas: exp / 100,
      saldo: saldoCents / 100,
      saldoAcumulado: runningCents / 100,
    });
  }

  return points;
}

export interface CategoryExpenseSlice {
  categoryId: string;
  name: string;
  color: string;
  totalCents: number;
  percentage: number;
  count: number;
}

/**
 * Despesas por categoria no mês de competência (exclui transferências).
 * Por padrão foca em despesas em dinheiro; pode incluir vale quando solicitado.
 */
export function calculateExpenseByCategory(
  monthKey: string,
  categories: Category[],
  accounts: Account[],
  transactions: Transaction[],
  includeBenefit = false
): CategoryExpenseSlice[] {
  const catMap = new Map(categories.map((c) => [c.id, c]));
  const accMap = new Map(accounts.map((a) => [a.id, a]));
  const bucket = new Map<string, { name: string; color: string; totalCents: number; count: number }>();
  let grandTotal = 0;

  for (const tx of transactions) {
    if (tx.competence_month !== monthKey) continue;
    if (tx.type !== 'expense') continue;
    const acc = accMap.get(tx.account_id);
    if (!includeBenefit && acc?.type === 'benefit') continue;

    const cat = tx.category_id ? catMap.get(tx.category_id) : undefined;
    const key = cat?.id ?? 'uncategorized';
    const current = bucket.get(key) ?? {
      name: cat?.name ?? 'Sem categoria',
      color: cat?.color ?? '#64748B',
      totalCents: 0,
      count: 0,
    };
    current.totalCents += tx.amount_cents;
    current.count += 1;
    bucket.set(key, current);
    grandTotal += tx.amount_cents;
  }

  return Array.from(bucket.entries())
    .map(([categoryId, data]) => ({
      categoryId,
      name: data.name,
      color: data.color,
      totalCents: data.totalCents,
      percentage: grandTotal > 0 ? (data.totalCents / grandTotal) * 100 : 0,
      count: data.count,
    }))
    .sort((a, b) => b.totalCents - a.totalCents);
}

export function transactionMatchesPeriod(
  tx: Transaction,
  granularity: PeriodGranularity,
  anchorDateISO: string,
  anchorMonthKey: string,
  anchorYear: number
): boolean {
  if (granularity === 'day') {
    return tx.transaction_date === anchorDateISO;
  }
  if (granularity === 'week') {
    const { start, end } = getWeekBoundsISO(anchorDateISO);
    return tx.transaction_date >= start && tx.transaction_date <= end;
  }
  if (granularity === 'year') {
    return tx.competence_month.startsWith(`${anchorYear}-`);
  }
  return tx.competence_month === anchorMonthKey;
}

export function calculatePeriodSummary(
  granularity: PeriodGranularity,
  anchorDateISO: string,
  anchorMonthKey: string,
  anchorYear: number,
  accounts: Account[],
  transactions: Transaction[]
): MonthlySummary {
  const accountById = new Map(accounts.map((a) => [a.id, a]));
  const balances = calculateAccountBalances(
    accounts,
    transactions,
    granularity === 'month'
      ? anchorMonthKey
      : granularity === 'year'
        ? `${anchorYear}-12`
        : undefined
  );

  let cashIncomePaidCents = 0;
  let cashIncomePendingCents = 0;
  let cashExpensePaidCents = 0;
  let cashExpensePendingCents = 0;
  let benefitIncomeCents = 0;
  let benefitExpensePaidCents = 0;
  let benefitExpensePendingCents = 0;
  let savedToGoalsCents = 0;
  let withdrawnFromGoalsCents = 0;

  for (const tx of transactions) {
    if (
      !transactionMatchesPeriod(
        tx,
        granularity,
        anchorDateISO,
        anchorMonthKey,
        anchorYear
      )
    ) {
      continue;
    }

    const originAcc = accountById.get(tx.account_id);
    const destAcc = tx.destination_account_id
      ? accountById.get(tx.destination_account_id)
      : undefined;

    if (tx.type === 'income') {
      if (originAcc?.type === 'benefit') {
        benefitIncomeCents += tx.amount_cents;
      } else if (originAcc?.type !== 'savings_goal') {
        if (tx.status === 'paid') cashIncomePaidCents += tx.amount_cents;
        else cashIncomePendingCents += tx.amount_cents;
      }
    } else if (tx.type === 'expense') {
      if (originAcc?.type === 'benefit') {
        if (tx.status === 'paid') benefitExpensePaidCents += tx.amount_cents;
        else benefitExpensePendingCents += tx.amount_cents;
      } else {
        if (tx.status === 'paid') cashExpensePaidCents += tx.amount_cents;
        else cashExpensePendingCents += tx.amount_cents;
      }
    } else if (tx.type === 'transfer') {
      const fromGoal = originAcc?.type === 'savings_goal';
      const toGoal = destAcc?.type === 'savings_goal';
      if (!fromGoal && toGoal) savedToGoalsCents += tx.amount_cents;
      else if (fromGoal && !toGoal) withdrawnFromGoalsCents += tx.amount_cents;
    }
  }

  let realizedCashBalanceCents = 0;
  let realizedBenefitBalanceCents = 0;
  let totalGoalsBalanceCents = 0;

  for (const acc of accounts) {
    if (acc.archived_at) continue;
    const bal = balances.get(acc.id)?.realizedBalanceCents ?? 0;
    if (acc.type === 'checking' || acc.type === 'cash' || acc.type === 'credit_card') {
      realizedCashBalanceCents += bal;
    } else if (acc.type === 'benefit') {
      realizedBenefitBalanceCents += bal;
    } else if (acc.type === 'savings_goal') {
      totalGoalsBalanceCents += bal;
    }
  }

  const netSavedToGoalsCents = savedToGoalsCents - withdrawnFromGoalsCents;
  const totalCashIncome = cashIncomePaidCents + cashIncomePendingCents;
  const totalCashExpense = cashExpensePaidCents + cashExpensePendingCents;
  const freeSurplusPlannedCents =
    totalCashIncome - totalCashExpense - netSavedToGoalsCents;

  return {
    monthKey: anchorMonthKey,
    cashIncomePaidCents,
    cashIncomePendingCents,
    cashExpensePaidCents,
    cashExpensePendingCents,
    benefitIncomeCents,
    benefitExpensePaidCents,
    benefitExpensePendingCents,
    savedToGoalsCents,
    withdrawnFromGoalsCents,
    netSavedToGoalsCents,
    freeSurplusPlannedCents,
    realizedCashBalanceCents,
    realizedBenefitBalanceCents,
    totalGoalsBalanceCents,
  };
}

export function calculatePeriodCategoryExpenses(
  granularity: PeriodGranularity,
  anchorDateISO: string,
  anchorMonthKey: string,
  anchorYear: number,
  categories: Category[],
  accounts: Account[],
  transactions: Transaction[],
  scope: ExpenseScope = 'all',
  uncategorizedLabel = 'Sem categoria'
): CategoryExpenseSlice[] {
  const catMap = new Map(categories.map((c) => [c.id, c]));
  const accMap = new Map(accounts.map((a) => [a.id, a]));
  const bucket = new Map<
    string,
    { name: string; color: string; totalCents: number; count: number }
  >();
  let grandTotal = 0;

  for (const tx of transactions) {
    if (
      !transactionMatchesPeriod(
        tx,
        granularity,
        anchorDateISO,
        anchorMonthKey,
        anchorYear
      )
    ) {
      continue;
    }
    if (tx.type !== 'expense') continue;
    const acc = accMap.get(tx.account_id);
    if (!matchesExpenseScope(acc?.type, scope)) continue;

    const cat = tx.category_id ? catMap.get(tx.category_id) : undefined;
    const key = cat?.id ?? 'uncategorized';
    const current = bucket.get(key) ?? {
      name: cat?.name ?? uncategorizedLabel,
      color: cat?.color ?? '#64748B',
      totalCents: 0,
      count: 0,
    };
    current.totalCents += tx.amount_cents;
    current.count += 1;
    bucket.set(key, current);
    grandTotal += tx.amount_cents;
  }

  return Array.from(bucket.entries())
    .map(([categoryId, data]) => ({
      categoryId,
      name: data.name,
      color: data.color,
      totalCents: data.totalCents,
      percentage: grandTotal > 0 ? (data.totalCents / grandTotal) * 100 : 0,
      count: data.count,
    }))
    .sort((a, b) => b.totalCents - a.totalCents);
}

export interface PaymentMethodExpenseSlice {
  method: PaymentMethod;
  name: string;
  color: string;
  totalCents: number;
  percentage: number;
  count: number;
}

/**
 * Despesas agrupadas por forma de pagamento (Pix, Crédito, Débito, Vale, Dinheiro físico, Outro).
 */
export function calculatePeriodPaymentMethodExpenses(
  granularity: PeriodGranularity,
  anchorDateISO: string,
  anchorMonthKey: string,
  anchorYear: number,
  accounts: Account[],
  transactions: Transaction[],
  scope: ExpenseScope = 'all',
  lang: Language = 'pt'
): PaymentMethodExpenseSlice[] {
  const accMap = new Map(accounts.map((a) => [a.id, a]));
  const bucket = new Map<PaymentMethod, { totalCents: number; count: number }>();
  let grandTotal = 0;

  for (const tx of transactions) {
    if (
      !transactionMatchesPeriod(
        tx,
        granularity,
        anchorDateISO,
        anchorMonthKey,
        anchorYear
      )
    ) {
      continue;
    }
    if (tx.type !== 'expense') continue;
    const acc = accMap.get(tx.account_id);
    if (!matchesExpenseScope(acc?.type, scope)) continue;

    const method: PaymentMethod = tx.payment_method || 'other';
    const current = bucket.get(method) ?? { totalCents: 0, count: 0 };
    current.totalCents += tx.amount_cents;
    current.count += 1;
    bucket.set(method, current);
    grandTotal += tx.amount_cents;
  }

  const labels = PAYMENT_METHOD_LABELS_I18N[lang];
  return Array.from(bucket.entries())
    .map(([method, data]) => ({
      method,
      name: labels[method] ?? method,
      color: PAYMENT_METHOD_COLORS[method] ?? '#64748B',
      totalCents: data.totalCents,
      percentage: grandTotal > 0 ? (data.totalCents / grandTotal) * 100 : 0,
      count: data.count,
    }))
    .sort((a, b) => b.totalCents - a.totalCents);
}

export interface AccountSnapshotSlice {
  accountId: string;
  name: string;
  type: Account['type'];
  color: string;
  realized: number;
  projected: number;
  realizedCents: number;
  projectedCents: number;
}

export function calculateAccountSnapshotSlices(
  accounts: Account[],
  balances: Map<string, AccountBalanceInfo>,
  scope: ExpenseScope = 'all'
): AccountSnapshotSlice[] {
  return accounts
    .filter((a) => !a.archived_at && matchesExpenseScope(a.type, scope))
    .map((a) => {
      const info = balances.get(a.id);
      const realizedCents = info?.realizedBalanceCents ?? a.initial_balance_cents;
      const projectedCents = info?.projectedBalanceCents ?? a.initial_balance_cents;
      return {
        accountId: a.id,
        name: a.name,
        type: a.type,
        color: a.color || '#3F5A36',
        realized: realizedCents / 100,
        projected: projectedCents / 100,
        realizedCents,
        projectedCents,
      };
    })
    .sort((a, b) => Math.abs(b.realizedCents) - Math.abs(a.realizedCents));
}

export function calculateYearMonthlyFlow(
  year: number,
  accounts: Account[],
  transactions: Transaction[],
  lang: Language,
  scope: ExpenseScope = 'all'
): CashFlowSeriesPoint[] {
  const accountById = new Map(accounts.map((a) => [a.id, a]));
  const points: CashFlowSeriesPoint[] = [];
  let runningCents = 0;

  for (let m = 1; m <= 12; m += 1) {
    const monthKey = `${year}-${String(m).padStart(2, '0')}`;
    let inc = 0;
    let exp = 0;

    for (const tx of transactions) {
      if (tx.competence_month !== monthKey) continue;
      if (tx.type === 'transfer') continue;
      const acc = accountById.get(tx.account_id);
      if (!matchesExpenseScope(acc?.type, scope)) continue;
      if (tx.type === 'income') inc += tx.amount_cents;
      else if (tx.type === 'expense') exp += tx.amount_cents;
    }

    const saldoCents = inc - exp;
    runningCents += saldoCents;

    points.push({
      monthKey,
      label: formatCompetenceShortLocalized(monthKey, lang).split('/')[0],
      receitasCents: inc,
      despesasCents: exp,
      saldoCents,
      saldoAcumuladoCents: runningCents,
      receitas: inc / 100,
      despesas: exp / 100,
      saldo: saldoCents / 100,
      saldoAcumulado: runningCents / 100,
    });
  }

  return points;
}


