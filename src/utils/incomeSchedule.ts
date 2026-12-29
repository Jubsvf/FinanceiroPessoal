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
