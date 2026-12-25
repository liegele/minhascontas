# Minhas Contas

PWA minimalista e *mobile-first* para controle de gastos mensais, com modo escuro padrão, funcionamento offline via **IndexedDB** e arquitetura desacoplada preparada para futura sincronização com **Appwrite**.

- **Domínio:** `https://minhascontas.liegele.dev`
- **Hospedagem:** Netlify

## Stack

- **React + TypeScript + Vite**
- **Tailwind CSS** (Dark Mode padrão + opção Light Mode)
- **vite-plugin-pwa** (manifest, Service Worker e cache offline)
- **Dexie.js** (IndexedDB reativo)
- **Recharts** (gráficos de evolução mensal e distribuição por categoria)
- **Lucide React** (ícones)

## Arquitetura de Dados

A camada de persistência está isolada atrás de interfaces em `src/domain/repositories.ts` (`StorageProvider`, `CategoryRepository`, `ExpenseRepository`):

- **Fase atual:** `IndexedDBStorageProvider` (`src/data/indexeddb/`)
- **Próxima fase:** integração com **Appwrite** reutilizando os mesmos IDs compatíveis (`nanoid` alfanumérico) e campos de metadados (`createdAt`, `updatedAt`, `deletedAt`, `syncStatus`).

## Desenvolvimento local

```bash
npm install
npm run dev
```

## Build de produção

```bash
npm run build
```
