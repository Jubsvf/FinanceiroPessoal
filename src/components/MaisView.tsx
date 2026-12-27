import { ChangeEvent, FormEvent, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  Download,
  LogOut,
  Pause,
  Play,
  RotateCcw,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  ACCOUNT_TYPE_LABELS_I18N,
  Language,
  UI_TEXT,
} from '../i18n/translations';
import {
  exportBackupJson,
  exportTransactionsCsv,
  parseBackupFile,
} from '../services/backupService';
import { AccountBalanceInfo } from '../services/financeMath';
import {
  Account,
  AccountType,
  BackupImportPreview,
  Category,
  CategoryKind,
  MoreSection,
  RecurrenceRule,
  Transaction,
} from '../types/finance';
import { formatISODateBR } from '../utils/dates';
import { extractErrorMessage } from '../utils/errors';
import {
  getCategoryIcon,
  getIconLabel,
  ICON_OPTIONS,
  MOSS_PALETTE_OPTIONS,
} from '../utils/labels';
import { formatCentsBRL, parseBRLToCents } from '../utils/money';

interface MaisViewProps {
  lang: Language;
  accounts: Account[];
  categories: Category[];
  recurrenceRules: RecurrenceRule[];
  transactions: Transaction[];
  balances: Map<string, AccountBalanceInfo>;
  isDemo: boolean;
  userEmail: string | null;
  onCreateAccount: (input: {
    name: string;
    type: AccountType;
    initial_balance_cents: number;
    goal_amount_cents: number | null;
    color: string;
  }) => Promise<void>;
  onArchiveAccount: (id: string, archive: boolean) => Promise<void>;
  onCreateCategory: (input: {
    name: string;
    kind: CategoryKind;
    color: string;
    icon: string;
  }) => Promise<void>;
  onArchiveCategory: (id: string, archive: boolean) => Promise<void>;
  onToggleRecurrence: (id: string, active: boolean) => Promise<void>;
  onDeleteRecurrence: (id: string) => Promise<void>;
  onConfirmImport: (preview: BackupImportPreview) => Promise<void>;
  onClearData: (mode: 'transactions' | 'everything') => Promise<void>;
  onResetDemo: () => void;
  onSignOut: () => Promise<void>;
}

const TAB_ORDER: MoreSection[] = [
  'contas',
  'categorias',
  'recorrencias',
  'backup',
  'conta',
];

export function MaisView({
  lang,
  accounts,
  categories,
  recurrenceRules,
  transactions,
  balances,
  isDemo,
  userEmail,
  onCreateAccount,
  onArchiveAccount,
  onCreateCategory,
  onArchiveCategory,
  onToggleRecurrence,
  onDeleteRecurrence,
  onConfirmImport,
  onClearData,
  onResetDemo,
  onSignOut,
}: MaisViewProps) {
  const t = UI_TEXT[lang].more;
  const isEn = lang === 'en';
  const accountTypeLabels = ACCOUNT_TYPE_LABELS_I18N[lang];

  const [section, setSection] = useState<MoreSection>('contas');

  // Form Contas
  const [accName, setAccName] = useState('');
  const [accType, setAccType] = useState<AccountType>('checking');
  const [accInit, setAccInit] = useState('');
  const [accColor, setAccColor] = useState(MOSS_PALETTE_OPTIONS[0]);
  const [accErr, setAccErr] = useState<string | null>(null);

  // Form Categorias
  const [catName, setCatName] = useState('');
  const [catKind, setCatKind] = useState<CategoryKind>('expense');
  const [catColor, setCatColor] = useState(MOSS_PALETTE_OPTIONS[0]);
  const [catIcon, setCatIcon] = useState('Tag');
  const [catErr, setCatErr] = useState<string | null>(null);

  // Importação Backup
  const [importPreview, setImportPreview] = useState<BackupImportPreview | null>(
    null
  );
  const [importError, setImportError] = useState<string | null>(null);
  const [importing, setImporting] = useState(false);

  // Modal Limpar Dados
  const [clearModalOpen, setClearModalOpen] = useState(false);
  const [clearMode, setClearMode] = useState<'transactions' | 'everything'>(
    'transactions'
  );
  const [clearConfirmText, setClearConfirmText] = useState('');
  const [clearing, setClearing] = useState(false);
  const [clearError, setClearError] = useState<string | null>(null);

  const handleAddAccount = async (e: FormEvent) => {
    e.preventDefault();
    setAccErr(null);
    if (!accName.trim()) {
      setAccErr(isEn ? 'Enter an account name.' : 'Informe o nome da conta.');
      return;
    }
    const initCents = accInit.trim() ? parseBRLToCents(accInit) : 0;
    if (initCents === null) {
      setAccErr(isEn ? 'Invalid initial balance.' : 'Saldo inicial inválido.');
      return;
    }
    try {
      await onCreateAccount({
        name: accName.trim(),
        type: accType,
        initial_balance_cents: initCents,
        goal_amount_cents: null,
        color: accColor,
      });
      setAccName('');
      setAccInit('');
    } catch (err) {
      setAccErr(
        extractErrorMessage(
          err,
          isEn ? 'Could not create account.' : 'Erro ao criar conta.',
          lang
        )
      );
    }
  };

  const handleAddCategory = async (e: FormEvent) => {
    e.preventDefault();
    setCatErr(null);
    if (!catName.trim()) {
      setCatErr(
        isEn ? 'Enter a category name.' : 'Informe o nome da categoria.'
      );
      return;
    }
    try {
      await onCreateCategory({
        name: catName.trim(),
        kind: catKind,
        color: catColor,
        icon: catIcon,
      });
      setCatName('');
    } catch (err) {
      setCatErr(
        extractErrorMessage(
          err,
          isEn ? 'Could not create category.' : 'Erro ao criar categoria.',
          lang
        )
      );
    }
  };

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    setImportError(null);
    setImportPreview(null);
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const content = await file.text();
      const preview = parseBackupFile(file.name, content, accounts, categories);
      setImportPreview(preview);
    } catch (err) {
      setImportError(
        err instanceof Error
          ? err.message
          : isEn
            ? 'Could not read the file.'
            : 'Não foi possível ler o arquivo.'
      );
    } finally {
      e.target.value = '';
    }
  };

  const handleConfirmImport = async () => {
    if (!importPreview) return;
    setImporting(true);
    try {
      await onConfirmImport(importPreview);
      setImportPreview(null);
    } catch (err) {
      setImportError(
        extractErrorMessage(
          err,
          isEn ? 'Import failed.' : 'Falha ao importar backup.',
          lang
        )
      );
    } finally {
      setImporting(false);
    }
  };

  const handleConfirmClear = async () => {
    if (clearConfirmText.trim().toUpperCase() !== t.clearWord) return;
    setClearing(true);
    setClearError(null);
    try {
      await onClearData(clearMode);
      setClearModalOpen(false);
      setClearConfirmText('');
      setClearMode('transactions');
    } catch (err) {
      setClearError(
        extractErrorMessage(
          err,
          isEn
            ? 'Could not clear data.'
            : 'Não foi possível limpar os dados.',
          lang
        )
      );
    } finally {
      setClearing(false);
    }
  };

  const SelectedCatIcon = getCategoryIcon(catIcon);
  const inputCls =
    'h-10 px-3 text-sm bg-[#F6F7F5] dark:bg-[#111710] border border-[#E2E5DF] dark:border-[#2F3B2D] rounded-xl text-[#161B15] dark:text-[#EAF0E7] placeholder:text-[#8A9386] dark:placeholder:text-[#6B7767] focus:bg-white dark:focus:bg-[#171E16] focus:border-[#3F5A36] dark:focus:border-[#6EA861] focus:outline-none';

  return (
    <div className="space-y-5 max-w-4xl">
      {/* Navegação interna */}
      <div className="flex items-center gap-1 p-1 bg-[#EAECE7] dark:bg-[#1C241B] rounded-xl overflow-x-auto table-scroll">
        {TAB_ORDER.map((id) => (
          <button
            key={id}
            type="button"
            onClick={() => setSection(id)}
            className={`px-3.5 py-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              section === id
                ? 'bg-white dark:bg-[#2A3926] text-[#161B15] dark:text-[#EAF0E7] shadow-xs'
                : 'text-[#5A6357] dark:text-[#9BA896] hover:text-[#161B15] dark:hover:text-[#EAF0E7]'
            }`}
          >
            {t[id]}
          </button>
        ))}
      </div>

      {/* CONTAS */}
      {section === 'contas' && (
        <div className="space-y-4">
          <form
            onSubmit={handleAddAccount}
            className="bg-white dark:bg-[#171E16] border border-[#E2E5DF] dark:border-[#2A3528] rounded-xl p-5 space-y-3"
          >
            <h3 className="text-sm font-semibold text-[#161B15] dark:text-[#EAF0E7]">
              {t.newAccount}
            </h3>
            <p className="text-xs text-[#5A6357] dark:text-[#9BA896]">
              {t.accountHint}
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <input
                type="text"
                required
                value={accName}
                onChange={(e) => setAccName(e.target.value)}
                placeholder={t.accountNamePlaceholder}
                className={inputCls}
              />
              <select
                aria-label={isEn ? 'Account type' : 'Tipo de conta'}
                value={accType}
                onChange={(e) => setAccType(e.target.value as AccountType)}
                className={inputCls}
              >
                {Object.entries(accountTypeLabels).map(([k, label]) => (
                  <option key={k} value={k}>
                    {label}
                  </option>
                ))}
              </select>
              <input
                type="text"
                inputMode="decimal"
                value={accInit}
                onChange={(e) => setAccInit(e.target.value)}
                placeholder={t.initialBalancePlaceholder}
                className={`${inputCls} font-mono`}
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <div className="flex items-center gap-2">
                <span className="text-xs text-[#5A6357] dark:text-[#9BA896]">
                  {t.color}
                </span>
                {MOSS_PALETTE_OPTIONS.slice(0, 6).map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setAccColor(c)}
                    className={`h-5 w-5 rounded-full cursor-pointer ${
                      accColor === c
                        ? 'ring-2 ring-offset-2 ring-[#3F5A36] dark:ring-offset-[#171E16]'
                        : ''
                    }`}
                    style={{ backgroundColor: c }}
                  />
                ))}
              </div>
              <button
                type="submit"
                className="h-9 px-4 text-xs font-medium text-white bg-[#3F5A36] hover:bg-[#31472A] rounded-lg cursor-pointer"
              >
                {t.addAccount}
              </button>
            </div>
            {accErr && (
              <p className="text-xs text-[#B91C1C] dark:text-[#F87171]">
                {accErr}
              </p>
            )}
          </form>

          <section className="bg-white dark:bg-[#171E16] border border-[#E2E5DF] dark:border-[#2A3528] rounded-xl divide-y divide-[#EEF0EC] dark:divide-[#242E22]">
            {accounts.length === 0 ? (
              <div className="p-8 text-center text-sm text-[#5A6357] dark:text-[#9BA896]">
                {isEn
                  ? 'No accounts yet. Create one above to start logging.'
                  : 'Nenhuma conta cadastrada. Crie uma acima para começar.'}
              </div>
            ) : (
              accounts.map((acc) => {
                const bal = balances.get(acc.id)?.realizedBalanceCents ?? 0;
                return (
                  <div
                    key={acc.id}
                    className={`px-5 py-3.5 flex items-center justify-between gap-3 ${
                      acc.archived_at ? 'opacity-55' : ''
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span
                          className="h-2.5 w-2.5 rounded-xs shrink-0"
                          style={{ backgroundColor: acc.color }}
                          aria-hidden="true"
                        />
                        <p className="text-sm font-medium text-[#161B15] dark:text-[#EAF0E7] truncate">
                          {acc.name}
                        </p>
                        {acc.archived_at && (
                          <span className="text-[11px] text-[#5A6357] dark:text-[#9BA896]">
                            · {t.archived}
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-[#5A6357] dark:text-[#9BA896] mt-0.5">
                        {accountTypeLabels[acc.type]}
                      </p>
                    </div>

                    <div className="flex items-center gap-4 shrink-0">
                      <span className="font-mono text-sm font-semibold text-[#161B15] dark:text-[#EAF0E7] tabular-nums">
                        {formatCentsBRL(bal)}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          void onArchiveAccount(acc.id, !acc.archived_at)
                        }
                        aria-label={
                          acc.archived_at
                            ? isEn
                              ? 'Restore account'
                              : 'Reativar conta'
                            : isEn
                              ? 'Archive account'
                              : 'Arquivar conta'
                        }
                        className="p-1.5 text-[#5A6357] dark:text-[#9BA896] hover:text-[#161B15] dark:hover:text-[#EAF0E7] rounded-lg cursor-pointer"
                      >
                        <Archive className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </section>
        </div>
      )}

      {/* CATEGORIAS */}
      {section === 'categorias' && (
        <div className="space-y-4">
          <form
            onSubmit={handleAddCategory}
            className="bg-white dark:bg-[#171E16] border border-[#E2E5DF] dark:border-[#2A3528] rounded-xl p-5 space-y-3"
          >
            <h3 className="text-sm font-semibold text-[#161B15] dark:text-[#EAF0E7]">
              {t.newCategory}
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <input
                type="text"
                required
                value={catName}
                onChange={(e) => setCatName(e.target.value)}
                placeholder={t.categoryNamePlaceholder}
                className={inputCls}
              />
              <select
                aria-label={isEn ? 'Category kind' : 'Tipo de categoria'}
                value={catKind}
                onChange={(e) => setCatKind(e.target.value as CategoryKind)}
                className={inputCls}
              >
                <option value="expense">{t.expenseOpt}</option>
                <option value="income">{t.incomeOpt}</option>
              </select>
              <div className="flex items-center gap-2">
                <span
                  className="h-10 w-10 shrink-0 rounded-xl border border-[#E2E5DF] dark:border-[#2F3B2D] bg-[#F6F7F5] dark:bg-[#111710] flex items-center justify-center"
                  aria-hidden="true"
                >
                  <SelectedCatIcon
                    className="h-4 w-4"
                    style={{ color: catColor }}
                  />
                </span>
                <select
                  aria-label={t.iconLabel}
                  value={catIcon}
                  onChange={(e) => setCatIcon(e.target.value)}
                  className={`${inputCls} flex-1 min-w-0`}
                >
                  {ICON_OPTIONS.map((name) => (
                    <option key={name} value={name}>
                      {getIconLabel(name, lang)}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <div className="flex items-center gap-2">
                <span className="text-xs text-[#5A6357] dark:text-[#9BA896]">
                  {t.color}
                </span>
                {MOSS_PALETTE_OPTIONS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setCatColor(c)}
                    className={`h-5 w-5 rounded-full cursor-pointer ${
                      catColor === c
                        ? 'ring-2 ring-offset-2 ring-[#3F5A36] dark:ring-offset-[#171E16]'
                        : ''
                    }`}
                    style={{ backgroundColor: c }}
                  />
                ))}
              </div>
              <button
                type="submit"
                className="h-9 px-4 text-xs font-medium text-white bg-[#3F5A36] hover:bg-[#31472A] rounded-lg cursor-pointer"
              >
                {t.addCategory}
              </button>
            </div>
            {catErr && (
              <p className="text-xs text-[#B91C1C] dark:text-[#F87171]">
                {catErr}
              </p>
            )}
          </form>

          <section className="bg-white dark:bg-[#171E16] border border-[#E2E5DF] dark:border-[#2A3528] rounded-xl divide-y divide-[#EEF0EC] dark:divide-[#242E22]">
            {categories.length === 0 ? (
              <div className="p-8 text-center text-sm text-[#5A6357] dark:text-[#9BA896]">
                {isEn
                  ? 'No categories yet.'
                  : 'Nenhuma categoria cadastrada.'}
              </div>
            ) : (
              categories.map((cat) => {
                const Icon = getCategoryIcon(cat.icon);
                return (
                  <div
                    key={cat.id}
                    className={`px-5 py-3 flex items-center justify-between gap-3 ${
                      cat.archived_at ? 'opacity-50' : ''
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Icon
                        className="h-4 w-4 shrink-0"
                        style={{ color: cat.color }}
                        aria-hidden="true"
                      />
                      <span className="text-sm font-medium text-[#161B15] dark:text-[#EAF0E7] truncate">
                        {cat.name}
                      </span>
                      <span className="text-xs text-[#5A6357] dark:text-[#9BA896]">
                        · {cat.kind === 'income' ? t.incomeOpt : t.expenseOpt}
                      </span>
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      <span className="hidden sm:inline text-[11px] text-[#7C8579] dark:text-[#7A8775]">
                        {getIconLabel(cat.icon, lang)}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          void onArchiveCategory(cat.id, !cat.archived_at)
                        }
                        className="p-1.5 text-[#5A6357] dark:text-[#9BA896] hover:text-[#161B15] dark:hover:text-[#EAF0E7] rounded-lg cursor-pointer"
                        aria-label={
                          cat.archived_at
                            ? isEn
                              ? 'Restore'
                              : 'Reativar'
                            : isEn
                              ? 'Archive'
                              : 'Arquivar'
                        }
                      >
                        <Archive className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </section>
        </div>
      )}

      {/* RECORRÊNCIAS */}
      {section === 'recorrencias' && (
        <section className="bg-white dark:bg-[#171E16] border border-[#E2E5DF] dark:border-[#2A3528] rounded-xl divide-y divide-[#EEF0EC] dark:divide-[#242E22]">
          {recurrenceRules.length === 0 ? (
            <div className="p-8 text-center text-sm text-[#5A6357] dark:text-[#9BA896]">
              {t.noRecurrences}
            </div>
          ) : (
            recurrenceRules.map((rule) => (
              <div
                key={rule.id}
                className="px-5 py-4 flex flex-wrap items-center justify-between gap-3"
              >
                <div>
                  <p className="text-sm font-medium text-[#161B15] dark:text-[#EAF0E7]">
                    {rule.description}
                    {!rule.active && (
                      <span className="text-xs text-[#5A6357] dark:text-[#9BA896] font-normal">
                        {' '}
                        · {t.paused}
                      </span>
                    )}
                  </p>
                  <p className="text-xs text-[#5A6357] dark:text-[#9BA896] mt-0.5 tabular-nums">
                    {isEn ? `Day ${rule.day_of_month}` : `Todo dia ${rule.day_of_month}`} ·{' '}
                    {isEn ? 'start' : 'início'} {formatISODateBR(rule.start_date)}
                    {rule.end_date
                      ? ` · ${isEn ? 'until' : 'até'} ${formatISODateBR(rule.end_date)}`
                      : ` · ${isEn ? 'limit' : 'limite'} ${rule.max_occurrences ?? 12}`}
                    {rule.competence_offset_months > 0 &&
                      (isEn
                        ? ' · finances next month'
                        : ' · financia mês seguinte')}
                  </p>
                </div>

                <div className="flex items-center gap-3 shrink-0">
                  <span className="font-mono text-sm font-semibold text-[#161B15] dark:text-[#EAF0E7] tabular-nums">
                    {formatCentsBRL(rule.amount_cents)}
                  </span>
                  <button
                    type="button"
                    onClick={() => void onToggleRecurrence(rule.id, !rule.active)}
                    aria-label={
                      rule.active
                        ? isEn
                          ? 'Pause rule'
                          : 'Pausar regra'
                        : isEn
                          ? 'Resume rule'
                          : 'Reativar regra'
                    }
                    className="p-1.5 text-[#5A6357] dark:text-[#9BA896] hover:text-[#3F5A36] dark:hover:text-[#86C976] rounded-lg cursor-pointer"
                  >
                    {rule.active ? (
                      <Pause className="h-4 w-4" />
                    ) : (
                      <Play className="h-4 w-4" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => void onDeleteRecurrence(rule.id)}
                    aria-label={
                      isEn ? 'Delete recurrence rule' : 'Remover regra de recorrência'
                    }
                    className="p-1.5 text-[#5A6357] dark:text-[#9BA896] hover:text-[#B91C1C] dark:hover:text-[#F87171] rounded-lg cursor-pointer"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))
          )}
        </section>
      )}

      {/* BACKUP + LIMPAR DADOS */}
      {section === 'backup' && (
        <div className="space-y-4">
          <section className="bg-white dark:bg-[#171E16] border border-[#E2E5DF] dark:border-[#2A3528] rounded-xl p-5 space-y-4">
            <div>
              <h3 className="text-sm font-semibold text-[#161B15] dark:text-[#EAF0E7]">
                {t.exportTitle}
              </h3>
              <p className="text-xs text-[#5A6357] dark:text-[#9BA896] mt-1">
                {t.exportDesc}
              </p>
            </div>
            <div className="flex flex-wrap gap-2.5">
              <button
                type="button"
                onClick={() =>
                  exportBackupJson({
                    accounts,
                    categories,
                    recurrence_rules: recurrenceRules,
                    transactions,
                  })
                }
                className="inline-flex items-center gap-1.5 h-10 px-4 text-xs font-medium text-white bg-[#3F5A36] hover:bg-[#31472A] rounded-xl cursor-pointer"
              >
                <Download className="h-4 w-4" />
                {t.exportJson}
              </button>
              <button
                type="button"
                onClick={() =>
                  exportTransactionsCsv(
                    transactions,
                    accounts,
                    categories,
                    'completo'
                  )
                }
                className="inline-flex items-center gap-1.5 h-10 px-4 text-xs font-medium text-[#23331E] dark:text-[#D5E6CE] bg-[#EEF2EC] dark:bg-[#22301E] hover:bg-[#E1E8DD] dark:hover:bg-[#2D3E28] rounded-xl cursor-pointer"
              >
                <Download className="h-4 w-4" />
                {t.exportCsv}
              </button>
            </div>
          </section>

          <section className="bg-white dark:bg-[#171E16] border border-[#E2E5DF] dark:border-[#2A3528] rounded-xl p-5 space-y-4">
            <div>
              <h3 className="text-sm font-semibold text-[#161B15] dark:text-[#EAF0E7]">
                {t.importTitle}
              </h3>
              <p className="text-xs text-[#5A6357] dark:text-[#9BA896] mt-1">
                {t.importDesc}
              </p>
            </div>

            <label className="inline-flex items-center gap-2 h-10 px-4 text-xs font-medium text-[#161B15] dark:text-[#EAF0E7] bg-[#F6F7F5] dark:bg-[#111710] hover:bg-[#E9ECE7] dark:hover:bg-[#1E271C] border border-[#E2E5DF] dark:border-[#2F3B2D] rounded-xl cursor-pointer">
              <Upload className="h-4 w-4" />
              {t.selectFile}
              <input
                type="file"
                accept=".json,.csv,application/json,text/csv"
                onChange={handleFileChange}
                className="sr-only"
              />
            </label>

            {importError && (
              <div
                role="alert"
                className="text-xs text-[#B91C1C] dark:text-red-200 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 rounded-xl p-3"
              >
                {importError}
              </div>
            )}

            {importPreview && (
              <div className="bg-[#EEF2EC] dark:bg-[#22301E] border border-[#C8D4C2] dark:border-[#3A4D35] rounded-xl p-4 space-y-3">
                <p className="text-xs font-semibold text-[#23331E] dark:text-[#D5E6CE]">
                  {isEn ? 'Backup preview' : 'Prévia do backup'} (
                  {importPreview.format.toUpperCase()})
                </p>
                <p className="text-xs text-[#31472A] dark:text-[#B4C7AC] tabular-nums">
                  {importPreview.accountsToAdd.length} {isEn ? 'account(s)' : 'conta(s)'} ·{' '}
                  {importPreview.categoriesToAdd.length}{' '}
                  {isEn ? 'category(ies)' : 'categoria(s)'} ·{' '}
                  {importPreview.transactionsToAdd.length}{' '}
                  {isEn ? 'transaction(s) ready' : 'lançamento(s) prontos'}
                  {importPreview.skippedCount > 0 &&
                    ` (${importPreview.skippedCount} ${isEn ? 'skipped' : 'ignorados'})`}
                </p>

                {importPreview.warnings.length > 0 && (
                  <ul className="text-[11px] text-[#B45309] dark:text-[#FBBF24] space-y-0.5">
                    {importPreview.warnings.slice(0, 5).map((w, i) => (
                      <li key={i}>· {w}</li>
                    ))}
                  </ul>
                )}

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={
                      importing || importPreview.transactionsToAdd.length === 0
                    }
                    onClick={handleConfirmImport}
                    className="h-9 px-4 text-xs font-medium text-white bg-[#3F5A36] hover:bg-[#31472A] disabled:opacity-40 rounded-lg cursor-pointer"
                  >
                    {importing
                      ? isEn
                        ? 'Importing...'
                        : 'Importando...'
                      : t.confirmImport}
                  </button>
                  <button
                    type="button"
                    onClick={() => setImportPreview(null)}
                    className="h-9 px-3 text-xs font-medium text-[#5A6357] dark:text-[#9BA896] hover:text-[#161B15] dark:hover:text-[#EAF0E7] cursor-pointer"
                  >
                    {t.cancel}
                  </button>
                </div>
              </div>
            )}
          </section>

          {/* Limpar dados */}
          <section className="bg-white dark:bg-[#171E16] border border-red-200/80 dark:border-red-900/50 rounded-xl p-5 space-y-3">
            <div className="flex items-start gap-3">
              <AlertTriangle
                className="h-4 w-4 text-[#B91C1C] dark:text-[#F87171] shrink-0 mt-0.5"
                aria-hidden="true"
              />
              <div>
                <h3 className="text-sm font-semibold text-[#B91C1C] dark:text-[#F87171]">
                  {t.clearTitle}
                </h3>
                <p className="text-xs text-[#5A6357] dark:text-[#9BA896] mt-1 leading-relaxed">
                  {t.clearDesc}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                setClearConfirmText('');
                setClearError(null);
                setClearModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 h-9 px-4 text-xs font-medium text-[#B91C1C] dark:text-red-200 bg-red-50 dark:bg-red-950/50 hover:bg-red-100 dark:hover:bg-red-950/80 border border-red-200 dark:border-red-900/60 rounded-lg cursor-pointer"
            >
              <Trash2 className="h-3.5 w-3.5" />
              {t.clearBtn}
            </button>
          </section>
        </div>
      )}

      {/* CONTA & MODO */}
      {section === 'conta' && (
        <div className="space-y-4">
          <section className="bg-white dark:bg-[#171E16] border border-[#E2E5DF] dark:border-[#2A3528] rounded-xl p-5 space-y-4">
            {isDemo ? (
              <>
                <div>
                  <h3 className="text-sm font-semibold text-[#161B15] dark:text-[#EAF0E7]">
                    {t.demoTitle}
                  </h3>
                  <p className="text-xs text-[#5A6357] dark:text-[#9BA896] mt-1 leading-relaxed">
                    {t.demoDesc}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2.5">
                  <button
                    type="button"
                    onClick={onResetDemo}
                    className="inline-flex items-center gap-1.5 h-9 px-3.5 text-xs font-medium text-[#5A6357] dark:text-[#EAF0E7] bg-[#F6F7F5] dark:bg-[#111710] hover:bg-[#E9ECE7] dark:hover:bg-[#232D21] rounded-lg cursor-pointer"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    {t.restoreDemo}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setClearConfirmText('');
                      setClearError(null);
                      setClearModalOpen(true);
                    }}
                    className="inline-flex items-center gap-1.5 h-9 px-3.5 text-xs font-medium text-[#B91C1C] dark:text-red-200 bg-red-50 dark:bg-red-950/50 hover:bg-red-100 dark:hover:bg-red-950/80 rounded-lg cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    {t.clearBtn}
                  </button>
                </div>
              </>
            ) : (
              <>
                <div>
                  <h3 className="text-sm font-semibold text-[#161B15] dark:text-[#EAF0E7]">
                    {t.supabaseConnected}
                  </h3>
                  <p className="text-xs text-[#5A6357] dark:text-[#9BA896] mt-1">
                    {t.activeSession}{' '}
                    <span className="font-medium text-[#161B15] dark:text-[#EAF0E7]">
                      {userEmail}
                    </span>
                  </p>
                </div>
                <div className="flex flex-wrap gap-2.5">
                  <button
                    type="button"
                    onClick={() => void onSignOut()}
                    className="inline-flex items-center gap-1.5 h-9 px-4 text-xs font-medium text-[#B91C1C] dark:text-red-200 bg-red-50 dark:bg-red-950/50 hover:bg-red-100 dark:hover:bg-red-950/80 rounded-lg cursor-pointer"
                  >
                    <LogOut className="h-4 w-4" />
                    {t.signOutBtn}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setClearConfirmText('');
                      setClearError(null);
                      setClearModalOpen(true);
                    }}
                    className="inline-flex items-center gap-1.5 h-9 px-3.5 text-xs font-medium text-[#B91C1C] dark:text-red-200 border border-red-200 dark:border-red-900/60 hover:bg-red-50 dark:hover:bg-red-950/40 rounded-lg cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    {t.clearBtn}
                  </button>
                </div>
              </>
            )}
          </section>
        </div>
      )}

      {/* Modal de confirmação de limpeza */}
      {clearModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="clear-data-title"
        >
          <div
            className="fixed inset-0 bg-black/50 backdrop-blur-[1px]"
            onClick={() => setClearModalOpen(false)}
            aria-hidden="true"
          />
          <div className="relative z-10 w-full max-w-md bg-white dark:bg-[#171E16] border border-[#E2E5DF] dark:border-[#2A3528] rounded-2xl shadow-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-[#E2E5DF] dark:border-[#2A3528] flex items-center justify-between gap-3">
              <h2
                id="clear-data-title"
                className="text-base font-semibold text-[#B91C1C] dark:text-[#F87171]"
              >
                {t.clearModalTitle}
              </h2>
              <button
                type="button"
                onClick={() => setClearModalOpen(false)}
                aria-label={t.cancel}
                className="p-1 text-[#5A6357] dark:text-[#9BA896] hover:text-[#161B15] dark:hover:text-white rounded-lg cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="px-5 py-4 space-y-4 text-xs">
              <div className="space-y-2">
                <label className="flex items-start gap-2.5 p-3 rounded-xl border border-[#E2E5DF] dark:border-[#2F3B2D] bg-[#F6F7F5] dark:bg-[#111710] cursor-pointer">
                  <input
                    type="radio"
                    name="clear-scope"
                    checked={clearMode === 'transactions'}
                    onChange={() => setClearMode('transactions')}
                    className="mt-0.5"
                  />
                  <span className="text-[#161B15] dark:text-[#EAF0E7]">
                    {t.clearOnlyTx}
                  </span>
                </label>

                <label className="flex items-start gap-2.5 p-3 rounded-xl border border-red-200 dark:border-red-900/50 bg-red-50/60 dark:bg-red-950/30 cursor-pointer">
                  <input
                    type="radio"
                    name="clear-scope"
                    checked={clearMode === 'everything'}
                    onChange={() => setClearMode('everything')}
                    className="mt-0.5"
                  />
                  <span className="text-[#7F1D1D] dark:text-red-200">
                    {t.clearEverything}
                  </span>
                </label>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="clear-confirm-input"
                  className="block font-medium text-[#161B15] dark:text-[#EAF0E7]"
                >
                  {t.clearTypeHint}
                </label>
                <input
                  id="clear-confirm-input"
                  type="text"
                  autoComplete="off"
                  value={clearConfirmText}
                  onChange={(e) => setClearConfirmText(e.target.value)}
                  placeholder={t.clearWord}
                  className={`${inputCls} w-full font-mono uppercase`}
                />
              </div>

              {clearError && (
                <p role="alert" className="text-[#B91C1C] dark:text-[#F87171]">
                  {clearError}
                </p>
              )}
            </div>

            <div className="px-5 py-3.5 border-t border-[#E2E5DF] dark:border-[#2A3528] bg-[#F9FAF8] dark:bg-[#131912] flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setClearModalOpen(false)}
                className="h-9 px-4 text-xs font-medium text-[#5A6357] dark:text-[#9BA896] hover:text-[#161B15] dark:hover:text-white rounded-lg cursor-pointer"
              >
                {t.cancel}
              </button>
              <button
                type="button"
                disabled={
                  clearing ||
                  clearConfirmText.trim().toUpperCase() !== t.clearWord
                }
                onClick={() => void handleConfirmClear()}
                className="h-9 px-4 text-xs font-medium text-white bg-[#B91C1C] hover:bg-red-800 disabled:opacity-40 rounded-lg cursor-pointer"
              >
                {clearing
                  ? isEn
                    ? 'Clearing...'
                    : 'Limpando...'
                  : t.clearConfirmBtn}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
