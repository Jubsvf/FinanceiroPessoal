/**
 * Utilitários financeiros baseados exclusivamente em centavos inteiros.
 * Nenhum cálculo monetário usa ponto flutuante.
 */

const brlFormatter = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const brlCompactFormatter = new Intl.NumberFormat('pt-BR', {
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
});

/**
 * Formata um inteiro em centavos para R$ 1.250,50 (apenas na exibição).
 */
export function formatCentsBRL(cents: number): string {
  const safe = Number.isFinite(cents) ? Math.round(cents) : 0;
  return brlFormatter.format(safe / 100);
}

/**
 * Formata centavos para eixo de gráfico curto (ex.: R$ 2,5 mil).
 */
export function formatCentsCompact(cents: number): string {
  const safe = Number.isFinite(cents) ? Math.round(cents) : 0;
  const abs = Math.abs(safe);
  const sign = safe < 0 ? '-' : '';

  if (abs >= 100_000_000) {
    const tenths = Math.round(abs / 10_000_000);
    return `${sign}R$ ${Math.floor(tenths / 10)},${tenths % 10} mi`;
  }
  if (abs >= 100_000) {
    const tenths = Math.round(abs / 10_000);
    return `${sign}R$ ${Math.floor(tenths / 10)},${tenths % 10} mil`;
  }
  return `${sign}R$ ${brlCompactFormatter.format(Math.round(abs / 100))}`;
}

/**
 * Converte centavos em string editável para input pt-BR (ex.: 125050 -> "1250,50").
 */
export function centsToInputString(cents: number): string {
  const safe = Math.max(0, Math.round(cents));
  const reais = Math.floor(safe / 100);
  const frac = String(safe % 100).padStart(2, '0');
  return `${reais},${frac}`;
}

/**
 * Converte string digitada no padrão brasileiro (ou decimal) para centavos inteiros.
 * Exemplos:
 *  - "1.250,50" -> 125050
 *  - "R$ 100,00" -> 10000
 *  - "100" -> 10000
 *  - "33,3" -> 3330
 *  - "1250.50" -> 125050
 * Retorna null se inválido ou negativo.
 */
export function parseBRLToCents(raw: string): number | null {
  if (!raw) return null;
  let cleaned = raw.trim();
  if (!cleaned) return null;

  if (cleaned.includes('-') || cleaned.includes('−')) {
    return null;
  }

  cleaned = cleaned.replace(/[^\d.,]/g, '');
  if (!cleaned) return null;

  const lastComma = cleaned.lastIndexOf(',');
  const lastDot = cleaned.lastIndexOf('.');

  let integerPart = '';
  let decimalPart = '';

  if (lastComma > -1 && lastDot > -1) {
    if (lastComma > lastDot) {
      // Formato BR: 1.250,50
      integerPart = cleaned.slice(0, lastComma).replace(/\./g, '').replace(/,/g, '');
      decimalPart = cleaned.slice(lastComma + 1).replace(/[^\d]/g, '');
    } else {
      // Formato US: 1,250.50
      integerPart = cleaned.slice(0, lastDot).replace(/,/g, '').replace(/\./g, '');
      decimalPart = cleaned.slice(lastDot + 1).replace(/[^\d]/g, '');
    }
  } else if (lastComma > -1) {
    const after = cleaned.slice(lastComma + 1);
    integerPart = cleaned.slice(0, lastComma).replace(/[^\d]/g, '');
    decimalPart = after.replace(/[^\d]/g, '');
  } else if (lastDot > -1) {
    const parts = cleaned.split('.');
    if (parts.length > 2) {
      // 1.000.000 -> tudo milhar
      integerPart = parts.join('').replace(/[^\d]/g, '');
      decimalPart = '00';
    } else {
      const after = parts[1] ?? '';
      if (after.length === 3 && parts[0].length <= 3) {
        // Ex.: "1.250" -> assume milhar brasileiro
        integerPart = parts.join('').replace(/[^\d]/g, '');
        decimalPart = '00';
      } else {
        integerPart = parts[0].replace(/[^\d]/g, '');
        decimalPart = after.replace(/[^\d]/g, '');
      }
    }
  } else {
    integerPart = cleaned.replace(/[^\d]/g, '');
    decimalPart = '00';
  }

  if (!integerPart && !decimalPart) return null;

  const reais = integerPart ? Number.parseInt(integerPart, 10) : 0;
  const paddedDec = (decimalPart + '00').slice(0, 2);
  const frac = Number.parseInt(paddedDec, 10);

  if (!Number.isSafeInteger(reais) || !Number.isSafeInteger(frac)) {
    return null;
  }

  const total = reais * 100 + frac;
  if (!Number.isSafeInteger(total) || total < 0) {
    return null;
  }
  return total;
}

/**
 * Divide um total em centavos em N parcelas mensais exatas.
 * A diferença de arredondamento (resto) é aplicada na ÚLTIMA parcela.
 * Exemplo: splitInstallmentsCents(10000, 3) => [3333, 3333, 3334] (soma = 10000 exato).
 */
export function splitInstallmentsCents(
  totalCents: number,
  installments: number
): number[] {
  const safeTotal = Math.round(totalCents);
  const safeCount = Math.floor(installments);
  if (safeTotal <= 0 || safeCount < 2) {
    return [Math.max(0, safeTotal)];
  }
  const base = Math.floor(safeTotal / safeCount);
  const remainder = safeTotal - base * safeCount;

  const result: number[] = [];
  for (let i = 0; i < safeCount; i += 1) {
    result.push(i === safeCount - 1 ? base + remainder : base);
  }
  return result;
}

/**
 * Converte centavos para texto numérico decimal com vírgula para CSV brasileiro.
 * Ex.: 125050 -> "1250,50"
 */
export function centsToBrazilianCsvNumber(cents: number): string {
  const safe = Math.round(cents);
  const sign = safe < 0 ? '-' : '';
  const abs = Math.abs(safe);
  const reais = Math.floor(abs / 100);
  const frac = String(abs % 100).padStart(2, '0');
  return `${sign}${reais},${frac}`;
}
