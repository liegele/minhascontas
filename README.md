# Minhas Contas

PWA minimalista, responsivo (*mobile-first* + layout completo para PC) para controle de gastos mensais, com modo escuro padrão, funcionamento offline via **IndexedDB** e sincronização automática com **Appwrite Cloud**.

- **Domínio:** `https://minhascontas.liegele.dev`
- **Hospedagem:** Netlify

## Stack

- **React + TypeScript + Vite**
- **Tailwind CSS** (Dark Mode padrão + opção Light Mode)
- **vite-plugin-pwa** (manifest, Service Worker e cache offline)
- **Dexie.js** (IndexedDB local-first reativo)
- **Appwrite Web SDK** (autenticação por e-mail/senha + sincronização híbrida offline-first)
- **Recharts** (gráficos empilhados Fixos vs. Variáveis + distribuição por categoria)
- **Lucide React** (ícones)

## Configurar Appwrite Cloud

1. No [Appwrite Cloud](https://cloud.appwrite.io), crie um projeto (ex.: `minhascontas`).
2. Em **Overview → Platforms → Add platform → Web**, adicione os domínios autorizados:
   - `minhascontas.liegele.dev`
   - `localhost` (para desenvolvimento local)
3. Crie uma API Key temporária em **Overview → Integrations → API Keys** com permissão `databases.read`, `databases.write`, `collections.read`, `collections.write`, `attributes.read`, `attributes.write`, `indexes.read`, `indexes.write`.
4. Rode o script automático de setup (usa Node 24 nativo, sem dependências extras). Se estiver reaproveitando um projeto/database existente do plano Free, passe o `APPWRITE_DATABASE_ID` existente e `APPWRITE_TABLE_PREFIX=mc_`:

```bash
APPWRITE_ENDPOINT=https://cloud.appwrite.io/v1 \
APPWRITE_PROJECT_ID=seu_project_id \
APPWRITE_DATABASE_ID=id_do_database_existente \
APPWRITE_TABLE_PREFIX=mc_ \
APPWRITE_API_KEY=sua_api_key \
node scripts/setup-appwrite.mjs
```

> Use o endpoint exato da região do seu projeto no Appwrite Cloud (ex.: `https://nyc.cloud.appwrite.io/v1` ou `https://fra.cloud.appwrite.io/v1`). Após rodar o script, você pode apagar a API Key temporária.

5. Copie as variáveis `VITE_APPWRITE_*` exibidas ao final do script para o **Netlify** (**Project configuration → Environment variables**) e faça um novo deploy.

## Desenvolvimento local

```bash
cp .env.example .env
npm install
npm run dev
```

## Build de produção

```bash
npm run build
```
