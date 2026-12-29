import { Transaction } from '../types/finance';
import { normalizeText } from './labels';

export interface DuplicateGroup {
  key: string;
  keep: Transaction;
  duplicates: Transaction[];
}

function txDuplicateKey(tx: Transaction): string {
  const month = (tx.competence_month ?? '').slice(0, 7);
  const date = (tx.transaction_date ?? '').slice(0, 10);
  return [
    tx.type,
    normalizeText(tx.description),
    String(tx.amount_cents),
    date,
    month,
    tx.account_id,
    tx.destination_account_id ?? '',
    tx.payment_method,
    String(tx.installment_number ?? ''),
    String(tx.installment_total ?? ''),
  ].join('|');
}

function compareKeepPriority(a: Transaction, b: Transaction): number {
  // 1. Prefere pago/recebido
  if (a.status !== b.status) {
    return a.status === 'paid' ? -1 : 1;
  }
  // 2. Prefere com categoria preenchida
  const aHasCat = Boolean(a.category_id);
  const bHasCat = Boolean(b.category_id);
  if (aHasCat !== bHasCat) {
    return aHasCat ? -1 : 1;
  }
  // 3. Prefere o registro mais antigo
  return (a.created_at ?? '').localeCompare(b.created_at ?? '');
}

/**
 * Detecta grupos de lançamentos exatamente duplicados.
 * Mantém 1 cópia (priorizando pago, com categoria e mais antigo)
 * e retorna as cópias extras para revisão e remoção segura.
 */
export function findExactDuplicateGroups(
  transactions: Transaction[]
): DuplicateGroup[] {
  const buckets = new Map<string, Transaction[]>();

  for (const tx of transactions) {
    const key = txDuplicateKey(tx);
    const list = buckets.get(key) ?? [];
    list.push(tx);
    buckets.set(key, list);
  }

  const groups: DuplicateGroup[] = [];
  for (const [key, list] of buckets.entries()) {
    if (list.length < 2) continue;
    const sorted = [...list].sort(compareKeepPriority);
    groups.push({
      key,
      keep: sorted[0],
      duplicates: sorted.slice(1),
    });
  }

  return groups.sort((a, b) =>
    a.keep.transaction_date.localeCompare(b.keep.transaction_date)
  );
}
