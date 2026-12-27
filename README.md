<div align="center">

# FinPlan

**Finanças pessoais simples, rápidas e claras — no celular e no computador.**

[![Demo online](https://img.shields.io/badge/Demo-finplan--pink.vercel.app-3F5A36?style=for-the-badge&logo=vercel&logoColor=white)](https://finplan-pink.vercel.app)
[![React](https://img.shields.io/badge/React-19-20232A?style=for-the-badge&logo=react&logoColor=61DAFB)](https://react.dev)
[![TypeScript](https://img.shields.io/badge/TypeScript-7-3178C6?style=for-the-badge&logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4-0F140E?style=for-the-badge&logo=tailwindcss&logoColor=38BDF8)](https://tailwindcss.com)
[![Supabase](https://img.shields.io/badge/Supabase-Auth_%26_RLS-2E6F40?style=for-the-badge&logo=supabase&logoColor=white)](https://supabase.com)

<br />

Controle receitas, despesas, transferências, caixinhas, vale-alimentação, parcelas e recorrências com cálculos exatos em centavos, **tema claro/escuro** e suporte a **Português / Inglês**.

[Acessar o app](https://finplan-pink.vercel.app) · [Funcionalidades](#-funcionalidades) · [Tecnologias](#-tecnologias) · [Como rodar localmente](#-como-rodar-localmente)

</div>

---

## ✨ Funcionalidades

- **Resumo por período (`Dia` · `Semana` · `Mês` · `Ano`)** — acompanhe entradas, despesas pagas, contas pendentes, sobra livre prevista e gráficos limpos com navegação rápida e atalho **Hoje**.
- **Separação financeira real**
  - **Dinheiro × Vale-alimentação:** benefícios ficam em um painel separado e nunca inflacionam o salário.
  - **Transferências neutras:** aportes em caixinhas e pagamento de fatura de cartão não viram despesa nem receita.
  - **Data real × Mês de competência:** registre um salário recebido no fim do mês marcando *"Mês seguinte"* para o resumo correto.
- **Parcelamentos e recorrências confiáveis**
  - Toda a matemática roda em **centavos inteiros** (ex.: `R$ 100,00 / 3` gera `33,33`, `33,33` e `33,34`).
  - Regras mensais com índice único no banco evitam duplicações ao recarregar.
  - Edição e exclusão com escolha de escopo (*só esta* ou *esta e as futuras*).
- **Caixinhas (objetivos)** — acompanhe metas, saldo acumulado, barra de progresso, aportes e resgates sem distorcer os gastos.
- **Tema claro & escuro** — alternância instantânea com paleta verde-musgo (`#3F5A36`) harmonizada para leitura confortável à noite.
- **Idioma `PT | EN`** — interface, filtros, datas e etiquetas de ícones das categorias disponíveis em português e inglês.
- **Backup e limpeza segura** — exportação e importação em **JSON** e **CSV** (formato brasileiro) com prévia validada, além de opção **Limpar dados** protegida por confirmação digitada (`LIMPAR` / `CLEAR`).
- **Modo demonstração automático** — sem variáveis do Supabase configuradas, o app funciona localmente via `localStorage` com aviso claro no topo.
- **Easter egg** — um mini **Darth Vader com sabre de luz verde** acompanha o humor do seu saldo. Clique nele **3 vezes rápidas** para abrir a cena de Mustafar (*"It's over, Anakin! I have the high ground!"*).

---

## 🔒 Segurança e arquitetura

- **Isolamento por conta (Row Level Security):** todas as tabelas (`accounts`, `categories`, `recurrence_rules`, `transactions`) possuem políticas RLS em `supabase/schema.sql` restringindo leitura e escrita a `user_id = auth.uid()`.
- **Nenhuma chave privada no frontend:** apenas variáveis públicas (`VITE_SUPABASE_URL` e `VITE_SUPABASE_PUBLISHABLE_KEY`) são lidas no build. Arquivos `.env*` ficam fora do repositório.
- **Consistência monetária:** valores monetários são armazenados como inteiros (`amount_cents > 0`) e formatados em `R$` somente na exibição.

---

## 🧱 Tecnologias

| Camada | Stack |
| --- | --- |
| Interface | React 19, TypeScript, Tailwind CSS v4, Lucide Icons |
| Gráficos | Recharts |
| Dados & Auth | Supabase (PostgreSQL, Auth, Row Level Security) |
| Import/Export | PapaParse (CSV) + JSON estruturado |
| Build & Deploy | Vite 8 + Vercel |

---

## 📁 Estrutura principal

```text
src/
├── components/        # Views (Resumo, Lançamentos, Caixinhas, Mais), modais e Auth
├── i18n/              # Dicionário PT / EN e rótulos traduzidos
├── services/          # Cliente Supabase, matemática em centavos, backup e persistência
├── types/             # Tipos TypeScript do domínio financeiro
└── utils/             # Datas sem bug de fuso, moeda e ícones
supabase/
└── schema.sql         # Tabelas, índices, triggers e políticas RLS
```

---

## 🚀 Como rodar localmente

```bash
# 1. Instale as dependências
npm install

# 2. Crie seu arquivo .env.local baseado no .env.example
cp .env.example .env.local

# 3. Suba o servidor de desenvolvimento
npm run dev
```

Outros comandos úteis:

```bash
npm run lint     # Verificação de tipos TypeScript
npm run build    # Build de produção
npm run preview  # Pré-visualização do build
```

> Sem preencher o `.env.local`, o FinPlan abre automaticamente em **Modo demonstração** (`localStorage`).

---

<details>
<summary><strong>⚙️ Guia completo: configurar Supabase e publicar na Vercel</strong></summary>

### 1. Criar o projeto no Supabase
1. Acesse [supabase.com](https://supabase.com) e clique em **New project**.
2. Escolha nome, senha do banco e região (ex.: *South America — São Paulo*).

### 2. Executar o schema (`supabase/schema.sql`)
1. Abra **SQL Editor** → **New query** no painel do Supabase.
2. Cole todo o conteúdo de `supabase/schema.sql` e clique em **Run**.
3. Confirme em **Table Editor** que `accounts`, `categories`, `recurrence_rules` e `transactions` foram criadas com **RLS enabled**.

### 3. Configurar variáveis públicas
Em **Project Settings → API Keys**, copie:

```env
VITE_SUPABASE_URL=https://seu-projeto.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_sua_chave_publica
```

> Nunca use `SUPABASE_SECRET_KEY` (`sb_secret_...`) ou `service_role` no frontend.

### 4. URLs de autenticação
Em **Authentication → URL Configuration**:
- **Site URL:** `https://seu-app.vercel.app`
- **Redirect URLs:** `https://seu-app.vercel.app` (e `http://localhost:3000` para dev local)

### 5. Publicar na Vercel
1. Conecte o repositório na [Vercel](https://vercel.com).
2. Em **Settings → Environment Variables**, adicione `VITE_SUPABASE_URL` e `VITE_SUPABASE_PUBLISHABLE_KEY`.
3. Faça o deploy.

### 6. Migrar dados do Modo Demonstração
1. No modo demo, exporte em **Mais → Backup → Exportar backup JSON**.
2. Após entrar na sua conta Supabase, importe em **Mais → Backup → Importar backup JSON ou CSV**.

</details>

---

<div align="center">

Feito com foco em clareza, leveza e privacidade.

</div>
