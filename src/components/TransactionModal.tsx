import { FormEvent, useEffect, useMemo, useRef, useState } from 'react';
import { X } from 'lucide-react';
import {
  ACCOUNT_TYPE_LABELS_I18N,
  Language,
  PAYMENT_METHOD_LABELS_I18N,
} from '../i18n/translations';
import {
  Account,
  Category,
  InstallmentConfig,
  PaymentMethod,
  RecurrenceConfig,
  SeriesEditScope,
  Transaction,
  TransactionDraft,
  TransactionStatus,
  TransactionType,
} from '../types/finance';
import {
  addMonthsToCompetence,
  currentCompetenceMonth,
  formatCompetenceFullLocalized,
  isValidCompetenceMonth,
  isValidISODate,
  todayISO,
} from '../utils/dates';
import { extractErrorMessage } from '../utils/errors';
import {
  centsToInputString,
  formatCentsBRL,
  parseBRLToCents,
  splitInstallmentsCents,
} from '../utils/money';

interface TransactionModalProps {
  lang: Language;
  open: boolean;
  editingTransaction: Transaction | null;
  defaultType?: TransactionType;
  defaultAccountId?: string;
  defaultDestinationAccountId?: string;
  defaultCompetenceMonth?: string;
  accounts: Account[];
  categories: Category[];
  onClose: () => void;
  onSaveNew: (payload: {
    draft: TransactionDraft;
    installment?: InstallmentConfig;
    recurrence?: RecurrenceConfig;
  }) => Promise<void>;
  onSaveEdit: (payload: {
    id: string;
    draft: TransactionDraft;
    scope: SeriesEditScope;
    overwritePaidFuture: boolean;
  }) => Promise<void>;
}

type RepeatMode = 'none' | 'installment' | 'recurrence';

const TX_DRAFT_STORAGE_KEY = 'finplan_tx_draft_v1';

interface SavedTransactionDraft {
  type: TransactionType;
  description: string;
  amountInput: string;
  transactionDate: string;
  competenceMonth: string;
  dueDate: string;
  status: TransactionStatus;
  categoryId: string;
  accountId: string;
  destinationAccountId: string;
  paymentMethod: PaymentMethod;
  notes: string;
  repeatMode: RepeatMode;
  installmentCount: number;
  recMaxOccurrences: number;
  recEndDate: string;
  recCompetenceOffset: number;
}

function readSavedDraft(): SavedTransactionDraft | null {
  try {
    const raw = window.localStorage.getItem(TX_DRAFT_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SavedTransactionDraft>;
    if (!parsed || typeof parsed !== 'object') return null;
    return parsed as SavedTransactionDraft;
  } catch {
    return null;
  }
}

function writeSavedDraft(draft: SavedTransactionDraft): void {
  try {
    window.localStorage.setItem(TX_DRAFT_STORAGE_KEY, JSON.stringify(draft));
  } catch {
    // ignore storage errors
  }
}

function clearSavedDraft(): void {
  try {
    window.localStorage.removeItem(TX_DRAFT_STORAGE_KEY);
  } catch {
    // ignore storage errors
  }
}

export function TransactionModal({
  lang,
  open,
  editingTransaction,
  defaultType = 'expense',
  defaultAccountId,
  defaultDestinationAccountId,
  defaultCompetenceMonth,
  accounts,
  categories,
  onClose,
  onSaveNew,
  onSaveEdit,
}: TransactionModalProps) {
  const isEn = lang === 'en';
  const accountTypeLabels = ACCOUNT_TYPE_LABELS_I18N[lang];
  const methodLabels = PAYMENT_METHOD_LABELS_I18N[lang];

  const activeAccounts = useMemo(
    () => accounts.filter((a) => !a.archived_at),
    [accounts]
  );

  const [type, setType] = useState<TransactionType>(defaultType);
  const [description, setDescription] = useState('');
  const [amountInput, setAmountInput] = useState('');
  const [transactionDate, setTransactionDate] = useState(todayISO());
  const [competenceMonth, setCompetenceMonth] = useState(
    defaultCompetenceMonth ?? currentCompetenceMonth()
  );
  const [dueDate, setDueDate] = useState('');
  const [status, setStatus] = useState<TransactionStatus>('paid');
  const [categoryId, setCategoryId] = useState('');
  const [accountId, setAccountId] = useState('');
  const [destinationAccountId, setDestinationAccountId] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('pix');
  const [notes, setNotes] = useState('');

  // Parcelamento / Recorrência (apenas na criação)
  const [repeatMode, setRepeatMode] = useState<RepeatMode>('none');
  const [installmentCount, setInstallmentCount] = useState(2);
  const [recMaxOccurrences, setRecMaxOccurrences] = useState(12);
  const [recEndDate, setRecEndDate] = useState('');
  const [recCompetenceOffset, setRecCompetenceOffset] = useState(0);

  // Escopo de edição
  const [editScope, setEditScope] = useState<SeriesEditScope>('single');
  const [overwritePaidFuture, setOverwritePaidFuture] = useState(false);

  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [draftRestored, setDraftRestored] = useState(false);
  const initializedKeyRef = useRef<string | null>(null);

  const compatibleCategories = useMemo(() => {
    if (type === 'transfer') return [];
    const targetKind = type === 'income' ? 'income' : 'expense';
    return categories.filter((c) => !c.archived_at && c.kind === targetKind);
  }, [categories, type]);

  // Inicializa o formulário apenas quando o modal abre ou troca de registro em edição.
  // Re-renders/refreshes de accounts/categories (ex.: ao voltar para a aba) NUNCA apagam o preenchimento.
  useEffect(() => {
    if (!open) {
      initializedKeyRef.current = null;
      setDraftRestored(false);
      return;
    }

    const sessionKey = editingTransaction
      ? `edit:${editingTransaction.id}`
      : `new:${defaultType}:${defaultAccountId ?? ''}:${defaultDestinationAccountId ?? ''}`;

    if (initializedKeyRef.current === sessionKey) {
      return;
    }
    initializedKeyRef.current = sessionKey;

    setErrorMsg(null);
    setEditScope('single');
    setOverwritePaidFuture(false);

    if (editingTransaction) {
      setDraftRestored(false);
      setType(editingTransaction.type);
      setDescription(editingTransaction.description);
      setAmountInput(centsToInputString(editingTransaction.amount_cents));
      setTransactionDate(editingTransaction.transaction_date);
      setCompetenceMonth(editingTransaction.competence_month);
      setDueDate(editingTransaction.due_date ?? '');
      setStatus(editingTransaction.status);
      setCategoryId(editingTransaction.category_id ?? '');
      setAccountId(editingTransaction.account_id);
      setDestinationAccountId(editingTransaction.destination_account_id ?? '');
      setPaymentMethod(editingTransaction.payment_method);
      setNotes(editingTransaction.notes ?? '');
      setRepeatMode('none');
      return;
    }

    const firstChecking =
      activeAccounts.find((a) => a.type === 'checking')?.id ??
      activeAccounts[0]?.id ??
      '';

    const saved = readSavedDraft();
    const hasMeaningfulDraft = Boolean(
      saved &&
        (saved.description?.trim() ||
          saved.amountInput?.trim() ||
          saved.notes?.trim())
    );

    if (hasMeaningfulDraft && saved && !defaultAccountId && !defaultDestinationAccountId) {
      setType(saved.type ?? defaultType);
      setDescription(saved.description ?? '');
      setAmountInput(saved.amountInput ?? '');
      setTransactionDate(
        isValidISODate(saved.transactionDate) ? saved.transactionDate : todayISO()
      );
      setCompetenceMonth(
        isValidCompetenceMonth(saved.competenceMonth)
          ? saved.competenceMonth
          : (defaultCompetenceMonth ?? currentCompetenceMonth())
      );
      setDueDate(saved.dueDate ?? '');
      setStatus(saved.status === 'pending' ? 'pending' : 'paid');
      setCategoryId(saved.categoryId ?? '');
      setAccountId(
        activeAccounts.some((a) => a.id === saved.accountId)
          ? saved.accountId
          : firstChecking
      );
      setDestinationAccountId(
        activeAccounts.some((a) => a.id === saved.destinationAccountId)
          ? saved.destinationAccountId
          : (activeAccounts.find((a) => a.id !== firstChecking)?.id ?? '')
      );
      setPaymentMethod(saved.paymentMethod ?? 'pix');
      setNotes(saved.notes ?? '');
      setRepeatMode(saved.repeatMode ?? 'none');
      setInstallmentCount(saved.installmentCount || 3);
      setRecMaxOccurrences(saved.recMaxOccurrences || 12);
      setRecEndDate(saved.recEndDate ?? '');
      setRecCompetenceOffset(saved.recCompetenceOffset ?? 0);
      setDraftRestored(true);
      return;
    }

    setDraftRestored(false);
    const nextType = defaultType;
    setType(nextType);
    setDescription('');
    setAmountInput('');
    const tDate = todayISO();
    setTransactionDate(tDate);
    setCompetenceMonth(defaultCompetenceMonth ?? tDate.slice(0, 7));
    setDueDate('');
    setStatus('paid');
    setAccountId(defaultAccountId ?? firstChecking);
    setDestinationAccountId(
      defaultDestinationAccountId ??
        activeAccounts.find((a) => a.id !== (defaultAccountId ?? firstChecking))
          ?.id ??
        ''
    );
    setPaymentMethod(nextType === 'transfer' ? 'transfer' : 'pix');
    setNotes('');
    setRepeatMode('none');
    setInstallmentCount(3);
    setRecMaxOccurrences(12);
    setRecEndDate('');
    setRecCompetenceOffset(0);

    const firstCat = categories.find(
      (c) =>
        !c.archived_at && c.kind === (nextType === 'income' ? 'income' : 'expense')
    );
    setCategoryId(nextType === 'transfer' ? '' : (firstCat?.id ?? ''));
  }, [
    open,
    editingTransaction,
    defaultType,
    defaultAccountId,
    defaultDestinationAccountId,
    defaultCompetenceMonth,
    activeAccounts,
    categories,
  ]);

  // Se as contas/categorias carregarem depois que o modal já abriu sem seleção, preenche apenas campos vazios.
  useEffect(() => {
    if (!open || editingTransaction) return;
    if (!accountId && activeAccounts.length > 0) {
      const firstChecking =
        activeAccounts.find((a) => a.type === 'checking')?.id ??
        activeAccounts[0]?.id ??
        '';
      setAccountId(defaultAccountId ?? firstChecking);
    }
    if (
      type === 'transfer' &&
      !destinationAccountId &&
      activeAccounts.length > 1
    ) {
      const other = activeAccounts.find((a) => a.id !== accountId);
      if (other) setDestinationAccountId(other.id);
    }
  }, [open, editingTransaction, accountId, destinationAccountId, type, activeAccounts, defaultAccountId]);

  // Salva rascunho automaticamente enquanto o modal de nova transação está aberto
  useEffect(() => {
    if (!open || editingTransaction) return;
    const hasContent =
      description.trim().length > 0 ||
      amountInput.trim().length > 0 ||
      notes.trim().length > 0;
    if (!hasContent) return;

    writeSavedDraft({
      type,
      description,
      amountInput,
      transactionDate,
      competenceMonth,
      dueDate,
      status,
      categoryId,
      accountId,
      destinationAccountId,
      paymentMethod,
      notes,
      repeatMode,
      installmentCount,
      recMaxOccurrences,
      recEndDate,
      recCompetenceOffset,
    });
  }, [
    open,
    editingTransaction,
    type,
    description,
    amountInput,
    transactionDate,
    competenceMonth,
    dueDate,
    status,
    categoryId,
    accountId,
    destinationAccountId,
    paymentMethod,
    notes,
    repeatMode,
    installmentCount,
    recMaxOccurrences,
    recEndDate,
    recCompetenceOffset,
  ]);

  const handleClearDraft = () => {
    clearSavedDraft();
    setDraftRestored(false);
    setDescription('');
    setAmountInput('');
    setNotes('');
    setDueDate('');
    setRepeatMode('none');
    setErrorMsg(null);
    const tDate = todayISO();
    setTransactionDate(tDate);
    setCompetenceMonth(defaultCompetenceMonth ?? tDate.slice(0, 7));
    setStatus('paid');
  };

  const handleCancelAndClose = () => {
    if (!editingTransaction) {
      clearSavedDraft();
    }
    onClose();
  };

  const handleTypeChange = (nextType: TransactionType) => {
    setType(nextType);
    setErrorMsg(null);
    if (nextType === 'transfer') {
      setCategoryId('');
      setPaymentMethod('transfer');
      if (repeatMode === 'installment') setRepeatMode('none');
      if (!destinationAccountId || destinationAccountId === accountId) {
        const other = activeAccounts.find((a) => a.id !== accountId);
        setDestinationAccountId(other?.id ?? '');
      }
    } else {
      const targetKind = nextType === 'income' ? 'income' : 'expense';
      const validCat = categories.find(
        (c) => !c.archived_at && c.id === categoryId && c.kind === targetKind
      );
      if (!validCat) {
        const fallback = categories.find(
          (c) => !c.archived_at && c.kind === targetKind
        );
        setCategoryId(fallback?.id ?? '');
      }
      if (paymentMethod === 'transfer') {
        setPaymentMethod('pix');
      }
    }
  };

  const parsedAmountCents = useMemo(
    () => parseBRLToCents(amountInput),
    [amountInput]
  );

  const installmentPreview = useMemo(() => {
    if (
      repeatMode !== 'installment' ||
      !parsedAmountCents ||
      parsedAmountCents <= 0 ||
      installmentCount < 2
    ) {
      return [];
    }
    return splitInstallmentsCents(parsedAmountCents, installmentCount);
  }, [repeatMode, parsedAmountCents, installmentCount]);

  if (!open) return null;

  const isPartOfSeries = Boolean(
    editingTransaction &&
      (editingTransaction.installment_group_id ||
        editingTransaction.recurrence_id)
  );

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (activeAccounts.length === 0) {
      setErrorMsg(
        isEn
          ? 'Create an account first in More → Accounts.'
          : 'Crie uma conta primeiro em Mais → Contas.'
      );
      return;
    }

    const trimmedDesc = description.trim();
    if (!trimmedDesc) {
      setErrorMsg(
        isEn
          ? 'Enter a description for this entry.'
          : 'Informe uma descrição para o lançamento.'
      );
      return;
    }

    if (!parsedAmountCents || parsedAmountCents <= 0) {
      setErrorMsg(
        isEn
          ? 'Enter an amount greater than zero.'
          : 'Informe um valor maior que zero.'
      );
      return;
    }

    if (!isValidISODate(transactionDate)) {
      setErrorMsg(isEn ? 'Enter a valid date.' : 'Informe uma data válida.');
      return;
    }

    if (!isValidCompetenceMonth(competenceMonth)) {
      setErrorMsg(
        isEn
          ? 'Enter a valid competence month (YYYY-MM).'
          : 'Informe um mês de competência válido (AAAA-MM).'
      );
      return;
    }

    if (
      status === 'pending' &&
      type === 'expense' &&
      dueDate &&
      !isValidISODate(dueDate)
    ) {
      setErrorMsg(isEn ? 'Invalid due date.' : 'Data de vencimento inválida.');
      return;
    }

    if (!accountId) {
      setErrorMsg(
        isEn ? 'Select the origin account.' : 'Selecione a conta de origem.'
      );
      return;
    }

    if (type === 'transfer') {
      if (!destinationAccountId) {
        setErrorMsg(
          isEn
            ? 'Select the destination account.'
            : 'Selecione a conta de destino para a transferência.'
        );
        return;
      }
      if (destinationAccountId === accountId) {
        setErrorMsg(
          isEn
            ? 'Origin and destination accounts must differ.'
            : 'A conta de origem e a de destino precisam ser diferentes.'
        );
        return;
      }
    } else if (categoryId) {
      const cat = categories.find((c) => c.id === categoryId);
      const expected = type === 'income' ? 'income' : 'expense';
      if (!cat || cat.kind !== expected) {
        setErrorMsg(
          isEn
            ? 'Pick a category matching the selected type.'
            : 'Escolha uma categoria compatível com o tipo selecionado.'
        );
        return;
      }
    }

    if (!editingTransaction && repeatMode === 'installment') {
      if (installmentCount < 2 || installmentCount > 60) {
        setErrorMsg(
          isEn
            ? 'Installments must be between 2 and 60.'
            : 'Número de parcelas deve estar entre 2 e 60.'
        );
        return;
      }
    }

    if (!editingTransaction && repeatMode === 'recurrence') {
      if (!recEndDate && (!recMaxOccurrences || recMaxOccurrences < 1)) {
        setErrorMsg(
          isEn
            ? 'Provide an end date or max occurrences.'
            : 'Informe uma data final ou o limite de ocorrências.'
        );
        return;
      }
      if (
        recEndDate &&
        (!isValidISODate(recEndDate) || recEndDate < transactionDate)
      ) {
        setErrorMsg(
          isEn
            ? 'End date must be on or after the start date.'
            : 'A data final da recorrência deve ser igual ou posterior à data inicial.'
        );
        return;
      }
    }

    const draft: TransactionDraft = {
      type,
      description: trimmedDesc,
      amount_cents: parsedAmountCents,
      transaction_date: transactionDate,
      competence_month: competenceMonth,
      due_date:
        type === 'expense' && status === 'pending' && dueDate
          ? dueDate
          : null,
      paid_at: status === 'paid' ? transactionDate : null,
      status,
      category_id: type === 'transfer' ? null : categoryId || null,
      account_id: accountId,
      destination_account_id:
        type === 'transfer' ? destinationAccountId : null,
      payment_method: type === 'transfer' ? 'transfer' : paymentMethod,
      notes: notes.trim() || null,
    };

    setSubmitting(true);
    try {
      if (editingTransaction) {
        await onSaveEdit({
          id: editingTransaction.id,
          draft,
          scope: isPartOfSeries ? editScope : 'single',
          overwritePaidFuture,
        });
      } else {
        const day = Number(transactionDate.split('-')[2]) || 1;
        await onSaveNew({
          draft,
          installment:
            repeatMode === 'installment'
              ? { enabled: true, total_installments: installmentCount }
              : undefined,
          recurrence:
            repeatMode === 'recurrence'
              ? {
                  enabled: true,
                  day_of_month: day,
                  end_date: recEndDate || null,
                  max_occurrences: recEndDate ? null : recMaxOccurrences,
                  competence_offset_months: recCompetenceOffset,
                }
              : undefined,
        });
      }
      if (!editingTransaction) {
        clearSavedDraft();
      }
      onClose();
    } catch (err) {
      setErrorMsg(
        extractErrorMessage(
          err,
          isEn
            ? 'Could not save transaction.'
            : 'Não foi possível salvar o lançamento.',
          lang
        )
      );
    } finally {
      setSubmitting(false);
    }
  };

  const nextMonthFromTx = addMonthsToCompetence(transactionDate.slice(0, 7), 1);
  const inputCls =
    'w-full h-10 px-3 text-sm bg-[#EFE9DC] dark:bg-[#111216] border border-[#DFD6C5] dark:border-[#323540] rounded-xl text-[#1F211B] dark:text-[#F1F2F4] placeholder:text-[#867F70] dark:placeholder:text-[#7B808E] focus:bg-[#FAF6EE] dark:focus:bg-[#16171B] focus:border-[#3F5A36] dark:focus:border-[#60A5FA] focus:outline-none';
  const labelCls = 'block text-xs font-medium text-[#1F211B] dark:text-[#F1F2F4]';

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="tx-modal-title"
    >
      <div
        className="fixed inset-0 bg-black/50 backdrop-blur-[1px]"
        onClick={onClose}
        aria-hidden="true"
      />

      <form
        onSubmit={handleSubmit}
        className="relative z-10 w-full sm:max-w-lg max-h-[92vh] bg-[#FAF6EE] dark:bg-[#16171B] border border-[#DFD6C5] dark:border-[#282A33] rounded-t-2xl sm:rounded-2xl shadow-xl flex flex-col overflow-hidden"
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-[#DFD6C5] dark:border-[#282A33] flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h2
              id="tx-modal-title"
              className="text-base font-semibold text-[#1F211B] dark:text-[#F1F2F4]"
            >
              {editingTransaction
                ? isEn
                  ? 'Edit transaction'
                  : 'Editar lançamento'
                : isEn
                  ? 'New transaction'
                  : 'Nova transação'}
            </h2>
            {draftRestored && !editingTransaction && (
              <div className="flex items-center gap-2 mt-0.5">
                <span className="text-[11px] text-[#3F5A36] dark:text-[#93C5FD]">
                  {isEn ? 'Draft restored' : 'Rascunho mantido'}
                </span>
                <button
                  type="button"
                  onClick={handleClearDraft}
                  className="text-[11px] font-medium text-[#625F53] dark:text-[#A1A5B0] hover:text-[#B91C1C] underline cursor-pointer"
                >
                  {isEn ? 'Clear' : 'Limpar'}
                </button>
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={isEn ? 'Close' : 'Fechar'}
            className="p-1.5 text-[#625F53] dark:text-[#A1A5B0] hover:text-[#1F211B] dark:hover:text-white rounded-lg cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4 table-scroll">
          {activeAccounts.length === 0 && (
            <div className="rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900/60 px-3.5 py-2.5 text-xs text-amber-900 dark:text-amber-200">
              {isEn
                ? 'You have no active accounts yet. Create at least one account in More → Accounts before adding transactions.'
                : 'Você ainda não tem contas ativas. Crie pelo menos uma conta em Mais → Contas antes de registrar lançamentos.'}
            </div>
          )}

          {/* Seletor de tipo */}
          <div
            className="grid grid-cols-3 gap-1 p-1 bg-[#E8E0D1] dark:bg-[#111216] rounded-xl"
            role="group"
            aria-label={isEn ? 'Transaction type' : 'Tipo de transação'}
          >
            {(
              [
                { value: 'expense', label: isEn ? 'Expense' : 'Despesa' },
                { value: 'income', label: isEn ? 'Income' : 'Receita' },
                {
                  value: 'transfer',
                  label: isEn ? 'Transfer' : 'Transferência',
                },
              ] as Array<{ value: TransactionType; label: string }>
            ).map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => handleTypeChange(opt.value)}
                className={`py-2 text-xs font-medium rounded-lg transition-colors cursor-pointer ${
                  type === opt.value
                    ? opt.value === 'expense'
                      ? 'bg-[#FAF6EE] dark:bg-[#2B1F1E] text-[#B91C1C] dark:text-[#F87171] shadow-xs'
                      : opt.value === 'income'
                        ? 'bg-[#FAF6EE] dark:bg-[#242730] text-[#2E6F40] dark:text-[#6EE792] shadow-xs'
                        : 'bg-[#FAF6EE] dark:bg-[#22252E] text-[#3F5A36] dark:text-[#93C5FD] shadow-xs'
                    : 'text-[#625F53] dark:text-[#A1A5B0] hover:text-[#1F211B] dark:hover:text-[#F1F2F4]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {type === 'transfer' && (
            <p className="text-xs text-[#455640] dark:text-[#B8BCC6] bg-[#E8EDE2] dark:bg-[#22252E] border border-[#C3CEB8] dark:border-[#3B3F4D] rounded-xl px-3 py-2">
              {isEn
                ? 'Transfers between accounts, goal deposits, and credit card bill payments never count as income or expense.'
                : 'Transferências entre contas, aportes em caixinhas e pagamento de fatura de cartão não entram como receita nem como despesa.'}
            </p>
          )}

          {/* Descrição e Valor */}
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
            <div className="sm:col-span-7 space-y-1">
              <label htmlFor="tx-desc" className={labelCls}>
                {isEn ? 'Description *' : 'Descrição *'}
              </label>
              <input
                id="tx-desc"
                type="text"
                required
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder={
                  type === 'transfer'
                    ? isEn
                      ? 'e.g. Move to emergency fund'
                      : 'Ex.: Guardar na reserva'
                    : type === 'income'
                      ? isEn
                        ? 'e.g. Net salary'
                        : 'Ex.: Salário líquido'
                      : isEn
                        ? 'e.g. Groceries'
                        : 'Ex.: Supermercado'
                }
                className={inputCls}
              />
            </div>

            <div className="sm:col-span-5 space-y-1">
              <label htmlFor="tx-amount" className={labelCls}>
                {repeatMode === 'installment'
                  ? isEn
                    ? 'Total amount *'
                    : 'Valor total (R$) *'
                  : isEn
                    ? 'Amount *'
                    : 'Valor (R$) *'}
              </label>
              <input
                id="tx-amount"
                type="text"
                inputMode="decimal"
                required
                value={amountInput}
                onChange={(e) => setAmountInput(e.target.value)}
                placeholder="0,00"
                className={`${inputCls} font-mono tabular-nums`}
              />
            </div>
          </div>

          {/* Data real vs Competência */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label htmlFor="tx-date" className={labelCls}>
                {isEn ? 'Transaction date *' : 'Data real *'}
              </label>
              <input
                id="tx-date"
                type="date"
                required
                value={transactionDate}
                onChange={(e) => {
                  const nextDate = e.target.value;
                  setTransactionDate(nextDate);
                  if (!editingTransaction && isValidISODate(nextDate)) {
                    setCompetenceMonth(nextDate.slice(0, 7));
                  }
                }}
                className={`${inputCls} font-mono`}
              />
            </div>

            <div className="space-y-1">
              <div className="flex items-center justify-between gap-2">
                <label htmlFor="tx-comp" className={labelCls}>
                  {isEn ? 'Competence month *' : 'Mês que financia *'}
                </label>
                {isValidISODate(transactionDate) &&
                  competenceMonth !== nextMonthFromTx && (
                    <button
                      type="button"
                      onClick={() => setCompetenceMonth(nextMonthFromTx)}
                      className="text-[11px] font-medium text-[#3F5A36] dark:text-[#93C5FD] hover:underline cursor-pointer"
                    >
                      {isEn ? 'Next month' : 'Mês seguinte'}
                    </button>
                  )}
              </div>
              <input
                id="tx-comp"
                type="month"
                required
                value={competenceMonth}
                onChange={(e) => setCompetenceMonth(e.target.value)}
                className={`${inputCls} font-mono`}
              />
            </div>
          </div>

          {isValidCompetenceMonth(competenceMonth) &&
            isValidISODate(transactionDate) &&
            competenceMonth !== transactionDate.slice(0, 7) && (
              <p className="text-[11px] text-[#3F5A36] dark:text-[#93C5FD]">
                {isEn ? 'Recorded on ' : 'A data real fica registrada como '}
                <span className="font-mono">
                  {transactionDate.split('-').reverse().join('/')}
                </span>
                {isEn ? ', counted in ' : ', mas o valor entra no resumo de '}
                <span className="font-medium">
                  {formatCompetenceFullLocalized(competenceMonth, lang)}
                </span>
                .
              </p>
            )}

          {/* Contas */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label htmlFor="tx-account" className={labelCls}>
                {type === 'income'
                  ? isEn
                    ? 'Deposit account *'
                    : 'Conta de entrada *'
                  : isEn
                    ? 'Origin account *'
                    : 'Conta de origem *'}
              </label>
              <select
                id="tx-account"
                value={accountId}
                onChange={(e) => {
                  const nextId = e.target.value;
                  setAccountId(nextId);
                  if (type !== 'transfer') {
                    const pickedAcc = activeAccounts.find((a) => a.id === nextId);
                    if (pickedAcc?.type === 'benefit') {
                      setPaymentMethod('benefit');
                    } else if (paymentMethod === 'benefit') {
                      setPaymentMethod('pix');
                    }
                  }
                }}
                className={inputCls}
              >
                {activeAccounts.length === 0 && (
                  <option value="">
                    {isEn ? 'No accounts' : 'Sem contas'}
                  </option>
                )}
                {activeAccounts.map((acc) => (
                  <option key={acc.id} value={acc.id}>
                    {acc.name} ({accountTypeLabels[acc.type]})
                  </option>
                ))}
              </select>
            </div>

            {type === 'transfer' ? (
              <div className="space-y-1">
                <label htmlFor="tx-dest" className={labelCls}>
                  {isEn ? 'Destination account *' : 'Conta de destino *'}
                </label>
                <select
                  id="tx-dest"
                  value={destinationAccountId}
                  onChange={(e) => setDestinationAccountId(e.target.value)}
                  className={inputCls}
                >
                  <option value="">{isEn ? 'Select...' : 'Selecione...'}</option>
                  {activeAccounts
                    .filter((a) => a.id !== accountId)
                    .map((acc) => (
                      <option key={acc.id} value={acc.id}>
                        {acc.name} ({accountTypeLabels[acc.type]})
                      </option>
                    ))}
                </select>
              </div>
            ) : (
              <div className="space-y-1">
                <label htmlFor="tx-cat" className={labelCls}>
                  {isEn ? 'Category' : 'Categoria'}
                </label>
                <select
                  id="tx-cat"
                  value={categoryId}
                  onChange={(e) => {
                    const nextCatId = e.target.value;
                    setCategoryId(nextCatId);
                    if (!editingTransaction && type === 'income') {
                      const pickedCat = compatibleCategories.find(
                        (c) => c.id === nextCatId
                      );
                      const normName = (pickedCat?.name ?? '')
                        .toLowerCase()
                        .normalize('NFD')
                        .replace(/[\u0300-\u036f]/g, '');
                      if (normName.includes('vale')) {
                        const benefitAcc = activeAccounts.find(
                          (a) => a.type === 'benefit'
                        );
                        if (benefitAcc) setAccountId(benefitAcc.id);
                        setPaymentMethod('benefit');
                      }
                    }
                  }}
                  className={inputCls}
                >
                  <option value="">
                    {isEn ? 'Uncategorized' : 'Sem categoria'}
                  </option>
                  {compatibleCategories.map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {cat.name}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          {/* Forma de pagamento e Status */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {type !== 'transfer' && (
              <div className="space-y-1">
                <label htmlFor="tx-method" className={labelCls}>
                  {isEn ? 'Payment method' : 'Forma de pagamento'}
                </label>
                <select
                  id="tx-method"
                  value={paymentMethod}
                  onChange={(e) => {
                    const nextMethod = e.target.value as PaymentMethod;
                    setPaymentMethod(nextMethod);
                    if (nextMethod === 'benefit') {
                      const benefitAcc = activeAccounts.find(
                        (a) => a.type === 'benefit'
                      );
                      if (benefitAcc) setAccountId(benefitAcc.id);
                    }
                  }}
                  className={inputCls}
                >
                  {Object.entries(methodLabels).map(([k, label]) => (
                    <option key={k} value={k}>
                      {label}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div
              className={`space-y-1 ${type === 'transfer' ? 'sm:col-span-2' : ''}`}
            >
              <label className={labelCls}>Status</label>
              <div className="grid grid-cols-2 gap-1 p-1 bg-[#E8E0D1] dark:bg-[#111216] rounded-xl h-10">
                <button
                  type="button"
                  onClick={() => setStatus('paid')}
                  className={`text-xs font-medium rounded-lg transition-colors cursor-pointer ${
                    status === 'paid'
                      ? 'bg-[#FAF6EE] dark:bg-[#242730] text-[#2E6F40] dark:text-[#6EE792] shadow-xs'
                      : 'text-[#625F53] dark:text-[#A1A5B0]'
                  }`}
                >
                  {type === 'income'
                    ? isEn
                      ? 'Received'
                      : 'Recebido'
                    : isEn
                      ? 'Paid'
                      : 'Pago'}
                </button>
                <button
                  type="button"
                  onClick={() => setStatus('pending')}
                  className={`text-xs font-medium rounded-lg transition-colors cursor-pointer ${
                    status === 'pending'
                      ? 'bg-[#FAF6EE] dark:bg-[#332714] text-[#B45309] dark:text-[#FBBF24] shadow-xs'
                      : 'text-[#625F53] dark:text-[#A1A5B0]'
                  }`}
                >
                  {isEn ? 'Pending' : 'Pendente'}
                </button>
              </div>
            </div>
          </div>

          {/* Vencimento quando pendente */}
          {type === 'expense' && status === 'pending' && (
            <div className="space-y-1">
              <label htmlFor="tx-due" className={labelCls}>
                {isEn ? 'Due date' : 'Vencimento'}
              </label>
              <input
                id="tx-due"
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className={`${inputCls} font-mono`}
              />
            </div>
          )}

          {/* Parcelamento / Recorrência (apenas criação) */}
          {!editingTransaction && (
            <div className="pt-2 border-t border-[#DFD6C5] dark:border-[#282A33] space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className={labelCls}>
                  {isEn ? 'Repeat:' : 'Repetição:'}
                </span>
                <div className="inline-flex p-0.5 bg-[#E8E0D1] dark:bg-[#111216] rounded-lg text-xs">
                  <button
                    type="button"
                    onClick={() => setRepeatMode('none')}
                    className={`px-2.5 py-1 rounded-md cursor-pointer ${
                      repeatMode === 'none'
                        ? 'bg-[#FAF6EE] dark:bg-[#2B2E39] text-[#1F211B] dark:text-[#F1F2F4] font-medium shadow-xs'
                        : 'text-[#625F53] dark:text-[#A1A5B0]'
                    }`}
                  >
                    {isEn ? 'Once' : 'Única'}
                  </button>
                  {type !== 'transfer' && (
                    <button
                      type="button"
                      onClick={() => setRepeatMode('installment')}
                      className={`px-2.5 py-1 rounded-md cursor-pointer ${
                        repeatMode === 'installment'
                          ? 'bg-[#FAF6EE] dark:bg-[#2B2E39] text-[#1F211B] dark:text-[#F1F2F4] font-medium shadow-xs'
                          : 'text-[#625F53] dark:text-[#A1A5B0]'
                      }`}
                    >
                      {isEn ? 'Installments' : 'Parcelada'}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setRepeatMode('recurrence')}
                    className={`px-2.5 py-1 rounded-md cursor-pointer ${
                      repeatMode === 'recurrence'
                        ? 'bg-[#FAF6EE] dark:bg-[#2B2E39] text-[#1F211B] dark:text-[#F1F2F4] font-medium shadow-xs'
                        : 'text-[#625F53] dark:text-[#A1A5B0]'
                    }`}
                  >
                    {isEn ? 'Fixed monthly' : 'Mensal fixa'}
                  </button>
                </div>
              </div>

              {repeatMode === 'installment' && (
                <div className="bg-[#EFE9DC] dark:bg-[#111216] border border-[#DFD6C5] dark:border-[#323540] rounded-xl p-3.5 space-y-2.5">
                  <div className="flex items-center justify-between gap-3">
                    <label htmlFor="tx-installments" className={labelCls}>
                      {isEn ? 'Number of installments' : 'Número de parcelas'}
                    </label>
                    <input
                      id="tx-installments"
                      type="number"
                      min={2}
                      max={60}
                      value={installmentCount}
                      onChange={(e) =>
                        setInstallmentCount(
                          Math.min(60, Math.max(2, Number(e.target.value) || 2))
                        )
                      }
                      className="w-20 h-9 px-2.5 text-sm font-mono text-center bg-[#FAF6EE] dark:bg-[#16171B] border border-[#DFD6C5] dark:border-[#323540] text-[#1F211B] dark:text-[#F1F2F4] rounded-lg"
                    />
                  </div>
                  {installmentPreview.length > 0 && (
                    <p className="text-[11px] text-[#625F53] dark:text-[#A1A5B0] tabular-nums">
                      {isEn ? 'Exact split: ' : 'Divisão exata: '}
                      {installmentPreview.slice(0, 4).map((c, idx) => (
                        <span key={idx}>
                          {idx > 0 ? ' + ' : ''}
                          {formatCentsBRL(c)}
                        </span>
                      ))}
                      {installmentPreview.length > 4 && (
                        <span>
                          {' '}
                          + … +{' '}
                          {formatCentsBRL(
                            installmentPreview[installmentPreview.length - 1]
                          )}
                        </span>
                      )}{' '}
                      ={' '}
                      <span className="font-mono font-semibold text-[#1F211B] dark:text-[#F1F2F4]">
                        {formatCentsBRL(
                          installmentPreview.reduce((s, v) => s + v, 0)
                        )}
                      </span>
                    </p>
                  )}
                </div>
              )}

              {repeatMode === 'recurrence' && (
                <div className="bg-[#EFE9DC] dark:bg-[#111216] border border-[#DFD6C5] dark:border-[#323540] rounded-xl p-3.5 grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label
                      htmlFor="rec-max"
                      className="block text-[11px] font-medium text-[#1F211B] dark:text-[#F1F2F4]"
                    >
                      {isEn ? 'Max occurrences' : 'Limite de ocorrências'}
                    </label>
                    <input
                      id="rec-max"
                      type="number"
                      min={1}
                      max={120}
                      value={recMaxOccurrences}
                      disabled={Boolean(recEndDate)}
                      onChange={(e) =>
                        setRecMaxOccurrences(
                          Math.min(
                            120,
                            Math.max(1, Number(e.target.value) || 12)
                          )
                        )
                      }
                      className="w-full h-9 px-3 text-xs font-mono bg-[#FAF6EE] dark:bg-[#16171B] border border-[#DFD6C5] dark:border-[#323540] text-[#1F211B] dark:text-[#F1F2F4] rounded-lg disabled:opacity-50"
                    />
                  </div>
                  <div className="space-y-1">
                    <label
                      htmlFor="rec-end"
                      className="block text-[11px] font-medium text-[#1F211B] dark:text-[#F1F2F4]"
                    >
                      {isEn ? 'Or end date (optional)' : 'Ou data final (opcional)'}
                    </label>
                    <input
                      id="rec-end"
                      type="date"
                      value={recEndDate}
                      onChange={(e) => setRecEndDate(e.target.value)}
                      className="w-full h-9 px-3 text-xs font-mono bg-[#FAF6EE] dark:bg-[#16171B] border border-[#DFD6C5] dark:border-[#323540] text-[#1F211B] dark:text-[#F1F2F4] rounded-lg"
                    />
                  </div>
                  <div className="sm:col-span-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#625F53] dark:text-[#A1A5B0]">
                    <span>
                      {isEn ? 'Competence month:' : 'Competência de cada ocorrência:'}
                    </span>
                    <select
                      aria-label={isEn ? 'Competence offset' : 'Deslocamento de competência'}
                      value={recCompetenceOffset}
                      onChange={(e) =>
                        setRecCompetenceOffset(Number(e.target.value))
                      }
                      className="h-8 px-2 bg-[#FAF6EE] dark:bg-[#16171B] border border-[#DFD6C5] dark:border-[#323540] rounded-lg text-xs text-[#1F211B] dark:text-[#F1F2F4]"
                    >
                      <option value={0}>
                        {isEn ? 'Same month' : 'Mesmo mês da data real'}
                      </option>
                      <option value={1}>
                        {isEn
                          ? 'Next month (e.g. end-of-month salary)'
                          : 'Mês seguinte (ex.: salário fim do mês)'}
                      </option>
                    </select>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Escopo ao editar série */}
          {isPartOfSeries && (
            <div className="bg-[#E8EDE2] dark:bg-[#22252E] border border-[#C3CEB8] dark:border-[#3B3F4D] rounded-xl p-3.5 space-y-2">
              <p className="text-xs font-medium text-[#23331E] dark:text-[#E5E7EB]">
                {editingTransaction?.installment_group_id
                  ? isEn
                    ? `Part of installment ${editingTransaction.installment_number}/${editingTransaction.installment_total}. Apply change to:`
                    : `Este lançamento faz parte da parcela ${editingTransaction.installment_number}/${editingTransaction.installment_total}. Aplicar alteração em:`
                  : isEn
                    ? 'Part of a monthly recurrence. Apply change to:'
                    : 'Este lançamento faz parte de uma recorrência mensal. Aplicar alteração em:'}
              </p>
              <div className="flex flex-wrap gap-3 text-xs text-[#1F211B] dark:text-[#F1F2F4]">
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="radio"
                    name="edit-scope"
                    checked={editScope === 'single'}
                    onChange={() => setEditScope('single')}
                  />
                  {isEn ? 'Only this one' : 'Só esta'}
                </label>
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="radio"
                    name="edit-scope"
                    checked={editScope === 'future'}
                    onChange={() => setEditScope('future')}
                  />
                  {isEn ? 'This and future' : 'Esta e as futuras'}
                </label>
              </div>
              {editScope === 'future' && (
                <label className="inline-flex items-start gap-2 text-[11px] text-[#455640] dark:text-[#B8BCC6] cursor-pointer pt-1">
                  <input
                    type="checkbox"
                    checked={overwritePaidFuture}
                    onChange={(e) => setOverwritePaidFuture(e.target.checked)}
                    className="mt-0.5"
                  />
                  <span>
                    {isEn
                      ? 'Also include future entries already marked as paid'
                      : 'Incluir também meses futuros que já estejam marcados como pagos'}
                  </span>
                </label>
              )}
            </div>
          )}

          {/* Observação */}
          <div className="space-y-1">
            <label htmlFor="tx-notes" className={labelCls}>
              {isEn ? 'Notes (optional)' : 'Observação (opcional)'}
            </label>
            <textarea
              id="tx-notes"
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder={isEn ? 'Additional details...' : 'Detalhes adicionais...'}
              className="w-full px-3 py-2 text-sm bg-[#EFE9DC] dark:bg-[#111216] border border-[#DFD6C5] dark:border-[#323540] rounded-xl text-[#1F211B] dark:text-[#F1F2F4] placeholder:text-[#867F70] dark:placeholder:text-[#7B808E] focus:bg-[#FAF6EE] dark:focus:bg-[#16171B] focus:border-[#3F5A36] dark:focus:border-[#60A5FA] focus:outline-none resize-none"
            />
          </div>

          {errorMsg && (
            <div
              role="alert"
              className="rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 px-3.5 py-2.5 text-xs text-red-800 dark:text-red-200"
            >
              {errorMsg}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 border-t border-[#DFD6C5] dark:border-[#282A33] bg-[#F3EDE2] dark:bg-[#131418] flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={handleCancelAndClose}
            className="h-10 px-4 text-xs font-medium text-[#625F53] dark:text-[#A1A5B0] hover:text-[#1F211B] dark:hover:text-white rounded-xl cursor-pointer"
          >
            {isEn ? 'Cancel' : 'Cancelar'}
          </button>
          <button
            type="submit"
            disabled={submitting || activeAccounts.length === 0}
            className="h-10 px-5 text-xs font-medium text-white bg-[#3F5A36] hover:bg-[#31472A] dark:bg-[#2563EB] dark:hover:bg-[#1D4ED8] disabled:opacity-50 rounded-xl transition-colors cursor-pointer"
          >
            {submitting
              ? isEn
                ? 'Saving...'
                : 'Salvando...'
              : editingTransaction
                ? isEn
                  ? 'Save changes'
                  : 'Salvar alterações'
                : isEn
                  ? 'Save transaction'
                  : 'Salvar lançamento'}
          </button>
        </div>
      </form>
    </div>
  );
}
