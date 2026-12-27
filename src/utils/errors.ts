import type { Language } from '../i18n/translations';

interface SupabaseLikeError {
  code?: string;
  message?: string;
  details?: string | null;
  hint?: string | null;
  status?: number;
}

function asSupabaseError(err: unknown): SupabaseLikeError | null {
  if (!err || typeof err !== 'object') return null;
  const candidate = err as Record<string, unknown>;
  if (
    typeof candidate.message === 'string' ||
    typeof candidate.code === 'string' ||
    typeof candidate.details === 'string' ||
    typeof candidate.hint === 'string'
  ) {
    return {
      code: typeof candidate.code === 'string' ? candidate.code : undefined,
      message:
        typeof candidate.message === 'string' ? candidate.message : undefined,
      details:
        typeof candidate.details === 'string' ? candidate.details : undefined,
      hint: typeof candidate.hint === 'string' ? candidate.hint : undefined,
      status: typeof candidate.status === 'number' ? candidate.status : undefined,
    };
  }
  return null;
}

function translateKnownCode(
  code: string | undefined,
  lang: Language
): string | null {
  if (!code) return null;
  const isEn = lang === 'en';

  switch (code) {
    case '42501':
      return isEn
        ? 'Permission denied by database security policy (RLS).'
        : 'Permissão negada pelas regras de segurança (RLS) do Supabase.';
    case '42P01':
    case 'PGRST205':
      return isEn
        ? 'Database table not found. Run supabase/schema.sql in Supabase SQL Editor.'
        : 'Tabela não encontrada no banco. Execute o supabase/schema.sql no SQL Editor do Supabase.';
    case 'PGRST204':
    case '42703':
      return isEn
        ? 'Database schema is outdated (missing column). Re-run supabase/schema.sql in Supabase.'
        : 'Estrutura da tabela desatualizada (coluna ausente). Rode novamente o supabase/schema.sql no Supabase.';
    case '23503':
      return isEn
        ? 'Selected account, category, or recurrence was not found.'
        : 'A conta, categoria ou recorrência selecionada não existe mais no banco.';
    case '23505':
      return isEn
        ? 'A duplicate record already exists for this period.'
        : 'Já existe um registro igual para este período.';
    case '23514':
      return isEn
        ? 'One or more fields failed database validation.'
        : 'Um ou mais campos não passaram na validação do banco de dados.';
    case '22P02':
      return isEn
        ? 'Invalid field format (for example, date or ID).'
        : 'Formato inválido em algum campo (por exemplo, data ou identificador).';
    case 'PGRST301':
      return isEn
        ? 'Your session expired. Sign in again.'
        : 'Sua sessão expirou. Saia e entre novamente.';
    default:
      return null;
  }
}

/**
 * Extrai uma mensagem legível de qualquer erro — inclusive objetos planos
 * retornados pelo Supabase (PostgrestError), que não são `instanceof Error`.
 */
export function extractErrorMessage(
  err: unknown,
  fallback: string,
  lang: Language = 'pt'
): string {
  const isEn = lang === 'en';

  if (typeof err === 'string' && err.trim()) {
    return err.trim();
  }

  const parsed = asSupabaseError(err);
  if (parsed) {
    const rawMessage = parsed.message?.trim() ?? '';

    if (/failed to fetch|networkerror|load failed/i.test(rawMessage)) {
      return isEn
        ? 'Network error while connecting to Supabase. Check your internet connection.'
        : 'Erro de conexão com o Supabase. Verifique sua internet e tente novamente.';
    }

    if (/jwt expired|invalid jwt/i.test(rawMessage) || parsed.status === 401) {
      return isEn
        ? 'Your session expired. Sign in again.'
        : 'Sua sessão expirou. Saia e entre novamente.';
    }

    const friendly = translateKnownCode(parsed.code, lang);
    const detailParts = [
      rawMessage,
      parsed.details?.trim(),
      parsed.hint?.trim(),
    ].filter((part): part is string => Boolean(part));

    if (friendly) {
      const tech = [
        parsed.code ? `[${parsed.code}]` : '',
        rawMessage,
      ]
        .filter(Boolean)
        .join(' ');
      return tech ? `${friendly} (${tech})` : friendly;
    }

    if (detailParts.length > 0) {
      const prefix = parsed.code ? `[${parsed.code}] ` : '';
      return `${prefix}${detailParts.join(' — ')}`;
    }
  }

  if (err instanceof Error && err.message.trim()) {
    return err.message.trim();
  }

  return fallback;
}

export function toAppError(
  err: unknown,
  fallback: string,
  lang: Language = 'pt'
): Error {
  return new Error(extractErrorMessage(err, fallback, lang));
}
