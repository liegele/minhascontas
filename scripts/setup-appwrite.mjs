#!/usr/bin/env node
/**
 * Idempotent Appwrite Cloud setup script for Minhas Contas.
 * Creates the database, 3 tables/collections (categories, expenses, recurring_expenses),
 * their columns/attributes, and indexes with Row/Document-level security enabled.
 *
 * Usage:
 *   APPWRITE_ENDPOINT=https://cloud.appwrite.io/v1 \
 *   APPWRITE_PROJECT_ID=your_project_id \
 *   APPWRITE_API_KEY=your_server_api_key \
 *   node scripts/setup-appwrite.mjs
 */

const ENDPOINT = (process.env.APPWRITE_ENDPOINT || 'https://cloud.appwrite.io/v1').replace(/\/$/, '');
const PROJECT_ID = process.env.APPWRITE_PROJECT_ID || '';
const API_KEY = process.env.APPWRITE_API_KEY || '';
const DATABASE_ID = process.env.APPWRITE_DATABASE_ID || 'minhascontas';

if (!PROJECT_ID || !API_KEY) {
  console.error(
    'Defina APPWRITE_PROJECT_ID e APPWRITE_API_KEY antes de executar.\n' +
      'Exemplo:\n' +
      '  APPWRITE_ENDPOINT=https://cloud.appwrite.io/v1 \\\n' +
      '  APPWRITE_PROJECT_ID=... \\\n' +
      '  APPWRITE_API_KEY=... \\\n' +
      '  node scripts/setup-appwrite.mjs',
  );
  process.exit(1);
}

async function request(path, method, body) {
  const res = await fetch(`${ENDPOINT}${path}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      'X-Appwrite-Project': PROJECT_ID,
      'X-Appwrite-Key': API_KEY,
    },
    body: body ? JSON.stringify(body) : undefined,
  });

  if (res.status === 409) {
    return { alreadyExists: true };
  }

  const text = await res.text();
  const data = text ? JSON.parse(text) : {};

  if (!res.ok) {
    throw new Error(`${method} ${path} -> ${res.status}: ${data.message || text}`);
  }

  return data;
}

async function ensureDatabase() {
  const res = await request('/databases', 'POST', {
    databaseId: DATABASE_ID,
    name: 'Minhas Contas',
  });
  console.log(
    res.alreadyExists
      ? `✓ Database '${DATABASE_ID}' já existe`
      : `✓ Database '${DATABASE_ID}' criado`,
  );
}

async function ensureCollection(collectionId, name) {
  const res = await request(`/databases/${DATABASE_ID}/collections`, 'POST', {
    collectionId,
    name,
    permissions: ['create("users")'],
    documentSecurity: true,
    enabled: true,
  });
  console.log(
    res.alreadyExists
      ? `✓ Tabela '${collectionId}' já existe`
      : `✓ Tabela '${collectionId}' criada (Row Security ativo)`,
  );
}

async function ensureAttribute(collectionId, type, payload) {
  const res = await request(
    `/databases/${DATABASE_ID}/collections/${collectionId}/attributes/${type}`,
    'POST',
    payload,
  );
  console.log(
    res.alreadyExists
      ? `  • ${collectionId}.${payload.key} (já existe)`
      : `  + ${collectionId}.${payload.key} (${type})`,
  );
}

async function ensureIndex(collectionId, key, attributes, orders) {
  const res = await request(`/databases/${DATABASE_ID}/collections/${collectionId}/indexes`, 'POST', {
    key,
    type: 'key',
    attributes,
    orders,
  });
  console.log(
    res.alreadyExists
      ? `  • index ${collectionId}.${key} (já existe)`
      : `  + index ${collectionId}.${key}`,
  );
}

async function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function main() {
  console.log(`Configurando Appwrite em ${ENDPOINT} (projeto ${PROJECT_ID})...\n`);

  await ensureDatabase();

  // 1. categories
  await ensureCollection('categories', 'Categories');
  await ensureAttribute('categories', 'string', { key: 'name', size: 64, required: true });
  await ensureAttribute('categories', 'string', { key: 'color', size: 16, required: true });
  await ensureAttribute('categories', 'string', { key: 'icon', size: 32, required: true });
  await ensureAttribute('categories', 'integer', { key: 'order', required: true });
  await ensureAttribute('categories', 'string', { key: 'createdAt', size: 40, required: true });
  await ensureAttribute('categories', 'string', { key: 'updatedAt', size: 40, required: true });
  await ensureAttribute('categories', 'string', { key: 'deletedAt', size: 40, required: false });

  // 2. recurring_expenses
  await ensureCollection('recurring_expenses', 'Recurring Expenses');
  await ensureAttribute('recurring_expenses', 'integer', { key: 'amountCents', required: true });
  await ensureAttribute('recurring_expenses', 'string', { key: 'description', size: 120, required: true });
  await ensureAttribute('recurring_expenses', 'string', { key: 'categoryId', size: 36, required: true });
  await ensureAttribute('recurring_expenses', 'integer', { key: 'dayOfMonth', required: true, min: 1, max: 31 });
  await ensureAttribute('recurring_expenses', 'string', { key: 'startMonthKey', size: 7, required: true });
  await ensureAttribute('recurring_expenses', 'string', { key: 'endMonthKey', size: 7, required: false });
  await ensureAttribute('recurring_expenses', 'integer', { key: 'totalInstallments', required: false });
  await ensureAttribute('recurring_expenses', 'boolean', { key: 'active', required: true });
  await ensureAttribute('recurring_expenses', 'string', { key: 'createdAt', size: 40, required: true });
  await ensureAttribute('recurring_expenses', 'string', { key: 'updatedAt', size: 40, required: true });
  await ensureAttribute('recurring_expenses', 'string', { key: 'deletedAt', size: 40, required: false });

  // 3. expenses
  await ensureCollection('expenses', 'Expenses');
  await ensureAttribute('expenses', 'integer', { key: 'amountCents', required: true });
  await ensureAttribute('expenses', 'string', { key: 'description', size: 120, required: true });
  await ensureAttribute('expenses', 'string', { key: 'categoryId', size: 36, required: true });
  await ensureAttribute('expenses', 'string', { key: 'date', size: 10, required: true });
  await ensureAttribute('expenses', 'string', { key: 'monthKey', size: 7, required: true });
  await ensureAttribute('expenses', 'boolean', { key: 'isFixed', required: true });
  await ensureAttribute('expenses', 'string', { key: 'recurringId', size: 36, required: false });
  await ensureAttribute('expenses', 'integer', { key: 'installmentNumber', required: false });
  await ensureAttribute('expenses', 'integer', { key: 'totalInstallments', required: false });
  await ensureAttribute('expenses', 'string', { key: 'createdAt', size: 40, required: true });
  await ensureAttribute('expenses', 'string', { key: 'updatedAt', size: 40, required: true });
  await ensureAttribute('expenses', 'string', { key: 'deletedAt', size: 40, required: false });

  console.log('\nAguardando atributos ficarem prontos para criar índices...');
  await sleep(3000);

  await ensureIndex('expenses', 'idx_monthKey', ['monthKey'], ['ASC']);
  await ensureIndex('expenses', 'idx_recurring_month', ['recurringId', 'monthKey'], ['ASC', 'ASC']);

  console.log('\nTudo pronto no Appwrite! Agora adicione VITE_APPWRITE_ENDPOINT e VITE_APPWRITE_PROJECT_ID no Netlify.');
}

main().catch((err) => {
  console.error('\nErro no setup do Appwrite:', err.message);
  process.exit(1);
});
