import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Cloud,
  CloudOff,
  LogOut,
  RefreshCw,
  X,
} from 'lucide-react';
import {
  formatAppwriteError,
  signInWithEmail,
  signOut,
  signUpWithEmail,
  type AuthUser,
} from '@/data/appwrite';
import { isAppwriteConfigured } from '@/lib/appwrite';

export type SyncState = 'idle' | 'syncing' | 'synced' | 'offline' | 'error';

interface AccountModalProps {
  open: boolean;
  user: AuthUser | null;
  syncState: SyncState;
  syncError: string | null;
  pendingCount: number;
  lastSyncedAt: string | null;
  onClose: () => void;
  onAuthChange: (user: AuthUser | null) => void;
  onSyncNow: () => Promise<void>;
}

function formatLastSynced(iso: string | null): string {
  if (!iso) return 'Ainda não sincronizado';
  return new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(iso));
}

export function AccountModal({
  open,
  user,
  syncState,
  syncError,
  pendingCount,
  lastSyncedAt,
  onClose,
  onAuthChange,
  onSyncNow,
}: AccountModalProps) {
  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setErrorMessage(null);
    setPassword('');

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        onClose();
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (submitting) return;
    setErrorMessage(null);
    setSubmitting(true);

    try {
      const authenticated =
        mode === 'login'
          ? await signInWithEmail(email, password)
          : await signUpWithEmail(name, email, password);
      onAuthChange(authenticated);
      setPassword('');
    } catch (err) {
      setErrorMessage(formatAppwriteError(err));
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSignOut() {
    setSubmitting(true);
    setErrorMessage(null);
    try {
      await signOut();
      onAuthChange(null);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 backdrop-blur-xs sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-t-3xl border border-zinc-200 bg-white p-5 shadow-2xl dark:border-line-dark dark:bg-surface-dark sm:rounded-3xl sm:p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-blue-500/15 text-blue-600 dark:text-blue-400">
              <Cloud className="h-4 w-4" />
            </span>
            <div>
              <h2 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
                Sincronização na nuvem
              </h2>
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                Appwrite · Offline-first
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar"
            className="flex h-8 w-8 items-center justify-center rounded-full text-zinc-500 transition hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-elevated-dark"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {!isAppwriteConfigured ? (
          <div className="space-y-3 rounded-2xl border border-zinc-200 bg-zinc-50 p-4 text-xs text-zinc-600 dark:border-line-dark dark:bg-canvas-dark dark:text-zinc-300">
            <div className="flex items-center gap-2 font-semibold text-zinc-900 dark:text-zinc-100">
              <CloudOff className="h-4 w-4 text-zinc-400" />
              Appwrite ainda não configurado
            </div>
            <p>
              O app já está pronto para sincronizar com o Appwrite Cloud. Para ativar, adicione as
              variáveis de ambiente no Netlify (ou no arquivo <code className="font-mono">.env</code>{' '}
              local):
            </p>
            <pre className="overflow-x-auto rounded-xl bg-zinc-900 p-3 font-mono text-[11px] text-zinc-200 dark:bg-rail-dark">
{`VITE_APPWRITE_ENDPOINT=https://cloud.appwrite.io/v1
VITE_APPWRITE_PROJECT_ID=seu_project_id`}
            </pre>
            <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
              Enquanto isso, todos os seus gastos continuam salvos com segurança no IndexedDB deste
              dispositivo.
            </p>
          </div>
        ) : user ? (
          <div className="space-y-4">
            <div className="rounded-2xl border border-zinc-200 bg-zinc-50 p-4 dark:border-line-dark dark:bg-canvas-dark">
              <p className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">{user.name}</p>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">{user.email}</p>

              <div className="mt-3 flex items-center justify-between border-t border-zinc-200/80 pt-3 text-xs dark:border-line-dark">
                <span className="inline-flex items-center gap-1.5 text-zinc-600 dark:text-zinc-300">
                  {syncState === 'syncing' ? (
                    <>
                      <RefreshCw className="h-3.5 w-3.5 animate-spin text-blue-500" />
                      Sincronizando...
                    </>
                  ) : syncState === 'offline' ? (
                    <>
                      <CloudOff className="h-3.5 w-3.5 text-amber-500" />
                      Offline ({pendingCount} pendentes)
                    </>
                  ) : syncState === 'error' ? (
                    <>
                      <CloudOff className="h-3.5 w-3.5 text-rose-500" />
                      Erro na sincronização
                    </>
                  ) : pendingCount > 0 ? (
                    <>
                      <Cloud className="h-3.5 w-3.5 text-blue-500" />
                      {pendingCount} {pendingCount === 1 ? 'alteração pendente' : 'alterações pendentes'}
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="h-3.5 w-3.5 text-blue-500" />
                      Tudo sincronizado
                    </>
                  )}
                </span>
                <span className="tabular-nums text-[11px] text-zinc-400">
                  {formatLastSynced(lastSyncedAt)}
                </span>
              </div>
            </div>

            {syncError && (
              <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-600 dark:text-rose-400">
                {syncError}
              </div>
            )}

            <div className="safe-bottom flex gap-2">
              <button
                type="button"
                onClick={() => void onSyncNow()}
                disabled={syncState === 'syncing' || submitting}
                className="flex h-11 flex-1 items-center justify-center gap-2 rounded-2xl bg-blue-600 text-sm font-semibold text-white transition hover:bg-blue-500 active:scale-[0.99] disabled:opacity-50"
              >
                <RefreshCw
                  className={`h-4 w-4 ${syncState === 'syncing' ? 'animate-spin' : ''}`}
                />
                Sincronizar agora
              </button>

              <button
                type="button"
                onClick={() => void handleSignOut()}
                disabled={submitting}
                className="flex h-11 items-center justify-center gap-1.5 rounded-2xl border border-zinc-200 bg-zinc-50 px-4 text-sm font-medium text-zinc-700 transition hover:bg-zinc-100 active:scale-95 dark:border-line-dark dark:bg-canvas-dark dark:text-zinc-300 dark:hover:bg-elevated-dark"
              >
                <LogOut className="h-4 w-4" />
                Sair
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-zinc-200/60 p-1 dark:bg-canvas-dark">
              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setErrorMessage(null);
                }}
                className={`rounded-lg py-1.5 text-xs font-medium transition ${
                  mode === 'login'
                    ? 'bg-white text-zinc-900 shadow-xs dark:bg-selected-dark dark:text-zinc-100'
                    : 'text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-200'
                }`}
              >
                Entrar
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('signup');
                  setErrorMessage(null);
                }}
                className={`rounded-lg py-1.5 text-xs font-medium transition ${
                  mode === 'signup'
                    ? 'bg-white text-zinc-900 shadow-xs dark:bg-selected-dark dark:text-zinc-100'
                    : 'text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-200'
                }`}
              >
                Criar conta
              </button>
            </div>

            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              {mode === 'login'
                ? 'Entre para sincronizar seus gastos entre celular e computador. Seus dados locais serão mantidos.'
                : 'Crie sua conta para salvar e sincronizar seus gastos na nuvem automaticamente.'}
            </p>

            {mode === 'signup' && (
              <div>
                <label
                  htmlFor="auth-name"
                  className="mb-1.5 block text-xs font-medium text-zinc-500 dark:text-zinc-400"
                >
                  Nome
                </label>
                <input
                  id="auth-name"
                  type="text"
                  autoComplete="name"
                  placeholder="Seu nome"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3.5 py-2.5 text-sm text-zinc-950 outline-none transition focus:border-blue-500 dark:border-line-dark dark:bg-canvas-dark dark:text-zinc-100"
                />
              </div>
            )}

            <div>
              <label
                htmlFor="auth-email"
                className="mb-1.5 block text-xs font-medium text-zinc-500 dark:text-zinc-400"
              >
                E-mail
              </label>
              <input
                id="auth-email"
                type="email"
                required
                autoComplete="email"
                placeholder="voce@exemplo.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3.5 py-2.5 text-sm text-zinc-950 outline-none transition focus:border-blue-500 dark:border-line-dark dark:bg-canvas-dark dark:text-zinc-100"
              />
            </div>

            <div>
              <label
                htmlFor="auth-password"
                className="mb-1.5 block text-xs font-medium text-zinc-500 dark:text-zinc-400"
              >
                Senha
              </label>
              <input
                id="auth-password"
                type="password"
                required
                minLength={8}
                autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                placeholder="Mínimo 8 caracteres"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3.5 py-2.5 text-sm text-zinc-950 outline-none transition focus:border-blue-500 dark:border-line-dark dark:bg-canvas-dark dark:text-zinc-100"
              />
            </div>

            {errorMessage && (
              <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-600 dark:text-rose-400">
                {errorMessage}
              </div>
            )}

            <div className="safe-bottom pt-1">
              <button
                type="submit"
                disabled={submitting || !email.trim() || password.length < 8}
                className="h-12 w-full rounded-2xl bg-blue-600 text-sm font-semibold text-white transition hover:bg-blue-500 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-40"
              >
                {submitting
                  ? 'Conectando...'
                  : mode === 'login'
                    ? 'Entrar e sincronizar'
                    : 'Criar conta e sincronizar'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
