import {
  AppwriteException,
  Channel,
  Permission,
  Query,
  Role,
  type Models,
  type RealtimeResponseEvent,
  type RealtimeSubscription,
} from 'appwrite';
import { db } from '@/data/indexeddb/db';
import {
  isExpensePaid,
  type Category,
  type CategoryIconName,
  type Expense,
  type RecurringExpense,
} from '@/domain/types';
import {
  appwriteConfig,
  getAppwriteRealtime,
  getAppwriteTablesDB,
  isAppwriteConfigured,
} from '@/lib/appwrite';

export interface SyncResult {
  pushed: number;
  pulled: number;
  syncedAt: string;
}

type CategoryRow = Models.Row & {
  name: string;
  color: string;
  icon: CategoryIconName;
  order: number;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
};

type RecurringExpenseRow = Models.Row & {
  amountCents: number;
  description: string;
  categoryId: string;
  dayOfMonth: number;
  startMonthKey: string;
  endMonthKey: string | null;
  totalInstallments: number | null;
  active: boolean;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
};

type ExpenseRow = Models.Row & {
  amountCents: number;
  description: string;
  categoryId: string;
  date: string;
  monthKey: string;
  isFixed: boolean;
  recurringId: string | null;
  installmentNumber: number | null;
  totalInstallments: number | null;
  paid?: boolean | null;
  paidAt?: string | null;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
};

function userPermissions(userId: string): string[] {
  return [
    Permission.read(Role.user(userId)),
    Permission.update(Role.user(userId)),
    Permission.delete(Role.user(userId)),
  ];
}

async function listAllRows<T extends Models.Row>(tableId: string): Promise<T[]> {
  const tablesDB = getAppwriteTablesDB();
  const rows: T[] = [];
  let cursor: string | null = null;

  while (true) {
    const queries = [Query.limit(100)];
    if (cursor) {
      queries.push(Query.cursorAfter(cursor));
    }

    const response = await tablesDB.listRows<T>({
      databaseId: appwriteConfig.databaseId,
      tableId,
      queries,
    });

    rows.push(...response.rows);
    if (response.rows.length < 100) {
      break;
    }
    cursor = response.rows[response.rows.length - 1].$id;
  }

  return rows;
}

function rowToCategory(row: CategoryRow): Category {
  return {
    id: row.$id,
    name: row.name,
    color: row.color,
    icon: row.icon,
    order: row.order,
    createdAt: row.createdAt || row.$createdAt,
    updatedAt: row.updatedAt || row.$updatedAt,
    deletedAt: row.deletedAt ?? null,
    syncStatus: 'synced',
  };
}

function rowToRecurring(row: RecurringExpenseRow): RecurringExpense {
  return {
    id: row.$id,
    amountCents: row.amountCents,
    description: row.description,
    categoryId: row.categoryId,
    dayOfMonth: row.dayOfMonth,
    startMonthKey: row.startMonthKey,
    endMonthKey: row.endMonthKey ?? null,
    totalInstallments: row.totalInstallments ?? null,
    active: row.active,
    createdAt: row.createdAt || row.$createdAt,
    updatedAt: row.updatedAt || row.$updatedAt,
    deletedAt: row.deletedAt ?? null,
    syncStatus: 'synced',
  };
}

function rowToExpense(row: ExpenseRow): Expense {
  const isFixed = Boolean(row.isFixed);
  return {
    id: row.$id,
    amountCents: row.amountCents,
    description: row.description,
    categoryId: row.categoryId,
    date: row.date,
    monthKey: row.monthKey,
    isFixed,
    recurringId: row.recurringId ?? null,
    installmentNumber: row.installmentNumber ?? null,
    totalInstallments: row.totalInstallments ?? null,
    paid: typeof row.paid === 'boolean' ? row.paid : !isFixed,
    paidAt: row.paidAt ?? null,
    createdAt: row.createdAt || row.$createdAt,
    updatedAt: row.updatedAt || row.$updatedAt,
    deletedAt: row.deletedAt ?? null,
    syncStatus: 'synced',
  };
}

/**
 * Prevents duplicate default categories when signing in on a second device that
 * has already seeded default categories locally with fresh random IDs.
 */
async function reconcileDuplicateLocalCategories(remoteCategories: Category[]): Promise<void> {
  const activeRemoteByName = new Map<string, Category>();
  for (const remote of remoteCategories) {
    if (remote.deletedAt === null) {
      activeRemoteByName.set(remote.name.trim().toLowerCase(), remote);
    }
  }
  if (activeRemoteByName.size === 0) return;

  await db.transaction('rw', db.categories, db.expenses, db.recurringExpenses, async () => {
    const localCategories = await db.categories.toArray();
    const idRemap = new Map<string, string>();

    for (const local of localCategories) {
      if (local.syncStatus === 'synced' || local.deletedAt !== null) continue;
      const remoteMatch = activeRemoteByName.get(local.name.trim().toLowerCase());
      if (remoteMatch && remoteMatch.id !== local.id) {
        idRemap.set(local.id, remoteMatch.id);
      }
    }

    if (idRemap.size === 0) return;

    const allExpenses = await db.expenses.toArray();
    const updatedExpenses: Expense[] = [];
    for (const exp of allExpenses) {
      const targetCatId = idRemap.get(exp.categoryId);
      if (targetCatId) {
        updatedExpenses.push({
          ...exp,
          categoryId: targetCatId,
          syncStatus: exp.syncStatus === 'synced' ? 'pending' : exp.syncStatus,
        });
      }
    }
    if (updatedExpenses.length > 0) {
      await db.expenses.bulkPut(updatedExpenses);
    }

    const allRecurring = await db.recurringExpenses.toArray();
    const updatedRecurring: RecurringExpense[] = [];
    for (const rec of allRecurring) {
      const targetCatId = idRemap.get(rec.categoryId);
      if (targetCatId) {
        updatedRecurring.push({
          ...rec,
          categoryId: targetCatId,
          syncStatus: rec.syncStatus === 'synced' ? 'pending' : rec.syncStatus,
        });
      }
    }
    if (updatedRecurring.length > 0) {
      await db.recurringExpenses.bulkPut(updatedRecurring);
    }

    await db.categories.bulkDelete(Array.from(idRemap.keys()));
  });
}

let activeSyncPromise: Promise<SyncResult> | null = null;
let queuedUserId: string | null = null;

async function runSync(userId: string): Promise<SyncResult> {
  if (!isAppwriteConfigured) {
    throw new Error('Appwrite não configurado.');
  }
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    throw new Error('Você está offline. Os dados serão sincronizados quando a conexão voltar.');
  }

  const tablesDB = getAppwriteTablesDB();
  const permissions = userPermissions(userId);
  let pulled = 0;
  let pushed = 0;

  // 1. Pull all remote tables
  const [remoteCatRows, remoteRecRows, remoteExpRows] = await Promise.all([
    listAllRows<CategoryRow>(appwriteConfig.tables.categories),
    listAllRows<RecurringExpenseRow>(appwriteConfig.tables.recurringExpenses),
    listAllRows<ExpenseRow>(appwriteConfig.tables.expenses),
  ]);

  const remoteCategories = remoteCatRows.map(rowToCategory);
  const remoteRecurring = remoteRecRows.map(rowToRecurring);
  const remoteExpenses = remoteExpRows.map(rowToExpense);

  // 2. Deduplicate seed categories before merging & pushing
  await reconcileDuplicateLocalCategories(remoteCategories);

  // 3. Merge remote -> local (Last-Write-Wins by updatedAt)
  await db.transaction('rw', db.categories, db.recurringExpenses, db.expenses, async () => {
    const localCats = new Map((await db.categories.toArray()).map((c) => [c.id, c]));
    const catsToPut: Category[] = [];
    for (const remote of remoteCategories) {
      const local = localCats.get(remote.id);
      if (!local || local.syncStatus === 'synced' || remote.updatedAt > local.updatedAt) {
        if (!local || local.updatedAt !== remote.updatedAt || local.syncStatus !== 'synced') {
          catsToPut.push(remote);
          pulled += 1;
        }
      }
    }
    if (catsToPut.length > 0) {
      await db.categories.bulkPut(catsToPut);
    }

    const localRecs = new Map((await db.recurringExpenses.toArray()).map((r) => [r.id, r]));
    const recsToPut: RecurringExpense[] = [];
    for (const remote of remoteRecurring) {
      const local = localRecs.get(remote.id);
      if (!local || local.syncStatus === 'synced' || remote.updatedAt > local.updatedAt) {
        if (!local || local.updatedAt !== remote.updatedAt || local.syncStatus !== 'synced') {
          recsToPut.push(remote);
          pulled += 1;
        }
      }
    }
    if (recsToPut.length > 0) {
      await db.recurringExpenses.bulkPut(recsToPut);
    }

    const localExps = new Map((await db.expenses.toArray()).map((e) => [e.id, e]));
    const expsToPut: Expense[] = [];
    for (const remote of remoteExpenses) {
      const local = localExps.get(remote.id);
      if (!local || local.syncStatus === 'synced' || remote.updatedAt > local.updatedAt) {
        if (!local || local.updatedAt !== remote.updatedAt || local.syncStatus !== 'synced') {
          expsToPut.push(remote);
          pulled += 1;
        }
      }
    }
    if (expsToPut.length > 0) {
      await db.expenses.bulkPut(expsToPut);
    }
  });

  // 4. Push local unsynced records -> Appwrite
  const [unsyncedCats, unsyncedRecs, unsyncedExps] = await Promise.all([
    db.categories.filter((c) => c.syncStatus !== 'synced').toArray(),
    db.recurringExpenses.filter((r) => r.syncStatus !== 'synced').toArray(),
    db.expenses.filter((e) => e.syncStatus !== 'synced').toArray(),
  ]);

  for (const cat of unsyncedCats) {
    await tablesDB.upsertRow({
      databaseId: appwriteConfig.databaseId,
      tableId: appwriteConfig.tables.categories,
      rowId: cat.id,
      data: {
        name: cat.name,
        color: cat.color,
        icon: cat.icon,
        order: cat.order,
        createdAt: cat.createdAt,
        updatedAt: cat.updatedAt,
        deletedAt: cat.deletedAt,
      },
      permissions,
    });
    await db.categories.update(cat.id, { syncStatus: 'synced' });
    pushed += 1;
  }

  for (const rec of unsyncedRecs) {
    await tablesDB.upsertRow({
      databaseId: appwriteConfig.databaseId,
      tableId: appwriteConfig.tables.recurringExpenses,
      rowId: rec.id,
      data: {
        amountCents: rec.amountCents,
        description: rec.description,
        categoryId: rec.categoryId,
        dayOfMonth: rec.dayOfMonth,
        startMonthKey: rec.startMonthKey,
        endMonthKey: rec.endMonthKey,
        totalInstallments: rec.totalInstallments,
        active: rec.active,
        createdAt: rec.createdAt,
        updatedAt: rec.updatedAt,
        deletedAt: rec.deletedAt,
      },
      permissions,
    });
    await db.recurringExpenses.update(rec.id, { syncStatus: 'synced' });
    pushed += 1;
  }

  let missingPaidColumns = false;

  for (const exp of unsyncedExps) {
    const baseData = {
      amountCents: exp.amountCents,
      description: exp.description,
      categoryId: exp.categoryId,
      date: exp.date,
      monthKey: exp.monthKey,
      isFixed: Boolean(exp.isFixed),
      recurringId: exp.recurringId ?? null,
      installmentNumber: exp.installmentNumber ?? null,
      totalInstallments: exp.totalInstallments ?? null,
      createdAt: exp.createdAt,
      updatedAt: exp.updatedAt,
      deletedAt: exp.deletedAt,
    };

    const fullData = {
      ...baseData,
      paid: isExpensePaid(exp),
      paidAt: exp.paidAt ?? null,
    };

    try {
      await tablesDB.upsertRow({
        databaseId: appwriteConfig.databaseId,
        tableId: appwriteConfig.tables.expenses,
        rowId: exp.id,
        data: missingPaidColumns ? baseData : fullData,
        permissions,
      });
    } catch (err) {
      if (
        !missingPaidColumns &&
        err instanceof AppwriteException &&
        err.code === 400 &&
        /paid/i.test(err.message)
      ) {
        // Fallback if the user hasn't added the optional 'paid'/'paidAt' columns in Appwrite yet.
        missingPaidColumns = true;
        await tablesDB.upsertRow({
          databaseId: appwriteConfig.databaseId,
          tableId: appwriteConfig.tables.expenses,
          rowId: exp.id,
          data: baseData,
          permissions,
        });
      } else {
        throw err;
      }
    }

    await db.expenses.update(exp.id, { syncStatus: 'synced' });
    pushed += 1;
  }

  return {
    pushed,
    pulled,
    syncedAt: new Date().toISOString(),
  };
}

export function syncWithAppwrite(userId: string): Promise<SyncResult> {
  if (activeSyncPromise) {
    queuedUserId = userId;
    return activeSyncPromise;
  }

  const execute = async (uid: string): Promise<SyncResult> => {
    try {
      const result = await runSync(uid);
      if (queuedUserId) {
        const nextUid = queuedUserId;
        queuedUserId = null;
        return execute(nextUid);
      }
      return result;
    } finally {
      activeSyncPromise = null;
    }
  };

  activeSyncPromise = execute(userId);
  return activeSyncPromise;
}

type RealtimeRowPayload = Models.Row & {
  $collectionId?: string;
} & Record<string, unknown>;

function resolveTableIdFromEvent(event: RealtimeResponseEvent<RealtimeRowPayload>): string | null {
  const fromPayload = event.payload?.$tableId || event.payload?.$collectionId;
  if (fromPayload) return fromPayload;

  const knownTables = [
    appwriteConfig.tables.categories,
    appwriteConfig.tables.recurringExpenses,
    appwriteConfig.tables.expenses,
  ];
  for (const channel of event.channels) {
    for (const tableId of knownTables) {
      if (channel.includes(`.${tableId}.`)) {
        return tableId;
      }
    }
  }
  return null;
}

async function applyRealtimeEvent(event: RealtimeResponseEvent<RealtimeRowPayload>): Promise<boolean> {
  const payload = event.payload;
  if (!payload?.$id) return false;

  const tableId = resolveTableIdFromEvent(event);
  if (!tableId) return false;

  const isHardDelete = event.events.some((ev) => ev.endsWith('.delete'));
  const now = new Date().toISOString();

  if (tableId === appwriteConfig.tables.categories) {
    const local = await db.categories.get(payload.$id);
    if (isHardDelete) {
      if (!local || local.deletedAt !== null) return false;
      await db.categories.put({ ...local, deletedAt: now, updatedAt: now, syncStatus: 'synced' });
      return true;
    }
    const remote = rowToCategory(payload as unknown as CategoryRow);
    if (
      !local ||
      (local.updatedAt !== remote.updatedAt &&
        (local.syncStatus === 'synced' || remote.updatedAt > local.updatedAt))
    ) {
      await db.categories.put(remote);
      return true;
    }
    return false;
  }

  if (tableId === appwriteConfig.tables.recurringExpenses) {
    const local = await db.recurringExpenses.get(payload.$id);
    if (isHardDelete) {
      if (!local || local.deletedAt !== null) return false;
      await db.recurringExpenses.put({
        ...local,
        active: false,
        deletedAt: now,
        updatedAt: now,
        syncStatus: 'synced',
      });
      return true;
    }
    const remote = rowToRecurring(payload as unknown as RecurringExpenseRow);
    if (
      !local ||
      (local.updatedAt !== remote.updatedAt &&
        (local.syncStatus === 'synced' || remote.updatedAt > local.updatedAt))
    ) {
      await db.recurringExpenses.put(remote);
      return true;
    }
    return false;
  }

  if (tableId === appwriteConfig.tables.expenses) {
    const local = await db.expenses.get(payload.$id);
    if (isHardDelete) {
      if (!local || local.deletedAt !== null) return false;
      await db.expenses.put({ ...local, deletedAt: now, updatedAt: now, syncStatus: 'synced' });
      return true;
    }
    const remote = rowToExpense(payload as unknown as ExpenseRow);
    if (
      !local ||
      (local.updatedAt !== remote.updatedAt &&
        (local.syncStatus === 'synced' || remote.updatedAt > local.updatedAt))
    ) {
      await db.expenses.put(remote);
      return true;
    }
    return false;
  }

  return false;
}

export interface RealtimeSyncOptions {
  onRemoteUpdate?: (syncedAt: string) => void;
  onReconnect?: () => void;
}

/**
 * Subscribes to Appwrite Realtime WebSocket events for all 3 tables so changes made
 * on another device (e.g. phone -> PC) appear immediately in IndexedDB and the UI.
 */
export function subscribeToAppwriteRealtime(options: RealtimeSyncOptions = {}): () => void {
  if (!isAppwriteConfigured) {
    return () => {};
  }

  const realtime = getAppwriteRealtime();
  const dbId = appwriteConfig.databaseId;
  const tableIds = [
    appwriteConfig.tables.categories,
    appwriteConfig.tables.recurringExpenses,
    appwriteConfig.tables.expenses,
  ];

  // Subscribe to both TablesDB and legacy Databases channel naming for full Cloud compatibility.
  const channels = tableIds.flatMap((tableId) => [
    Channel.tablesdb(dbId).table(tableId).row(),
    Channel.database(dbId).collection(tableId).document(),
  ]);

  let disposed = false;
  let subscription: RealtimeSubscription | null = null;
  let hasOpenedOnce = false;

  realtime.onOpen(() => {
    if (disposed) return;
    if (hasOpenedOnce) {
      options.onReconnect?.();
    }
    hasOpenedOnce = true;
  });

  void realtime
    .subscribe<RealtimeRowPayload>(channels, (event) => {
      if (disposed) return;
      void applyRealtimeEvent(event).then((changed) => {
        if (changed && !disposed) {
          options.onRemoteUpdate?.(new Date().toISOString());
        }
      });
    })
    .then((sub) => {
      if (disposed) {
        void sub.close();
      } else {
        subscription = sub;
      }
    })
    .catch(() => {
      // Fallback polling / visibility sync still keeps data consistent if WebSocket is unavailable.
    });

  return () => {
    disposed = true;
    if (subscription) {
      void subscription.close();
    }
    void realtime.disconnect();
  };
}
