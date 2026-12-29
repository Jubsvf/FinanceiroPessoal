import { FormEvent, useState } from 'react';
import { Lock } from 'lucide-react';
import { Language } from '../i18n/translations';
import { supabase } from '../services/supabaseClient';

type AuthMode = 'signin' | 'signup' | 'reset';

interface AuthScreenProps {
  lang?: Language;
}

export function AuthScreen({ lang = 'pt' }: AuthScreenProps) {
  const isEn = lang === 'en';
  const [mode, setMode] = useState<AuthMode>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [resending, setResending] = useState(false);
  const [needsEmailConfirm, setNeedsEmailConfirm] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const translateAuthError = (message: string): string => {
    const lower = message.toLowerCase();
    if (lower.includes('invalid login credentials')) {
      return isEn
        ? 'Invalid email or password.'
        : 'E-mail ou senha incorretos.';
    }
    if (lower.includes('email not confirmed')) {
      return isEn
        ? 'Your email has not been confirmed yet. Open the link sent to your inbox (or spam) before signing in.'
        : 'Seu e-mail ainda não foi confirmado. Abra o link enviado para a sua caixa de entrada (ou spam) antes de entrar.';
    }
    if (lower.includes('user already registered')) {
      return isEn
        ? 'This email is already registered. Try signing in or resetting your password.'
        : 'Este e-mail já está cadastrado. Tente entrar ou recuperar sua senha.';
    }
    if (lower.includes('rate limit') || lower.includes('too many requests')) {
      return isEn
        ? 'Too many attempts. Please wait a few minutes and try again.'
        : 'Muitas tentativas em pouco tempo. Aguarde alguns minutos e tente novamente.';
    }
    return message;
  };

  const handleResendConfirmation = async () => {
    if (!supabase || !email.trim()) return;
    setResending(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const { error } = await supabase.auth.resend({
        type: 'signup',
        email: email.trim(),
        options: { emailRedirectTo: window.location.origin },
      });
      if (error) {
        setErrorMsg(translateAuthError(error.message));
      } else {
        setSuccessMsg(
          isEn
            ? 'New confirmation link sent! Check your inbox and spam folder.'
            : 'Novo link de confirmação enviado! Confira sua caixa de entrada e a pasta de spam.'
        );
        setNeedsEmailConfirm(false);
      }
    } finally {
      setResending(false);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!supabase) return;

    setErrorMsg(null);
    setSuccessMsg(null);
    setNeedsEmailConfirm(false);

    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      setErrorMsg(isEn ? 'Enter your email.' : 'Informe seu e-mail.');
      return;
    }

    if (mode !== 'reset' && password.length < 6) {
      setErrorMsg(
        isEn
          ? 'Password must be at least 6 characters.'
          : 'A senha precisa ter pelo menos 6 caracteres.'
      );
      return;
    }

    setLoading(true);
    try {
      if (mode === 'signin') {
        const { error } = await supabase.auth.signInWithPassword({
          email: trimmedEmail,
          password,
        });
        if (error) {
          if (error.message.toLowerCase().includes('email not confirmed')) {
            setNeedsEmailConfirm(true);
          }
          setErrorMsg(translateAuthError(error.message));
        }
      } else if (mode === 'signup') {
        const { data, error } = await supabase.auth.signUp({
          email: trimmedEmail,
          password,
          options: { emailRedirectTo: window.location.origin },
        });
        if (error) {
          setErrorMsg(translateAuthError(error.message));
        } else if (!data.session) {
          setNeedsEmailConfirm(true);
          setSuccessMsg(
            isEn
              ? 'Account created! Check your email (and spam) to confirm before signing in.'
              : 'Conta criada! Confira seu e-mail (e spam) para confirmar o cadastro antes de entrar.'
          );
          setMode('signin');
        }
      } else {
        const { error } = await supabase.auth.resetPasswordForEmail(
          trimmedEmail,
          { redirectTo: window.location.origin }
        );
        if (error) {
          setErrorMsg(translateAuthError(error.message));
        } else {
          setSuccessMsg(
            isEn
              ? 'We sent a password reset link to your email.'
              : 'Enviamos um link de recuperação para o seu e-mail.'
          );
        }
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-[#F3EDE2] dark:bg-[#0E0F12] px-4 py-10">
      <div className="w-full max-w-md bg-[#FAF6EE] dark:bg-[#16171B] border border-[#DFD6C5] dark:border-[#282A33] rounded-2xl p-7 sm:p-8 shadow-xs">
        <div className="mb-7">
          <div className="inline-flex items-center gap-2.5">
            <img
              src="/finplan-icon.jpg"
              alt="FinPlan"
              className="h-9 w-9 rounded-xl object-cover border border-[#DFD6C5] dark:border-[#2E313B]"
            />
            <p className="text-xl font-bold tracking-tight text-[#23331E] dark:text-[#F1F2F4]">
              FinPlan
            </p>
          </div>
          <h1 className="text-2xl font-semibold tracking-tight text-[#1F211B] dark:text-[#F1F2F4] mt-4">
            {mode === 'signin'
              ? isEn
                ? 'Sign in to your account'
                : 'Entrar na sua conta'
              : mode === 'signup'
                ? isEn
                  ? 'Create account'
                  : 'Criar conta'
                : isEn
                  ? 'Reset password'
                  : 'Recuperar senha'}
          </h1>
          <p className="text-sm text-[#625F53] dark:text-[#A1A5B0] mt-1.5">
            {mode === 'signin'
              ? isEn
                ? 'Your transactions stay isolated and password-protected.'
                : 'Seus lançamentos ficam isolados e protegidos por senha.'
              : mode === 'signup'
                ? isEn
                  ? 'Track salary, meal vouchers, goals, and installments.'
                  : 'Comece a acompanhar salário, vale, caixinhas e parcelas.'
                : isEn
                  ? 'Enter your email to receive a password reset link.'
                  : 'Informe o e-mail cadastrado para receber o link de redefinição.'}
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <label
              htmlFor="auth-email"
              className="block text-xs font-medium text-[#1F211B] dark:text-[#F1F2F4]"
            >
              {isEn ? 'Email' : 'E-mail'}
            </label>
            <input
              id="auth-email"
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder={isEn ? 'you@example.com' : 'voce@exemplo.com'}
              className="w-full h-11 px-3.5 text-sm bg-[#EFE9DC] dark:bg-[#111216] border border-[#DFD6C5] dark:border-[#323540] rounded-xl text-[#1F211B] dark:text-[#F1F2F4] placeholder:text-[#867F70] dark:placeholder:text-[#7B808E] focus:bg-[#FAF6EE] dark:focus:bg-[#16171B] focus:border-[#3F5A36] dark:focus:border-[#60A5FA] focus:outline-none"
            />
          </div>

          {mode !== 'reset' && (
            <div className="space-y-1.5">
              <label
                htmlFor="auth-password"
                className="block text-xs font-medium text-[#1F211B] dark:text-[#F1F2F4]"
              >
                {isEn ? 'Password' : 'Senha'}
              </label>
              <input
                id="auth-password"
                type="password"
                autoComplete={
                  mode === 'signin' ? 'current-password' : 'new-password'
                }
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={isEn ? 'At least 6 characters' : 'Mínimo de 6 caracteres'}
                className="w-full h-11 px-3.5 text-sm bg-[#EFE9DC] dark:bg-[#111216] border border-[#DFD6C5] dark:border-[#323540] rounded-xl text-[#1F211B] dark:text-[#F1F2F4] placeholder:text-[#867F70] dark:placeholder:text-[#7B808E] focus:bg-[#FAF6EE] dark:focus:bg-[#16171B] focus:border-[#3F5A36] dark:focus:border-[#60A5FA] focus:outline-none"
              />
            </div>
          )}

          {errorMsg && (
            <div
              role="alert"
              className="rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 px-3.5 py-2.5 text-xs text-red-800 dark:text-red-200 space-y-2"
            >
              <p>{errorMsg}</p>
              {needsEmailConfirm && (
                <button
                  type="button"
                  disabled={resending}
                  onClick={() => void handleResendConfirmation()}
                  className="font-semibold text-red-900 dark:text-red-100 underline underline-offset-4 disabled:opacity-60 cursor-pointer"
                >
                  {resending
                    ? isEn
                      ? 'Resending...'
                      : 'Reenviando...'
                    : isEn
                      ? 'Resend confirmation email'
                      : 'Reenviar e-mail de confirmação'}
                </button>
              )}
            </div>
          )}

          {successMsg && (
            <div
              role="status"
              className="rounded-xl bg-[#E8EDE2] dark:bg-[#22252E] border border-[#C3CEB8] dark:border-[#3B3F4D] px-3.5 py-2.5 text-xs text-[#23331E] dark:text-[#E5E7EB] space-y-2"
            >
              <p>{successMsg}</p>
              {needsEmailConfirm && (
                <button
                  type="button"
                  disabled={resending}
                  onClick={() => void handleResendConfirmation()}
                  className="font-semibold text-[#3F5A36] dark:text-[#93C5FD] underline underline-offset-4 disabled:opacity-60 cursor-pointer"
                >
                  {resending
                    ? isEn
                      ? 'Resending...'
                      : 'Reenviando...'
                    : isEn
                      ? "Didn't get it? Resend confirmation"
                      : 'Não recebeu? Reenviar confirmação'}
                </button>
              )}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full h-11 rounded-xl bg-[#3F5A36] hover:bg-[#31472A] dark:bg-[#2563EB] dark:hover:bg-[#1D4ED8] disabled:opacity-60 text-white text-sm font-medium transition-colors cursor-pointer"
          >
            {loading
              ? isEn
                ? 'Please wait...'
                : 'Aguarde...'
              : mode === 'signin'
                ? isEn
                  ? 'Sign in'
                  : 'Entrar'
                : mode === 'signup'
                  ? isEn
                    ? 'Create account'
                    : 'Criar conta'
                  : isEn
                    ? 'Send reset link'
                    : 'Enviar link'}
          </button>
        </form>

        <div className="mt-6 pt-5 border-t border-[#DFD6C5] dark:border-[#282A33] flex flex-wrap items-center justify-between gap-2 text-xs">
          {mode === 'signin' && (
            <>
              <button
                type="button"
                onClick={() => {
                  setMode('signup');
                  setErrorMsg(null);
                  setSuccessMsg(null);
                }}
                className="font-medium text-[#3F5A36] dark:text-[#93C5FD] hover:underline underline-offset-4 cursor-pointer"
              >
                {isEn ? 'Create an account' : 'Criar uma conta'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('reset');
                  setErrorMsg(null);
                  setSuccessMsg(null);
                }}
                className="text-[#625F53] dark:text-[#A1A5B0] hover:text-[#1F211B] dark:hover:text-[#F1F2F4] cursor-pointer"
              >
                {isEn ? 'Forgot password' : 'Esqueci minha senha'}
              </button>
            </>
          )}
          {mode !== 'signin' && (
            <button
              type="button"
              onClick={() => {
                setMode('signin');
                setErrorMsg(null);
                setSuccessMsg(null);
              }}
              className="font-medium text-[#3F5A36] dark:text-[#93C5FD] hover:underline underline-offset-4 cursor-pointer"
            >
              {isEn ? 'Back to sign in' : 'Voltar para entrar'}
            </button>
          )}
        </div>

        <p className="mt-5 flex items-center justify-center gap-1.5 text-[11px] text-[#625F53] dark:text-[#A1A5B0]">
          <Lock className="h-3 w-3 shrink-0" aria-hidden="true" />
          {isEn
            ? 'Protected by Supabase Auth with per-account isolation'
            : 'Acesso protegido por Supabase Auth e isolamento por conta'}
        </p>
      </div>
    </div>
  );
}
