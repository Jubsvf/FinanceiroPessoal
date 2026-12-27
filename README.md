# FinPlan — Finanças Pessoais

Sistema web mobile-first de finanças pessoais com **Supabase (PostgreSQL + Auth + Row Level Security)**.

Enquanto `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY` não estiverem configuradas, o app funciona em **Modo demonstração — dados salvos só neste aparelho** (`localStorage`).

---

## 1. Criar o projeto gratuito no Supabase

1. Acesse [supabase.com](https://supabase.com), crie uma conta gratuita e clique em **New project**.
2. Escolha um nome (ex.: `finplan`), defina uma senha forte para o banco e selecione a região mais próxima (ex.: `South America (São Paulo)`).
3. Aguarde a criação do projeto terminar.

## 2. Rodar o schema do banco (`supabase/schema.sql`)

1. No painel do Supabase, abra **SQL Editor** → **New query**.
2. Copie todo o conteúdo de `supabase/schema.sql` e cole no editor.
3. Clique em **Run**.
4. Confirme em **Table Editor** que as tabelas foram criadas com **RLS enabled**:
   - `accounts`
   - `categories`
   - `recurrence_rules`
   - `transactions`

> Cada política RLS restringe `SELECT`, `INSERT`, `UPDATE` e `DELETE` a `user_id = auth.uid()`. Mesmo com a `anon key` pública no navegador, cada usuária acessa apenas os próprios dados.

## 3. Copiar URL e Publishable key

1. No painel do Supabase, vá em **Project Settings** → **API Keys**.
2. Copie:
   - **Project URL** → `VITE_SUPABASE_URL`
   - **Publishable key (`sb_publishable_...`)** (ou a antiga `anon / public`) → `VITE_SUPABASE_PUBLISHABLE_KEY`

> **Nunca** use `SUPABASE_SECRET_KEY` (`sb_secret_...`), `service_role key` ou senha do banco no frontend.

Para testar localmente, crie um arquivo `.env.local` (ignorado pelo Git) baseado no `.env.example`:

```env
VITE_SUPABASE_URL=https://seu-projeto.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_sua_chave_publica
```

## 4. Configurar URLs de redirecionamento no Supabase Auth

1. Vá em **Authentication** → **URL Configuration**.
2. Defina **Site URL** com o domínio publicado na Vercel (ex.: `https://finplan.vercel.app`).
3. Em **Redirect URLs**, adicione o mesmo domínio (e `http://localhost:3000` se for testar localmente).

## 5. Publicar na Vercel

1. Suba este repositório para o GitHub.
2. Na [Vercel](https://vercel.com), clique em **Add New… → Project** e importe o repositório.
3. Em **Environment Variables**, adicione:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_PUBLISHABLE_KEY` *(ou `VITE_SUPABASE_ANON_KEY`, se usar a chave antiga)*
4. Clique em **Deploy**.

## 6. Migrar dados do Modo Demonstração para a nuvem

1. Antes de configurar o Supabase, abra **Mais → Backup → Exportar backup JSON**.
2. Depois de publicar com Supabase e fazer login na sua conta, abra **Mais → Backup → Importar backup JSON ou CSV**.
3. Confira a prévia validada e clique em **Confirmar importação**.

---

## Checklist de testes de aceite

Execute após publicar com suas chaves do Supabase:

- [ ] **CRUD e transferências:** Criar, editar e excluir receita, despesa e transferência; confirmar que os KPIs atualizam na hora e que transferências não alteram receitas nem despesas.
- [ ] **Parcelamento exato:** Parcelar `R$ 100,00` em `3x` gera `R$ 33,33`, `R$ 33,33` e `R$ 33,34` (soma exata `R$ 100,00`) nos meses consecutivos.
- [ ] **Recorrência idempotente:** Criar uma recorrência mensal, recarregar a página e confirmar que nenhuma ocorrência duplicou.
- [ ] **Competência separada:** Cadastrar salário com data real no fim de um mês marcando **"Mês seguinte"** em *Mês que financia*; confirmar que a data real não muda e o valor entra no mês seguinte.
- [ ] **Vale-alimentação separado:** Registrar entrada e gasto na conta *Vale-Alimentação* e verificar que aparece em card separado, sem somar ao salário em dinheiro.
- [ ] **Isolamento e modo demo:** Sem variáveis do Supabase, o aviso *"Modo demonstração — dados salvos só neste aparelho"* aparece. Com Supabase configurado, criar duas contas diferentes e confirmar que os dados de uma não aparecem na outra.
- [ ] **Sincronização entre aparelhos:** Criar um lançamento no celular, recarregar no computador e ver o mesmo lançamento; editar em um aparelho e confirmar no outro.
- [ ] **Exportação CSV:** Em **Lançamentos**, filtrar um período e clicar em **Exportar CSV**; abrir em planilha brasileira e confirmar datas (`DD/MM/AAAA`) e valores com vírgula decimal.
