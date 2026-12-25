import { AppwriteException, ID } from 'appwrite';
import { getAppwriteAccount, isAppwriteConfigured } from '@/lib/appwrite';

export interface AuthUser {
  id: string;
  email: string;
  name: string;
}

export function formatAppwriteError(error: unknown): string {
  if (error instanceof AppwriteException) {
    if (error.code === 401) {
      return 'E-mail ou senha inválidos.';
    }
    if (error.code === 409) {
      return 'Já existe uma conta cadastrada com este e-mail.';
    }
    if (error.code === 429) {
      return 'Muitas tentativas seguidas. Aguarde alguns instantes e tente novamente.';
    }
    if (error.code === 400) {
      if (error.message.toLowerCase().includes('password')) {
        return 'A senha deve ter pelo menos 8 caracteres.';
      }
      if (error.message.toLowerCase().includes('email')) {
        return 'Informe um endereço de e-mail válido.';
      }
    }
    if (error.code === 404) {
      return 'Banco ou tabela não encontrados no Appwrite. Rode o script de setup primeiro.';
    }
    return error.message || 'Erro ao comunicar com o Appwrite.';
  }

  if (error instanceof TypeError && error.message.toLowerCase().includes('fetch')) {
    return 'Sem conexão com a internet. Seus dados continuam salvos localmente.';
  }

  if (error instanceof Error) {
    return error.message;
  }

  return 'Não foi possível concluir a operação no Appwrite.';
}

export async function getCurrentUser(): Promise<AuthUser | null> {
  if (!isAppwriteConfigured) return null;

  try {
    const user = await getAppwriteAccount().get();
    return {
      id: user.$id,
      email: user.email,
      name: user.name || user.email.split('@')[0] || 'Usuário',
    };
  } catch {
    return null;
  }
}

export async function signInWithEmail(email: string, password: string): Promise<AuthUser> {
  const account = getAppwriteAccount();
  await account.createEmailPasswordSession({
    email: email.trim(),
    password,
  });
  const user = await account.get();
  return {
    id: user.$id,
    email: user.email,
    name: user.name || user.email.split('@')[0] || 'Usuário',
  };
}

export async function signUpWithEmail(
  name: string,
  email: string,
  password: string,
): Promise<AuthUser> {
  const account = getAppwriteAccount();
  const normalizedEmail = email.trim();
  const normalizedName = name.trim() || normalizedEmail.split('@')[0] || 'Usuário';

  await account.create({
    userId: ID.unique(),
    email: normalizedEmail,
    password,
    name: normalizedName,
  });

  await account.createEmailPasswordSession({
    email: normalizedEmail,
    password,
  });

  const user = await account.get();
  return {
    id: user.$id,
    email: user.email,
    name: user.name || normalizedName,
  };
}

export async function signOut(): Promise<void> {
  if (!isAppwriteConfigured) return;
  try {
    await getAppwriteAccount().deleteSession({ sessionId: 'current' });
  } catch {
    // Ignore if session already expired
  }
}
