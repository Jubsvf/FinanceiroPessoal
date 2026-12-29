import { buildStarterAccounts, buildStarterCategories } from '../data/demoData';
import {
  Account,
  BackupImportPreview,
  Category,
  InstallmentConfig,
  RecurrenceConfig,
  RecurrenceRule,
  SeriesEditScope,
  Transaction,
  TransactionDraft,
} from '../types/finance';
import { addMonthsClamped, addMonthsToCompetence, currentCompetenceMonth } from '../utils/dates';
import { toAppError } from '../utils/errors';
import { splitInstallmentsCents } from '../utils/money';
import {
  generateId,
  readLocalWorkspace,
  resetLocalWorkspace,
  writeLocalWorkspace,
} from './localStore';
import { isSupabaseConfigured, supabase } from './supabaseClient';

export interface WorkspaceSnapshot {
  accounts: Account[];
  categories: Category[];
  recurrenceRules: RecurrenceRule[];
  transactions: Transaction[];
}

export interface CreateTransactionInput {
  draft: TransactionDraft;
  installment?: InstallmentConfig;
  recurrence?: RecurrenceConfig;
}

export interface UpdateTransactionInput {
  id: string;
  draft: TransactionDraft;
  scope: SeriesEditScope;
  overwritePaidFuture?: boolean;
}

export interface DeleteTransactionInput {
  id: string;
  scope: SeriesEditScope;
}

function nowISO(): string {
  return new Date().toISOString();
}

const GOAL_DEADLINES_KEY = 'finplan_goal_deadlines_v1';

function readGoalDeadlines(): Record<string, string | null> {
  try {
    const raw = window.localStorage.getItem(GOAL_DEADLINES_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, string | null>) : {};
  } catch {
    return {};
  }
}

function saveGoalDeadlineLocal(accountId: string, targetDate: string | null | undefined): void {
  try {
    const map = readGoalDeadlines();
    if (targetDate) {
      map[accountId] = targetDate;
    } else {
      delete map[accountId];
    }
    window.localStorage.setItem(GOAL_DEADLINES_KEY, JSON.stringify(map));
  } catch {
    // ignore storage errors
  }
}

function isMissingTargetDateCol(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const e = err as { code?: string; message?: string };
  return (
    (e.code === 'PGRST204' || e.code === '42703') &&
    String(e.message ?? '').includes('target_date')
  );
}

function normalizeUuid(value: string | null | undefined): string | null {
  if (!value) return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function normalizeDateOnly(value: string | null | undefined): string | null {
  if (!value || typeof value !== 'string') return null;
  const trimmed = value.trim();
  const match = trimmed.match(/^(\d{4}-\d{2}-\d{2})/);
  return match ? match[1] : trimmed;
}

function normalizeCompetenceMonth(
  value: string | null | undefined,
  fallbackDate?: string | null
): string {
  if (typeof value === 'string') {
    const match = value.trim().match(/^(\d{4}-\d{2})/);
    if (match) return match[1];
  }
  if (typeof fallbackDate === 'string') {
    const match = fallbackDate.trim().match(/^(\d{4}-\d{2})/);
    if (match) return match[1];
  }
  return new Date().toISOString().slice(0, 7);
}

function normalizeTransactionRow(tx: Transaction): Transaction {
  const txDate = normalizeDateOnly(tx.transaction_date) ?? tx.transaction_date;
  return {
    ...tx,
    transaction_date: txDate,
    competence_month: normalizeCompetenceMonth(tx.competence_month, txDate),
    due_date: normalizeDateOnly(tx.due_date),
    paid_at: normalizeDateOnly(tx.paid_at),
  };
}

/**
 * Prepara uma transação para insert no Supabase:
 * - Remove id/created_at/updated_at para usar os defaults do PostgreSQL (gen_random_uuid / utc now).
 * - Converte strings vazias em campos UUID opcionais para null.
 */
function toSupabaseTransactionRow(tx: Transaction, userId: string) {
  return {
    user_id: userId,
    type: tx.type,
    description: tx.description.trim(),
    amount_cents: Math.round(tx.amount_cents),
    transaction_date: tx.transaction_date,
    competence_month: tx.competence_month,
    due_date: tx.type === 'expense' ? tx.due_date || null : null,
    paid_at:
      tx.status === 'paid' ? tx.paid_at || tx.transaction_date : null,
    status: tx.status,
    category_id: tx.type === 'transfer' ? null : normalizeUuid(tx.category_id),
    account_id: tx.account_id,
    destination_account_id:
      tx.type === 'transfer' ? normalizeUuid(tx.destination_account_id) : null,
    payment_method: tx.type === 'transfer' ? 'transfer' : tx.payment_method,
    notes: tx.notes?.trim() ? tx.notes.trim() : null,
    installment_group_id: normalizeUuid(tx.installment_group_id),
    installment_number: tx.installment_number ?? null,
    installment_total: tx.installment_total ?? null,
    recurrence_id: normalizeUuid(tx.recurrence_id),
  };
}

function ensureRecurrenceOccurrences(
  rules: RecurrenceRule[],
  existingTransactions: Transaction[],
  horizonMonthsAhead = 2,
  userId?: string
): Transaction[] {
  const existingKeys = new Set<string>();
  const countByRule = new Map<string, number>();

  for (const tx of existingTransactions) {
    if (tx.recurrence_id) {
      existingKeys.add(`${tx.recurrence_id}::${tx.competence_month}`);
      countByRule.set(
        tx.recurrence_id,
        (countByRule.get(tx.recurrence_id) ?? 0) + 1
      );
    }
  }

  const horizonMonth = addMonthsToCompetence(
    currentCompetenceMonth(),
    horizonMonthsAhead
  );
  const toCreate: Transaction[] = [];
  const ts = nowISO();

  for (const rule of rules) {
    if (!rule.active) continue;
    // Garante limite finito mesmo se dados antigos vierem sem trava
    const maxCount = rule.max_occurrences ?? 60;
    let alreadyCount = countByRule.get(rule.id) ?? 0;

    for (let i = 0; i < maxCount; i += 1) {
      const txDate = addMonthsClamped(rule.start_date, i, rule.day_of_month);
      if (rule.end_date && txDate > rule.end_date) {
        break;
      }

      const txBaseMonth = txDate.slice(0, 7);
      const competenceMonth = addMonthsToCompetence(
        txBaseMonth,
        rule.competence_offset_months ?? 0
      );

      // Só pré-gera até o horizonte configurado
      if (competenceMonth > horizonMonth && i > 0) {
        break;
      }

      const key = `${rule.id}::${competenceMonth}`;
      if (existingKeys.has(key)) {
        continue;
      }

      if (alreadyCount >= maxCount) {
        break;
      }

      existingKeys.add(key);
      alreadyCount += 1;

      toCreate.push({
        id: generateId(),
        user_id: userId,
        type: rule.type,
        description: rule.description,
        amount_cents: rule.amount_cents,
        transaction_date: txDate,
        competence_month: competenceMonth,
        due_date: rule.type === 'expense' ? txDate : null,
        paid_at: null,
        status: 'pending',
        category_id: rule.type === 'transfer' ? null : rule.category_id,
        account_id: rule.account_id,
        destination_account_id:
          rule.type === 'transfer' ? rule.destination_account_id : null,
        payment_method: rule.payment_method,
        notes: rule.notes,
        installment_group_id: null,
        installment_number: null,
        installment_total: null,
        recurrence_id: rule.id,
        created_at: ts,
        updated_at: ts,
      });
    }
  }

  return toCreate;
}

function buildInstallmentTransactions(
  draft: TransactionDraft,
  totalInstallments: number,
  userId?: string
): Transaction[] {
  const groupId = generateId();
  const amounts = splitInstallmentsCents(draft.amount_cents, totalInstallments);
  const ts = nowISO();

  return amounts.map((partCents, idx) => {
    const number = idx + 1;
    const txDate = addMonthsClamped(draft.transaction_date, idx);
    const compMonth = addMonthsToCompetence(draft.competence_month, idx);
    const dueDate = draft.due_date ? addMonthsClamped(draft.due_date, idx) : txDate;
    const isFirst = idx === 0;
    const status = isFirst ? draft.status : 'pending';

    return {
      id: generateId(),
      user_id: userId,
      type: draft.type,
      description: `${draft.description.trim()} (${number}/${totalInstallments})`,
      amount_cents: partCents,
      transaction_date: txDate,
      competence_month: compMonth,
      due_date: draft.type === 'expense' ? dueDate : null,
      paid_at: status === 'paid' ? (draft.paid_at ?? txDate) : null,
      status,
      category_id: draft.type === 'transfer' ? null : draft.category_id,
      account_id: draft.account_id,
      destination_account_id:
        draft.type === 'transfer' ? draft.destination_account_id : null,
      payment_method: draft.payment_method,
      notes: draft.notes,
      installment_group_id: groupId,
      installment_number: number,
      installment_total: totalInstallments,
      recurrence_id: null,
      created_at: ts,
      updated_at: ts,
    };
  });
}

function buildSingleTransaction(
  draft: TransactionDraft,
  userId?: string
): Transaction {
  const ts = nowISO();
  return {
    id: generateId(),
    user_id: userId,
    type: draft.type,
    description: draft.description.trim(),
    amount_cents: Math.round(draft.amount_cents),
    transaction_date: draft.transaction_date,
    competence_month: draft.competence_month,
    due_date: draft.type === 'expense' ? draft.due_date : null,
    paid_at:
      draft.status === 'paid'
        ? (draft.paid_at ?? draft.transaction_date)
        : null,
    status: draft.status,
    category_id: draft.type === 'transfer' ? null : normalizeUuid(draft.category_id),
    account_id: draft.account_id,
    destination_account_id:
      draft.type === 'transfer'
        ? normalizeUuid(draft.destination_account_id)
        : null,
    payment_method: draft.type === 'transfer' ? 'transfer' : draft.payment_method,
    notes: draft.notes?.trim() ? draft.notes.trim() : null,
    installment_group_id: null,
    installment_number: null,
    installment_total: null,
    recurrence_id: null,
    created_at: ts,
    updated_at: ts,
  };
}

function sortTransactions(list: Transaction[]): Transaction[] {
  return [...list].sort((a, b) => {
    const comp = b.competence_month.localeCompare(a.competence_month);
    if (comp !== 0) return comp;
    const date = b.transaction_date.localeCompare(a.transaction_date);
    if (date !== 0) return date;
    return b.created_at.localeCompare(a.created_at);
  });
}

async function getCurrentUserId(): Promise<string> {
  if (!supabase) {
    throw new Error('Supabase não configurado.');
  }
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) {
    throw new Error('Sessão expirada. Entre novamente.');
  }
  return data.user.id;
}

/**
 * Interface única de persistência — funciona de forma idêntica no Modo Demonstração
 * (localStorage) e no Supabase (PostgreSQL + RLS).
 */
export const transactionService = {
  async loadWorkspace(): Promise<WorkspaceSnapshot> {
    if (!isSupabaseConfigured || !supabase) {
      const local = readLocalWorkspace();
      const missingRecurrences = ensureRecurrenceOccurrences(
        local.recurrence_rules,
        local.transactions,
        2
      );
      if (missingRecurrences.length > 0) {
        const merged = {
          ...local,
          transactions: sortTransactions([
            ...local.transactions,
            ...missingRecurrences,
          ]),
        };
        writeLocalWorkspace(merged);
        return {
          accounts: merged.accounts,
          categories: merged.categories,
          recurrenceRules: merged.recurrence_rules,
          transactions: merged.transactions,
        };
      }
      return {
        accounts: local.accounts,
        categories: local.categories,
        recurrenceRules: local.recurrence_rules,
        transactions: sortTransactions(local.transactions),
      };
    }

    const userId = await getCurrentUserId();

    const [accRes, catRes, recRes, txRes] = await Promise.all([
      supabase.from('accounts').select('*').order('created_at', { ascending: true }),
      supabase.from('categories').select('*').order('name', { ascending: true }),
      supabase
        .from('recurrence_rules')
        .select('*')
        .order('created_at', { ascending: false }),
      supabase
        .from('transactions')
        .select('*')
        .order('competence_month', { ascending: false })
        .order('transaction_date', { ascending: false }),
    ]);

    if (accRes.error) throw toAppError(accRes.error, 'Não foi possível carregar as contas.');
    if (catRes.error) throw toAppError(catRes.error, 'Não foi possível carregar as categorias.');
    if (recRes.error) throw toAppError(recRes.error, 'Não foi possível carregar as recorrências.');
    if (txRes.error) throw toAppError(txRes.error, 'Não foi possível carregar os lançamentos.');

    let accounts = (accRes.data ?? []) as Account[];
    let categories = (catRes.data ?? []) as Category[];
    const recurrenceRules = (recRes.data ?? []) as RecurrenceRule[];
    let transactions = ((txRes.data ?? []) as Transaction[]).map(
      normalizeTransactionRow
    );

    // Preserva prazos salvos localmente se a coluna target_date ainda não existir no Supabase
    const localDeadlines = readGoalDeadlines();
    accounts = accounts.map((acc) => ({
      ...acc,
      color: typeof acc.color === 'string' && acc.color.trim() ? acc.color.trim() : '#3F5A36',
      target_date: acc.target_date ?? localDeadlines[acc.id] ?? null,
    }));
    categories = categories.map((cat) => ({
      ...cat,
      name: typeof cat.name === 'string' ? cat.name : '',
      color: typeof cat.color === 'string' && cat.color.trim() ? cat.color.trim() : '#3F5A36',
      icon: typeof cat.icon === 'string' && cat.icon.trim() ? cat.icon.trim() : 'Tag',
    }));

    // Primeiro acesso de uma conta nova: cria contas e categorias iniciais
    if (accounts.length === 0) {
      const starterAccounts = buildStarterAccounts(userId);
      const inserted = await supabase
        .from('accounts')
        .insert(starterAccounts)
        .select('*');
      if (inserted.error) {
        throw toAppError(inserted.error, 'Não foi possível criar as contas iniciais.');
      }
      accounts = (inserted.data ?? []) as Account[];
    }

    if (categories.length === 0) {
      const starterCategories = buildStarterCategories(userId);
      const inserted = await supabase
        .from('categories')
        .insert(starterCategories)
        .select('*');
      if (inserted.error) {
        throw toAppError(inserted.error, 'Não foi possível criar as categorias iniciais.');
      }
      categories = (inserted.data ?? []) as Category[];
    }

    // Gera ocorrências mensais idempotentes (chave única recurrence_id + competence_month)
    const missing = ensureRecurrenceOccurrences(
      recurrenceRules,
      transactions,
      2,
      userId
    );
    if (missing.length > 0) {
      const upsertRes = await supabase
        .from('transactions')
        .upsert(
          missing.map((tx) => toSupabaseTransactionRow(tx, userId)),
          {
            onConflict: 'user_id,recurrence_id,competence_month',
            ignoreDuplicates: true,
          }
        )
        .select('*');

      if (!upsertRes.error && upsertRes.data) {
        transactions = sortTransactions([
          ...transactions,
          ...(upsertRes.data as Transaction[]).map(normalizeTransactionRow),
        ]);
      } else {
        // Fallback: recarrega se houve corrida concorrente de duas abas
        const reload = await supabase
          .from('transactions')
          .select('*')
          .order('competence_month', { ascending: false })
          .order('transaction_date', { ascending: false });
        if (!reload.error && reload.data) {
          transactions = (reload.data as Transaction[]).map(
            normalizeTransactionRow
          );
        }
      }
    }

    return { accounts, categories, recurrenceRules, transactions };
  },

  async createTransaction(input: CreateTransactionInput): Promise<Transaction[]> {
    const { draft, installment, recurrence } = input;

    if (!isSupabaseConfigured || !supabase) {
      const local = readLocalWorkspace();
      let created: Transaction[] = [];

      if (installment?.enabled && installment.total_installments >= 2) {
        created = buildInstallmentTransactions(
          draft,
          installment.total_installments
        );
      } else if (recurrence?.enabled) {
        const ts = nowISO();
        const rule: RecurrenceRule = {
          id: generateId(),
          type: draft.type,
          description: draft.description.trim(),
          amount_cents: Math.round(draft.amount_cents),
          day_of_month: recurrence.day_of_month,
          start_date: draft.transaction_date,
          end_date: recurrence.end_date,
          max_occurrences: recurrence.max_occurrences ?? (recurrence.end_date ? null : 12),
          competence_offset_months: recurrence.competence_offset_months ?? 0,
          category_id: draft.type === 'transfer' ? null : draft.category_id,
          account_id: draft.account_id,
          destination_account_id:
            draft.type === 'transfer' ? draft.destination_account_id : null,
          payment_method: draft.payment_method,
          notes: draft.notes?.trim() ? draft.notes.trim() : null,
          active: true,
          created_at: ts,
          updated_at: ts,
        };
        local.recurrence_rules.unshift(rule);

        // Primeira ocorrência respeita o status escolhido pelo usuário
        const firstTx: Transaction = {
          ...buildSingleTransaction(draft),
          recurrence_id: rule.id,
        };
        const generated = ensureRecurrenceOccurrences(
          [rule],
          [firstTx],
          2
        );
        created = [firstTx, ...generated];
      } else {
        created = [buildSingleTransaction(draft)];
      }

      local.transactions = sortTransactions([...created, ...local.transactions]);
      writeLocalWorkspace(local);
      return created;
    }

    const userId = await getCurrentUserId();

    if (installment?.enabled && installment.total_installments >= 2) {
      const batch = buildInstallmentTransactions(
        draft,
        installment.total_installments,
        userId
      ).map((tx) => toSupabaseTransactionRow(tx, userId));
      const { data, error } = await supabase
        .from('transactions')
        .insert(batch)
        .select('*');
      if (error) {
        throw toAppError(error, 'Não foi possível salvar as parcelas.');
      }
      return (data ?? []) as Transaction[];
    }

    if (recurrence?.enabled) {
      const { data: ruleData, error: ruleError } = await supabase
        .from('recurrence_rules')
        .insert({
          user_id: userId,
          type: draft.type,
          description: draft.description.trim(),
          amount_cents: Math.round(draft.amount_cents),
          day_of_month: recurrence.day_of_month,
          start_date: draft.transaction_date,
          end_date: recurrence.end_date || null,
          max_occurrences:
            recurrence.max_occurrences ?? (recurrence.end_date ? null : 12),
          competence_offset_months: recurrence.competence_offset_months ?? 0,
          category_id:
            draft.type === 'transfer' ? null : normalizeUuid(draft.category_id),
          account_id: draft.account_id,
          destination_account_id:
            draft.type === 'transfer'
              ? normalizeUuid(draft.destination_account_id)
              : null,
          payment_method:
            draft.type === 'transfer' ? 'transfer' : draft.payment_method,
          notes: draft.notes?.trim() ? draft.notes.trim() : null,
          active: true,
        })
        .select('*')
        .single();
      if (ruleError) {
        throw toAppError(ruleError, 'Não foi possível criar a regra de recorrência.');
      }

      const rule = ruleData as RecurrenceRule;
      const firstTx: Transaction = {
        ...buildSingleTransaction(draft, userId),
        recurrence_id: rule.id,
      };
      const future = ensureRecurrenceOccurrences([rule], [firstTx], 2, userId);

      const { data, error } = await supabase
        .from('transactions')
        .insert([firstTx, ...future].map((tx) => toSupabaseTransactionRow(tx, userId)))
        .select('*');
      if (error) {
        throw toAppError(error, 'Não foi possível salvar as ocorrências da recorrência.');
      }
      return (data ?? []) as Transaction[];
    }

    const single = toSupabaseTransactionRow(
      buildSingleTransaction(draft, userId),
      userId
    );
    const { data, error } = await supabase
      .from('transactions')
      .insert(single)
      .select('*')
      .single();
    if (error) {
      throw toAppError(error, 'Não foi possível salvar o lançamento.');
    }
    return [data as Transaction];
  },

  async updateTransaction(input: UpdateTransactionInput): Promise<void> {
    const { id, draft, scope, overwritePaidFuture = false } = input;
    const ts = nowISO();

    const commonFields = {
      type: draft.type,
      description: draft.description.trim(),
      amount_cents: Math.round(draft.amount_cents),
      category_id:
        draft.type === 'transfer' ? null : normalizeUuid(draft.category_id),
      account_id: draft.account_id,
      destination_account_id:
        draft.type === 'transfer'
          ? normalizeUuid(draft.destination_account_id)
          : null,
      payment_method:
        draft.type === 'transfer' ? 'transfer' : draft.payment_method,
      notes: draft.notes?.trim() ? draft.notes.trim() : null,
      updated_at: ts,
    };

    if (!isSupabaseConfigured || !supabase) {
      const local = readLocalWorkspace();
      const target = local.transactions.find((t) => t.id === id);
      if (!target) return;

      if (scope === 'single') {
        local.transactions = local.transactions.map((t) =>
          t.id === id
            ? {
                ...t,
                ...commonFields,
                transaction_date: draft.transaction_date,
                competence_month: draft.competence_month,
                due_date: draft.type === 'expense' ? draft.due_date : null,
                status: draft.status,
                paid_at:
                  draft.status === 'paid'
                    ? (draft.paid_at ?? draft.transaction_date)
                    : null,
              }
            : t
        );
      } else if (target.installment_group_id) {
        const baseDesc = draft.description.replace(/\s*\(\d+\/\d+\)\s*$/, '').trim();
        local.transactions = local.transactions.map((t) => {
          if (t.installment_group_id !== target.installment_group_id) return t;
          if ((t.installment_number ?? 0) < (target.installment_number ?? 0)) {
            return t;
          }
          if (
            t.id !== id &&
            t.status === 'paid' &&
            !overwritePaidFuture
          ) {
            return t;
          }
          return {
            ...t,
            ...commonFields,
            description: `${baseDesc} (${t.installment_number}/${t.installment_total})`,
            ...(t.id === id
              ? {
                  transaction_date: draft.transaction_date,
                  competence_month: draft.competence_month,
                  due_date: draft.type === 'expense' ? draft.due_date : null,
                  status: draft.status,
                  paid_at:
                    draft.status === 'paid'
                      ? (draft.paid_at ?? draft.transaction_date)
                      : null,
                }
              : {}),
          };
        });
      } else if (target.recurrence_id) {
        local.transactions = local.transactions.map((t) => {
          if (t.recurrence_id !== target.recurrence_id) return t;
          if (t.competence_month < target.competence_month) return t;
          if (
            t.id !== id &&
            t.status === 'paid' &&
            !overwritePaidFuture
          ) {
            return t;
          }
          return {
            ...t,
            ...commonFields,
            ...(t.id === id
              ? {
                  transaction_date: draft.transaction_date,
                  competence_month: draft.competence_month,
                  due_date: draft.type === 'expense' ? draft.due_date : null,
                  status: draft.status,
                  paid_at:
                    draft.status === 'paid'
                      ? (draft.paid_at ?? draft.transaction_date)
                      : null,
                }
              : {}),
          };
        });
        local.recurrence_rules = local.recurrence_rules.map((r) =>
          r.id === target.recurrence_id
            ? {
                ...r,
                type: draft.type,
                description: draft.description.trim(),
                amount_cents: Math.round(draft.amount_cents),
                category_id: draft.type === 'transfer' ? null : draft.category_id,
                account_id: draft.account_id,
                destination_account_id:
                  draft.type === 'transfer'
                    ? draft.destination_account_id
                    : null,
                payment_method: draft.payment_method,
                notes: draft.notes?.trim() ? draft.notes.trim() : null,
                updated_at: ts,
              }
            : r
        );
      }

      writeLocalWorkspace(local);
      return;
    }

    const { data: targetData, error: fetchErr } = await supabase
      .from('transactions')
      .select('*')
      .eq('id', id)
      .single();
    if (fetchErr) throw toAppError(fetchErr, 'Não foi possível localizar o lançamento.');
    const target = targetData as Transaction;

    // Atualiza o próprio lançamento sempre
    const { error: selfErr } = await supabase
      .from('transactions')
      .update({
        ...commonFields,
        transaction_date: draft.transaction_date,
        competence_month: draft.competence_month,
        due_date: draft.type === 'expense' ? draft.due_date || null : null,
        status: draft.status,
        paid_at:
          draft.status === 'paid'
            ? (draft.paid_at ?? draft.transaction_date)
            : null,
      })
      .eq('id', id);
    if (selfErr) throw toAppError(selfErr, 'Não foi possível atualizar o lançamento.');

    if (scope === 'future' && target.installment_group_id) {
      const baseDesc = draft.description.replace(/\s*\(\d+\/\d+\)\s*$/, '').trim();
      let query = supabase
        .from('transactions')
        .select('id, installment_number, installment_total, status')
        .eq('installment_group_id', target.installment_group_id)
        .gt('installment_number', target.installment_number ?? 0);
      if (!overwritePaidFuture) {
        query = query.eq('status', 'pending');
      }
      const { data: siblings, error: sibErr } = await query;
      if (sibErr) throw toAppError(sibErr, 'Não foi possível atualizar as parcelas futuras.');
      for (const s of siblings ?? []) {
        const { error: updErr } = await supabase
          .from('transactions')
          .update({
            ...commonFields,
            description: `${baseDesc} (${s.installment_number}/${s.installment_total})`,
          })
          .eq('id', s.id);
        if (updErr) throw toAppError(updErr, 'Não foi possível atualizar uma parcela futura.');
      }
    } else if (scope === 'future' && target.recurrence_id) {
      let query = supabase
        .from('transactions')
        .update(commonFields)
        .eq('recurrence_id', target.recurrence_id)
        .gt('competence_month', target.competence_month);
      if (!overwritePaidFuture) {
        query = query.eq('status', 'pending');
      }
      const { error: futErr } = await query;
      if (futErr) throw toAppError(futErr, 'Não foi possível atualizar as recorrências futuras.');

      const { error: ruleErr } = await supabase
        .from('recurrence_rules')
        .update({
          type: draft.type,
          description: draft.description.trim(),
          amount_cents: Math.round(draft.amount_cents),
          category_id:
            draft.type === 'transfer' ? null : normalizeUuid(draft.category_id),
          account_id: draft.account_id,
          destination_account_id:
            draft.type === 'transfer'
              ? normalizeUuid(draft.destination_account_id)
              : null,
          payment_method:
            draft.type === 'transfer' ? 'transfer' : draft.payment_method,
          notes: draft.notes?.trim() ? draft.notes.trim() : null,
        })
        .eq('id', target.recurrence_id);
      if (ruleErr) throw toAppError(ruleErr, 'Não foi possível atualizar a regra de recorrência.');
    }
  },

  /**
   * Exclui um lançamento (ou este e os futuros) e retorna os itens excluídos para permitir Desfazer.
   */
  async deleteTransaction(
    input: DeleteTransactionInput
  ): Promise<Transaction[]> {
    const { id, scope } = input;

    if (!isSupabaseConfigured || !supabase) {
      const local = readLocalWorkspace();
      const target = local.transactions.find((t) => t.id === id);
      if (!target) return [];

      let deleted: Transaction[] = [];
      if (scope === 'single') {
        deleted = [target];
        local.transactions = local.transactions.filter((t) => t.id !== id);
      } else if (target.installment_group_id) {
        deleted = local.transactions.filter(
          (t) =>
            t.installment_group_id === target.installment_group_id &&
            (t.installment_number ?? 0) >= (target.installment_number ?? 0)
        );
        const ids = new Set(deleted.map((d) => d.id));
        local.transactions = local.transactions.filter((t) => !ids.has(t.id));
      } else if (target.recurrence_id) {
        deleted = local.transactions.filter(
          (t) =>
            t.recurrence_id === target.recurrence_id &&
            t.competence_month >= target.competence_month
        );
        const ids = new Set(deleted.map((d) => d.id));
        local.transactions = local.transactions.filter((t) => !ids.has(t.id));
        // Pausa a regra para não regenerar na recarga se apagou as futuras
        local.recurrence_rules = local.recurrence_rules.map((r) =>
          r.id === target.recurrence_id ? { ...r, active: false } : r
        );
      } else {
        deleted = [target];
        local.transactions = local.transactions.filter((t) => t.id !== id);
      }

      writeLocalWorkspace(local);
      return deleted;
    }

    const { data: targetData, error: fetchErr } = await supabase
      .from('transactions')
      .select('*')
      .eq('id', id)
      .single();
    if (fetchErr) throw toAppError(fetchErr, 'Não foi possível localizar o lançamento.');
    const target = targetData as Transaction;

    if (scope === 'single') {
      const { error } = await supabase.from('transactions').delete().eq('id', id);
      if (error) throw toAppError(error, 'Não foi possível excluir o lançamento.');
      return [target];
    }

    if (target.installment_group_id) {
      const { data: toDelete, error: selErr } = await supabase
        .from('transactions')
        .select('*')
        .eq('installment_group_id', target.installment_group_id)
        .gte('installment_number', target.installment_number ?? 0);
      if (selErr) throw toAppError(selErr, 'Não foi possível localizar as parcelas.');
      const { error: delErr } = await supabase
        .from('transactions')
        .delete()
        .eq('installment_group_id', target.installment_group_id)
        .gte('installment_number', target.installment_number ?? 0);
      if (delErr) throw toAppError(delErr, 'Não foi possível excluir as parcelas.');
      return (toDelete ?? []) as Transaction[];
    }

    if (target.recurrence_id) {
      const { data: toDelete, error: selErr } = await supabase
        .from('transactions')
        .select('*')
        .eq('recurrence_id', target.recurrence_id)
        .gte('competence_month', target.competence_month);
      if (selErr) throw toAppError(selErr, 'Não foi possível localizar as recorrências.');
      const { error: delErr } = await supabase
        .from('transactions')
        .delete()
        .eq('recurrence_id', target.recurrence_id)
        .gte('competence_month', target.competence_month);
      if (delErr) throw toAppError(delErr, 'Não foi possível excluir as recorrências.');
      await supabase
        .from('recurrence_rules')
        .update({ active: false })
        .eq('id', target.recurrence_id);
      return (toDelete ?? []) as Transaction[];
    }

    const { error } = await supabase.from('transactions').delete().eq('id', id);
    if (error) throw toAppError(error, 'Não foi possível excluir o lançamento.');
    return [target];
  },

  /**
   * Restaura lançamentos excluídos (usado pelo botão Desfazer).
   */
  async restoreTransactions(items: Transaction[]): Promise<void> {
    if (items.length === 0) return;

    if (!isSupabaseConfigured || !supabase) {
      const local = readLocalWorkspace();
      const existingIds = new Set(local.transactions.map((t) => t.id));
      const missing = items.filter((i) => !existingIds.has(i.id));
      local.transactions = sortTransactions([...missing, ...local.transactions]);
      writeLocalWorkspace(local);
      return;
    }

    const { error } = await supabase.from('transactions').insert(items);
    if (error) throw toAppError(error, 'Não foi possível desfazer a exclusão.');
  },

  async createAccount(
    input: Pick<
      Account,
      'name' | 'type' | 'initial_balance_cents' | 'goal_amount_cents' | 'color'
    > & { target_date?: string | null }
  ): Promise<Account> {
    const ts = nowISO();
    const cleanTargetDate =
      input.type === 'savings_goal' && input.target_date
        ? input.target_date
        : null;

    if (!isSupabaseConfigured || !supabase) {
      const local = readLocalWorkspace();
      const account: Account = {
        id: generateId(),
        name: input.name.trim(),
        type: input.type,
        initial_balance_cents: Math.round(input.initial_balance_cents),
        goal_amount_cents:
          input.type === 'savings_goal' && input.goal_amount_cents
            ? Math.round(input.goal_amount_cents)
            : null,
        target_date: cleanTargetDate,
        color: input.color,
        archived_at: null,
        created_at: ts,
        updated_at: ts,
      };
      local.accounts.push(account);
      writeLocalWorkspace(local);
      return account;
    }

    const userId = await getCurrentUserId();
    const basePayload: {
      user_id: string;
      name: string;
      type: Account['type'];
      initial_balance_cents: number;
      goal_amount_cents: number | null;
      color: string;
      target_date?: string | null;
    } = {
      user_id: userId,
      name: input.name.trim(),
      type: input.type,
      initial_balance_cents: Math.round(input.initial_balance_cents),
      goal_amount_cents:
        input.type === 'savings_goal' && input.goal_amount_cents
          ? Math.round(input.goal_amount_cents)
          : null,
      color: input.color,
    };

    const insertPayload = cleanTargetDate
      ? { ...basePayload, target_date: cleanTargetDate }
      : basePayload;

    const insertRes = await supabase
      .from('accounts')
      .insert(insertPayload)
      .select('*')
      .single();

    if (insertRes.error && cleanTargetDate && isMissingTargetDateCol(insertRes.error)) {
      const fallbackRes = await supabase
        .from('accounts')
        .insert(basePayload)
        .select('*')
        .single();
      if (fallbackRes.error) {
        throw toAppError(fallbackRes.error, 'Não foi possível criar a conta.');
      }
      const created = fallbackRes.data as Account;
      saveGoalDeadlineLocal(created.id, cleanTargetDate);
      return { ...created, target_date: cleanTargetDate };
    }

    if (insertRes.error) {
      throw toAppError(insertRes.error, 'Não foi possível criar a conta.');
    }
    return insertRes.data as Account;
  },

  async updateAccount(
    id: string,
    patch: Partial<
      Pick<
        Account,
        | 'name'
        | 'initial_balance_cents'
        | 'goal_amount_cents'
        | 'target_date'
        | 'color'
        | 'archived_at'
      >
    >
  ): Promise<void> {
    const ts = nowISO();
    if (!isSupabaseConfigured || !supabase) {
      const local = readLocalWorkspace();
      local.accounts = local.accounts.map((a) =>
        a.id === id ? { ...a, ...patch, updated_at: ts } : a
      );
      writeLocalWorkspace(local);
      return;
    }

    const { error } = await supabase
      .from('accounts')
      .update({ ...patch, updated_at: ts })
      .eq('id', id);

    if (error && 'target_date' in patch && isMissingTargetDateCol(error)) {
      const rest = { ...patch };
      const deadline = rest.target_date;
      delete rest.target_date;
      const retry = await supabase
        .from('accounts')
        .update({ ...rest, updated_at: ts })
        .eq('id', id);
      if (retry.error) {
        throw toAppError(retry.error, 'Não foi possível atualizar a conta.');
      }
      saveGoalDeadlineLocal(id, deadline);
      return;
    }

    if (error) throw toAppError(error, 'Não foi possível atualizar a conta.');
    if ('target_date' in patch) {
      saveGoalDeadlineLocal(id, patch.target_date);
    }
  },

  async deleteOrArchiveGoal(
    id: string,
    hasTransactions: boolean
  ): Promise<'deleted' | 'archived'> {
    const ts = nowISO();
    saveGoalDeadlineLocal(id, null);

    if (!isSupabaseConfigured || !supabase) {
      const local = readLocalWorkspace();
      if (hasTransactions) {
        local.accounts = local.accounts.map((a) =>
          a.id === id ? { ...a, archived_at: ts, updated_at: ts } : a
        );
        writeLocalWorkspace(local);
        return 'archived';
      }
      local.accounts = local.accounts.filter((a) => a.id !== id);
      writeLocalWorkspace(local);
      return 'deleted';
    }

    if (hasTransactions) {
      const { error } = await supabase
        .from('accounts')
        .update({ archived_at: ts, updated_at: ts })
        .eq('id', id);
      if (error) throw toAppError(error, 'Não foi possível remover a caixinha.');
      return 'archived';
    }

    const { error } = await supabase.from('accounts').delete().eq('id', id);
    if (error) {
      // Se houver referência FK histórica, arquiva com segurança
      const arch = await supabase
        .from('accounts')
        .update({ archived_at: ts, updated_at: ts })
        .eq('id', id);
      if (arch.error) {
        throw toAppError(arch.error, 'Não foi possível remover a caixinha.');
      }
      return 'archived';
    }
    return 'deleted';
  },

  async createCategory(
    input: Pick<Category, 'name' | 'kind' | 'color' | 'icon'>
  ): Promise<Category> {
    const ts = nowISO();
    if (!isSupabaseConfigured || !supabase) {
      const local = readLocalWorkspace();
      const cat: Category = {
        id: generateId(),
        name: input.name.trim(),
        kind: input.kind,
        color: input.color,
        icon: input.icon,
        archived_at: null,
        created_at: ts,
        updated_at: ts,
      };
      local.categories.push(cat);
      writeLocalWorkspace(local);
      return cat;
    }

    const userId = await getCurrentUserId();
    const { data, error } = await supabase
      .from('categories')
      .insert({
        user_id: userId,
        name: input.name.trim(),
        kind: input.kind,
        color: input.color,
        icon: input.icon,
      })
      .select('*')
      .single();
    if (error) throw toAppError(error, 'Não foi possível criar a categoria.');
    return data as Category;
  },

  async updateCategory(
    id: string,
    patch: Partial<Pick<Category, 'name' | 'color' | 'icon' | 'archived_at'>>
  ): Promise<void> {
    const ts = nowISO();
    if (!isSupabaseConfigured || !supabase) {
      const local = readLocalWorkspace();
      local.categories = local.categories.map((c) =>
        c.id === id ? { ...c, ...patch, updated_at: ts } : c
      );
      writeLocalWorkspace(local);
      return;
    }

    const { error } = await supabase
      .from('categories')
      .update({ ...patch, updated_at: ts })
      .eq('id', id);
    if (error) throw toAppError(error, 'Não foi possível atualizar a categoria.');
  },

  async updateCategoryColorsBatch(
    updates: Array<{ id: string; color: string }>
  ): Promise<void> {
    if (updates.length === 0) return;
    const ts = nowISO();
    if (!isSupabaseConfigured || !supabase) {
      const colorById = new Map(updates.map((u) => [u.id, u.color]));
      const local = readLocalWorkspace();
      local.categories = local.categories.map((c) => {
        const nextColor = colorById.get(c.id);
        return nextColor ? { ...c, color: nextColor, updated_at: ts } : c;
      });
      writeLocalWorkspace(local);
      return;
    }

    const results = await Promise.all(
      updates.map((u) =>
        supabase!
          .from('categories')
          .update({ color: u.color, updated_at: ts })
          .eq('id', u.id)
      )
    );
    const failed = results.find((r) => r.error);
    if (failed?.error) {
      throw toAppError(
        failed.error,
        'Não foi possível atualizar as cores das categorias.'
      );
    }
  },

  async toggleRecurrenceActive(id: string, active: boolean): Promise<void> {
    const ts = nowISO();
    if (!isSupabaseConfigured || !supabase) {
      const local = readLocalWorkspace();
      local.recurrence_rules = local.recurrence_rules.map((r) =>
        r.id === id ? { ...r, active, updated_at: ts } : r
      );
      writeLocalWorkspace(local);
      return;
    }
    const { error } = await supabase
      .from('recurrence_rules')
      .update({ active, updated_at: ts })
      .eq('id', id);
    if (error) throw toAppError(error, 'Não foi possível atualizar a recorrência.');
  },

  async deleteRecurrenceRule(id: string): Promise<void> {
    if (!isSupabaseConfigured || !supabase) {
      const local = readLocalWorkspace();
      local.recurrence_rules = local.recurrence_rules.filter((r) => r.id !== id);
      local.transactions = local.transactions.map((t) =>
        t.recurrence_id === id ? { ...t, recurrence_id: null } : t
      );
      writeLocalWorkspace(local);
      return;
    }
    const { error } = await supabase
      .from('recurrence_rules')
      .delete()
      .eq('id', id);
    if (error) throw toAppError(error, 'Não foi possível excluir a recorrência.');
  },

  async importBackup(preview: BackupImportPreview): Promise<{
    accountsAdded: number;
    categoriesAdded: number;
    transactionsAdded: number;
  }> {
    if (!isSupabaseConfigured || !supabase) {
      const local = readLocalWorkspace();
      const accMap = new Map<string, string>();
      const catMap = new Map<string, string>();

      // Mapeia contas existentes por nome/tipo para evitar duplicação
      for (const a of preview.accountsToAdd) {
        const match = local.accounts.find(
          (ex) => ex.name.toLowerCase() === a.name.toLowerCase() && ex.type === a.type
        );
        if (match) {
          accMap.set(a.id, match.id);
        } else {
          const newId = generateId();
          accMap.set(a.id, newId);
          local.accounts.push({ ...a, id: newId });
        }
      }

      for (const c of preview.categoriesToAdd) {
        const match = local.categories.find(
          (ex) => ex.name.toLowerCase() === c.name.toLowerCase() && ex.kind === c.kind
        );
        if (match) {
          catMap.set(c.id, match.id);
        } else {
          const newId = generateId();
          catMap.set(c.id, newId);
          local.categories.push({ ...c, id: newId });
        }
      }

      const fallbackAccount = local.accounts[0]?.id;
      const newTxs: Transaction[] = preview.transactionsToAdd
        .map((tx): Transaction | null => {
          const mappedAcc = accMap.get(tx.account_id) ?? fallbackAccount;
          if (!mappedAcc) return null;
          const mappedDest = tx.destination_account_id
            ? (accMap.get(tx.destination_account_id) ?? null)
            : null;
          if (tx.type === 'transfer' && (!mappedDest || mappedDest === mappedAcc)) {
            return null;
          }
          return {
            ...tx,
            id: generateId(),
            account_id: mappedAcc,
            destination_account_id: tx.type === 'transfer' ? mappedDest : null,
            category_id:
              tx.type === 'transfer' || !tx.category_id
                ? null
                : (catMap.get(tx.category_id) ?? null),
            recurrence_id: null,
          };
        })
        .filter((t): t is Transaction => t !== null);

      local.transactions = sortTransactions([...newTxs, ...local.transactions]);
      writeLocalWorkspace(local);
      return {
        accountsAdded: preview.accountsToAdd.length,
        categoriesAdded: preview.categoriesToAdd.length,
        transactionsAdded: newTxs.length,
      };
    }

    const userId = await getCurrentUserId();
    const existingSnap = await this.loadWorkspace();
    const accMap = new Map<string, string>();
    const catMap = new Map<string, string>();
    let accountsAdded = 0;
    let categoriesAdded = 0;

    for (const a of preview.accountsToAdd) {
      const match = existingSnap.accounts.find(
        (ex) => ex.name.toLowerCase() === a.name.toLowerCase() && ex.type === a.type
      );
      if (match) {
        accMap.set(a.id, match.id);
      } else {
        const { data, error } = await supabase
          .from('accounts')
          .insert({
            user_id: userId,
            name: a.name,
            type: a.type,
            initial_balance_cents: Math.round(a.initial_balance_cents),
            goal_amount_cents: a.goal_amount_cents,
            color: a.color,
          })
          .select('id')
          .single();
        if (error) throw toAppError(error, 'Não foi possível importar uma conta.');
        accMap.set(a.id, (data as { id: string }).id);
        accountsAdded += 1;
      }
    }

    for (const c of preview.categoriesToAdd) {
      const match = existingSnap.categories.find(
        (ex) => ex.name.toLowerCase() === c.name.toLowerCase() && ex.kind === c.kind
      );
      if (match) {
        catMap.set(c.id, match.id);
      } else {
        const { data, error } = await supabase
          .from('categories')
          .insert({
            user_id: userId,
            name: c.name,
            kind: c.kind,
            color: c.color,
            icon: c.icon,
          })
          .select('id')
          .single();
        if (error) throw toAppError(error, 'Não foi possível importar uma categoria.');
        catMap.set(c.id, (data as { id: string }).id);
        categoriesAdded += 1;
      }
    }

    const fallbackAccount = existingSnap.accounts[0]?.id;
    const rowsToInsert = preview.transactionsToAdd
      .map((tx) => {
        const account_id =
          accMap.get(tx.account_id) ??
          existingSnap.accounts.find((a) => a.id === tx.account_id)?.id ??
          fallbackAccount;
        if (!account_id) return null;
        const destination_account_id = tx.destination_account_id
          ? (accMap.get(tx.destination_account_id) ??
            existingSnap.accounts.find((a) => a.id === tx.destination_account_id)?.id ??
            null)
          : null;
        if (
          tx.type === 'transfer' &&
          (!destination_account_id || destination_account_id === account_id)
        ) {
          return null;
        }
        const category_id =
          tx.type === 'transfer' || !tx.category_id
            ? null
            : (catMap.get(tx.category_id) ??
              existingSnap.categories.find((c) => c.id === tx.category_id)?.id ??
              null);

        return {
          user_id: userId,
          type: tx.type,
          description: tx.description,
          amount_cents: Math.round(tx.amount_cents),
          transaction_date: tx.transaction_date,
          competence_month: tx.competence_month,
          due_date: tx.type === 'expense' ? tx.due_date : null,
          paid_at: tx.status === 'paid' ? (tx.paid_at ?? tx.transaction_date) : null,
          status: tx.status,
          category_id,
          account_id,
          destination_account_id:
            tx.type === 'transfer' ? destination_account_id : null,
          payment_method: tx.payment_method,
          notes: tx.notes,
          installment_group_id: null,
          installment_number: tx.installment_number,
          installment_total: tx.installment_total,
          recurrence_id: null,
        };
      })
      .filter((r): r is NonNullable<typeof r> => r !== null);

    if (rowsToInsert.length > 0) {
      const { error } = await supabase.from('transactions').insert(rowsToInsert);
      if (error) throw toAppError(error, 'Não foi possível importar os lançamentos.');
    }

    return {
      accountsAdded,
      categoriesAdded,
      transactionsAdded: rowsToInsert.length,
    };
  },

  async clearAllData(mode: 'transactions' | 'everything'): Promise<void> {
    if (!isSupabaseConfigured || !supabase) {
      const local = readLocalWorkspace();
      if (mode === 'transactions') {
        writeLocalWorkspace({
          ...local,
          transactions: [],
          recurrence_rules: [],
        });
      } else {
        // Recomeça com contas/categorias vazias (mas mantém pelo menos 1 conta se criar depois)
        writeLocalWorkspace({
          accounts: [],
          categories: [],
          recurrence_rules: [],
          transactions: [],
        });
      }
      return;
    }

    const userId = await getCurrentUserId();

    const delTx = await supabase
      .from('transactions')
      .delete()
      .eq('user_id', userId);
    if (delTx.error) throw toAppError(delTx.error, 'Não foi possível apagar os lançamentos.');

    const delRec = await supabase
      .from('recurrence_rules')
      .delete()
      .eq('user_id', userId);
    if (delRec.error) throw toAppError(delRec.error, 'Não foi possível apagar as recorrências.');

    if (mode === 'everything') {
      const delCat = await supabase
        .from('categories')
        .delete()
        .eq('user_id', userId);
      if (delCat.error) throw toAppError(delCat.error, 'Não foi possível apagar as categorias.');

      const delAcc = await supabase
        .from('accounts')
        .delete()
        .eq('user_id', userId);
      if (delAcc.error) throw toAppError(delAcc.error, 'Não foi possível apagar as contas.');
    }
  },

  resetDemo(): WorkspaceSnapshot {
    const fresh = resetLocalWorkspace();
    return {
      accounts: fresh.accounts,
      categories: fresh.categories,
      recurrenceRules: fresh.recurrence_rules,
      transactions: sortTransactions(fresh.transactions),
    };
  },
};
