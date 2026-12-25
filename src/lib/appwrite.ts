import { Account, Client, Realtime, TablesDB } from 'appwrite';

const endpoint = (import.meta.env.VITE_APPWRITE_ENDPOINT as string | undefined)?.trim() ||
  'https://cloud.appwrite.io/v1';
const projectId = (import.meta.env.VITE_APPWRITE_PROJECT_ID as string | undefined)?.trim() || '';

export const appwriteConfig = {
  endpoint,
  projectId,
  databaseId:
    (import.meta.env.VITE_APPWRITE_DATABASE_ID as string | undefined)?.trim() || 'minhascontas',
  tables: {
    categories:
      (import.meta.env.VITE_APPWRITE_CATEGORIES_TABLE_ID as string | undefined)?.trim() ||
      'categories',
    expenses:
      (import.meta.env.VITE_APPWRITE_EXPENSES_TABLE_ID as string | undefined)?.trim() ||
      'expenses',
    recurringExpenses:
      (import.meta.env.VITE_APPWRITE_RECURRING_TABLE_ID as string | undefined)?.trim() ||
      'recurring_expenses',
  },
} as const;

export const isAppwriteConfigured = Boolean(appwriteConfig.endpoint && appwriteConfig.projectId);

let clientInstance: Client | null = null;
let accountInstance: Account | null = null;
let tablesDBInstance: TablesDB | null = null;
let realtimeInstance: Realtime | null = null;

function getClient(): Client {
  if (!isAppwriteConfigured) {
    throw new Error(
      'Appwrite não configurado. Defina VITE_APPWRITE_PROJECT_ID nas variáveis de ambiente.',
    );
  }
  if (!clientInstance) {
    clientInstance = new Client()
      .setEndpoint(appwriteConfig.endpoint)
      .setProject(appwriteConfig.projectId);
  }
  return clientInstance;
}

export function getAppwriteAccount(): Account {
  if (!accountInstance) {
    accountInstance = new Account(getClient());
  }
  return accountInstance;
}

export function getAppwriteTablesDB(): TablesDB {
  if (!tablesDBInstance) {
    tablesDBInstance = new TablesDB(getClient());
  }
  return tablesDBInstance;
}

export function getAppwriteRealtime(): Realtime {
  if (!realtimeInstance) {
    realtimeInstance = new Realtime(getClient());
  }
  return realtimeInstance;
}
