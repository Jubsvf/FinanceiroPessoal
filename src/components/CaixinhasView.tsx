import { FormEvent, useMemo, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Calendar,
  Pencil,
  PiggyBank,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { ACCOUNT_TYPE_LABELS_I18N, Language, UI_TEXT } from '../i18n/translations';
import { AccountBalanceInfo } from '../services/financeMath';
import { Account, Transaction } from '../types/finance';
import { formatISODateBR, todayISO } from '../utils/dates';
import { extractErrorMessage } from '../utils/errors';
import { formatPercentage, MOSS_PALETTE_OPTIONS } from '../utils/labels';
import {
  centsToInputString,
  formatCentsBRL,
  parseBRLToCents,
} from '../utils/money';
import { ColorPalettePicker } from './ColorPalettePicker';

interface CaixinhasViewProps {
  lang: Language;
  accounts: Account[];
  transactions: Transaction[];
  balances: Map<string, AccountBalanceInfo>;
  onCreateCaixinha: (input: {
    name: string;
    initial_balance_cents: number;
    goal_amount_cents: number | null;
    target_date: string | null;
    color: string;
  }) => Promise<void>;
  onUpdateCaixinha: (
    id: string,
    patch: {
      name: string;
      goal_amount_cents: number | null;
      target_date: string | null;
      color: string;
    }
  ) => Promise<void>;
  onDeleteCaixinha: (payload: {
    goal: Account;
    balanceCents: number;
    refundToAccountId: string | null;
    hasTransactions: boolean;
  }) => Promise<void>;
  onDeposit: (goalAccountId: string) => void;
  onWithdraw: (goalAccountId: string) => void;
}

function monthsRemainingUntil(deadlineISO: string): number {
  const today = new Date(`${todayISO()}T12:00:00`);
  const target = new Date(`${deadlineISO}T12:00:00`);
  const diffDays = Math.ceil(
    (target.getTime() - today.getTime()) / (1000 * 60 * 60 * 24)
  );
  if (diffDays <= 0) return 0;
  return Math.max(1, Math.ceil(diffDays / 30));
}

export function CaixinhasView({
  lang,
  accounts,
  transactions,
  balances,
  onCreateCaixinha,
  onUpdateCaixinha,
  onDeleteCaixinha,
  onDeposit,
  onWithdraw,
}: CaixinhasViewProps) {
  const t = UI_TEXT[lang].goals;
  const isEn = lang === 'en';
  const accountTypeLabels = ACCOUNT_TYPE_LABELS_I18N[lang];

  const [showForm, setShowForm] = useState(false);
  const [editingGoal, setEditingGoal] = useState<Account | null>(null);
  const [name, setName] = useState('');
  const [initialInput, setInitialInput] = useState('');
  const [goalInput, setGoalInput] = useState('');
  const [targetDate, setTargetDate] = useState('');
  const [color, setColor] = useState(MOSS_PALETTE_OPTIONS[0]);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Modal de exclusão com devolução automática de saldo
  const [deletingGoal, setDeletingGoal] = useState<Account | null>(null);
  const [refundAccountId, setRefundAccountId] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [deleteErr, setDeleteErr] = useState<string | null>(null);

  const goals = useMemo(
    () => accounts.filter((a) => !a.archived_at && a.type === 'savings_goal'),
    [accounts]
  );

  const refundCandidates = useMemo(
    () =>
      accounts.filter(
        (a) =>
          !a.archived_at &&
          a.type !== 'savings_goal' &&
          a.type !== 'credit_card'
      ),
    [accounts]
  );

  const totalSavedCents = goals.reduce(
    (sum, g) => sum + (balances.get(g.id)?.realizedBalanceCents ?? 0),
    0
  );

  const totalGoalTargetCents = goals.reduce(
    (sum, g) => sum + (g.goal_amount_cents ?? 0),
    0
  );

  const openCreateForm = () => {
    setEditingGoal(null);
    setName('');
    setInitialInput('');
    setGoalInput('');
    setTargetDate('');
    setColor(MOSS_PALETTE_OPTIONS[0]);
    setErrorMsg(null);
    setShowForm(true);
  };

  const openEditForm = (goal: Account) => {
    setEditingGoal(goal);
    setName(goal.name);
    setInitialInput('');
    setGoalInput(
      goal.goal_amount_cents ? centsToInputString(goal.goal_amount_cents) : ''
    );
    setTargetDate(goal.target_date ?? '');
    setColor(goal.color);
    setErrorMsg(null);
    setShowForm(true);
  };

  const openDeleteModal = (goal: Account) => {
    setDeletingGoal(goal);
    setDeleteErr(null);
    const defaultAcc =
      refundCandidates.find((a) => a.type === 'checking')?.id ??
      refundCandidates[0]?.id ??
      '';
    setRefundAccountId(defaultAcc);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (!name.trim()) {
      setErrorMsg(isEn ? 'Give this goal a name.' : 'Dê um nome para a caixinha.');
      return;
    }

    const goalCents = goalInput.trim() ? parseBRLToCents(goalInput) : null;
    if (goalInput.trim() && (!goalCents || goalCents <= 0)) {
      setErrorMsg(
        isEn ? 'Target must be greater than zero.' : 'Meta precisa ser maior que zero.'
      );
      return;
    }

    if (editingGoal) {
      setSaving(true);
      try {
        await onUpdateCaixinha(editingGoal.id, {
          name: name.trim(),
          goal_amount_cents: goalCents,
          target_date: targetDate || null,
          color,
        });
        setEditingGoal(null);
        setShowForm(false);
      } catch (err) {
        setErrorMsg(
          extractErrorMessage(
            err,
            isEn ? 'Could not update goal.' : 'Erro ao atualizar caixinha.',
            lang
          )
        );
      } finally {
        setSaving(false);
      }
      return;
    }

    const initCents = initialInput.trim() ? parseBRLToCents(initialInput) : 0;
    if (initCents === null) {
      setErrorMsg(isEn ? 'Invalid initial balance.' : 'Saldo inicial inválido.');
      return;
    }

    setSaving(true);
    try {
      await onCreateCaixinha({
        name: name.trim(),
        initial_balance_cents: initCents,
        goal_amount_cents: goalCents,
        target_date: targetDate || null,
        color,
      });
      setName('');
      setInitialInput('');
      setGoalInput('');
      setTargetDate('');
      setShowForm(false);
    } catch (err) {
      setErrorMsg(
        extractErrorMessage(
          err,
          isEn ? 'Could not create goal.' : 'Erro ao criar caixinha.',
          lang
        )
      );
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deletingGoal) return;
    const balanceCents = balances.get(deletingGoal.id)?.realizedBalanceCents ?? 0;
    const hasTransactions = transactions.some(
      (tx) =>
        tx.account_id === deletingGoal.id ||
        tx.destination_account_id === deletingGoal.id
    );

    if (balanceCents > 0 && !refundAccountId) {
      setDeleteErr(
        isEn
          ? 'Select an account to return the balance to.'
          : 'Selecione a conta para devolver o saldo.'
      );
      return;
    }

    setDeleting(true);
    setDeleteErr(null);
    try {
      await onDeleteCaixinha({
        goal: deletingGoal,
        balanceCents,
        refundToAccountId: balanceCents > 0 ? refundAccountId : null,
        hasTransactions,
      });
      setDeletingGoal(null);
    } catch (err) {
      setDeleteErr(
        extractErrorMessage(
          err,
          isEn ? 'Could not delete goal.' : 'Erro ao excluir caixinha.',
          lang
        )
      );
    } finally {
      setDeleting(false);
    }
  };

  const inputCls =
    'w-full h-10 px-3 text-sm bg-[#EFE9DC] dark:bg-[#111216] border border-[#DFD6C5] dark:border-[#323540] rounded-xl text-[#1F211B] dark:text-[#F1F2F4] focus:bg-[#FAF6EE] dark:focus:bg-[#16171B] focus:border-[#3F5A36] dark:focus:border-[#60A5FA] focus:outline-none';

  const deletingBalanceCents = deletingGoal
    ? (balances.get(deletingGoal.id)?.realizedBalanceCents ?? 0)
    : 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs text-[#625F53] dark:text-[#A1A5B0]">
            {t.totalSaved}
          </p>
          <p className="mt-1 font-mono text-2xl font-semibold text-[#23331E] dark:text-[#F1F2F4] tabular-nums">
            {formatCentsBRL(totalSavedCents)}
          </p>
          {totalGoalTargetCents > 0 && (
            <p className="text-xs text-[#625F53] dark:text-[#A1A5B0] mt-0.5 tabular-nums">
              {t.totalTarget} {formatCentsBRL(totalGoalTargetCents)}
            </p>
          )}
        </div>

        <button
          type="button"
          onClick={() => (showForm ? setShowForm(false) : openCreateForm())}
          className="inline-flex items-center gap-1.5 h-10 px-4 text-xs font-medium text-white bg-[#3F5A36] hover:bg-[#31472A] dark:bg-[#2563EB] dark:hover:bg-[#1D4ED8] rounded-xl cursor-pointer whitespace-nowrap"
        >
          <Plus className="h-4 w-4" />
          {showForm ? t.close : t.newGoal}
        </button>
      </div>

      {showForm && (
        <form
          onSubmit={handleSubmit}
          className="bg-[#FAF6EE] dark:bg-[#16171B] border border-[#DFD6C5] dark:border-[#282A33] rounded-xl p-5 space-y-4"
        >
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-[#1F211B] dark:text-[#F1F2F4]">
              {editingGoal ? t.editTitle : t.createTitle}
            </h3>
            <button
              type="button"
              onClick={() => {
                setShowForm(false);
                setEditingGoal(null);
              }}
              aria-label={t.close}
              className="p-1 text-[#625F53] dark:text-[#A1A5B0] hover:text-[#1F211B] dark:hover:text-white rounded-lg cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div
            className={`grid grid-cols-1 gap-3 ${
              editingGoal ? 'sm:grid-cols-3' : 'sm:grid-cols-4'
            }`}
          >
            <div className="space-y-1">
              <label
                htmlFor="goal-name"
                className="block text-xs font-medium text-[#1F211B] dark:text-[#F1F2F4]"
              >
                {t.name}
              </label>
              <input
                id="goal-name"
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={t.namePlaceholder}
                className={inputCls}
              />
            </div>

            {!editingGoal && (
              <div className="space-y-1">
                <label
                  htmlFor="goal-init"
                  className="block text-xs font-medium text-[#1F211B] dark:text-[#F1F2F4]"
                >
                  {t.saved}
                </label>
                <input
                  id="goal-init"
                  type="text"
                  inputMode="decimal"
                  value={initialInput}
                  onChange={(e) => setInitialInput(e.target.value)}
                  placeholder="0,00"
                  className={`${inputCls} font-mono`}
                />
              </div>
            )}

            <div className="space-y-1">
              <label
                htmlFor="goal-target"
                className="block text-xs font-medium text-[#1F211B] dark:text-[#F1F2F4]"
              >
                {t.target}
              </label>
              <input
                id="goal-target"
                type="text"
                inputMode="decimal"
                value={goalInput}
                onChange={(e) => setGoalInput(e.target.value)}
                placeholder="10.000,00"
                className={`${inputCls} font-mono`}
              />
            </div>

            <div className="space-y-1">
              <label
                htmlFor="goal-deadline"
                className="block text-xs font-medium text-[#1F211B] dark:text-[#F1F2F4]"
              >
                {t.deadline}
              </label>
              <input
                id="goal-deadline"
                type="date"
                value={targetDate}
                onChange={(e) => setTargetDate(e.target.value)}
                className={`${inputCls} font-mono`}
              />
            </div>
          </div>

          <ColorPalettePicker lang={lang} value={color} onChange={setColor} />

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => {
                setShowForm(false);
                setEditingGoal(null);
              }}
              className="h-9 px-3.5 text-xs font-medium text-[#625F53] dark:text-[#A1A5B0] hover:text-[#1F211B] dark:hover:text-white cursor-pointer"
            >
              {t.close}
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
                : editingGoal
                  ? t.saveBtn
                  : t.createBtn}
            </button>
          </div>

          {errorMsg && (
            <p role="alert" className="text-xs text-[#B91C1C] dark:text-[#F87171]">
              {errorMsg}
            </p>
          )}
        </form>
      )}

      {goals.length === 0 ? (
        <div className="bg-[#FAF6EE] dark:bg-[#16171B] border border-[#DFD6C5] dark:border-[#282A33] rounded-xl p-10 text-center">
          <PiggyBank className="h-8 w-8 text-[#9E9583] dark:text-[#787D8A] mx-auto mb-2.5" />
          <p className="text-sm font-medium text-[#1F211B] dark:text-[#F1F2F4]">
            {t.emptyTitle}
          </p>
          <p className="text-xs text-[#625F53] dark:text-[#A1A5B0] mt-1">
            {t.emptySub}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {goals.map((goal) => {
            const bal = balances.get(goal.id)?.realizedBalanceCents ?? 0;
            const target = goal.goal_amount_cents;
            const pct =
              target && target > 0 ? Math.min(100, (bal / target) * 100) : null;
            const missing = target && target > bal ? target - bal : 0;
            const monthsLeft = goal.target_date
              ? monthsRemainingUntil(goal.target_date)
              : null;
            const perMonthCents =
              missing > 0 && monthsLeft && monthsLeft > 0
                ? Math.ceil(missing / monthsLeft)
                : null;

            const movements = transactions
              .filter(
                (m) =>
                  m.account_id === goal.id ||
                  m.destination_account_id === goal.id
              )
              .slice(0, 4);

            return (
              <article
                key={goal.id}
                className="bg-[#FAF6EE] dark:bg-[#16171B] border border-[#DFD6C5] dark:border-[#282A33] rounded-xl p-5 flex flex-col justify-between gap-4"
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span
                          className="h-3 w-3 rounded-xs shrink-0"
                          style={{ backgroundColor: goal.color }}
                          aria-hidden="true"
                        />
                        <h3 className="text-base font-semibold text-[#1F211B] dark:text-[#F1F2F4] truncate">
                          {goal.name}
                        </h3>
                      </div>
                      <p className="mt-2 font-mono text-2xl font-semibold text-[#1F211B] dark:text-[#F1F2F4] tabular-nums">
                        {formatCentsBRL(bal)}
                      </p>
                      {goal.target_date && (
                        <p className="mt-1 inline-flex items-center gap-1.5 text-xs text-[#625F53] dark:text-[#A1A5B0] tabular-nums">
                          <Calendar className="h-3.5 w-3.5 shrink-0" />
                          <span>
                            {t.dueLabel} {formatISODateBR(goal.target_date)}
                          </span>
                          {monthsLeft === 0 && missing > 0 && (
                            <span className="text-[#B45309] dark:text-[#FBBF24] font-medium">
                              · {t.overdueLabel}
                            </span>
                          )}
                        </p>
                      )}
                    </div>

                    <div className="flex flex-col items-end gap-1.5 shrink-0">
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => onDeposit(goal.id)}
                          className="inline-flex items-center gap-1 h-8 px-2.5 text-xs font-medium text-[#23331E] dark:text-[#E5E7EB] bg-[#E8EDE2] dark:bg-[#22252E] hover:bg-[#DBE3D2] dark:hover:bg-[#2F3340] rounded-lg cursor-pointer"
                        >
                          <ArrowDownLeft className="h-3.5 w-3.5" />
                          {t.deposit}
                        </button>
                        <button
                          type="button"
                          onClick={() => onWithdraw(goal.id)}
                          className="inline-flex items-center gap-1 h-8 px-2.5 text-xs font-medium text-[#625F53] dark:text-[#A1A5B0] bg-[#EFE9DC] dark:bg-[#111216] hover:bg-[#E4DCCB] dark:hover:bg-[#262933] rounded-lg cursor-pointer"
                        >
                          <ArrowUpRight className="h-3.5 w-3.5" />
                          {t.withdraw}
                        </button>
                      </div>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openEditForm(goal)}
                          aria-label={`${t.edit} ${goal.name}`}
                          className="p-1.5 text-[#625F53] dark:text-[#A1A5B0] hover:text-[#3F5A36] dark:hover:text-[#93C5FD] rounded-lg cursor-pointer"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => openDeleteModal(goal)}
                          aria-label={`${t.delete} ${goal.name}`}
                          className="p-1.5 text-[#625F53] dark:text-[#A1A5B0] hover:text-[#B91C1C] dark:hover:text-[#F87171] rounded-lg cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>

                  {target && pct !== null && (
                    <div className="mt-4">
                      <div className="h-2 w-full bg-[#E8E0D1] dark:bg-[#282A33] rounded-full overflow-hidden">
                        <div
                          className="h-full rounded-full transition-all duration-300"
                          style={{
                            width: `${pct}%`,
                            backgroundColor: goal.color,
                          }}
                        />
                      </div>
                      <p className="mt-1.5 text-xs text-[#625F53] dark:text-[#A1A5B0] tabular-nums">
                        {formatPercentage(pct, 1)} {t.ofGoal}{' '}
                        {formatCentsBRL(target)}
                        {missing > 0 ? (
                          <>
                            {' '}
                            · {t.remaining} {formatCentsBRL(missing)}
                            {perMonthCents
                              ? ` (~${formatCentsBRL(perMonthCents)} ${t.perMonthHint})`
                              : ''}
                          </>
                        ) : (
                          <> · {t.reached}</>
                        )}
                      </p>
                    </div>
                  )}
                </div>

                {/* Movimentações recentes */}
                <div className="pt-3 border-t border-[#E8E0D1] dark:border-[#252730]">
                  <p className="text-[11px] font-medium text-[#625F53] dark:text-[#A1A5B0] mb-2">
                    {t.recentMoves}
                  </p>
                  {movements.length === 0 ? (
                    <p className="text-xs text-[#8A8474] dark:text-[#7B808E]">
                      {t.noMoves}
                    </p>
                  ) : (
                    <ul className="space-y-1.5">
                      {movements.map((m) => {
                        const incoming =
                          m.destination_account_id === goal.id ||
                          m.type === 'income';
                        return (
                          <li
                            key={m.id}
                            className="flex items-center justify-between gap-2 text-xs tabular-nums"
                          >
                            <span className="text-[#625F53] dark:text-[#A1A5B0] truncate">
                              <span className="font-mono text-[11px]">
                                {formatISODateBR(m.transaction_date)}
                              </span>{' '}
                              · {m.description}
                            </span>
                            <span
                              className={`font-mono font-medium shrink-0 ${
                                incoming
                                  ? 'text-[#2E6F40] dark:text-[#6EE792]'
                                  : 'text-[#B91C1C] dark:text-[#F87171]'
                              }`}
                            >
                              {incoming ? '+' : '-'}
                              {formatCentsBRL(m.amount_cents)}
                            </span>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Modal confirmar exclusão com devolução automática de saldo */}
      {deletingGoal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="del-goal-title"
        >
          <div
            className="fixed inset-0 bg-black/50 backdrop-blur-[1px]"
            onClick={() => setDeletingGoal(null)}
            aria-hidden="true"
          />
          <div className="relative z-10 w-full max-w-md bg-[#FAF6EE] dark:bg-[#16171B] border border-[#DFD6C5] dark:border-[#282A33] rounded-2xl shadow-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-[#DFD6C5] dark:border-[#282A33] flex items-center justify-between gap-3">
              <h2
                id="del-goal-title"
                className="text-base font-semibold text-[#1F211B] dark:text-[#F1F2F4]"
              >
                {t.deleteTitle}
              </h2>
              <button
                type="button"
                onClick={() => setDeletingGoal(null)}
                aria-label={t.close}
                className="p-1 text-[#625F53] dark:text-[#A1A5B0] hover:text-[#1F211B] dark:hover:text-white rounded-lg cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="px-5 py-4 space-y-3.5 text-xs">
              <p className="text-[#625F53] dark:text-[#A1A5B0] leading-relaxed">
                <span className="font-semibold text-[#1F211B] dark:text-[#F1F2F4]">
                  {deletingGoal.name}
                </span>
                {deletingBalanceCents > 0 ? (
                  <>
                    {' '}
                    ({formatCentsBRL(deletingBalanceCents)}). {t.deleteRefundHint}
                  </>
                ) : (
                  <> — {t.deleteConfirmEmpty}</>
                )}
              </p>

              {deletingBalanceCents > 0 && (
                <div className="space-y-1">
                  <label
                    htmlFor="refund-acc"
                    className="block font-medium text-[#1F211B] dark:text-[#F1F2F4]"
                  >
                    {t.refundAccount}
                  </label>
                  <select
                    id="refund-acc"
                    value={refundAccountId}
                    onChange={(e) => setRefundAccountId(e.target.value)}
                    className={inputCls}
                  >
                    {refundCandidates.map((acc) => (
                      <option key={acc.id} value={acc.id}>
                        {acc.name} ({accountTypeLabels[acc.type]})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {deleteErr && (
                <p role="alert" className="text-[#B91C1C] dark:text-[#F87171]">
                  {deleteErr}
                </p>
              )}
            </div>

            <div className="px-5 py-3.5 border-t border-[#DFD6C5] dark:border-[#282A33] bg-[#F3EDE2] dark:bg-[#131418] flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeletingGoal(null)}
                className="h-9 px-4 text-xs font-medium text-[#625F53] dark:text-[#A1A5B0] hover:text-[#1F211B] dark:hover:text-white cursor-pointer"
              >
                {UI_TEXT[lang].more.cancel}
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={() => void handleConfirmDelete()}
                className="h-9 px-4 text-xs font-medium text-white bg-[#B91C1C] hover:bg-red-800 disabled:opacity-50 rounded-lg cursor-pointer"
              >
                {deleting
                  ? isEn
                    ? 'Removing...'
                    : 'Removendo...'
                  : t.deleteConfirmBtn}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
