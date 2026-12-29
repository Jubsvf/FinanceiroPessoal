import { ChangeEvent, FormEvent, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  Download,
  LogOut,
  Palette,
  Pause,
  Pencil,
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
  pickNextUnusedColor,
} from '../utils/labels';
import { formatCentsBRL, parseBRLToCents } from '../utils/money';
import { ColorPalettePicker } from './ColorPalettePicker';

interface MaisViewProps {
  lang: Language;
  section: MoreSection;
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
  onUpdateCategory: (
    id: string,
    patch: { name: string; color: string; icon: string }
  ) => Promise<void>;
  onBulkUpdateCategoryColors: (
    updates: Array<{ id: string; color: string }>
  ) => Promise<void>;
  onArchiveCategory: (id: string, archive: boolean) => Promise<void>;
  onToggleRecurrence: (id: string, active: boolean) => Promise<void>;
  onDeleteRecurrence: (id: string) => Promise<void>;
  onConfirmImport: (preview: BackupImportPreview) => Promise<void>;
  onClearData: (mode: 'transactions' | 'everything') => Promise<void>;
  onResetDemo: () => void;
  onSignOut: () => Promise<void>;
}

export function MaisView({
  lang,
  section,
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
  onUpdateCategory,
  onBulkUpdateCategoryColors,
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

  // Form Contas
  const [accName, setAccName] = useState('');
  const [accType, setAccType] = useState<AccountType>('checking');
  const [accInit, setAccInit] = useState('');
  const [accColor, setAccColor] = useState(MOSS_PALETTE_OPTIONS[0]);
  const [accErr, setAccErr] = useState<string | null>(null);

  // Form Categorias
  const [catName, setCatName] = useState('');
  const [catKind, setCatKind] = useState<CategoryKind>('expense');
  const [catColor, setCatColor] = useState(() =>
    pickNextUnusedColor(categories.map((c) => c.color))
  );
  const [catIcon, setCatIcon] = useState('Tag');
  const [catErr, setCatErr] = useState<string | null>(null);
  const [applyingUniqueColors, setApplyingUniqueColors] = useState(false);
  const [editingCatId, setEditingCatId] = useState<string | null>(null);
  const [editCatName, setEditCatName] = useState('');
  const [editCatColor, setEditCatColor] = useState(MOSS_PALETTE_OPTIONS[0]);
  const [editCatIcon, setEditCatIcon] = useState('Tag');
  const [editCatErr, setEditCatErr] = useState<string | null>(null);
  const [savingEditCat, setSavingEditCat] = useState(false);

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
      setCatColor(
        pickNextUnusedColor([...categories.map((c) => c.color), catColor])
      );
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

  const handleApplyUniqueColors = async () => {
    if (categories.length === 0) return;
    setApplyingUniqueColors(true);
    setCatErr(null);
    try {
      const assigned: string[] = [];
      const updates: Array<{ id: string; color: string }> = [];
      for (const cat of categories) {
        const nextHex = pickNextUnusedColor(assigned);
        assigned.push(nextHex);
        if ((cat.color || '').trim().toUpperCase() !== nextHex.toUpperCase()) {
          updates.push({ id: cat.id, color: nextHex });
        }
      }
      if (updates.length > 0) {
        await onBulkUpdateCategoryColors(updates);
      }
      setCatColor(pickNextUnusedColor(assigned));
    } catch (err) {
      setCatErr(
        extractErrorMessage(
          err,
          isEn
            ? 'Could not apply unique colors.'
            : 'Não foi possível aplicar cores diferentes.',
          lang
        )
      );
    } finally {
      setApplyingUniqueColors(false);
    }
  };

  const normalizeSafeColor = (raw: unknown): string => {
    if (typeof raw !== 'string') return MOSS_PALETTE_OPTIONS[0];
    const trimmed = raw.trim();
    if (/^#[0-9A-Fa-f]{6}$/.test(trimmed)) return trimmed.toUpperCase();
    if (/^#[0-9A-Fa-f]{3}$/.test(trimmed)) {
      const [, r, g, b] = trimmed;
      return `#${r}${r}${g}${g}${b}${b}`.toUpperCase();
    }
    return MOSS_PALETTE_OPTIONS[0];
  };

  const startEditCategory = (cat: Category) => {
    setEditingCatId(cat.id);
    setEditCatName(typeof cat.name === 'string' ? cat.name : '');
    setEditCatColor(normalizeSafeColor(cat.color));
    setEditCatIcon(
      typeof cat.icon === 'string' && cat.icon.trim() ? cat.icon.trim() : 'Tag'
    );
    setEditCatErr(null);
  };

  const handleSaveEditCategory = async (e: FormEvent) => {
    e.preventDefault();
    if (!editingCatId) return;
    setEditCatErr(null);
    if (!editCatName.trim()) {
      setEditCatErr(
        isEn ? 'Enter a category name.' : 'Informe o nome da categoria.'
      );
      return;
    }
    setSavingEditCat(true);
    try {
      await onUpdateCategory(editingCatId, {
        name: editCatName.trim(),
        color: editCatColor,
        icon: editCatIcon,
      });
      setEditingCatId(null);
    } catch (err) {
      setEditCatErr(
        extractErrorMessage(
          err,
          isEn
            ? 'Could not update category.'
            : 'Erro ao atualizar categoria.',
          lang
        )
      );
    } finally {
      setSavingEditCat(false);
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
    'h-10 px-3 text-sm bg-[#EFE9DC] dark:bg-[#111216] border border-[#DFD6C5] dark:border-[#323540] rounded-xl text-[#1F211B] dark:text-[#F1F2F4] placeholder:text-[#867F70] dark:placeholder:text-[#7B808E] focus:bg-[#FAF6EE] dark:focus:bg-[#16171B] focus:border-[#3F5A36] dark:focus:border-[#60A5FA] focus:outline-none';

  return (
    <div className="space-y-5 max-w-4xl">
      {/* CONTAS */}
      {section === 'contas' && (
        <div className="space-y-4">
          <form
            onSubmit={handleAddAccount}
            className="bg-[#FAF6EE] dark:bg-[#16171B] border border-[#DFD6C5] dark:border-[#282A33] rounded-xl p-5 space-y-3"
          >
            <h3 className="text-sm font-semibold text-[#1F211B] dark:text-[#F1F2F4]">
              {t.newAccount}
            </h3>
            <p className="text-xs text-[#625F53] dark:text-[#A1A5B0]">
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

            <div className="pt-1 space-y-3">
              <ColorPalettePicker
                lang={lang}
                value={accColor}
                onChange={setAccColor}
              />
              <div className="flex justify-end">
                <button
                  type="submit"
                  className="h-9 px-4 text-xs font-medium text-white bg-[#3F5A36] hover:bg-[#31472A] dark:bg-[#2563EB] dark:hover:bg-[#1D4ED8] rounded-lg cursor-pointer"
                >
                  {t.addAccount}
                </button>
              </div>
            </div>
            {accErr && (
              <p className="text-xs text-[#B91C1C] dark:text-[#F87171]">
                {accErr}
              </p>
            )}
          </form>

          <section className="bg-[#FAF6EE] dark:bg-[#16171B] border border-[#DFD6C5] dark:border-[#282A33] rounded-xl divide-y divide-[#E8E0D1] dark:divide-[#252730]">
            {accounts.length === 0 ? (
              <div className="p-8 text-center text-sm text-[#625F53] dark:text-[#A1A5B0]">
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
                          className="h-3 w-3 rounded-sm shrink-0 border border-black/10"
                          style={{ backgroundColor: acc.color }}
                          aria-hidden="true"
                        />
                        <p className="text-sm font-medium text-[#1F211B] dark:text-[#F1F2F4] truncate">
                          {acc.name}
                        </p>
                        {acc.archived_at && (
                          <span className="text-[11px] text-[#625F53] dark:text-[#A1A5B0]">
                            · {t.archived}
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-[#625F53] dark:text-[#A1A5B0] mt-0.5">
                        {accountTypeLabels[acc.type]}
                      </p>
                    </div>

                    <div className="flex items-center gap-4 shrink-0">
                      <span className="font-mono text-sm font-semibold text-[#1F211B] dark:text-[#F1F2F4] tabular-nums">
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
                        className="p-1.5 text-[#625F53] dark:text-[#A1A5B0] hover:text-[#1F211B] dark:hover:text-[#F1F2F4] rounded-lg cursor-pointer"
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
            className="bg-[#FAF6EE] dark:bg-[#16171B] border border-[#DFD6C5] dark:border-[#282A33] rounded-xl p-5 space-y-3"
          >
            <h3 className="text-sm font-semibold text-[#1F211B] dark:text-[#F1F2F4]">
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
                  className="h-10 w-10 shrink-0 rounded-xl border border-[#DFD6C5] dark:border-[#323540] bg-[#EFE9DC] dark:bg-[#111216] flex items-center justify-center"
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
            <div className="pt-1 space-y-3">
              <ColorPalettePicker
                lang={lang}
                value={catColor}
                onChange={setCatColor}
              />
              <div className="flex justify-end">
                <button
                  type="submit"
                  className="h-9 px-4 text-xs font-medium text-white bg-[#3F5A36] hover:bg-[#31472A] dark:bg-[#2563EB] dark:hover:bg-[#1D4ED8] rounded-lg cursor-pointer"
                >
                  {t.addCategory}
                </button>
              </div>
            </div>
            {catErr && (
              <p className="text-xs text-[#B91C1C] dark:text-[#F87171]">
                {catErr}
              </p>
            )}
          </form>

          {categories.length > 1 && (
            <div className="flex flex-wrap items-center justify-between gap-2 px-1">
              <p className="text-xs text-[#625F53] dark:text-[#A1A5B0]">
                {(() => {
                  const uniqueCount = new Set(
                    categories.map((c) => (c.color || '').trim().toLowerCase())
                  ).size;
                  const hasDupes = uniqueCount < categories.length;
                  if (hasDupes) {
                    return isEn
                      ? `${categories.length - uniqueCount} category(ies) share the same color.`
                      : `${categories.length - uniqueCount} categoria(s) estão com cor repetida.`;
                  }
                  return isEn
                    ? 'Every category has a unique color.'
                    : 'Cada categoria já está com uma cor diferente.';
                })()}
              </p>
              <button
                type="button"
                disabled={applyingUniqueColors}
                onClick={() => void handleApplyUniqueColors()}
                className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-[#E8EDE2] dark:bg-[#22252E] hover:bg-[#DCE3D4] dark:hover:bg-[#2F3340] border border-[#C3CEB8] dark:border-[#3B3F4D] text-xs font-medium text-[#23331E] dark:text-[#E5E7EB] disabled:opacity-50 cursor-pointer whitespace-nowrap"
              >
                <Palette className="h-3.5 w-3.5" />
                {applyingUniqueColors
                  ? isEn
                    ? 'Applying...'
                    : 'Aplicando...'
                  : isEn
                    ? 'Assign unique colors'
                    : 'Distribuir cores únicas'}
              </button>
            </div>
          )}

          <section className="bg-[#FAF6EE] dark:bg-[#16171B] border border-[#DFD6C5] dark:border-[#282A33] rounded-xl divide-y divide-[#E8E0D1] dark:divide-[#252730]">
            {categories.length === 0 ? (
              <div className="p-8 text-center text-sm text-[#625F53] dark:text-[#A1A5B0]">
                {isEn
                  ? 'No categories yet.'
                  : 'Nenhuma categoria cadastrada.'}
              </div>
            ) : (
              categories.map((cat) => {
                const safeCatColor = normalizeSafeColor(cat.color);
                const safeCatIcon =
                  typeof cat.icon === 'string' && cat.icon.trim()
                    ? cat.icon.trim()
                    : 'Tag';
                const Icon = getCategoryIcon(safeCatIcon);
                const isEditing = editingCatId === cat.id;
                if (isEditing) {
                  const safeEditColor = normalizeSafeColor(editCatColor);
                  const EditIcon = getCategoryIcon(editCatIcon);
                  return (
                    <form
                      key={cat.id}
                      onSubmit={handleSaveEditCategory}
                      className="p-4 sm:p-5 space-y-3 bg-[#EFE9DC] dark:bg-[#1F2128] ring-1 ring-inset ring-[#3F5A36]/35 dark:ring-[#60A5FA]/40"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-xs font-semibold text-[#23331E] dark:text-[#E5E7EB]">
                          {isEn ? 'Edit category' : 'Editar categoria'}
                        </p>
                        <button
                          type="button"
                          onClick={() => setEditingCatId(null)}
                          aria-label={t.cancel}
                          className="p-1 text-[#625F53] dark:text-[#A1A5B0] hover:text-[#1F211B] dark:hover:text-white rounded-md cursor-pointer"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <input
                          type="text"
                          required
                          autoFocus
                          value={editCatName}
                          onChange={(e) => setEditCatName(e.target.value)}
                          placeholder={t.categoryNamePlaceholder}
                          className={inputCls}
                        />
                        <div className="flex items-center gap-2">
                          <span
                            className="h-10 w-10 shrink-0 rounded-xl border border-[#DFD6C5] dark:border-[#323540] bg-[#FAF6EE] dark:bg-[#111216] flex items-center justify-center"
                            aria-hidden="true"
                          >
                            <EditIcon
                              className="h-4 w-4"
                              style={{ color: safeEditColor }}
                            />
                          </span>
                          <select
                            aria-label={t.iconLabel}
                            value={editCatIcon}
                            onChange={(e) => setEditCatIcon(e.target.value)}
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
                      <ColorPalettePicker
                        lang={lang}
                        value={safeEditColor}
                        onChange={setEditCatColor}
                      />
                      {editCatErr && (
                        <p className="text-xs text-[#B91C1C] dark:text-[#F87171]">
                          {editCatErr}
                        </p>
                      )}
                      <div className="flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setEditingCatId(null)}
                          className="h-8 px-3 text-xs font-medium text-[#625F53] dark:text-[#A1A5B0] hover:text-[#1F211B] dark:hover:text-white cursor-pointer"
                        >
                          {t.cancel}
                        </button>
                        <button
                          type="submit"
                          disabled={savingEditCat}
                          className="h-8 px-4 text-xs font-medium text-white bg-[#3F5A36] hover:bg-[#31472A] dark:bg-[#2563EB] dark:hover:bg-[#1D4ED8] disabled:opacity-50 rounded-lg cursor-pointer"
                        >
                          {savingEditCat
                            ? isEn
                              ? 'Saving...'
                              : 'Salvando...'
                            : isEn
                              ? 'Save'
                              : 'Salvar'}
                        </button>
                      </div>
                    </form>
                  );
                }

                return (
                  <div
                    key={cat.id}
                    className={`px-5 py-3 flex items-center justify-between gap-3 ${
                      cat.archived_at ? 'opacity-50' : ''
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className="h-8 w-8 rounded-lg shrink-0 flex items-center justify-center border border-black/10 dark:border-white/10"
                        style={{ backgroundColor: `${safeCatColor}22` }}
                        aria-hidden="true"
                      >
                        <Icon
                          className="h-4 w-4"
                          style={{ color: safeCatColor }}
                        />
                      </span>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-sm font-medium text-[#1F211B] dark:text-[#F1F2F4] truncate">
                            {cat.name}
                          </span>
                          <span className="text-xs text-[#625F53] dark:text-[#A1A5B0]">
                            · {cat.kind === 'income' ? t.incomeOpt : t.expenseOpt}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5 mt-0.5">
                          <span
                            className="h-2.5 w-2.5 rounded-full border border-black/15 shrink-0"
                            style={{ backgroundColor: safeCatColor }}
                            aria-hidden="true"
                          />
                          <span className="font-mono text-[10px] uppercase text-[#625F53] dark:text-[#A1A5B0]">
                            {safeCatColor}
                          </span>
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <span className="hidden sm:inline text-[11px] text-[#7A7566] dark:text-[#8A8F9D] mr-1">
                        {getIconLabel(cat.icon, lang)}
                      </span>
                      <button
                        type="button"
                        onClick={() => startEditCategory(cat)}
                        className="p-1.5 text-[#625F53] dark:text-[#A1A5B0] hover:text-[#3F5A36] dark:hover:text-[#93C5FD] rounded-lg cursor-pointer"
                        aria-label={isEn ? `Edit ${cat.name}` : `Editar ${cat.name}`}
                      >
                        <Pencil className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          void onArchiveCategory(cat.id, !cat.archived_at)
                        }
                        className="p-1.5 text-[#625F53] dark:text-[#A1A5B0] hover:text-[#1F211B] dark:hover:text-[#F1F2F4] rounded-lg cursor-pointer"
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
        <section className="bg-[#FAF6EE] dark:bg-[#16171B] border border-[#DFD6C5] dark:border-[#282A33] rounded-xl divide-y divide-[#E8E0D1] dark:divide-[#252730]">
          {recurrenceRules.length === 0 ? (
            <div className="p-8 text-center text-sm text-[#625F53] dark:text-[#A1A5B0]">
              {t.noRecurrences}
            </div>
          ) : (
            recurrenceRules.map((rule) => (
              <div
                key={rule.id}
                className="px-5 py-4 flex flex-wrap items-center justify-between gap-3"
              >
                <div>
                  <p className="text-sm font-medium text-[#1F211B] dark:text-[#F1F2F4]">
                    {rule.description}
                    {!rule.active && (
                      <span className="text-xs text-[#625F53] dark:text-[#A1A5B0] font-normal">
                        {' '}
                        · {t.paused}
                      </span>
                    )}
                  </p>
                  <p className="text-xs text-[#625F53] dark:text-[#A1A5B0] mt-0.5 tabular-nums">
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
                  <span className="font-mono text-sm font-semibold text-[#1F211B] dark:text-[#F1F2F4] tabular-nums">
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
                    className="p-1.5 text-[#625F53] dark:text-[#A1A5B0] hover:text-[#3F5A36] dark:hover:text-[#93C5FD] rounded-lg cursor-pointer"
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
                    className="p-1.5 text-[#625F53] dark:text-[#A1A5B0] hover:text-[#B91C1C] dark:hover:text-[#F87171] rounded-lg cursor-pointer"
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
          <section className="bg-[#FAF6EE] dark:bg-[#16171B] border border-[#DFD6C5] dark:border-[#282A33] rounded-xl p-5 space-y-4">
            <div>
              <h3 className="text-sm font-semibold text-[#1F211B] dark:text-[#F1F2F4]">
                {t.exportTitle}
              </h3>
              <p className="text-xs text-[#625F53] dark:text-[#A1A5B0] mt-1">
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
                className="inline-flex items-center gap-1.5 h-10 px-4 text-xs font-medium text-white bg-[#3F5A36] hover:bg-[#31472A] dark:bg-[#2563EB] dark:hover:bg-[#1D4ED8] rounded-xl cursor-pointer"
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
                className="inline-flex items-center gap-1.5 h-10 px-4 text-xs font-medium text-[#23331E] dark:text-[#E5E7EB] bg-[#E8EDE2] dark:bg-[#22252E] hover:bg-[#DCE3D4] dark:hover:bg-[#2F3340] rounded-xl cursor-pointer"
              >
                <Download className="h-4 w-4" />
                {t.exportCsv}
              </button>
            </div>
          </section>

          <section className="bg-[#FAF6EE] dark:bg-[#16171B] border border-[#DFD6C5] dark:border-[#282A33] rounded-xl p-5 space-y-4">
            <div>
              <h3 className="text-sm font-semibold text-[#1F211B] dark:text-[#F1F2F4]">
                {t.importTitle}
              </h3>
              <p className="text-xs text-[#625F53] dark:text-[#A1A5B0] mt-1">
                {t.importDesc}
              </p>
            </div>

            <label className="inline-flex items-center gap-2 h-10 px-4 text-xs font-medium text-[#1F211B] dark:text-[#F1F2F4] bg-[#EFE9DC] dark:bg-[#111216] hover:bg-[#E5DCCB] dark:hover:bg-[#23262F] border border-[#DFD6C5] dark:border-[#323540] rounded-xl cursor-pointer">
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
              <div className="bg-[#E8EDE2] dark:bg-[#22252E] border border-[#C3CEB8] dark:border-[#3B3F4D] rounded-xl p-4 space-y-3">
                <p className="text-xs font-semibold text-[#23331E] dark:text-[#E5E7EB]">
                  {isEn ? 'Backup preview' : 'Prévia do backup'} (
                  {importPreview.format.toUpperCase()})
                </p>
                <p className="text-xs text-[#31472A] dark:text-[#B8BCC6] tabular-nums">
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
                    className="h-9 px-4 text-xs font-medium text-white bg-[#3F5A36] hover:bg-[#31472A] dark:bg-[#2563EB] dark:hover:bg-[#1D4ED8] disabled:opacity-40 rounded-lg cursor-pointer"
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
                    className="h-9 px-3 text-xs font-medium text-[#625F53] dark:text-[#A1A5B0] hover:text-[#1F211B] dark:hover:text-[#F1F2F4] cursor-pointer"
                  >
                    {t.cancel}
                  </button>
                </div>
              </div>
            )}
          </section>

          {/* Limpar dados */}
          <section className="bg-[#FAF6EE] dark:bg-[#16171B] border border-red-200/80 dark:border-red-900/50 rounded-xl p-5 space-y-3">
            <div className="flex items-start gap-3">
              <AlertTriangle
                className="h-4 w-4 text-[#B91C1C] dark:text-[#F87171] shrink-0 mt-0.5"
                aria-hidden="true"
              />
              <div>
                <h3 className="text-sm font-semibold text-[#B91C1C] dark:text-[#F87171]">
                  {t.clearTitle}
                </h3>
                <p className="text-xs text-[#625F53] dark:text-[#A1A5B0] mt-1 leading-relaxed">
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
          <section className="bg-[#FAF6EE] dark:bg-[#16171B] border border-[#DFD6C5] dark:border-[#282A33] rounded-xl p-5 space-y-4">
            {isDemo ? (
              <>
                <div>
                  <h3 className="text-sm font-semibold text-[#1F211B] dark:text-[#F1F2F4]">
                    {t.demoTitle}
                  </h3>
                  <p className="text-xs text-[#625F53] dark:text-[#A1A5B0] mt-1 leading-relaxed">
                    {t.demoDesc}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2.5">
                  <button
                    type="button"
                    onClick={onResetDemo}
                    className="inline-flex items-center gap-1.5 h-9 px-3.5 text-xs font-medium text-[#625F53] dark:text-[#F1F2F4] bg-[#EFE9DC] dark:bg-[#111216] hover:bg-[#E5DCCB] dark:hover:bg-[#262933] rounded-lg cursor-pointer"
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
                  <h3 className="text-sm font-semibold text-[#1F211B] dark:text-[#F1F2F4]">
                    {t.supabaseConnected}
                  </h3>
                  <p className="text-xs text-[#625F53] dark:text-[#A1A5B0] mt-1">
                    {t.activeSession}{' '}
                    <span className="font-medium text-[#1F211B] dark:text-[#F1F2F4]">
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
          <div className="relative z-10 w-full max-w-md bg-[#FAF6EE] dark:bg-[#16171B] border border-[#DFD6C5] dark:border-[#282A33] rounded-2xl shadow-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-[#DFD6C5] dark:border-[#282A33] flex items-center justify-between gap-3">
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
                className="p-1 text-[#625F53] dark:text-[#A1A5B0] hover:text-[#1F211B] dark:hover:text-white rounded-lg cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="px-5 py-4 space-y-4 text-xs">
              <div className="space-y-2">
                <label className="flex items-start gap-2.5 p-3 rounded-xl border border-[#DFD6C5] dark:border-[#323540] bg-[#EFE9DC] dark:bg-[#111216] cursor-pointer">
                  <input
                    type="radio"
                    name="clear-scope"
                    checked={clearMode === 'transactions'}
                    onChange={() => setClearMode('transactions')}
                    className="mt-0.5"
                  />
                  <span className="text-[#1F211B] dark:text-[#F1F2F4]">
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
                  className="block font-medium text-[#1F211B] dark:text-[#F1F2F4]"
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

            <div className="px-5 py-3.5 border-t border-[#DFD6C5] dark:border-[#282A33] bg-[#F3EDE2] dark:bg-[#131418] flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setClearModalOpen(false)}
                className="h-9 px-4 text-xs font-medium text-[#625F53] dark:text-[#A1A5B0] hover:text-[#1F211B] dark:hover:text-white rounded-lg cursor-pointer"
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
