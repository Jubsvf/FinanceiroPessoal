import { useMemo, useState } from 'react';
import {
  ArrowRight,
  CalendarPlus,
  CheckCircle2,
  Clock,
  Download,
  Pencil,
  RotateCcw,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { findExactDuplicateGroups } from '../utils/duplicates';
import {
  Language,
  PAYMENT_METHOD_LABELS_I18N,
  UI_TEXT,
} from '../i18n/translations';
import { exportTransactionsCsv } from '../services/backupService';
import {
  Account,
  Category,
  FilterState,
  Transaction,
  TransactionStatus,
  TransactionType,
} from '../types/finance';
import {
  formatCompetenceFullLocalized,
  formatCompetenceShortLocalized,
  formatISODateBR,
} from '../utils/dates';
import { getCategoryIcon, normalizeText } from '../utils/labels';
import { formatCentsBRL } from '../utils/money';

interface LancamentosViewProps {
  lang: Language;
  transactions: Transaction[];
  accounts: Account[];
  categories: Category[];
  filters: FilterState;
  availableMonths: string[];
  onFilterChange: (patch: Partial<FilterState>) => void;
  onResetFilters: () => void;
  onEdit: (tx: Transaction) => void;
  onDeleteRequest: (tx: Transaction) => void;
  onTogglePaid: (tx: Transaction) => void;
  showSchedulePreset?: boolean;
  onApplySchedulePreset?: () => Promise<void>;
  onDismissSchedulePreset?: () => void;
  onRemoveDuplicates?: (ids: string[]) => Promise<void>;
  onMarkPendingAsPaid?: (targets: Transaction[]) => Promise<void>;
}

export function LancamentosView({
  lang,
  transactions,
  accounts,
  categories,
  filters,
  availableMonths,
  onFilterChange,
  onResetFilters,
  onEdit,
  onDeleteRequest,
  onTogglePaid,
  showSchedulePreset = false,
  onApplySchedulePreset,
  onDismissSchedulePreset,
  onRemoveDuplicates,
  onMarkPendingAsPaid,
}: LancamentosViewProps) {
  const t = UI_TEXT[lang].ledger;
  const methodLabels = PAYMENT_METHOD_LABELS_I18N[lang];
  const [sortBy, setSortBy] = useState<'date' | 'amount'>('date');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [applyingPreset, setApplyingPreset] = useState(false);
  const [presetError, setPresetError] = useState<string | null>(null);
  const [showDupPreview, setShowDupPreview] = useState(false);
  const [removingDups, setRemovingDups] = useState(false);
  const [markingPaid, setMarkingPaid] = useState(false);

  const duplicateGroups = useMemo(
    () => findExactDuplicateGroups(transactions),
    [transactions]
  );
  const duplicateIds = useMemo(
    () => duplicateGroups.flatMap((g) => g.duplicates.map((d) => d.id)),
    [duplicateGroups]
  );

  const accountMap = useMemo(
    () => new Map(accounts.map((a) => [a.id, a])),
    [accounts]
  );
  const categoryMap = useMemo(
    () => new Map(categories.map((c) => [c.id, c])),
    [categories]
  );

  const filtered = useMemo(() => {
    const q = normalizeText(filters.searchQuery);
    const list = transactions.filter((tx) => {
      if (
        filters.monthKey !== 'ALL' &&
        (tx.competence_month ?? '').slice(0, 7) !== filters.monthKey.slice(0, 7)
      ) {
        return false;
      }
      if (filters.type !== 'ALL' && tx.type !== filters.type) {
        return false;
      }
      if (filters.categoryId !== 'ALL' && tx.category_id !== filters.categoryId) {
        return false;
      }
      if (
        filters.accountId !== 'ALL' &&
        tx.account_id !== filters.accountId &&
        tx.destination_account_id !== filters.accountId
      ) {
        return false;
      }
      if (filters.status !== 'ALL' && tx.status !== filters.status) {
        return false;
      }
      if (q) {
        const catName = tx.category_id ? (categoryMap.get(tx.category_id)?.name ?? '') : '';
        const accName = accountMap.get(tx.account_id)?.name ?? '';
        const destName = tx.destination_account_id
          ? (accountMap.get(tx.destination_account_id)?.name ?? '')
          : '';
        const haystack = normalizeText(
          `${tx.description} ${catName} ${accName} ${destName} ${methodLabels[tx.payment_method] ?? ''} ${tx.notes ?? ''}`
        );
        if (!haystack.includes(q)) return false;
      }
      return true;
    });

    list.sort((a, b) => {
      const cmp =
        sortBy === 'amount'
          ? a.amount_cents - b.amount_cents
          : a.transaction_date.localeCompare(b.transaction_date);
      return sortDir === 'asc' ? cmp : -cmp;
    });

    return list;
  }, [transactions, filters, sortBy, sortDir, accountMap, categoryMap]);

  const hasFilters =
    filters.monthKey !== 'ALL' ||
    filters.type !== 'ALL' ||
    filters.categoryId !== 'ALL' ||
    filters.accountId !== 'ALL' ||
    filters.status !== 'ALL' ||
    filters.searchQuery.trim().length > 0;

  const handleExportCsv = () => {
    exportTransactionsCsv(
      filtered,
      accounts,
      categories,
      filters.monthKey === 'ALL' ? 'todos' : filters.monthKey
    );
  };

  const selectCls =
    'h-9 px-2.5 text-xs bg-[#EFE9DC] dark:bg-[#111216] border border-[#DFD6C5] dark:border-[#323540] rounded-lg text-[#1F211B] dark:text-[#F1F2F4] cursor-pointer';

  return (
    <div className="space-y-4">
      {/* Atalho único para lançar Salário e Vale-alimentação (Dez/26 a Jun/27) */}
      {showSchedulePreset && onApplySchedulePreset && (
        <section className="bg-[#E8EDE2] dark:bg-[#1B1D24] border border-[#C3CEB8] dark:border-[#323540] rounded-xl px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5 min-w-0">
            <CalendarPlus
              className="h-4 w-4 text-[#3F5A36] dark:text-[#93C5FD] shrink-0 mt-0.5"
              aria-hidden="true"
            />
            <div className="min-w-0">
              <p className="text-xs font-semibold text-[#1F211B] dark:text-[#F1F2F4]">
                {lang === 'en'
                  ? 'Quick schedule: Income, Installments, Inter, Parents & Mobile'
                  : 'Agenda pronta: Receitas, Parcelas, Inter, Pais e Internet'}
              </p>
              <p className="text-[11px] text-[#455640] dark:text-[#A1A5B0] mt-0.5 tabular-nums">
                {lang === 'en'
                  ? 'Salary & Voucher set as received · Installments, Inter (14x), Parents (7x) & Mobile internet (12x R$ 45 until Dec/27) as pending · skips duplicates'
                  : 'Salário e Vale como recebidos · Parcelas, Inter (14x), Ajuda aos pais (7x) e Internet do celular (12x R$ 45 até dez/27) como pendentes · sem duplicar'}
              </p>
              {presetError && (
                <p
                  role="alert"
                  className="text-[11px] text-[#B91C1C] dark:text-[#F87171] mt-1"
                >
                  {presetError}
                </p>
              )}
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={applyingPreset}
              onClick={async () => {
                setApplyingPreset(true);
                setPresetError(null);
                try {
                  await onApplySchedulePreset();
                } catch (err) {
                  setPresetError(
                    err instanceof Error
                      ? err.message
                      : lang === 'en'
                        ? 'Could not add scheduled entries.'
                        : 'Não foi possível adicionar os lançamentos.'
                  );
                } finally {
                  setApplyingPreset(false);
                }
              }}
              className="h-8 px-3.5 text-xs font-medium text-white bg-[#3F5A36] hover:bg-[#31472A] dark:bg-[#2563EB] dark:hover:bg-[#1D4ED8] disabled:opacity-50 rounded-lg cursor-pointer whitespace-nowrap"
            >
              {applyingPreset
                ? lang === 'en'
                  ? 'Adding...'
                  : 'Lançando...'
                : lang === 'en'
                  ? 'Add now'
                  : 'Lançar agora'}
            </button>
            {onDismissSchedulePreset && (
              <button
                type="button"
                onClick={onDismissSchedulePreset}
                aria-label={lang === 'en' ? 'Dismiss' : 'Fechar'}
                className="p-1.5 text-[#625F53] dark:text-[#A1A5B0] hover:text-[#1F211B] dark:hover:text-[#F1F2F4] rounded-lg cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
        </section>
      )}

      {/* Aviso de lançamentos exatamente duplicados com revisão antes de remover */}
      {onRemoveDuplicates && duplicateIds.length > 0 && (
        <section className="bg-[#FEF3C7]/70 dark:bg-[#2A2417] border border-[#D97706]/30 dark:border-[#FBBF24]/30 rounded-xl px-4 py-3.5 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-[#92400E] dark:text-[#FDE68A]">
                {lang === 'en'
                  ? `Found ${duplicateIds.length} exact duplicate transaction(s)`
                  : `Encontramos ${duplicateIds.length} lançamento${duplicateIds.length === 1 ? '' : 's'} duplicado${duplicateIds.length === 1 ? '' : 's'}`}
              </p>
              <p className="text-[11px] text-[#92400E]/85 dark:text-[#FDE68A]/80 mt-0.5">
                {lang === 'en'
                  ? 'Same type, description, amount, date and account. Keeps 1 original copy.'
                  : 'Mesmo tipo, descrição, valor, data e conta. Mantém sempre 1 cópia original.'}
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setShowDupPreview((v) => !v)}
                className="h-8 px-3 text-xs font-medium text-[#92400E] dark:text-[#FDE68A] bg-white/70 dark:bg-black/20 hover:bg-white dark:hover:bg-black/30 rounded-lg cursor-pointer whitespace-nowrap"
              >
                {showDupPreview
                  ? lang === 'en'
                    ? 'Hide list'
                    : 'Ocultar lista'
                  : lang === 'en'
                    ? 'Review'
                    : 'Revisar'}
              </button>
              <button
                type="button"
                disabled={removingDups}
                onClick={async () => {
                  setRemovingDups(true);
                  try {
                    await onRemoveDuplicates(duplicateIds);
                    setShowDupPreview(false);
                  } finally {
                    setRemovingDups(false);
                  }
                }}
                className="h-8 px-3.5 text-xs font-medium text-white bg-[#B45309] hover:bg-[#92400E] disabled:opacity-50 rounded-lg cursor-pointer whitespace-nowrap"
              >
                {removingDups
                  ? lang === 'en'
                    ? 'Removing...'
                    : 'Removendo...'
                  : lang === 'en'
                    ? `Remove extras (${duplicateIds.length})`
                    : `Remover extras (${duplicateIds.length})`}
              </button>
            </div>
          </div>

          {showDupPreview && (
            <div className="border-t border-[#D97706]/20 dark:border-[#FBBF24]/20 pt-2.5 max-h-56 overflow-y-auto table-scroll space-y-1">
              {duplicateGroups.map((g) => (
                <div
                  key={g.key}
                  className="flex items-center justify-between gap-3 text-[11px] text-[#78350F] dark:text-[#FEF3C7] tabular-nums"
                >
                  <span className="truncate">
                    {formatISODateBR(g.keep.transaction_date)} ·{' '}
                    {g.keep.description}
                  </span>
                  <span className="font-mono shrink-0">
                    {formatCentsBRL(g.keep.amount_cents)} ·{' '}
                    {lang === 'en'
                      ? `-${g.duplicates.length} extra`
                      : `remover ${g.duplicates.length}`}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Filtros compactos */}
      <section className="bg-[#FAF6EE] dark:bg-[#16171B] border border-[#DFD6C5] dark:border-[#282A33] rounded-xl p-4 space-y-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative flex-1 min-w-[200px]">
            <Search
              className="h-4 w-4 text-[#7A7566] dark:text-[#8A8F9D] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="search"
              value={filters.searchQuery}
              onChange={(e) => onFilterChange({ searchQuery: e.target.value })}
              placeholder={t.searchPlaceholder}
              aria-label={t.searchPlaceholder}
              className="w-full h-9 pl-9 pr-3 text-xs bg-[#EFE9DC] dark:bg-[#111216] border border-[#DFD6C5] dark:border-[#323540] rounded-lg text-[#1F211B] dark:text-[#F1F2F4] placeholder:text-[#867F70] dark:placeholder:text-[#7B808E] focus:bg-[#FAF6EE] dark:focus:bg-[#16171B] focus:border-[#3F5A36] dark:focus:border-[#60A5FA] focus:outline-none"
            />
          </div>

          <button
            type="button"
            onClick={handleExportCsv}
            disabled={filtered.length === 0}
            className="inline-flex items-center gap-1.5 h-9 px-3 text-xs font-medium text-[#23331E] dark:text-[#E5E7EB] bg-[#E8EDE2] dark:bg-[#22252E] hover:bg-[#DCE3D4] dark:hover:bg-[#2F3340] disabled:opacity-40 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5" />
            {t.exportCsv}
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label={UI_TEXT[lang].period.labelMonth}
            value={filters.monthKey}
            onChange={(e) => onFilterChange({ monthKey: e.target.value })}
            className={selectCls}
          >
            <option value="ALL">{t.allMonths}</option>
            {availableMonths.map((mk) => (
              <option key={mk} value={mk}>
                {formatCompetenceFullLocalized(mk, lang)}
              </option>
            ))}
          </select>

          <select
            aria-label={t.allTypes}
            value={filters.type}
            onChange={(e) =>
              onFilterChange({ type: e.target.value as 'ALL' | TransactionType })
            }
            className={selectCls}
          >
            <option value="ALL">{t.allTypes}</option>
            <option value="income">{t.incomePlural}</option>
            <option value="expense">{t.expensePlural}</option>
            <option value="transfer">{t.transferPlural}</option>
          </select>

          <select
            aria-label={t.allAccounts}
            value={filters.accountId}
            onChange={(e) => onFilterChange({ accountId: e.target.value })}
            className={`${selectCls} max-w-[180px]`}
          >
            <option value="ALL">{t.allAccounts}</option>
            {accounts.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>

          <select
            aria-label={t.allCategories}
            value={filters.categoryId}
            onChange={(e) => onFilterChange({ categoryId: e.target.value })}
            className={`${selectCls} max-w-[180px]`}
          >
            <option value="ALL">{t.allCategories}</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>

          <select
            aria-label={t.allStatuses}
            value={filters.status}
            onChange={(e) =>
              onFilterChange({ status: e.target.value as 'ALL' | TransactionStatus })
            }
            className={selectCls}
          >
            <option value="ALL">{t.allStatuses}</option>
            <option value="paid">{t.paidOpt}</option>
            <option value="pending">{t.pendingOpt}</option>
          </select>

          <button
            type="button"
            onClick={() => {
              if (sortBy === 'date') {
                setSortDir((d) => (d === 'desc' ? 'asc' : 'desc'));
              } else {
                setSortBy('date');
                setSortDir('desc');
              }
            }}
            className="h-9 px-2.5 text-xs text-[#625F53] dark:text-[#A1A5B0] hover:text-[#1F211B] dark:hover:text-[#F1F2F4] cursor-pointer"
          >
            {t.dateSort} {sortBy === 'date' ? (sortDir === 'desc' ? '↓' : '↑') : ''}
          </button>

          <button
            type="button"
            onClick={() => {
              if (sortBy === 'amount') {
                setSortDir((d) => (d === 'desc' ? 'asc' : 'desc'));
              } else {
                setSortBy('amount');
                setSortDir('desc');
              }
            }}
            className="h-9 px-2.5 text-xs text-[#625F53] dark:text-[#A1A5B0] hover:text-[#1F211B] dark:hover:text-[#F1F2F4] cursor-pointer"
          >
            {t.amountSort} {sortBy === 'amount' ? (sortDir === 'desc' ? '↓' : '↑') : ''}
          </button>

          {hasFilters && (
            <button
              type="button"
              onClick={onResetFilters}
              className="inline-flex items-center gap-1 h-9 px-2.5 text-xs font-medium text-[#3F5A36] dark:text-[#93C5FD] hover:underline cursor-pointer ml-auto"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              {t.clear}
            </button>
          )}
        </div>
      </section>

      {/* Lista responsiva */}
      <section className="bg-[#FAF6EE] dark:bg-[#16171B] border border-[#DFD6C5] dark:border-[#282A33] rounded-xl overflow-hidden">
        <div className="px-5 py-3 border-b border-[#DFD6C5] dark:border-[#282A33] flex flex-wrap items-center justify-between gap-2 text-xs text-[#625F53] dark:text-[#A1A5B0]">
          <span className="tabular-nums">
            {filtered.length}{' '}
            {filtered.length === 1 ? t.singleCount : t.pluralCount}
          </span>
          {onMarkPendingAsPaid &&
            filtered.some(
              (tx) => tx.status === 'pending' && tx.type === 'income'
            ) && (
              <button
                type="button"
                disabled={markingPaid}
                onClick={async () => {
                  const targets = filtered.filter(
                    (tx) => tx.status === 'pending' && tx.type === 'income'
                  );
                  setMarkingPaid(true);
                  try {
                    await onMarkPendingAsPaid(targets);
                  } finally {
                    setMarkingPaid(false);
                  }
                }}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-[#2E6F40] dark:text-[#6EE792] hover:underline underline-offset-4 disabled:opacity-50 cursor-pointer whitespace-nowrap"
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                {markingPaid
                  ? lang === 'en'
                    ? 'Updating...'
                    : 'Atualizando...'
                  : lang === 'en'
                    ? `Mark incomes as received (${filtered.filter((tx) => tx.status === 'pending' && tx.type === 'income').length})`
                    : `Marcar receitas como recebidas (${filtered.filter((tx) => tx.status === 'pending' && tx.type === 'income').length})`}
              </button>
            )}
        </div>

        {filtered.length === 0 ? (
          <div className="px-5 py-12 text-center space-y-3">
            <p className="text-sm text-[#625F53] dark:text-[#A1A5B0]">
              {transactions.length > 0 && hasFilters
                ? lang === 'en'
                  ? `No transactions match the current filter (${transactions.length} saved in total).`
                  : `Nenhum lançamento neste filtro (${transactions.length} salvo${transactions.length === 1 ? '' : 's'} no total).`
                : t.empty}
            </p>
            {transactions.length > 0 && hasFilters && (
              <button
                type="button"
                onClick={onResetFilters}
                className="inline-flex items-center gap-1.5 h-9 px-4 text-xs font-medium text-white bg-[#3F5A36] hover:bg-[#31472A] dark:bg-[#2563EB] dark:hover:bg-[#1D4ED8] rounded-lg cursor-pointer"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                {lang === 'en'
                  ? 'Show all transactions'
                  : 'Mostrar todos os lançamentos'}
              </button>
            )}
          </div>
        ) : (
          <div className="divide-y divide-[#E8E0D1] dark:divide-[#252730]">
            {filtered.map((tx) => {
              const origin = accountMap.get(tx.account_id);
              const dest = tx.destination_account_id
                ? accountMap.get(tx.destination_account_id)
                : undefined;
              const cat = tx.category_id ? categoryMap.get(tx.category_id) : undefined;
              const Icon = getCategoryIcon(cat?.icon);
              const diffComp = tx.competence_month !== tx.transaction_date.slice(0, 7);

              return (
                <div
                  key={tx.id}
                  className="px-4 sm:px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 hover:bg-[#F3EDE2]/70 dark:hover:bg-[#1F2128] transition-colors"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      {tx.type !== 'transfer' && (
                        <span
                          className="h-6 w-6 rounded-md shrink-0 inline-flex items-center justify-center border border-black/10 dark:border-white/10"
                          style={{ backgroundColor: `${cat?.color ?? '#625F53'}1F` }}
                          aria-hidden="true"
                        >
                          <Icon
                            className="h-3.5 w-3.5"
                            style={{ color: cat?.color ?? '#625F53' }}
                          />
                        </span>
                      )}
                      <p className="text-sm font-medium text-[#1F211B] dark:text-[#F1F2F4] truncate">
                        {tx.description}
                      </p>
                      {tx.recurrence_id && (
                        <span className="text-[11px] text-[#625F53] dark:text-[#A1A5B0]">
                          · {t.recurring}
                        </span>
                      )}
                    </div>

                    <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#625F53] dark:text-[#A1A5B0] tabular-nums">
                      <span className="font-mono">
                        {formatISODateBR(tx.transaction_date)}
                      </span>
                      {diffComp && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-[#3F5A36] dark:text-[#93C5FD] font-medium">
                            {t.finances}{' '}
                            {formatCompetenceShortLocalized(tx.competence_month, lang)}
                          </span>
                        </>
                      )}
                      <span aria-hidden="true">·</span>
                      {tx.type === 'transfer' ? (
                        <span className="inline-flex items-center gap-1">
                          {origin?.name ?? 'Conta'}
                          <ArrowRight className="h-3 w-3" aria-hidden="true" />
                          {dest?.name ?? 'Destino'}
                        </span>
                      ) : (
                        <span>
                          {cat?.name ?? t.noCategory} ·{' '}
                          {origin?.name ?? 'Conta'} ·{' '}
                          {methodLabels[tx.payment_method]}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
                    <button
                      type="button"
                      onClick={() => onTogglePaid(tx)}
                      className={`inline-flex items-center gap-1 text-xs font-medium cursor-pointer ${
                        tx.status === 'paid'
                          ? 'text-[#2E6F40] dark:text-[#6EE792]'
                          : 'text-[#B45309] dark:text-[#FBBF24]'
                      }`}
                    >
                      {tx.status === 'paid' ? (
                        <>
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          {tx.type === 'income' ? t.received : t.paid}
                        </>
                      ) : (
                        <>
                          <Clock className="h-3.5 w-3.5" />
                          {t.pending}
                        </>
                      )}
                    </button>

                    <span
                      className={`font-mono text-sm font-semibold tabular-nums min-w-[104px] text-right ${
                        tx.type === 'income'
                          ? 'text-[#2E6F40] dark:text-[#6EE792]'
                          : tx.type === 'expense'
                            ? 'text-[#1F211B] dark:text-[#F1F2F4]'
                            : 'text-[#3F5A36] dark:text-[#93C5FD]'
                      }`}
                    >
                      {tx.type === 'income'
                        ? '+ '
                        : tx.type === 'expense'
                          ? '- '
                          : ''}
                      {formatCentsBRL(tx.amount_cents)}
                    </span>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => onEdit(tx)}
                        aria-label={`${lang === 'en' ? 'Edit' : 'Editar'} ${tx.description}`}
                        className="p-1.5 text-[#625F53] dark:text-[#A1A5B0] hover:text-[#3F5A36] dark:hover:text-[#93C5FD] rounded-lg cursor-pointer"
                      >
                        <Pencil className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteRequest(tx)}
                        aria-label={`${lang === 'en' ? 'Delete' : 'Excluir'} ${tx.description}`}
                        className="p-1.5 text-[#625F53] dark:text-[#A1A5B0] hover:text-[#B91C1C] dark:hover:text-[#F87171] rounded-lg cursor-pointer"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
