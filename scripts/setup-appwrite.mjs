#!/usr/bin/env node
/**
 * Idempotent Appwrite Cloud setup script for Minhas Contas.
 * Works both for a dedicated project or sharing an existing Free-plan project/database
 * using table prefixes (e.g. mc_categories, mc_expenses, mc_recurring_expenses).
 *
 * Usage (sharing an existing Appwrite project/database):
 *   APPWRITE_ENDPOINT=https://cloud.appwrite.io/v1 \
 *   APPWRITE_PROJECT_ID=your_project_id \
 *   APPWRITE_DATABASE_ID=your_existing_database_id \
 *   APPWRITE_TABLE_PREFIX=mc_ \
 *   APPWRITE_API_KEY=your_temp_api_key \
 *   node scripts/setup-appwrite.mjs
 */

const ENDPOINT = (process.env.APPWRITE_ENDPOINT || 'https://cloud.appwrite.io/v1').replace(/\/$/, '');
const PROJECT_ID = (process.env.APPWRITE_PROJECT_ID || '').trim();
const API_KEY = (process.env.APPWRITE_API_KEY || '').trim();
const DATABASE_ID = (process.env.APPWRITE_DATABASE_ID || 'minhascontas').trim();
const TABLE_PREFIX = (process.env.APPWRITE_TABLE_PREFIX || '').trim();

const CATEGORIES_TABLE_ID = (
  process.env.APPWRITE_CATEGORIES_TABLE_ID || `${TABLE_PREFIX}categories`
).trim();
const EXPENSES_TABLE_ID = (
  process.env.APPWRITE_EXPENSES_TABLE_ID || `${TABLE_PREFIX}expenses`
).trim();
const RECURRING_TABLE_ID = (
  process.env.APPWRITE_RECURRING_TABLE_ID || `${TABLE_PREFIX}recurring_expenses`
).trim();

if (!PROJECT_ID || !API_KEY) {
  console.error(
    'Defina APPWRITE_PROJECT_ID e APPWRITE_API_KEY antes de executar.\n' +
      'Exemplo (reaproveitando projeto/database existente):\n' +
      '  APPWRITE_ENDPOINT=https://cloud.appwrite.io/v1 \\\n' +
      '  APPWRITE_PROJECT_ID=... \\\n' +
      '  APPWRITE_DATABASE_ID=... \\\n' +
      '  APPWRITE_TABLE_PREFIX=mc_ \\\n' +
      '  APPWRITE_API_KEY=... \\\n' +
      '  node scripts/setup-appwrite.mjs',
  );
  process.exit(1);
}

async function rawRequest(path, method, body) {
  const res = await fetch(`${ENDPOINT}${path}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      'X-Appwrite-Project': PROJECT_ID,
      'X-Appwrite-Key': API_KEY,
    },
    body: body ? JSON.stringify(body) : undefined,
  });

  const text = await res.text();
  let data = {};
  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    data = { message: text };
  }

  return { status: res.status, ok: res.ok, data };
}

async function request(path, method, body) {
  const res = await rawRequest(path, method, body);
  if (res.status === 409) {
    return { alreadyExists: true };
  }
  if (!res.ok) {
    throw new Error(`${method} ${path} -> ${res.status}: ${res.data.message || 'Erro desconhecido'}`);
  }
  return res.data;
}

async function ensureDatabase() {
  // Check GET first to avoid hitting Free-plan 1-database-limit errors on POST when reusing an existing DB.
  const check = await rawRequest(`/databases/${DATABASE_ID}`, 'GET');
  if (check.ok) {
    console.log(`✓ Reutilizando database existente '${DATABASE_ID}' (${check.data.name || DATABASE_ID})`);
    return;
  }
  if (check.status !== 404) {
    throw new Error(
      `GET /databases/${DATABASE_ID} -> ${check.status}: ${check.data.message || 'Erro ao verificar database'}`,
    );
  }

  await request('/databases', 'POST', {
    databaseId: DATABASE_ID,
    name: 'Minhas Contas',
  });
  console.log(`✓ Database '${DATABASE_ID}' criado`);
}

async function ensureCollection(collectionId, name) {
  const check = await rawRequest(`/databases/${DATABASE_ID}/collections/${collectionId}`, 'GET');
  if (check.ok) {
    console.log(`✓ Tabela '${collectionId}' já existe`);
    return;
  }
  if (check.status !== 404) {
    throw new Error(
      `GET collection '${collectionId}' -> ${check.status}: ${check.data.message || 'Erro'}`,
    );
  }

  await request(`/databases/${DATABASE_ID}/collections`, 'POST', {
    collectionId,
    name,
    permissions: ['create("users")'],
    documentSecurity: true,
    enabled: true,
  });
  console.log(`✓ Tabela '${collectionId}' criada (Row/Document Security ativo)`);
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

async function waitForAttributesReady(collectionId, keys, timeoutMs = 20000) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    const res = await rawRequest(
      `/databases/${DATABASE_ID}/collections/${collectionId}/attributes`,
      'GET',
    );
    if (res.ok && Array.isArray(res.data.attributes)) {
      const statusMap = new Map(res.data.attributes.map((a) => [a.key, a.status]));
      const allReady = keys.every((k) => statusMap.get(k) === 'available');
      if (allReady) return;
    }
    await new Promise((resolve) => setTimeout(resolve, 1000));
  }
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

async function main() {
  console.log(`Configurando Appwrite em ${ENDPOINT}`);
  console.log(`Projeto: ${PROJECT_ID} | Database: ${DATABASE_ID}`);
  console.log(
    `Tabelas: ${CATEGORIES_TABLE_ID}, ${RECURRING_TABLE_ID}, ${EXPENSES_TABLE_ID}\n`,
  );

  await ensureDatabase();

  // 1. categories
  await ensureCollection(CATEGORIES_TABLE_ID, 'Minhas Contas - Categories');
  await ensureAttribute(CATEGORIES_TABLE_ID, 'string', { key: 'name', size: 64, required: true });
  await ensureAttribute(CATEGORIES_TABLE_ID, 'string', { key: 'color', size: 16, required: true });
  await ensureAttribute(CATEGORIES_TABLE_ID, 'string', { key: 'icon', size: 32, required: true });
  await ensureAttribute(CATEGORIES_TABLE_ID, 'integer', { key: 'order', required: true });
  await ensureAttribute(CATEGORIES_TABLE_ID, 'string', { key: 'createdAt', size: 40, required: true });
  await ensureAttribute(CATEGORIES_TABLE_ID, 'string', { key: 'updatedAt', size: 40, required: true });
  await ensureAttribute(CATEGORIES_TABLE_ID, 'string', { key: 'deletedAt', size: 40, required: false });

  // 2. recurring_expenses
  await ensureCollection(RECURRING_TABLE_ID, 'Minhas Contas - Recurring Expenses');
  await ensureAttribute(RECURRING_TABLE_ID, 'integer', { key: 'amountCents', required: true });
  await ensureAttribute(RECURRING_TABLE_ID, 'string', { key: 'description', size: 120, required: true });
  await ensureAttribute(RECURRING_TABLE_ID, 'string', { key: 'categoryId', size: 36, required: true });
  await ensureAttribute(RECURRING_TABLE_ID, 'integer', { key: 'dayOfMonth', required: true, min: 1, max: 31 });
  await ensureAttribute(RECURRING_TABLE_ID, 'string', { key: 'startMonthKey', size: 7, required: true });
  await ensureAttribute(RECURRING_TABLE_ID, 'string', { key: 'endMonthKey', size: 7, required: false });
  await ensureAttribute(RECURRING_TABLE_ID, 'integer', { key: 'totalInstallments', required: false });
  await ensureAttribute(RECURRING_TABLE_ID, 'boolean', { key: 'active', required: true });
  await ensureAttribute(RECURRING_TABLE_ID, 'string', { key: 'createdAt', size: 40, required: true });
  await ensureAttribute(RECURRING_TABLE_ID, 'string', { key: 'updatedAt', size: 40, required: true });
  await ensureAttribute(RECURRING_TABLE_ID, 'string', { key: 'deletedAt', size: 40, required: false });

  // 3. expenses
  await ensureCollection(EXPENSES_TABLE_ID, 'Minhas Contas - Expenses');
  await ensureAttribute(EXPENSES_TABLE_ID, 'integer', { key: 'amountCents', required: true });
  await ensureAttribute(EXPENSES_TABLE_ID, 'string', { key: 'description', size: 120, required: true });
  await ensureAttribute(EXPENSES_TABLE_ID, 'string', { key: 'categoryId', size: 36, required: true });
  await ensureAttribute(EXPENSES_TABLE_ID, 'string', { key: 'date', size: 10, required: true });
  await ensureAttribute(EXPENSES_TABLE_ID, 'string', { key: 'monthKey', size: 7, required: true });
  await ensureAttribute(EXPENSES_TABLE_ID, 'boolean', { key: 'isFixed', required: true });
  await ensureAttribute(EXPENSES_TABLE_ID, 'string', { key: 'recurringId', size: 36, required: false });
  await ensureAttribute(EXPENSES_TABLE_ID, 'integer', { key: 'installmentNumber', required: false });
  await ensureAttribute(EXPENSES_TABLE_ID, 'integer', { key: 'totalInstallments', required: false });
  await ensureAttribute(EXPENSES_TABLE_ID, 'string', { key: 'createdAt', size: 40, required: true });
  await ensureAttribute(EXPENSES_TABLE_ID, 'string', { key: 'updatedAt', size: 40, required: true });
  await ensureAttribute(EXPENSES_TABLE_ID, 'string', { key: 'deletedAt', size: 40, required: false });

  console.log('\nAguardando atributos ficarem disponíveis para criar índices...');
  await waitForAttributesReady(EXPENSES_TABLE_ID, ['monthKey', 'recurringId']);

  await ensureIndex(EXPENSES_TABLE_ID, 'idx_monthKey', ['monthKey'], ['ASC']);
  await ensureIndex(EXPENSES_TABLE_ID, 'idx_recurring_month', ['recurringId', 'monthKey'], ['ASC', 'ASC']);

  console.log('\n✓ Tudo pronto no Appwrite!');
  console.log('\nCopie estas variáveis de ambiente para o Netlify (e para seu .env local):');
  console.log(`VITE_APPWRITE_ENDPOINT=${ENDPOINT}`);
  console.log(`VITE_APPWRITE_PROJECT_ID=${PROJECT_ID}`);
  console.log(`VITE_APPWRITE_DATABASE_ID=${DATABASE_ID}`);
  console.log(`VITE_APPWRITE_CATEGORIES_TABLE_ID=${CATEGORIES_TABLE_ID}`);
  console.log(`VITE_APPWRITE_EXPENSES_TABLE_ID=${EXPENSES_TABLE_ID}`);
  console.log(`VITE_APPWRITE_RECURRING_TABLE_ID=${RECURRING_TABLE_ID}`);
}

main().catch((err) => {
  console.error('\nErro no setup do Appwrite:', err.message);
  process.exit(1);
});
