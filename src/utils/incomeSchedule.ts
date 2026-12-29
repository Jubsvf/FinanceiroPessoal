import { PaymentMethod } from '../types/finance';
import { addMonthsToCompetence } from './dates';

export interface ScheduledIncomeEntry {
  key: string;
  kind: 'salary' | 'benefit';
  description: string;
  amount_cents: number;
  transaction_date: string; // YYYY-MM-DD (último dia útil)
  competence_month: string; // YYYY-MM (mês seguinte que o valor financia)
  payment_method: 'pix' | 'benefit';
}

export interface ScheduledExpenseEntry {
  key: string;
  baseDescription: string;
  description: string;
  amount_cents: number;
  transaction_date: string; // YYYY-MM-DD
  competence_month: string; // YYYY-MM
  due_date: string; // YYYY-MM-DD
  payment_method: PaymentMethod;
  categoryHint: 'compras' | 'transporte' | 'internet' | null;
  installment_number: number;
  installment_total: number;
}

/**
 * Retorna o último dia útil (segunda a sexta) do mês informado (1..12).
 */
export function getLastBusinessDayISO(year: number, month1To12: number): string {
  const date = new Date(Date.UTC(year, month1To12, 0));
  while (date.getUTCDay() === 0 || date.getUTCDay() === 6) {
    date.setUTCDate(date.getUTCDate() - 1);
  }
  return date.toISOString().slice(0, 10);
}

/**
 * Agenda Salário + Vale-alimentação de Dez/2026 até Jun/2027:
 * - Recebimento sempre no último dia útil do mês
 * - Sempre financia o mês seguinte
 * - Salário: R$ 1.450,00 em Dez/26 e R$ 1.800,00 de Jan/27 a Jun/27
 * - Vale-alimentação: R$ 705,00 de Dez/26 a Jun/27
 */
export function buildDec26Jun27Schedule(): ScheduledIncomeEntry[] {
  const months: Array<{ year: number; month: number; salaryCents: number }> = [
    { year: 2026, month: 12, salaryCents: 145000 },
    { year: 2027, month: 1, salaryCents: 180000 },
    { year: 2027, month: 2, salaryCents: 180000 },
    { year: 2027, month: 3, salaryCents: 180000 },
    { year: 2027, month: 4, salaryCents: 180000 },
    { year: 2027, month: 5, salaryCents: 180000 },
    { year: 2027, month: 6, salaryCents: 180000 },
  ];

  const entries: ScheduledIncomeEntry[] = [];

  for (const { year, month, salaryCents } of months) {
    const payMonthKey = `${year}-${String(month).padStart(2, '0')}`;
    const transactionDate = getLastBusinessDayISO(year, month);
    const competenceMonth = addMonthsToCompetence(payMonthKey, 1);

    entries.push({
      key: `salary-${payMonthKey}`,
      kind: 'salary',
      description: 'Salário',
      amount_cents: salaryCents,
      transaction_date: transactionDate,
      competence_month: competenceMonth,
      payment_method: 'pix',
    });

    entries.push({
      key: `benefit-${payMonthKey}`,
      kind: 'benefit',
      description: 'Vale-alimentação',
      amount_cents: 70500,
      transaction_date: transactionDate,
      competence_month: competenceMonth,
      payment_method: 'benefit',
    });
  }

  return entries;
}

/**
 * Despesas parceladas enviadas pela usuária (Jan–Mar 2027).
 */
export function buildJanMar27ExpenseSchedule(): ScheduledExpenseEntry[] {
  const defs: Array<{
    key: string;
    baseDescription: string;
    amount_cents: number;
    total: number;
    payment_method: PaymentMethod;
    categoryHint: 'compras' | 'transporte' | 'internet' | null;
  }> = [
    {
      key: 'relogio-lucas',
      baseDescription: 'Relógio do Lucas',
      amount_cents: 2743,
      total: 3,
      payment_method: 'credit',
      categoryHint: 'compras',
    },
    {
      key: 'itau-debito',
      baseDescription: 'Itaú — débito em conta',
      amount_cents: 15196,
      total: 3,
      payment_method: 'debit',
      categoryHint: null,
    },
    {
      key: 'itau-emprestimo',
      baseDescription: 'Itaú — empréstimo',
      amount_cents: 11967,
      total: 3,
      payment_method: 'debit',
      categoryHint: null,
    },
    {
      key: '99-app',
      baseDescription: '99 app',
      amount_cents: 14602,
      total: 3,
      payment_method: 'credit',
      categoryHint: 'transporte',
    },
    {
      key: 'cartao-nubank',
      baseDescription: 'Cartão Nubank',
      amount_cents: 27344,
      total: 2,
      payment_method: 'credit',
      categoryHint: null,
    },
    {
      key: 'emprestimo-nubank',
      baseDescription: 'Empréstimo Nubank',
      amount_cents: 11241,
      total: 2,
      payment_method: 'debit',
      categoryHint: null,
    },
    {
      key: 'emprestimo-inter',
      baseDescription: 'Empréstimo Inter',
      amount_cents: 7099,
      total: 14,
      payment_method: 'debit',
      categoryHint: null,
    },
    {
      key: 'ajuda-pais',
      baseDescription: 'Ajuda aos pais',
      amount_cents: 20000,
      total: 7,
      payment_method: 'pix',
      categoryHint: null,
    },
    {
      key: 'internet-celular',
      baseDescription: 'Internet do celular',
      amount_cents: 4500,
      total: 12,
      payment_method: 'pix',
      categoryHint: 'internet',
    },
  ];

  const entries: ScheduledExpenseEntry[] = [];

  for (const def of defs) {
    for (let i = 1; i <= def.total; i += 1) {
      const compMonth = addMonthsToCompetence('2027-01', i - 1);
      const dateStr = `${compMonth}-05`;
      entries.push({
        key: `${def.key}-${i}-${def.total}`,
        baseDescription: def.baseDescription,
        description: `${def.baseDescription} (${i}/${def.total})`,
        amount_cents: def.amount_cents,
        transaction_date: dateStr,
        competence_month: compMonth,
        due_date: dateStr,
        payment_method: def.payment_method,
        categoryHint: def.categoryHint,
        installment_number: i,
        installment_total: def.total,
      });
    }
  }

  return entries;
}
