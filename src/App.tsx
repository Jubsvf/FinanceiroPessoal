/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { type Session } from '@supabase/supabase-js';
import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  Info,
  LogOut,
  Moon,
  RotateCcw,
  Sun,
} from 'lucide-react';
import { AuthScreen } from './components/AuthScreen';
import { CaixinhasView } from './components/CaixinhasView';
import {
  DarthVaderMascot,
  type VaderMood,
} from './components/DarthVaderMascot';
import { DeleteScopeModal } from './components/DeleteScopeModal';
import { LancamentosView } from './components/LancamentosView';
import { MaisView } from './components/MaisView';
import { ResumoView } from './components/ResumoView';
import { Sidebar } from './components/Sidebar';
import { TransactionModal } from './components/TransactionModal';
import { WishlistView } from './components/WishlistView';
import { Language, PeriodGranularity, UI_TEXT } from './i18n/translations';
import {
  calculateAccountBalances,
  calculateAccountSnapshotSlices,
  calculateCashFlowSeries,
  calculatePeriodCategoryExpenses,
  calculatePeriodPaymentMethodExpenses,
  calculatePeriodSummary,
  calculateYearMonthlyFlow,
  ExpenseScope,
  isBenefitTransaction,
  transactionMatchesPeriod,
} from './services/financeMath';
import { isSupabaseConfigured, supabase } from './services/supabaseClient';
import { transactionService } from './services/transactionService';
import { wishlistService } from './services/wishlistService';
import {
  Account,
  AccountType,
  AppView,
  BackupImportPreview,
  Category,
  CategoryKind,
  FilterState,
  InstallmentConfig,
  RecurrenceConfig,
  RecurrenceRule,
  SeriesEditScope,
  Transaction,
  TransactionDraft,
  TransactionType,
  WishlistDraft,
  WishlistItem,
} from './types/finance';
import { currentCompetenceMonth, todayISO } from './utils/dates';
import { extractErrorMessage } from './utils/errors';
import {
  buildDec26Jun27Schedule,
  buildJanMar27ExpenseSchedule,
} from './utils/incomeSchedule';
import { normalizeText } from './utils/labels';

const THEME_STORAGE_KEY = 'finplan_theme';
const LANG_STORAGE_KEY = 'finplan_lang';
const SIDEBAR_COLLAPSED_KEY = 'finplan_sidebar_collapsed';
const CHART_SCOPE_STORAGE_KEY = 'finplan_chart_scope';
const SCHEDULE_PRESET_DONE_KEY = 'finplan_schedule_dec26_jun27_inter_pais_net_v5_done';

const EMPTY_FILTERS: FilterState = {
  monthKey: 'ALL',
  type: 'ALL',
  categoryId: 'ALL',
  accountId: 'ALL',
  status: 'ALL',
  searchQuery: '',
};

interface ModalPreset {
  type: TransactionType;
  accountId?: string;
  destinationAccountId?: string;
}

function readInitialTheme(): 'light' | 'dark' {
  try {
    const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === 'dark' || saved === 'light') return saved;
  } catch {
    // ignore storage errors
  }
  return 'light';
}

function readInitialLang(): Language {
  try {
    const saved = window.localStorage.getItem(LANG_STORAGE_KEY);
    if (saved === 'en' || saved === 'pt') return saved;
  } catch {
    // ignore storage errors
  }
  return 'pt';
}

function readInitialSidebarCollapsed(): boolean {
  try {
    return window.localStorage.getItem(SIDEBAR_COLLAPSED_KEY) === '1';
  } catch {
    return false;
  }
}

function readInitialChartScope(): ExpenseScope {
  try {
    const saved = window.localStorage.getItem(CHART_SCOPE_STORAGE_KEY);
    if (saved === 'all' || saved === 'main' || saved === 'benefit') return saved;
  } catch {
    // ignore storage errors
  }
  return 'all';
}

export default function App() {
  const isDemo = !isSupabaseConfigured;

  // Tema, idioma, sidebar e escopo dos gráficos persistidos
  const [theme, setTheme] = useState<'light' | 'dark'>(readInitialTheme);
  const [lang, setLang] = useState<Language>(readInitialLang);
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(
    readInitialSidebarCollapsed
  );
  const [expenseScope, setExpenseScope] = useState<ExpenseScope>(
    readInitialChartScope
  );
  const [schedulePresetDone, setSchedulePresetDone] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem(SCHEDULE_PRESET_DONE_KEY) === '1';
    } catch {
      return false;
    }
  });
  const isDark = theme === 'dark';
  const t = UI_TEXT[lang];

  useEffect(() => {
    document.documentElement.classList.toggle('dark', isDark);
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // ignore storage errors
    }
  }, [theme, isDark]);

  useEffect(() => {
    document.documentElement.lang = lang === 'en' ? 'en' : 'pt-BR';
    try {
      window.localStorage.setItem(LANG_STORAGE_KEY, lang);
    } catch {
      // ignore storage errors
    }
  }, [lang]);

  useEffect(() => {
    try {
      window.localStorage.setItem(
        SIDEBAR_COLLAPSED_KEY,
        sidebarCollapsed ? '1' : '0'
      );
    } catch {
      // ignore storage errors
    }
  }, [sidebarCollapsed]);

  useEffect(() => {
    try {
      window.localStorage.setItem(CHART_SCOPE_STORAGE_KEY, expenseScope);
    } catch {
      // ignore storage errors
    }
  }, [expenseScope]);

  // Auth (apenas quando Supabase está configurado)
  const [session, setSession] = useState<Session | null>(null);
  const [authReady, setAuthReady] = useState(isDemo);
  const sessionUserId = session?.user?.id ?? null;

  // Navegação e estado principal
  const [activeView, setActiveView] = useState<AppView>('resumo');
  const [granularity, setGranularity] = useState<PeriodGranularity>('month');
  const [anchorDateISO, setAnchorDateISO] = useState<string>(todayISO());
  const [selectedMonth, setSelectedMonth] = useState<string>(
    currentCompetenceMonth()
  );
  const [anchorYear, setAnchorYear] = useState<number>(() =>
    Number(todayISO().slice(0, 4))
  );

  const [accounts, setAccounts] = useState<Account[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [recurrenceRules, setRecurrenceRules] = useState<RecurrenceRule[]>([]);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [wishlistItems, setWishlistItems] = useState<WishlistItem[]>([]);
  const [wishlistLocalFallback, setWishlistLocalFallback] = useState(isDemo);
  const [loadingData, setLoadingData] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [filters, setFilters] = useState<FilterState>({
    ...EMPTY_FILTERS,
  });

  // Modais
  const [txModalOpen, setTxModalOpen] = useState(false);
  const [editingTx, setEditingTx] = useState<Transaction | null>(null);
  const [modalPreset, setModalPreset] = useState<ModalPreset>({
    type: 'expense',
  });
  const [deletingTx, setDeletingTx] = useState<Transaction | null>(null);

  // Toast / Desfazer
  const [toast, setToast] = useState<{
    message: string;
    undoItems?: Transaction[];
  } | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback(
    (message: string, undoItems?: Transaction[], durationMs = 4000) => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
      setToast({ message, undoItems });
      toastTimerRef.current = window.setTimeout(() => {
        setToast(null);
        toastTimerRef.current = null;
      }, undoItems ? 6500 : durationMs);
    },
    []
  );

  // Inicialização de sessão Supabase (evita recarregar ao alternar abas do navegador)
  useEffect(() => {
    if (isDemo || !supabase) return;

    void supabase.auth.getSession().then(({ data }) => {
      setSession(data.session ?? null);
      setAuthReady(true);
    });

    const { data: listener } = supabase.auth.onAuthStateChange(
      (_event, nextSession) => {
        setSession((prev) => {
          if (
            prev?.user?.id === nextSession?.user?.id &&
            prev?.access_token === nextSession?.access_token
          ) {
            return prev;
          }
          return nextSession ?? null;
        });
        if (!nextSession) {
          setAccounts([]);
          setCategories([]);
          setRecurrenceRules([]);
          setTransactions([]);
          setWishlistItems([]);
        }
      }
    );

    return () => {
      listener.subscription.unsubscribe();
    };
  }, [isDemo]);

  const langRef = useRef<Language>(lang);
  langRef.current = lang;

  const reloadWorkspace = useCallback(async () => {
    if (!isDemo && !sessionUserId) return;
    setLoadingData(true);
    setLoadError(null);
    try {
      const [snap, wishRes] = await Promise.all([
        transactionService.loadWorkspace(),
        wishlistService.load(),
      ]);
      setAccounts(snap.accounts);
      setCategories(snap.categories);
      setRecurrenceRules(snap.recurrenceRules);
      setTransactions(snap.transactions);
      setWishlistItems(wishRes.items);
      setWishlistLocalFallback(wishRes.storageMode === 'local');
    } catch (err) {
      const curLang = langRef.current;
      setLoadError(
        extractErrorMessage(
          err,
          curLang === 'en'
            ? 'Could not load your data.'
            : 'Não foi possível carregar os dados.',
          curLang
        )
      );
    } finally {
      setLoadingData(false);
    }
  }, [isDemo, sessionUserId]);

  useEffect(() => {
    if (!authReady) return;
    if (!isDemo && !sessionUserId) return;
    void reloadWorkspace();
  }, [authReady, isDemo, sessionUserId, reloadWorkspace]);

  // Cálculos derivados (centavos inteiros)
  const accountBalances = useMemo(
    () => calculateAccountBalances(accounts, transactions),
    [accounts, transactions]
  );

  const periodSummary = useMemo(
    () =>
      calculatePeriodSummary(
        granularity,
        anchorDateISO,
        selectedMonth,
        anchorYear,
        accounts,
        transactions,
        categories
      ),
    [
      granularity,
      anchorDateISO,
      selectedMonth,
      anchorYear,
      accounts,
      transactions,
      categories,
    ]
  );

  const cashFlowSeries = useMemo(
    () =>
      granularity === 'year'
        ? calculateYearMonthlyFlow(
            anchorYear,
            accounts,
            transactions,
            lang,
            expenseScope,
            categories
          )
        : calculateCashFlowSeries(
            selectedMonth,
            6,
            accounts,
            transactions,
            expenseScope,
            categories
          ),
    [
      granularity,
      anchorYear,
      selectedMonth,
      accounts,
      transactions,
      lang,
      expenseScope,
      categories,
    ]
  );

  const periodCategoryExpenses = useMemo(
    () =>
      calculatePeriodCategoryExpenses(
        granularity,
        anchorDateISO,
        selectedMonth,
        anchorYear,
        categories,
        accounts,
        transactions,
        expenseScope,
        t.ledger.noCategory
      ),
    [
      granularity,
      anchorDateISO,
      selectedMonth,
      anchorYear,
      categories,
      accounts,
      transactions,
      expenseScope,
      t.ledger.noCategory,
    ]
  );

  const paymentMethodExpenses = useMemo(
    () =>
      calculatePeriodPaymentMethodExpenses(
        granularity,
        anchorDateISO,
        selectedMonth,
        anchorYear,
        accounts,
        transactions,
        expenseScope,
        lang
      ),
    [
      granularity,
      anchorDateISO,
      selectedMonth,
      anchorYear,
      accounts,
      transactions,
      expenseScope,
      lang,
    ]
  );

  const accountSnapshots = useMemo(
    () =>
      calculateAccountSnapshotSlices(accounts, accountBalances, expenseScope),
    [accounts, accountBalances, expenseScope]
  );

  const hasPeriodTx = useMemo(
    () =>
      transactions.some((tx) =>
        transactionMatchesPeriod(
          tx,
          granularity,
          anchorDateISO,
          selectedMonth,
          anchorYear
        )
      ),
    [transactions, granularity, anchorDateISO, selectedMonth, anchorYear]
  );

  const vaderMood: VaderMood = useMemo(() => {
    if (!hasPeriodTx) return 'empty';
    const totalIncome =
      periodSummary.cashIncomePaidCents + periodSummary.cashIncomePendingCents;
    if (periodSummary.freeSurplusPlannedCents < 0) return 'alert';
    if (
      totalIncome > 0 &&
      periodSummary.freeSurplusPlannedCents < totalIncome * 0.1
    ) {
      return 'tight';
    }
    return 'happy';
  }, [hasPeriodTx, periodSummary]);

  const benefitTransactions = useMemo(() => {
    const accMap = new Map(accounts.map((a) => [a.id, a]));
    const catMap = new Map(categories.map((c) => [c.id, c]));
    return transactions.filter((tx) =>
      isBenefitTransaction(
        tx,
        accMap.get(tx.account_id),
        tx.category_id ? catMap.get(tx.category_id) : undefined
      )
    );
  }, [transactions, accounts, categories]);

  const hasBenefitAccount = useMemo(
    () =>
      accounts.some((a) => !a.archived_at && a.type === 'benefit') ||
      benefitTransactions.length > 0,
    [accounts, benefitTransactions]
  );

  const nextBenefitCredit = useMemo(() => {
    const upcoming = benefitTransactions
      .filter(
        (tx) =>
          tx.type === 'income' &&
          (tx.competence_month ?? '').slice(0, 7) > selectedMonth
      )
      .sort((a, b) => a.competence_month.localeCompare(b.competence_month));
    if (upcoming.length > 0) {
      return {
        competenceMonth: upcoming[0].competence_month.slice(0, 7),
        amountCents: upcoming[0].amount_cents,
      };
    }
    const latest = benefitTransactions
      .filter((tx) => tx.type === 'income')
      .sort((a, b) => b.competence_month.localeCompare(a.competence_month));
    if (latest.length > 0) {
      return {
        competenceMonth: latest[0].competence_month.slice(0, 7),
        amountCents: latest[0].amount_cents,
      };
    }
    return null;
  }, [benefitTransactions, selectedMonth]);

  const availableMonths = useMemo(() => {
    const set = new Set<string>([selectedMonth, currentCompetenceMonth()]);
    transactions.forEach((tx) => {
      if (tx.competence_month) {
        set.add(tx.competence_month.slice(0, 7));
      }
    });
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [transactions, selectedMonth]);

  // Ações de modal
  const openNewTransaction = (preset?: Partial<ModalPreset>) => {
    setEditingTx(null);
    setModalPreset({
      type: preset?.type ?? 'expense',
      accountId: preset?.accountId,
      destinationAccountId: preset?.destinationAccountId,
    });
    setTxModalOpen(true);
  };

  const openEditTransaction = (tx: Transaction) => {
    setEditingTx(tx);
    setTxModalOpen(true);
  };

  const handleSaveNew = async (payload: {
    draft: TransactionDraft;
    installment?: InstallmentConfig;
    recurrence?: RecurrenceConfig;
  }) => {
    const created = await transactionService.createTransaction(payload);
    await reloadWorkspace();
    const createdMonth = payload.draft.competence_month.slice(0, 7);
    setFilters((prev) => {
      const next = { ...prev };
      if (next.monthKey !== 'ALL' && next.monthKey !== createdMonth) {
        next.monthKey = createdMonth;
      }
      if (next.type !== 'ALL' && next.type !== payload.draft.type) {
        next.type = 'ALL';
      }
      if (
        next.accountId !== 'ALL' &&
        next.accountId !== payload.draft.account_id &&
        next.accountId !== payload.draft.destination_account_id
      ) {
        next.accountId = 'ALL';
      }
      if (
        next.categoryId !== 'ALL' &&
        next.categoryId !== payload.draft.category_id
      ) {
        next.categoryId = 'ALL';
      }
      if (next.status !== 'ALL' && next.status !== payload.draft.status) {
        next.status = 'ALL';
      }
      if (next.searchQuery.trim().length > 0) {
        next.searchQuery = '';
      }
      return next;
    });
    if (created.length > 1 && payload.installment?.enabled) {
      showToast(
        lang === 'en'
          ? `${created.length} installments created.`
          : `${created.length} parcelas criadas com sucesso.`
      );
    } else if (payload.recurrence?.enabled) {
      showToast(
        lang === 'en'
          ? 'Monthly recurrence created.'
          : 'Recorrência mensal criada sem duplicação.'
      );
    } else {
      showToast(lang === 'en' ? 'Transaction saved.' : 'Lançamento salvo.');
    }
  };

  const handleSaveEdit = async (payload: {
    id: string;
    draft: TransactionDraft;
    scope: SeriesEditScope;
    overwritePaidFuture: boolean;
  }) => {
    await transactionService.updateTransaction(payload);
    await reloadWorkspace();
    showToast(lang === 'en' ? 'Changes saved.' : 'Alterações salvas.');
  };

  const handleDismissSchedulePreset = () => {
    setSchedulePresetDone(true);
    try {
      window.localStorage.setItem(SCHEDULE_PRESET_DONE_KEY, '1');
    } catch {
      // ignore storage errors
    }
  };

  const handleApplySchedulePreset = async () => {
    const fresh = await transactionService.loadWorkspace();
    const curAccounts = fresh.accounts;
    const curCategories = fresh.categories;
    const seenTransactions: Transaction[] = [...fresh.transactions];

    const entries = buildDec26Jun27Schedule();

    let checkingAcc =
      curAccounts.find((a) => !a.archived_at && a.type === 'checking') ??
      curAccounts.find(
        (a) =>
          !a.archived_at &&
          a.type !== 'benefit' &&
          a.type !== 'savings_goal' &&
          a.type !== 'credit_card'
      );

    if (!checkingAcc) {
      checkingAcc = await transactionService.createAccount({
        name: 'Conta Principal',
        type: 'checking',
        initial_balance_cents: 0,
        goal_amount_cents: null,
        color: '#3F5A36',
      });
    }

    let benefitAcc = curAccounts.find(
      (a) => !a.archived_at && a.type === 'benefit'
    );
    if (!benefitAcc) {
      benefitAcc = await transactionService.createAccount({
        name: 'Vale-alimentação',
        type: 'benefit',
        initial_balance_cents: 0,
        goal_amount_cents: null,
        color: '#2563EB',
      });
    }

    let salaryCat = curCategories.find(
      (c) =>
        !c.archived_at &&
        c.kind === 'income' &&
        normalizeText(c.name).includes('salari')
    );
    let benefitCat = curCategories.find(
      (c) =>
        !c.archived_at &&
        c.kind === 'income' &&
        (normalizeText(c.name).includes('vale') ||
          normalizeText(c.name).includes('alimenta'))
    );
    const fallbackIncomeCat = curCategories.find(
      (c) => !c.archived_at && c.kind === 'income'
    );
    if (!salaryCat) {
      salaryCat =
        fallbackIncomeCat ??
        (await transactionService.createCategory({
          name: 'Salário',
          kind: 'income',
          color: '#2E6F40',
          icon: 'Wallet',
        }));
    }
    if (!benefitCat) {
      benefitCat = fallbackIncomeCat ?? salaryCat;
    }

    let addedCount = 0;
    let updatedCount = 0;
    let skippedCount = 0;

    try {
      for (const entry of entries) {
        const targetAcc = entry.kind === 'salary' ? checkingAcc : benefitAcc;
        const targetCat = entry.kind === 'salary' ? salaryCat : benefitCat;

        const existing = seenTransactions.find((tx) => {
          if (tx.type !== 'income') return false;
          const txMonth = (tx.competence_month ?? '').slice(0, 7);
          if (txMonth !== entry.competence_month) return false;
          if (tx.account_id !== targetAcc.id) return false;
          const normDesc = normalizeText(tx.description);
          return entry.kind === 'salary'
            ? normDesc.includes('salari')
            : normDesc.includes('vale') || normDesc.includes('alimenta');
        });

        if (existing) {
          if (existing.status !== 'paid') {
            await transactionService.updateTransaction({
              id: existing.id,
              scope: 'single',
              draft: {
                type: existing.type,
                description: existing.description,
                amount_cents: existing.amount_cents,
                transaction_date: existing.transaction_date,
                competence_month: existing.competence_month,
                due_date: null,
                paid_at: existing.transaction_date,
                status: 'paid',
                category_id: existing.category_id ?? targetCat.id,
                account_id: existing.account_id,
                destination_account_id: null,
                payment_method: existing.payment_method,
                notes: existing.notes,
              },
            });
            existing.status = 'paid';
            updatedCount += 1;
          } else {
            skippedCount += 1;
          }
          continue;
        }

        const created = await transactionService.createTransaction({
          draft: {
            type: 'income',
            description: entry.description,
            amount_cents: entry.amount_cents,
            transaction_date: entry.transaction_date,
            competence_month: entry.competence_month,
            due_date: null,
            paid_at: entry.transaction_date,
            status: 'paid',
            category_id: targetCat.id,
            account_id: targetAcc.id,
            destination_account_id: null,
            payment_method: entry.payment_method,
            notes: 'Recebimento no último dia útil · financia o mês seguinte',
          },
        });
        seenTransactions.push(...created);
        addedCount += 1;
      }

      const expenseEntries = buildJanMar27ExpenseSchedule();
      const activeExpenseCats = curCategories.filter(
        (c) => !c.archived_at && c.kind === 'expense'
      );
      const comprasCat = activeExpenseCats.find((c) =>
        normalizeText(c.name).includes('compra')
      );
      const transporteCat = activeExpenseCats.find((c) =>
        normalizeText(c.name).includes('transport')
      );
      const internetCat = activeExpenseCats.find((c) => {
        const n = normalizeText(c.name);
        return (
          n.includes('internet') ||
          n.includes('celular') ||
          n.includes('assinat') ||
          n.includes('telefone') ||
          n.includes('comunica')
        );
      });
      let fallbackExpenseCat =
        activeExpenseCats.find((c) => {
          const n = normalizeText(c.name);
          return (
            n.includes('divid') ||
            n.includes('emprest') ||
            n.includes('cartao') ||
            n.includes('conta') ||
            n.includes('outro')
          );
        }) ?? activeExpenseCats[0];

      if (!fallbackExpenseCat) {
        fallbackExpenseCat = await transactionService.createCategory({
          name: 'Outros',
          kind: 'expense',
          color: '#64748B',
          icon: 'Tag',
        });
      }

      for (const exp of expenseEntries) {
        const normBase = normalizeText(exp.baseDescription);
        const existing = seenTransactions.find((tx) => {
          if (tx.type !== 'expense') return false;
          const txMonth = (tx.competence_month ?? '').slice(0, 7);
          if (txMonth !== exp.competence_month) return false;
          const normDesc = normalizeText(tx.description);
          return (
            normDesc.includes(normBase) && tx.amount_cents === exp.amount_cents
          );
        });

        if (existing) {
          if (existing.status !== 'pending') {
            await transactionService.updateTransaction({
              id: existing.id,
              scope: 'single',
              draft: {
                type: existing.type,
                description: existing.description,
                amount_cents: existing.amount_cents,
                transaction_date: existing.transaction_date,
                competence_month: existing.competence_month,
                due_date: existing.due_date ?? exp.due_date,
                paid_at: null,
                status: 'pending',
                category_id: existing.category_id,
                account_id: existing.account_id,
                destination_account_id: null,
                payment_method: existing.payment_method,
                notes: existing.notes,
              },
            });
            existing.status = 'pending';
            updatedCount += 1;
          } else {
            skippedCount += 1;
          }
          continue;
        }

        const targetCat =
          exp.categoryHint === 'compras'
            ? (comprasCat ?? fallbackExpenseCat)
            : exp.categoryHint === 'transporte'
              ? (transporteCat ?? fallbackExpenseCat)
              : exp.categoryHint === 'internet'
                ? (internetCat ?? fallbackExpenseCat)
                : fallbackExpenseCat;

        const created = await transactionService.createTransaction({
          draft: {
            type: 'expense',
            description: exp.description,
            amount_cents: exp.amount_cents,
            transaction_date: exp.transaction_date,
            competence_month: exp.competence_month,
            due_date: exp.due_date,
            paid_at: null,
            status: 'pending',
            category_id: targetCat.id,
            account_id: checkingAcc.id,
            destination_account_id: null,
            payment_method: exp.payment_method,
            notes: `Parcela ${exp.installment_number}/${exp.installment_total}`,
          },
        });
        seenTransactions.push(...created);
        addedCount += 1;
      }

      setFilters(EMPTY_FILTERS);
      handleDismissSchedulePreset();
      showToast(
        lang === 'en'
          ? `${addedCount} added, ${updatedCount} updated (${skippedCount} unchanged).`
          : `${addedCount} adicionado(s), ${updatedCount} atualizado(s) (receitas recebidas, dívidas pendentes).`
      );
    } finally {
      await reloadWorkspace();
    }
  };

  const handleRemoveDuplicates = async (ids: string[]) => {
    const removed: Transaction[] = [];
    try {
      for (const id of ids) {
        const deleted = await transactionService.deleteTransaction({
          id,
          scope: 'single',
        });
        removed.push(...deleted);
      }
      await reloadWorkspace();
      showToast(
        lang === 'en'
          ? `${removed.length} duplicate(s) removed.`
          : `${removed.length} duplicado(s) removido(s).`,
        removed
      );
    } catch (err) {
      await reloadWorkspace();
      showToast(
        extractErrorMessage(
          err,
          lang === 'en'
            ? 'Could not remove duplicates.'
            : 'Erro ao remover duplicados.',
          lang
        )
      );
    }
  };

  const handleMarkPendingAsPaid = async (targets: Transaction[]) => {
    if (targets.length === 0) return;
    let updatedCount = 0;
    try {
      for (const tx of targets) {
        if (tx.status === 'paid') continue;
        await transactionService.updateTransaction({
          id: tx.id,
          scope: 'single',
          draft: {
            type: tx.type,
            description: tx.description,
            amount_cents: tx.amount_cents,
            transaction_date: tx.transaction_date,
            competence_month: tx.competence_month,
            due_date: null,
            paid_at: tx.transaction_date,
            status: 'paid',
            category_id: tx.category_id,
            account_id: tx.account_id,
            destination_account_id: tx.destination_account_id,
            payment_method: tx.payment_method,
            notes: tx.notes,
          },
        });
        updatedCount += 1;
      }
      showToast(
        lang === 'en'
          ? `${updatedCount} pending entry(ies) marked as paid.`
          : `${updatedCount} lançamento(s) marcado(s) como pago/recebido.`
      );
    } catch (err) {
      showToast(
        extractErrorMessage(
          err,
          lang === 'en'
            ? 'Could not mark pending entries as paid.'
            : 'Não foi possível marcar os pendentes como pagos.',
          lang
        )
      );
    } finally {
      await reloadWorkspace();
    }
  };

  const handleConfirmDelete = async (scope: SeriesEditScope) => {
    if (!deletingTx) return;
    const target = deletingTx;
    setDeletingTx(null);
    try {
      const removed = await transactionService.deleteTransaction({
        id: target.id,
        scope,
      });
      await reloadWorkspace();
      showToast(
        removed.length > 1
          ? lang === 'en'
            ? `${removed.length} transactions deleted.`
            : `${removed.length} lançamentos excluídos.`
          : lang === 'en'
            ? 'Transaction deleted.'
            : 'Lançamento excluído.',
        removed
      );
    } catch (err) {
      showToast(
        extractErrorMessage(
          err,
          lang === 'en'
            ? 'Could not delete transaction.'
            : 'Erro ao excluir lançamento.',
          lang
        )
      );
    }
  };

  const handleUndoDelete = async () => {
    if (!toast?.undoItems || toast.undoItems.length === 0) return;
    const items = toast.undoItems;
    setToast(null);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
      toastTimerRef.current = null;
    }
    try {
      await transactionService.restoreTransactions(items);
      await reloadWorkspace();
      showToast(lang === 'en' ? 'Deletion undone.' : 'Exclusão desfeita.');
    } catch (err) {
      showToast(
        extractErrorMessage(
          err,
          lang === 'en'
            ? 'Could not undo deletion.'
            : 'Não foi possível desfazer a exclusão.',
          lang
        )
      );
    }
  };

  const handleTogglePaid = async (tx: Transaction) => {
    const nextStatus = tx.status === 'paid' ? 'pending' : 'paid';
    await transactionService.updateTransaction({
      id: tx.id,
      scope: 'single',
      draft: {
        type: tx.type,
        description: tx.description,
        amount_cents: tx.amount_cents,
        transaction_date: tx.transaction_date,
        competence_month: tx.competence_month,
        due_date: tx.due_date,
        paid_at: nextStatus === 'paid' ? tx.transaction_date : null,
        status: nextStatus,
        category_id: tx.category_id,
        account_id: tx.account_id,
        destination_account_id: tx.destination_account_id,
        payment_method: tx.payment_method,
        notes: tx.notes,
      },
    });
    await reloadWorkspace();
  };

  const handleCreateAccount = async (input: {
    name: string;
    type: AccountType;
    initial_balance_cents: number;
    goal_amount_cents: number | null;
    target_date?: string | null;
    color: string;
  }) => {
    await transactionService.createAccount(input);
    await reloadWorkspace();
    showToast(
      lang === 'en'
        ? `Account "${input.name}" created.`
        : `Conta "${input.name}" criada.`
    );
  };

  const handleUpdateCaixinha = async (
    id: string,
    patch: {
      name: string;
      goal_amount_cents: number | null;
      target_date: string | null;
      color: string;
    }
  ) => {
    await transactionService.updateAccount(id, patch);
    await reloadWorkspace();
    showToast(lang === 'en' ? 'Goal updated.' : 'Caixinha atualizada.');
  };

  const handleDeleteCaixinha = async (payload: {
    goal: Account;
    balanceCents: number;
    refundToAccountId: string | null;
    hasTransactions: boolean;
  }) => {
    const { goal, balanceCents, refundToAccountId, hasTransactions } = payload;

    if (balanceCents > 0 && refundToAccountId) {
      const today = todayISO();
      await transactionService.createTransaction({
        draft: {
          type: 'transfer',
          description:
            lang === 'en'
              ? `Refund from goal "${goal.name}"`
              : `Estorno da caixinha "${goal.name}"`,
          amount_cents: balanceCents,
          transaction_date: today,
          competence_month: today.slice(0, 7),
          due_date: null,
          paid_at: today,
          status: 'paid',
          category_id: null,
          account_id: goal.id,
          destination_account_id: refundToAccountId,
          payment_method: 'transfer',
          notes:
            lang === 'en'
              ? 'Automatic refund when deleting savings goal.'
              : 'Estorno automático ao excluir a caixinha.',
        },
      });
    }

    const result = await transactionService.deleteOrArchiveGoal(
      goal.id,
      hasTransactions || balanceCents > 0
    );
    await reloadWorkspace();
    showToast(
      balanceCents > 0 && refundToAccountId
        ? lang === 'en'
          ? 'Goal removed and balance returned to your main account.'
          : 'Caixinha removida e saldo devolvido para a conta principal.'
        : result === 'archived'
          ? lang === 'en'
            ? 'Goal archived to preserve history.'
            : 'Caixinha arquivada para preservar o histórico.'
          : lang === 'en'
            ? 'Goal deleted.'
            : 'Caixinha excluída.'
    );
  };

  const handleArchiveAccount = async (id: string, archive: boolean) => {
    await transactionService.updateAccount(id, {
      archived_at: archive ? new Date().toISOString() : null,
    });
    await reloadWorkspace();
  };

  const handleCreateCategory = async (input: {
    name: string;
    kind: CategoryKind;
    color: string;
    icon: string;
  }) => {
    await transactionService.createCategory(input);
    await reloadWorkspace();
    showToast(
      lang === 'en'
        ? `Category "${input.name}" created.`
        : `Categoria "${input.name}" criada.`
    );
  };

  const handleUpdateCategory = async (
    id: string,
    patch: { name: string; color: string; icon: string }
  ) => {
    await transactionService.updateCategory(id, patch);
    await reloadWorkspace();
    showToast(
      lang === 'en' ? 'Category updated.' : 'Categoria atualizada.'
    );
  };

  const handleBulkUpdateCategoryColors = async (
    updates: Array<{ id: string; color: string }>
  ) => {
    await transactionService.updateCategoryColorsBatch(updates);
    await reloadWorkspace();
    showToast(
      lang === 'en'
        ? 'Unique colors applied to all categories.'
        : 'Cores diferentes aplicadas em todas as categorias.'
    );
  };

  const handleArchiveCategory = async (id: string, archive: boolean) => {
    await transactionService.updateCategory(id, {
      archived_at: archive ? new Date().toISOString() : null,
    });
    await reloadWorkspace();
  };

  const handleCreateWishlist = async (draft: WishlistDraft) => {
    const res = await wishlistService.create(draft, wishlistLocalFallback);
    setWishlistLocalFallback(res.storageMode === 'local');
    const wishRes = await wishlistService.load();
    setWishlistItems(wishRes.items);
    setWishlistLocalFallback(wishRes.storageMode === 'local');
    showToast(lang === 'en' ? 'Item added to wishlist.' : 'Desejo salvo na lista.');
  };

  const handleUpdateWishlist = async (
    id: string,
    patch: Partial<
      Pick<
        WishlistItem,
        | 'name'
        | 'url'
        | 'price_cents'
        | 'saved_date'
        | 'status'
        | 'notes'
        | 'resolved_at'
      >
    >
  ) => {
    await wishlistService.update(id, patch, wishlistLocalFallback);
    const wishRes = await wishlistService.load();
    setWishlistItems(wishRes.items);
    setWishlistLocalFallback(wishRes.storageMode === 'local');
  };

  const handleDeleteWishlist = async (id: string) => {
    await wishlistService.remove(id, wishlistLocalFallback);
    const wishRes = await wishlistService.load();
    setWishlistItems(wishRes.items);
    setWishlistLocalFallback(wishRes.storageMode === 'local');
    showToast(lang === 'en' ? 'Item removed.' : 'Desejo excluído.');
  };

  const handleConfirmWishlistBought = async (payload: {
    item: WishlistItem;
    accountId: string;
    categoryId: string | null;
    transactionDate: string;
    competenceMonth: string;
  }) => {
    const { item, accountId, categoryId, transactionDate, competenceMonth } =
      payload;
    const created = await transactionService.createTransaction({
      draft: {
        type: 'expense',
        description: item.name,
        amount_cents: item.price_cents,
        transaction_date: transactionDate,
        competence_month: competenceMonth,
        due_date: null,
        paid_at: transactionDate,
        status: 'paid',
        category_id: categoryId,
        account_id: accountId,
        destination_account_id: null,
        payment_method: 'pix',
        notes: item.notes ?? (item.url ? `Link: ${item.url}` : null),
      },
    });
    await wishlistService.update(
      item.id,
      {
        status: 'bought',
        linked_transaction_id: created[0]?.id ?? null,
        resolved_at: new Date().toISOString(),
      },
      wishlistLocalFallback
    );
    await reloadWorkspace();
    showToast(
      lang === 'en'
        ? 'Marked as bought and debited from your balance.'
        : 'Marcado como comprado e descontado do seu saldo.'
    );
  };

  const handleToggleRecurrence = async (id: string, active: boolean) => {
    await transactionService.toggleRecurrenceActive(id, active);
    await reloadWorkspace();
  };

  const handleDeleteRecurrence = async (id: string) => {
    await transactionService.deleteRecurrenceRule(id);
    await reloadWorkspace();
    showToast(
      lang === 'en' ? 'Monthly rule removed.' : 'Regra mensal removida.'
    );
  };

  const handleConfirmImport = async (preview: BackupImportPreview) => {
    const res = await transactionService.importBackup(preview);
    await reloadWorkspace();
    showToast(
      lang === 'en'
        ? `${res.transactionsAdded} transaction(s) imported.`
        : `${res.transactionsAdded} lançamento(s) importado(s).`
    );
  };

  const handleClearData = async (mode: 'transactions' | 'everything') => {
    await transactionService.clearAllData(mode);
    // Atualiza estado diretamente para evitar auto-seed imediato ao apagar tudo
    setTransactions([]);
    setRecurrenceRules([]);
    if (mode === 'everything') {
      setAccounts([]);
      setCategories([]);
    }
    showToast(
      lang === 'en'
        ? mode === 'everything'
          ? 'All data cleared.'
          : 'Transactions and recurrences cleared.'
        : mode === 'everything'
          ? 'Todos os dados foram apagados.'
          : 'Lançamentos e recorrências apagados.'
    );
  };

  const handleResetDemo = () => {
    const fresh = transactionService.resetDemo();
    setAccounts(fresh.accounts);
    setCategories(fresh.categories);
    setRecurrenceRules(fresh.recurrenceRules);
    setTransactions(fresh.transactions);
    showToast(
      lang === 'en'
        ? 'Demo data restored.'
        : 'Dados de demonstração restaurados.'
    );
  };

  const handleSignOut = async () => {
    if (supabase) {
      await supabase.auth.signOut();
    }
  };

  // Enquanto verifica sessão do Supabase
  if (!authReady) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F3EDE2] dark:bg-[#0E0F12] text-sm text-[#625F53] dark:text-[#A1A5B0]">
        {lang === 'en' ? 'Loading...' : 'Carregando...'}
      </div>
    );
  }

  // Sem login no modo Supabase, nenhum dado financeiro aparece
  if (!isDemo && !session) {
    return <AuthScreen lang={lang} />;
  }

  const defaultCheckingId =
    accounts.find((a) => !a.archived_at && a.type === 'checking')?.id ??
    accounts[0]?.id;

  return (
    <div className="min-h-screen flex bg-[#F3EDE2] dark:bg-[#0E0F12] text-[#1F211B] dark:text-[#F1F2F4]">
      <Sidebar
        activeView={activeView}
        onSelectView={(v) => {
          setActiveView(v);
        }}
        collapsed={sidebarCollapsed}
        onToggleCollapse={() => setSidebarCollapsed((c) => !c)}
        userEmail={session?.user?.email ?? null}
        isDemo={isDemo}
        lang={lang}
      />

      <div className="flex-1 flex flex-col min-w-0 pb-28 lg:pb-12">
        {/* Aviso persistente quando em Modo Demonstração */}
        {isDemo && (
          <div
            role="status"
            className="bg-[#E8EDE2] dark:bg-[#1B1D24] border-b border-[#C3CEB8] dark:border-[#2E313B] px-4 sm:px-6 py-2 text-xs text-[#23331E] dark:text-[#E5E7EB] flex items-center justify-center gap-2 text-center"
          >
            <Info
              className="h-3.5 w-3.5 shrink-0 text-[#3F5A36] dark:text-[#93C5FD]"
              aria-hidden="true"
            />
            <span className="font-medium">{t.demoBanner}</span>
          </div>
        )}

        {/* Top bar com controles compactos de Idioma e Tema */}
        <header className="sticky top-0 z-20 h-14 bg-[#FAF6EE]/95 dark:bg-[#141519]/95 backdrop-blur-xs border-b border-[#DFD6C5] dark:border-[#282A33] px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <img
              src="/finplan-icon.jpg"
              alt="FinPlan"
              className="lg:hidden h-7 w-7 rounded-lg object-cover shrink-0 border border-[#DFD6C5] dark:border-[#2E313B]"
            />
            <span className="lg:hidden font-bold text-[#23331E] dark:text-[#F1F2F4] tracking-tight whitespace-nowrap">
              FinPlan
            </span>
            <span
              className="lg:hidden text-[#C3B9A6] dark:text-[#525663]"
              aria-hidden="true"
            >
              /
            </span>
            <h1 className="text-base font-semibold text-[#1F211B] dark:text-[#F1F2F4] truncate">
              {t.nav[activeView]}
            </h1>
          </div>

          <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
            {/* Alternador PT | EN */}
            <div
              role="group"
              aria-label={lang === 'en' ? 'Language' : 'Idioma'}
              className="inline-flex p-0.5 rounded-lg bg-[#E8E0D1] dark:bg-[#202229] border border-[#DFD6C5] dark:border-[#2E313B] text-[11px] font-semibold"
            >
              <button
                type="button"
                onClick={() => setLang('pt')}
                className={`px-2 py-1 rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                  lang === 'pt'
                    ? 'bg-[#FAF6EE] dark:bg-[#2D313D] text-[#1F211B] dark:text-[#F1F2F4] shadow-xs'
                    : 'text-[#625F53] dark:text-[#A1A5B0]'
                }`}
              >
                PT
              </button>
              <button
                type="button"
                onClick={() => setLang('en')}
                className={`px-2 py-1 rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                  lang === 'en'
                    ? 'bg-[#FAF6EE] dark:bg-[#2D313D] text-[#1F211B] dark:text-[#F1F2F4] shadow-xs'
                    : 'text-[#625F53] dark:text-[#A1A5B0]'
                }`}
              >
                EN
              </button>
            </div>

            {/* Alternador Tema Claro / Escuro */}
            <button
              type="button"
              onClick={() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
              title={isDark ? t.lightMode : t.darkMode}
              aria-label={isDark ? t.lightMode : t.darkMode}
              className="h-8 w-8 inline-flex items-center justify-center rounded-lg bg-[#EFE9DC] dark:bg-[#202229] border border-[#DFD6C5] dark:border-[#2E313B] text-[#625F53] dark:text-[#E5E7EB] hover:text-[#1F211B] dark:hover:text-white cursor-pointer"
            >
              {isDark ? (
                <Sun className="h-4 w-4" />
              ) : (
                <Moon className="h-4 w-4" />
              )}
            </button>

            {!isDemo && (
              <button
                type="button"
                onClick={() => void handleSignOut()}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-[#625F53] dark:text-[#A1A5B0] hover:text-[#1F211B] dark:hover:text-[#F1F2F4] cursor-pointer whitespace-nowrap pl-1"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">{t.signOut}</span>
              </button>
            )}
          </div>
        </header>

        {/* Conteúdo */}
        <main className="flex-1 w-full max-w-[1220px] mx-auto px-4 sm:px-6 lg:px-8 py-6">
          {(activeView === 'resumo' || activeView === 'lancamentos') && (
            <div
              className="mb-5 flex flex-wrap items-center gap-2"
              role="group"
              aria-label={lang === 'en' ? 'Quick actions' : 'Ações rápidas'}
            >
              <button
                type="button"
                onClick={() => openNewTransaction({ type: 'expense' })}
                className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-xl bg-[#FAF6EE] dark:bg-[#16171B] border border-[#DFD6C5] dark:border-[#323540] hover:border-[#B91C1C]/50 dark:hover:border-[#F87171]/50 text-xs font-medium text-[#B91C1C] dark:text-[#F87171] transition-colors cursor-pointer"
              >
                <ArrowDownLeft className="h-3.5 w-3.5" />
                {t.quickActions.expense}
              </button>
              <button
                type="button"
                onClick={() => openNewTransaction({ type: 'income' })}
                className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-xl bg-[#FAF6EE] dark:bg-[#16171B] border border-[#DFD6C5] dark:border-[#323540] hover:border-[#2E6F40]/50 dark:hover:border-[#6EE792]/50 text-xs font-medium text-[#2E6F40] dark:text-[#6EE792] transition-colors cursor-pointer"
              >
                <ArrowUpRight className="h-3.5 w-3.5" />
                {t.quickActions.income}
              </button>
              <button
                type="button"
                onClick={() => openNewTransaction({ type: 'transfer' })}
                className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-xl bg-[#FAF6EE] dark:bg-[#16171B] border border-[#DFD6C5] dark:border-[#323540] hover:border-[#3F5A36]/60 dark:hover:border-[#93C5FD]/60 text-xs font-medium text-[#3F5A36] dark:text-[#93C5FD] transition-colors cursor-pointer"
              >
                <ArrowLeftRight className="h-3.5 w-3.5" />
                {t.quickActions.transfer}
              </button>
            </div>
          )}

          {loadError && (
            <div
              role="alert"
              className="mb-5 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 px-4 py-3 text-xs text-red-800 dark:text-red-200 flex items-center justify-between gap-3"
            >
              <span>{loadError}</span>
              <button
                type="button"
                onClick={() => void reloadWorkspace()}
                className="font-medium underline cursor-pointer shrink-0"
              >
                {lang === 'en' ? 'Try again' : 'Tentar novamente'}
              </button>
            </div>
          )}

          {loadingData && transactions.length === 0 ? (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-3.5">
                {[0, 1, 2, 3, 4].map((i) => (
                  <div
                    key={i}
                    className="h-28 bg-[#FAF6EE] dark:bg-[#16171B] border border-[#DFD6C5] dark:border-[#282A33] rounded-xl animate-pulse"
                  />
                ))}
              </div>
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                <div className="lg:col-span-5 h-72 bg-[#FAF6EE] dark:bg-[#16171B] border border-[#DFD6C5] dark:border-[#282A33] rounded-xl animate-pulse" />
                <div className="lg:col-span-7 h-72 bg-[#FAF6EE] dark:bg-[#16171B] border border-[#DFD6C5] dark:border-[#282A33] rounded-xl animate-pulse" />
              </div>
            </div>
          ) : (
            <>
              {activeView === 'resumo' && (
                <ResumoView
                  lang={lang}
                  isDark={isDark}
                  granularity={granularity}
                  onChangeGranularity={setGranularity}
                  anchorDateISO={anchorDateISO}
                  onChangeAnchorDate={(next) => {
                    setAnchorDateISO(next);
                    setSelectedMonth(next.slice(0, 7));
                    setAnchorYear(Number(next.slice(0, 4)));
                  }}
                  monthKey={selectedMonth}
                  onChangeMonth={(next) => {
                    setSelectedMonth(next);
                    setAnchorYear(Number(next.slice(0, 4)));
                    setFilters((f) => ({ ...f, monthKey: next }));
                  }}
                  anchorYear={anchorYear}
                  onChangeAnchorYear={setAnchorYear}
                  expenseScope={expenseScope}
                  onChangeExpenseScope={setExpenseScope}
                  summary={periodSummary}
                  cashFlowSeries={cashFlowSeries}
                  categoryExpenses={periodCategoryExpenses}
                  paymentMethodExpenses={paymentMethodExpenses}
                  accountSnapshots={accountSnapshots}
                  hasBenefitAccount={hasBenefitAccount}
                  nextBenefitCredit={nextBenefitCredit}
                  onInspectCategory={(categoryId) => {
                    setFilters({
                      ...EMPTY_FILTERS,
                      monthKey: granularity === 'year' ? 'ALL' : selectedMonth,
                      type: 'expense',
                      categoryId,
                    });
                    setActiveView('lancamentos');
                  }}
                  onInspectAccount={(accountId) => {
                    setFilters({
                      ...EMPTY_FILTERS,
                      monthKey: granularity === 'year' ? 'ALL' : selectedMonth,
                      accountId,
                    });
                    setActiveView('lancamentos');
                  }}
                  onOpenBenefitLedger={() => {
                    const benefitId = accounts.find(
                      (a) => !a.archived_at && a.type === 'benefit'
                    )?.id;
                    const hasInCurrentMonth = benefitTransactions.some(
                      (tx) =>
                        (tx.competence_month ?? '').slice(0, 7) === selectedMonth
                    );
                    const allOnBenefitAcc =
                      Boolean(benefitId) &&
                      benefitTransactions.every(
                        (tx) => tx.account_id === benefitId
                      );
                    setFilters({
                      ...EMPTY_FILTERS,
                      monthKey:
                        granularity === 'year' || !hasInCurrentMonth
                          ? 'ALL'
                          : selectedMonth,
                      accountId: allOnBenefitAcc && benefitId ? benefitId : 'ALL',
                      searchQuery: allOnBenefitAcc ? '' : 'vale',
                    });
                    setActiveView('lancamentos');
                  }}
                  onOpenGoals={() => setActiveView('caixinhas')}
                />
              )}

              {activeView === 'lancamentos' && (
                <LancamentosView
                  lang={lang}
                  transactions={transactions}
                  accounts={accounts}
                  categories={categories}
                  filters={filters}
                  availableMonths={availableMonths}
                  onFilterChange={(patch) =>
                    setFilters((prev) => ({ ...prev, ...patch }))
                  }
                  onResetFilters={() => setFilters(EMPTY_FILTERS)}
                  onEdit={openEditTransaction}
                  onDeleteRequest={setDeletingTx}
                  onTogglePaid={(tx) => void handleTogglePaid(tx)}
                  showSchedulePreset={!schedulePresetDone}
                  onApplySchedulePreset={handleApplySchedulePreset}
                  onDismissSchedulePreset={handleDismissSchedulePreset}
                  onRemoveDuplicates={handleRemoveDuplicates}
                  onMarkPendingAsPaid={handleMarkPendingAsPaid}
                />
              )}

              {activeView === 'caixinhas' && (
                <CaixinhasView
                  lang={lang}
                  accounts={accounts}
                  transactions={transactions}
                  balances={accountBalances}
                  onCreateCaixinha={(input) =>
                    handleCreateAccount({
                      ...input,
                      type: 'savings_goal',
                    })
                  }
                  onUpdateCaixinha={handleUpdateCaixinha}
                  onDeleteCaixinha={handleDeleteCaixinha}
                  onDeposit={(goalId) =>
                    openNewTransaction({
                      type: 'transfer',
                      accountId: defaultCheckingId,
                      destinationAccountId: goalId,
                    })
                  }
                  onWithdraw={(goalId) =>
                    openNewTransaction({
                      type: 'transfer',
                      accountId: goalId,
                      destinationAccountId: defaultCheckingId,
                    })
                  }
                />
              )}

              {activeView === 'desejos' && (
                <WishlistView
                  lang={lang}
                  items={wishlistItems}
                  accounts={accounts}
                  categories={categories}
                  mainBalanceCents={periodSummary.realizedCashBalanceCents}
                  isLocalFallback={wishlistLocalFallback}
                  isDemo={isDemo}
                  onCreate={handleCreateWishlist}
                  onUpdate={handleUpdateWishlist}
                  onDelete={handleDeleteWishlist}
                  onConfirmBought={handleConfirmWishlistBought}
                />
              )}

              {(activeView === 'contas' ||
                activeView === 'categorias' ||
                activeView === 'recorrencias' ||
                activeView === 'backup' ||
                activeView === 'conta') && (
                <MaisView
                  lang={lang}
                  section={activeView}
                  accounts={accounts}
                  categories={categories}
                  recurrenceRules={recurrenceRules}
                  transactions={transactions}
                  balances={accountBalances}
                  isDemo={isDemo}
                  userEmail={session?.user?.email ?? null}
                  onCreateAccount={handleCreateAccount}
                  onArchiveAccount={handleArchiveAccount}
                  onCreateCategory={handleCreateCategory}
                  onUpdateCategory={handleUpdateCategory}
                  onBulkUpdateCategoryColors={handleBulkUpdateCategoryColors}
                  onArchiveCategory={handleArchiveCategory}
                  onToggleRecurrence={handleToggleRecurrence}
                  onDeleteRecurrence={handleDeleteRecurrence}
                  onConfirmImport={handleConfirmImport}
                  onClearData={handleClearData}
                  onResetDemo={handleResetDemo}
                  onSignOut={handleSignOut}
                />
              )}
            </>
          )}
        </main>
      </div>

      {/* Bonequinho interativo: Darth Vader com sabre verde + Easter egg Mustafar */}
      <DarthVaderMascot lang={lang} mood={vaderMood} />

      {/* Toast com Desfazer */}
      {toast && (
        <div
          role="status"
          className="fixed left-4 right-4 sm:left-1/2 sm:right-auto sm:-translate-x-1/2 bottom-20 lg:bottom-8 z-50 bg-[#1F211B] dark:bg-[#2B2E39] border border-transparent dark:border-[#4A4F5E] text-[#FAF6EE] text-xs font-medium px-4 py-3 rounded-xl shadow-lg flex items-center justify-between gap-4 sm:min-w-[280px]"
        >
          <span>{toast.message}</span>
          {toast.undoItems && (
            <button
              type="button"
              onClick={() => void handleUndoDelete()}
              className="inline-flex items-center gap-1 text-[#C8D4C2] hover:text-white font-semibold cursor-pointer whitespace-nowrap"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              {lang === 'en' ? 'Undo' : 'Desfazer'}
            </button>
          )}
        </div>
      )}

      {/* Modal CRUD de transação */}
      <TransactionModal
        lang={lang}
        open={txModalOpen}
        editingTransaction={editingTx}
        defaultType={modalPreset.type}
        defaultAccountId={modalPreset.accountId}
        defaultDestinationAccountId={modalPreset.destinationAccountId}
        defaultCompetenceMonth={selectedMonth}
        accounts={accounts}
        categories={categories}
        onClose={() => setTxModalOpen(false)}
        onSaveNew={handleSaveNew}
        onSaveEdit={handleSaveEdit}
      />

      {/* Modal de confirmação de exclusão */}
      <DeleteScopeModal
        lang={lang}
        transaction={deletingTx}
        onCancel={() => setDeletingTx(null)}
        onConfirm={(scope) => void handleConfirmDelete(scope)}
      />
    </div>
  );
}
