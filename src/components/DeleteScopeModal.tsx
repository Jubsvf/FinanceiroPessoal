import { useState } from 'react';
import { X } from 'lucide-react';
import { Language } from '../i18n/translations';
import { SeriesEditScope, Transaction } from '../types/finance';
import { formatCentsBRL } from '../utils/money';

interface DeleteScopeModalProps {
  lang: Language;
  transaction: Transaction | null;
  onCancel: () => void;
  onConfirm: (scope: SeriesEditScope) => void;
}

export function DeleteScopeModal({
  lang,
  transaction,
  onCancel,
  onConfirm,
}: DeleteScopeModalProps) {
  const isEn = lang === 'en';
  const [scope, setScope] = useState<SeriesEditScope>('single');

  if (!transaction) return null;

  const isInstallment = Boolean(transaction.installment_group_id);
  const isRecurrence = Boolean(transaction.recurrence_id);
  const isSeries = isInstallment || isRecurrence;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="delete-modal-title"
    >
      <div
        className="fixed inset-0 bg-black/50 backdrop-blur-[1px]"
        onClick={onCancel}
        aria-hidden="true"
      />

      <div className="relative z-10 w-full max-w-md bg-[#FAF6EE] dark:bg-[#16171B] border border-[#DFD6C5] dark:border-[#282A33] rounded-2xl shadow-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[#DFD6C5] dark:border-[#282A33] flex items-center justify-between gap-3">
          <h2
            id="delete-modal-title"
            className="text-base font-semibold text-[#1F211B] dark:text-[#F1F2F4]"
          >
            {isEn ? 'Confirm deletion' : 'Confirmar exclusão'}
          </h2>
          <button
            type="button"
            onClick={onCancel}
            aria-label={isEn ? 'Close' : 'Fechar'}
            className="p-1 text-[#625F53] dark:text-[#A1A5B0] hover:text-[#1F211B] dark:hover:text-white rounded-lg cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="px-5 py-4 space-y-4 text-sm">
          <p className="text-[#625F53] dark:text-[#A1A5B0]">
            {isEn ? 'Delete ' : 'Deseja excluir '}
            <span className="font-semibold text-[#1F211B] dark:text-[#F1F2F4]">
              {transaction.description}
            </span>{' '}
            ({formatCentsBRL(transaction.amount_cents)})?
          </p>

          {isSeries && (
            <div className="bg-[#EFE9DC] dark:bg-[#111216] border border-[#DFD6C5] dark:border-[#323540] rounded-xl p-3.5 space-y-2.5 text-xs text-[#1F211B] dark:text-[#F1F2F4]">
              <p className="font-medium">
                {isInstallment
                  ? isEn
                    ? `Installment ${transaction.installment_number}/${transaction.installment_total}`
                    : `Parcela ${transaction.installment_number}/${transaction.installment_total}`
                  : isEn
                    ? 'Monthly recurring transaction'
                    : 'Lançamento recorrente mensal'}
              </p>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="radio"
                  name="del-scope"
                  checked={scope === 'single'}
                  onChange={() => setScope('single')}
                />
                <span>{isEn ? 'Delete only this one' : 'Excluir só esta'}</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="radio"
                  name="del-scope"
                  checked={scope === 'future'}
                  onChange={() => setScope('future')}
                />
                <span>
                  {isEn
                    ? 'Delete this and future entries'
                    : 'Excluir esta e as futuras'}
                  {isRecurrence
                    ? isEn
                      ? ' (and pause monthly rule)'
                      : ' (e pausar a regra mensal)'
                    : ''}
                </span>
              </label>
            </div>
          )}

          <p className="text-[11px] text-[#625F53] dark:text-[#A1A5B0]">
            {isEn
              ? 'You will have a few seconds to undo right after confirming.'
              : 'Você terá alguns segundos para desfazer logo após confirmar.'}
          </p>
        </div>

        <div className="px-5 py-3.5 border-t border-[#DFD6C5] dark:border-[#282A33] bg-[#F3EDE2] dark:bg-[#131418] flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onCancel}
            className="h-9 px-4 text-xs font-medium text-[#625F53] dark:text-[#A1A5B0] hover:text-[#1F211B] dark:hover:text-white rounded-lg cursor-pointer"
          >
            {isEn ? 'Cancel' : 'Cancelar'}
          </button>
          <button
            type="button"
            onClick={() => onConfirm(isSeries ? scope : 'single')}
            className="h-9 px-4 text-xs font-medium text-white bg-[#B91C1C] hover:bg-red-800 rounded-lg cursor-pointer"
          >
            {isEn ? 'Delete' : 'Excluir'}
          </button>
        </div>
      </div>
    </div>
  );
}
