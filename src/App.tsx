/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { type Session } from '@supabase/supabase-js';
import { Info, LogOut, Moon, Plus, RotateCcw, Sun } from 'lucide-react';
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
import { Language, PeriodGranularity, UI_TEXT } from './i18n/translations';
import {
  calculateAccountBalances,
  calculateCashFlowSeries,
  calculatePeriodCategoryExpenses,
  calculatePeriodSummary,
  calculateYearMonthlyFlow,
  transactionMatchesPeriod,
} from './services/financeMath';
import { isSupabaseConfigured, supabase } from './services/supabaseClient';
import { transactionService } from './services/transactionService';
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
} from './types/finance';
import { currentCompetenceMonth, todayISO } from './utils/dates';
import { extractErrorMessage } from './utils/errors';

const THEME_STORAGE_KEY = 'finplan_theme';
const LANG_STORAGE_KEY = 'finplan_lang';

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

export default function App() {
  const isDemo = !isSupabaseConfigured;

  // Tema e idioma persistidos
  const [theme, setTheme] = useState<'light' | 'dark'>(readInitialTheme);
  const [lang, setLang] = useState<Language>(readInitialLang);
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

  // Auth (apenas quando Supabase está configurado)
  const [session, setSession] = useState<Session | null>(null);
  const [authReady, setAuthReady] = useState(isDemo);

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
  const [loadingData, setLoadingData] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [filters, setFilters] = useState<FilterState>({
    ...EMPTY_FILTERS,
    monthKey: currentCompetenceMonth(),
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

  // Inicialização de sessão Supabase
  useEffect(() => {
    if (isDemo || !supabase) return;

    void supabase.auth.getSession().then(({ data }) => {
      setSession(data.session ?? null);
      setAuthReady(true);
    });

    const { data: listener } = supabase.auth.onAuthStateChange(
      (_event, nextSession) => {
        setSession(nextSession ?? null);
        if (!nextSession) {
          setAccounts([]);
          setCategories([]);
          setRecurrenceRules([]);
          setTransactions([]);
        }
      }
    );

    return () => {
      listener.subscription.unsubscribe();
    };
  }, [isDemo]);

  const reloadWorkspace = useCallback(async () => {
    if (!isDemo && !session) return;
    setLoadingData(true);
    setLoadError(null);
    try {
      const snap = await transactionService.loadWorkspace();
      setAccounts(snap.accounts);
      setCategories(snap.categories);
      setRecurrenceRules(snap.recurrenceRules);
      setTransactions(snap.transactions);
    } catch (err) {
      setLoadError(
        extractErrorMessage(
          err,
          lang === 'en'
            ? 'Could not load your data.'
            : 'Não foi possível carregar os dados.',
          lang
        )
      );
    } finally {
      setLoadingData(false);
    }
  }, [isDemo, session, lang]);

  useEffect(() => {
    if (!authReady) return;
    if (!isDemo && !session) return;
    void reloadWorkspace();
  }, [authReady, isDemo, session, reloadWorkspace]);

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
        transactions
      ),
    [granularity, anchorDateISO, selectedMonth, anchorYear, accounts, transactions]
  );

  const cashFlowSeries = useMemo(
    () =>
      granularity === 'year'
        ? calculateYearMonthlyFlow(anchorYear, accounts, transactions, lang)
        : calculateCashFlowSeries(selectedMonth, 6, accounts, transactions),
    [granularity, anchorYear, selectedMonth, accounts, transactions, lang]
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
        transactions
      ),
    [
      granularity,
      anchorDateISO,
      selectedMonth,
      anchorYear,
      categories,
      accounts,
      transactions,
    ]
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

  const hasBenefitAccount = useMemo(
    () => accounts.some((a) => !a.archived_at && a.type === 'benefit'),
    [accounts]
  );

  const availableMonths = useMemo(() => {
    const set = new Set<string>([selectedMonth, currentCompetenceMonth()]);
    transactions.forEach((tx) => set.add(tx.competence_month));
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

  const handleArchiveCategory = async (id: string, archive: boolean) => {
    await transactionService.updateCategory(id, {
      archived_at: archive ? new Date().toISOString() : null,
    });
    await reloadWorkspace();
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
      <div className="min-h-screen flex items-center justify-center bg-[#F6F7F5] dark:bg-[#0F140E] text-sm text-[#5A6357] dark:text-[#9BA896]">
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
    <div className="min-h-screen flex bg-[#F6F7F5] dark:bg-[#0F140E] text-[#161B15] dark:text-[#EAF0E7]">
      <Sidebar
        activeView={activeView}
        onSelectView={(v) => {
          setActiveView(v);
          if (v === 'lancamentos' && filters.monthKey === 'ALL') {
            setFilters((f) => ({ ...f, monthKey: selectedMonth }));
          }
        }}
        userEmail={session?.user?.email ?? null}
        isDemo={isDemo}
        lang={lang}
      />

      <div className="flex-1 flex flex-col min-w-0 pb-28 lg:pb-12">
        {/* Aviso persistente quando em Modo Demonstração */}
        {isDemo && (
          <div
            role="status"
            className="bg-[#EEF2EC] dark:bg-[#1A2417] border-b border-[#C8D4C2] dark:border-[#2C3B28] px-4 sm:px-6 py-2 text-xs text-[#23331E] dark:text-[#CBE3C0] flex items-center justify-center gap-2 text-center"
          >
            <Info
              className="h-3.5 w-3.5 shrink-0 text-[#3F5A36] dark:text-[#86C976]"
              aria-hidden="true"
            />
            <span className="font-medium">{t.demoBanner}</span>
          </div>
        )}

        {/* Top bar com controles compactos de Idioma e Tema */}
        <header className="sticky top-0 z-20 h-14 bg-white/95 dark:bg-[#141A13]/95 backdrop-blur-xs border-b border-[#E2E5DF] dark:border-[#273125] px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <span className="lg:hidden font-bold text-[#23331E] dark:text-[#DCE8D6] tracking-tight whitespace-nowrap">
              FinPlan
            </span>
            <span
              className="lg:hidden text-[#C8CEC5] dark:text-[#3E4B3B]"
              aria-hidden="true"
            >
              /
            </span>
            <h1 className="text-base font-semibold text-[#161B15] dark:text-[#EAF0E7] truncate">
              {t.nav[activeView]}
            </h1>
          </div>

          <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
            {/* Alternador PT | EN */}
            <div
              role="group"
              aria-label={lang === 'en' ? 'Language' : 'Idioma'}
              className="inline-flex p-0.5 rounded-lg bg-[#EAECE7] dark:bg-[#1E261C] border border-[#E2E5DF] dark:border-[#2E3A2B] text-[11px] font-semibold"
            >
              <button
                type="button"
                onClick={() => setLang('pt')}
                className={`px-2 py-1 rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                  lang === 'pt'
                    ? 'bg-white dark:bg-[#2F402B] text-[#161B15] dark:text-[#EAF0E7] shadow-xs'
                    : 'text-[#5A6357] dark:text-[#9BA896]'
                }`}
              >
                PT
              </button>
              <button
                type="button"
                onClick={() => setLang('en')}
                className={`px-2 py-1 rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                  lang === 'en'
                    ? 'bg-white dark:bg-[#2F402B] text-[#161B15] dark:text-[#EAF0E7] shadow-xs'
                    : 'text-[#5A6357] dark:text-[#9BA896]'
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
              className="h-8 w-8 inline-flex items-center justify-center rounded-lg bg-[#F6F7F5] dark:bg-[#1E261C] border border-[#E2E5DF] dark:border-[#2E3A2B] text-[#5A6357] dark:text-[#CFE4C8] hover:text-[#161B15] dark:hover:text-white cursor-pointer"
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
                className="inline-flex items-center gap-1.5 text-xs font-medium text-[#5A6357] dark:text-[#9BA896] hover:text-[#161B15] dark:hover:text-[#EAF0E7] cursor-pointer whitespace-nowrap pl-1"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">{t.signOut}</span>
              </button>
            )}
          </div>
        </header>

        {/* Conteúdo */}
        <main className="flex-1 w-full max-w-[1220px] mx-auto px-4 sm:px-6 lg:px-8 py-6">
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
                    className="h-28 bg-white dark:bg-[#171E16] border border-[#E2E5DF] dark:border-[#2A3528] rounded-xl animate-pulse"
                  />
                ))}
              </div>
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                <div className="lg:col-span-5 h-72 bg-white dark:bg-[#171E16] border border-[#E2E5DF] dark:border-[#2A3528] rounded-xl animate-pulse" />
                <div className="lg:col-span-7 h-72 bg-white dark:bg-[#171E16] border border-[#E2E5DF] dark:border-[#2A3528] rounded-xl animate-pulse" />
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
                  summary={periodSummary}
                  cashFlowSeries={cashFlowSeries}
                  categoryExpenses={periodCategoryExpenses}
                  hasBenefitAccount={hasBenefitAccount}
                  onInspectCategory={(categoryId) => {
                    setFilters({
                      ...EMPTY_FILTERS,
                      monthKey: granularity === 'year' ? 'ALL' : selectedMonth,
                      type: 'expense',
                      categoryId,
                    });
                    setActiveView('lancamentos');
                  }}
                  onOpenBenefitLedger={() => {
                    const benefitId = accounts.find(
                      (a) => !a.archived_at && a.type === 'benefit'
                    )?.id;
                    setFilters({
                      ...EMPTY_FILTERS,
                      monthKey: granularity === 'year' ? 'ALL' : selectedMonth,
                      accountId: benefitId ?? 'ALL',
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

              {activeView === 'mais' && (
                <MaisView
                  lang={lang}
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

      {/* Botão flutuante sempre alcançável: + Nova Transação */}
      <button
        type="button"
        onClick={() =>
          openNewTransaction({
            type: 'expense',
          })
        }
        aria-label={t.newTransaction}
        className="fixed right-4 bottom-20 lg:right-8 lg:bottom-8 z-40 inline-flex items-center gap-2 h-12 px-4 sm:px-5 rounded-full bg-[#3F5A36] hover:bg-[#31472A] text-white text-sm font-medium shadow-lg transition-transform active:scale-95 cursor-pointer whitespace-nowrap"
      >
        <Plus className="h-5 w-5" />
        <span>{t.newTransaction}</span>
      </button>

      {/* Toast com Desfazer */}
      {toast && (
        <div
          role="status"
          className="fixed left-4 right-4 sm:left-1/2 sm:right-auto sm:-translate-x-1/2 bottom-36 lg:bottom-8 z-50 bg-[#161B15] dark:bg-[#2A3926] border border-transparent dark:border-[#496342] text-white text-xs font-medium px-4 py-3 rounded-xl shadow-lg flex items-center justify-between gap-4 sm:min-w-[280px]"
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
