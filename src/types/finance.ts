export type AccountType =
  | 'checking'
  | 'benefit'
  | 'cash'
  | 'savings_goal'
  | 'credit_card';

export type CategoryKind = 'income' | 'expense';

export type TransactionType = 'income' | 'expense' | 'transfer';

export type TransactionStatus = 'pending' | 'paid';

export type PaymentMethod =
  | 'pix'
  | 'credit'
  | 'debit'
  | 'cash'
  | 'benefit'
  | 'transfer'
  | 'other';

export type AppView =
  | 'resumo'
  | 'lancamentos'
  | 'caixinhas'
  | 'desejos'
  | 'contas'
  | 'categorias'
  | 'recorrencias'
  | 'backup'
  | 'conta';

export type MoreSection =
  | 'contas'
  | 'categorias'
  | 'recorrencias'
  | 'backup'
  | 'conta';

export type SeriesEditScope = 'single' | 'future';

export interface Account {
  id: string;
  user_id?: string;
  name: string;
  type: AccountType;
  initial_balance_cents: number;
  goal_amount_cents: number | null;
  target_date?: string | null;
  color: string;
  archived_at: string | null;
  created_at: string;
  updated_at: string;
}

export type WishlistStatus = 'saved' | 'bought' | 'gave_up';

export interface WishlistItem {
  id: string;
  user_id?: string;
  name: string;
  url: string | null;
  price_cents: number;
  saved_date: string; // YYYY-MM-DD
  status: WishlistStatus;
  notes: string | null;
  linked_transaction_id: string | null;
  resolved_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface WishlistDraft {
  name: string;
  url: string | null;
  price_cents: number;
  saved_date: string;
  notes: string | null;
}

export interface Category {
  id: string;
  user_id?: string;
  name: string;
  kind: CategoryKind;
  color: string;
  icon: string;
  archived_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface RecurrenceRule {
  id: string;
  user_id?: string;
  type: TransactionType;
  description: string;
  amount_cents: number;
  day_of_month: number; // 1..31
  start_date: string; // YYYY-MM-DD
  end_date: string | null; // YYYY-MM-DD
  max_occurrences: number | null;
  competence_offset_months: number; // 0 = mesmo mês, 1 = mês seguinte
  category_id: string | null;
  account_id: string;
  destination_account_id: string | null;
  payment_method: PaymentMethod;
  notes: string | null;
  active: boolean;
  created_at: string;
  updated_at: string;
}

export interface Transaction {
  id: string;
  user_id?: string;
  type: TransactionType;
  description: string;
  amount_cents: number; // Sempre inteiro > 0
  transaction_date: string; // YYYY-MM-DD (data real em que o dinheiro caiu/saiu)
  competence_month: string; // YYYY-MM (mês que o lançamento financia)
  due_date: string | null; // YYYY-MM-DD
  paid_at: string | null; // YYYY-MM-DD
  status: TransactionStatus;
  category_id: string | null;
  account_id: string;
  destination_account_id: string | null;
  payment_method: PaymentMethod;
  notes: string | null;
  installment_group_id: string | null;
  installment_number: number | null;
  installment_total: number | null;
  recurrence_id: string | null;
  created_at: string;
  updated_at: string;
}

export interface TransactionDraft {
  type: TransactionType;
  description: string;
  amount_cents: number;
  transaction_date: string;
  competence_month: string;
  due_date: string | null;
  paid_at: string | null;
  status: TransactionStatus;
  category_id: string | null;
  account_id: string;
  destination_account_id: string | null;
  payment_method: PaymentMethod;
  notes: string | null;
}

export interface InstallmentConfig {
  enabled: boolean;
  total_installments: number; // >= 2
}

export interface RecurrenceConfig {
  enabled: boolean;
  day_of_month: number;
  end_date: string | null;
  max_occurrences: number | null;
  competence_offset_months: number;
}

export interface FilterState {
  monthKey: string; // 'YYYY-MM' ou 'ALL'
  type: 'ALL' | TransactionType;
  categoryId: string; // 'ALL' ou uuid
  accountId: string; // 'ALL' ou uuid
  status: 'ALL' | TransactionStatus;
  searchQuery: string;
}

export interface FinPlanBackupPayload {
  version: 1;
  exported_at: string;
  source: 'finplan';
  accounts: Account[];
  categories: Category[];
  recurrence_rules: RecurrenceRule[];
  transactions: Transaction[];
}

export interface BackupImportPreview {
  format: 'json' | 'csv';
  accountsToAdd: Account[];
  categoriesToAdd: Category[];
  recurrencesToAdd: RecurrenceRule[];
  transactionsToAdd: Transaction[];
  skippedCount: number;
  warnings: string[];
}

export interface MonthlySummary {
  monthKey: string;
  // Dinheiro (exclui benefit e transfers)
  cashIncomePaidCents: number;
  cashIncomePendingCents: number;
  cashExpensePaidCents: number;
  cashExpensePendingCents: number;
  // Vale-alimentação (sempre separado!)
  benefitIncomeCents: number;
  benefitIncomePaidCents: number;
  benefitIncomePendingCents: number;
  benefitExpensePaidCents: number;
  benefitExpensePendingCents: number;
  // Caixinhas (transferências líquidas para savings_goal no mês)
  savedToGoalsCents: number;
  withdrawnFromGoalsCents: number;
  netSavedToGoalsCents: number;
  // Sobra livre prevista em dinheiro
  freeSurplusPlannedCents: number;
  // Saldo realizado em dinheiro (acumulado até o fim do mês, só pagos)
  realizedCashBalanceCents: number;
  // Saldo realizado em vale-alimentação (acumulado, só pagos)
  realizedBenefitBalanceCents: number;
  // Saldo previsto em vale-alimentação (acumulado, pagos + pendentes)
  projectedBenefitBalanceCents: number;
  // Total acumulado em caixinhas (pago)
  totalGoalsBalanceCents: number;
}
