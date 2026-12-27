import { FormEvent, useMemo, useState } from 'react';
import { ArrowDownLeft, ArrowUpRight, PiggyBank, Plus } from 'lucide-react';
import { Language, UI_TEXT } from '../i18n/translations';
import { AccountBalanceInfo } from '../services/financeMath';
import { Account, Transaction } from '../types/finance';
import { formatISODateBR } from '../utils/dates';
import { extractErrorMessage } from '../utils/errors';
import { formatPercentage, MOSS_PALETTE_OPTIONS } from '../utils/labels';
import { formatCentsBRL, parseBRLToCents } from '../utils/money';

interface CaixinhasViewProps {
  lang: Language;
  accounts: Account[];
  transactions: Transaction[];
  balances: Map<string, AccountBalanceInfo>;
  onCreateCaixinha: (input: {
    name: string;
    initial_balance_cents: number;
    goal_amount_cents: number | null;
    color: string;
  }) => Promise<void>;
  onDeposit: (goalAccountId: string) => void;
  onWithdraw: (goalAccountId: string) => void;
}

export function CaixinhasView({
  lang,
  accounts,
  transactions,
  balances,
  onCreateCaixinha,
  onDeposit,
  onWithdraw,
}: CaixinhasViewProps) {
  const t = UI_TEXT[lang].goals;
  const isEn = lang === 'en';
  const [showForm, setShowForm] = useState(false);
  const [name, setName] = useState('');
  const [initialInput, setInitialInput] = useState('');
  const [goalInput, setGoalInput] = useState('');
  const [color, setColor] = useState(MOSS_PALETTE_OPTIONS[0]);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const goals = useMemo(
    () => accounts.filter((a) => !a.archived_at && a.type === 'savings_goal'),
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

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (!name.trim()) {
      setErrorMsg(isEn ? 'Give this goal a name.' : 'Dê um nome para a caixinha.');
      return;
    }

    const initCents = initialInput.trim() ? parseBRLToCents(initialInput) : 0;
    if (initCents === null) {
      setErrorMsg(isEn ? 'Invalid initial balance.' : 'Saldo inicial inválido.');
      return;
    }

    const goalCents = goalInput.trim() ? parseBRLToCents(goalInput) : null;
    if (goalInput.trim() && (!goalCents || goalCents <= 0)) {
      setErrorMsg(
        isEn ? 'Target must be greater than zero.' : 'Meta precisa ser maior que zero.'
      );
      return;
    }

    setSaving(true);
    try {
      await onCreateCaixinha({
        name: name.trim(),
        initial_balance_cents: initCents,
        goal_amount_cents: goalCents,
        color,
      });
      setName('');
      setInitialInput('');
      setGoalInput('');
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

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs text-[#5A6357] dark:text-[#9BA896]">
            {t.totalSaved}
          </p>
          <p className="mt-1 font-mono text-2xl font-semibold text-[#23331E] dark:text-[#DCE8D6] tabular-nums">
            {formatCentsBRL(totalSavedCents)}
          </p>
          {totalGoalTargetCents > 0 && (
            <p className="text-xs text-[#5A6357] dark:text-[#9BA896] mt-0.5 tabular-nums">
              {t.totalTarget} {formatCentsBRL(totalGoalTargetCents)}
            </p>
          )}
        </div>

        <button
          type="button"
          onClick={() => setShowForm((v) => !v)}
          className="inline-flex items-center gap-1.5 h-10 px-4 text-xs font-medium text-white bg-[#3F5A36] hover:bg-[#31472A] rounded-xl cursor-pointer whitespace-nowrap"
        >
          <Plus className="h-4 w-4" />
          {showForm ? t.close : t.newGoal}
        </button>
      </div>

      {showForm && (
        <form
          onSubmit={handleSubmit}
          className="bg-white dark:bg-[#171E16] border border-[#E2E5DF] dark:border-[#2A3528] rounded-xl p-5 space-y-4"
        >
          <h3 className="text-sm font-semibold text-[#161B15] dark:text-[#EAF0E7]">
            {t.createTitle}
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="space-y-1">
              <label
                htmlFor="goal-name"
                className="block text-xs font-medium text-[#161B15] dark:text-[#EAF0E7]"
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
                className="w-full h-10 px-3 text-sm bg-[#F6F7F5] dark:bg-[#111710] border border-[#E2E5DF] dark:border-[#2F3B2D] rounded-xl text-[#161B15] dark:text-[#EAF0E7] focus:bg-white dark:focus:bg-[#171E16] focus:border-[#3F5A36] dark:focus:border-[#6EA861] focus:outline-none"
              />
            </div>
            <div className="space-y-1">
              <label
                htmlFor="goal-init"
                className="block text-xs font-medium text-[#161B15] dark:text-[#EAF0E7]"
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
                className="w-full h-10 px-3 text-sm font-mono bg-[#F6F7F5] dark:bg-[#111710] border border-[#E2E5DF] dark:border-[#2F3B2D] rounded-xl text-[#161B15] dark:text-[#EAF0E7] focus:bg-white dark:focus:bg-[#171E16] focus:border-[#3F5A36] dark:focus:border-[#6EA861] focus:outline-none"
              />
            </div>
            <div className="space-y-1">
              <label
                htmlFor="goal-target"
                className="block text-xs font-medium text-[#161B15] dark:text-[#EAF0E7]"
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
                className="w-full h-10 px-3 text-sm font-mono bg-[#F6F7F5] dark:bg-[#111710] border border-[#E2E5DF] dark:border-[#2F3B2D] rounded-xl text-[#161B15] dark:text-[#EAF0E7] focus:bg-white dark:focus:bg-[#171E16] focus:border-[#3F5A36] dark:focus:border-[#6EA861] focus:outline-none"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <span className="text-xs text-[#5A6357] dark:text-[#9BA896]">
                {UI_TEXT[lang].more.color}
              </span>
              {MOSS_PALETTE_OPTIONS.slice(0, 6).map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setColor(c)}
                  aria-label={`${isEn ? 'Select color' : 'Selecionar cor'} ${c}`}
                  className={`h-6 w-6 rounded-full cursor-pointer ${
                    color === c
                      ? 'ring-2 ring-offset-2 ring-[#3F5A36] dark:ring-offset-[#171E16]'
                      : ''
                  }`}
                  style={{ backgroundColor: c }}
                />
              ))}
            </div>

            <button
              type="submit"
              disabled={saving}
              className="h-9 px-4 text-xs font-medium text-white bg-[#3F5A36] hover:bg-[#31472A] rounded-lg cursor-pointer"
            >
              {saving ? (isEn ? 'Creating...' : 'Criando...') : t.createBtn}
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
        <div className="bg-white dark:bg-[#171E16] border border-[#E2E5DF] dark:border-[#2A3528] rounded-xl p-10 text-center">
          <PiggyBank className="h-8 w-8 text-[#9CA698] dark:text-[#5F6E5B] mx-auto mb-2.5" />
          <p className="text-sm font-medium text-[#161B15] dark:text-[#EAF0E7]">
            {t.emptyTitle}
          </p>
          <p className="text-xs text-[#5A6357] dark:text-[#9BA896] mt-1">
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
                className="bg-white dark:bg-[#171E16] border border-[#E2E5DF] dark:border-[#2A3528] rounded-xl p-5 flex flex-col justify-between gap-4"
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <span
                          className="h-2.5 w-2.5 rounded-xs shrink-0"
                          style={{ backgroundColor: goal.color }}
                          aria-hidden="true"
                        />
                        <h3 className="text-base font-semibold text-[#161B15] dark:text-[#EAF0E7]">
                          {goal.name}
                        </h3>
                      </div>
                      <p className="mt-2 font-mono text-2xl font-semibold text-[#161B15] dark:text-[#EAF0E7] tabular-nums">
                        {formatCentsBRL(bal)}
                      </p>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => onDeposit(goal.id)}
                        className="inline-flex items-center gap-1 h-8 px-2.5 text-xs font-medium text-[#23331E] dark:text-[#D5E6CE] bg-[#EEF2EC] dark:bg-[#22301E] hover:bg-[#E1E8DD] dark:hover:bg-[#2D3E28] rounded-lg cursor-pointer"
                      >
                        <ArrowDownLeft className="h-3.5 w-3.5" />
                        {t.deposit}
                      </button>
                      <button
                        type="button"
                        onClick={() => onWithdraw(goal.id)}
                        className="inline-flex items-center gap-1 h-8 px-2.5 text-xs font-medium text-[#5A6357] dark:text-[#9BA896] bg-[#F6F7F5] dark:bg-[#111710] hover:bg-[#E9ECE7] dark:hover:bg-[#232D21] rounded-lg cursor-pointer"
                      >
                        <ArrowUpRight className="h-3.5 w-3.5" />
                        {t.withdraw}
                      </button>
                    </div>
                  </div>

                  {target && pct !== null && (
                    <div className="mt-4">
                      <div className="h-2 w-full bg-[#EEF0EC] dark:bg-[#273125] rounded-full overflow-hidden">
                        <div
                          className="h-full rounded-full transition-all duration-300"
                          style={{
                            width: `${pct}%`,
                            backgroundColor: goal.color,
                          }}
                        />
                      </div>
                      <p className="mt-1.5 text-xs text-[#5A6357] dark:text-[#9BA896] tabular-nums">
                        {formatPercentage(pct, 1)} {t.ofGoal}{' '}
                        {formatCentsBRL(target)}
                        {missing > 0 ? (
                          <>
                            {' '}
                            · {t.remaining} {formatCentsBRL(missing)}
                          </>
                        ) : (
                          <> · {t.reached}</>
                        )}
                      </p>
                    </div>
                  )}
                </div>

                {/* Movimentações recentes */}
                <div className="pt-3 border-t border-[#EEF0EC] dark:border-[#242E22]">
                  <p className="text-[11px] font-medium text-[#5A6357] dark:text-[#9BA896] mb-2">
                    {t.recentMoves}
                  </p>
                  {movements.length === 0 ? (
                    <p className="text-xs text-[#8A9386] dark:text-[#6B7767]">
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
                            <span className="text-[#5A6357] dark:text-[#9BA896] truncate">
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
    </div>
  );
}
