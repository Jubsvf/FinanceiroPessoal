import Papa from 'papaparse';
import {
  Account,
  AccountType,
  BackupImportPreview,
  Category,
  CategoryKind,
  FinPlanBackupPayload,
  PaymentMethod,
  Transaction,
  TransactionStatus,
  TransactionType,
} from '../types/finance';
import {
  currentCompetenceMonth,
  formatISODateBR,
  isValidCompetenceMonth,
  isValidISODate,
  parseBRDateToISO,
  todayISO,
} from '../utils/dates';
import { PAYMENT_METHOD_LABELS } from '../utils/labels';
import { centsToBrazilianCsvNumber, parseBRLToCents } from '../utils/money';
import { generateId } from './localStore';

const TYPE_LABEL_PT: Record<TransactionType, string> = {
  income: 'Receita',
  expense: 'Despesa',
  transfer: 'Transferência',
};

const STATUS_LABEL_PT: Record<TransactionStatus, string> = {
  paid: 'Pago',
  pending: 'Pendente',
};

function sanitizeCsvCell(value: string): string {
  const safe = value.replace(/\r?\n/g, ' ').trim();
  // Evita execução de fórmulas em Excel/Sheets (CSV injection)
  if (/^[=+\-@\t\r]/.test(safe)) {
    return `'${safe}`;
  }
  return safe;
}

function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}

/**
 * Exporta os lançamentos do período filtrado em CSV brasileiro (; + vírgula decimal + UTF-8 BOM).
 */
export function exportTransactionsCsv(
  transactions: Transaction[],
  accounts: Account[],
  categories: Category[],
  labelSuffix: string
): void {
  const accMap = new Map(accounts.map((a) => [a.id, a.name]));
  const catMap = new Map(categories.map((c) => [c.id, c.name]));

  const headers = [
    'Data',
    'Competência',
    'Vencimento',
    'Tipo',
    'Descrição',
    'Valor (R$)',
    'Status',
    'Categoria',
    'Conta de Origem',
    'Conta de Destino',
    'Forma de Pagamento',
    'Parcela',
    'Observações',
  ];

  const rows = transactions.map((tx) => {
    const signedCents =
      tx.type === 'expense' ? -tx.amount_cents : tx.amount_cents;
    const parcela =
      tx.installment_number && tx.installment_total
        ? `${tx.installment_number}/${tx.installment_total}`
        : '';

    return [
      formatISODateBR(tx.transaction_date),
      tx.competence_month,
      tx.due_date ? formatISODateBR(tx.due_date) : '',
      TYPE_LABEL_PT[tx.type],
      sanitizeCsvCell(tx.description),
      centsToBrazilianCsvNumber(signedCents),
      STATUS_LABEL_PT[tx.status],
      sanitizeCsvCell(tx.category_id ? (catMap.get(tx.category_id) ?? '') : ''),
      sanitizeCsvCell(accMap.get(tx.account_id) ?? ''),
      sanitizeCsvCell(
        tx.destination_account_id
          ? (accMap.get(tx.destination_account_id) ?? '')
          : ''
      ),
      PAYMENT_METHOD_LABELS[tx.payment_method] ?? tx.payment_method,
      parcela,
      sanitizeCsvCell(tx.notes ?? ''),
    ];
  });

  const csvContent = Papa.unparse(
    { fields: headers, data: rows },
    { delimiter: ';', quotes: true }
  );

  const blob = new Blob([`\uFEFF${csvContent}`], {
    type: 'text/csv;charset=utf-8;',
  });
  const slug = labelSuffix.replace(/[^a-zA-Z0-9-_]/g, '-');
  triggerDownload(blob, `finplan-lancamentos-${slug}.csv`);
}

/**
 * Exporta backup completo em JSON (contas, categorias, recorrências e lançamentos).
 */
export function exportBackupJson(payload: Omit<FinPlanBackupPayload, 'version' | 'exported_at' | 'source'>): void {
  const full: FinPlanBackupPayload = {
    version: 1,
    exported_at: new Date().toISOString(),
    source: 'finplan',
    ...payload,
  };
  const blob = new Blob([JSON.stringify(full, null, 2)], {
    type: 'application/json;charset=utf-8;',
  });
  triggerDownload(blob, `finplan-backup-${todayISO()}.json`);
}

const VALID_ACCOUNT_TYPES = new Set<AccountType>([
  'checking',
  'benefit',
  'cash',
  'savings_goal',
  'credit_card',
]);

const VALID_CATEGORY_KINDS = new Set<CategoryKind>(['income', 'expense']);

const VALID_TX_TYPES = new Set<TransactionType>([
  'income',
  'expense',
  'transfer',
]);

const VALID_STATUS = new Set<TransactionStatus>(['paid', 'pending']);

const VALID_METHODS = new Set<PaymentMethod>([
  'pix',
  'credit',
  'debit',
  'cash',
  'benefit',
  'transfer',
  'other',
]);

function normalizeColor(c: unknown): string {
  return typeof c === 'string' && /^#[0-9A-Fa-f]{6}$/.test(c) ? c : '#3F5A36';
}

/**
 * Valida um arquivo JSON ou CSV exportado pelo próprio FinPlan e monta a prévia antes de gravar.
 */
export function parseBackupFile(
  filename: string,
  content: string,
  existingAccounts: Account[],
  existingCategories: Category[]
): BackupImportPreview {
  const isJson = filename.toLowerCase().endsWith('.json') || content.trimStart().startsWith('{');
  const warnings: string[] = [];
  const ts = new Date().toISOString();

  if (isJson) {
    let parsed: Record<string, unknown>;
    try {
      parsed = JSON.parse(content) as Record<string, unknown>;
    } catch {
      throw new Error('Arquivo JSON inválido ou corrompido.');
    }

    const rawAccounts = Array.isArray(parsed.accounts) ? parsed.accounts : [];
    const rawCategories = Array.isArray(parsed.categories) ? parsed.categories : [];
    const rawTransactions = Array.isArray(parsed.transactions) ? parsed.transactions : [];

    const accountsToAdd: Account[] = [];
    for (const item of rawAccounts) {
      if (!item || typeof item !== 'object') continue;
      const a = item as Record<string, unknown>;
      const name = typeof a.name === 'string' ? a.name.trim().slice(0, 80) : '';
      const type = a.type as AccountType;
      if (!name || !VALID_ACCOUNT_TYPES.has(type)) {
        warnings.push('Uma conta do backup foi ignorada por dados inválidos.');
        continue;
      }
      accountsToAdd.push({
        id: typeof a.id === 'string' ? a.id : generateId(),
        name,
        type,
        initial_balance_cents: Number.isFinite(Number(a.initial_balance_cents))
          ? Math.round(Number(a.initial_balance_cents))
          : 0,
        goal_amount_cents:
          a.goal_amount_cents !== null &&
          a.goal_amount_cents !== undefined &&
          Number(a.goal_amount_cents) > 0
            ? Math.round(Number(a.goal_amount_cents))
            : null,
        color: normalizeColor(a.color),
        archived_at: null,
        created_at: ts,
        updated_at: ts,
      });
    }

    const categoriesToAdd: Category[] = [];
    for (const item of rawCategories) {
      if (!item || typeof item !== 'object') continue;
      const c = item as Record<string, unknown>;
      const name = typeof c.name === 'string' ? c.name.trim().slice(0, 60) : '';
      const kind = c.kind as CategoryKind;
      if (!name || !VALID_CATEGORY_KINDS.has(kind)) continue;
      categoriesToAdd.push({
        id: typeof c.id === 'string' ? c.id : generateId(),
        name,
        kind,
        color: normalizeColor(c.color),
        icon: typeof c.icon === 'string' ? c.icon : 'Tag',
        archived_at: null,
        created_at: ts,
        updated_at: ts,
      });
    }

    const transactionsToAdd: Transaction[] = [];
    let skippedCount = 0;

    for (const item of rawTransactions) {
      if (!item || typeof item !== 'object') {
        skippedCount += 1;
        continue;
      }
      const t = item as Record<string, unknown>;
      const type = t.type as TransactionType;
      const description =
        typeof t.description === 'string' ? t.description.trim().slice(0, 140) : '';
      const amount = Math.round(Number(t.amount_cents));
      const txDate = typeof t.transaction_date === 'string' ? t.transaction_date : '';
      const compMonth =
        typeof t.competence_month === 'string' && isValidCompetenceMonth(t.competence_month)
          ? t.competence_month
          : txDate.slice(0, 7);
      const status = VALID_STATUS.has(t.status as TransactionStatus)
        ? (t.status as TransactionStatus)
        : 'paid';
      const method = VALID_METHODS.has(t.payment_method as PaymentMethod)
        ? (t.payment_method as PaymentMethod)
        : 'other';

      if (
        !VALID_TX_TYPES.has(type) ||
        !description ||
        !Number.isSafeInteger(amount) ||
        amount <= 0 ||
        !isValidISODate(txDate) ||
        !isValidCompetenceMonth(compMonth) ||
        typeof t.account_id !== 'string'
      ) {
        skippedCount += 1;
        continue;
      }

      if (
        type === 'transfer' &&
        (typeof t.destination_account_id !== 'string' ||
          t.destination_account_id === t.account_id)
      ) {
        skippedCount += 1;
        warnings.push(`Transferência "${description}" ignorada sem conta de destino válida.`);
        continue;
      }

      transactionsToAdd.push({
        id: typeof t.id === 'string' ? t.id : generateId(),
        type,
        description,
        amount_cents: amount,
        transaction_date: txDate,
        competence_month: compMonth,
        due_date:
          typeof t.due_date === 'string' && isValidISODate(t.due_date)
            ? t.due_date
            : null,
        paid_at:
          status === 'paid' && typeof t.paid_at === 'string' && isValidISODate(t.paid_at)
            ? t.paid_at
            : status === 'paid'
              ? txDate
              : null,
        status,
        category_id:
          type === 'transfer' || typeof t.category_id !== 'string'
            ? null
            : t.category_id,
        account_id: t.account_id,
        destination_account_id:
          type === 'transfer' ? (t.destination_account_id as string) : null,
        payment_method: method,
        notes: typeof t.notes === 'string' ? t.notes.slice(0, 400) : null,
        installment_group_id: null,
        installment_number:
          Number.isInteger(Number(t.installment_number)) && Number(t.installment_number) > 0
            ? Number(t.installment_number)
            : null,
        installment_total:
          Number.isInteger(Number(t.installment_total)) && Number(t.installment_total) >= 2
            ? Number(t.installment_total)
            : null,
        recurrence_id: null,
        created_at: ts,
        updated_at: ts,
      });
    }

    if (skippedCount > 0) {
      warnings.push(`${skippedCount} registro(s) ignorados por formato inválido.`);
    }

    return {
      format: 'json',
      accountsToAdd,
      categoriesToAdd,
      recurrencesToAdd: [],
      transactionsToAdd,
      skippedCount,
      warnings,
    };
  }

  // Backup CSV do próprio FinPlan
  const sanitized = content.replace(/^\uFEFF/, '');
  const parsedCsv = Papa.parse<Record<string, string>>(sanitized, {
    header: true,
    skipEmptyLines: 'greedy',
  });

  const rows = parsedCsv.data;
  const transactionsToAdd: Transaction[] = [];
  let skippedCount = 0;

  const findAccountId = (name: string): string | null => {
    const clean = name.trim().toLowerCase();
    if (!clean) return existingAccounts[0]?.id ?? null;
    const match = existingAccounts.find((a) => a.name.toLowerCase() === clean);
    return match?.id ?? existingAccounts[0]?.id ?? null;
  };

  const findCategoryId = (name: string, type: TransactionType): string | null => {
    if (type === 'transfer') return null;
    const clean = name.trim().toLowerCase();
    if (!clean) return null;
    const kind: CategoryKind = type === 'income' ? 'income' : 'expense';
    return (
      existingCategories.find(
        (c) => c.name.toLowerCase() === clean && c.kind === kind
      )?.id ?? null
    );
  };

  rows.forEach((row, idx) => {
    const rawType = (row['Tipo'] ?? '').trim().toLowerCase();
    const type: TransactionType | null = rawType.includes('receita')
      ? 'income'
      : rawType.includes('despesa')
        ? 'expense'
        : rawType.includes('transf')
          ? 'transfer'
          : null;

    const description = (row['Descrição'] ?? '').replace(/^'/, '').trim();
    const rawAmount = (row['Valor (R$)'] ?? '').replace('-', '').trim();
    const amountCents = parseBRLToCents(rawAmount);
    const txDate = parseBRDateToISO(row['Data'] ?? '');
    const compRaw = (row['Competência'] ?? '').trim();
    const competenceMonth = isValidCompetenceMonth(compRaw)
      ? compRaw
      : (txDate?.slice(0, 7) ?? currentCompetenceMonth());
    const status: TransactionStatus = (row['Status'] ?? '')
      .toLowerCase()
      .includes('pend')
      ? 'pending'
      : 'paid';

    const accountId = findAccountId(row['Conta de Origem'] ?? '');
    const destId =
      type === 'transfer'
        ? findAccountId(row['Conta de Destino'] ?? '')
        : null;

    if (!type || !description || !amountCents || amountCents <= 0 || !txDate || !accountId) {
      skippedCount += 1;
      warnings.push(`Linha ${idx + 2} ignorada por campo obrigatório inválido.`);
      return;
    }

    if (type === 'transfer' && (!destId || destId === accountId)) {
      skippedCount += 1;
      warnings.push(`Linha ${idx + 2}: transferência sem conta de destino distinta.`);
      return;
    }

    transactionsToAdd.push({
      id: generateId(),
      type,
      description: description.slice(0, 140),
      amount_cents: amountCents,
      transaction_date: txDate,
      competence_month: competenceMonth,
      due_date: parseBRDateToISO(row['Vencimento'] ?? ''),
      paid_at: status === 'paid' ? txDate : null,
      status,
      category_id: findCategoryId(row['Categoria'] ?? '', type),
      account_id: accountId,
      destination_account_id: type === 'transfer' ? destId : null,
      payment_method: type === 'transfer' ? 'transfer' : 'other',
      notes: (row['Observações'] ?? '').replace(/^'/, '').trim() || null,
      installment_group_id: null,
      installment_number: null,
      installment_total: null,
      recurrence_id: null,
      created_at: ts,
      updated_at: ts,
    });
  });

  return {
    format: 'csv',
    accountsToAdd: [],
    categoriesToAdd: [],
    recurrencesToAdd: [],
    transactionsToAdd,
    skippedCount,
    warnings,
  };
}
