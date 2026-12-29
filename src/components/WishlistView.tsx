import { FormEvent, useMemo, useState } from 'react';
import {
  Check,
  ExternalLink,
  Heart,
  Info,
  Pencil,
  Plus,
  RotateCcw,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import { ACCOUNT_TYPE_LABELS_I18N, Language, UI_TEXT } from '../i18n/translations';
import {
  Account,
  Category,
  WishlistDraft,
  WishlistItem,
  WishlistStatus,
} from '../types/finance';
import {
  currentCompetenceMonth,
  formatISODateBR,
  isValidISODate,
  todayISO,
} from '../utils/dates';
import { extractErrorMessage } from '../utils/errors';
import {
  centsToInputString,
  formatCentsBRL,
  parseBRLToCents,
} from '../utils/money';

interface WishlistViewProps {
  lang: Language;
  items: WishlistItem[];
  accounts: Account[];
  categories: Category[];
  mainBalanceCents: number;
  isLocalFallback: boolean;
  isDemo: boolean;
  onCreate: (draft: WishlistDraft) => Promise<void>;
  onUpdate: (
    id: string,
    patch: Partial<
      Pick<
        WishlistItem,
        'name' | 'url' | 'price_cents' | 'saved_date' | 'status' | 'notes' | 'resolved_at'
      >
    >
  ) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
  onConfirmBought: (payload: {
    item: WishlistItem;
    accountId: string;
    categoryId: string | null;
    transactionDate: string;
    competenceMonth: string;
  }) => Promise<void>;
}

type WishlistFilter = 'all' | WishlistStatus;

function sanitizeExternalUrl(raw: string | null): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const withProtocol = /^https?:\/\//i.test(trimmed)
    ? trimmed
    : `https://${trimmed}`;
  try {
    const parsed = new URL(withProtocol);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

export function WishlistView({
  lang,
  items,
  accounts,
  categories,
  mainBalanceCents,
  isLocalFallback,
  isDemo,
  onCreate,
  onUpdate,
  onDelete,
  onConfirmBought,
}: WishlistViewProps) {
  const t = UI_TEXT[lang].wishlist;
  const isEn = lang === 'en';
  const accountTypeLabels = ACCOUNT_TYPE_LABELS_I18N[lang];

  const [filter, setFilter] = useState<WishlistFilter>('all');
  const [showForm, setShowForm] = useState(false);
  const [editingItem, setEditingItem] = useState<WishlistItem | null>(null);

  const [name, setName] = useState('');
  const [priceInput, setPriceInput] = useState('');
  const [urlInput, setUrlInput] = useState('');
  const [savedDate, setSavedDate] = useState(todayISO());
  const [notes, setNotes] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Modal de registrar compra
  const [buyingItem, setBuyingItem] = useState<WishlistItem | null>(null);
  const [buyAccountId, setBuyAccountId] = useState('');
  const [buyCategoryId, setBuyCategoryId] = useState('');
  const [buyDate, setBuyDate] = useState(todayISO());
  const [buyMonth, setBuyMonth] = useState(currentCompetenceMonth());
  const [buyError, setBuyError] = useState<string | null>(null);
  const [buying, setBuying] = useState(false);

  const spendableAccounts = useMemo(
    () =>
      accounts.filter(
        (a) => !a.archived_at && a.type !== 'savings_goal'
      ),
    [accounts]
  );

  const expenseCategories = useMemo(
    () => categories.filter((c) => !c.archived_at && c.kind === 'expense'),
    [categories]
  );

  const totals = useMemo(() => {
    let saved = 0;
    let bought = 0;
    let gaveUp = 0;
    for (const item of items) {
      if (item.status === 'saved') saved += item.price_cents;
      else if (item.status === 'bought') bought += item.price_cents;
      else if (item.status === 'gave_up') gaveUp += item.price_cents;
    }
    return { saved, bought, gaveUp };
  }, [items]);

  const filteredItems = useMemo(() => {
    if (filter === 'all') return items;
    return items.filter((item) => item.status === filter);
  }, [items, filter]);

  const openCreateForm = () => {
    setEditingItem(null);
    setName('');
    setPriceInput('');
    setUrlInput('');
    setSavedDate(todayISO());
    setNotes('');
    setFormError(null);
    setShowForm(true);
  };

  const openEditForm = (item: WishlistItem) => {
    setEditingItem(item);
    setName(item.name);
    setPriceInput(centsToInputString(item.price_cents));
    setUrlInput(item.url ?? '');
    setSavedDate(item.saved_date);
    setNotes(item.notes ?? '');
    setFormError(null);
    setShowForm(true);
  };

  const openBuyModal = (item: WishlistItem) => {
    const defaultAcc =
      spendableAccounts.find((a) => a.type === 'checking')?.id ??
      spendableAccounts[0]?.id ??
      '';
    const defaultCat =
      expenseCategories.find((c) =>
        c.name.toLowerCase().includes('compra')
      )?.id ??
      expenseCategories[0]?.id ??
      '';
    const tDate = todayISO();
    setBuyingItem(item);
    setBuyAccountId(defaultAcc);
    setBuyCategoryId(defaultCat);
    setBuyDate(tDate);
    setBuyMonth(tDate.slice(0, 7));
    setBuyError(null);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!name.trim()) {
      setFormError(isEn ? 'Enter an item name.' : 'Informe o nome do item.');
      return;
    }
    const priceCents = parseBRLToCents(priceInput);
    if (!priceCents || priceCents <= 0) {
      setFormError(
        isEn ? 'Enter a price greater than zero.' : 'Informe um valor maior que zero.'
      );
      return;
    }
    if (!isValidISODate(savedDate)) {
      setFormError(isEn ? 'Enter a valid date.' : 'Informe uma data válida.');
      return;
    }
    const normalizedUrl = urlInput.trim()
      ? sanitizeExternalUrl(urlInput.trim())
      : null;
    if (urlInput.trim() && !normalizedUrl) {
      setFormError(
        isEn ? 'Enter a valid product link.' : 'Informe um link válido.'
      );
      return;
    }

    setSaving(true);
    try {
      const payload: WishlistDraft = {
        name: name.trim(),
        url: normalizedUrl,
        price_cents: priceCents,
        saved_date: savedDate,
        notes: notes.trim() || null,
      };
      if (editingItem) {
        await onUpdate(editingItem.id, payload);
      } else {
        await onCreate(payload);
      }
      setShowForm(false);
      setEditingItem(null);
    } catch (err) {
      setFormError(
        extractErrorMessage(
          err,
          isEn ? 'Could not save item.' : 'Não foi possível salvar o desejo.',
          lang
        )
      );
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmPurchase = async (e: FormEvent) => {
    e.preventDefault();
    if (!buyingItem) return;
    setBuyError(null);
    if (!buyAccountId) {
      setBuyError(
        isEn ? 'Select an account to debit.' : 'Escolha a conta de onde o valor vai sair.'
      );
      return;
    }
    if (!isValidISODate(buyDate)) {
      setBuyError(isEn ? 'Invalid purchase date.' : 'Data da compra inválida.');
      return;
    }
    setBuying(true);
    try {
      await onConfirmBought({
        item: buyingItem,
        accountId: buyAccountId,
        categoryId: buyCategoryId || null,
        transactionDate: buyDate,
        competenceMonth: buyMonth,
      });
      setBuyingItem(null);
    } catch (err) {
      setBuyError(
        extractErrorMessage(
          err,
          isEn ? 'Could not record purchase.' : 'Não foi possível registrar a compra.',
          lang
        )
      );
    } finally {
      setBuying(false);
    }
  };

  const inputCls =
    'w-full h-10 px-3 text-sm bg-[#EFE9DC] dark:bg-[#111216] border border-[#DFD6C5] dark:border-[#323540] rounded-xl text-[#1F211B] dark:text-[#F1F2F4] placeholder:text-[#8A8474] dark:placeholder:text-[#7B808E] focus:bg-[#FAF6EE] dark:focus:bg-[#16171B] focus:border-[#3F5A36] dark:focus:border-[#60A5FA] focus:outline-none';

  return (
    <div className="space-y-6">
      {!isDemo && isLocalFallback && (
        <div
          role="status"
          className="rounded-xl bg-[#E8EDE2] dark:bg-[#22252E] border border-[#C3CEB8] dark:border-[#363A46] px-4 py-2.5 text-xs text-[#23331E] dark:text-[#E5E7EB] flex items-center gap-2"
        >
          <Info className="h-4 w-4 shrink-0 text-[#3F5A36] dark:text-[#93C5FD]" />
          <span>{t.localNotice}</span>
        </div>
      )}

      {/* Cabeçalho e resumo */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <p className="text-sm text-[#625F53] dark:text-[#A1A5B0] max-w-xl">
          {t.subtitle}
        </p>

        <button
          type="button"
          onClick={() => (showForm ? setShowForm(false) : openCreateForm())}
          className="inline-flex items-center gap-1.5 h-10 px-4 text-xs font-medium text-white bg-[#3F5A36] hover:bg-[#31472A] dark:bg-[#2563EB] dark:hover:bg-[#1D4ED8] rounded-xl cursor-pointer whitespace-nowrap shrink-0"
        >
          <Plus className="h-4 w-4" />
          {showForm ? t.close : t.newItem}
        </button>
      </div>

      {/* KPIs */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <article className="bg-[#FAF6EE] dark:bg-[#16171B] border border-[#DFD6C5] dark:border-[#282A33] rounded-xl p-4">
          <p className="text-xs font-medium text-[#625F53] dark:text-[#A1A5B0]">
            {t.totalSaved}
          </p>
          <p className="mt-1.5 font-mono text-xl font-semibold text-[#1F211B] dark:text-[#F1F2F4] tabular-nums">
            {formatCentsBRL(totals.saved)}
          </p>
        </article>
        <article className="bg-[#E8EDE2] dark:bg-[#22252E] border border-[#C3CEB8] dark:border-[#3B3F4D] rounded-xl p-4">
          <p className="text-xs font-medium text-[#23331E] dark:text-[#E5E7EB]">
            {t.mainBalance}
          </p>
          <p
            className={`mt-1.5 font-mono text-xl font-semibold tabular-nums ${
              mainBalanceCents >= 0
                ? 'text-[#23331E] dark:text-[#F1F2F4]'
                : 'text-[#B91C1C] dark:text-[#F87171]'
            }`}
          >
            {formatCentsBRL(mainBalanceCents)}
          </p>
        </article>
        <article className="bg-[#FAF6EE] dark:bg-[#16171B] border border-[#DFD6C5] dark:border-[#282A33] rounded-xl p-4">
          <p className="text-xs font-medium text-[#625F53] dark:text-[#A1A5B0]">
            {t.totalGaveUp}
          </p>
          <p className="mt-1.5 font-mono text-xl font-semibold text-[#2E6F40] dark:text-[#6EE792] tabular-nums">
            {formatCentsBRL(totals.gaveUp)}
          </p>
        </article>
        <article className="bg-[#FAF6EE] dark:bg-[#16171B] border border-[#DFD6C5] dark:border-[#282A33] rounded-xl p-4">
          <p className="text-xs font-medium text-[#625F53] dark:text-[#A1A5B0]">
            {t.totalBought}
          </p>
          <p className="mt-1.5 font-mono text-xl font-semibold text-[#625F53] dark:text-[#B8BCC6] tabular-nums">
            {formatCentsBRL(totals.bought)}
          </p>
        </article>
      </section>

      {/* Formulário criar/editar */}
      {showForm && (
        <form
          onSubmit={handleSubmit}
          className="bg-[#FAF6EE] dark:bg-[#16171B] border border-[#DFD6C5] dark:border-[#282A33] rounded-xl p-5 space-y-4"
        >
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-[#1F211B] dark:text-[#F1F2F4]">
              {editingItem ? t.editTitle : t.createTitle}
            </h3>
            <button
              type="button"
              onClick={() => {
                setShowForm(false);
                setEditingItem(null);
              }}
              aria-label={t.close}
              className="p-1 text-[#625F53] dark:text-[#A1A5B0] hover:text-[#1F211B] dark:hover:text-white rounded-lg cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
            <div className="sm:col-span-6 space-y-1">
              <label
                htmlFor="wish-name"
                className="block text-xs font-medium text-[#1F211B] dark:text-[#F1F2F4]"
              >
                {t.name}
              </label>
              <input
                id="wish-name"
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={t.namePlaceholder}
                className={inputCls}
              />
            </div>

            <div className="sm:col-span-3 space-y-1">
              <label
                htmlFor="wish-price"
                className="block text-xs font-medium text-[#1F211B] dark:text-[#F1F2F4]"
              >
                {t.price}
              </label>
              <input
                id="wish-price"
                type="text"
                inputMode="decimal"
                required
                value={priceInput}
                onChange={(e) => setPriceInput(e.target.value)}
                placeholder="0,00"
                className={`${inputCls} font-mono tabular-nums`}
              />
            </div>

            <div className="sm:col-span-3 space-y-1">
              <label
                htmlFor="wish-date"
                className="block text-xs font-medium text-[#1F211B] dark:text-[#F1F2F4]"
              >
                {t.savedDate}
              </label>
              <input
                id="wish-date"
                type="date"
                required
                value={savedDate}
                onChange={(e) => setSavedDate(e.target.value)}
                className={`${inputCls} font-mono`}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label
                htmlFor="wish-url"
                className="block text-xs font-medium text-[#1F211B] dark:text-[#F1F2F4]"
              >
                {t.link}
              </label>
              <input
                id="wish-url"
                type="text"
                value={urlInput}
                onChange={(e) => setUrlInput(e.target.value)}
                placeholder="https://..."
                className={inputCls}
              />
            </div>

            <div className="space-y-1">
              <label
                htmlFor="wish-notes"
                className="block text-xs font-medium text-[#1F211B] dark:text-[#F1F2F4]"
              >
                {t.notes}
              </label>
              <input
                id="wish-notes"
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder={t.notesPlaceholder}
                className={inputCls}
              />
            </div>
          </div>

          {formError && (
            <p role="alert" className="text-xs text-[#B91C1C] dark:text-[#F87171]">
              {formError}
            </p>
          )}

          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => {
                setShowForm(false);
                setEditingItem(null);
              }}
              className="h-9 px-3.5 text-xs font-medium text-[#625F53] dark:text-[#A1A5B0] hover:text-[#1F211B] dark:hover:text-white cursor-pointer"
            >
              {t.cancel}
            </button>
            <button
              type="submit"
              disabled={saving}
              className="h-9 px-4 text-xs font-medium text-white bg-[#3F5A36] hover:bg-[#31472A] dark:bg-[#2563EB] dark:hover:bg-[#1D4ED8] disabled:opacity-50 rounded-lg cursor-pointer"
            >
              {saving
                ? isEn
                  ? 'Saving...'
                  : 'Salvando...'
                : editingItem
                  ? t.saveBtn
                  : t.createBtn}
            </button>
          </div>
        </form>
      )}

      {/* Filtros */}
      <div className="inline-flex flex-wrap items-center gap-1 p-1 bg-[#E8E0D1] dark:bg-[#1F2128] rounded-xl">
        {(
          [
            { id: 'all', label: t.filterAll },
            { id: 'saved', label: t.filterSaved },
            { id: 'bought', label: t.filterBought },
            { id: 'gave_up', label: t.filterGaveUp },
          ] as Array<{ id: WishlistFilter; label: string }>
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setFilter(tab.id)}
            className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
              filter === tab.id
                ? 'bg-[#FAF6EE] dark:bg-[#2B2E39] text-[#1F211B] dark:text-[#F1F2F4] shadow-xs'
                : 'text-[#625F53] dark:text-[#A1A5B0] hover:text-[#1F211B] dark:hover:text-[#F1F2F4]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Lista */}
      {filteredItems.length === 0 ? (
        <div className="bg-[#FAF6EE] dark:bg-[#16171B] border border-[#DFD6C5] dark:border-[#282A33] rounded-xl p-10 text-center">
          <Heart className="h-8 w-8 text-[#9E9583] dark:text-[#787D8A] mx-auto mb-2.5" />
          <p className="text-sm font-medium text-[#1F211B] dark:text-[#F1F2F4]">
            {t.emptyTitle}
          </p>
          <p className="text-xs text-[#625F53] dark:text-[#A1A5B0] mt-1">
            {t.emptySub}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredItems.map((item) => {
            const safeUrl = sanitizeExternalUrl(item.url);
            const isSaved = item.status === 'saved';
            const isBought = item.status === 'bought';
            const progressPct =
              item.price_cents > 0
                ? Math.min(100, Math.max(0, (mainBalanceCents / item.price_cents) * 100))
                : 0;
            const remaining =
              item.price_cents > mainBalanceCents
                ? item.price_cents - mainBalanceCents
                : 0;

            return (
              <article
                key={item.id}
                className="bg-[#FAF6EE] dark:bg-[#16171B] border border-[#DFD6C5] dark:border-[#282A33] rounded-xl p-5 flex flex-col justify-between gap-4"
              >
                <div className="space-y-2.5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h3
                        className={`text-base font-semibold truncate ${
                          item.status === 'gave_up'
                            ? 'line-through text-[#625F53] dark:text-[#8A8F9D]'
                            : 'text-[#1F211B] dark:text-[#F1F2F4]'
                        }`}
                      >
                        {item.name}
                      </h3>
                      <p className="mt-1 text-xs text-[#625F53] dark:text-[#A1A5B0] tabular-nums">
                        <span className="font-mono">
                          {formatISODateBR(item.saved_date)}
                        </span>
                        <span aria-hidden="true"> · </span>
                        <span
                          className={
                            isBought
                              ? 'text-[#2E6F40] dark:text-[#6EE792] font-medium'
                              : item.status === 'gave_up'
                                ? 'text-[#8C6D46] dark:text-[#D4B483]'
                                : 'text-[#3F5A36] dark:text-[#93C5FD] font-medium'
                          }
                        >
                          {isBought
                            ? t.statusBought
                            : item.status === 'gave_up'
                              ? t.statusGaveUp
                              : t.statusSaved}
                        </span>
                      </p>
                    </div>

                    <p className="font-mono text-lg font-semibold text-[#1F211B] dark:text-[#F1F2F4] tabular-nums shrink-0">
                      {formatCentsBRL(item.price_cents)}
                    </p>
                  </div>

                  {isSaved && (
                    <div className="space-y-1">
                      <div className="h-1.5 w-full bg-[#E8E0D1] dark:bg-[#282A33] rounded-full overflow-hidden">
                        <div
                          className="h-full rounded-full bg-[#3F5A36] dark:bg-[#60A5FA] transition-all duration-300"
                          style={{ width: `${progressPct}%` }}
                        />
                      </div>
                      <p className="text-[11px] text-[#625F53] dark:text-[#A1A5B0] tabular-nums">
                        {remaining === 0
                          ? isEn
                            ? 'You already have enough in your main balance.'
                            : 'Você já tem esse valor no saldo principal.'
                          : isEn
                            ? `${formatCentsBRL(remaining)} left to cover from main balance.`
                            : `Faltam ${formatCentsBRL(remaining)} no saldo principal.`}
                      </p>
                    </div>
                  )}

                  {item.notes && (
                    <p className="text-xs text-[#625F53] dark:text-[#A1A5B0] leading-relaxed">
                      {item.notes}
                    </p>
                  )}

                  {safeUrl && (
                    <a
                      href={safeUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 text-xs font-medium text-[#3F5A36] dark:text-[#93C5FD] hover:underline underline-offset-4 break-all"
                    >
                      <ExternalLink className="h-3.5 w-3.5 shrink-0" />
                      <span>{t.openLink}</span>
                    </a>
                  )}
                </div>

                {/* Ações */}
                <div className="pt-3 border-t border-[#E8E0D1] dark:border-[#252730] flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {isSaved ? (
                      <>
                        <button
                          type="button"
                          onClick={() => openBuyModal(item)}
                          className="inline-flex items-center gap-1 h-8 px-3 text-xs font-medium text-white bg-[#3F5A36] hover:bg-[#31472A] dark:bg-[#2563EB] dark:hover:bg-[#1D4ED8] rounded-lg cursor-pointer"
                        >
                          <Check className="h-3.5 w-3.5" />
                          {t.markBought}
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            void onUpdate(item.id, {
                              status: 'gave_up',
                              resolved_at: new Date().toISOString(),
                            })
                          }
                          className="inline-flex items-center gap-1 h-8 px-2.5 text-xs font-medium text-[#625F53] dark:text-[#A1A5B0] bg-[#EFE9DC] dark:bg-[#202229] hover:bg-[#E4DCCB] dark:hover:bg-[#282A33] rounded-lg cursor-pointer"
                        >
                          <XCircle className="h-3.5 w-3.5" />
                          {t.giveUp}
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        onClick={() =>
                          void onUpdate(item.id, {
                            status: 'saved',
                            resolved_at: null,
                          })
                        }
                        className="inline-flex items-center gap-1 h-8 px-2.5 text-xs font-medium text-[#3F5A36] dark:text-[#93C5FD] bg-[#E8EDE2] dark:bg-[#22252E] hover:bg-[#DBE3D2] dark:hover:bg-[#2F3340] rounded-lg cursor-pointer"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        {t.reactivate}
                      </button>
                    )}
                  </div>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => openEditForm(item)}
                      aria-label={`${t.edit} ${item.name}`}
                      className="p-1.5 text-[#625F53] dark:text-[#A1A5B0] hover:text-[#3F5A36] dark:hover:text-[#93C5FD] rounded-lg cursor-pointer"
                    >
                      <Pencil className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void onDelete(item.id)}
                      aria-label={`${t.delete} ${item.name}`}
                      className="p-1.5 text-[#625F53] dark:text-[#A1A5B0] hover:text-[#B91C1C] dark:hover:text-[#F87171] rounded-lg cursor-pointer"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Modal confirmar compra (saída do saldo principal) */}
      {buyingItem && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="wish-buy-title"
        >
          <div
            className="fixed inset-0 bg-black/50 backdrop-blur-[1px]"
            onClick={() => setBuyingItem(null)}
            aria-hidden="true"
          />
          <form
            onSubmit={handleConfirmPurchase}
            className="relative z-10 w-full max-w-md bg-[#FAF6EE] dark:bg-[#16171B] border border-[#DFD6C5] dark:border-[#282A33] rounded-2xl shadow-xl overflow-hidden"
          >
            <div className="px-5 py-4 border-b border-[#DFD6C5] dark:border-[#282A33] flex items-center justify-between gap-3">
              <h2
                id="wish-buy-title"
                className="text-base font-semibold text-[#1F211B] dark:text-[#F1F2F4]"
              >
                {t.boughtModalTitle}
              </h2>
              <button
                type="button"
                onClick={() => setBuyingItem(null)}
                aria-label={t.cancel}
                className="p-1 text-[#625F53] dark:text-[#A1A5B0] hover:text-[#1F211B] dark:hover:text-white rounded-lg cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="px-5 py-4 space-y-3.5 text-xs">
              <p className="text-[#625F53] dark:text-[#A1A5B0] leading-relaxed">
                <span className="font-semibold text-[#1F211B] dark:text-[#F1F2F4]">
                  {buyingItem.name}
                </span>{' '}
                ({formatCentsBRL(buyingItem.price_cents)}) — {t.boughtModalDesc}
              </p>

              <div className="space-y-1">
                <label
                  htmlFor="buy-acc"
                  className="block font-medium text-[#1F211B] dark:text-[#F1F2F4]"
                >
                  {t.debitAccount}
                </label>
                <select
                  id="buy-acc"
                  value={buyAccountId}
                  onChange={(e) => setBuyAccountId(e.target.value)}
                  className={inputCls}
                >
                  {spendableAccounts.map((acc) => (
                    <option key={acc.id} value={acc.id}>
                      {acc.name} ({accountTypeLabels[acc.type]})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label
                    htmlFor="buy-date"
                    className="block font-medium text-[#1F211B] dark:text-[#F1F2F4]"
                  >
                    {t.purchaseDate}
                  </label>
                  <input
                    id="buy-date"
                    type="date"
                    value={buyDate}
                    onChange={(e) => {
                      setBuyDate(e.target.value);
                      if (isValidISODate(e.target.value)) {
                        setBuyMonth(e.target.value.slice(0, 7));
                      }
                    }}
                    className={`${inputCls} font-mono`}
                  />
                </div>
                <div className="space-y-1">
                  <label
                    htmlFor="buy-month"
                    className="block font-medium text-[#1F211B] dark:text-[#F1F2F4]"
                  >
                    {t.purchaseMonth}
                  </label>
                  <input
                    id="buy-month"
                    type="month"
                    value={buyMonth}
                    onChange={(e) => setBuyMonth(e.target.value)}
                    className={`${inputCls} font-mono`}
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="buy-cat"
                  className="block font-medium text-[#1F211B] dark:text-[#F1F2F4]"
                >
                  {t.categoryOpt}
                </label>
                <select
                  id="buy-cat"
                  value={buyCategoryId}
                  onChange={(e) => setBuyCategoryId(e.target.value)}
                  className={inputCls}
                >
                  <option value="">{t.noCategory}</option>
                  {expenseCategories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>

              {buyError && (
                <p role="alert" className="text-[#B91C1C] dark:text-[#F87171]">
                  {buyError}
                </p>
              )}
            </div>

            <div className="px-5 py-3.5 border-t border-[#DFD6C5] dark:border-[#282A33] bg-[#F3EDE2] dark:bg-[#131418] flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setBuyingItem(null)}
                className="h-9 px-4 text-xs font-medium text-[#625F53] dark:text-[#A1A5B0] hover:text-[#1F211B] dark:hover:text-white cursor-pointer"
              >
                {t.cancel}
              </button>
              <button
                type="submit"
                disabled={buying || spendableAccounts.length === 0}
                className="h-9 px-4 text-xs font-medium text-white bg-[#3F5A36] hover:bg-[#31472A] dark:bg-[#2563EB] dark:hover:bg-[#1D4ED8] disabled:opacity-50 rounded-lg cursor-pointer"
              >
                {buying
                  ? isEn
                    ? 'Saving...'
                    : 'Registrando...'
                  : t.confirmBought}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
