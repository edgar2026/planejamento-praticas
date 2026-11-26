# Sistema de Planejamento de Práticas V1

Sistema exclusivo para o planejamento acadêmico de **atividades práticas de Medicina**, com alocação idempotente de datas, distribuição de grupos, controle de alunos volantes, verificação de choques de horário, visão mensal de preceptores, consulta integrada de lotação e geração de relatório em PDF.

- **Repositório Oficial no GitHub:** https://github.com/edgar2026/planejamento-praticas.git
- **Projeto Supabase:** `ujsypwhnfgsatcsvlyxv`

---

## Tecnologias Utilizadas

- **Frontend:** React 19, TypeScript 5.7, Vite 6
- **Roteamento:** React Router 7 (Single Page Application - SPA)
- **Backend / Database:** Supabase (PostgreSQL, Row Level Security, supabase-js)
- **Relatórios em PDF:** jsPDF, jsPDF-autotable
- **Ícones e UI:** Lucide React, CSS nativo com design system institucional
- **Hospedagem e Deploy:** Vercel

---

## Áreas do Sistema

1. **Central de Planejamento:** Gerenciamento de ofertas práticas, geração idempotente de datas, distribuição de grupos (automática e manual), verificação de choques e inclusão de alunos volantes.
2. **Lotação:** Visão integrada por grupo com estudantes regulares, atividades distribuídas, horários da oferta, alunos adicionados e botão de emissão do **Relatório em PDF** (modelo de Caruaru / Lívia).
3. **Cadastros:** Gestão de semestres, períodos, turmas, grupos, alunos, disciplinas, preceptores, locais de estágio e feriados (todas as datas em padrão brasileiro `DD/MM/AAAA`).
4. **Preceptores:** Visão mensal de escalas com filtros por semestre, mês, disciplina, local e turno, além de indicadores de datas ativas, distribuídas, fechadas e dias programados.
5. **Dashboard:** Módulo em preparação para etapas futuras.

> **Importante:** Módulos de autenticação (login), usuários, perfis, permissões, isolamento por unidade, envio de e-mails, aprovação formal de escalas e Internato **não fazem parte do escopo atual**.

---

## Variáveis de Ambiente

As credenciais do Supabase são lidas exclusivamente por variáveis de ambiente prefixadas com `VITE_`. Nenhuma chave restrita (`service_role`) é exposta ao frontend.

Copie o modelo `.env.example` para criar seu `.env` local:

```bash
cp .env.example .env
```

Conteúdo de `.env.example`:
```env
VITE_SUPABASE_URL=
VITE_SUPABASE_ANON_KEY=
```

No ambiente de produção (Vercel), configure exatamente essas variáveis:
- `VITE_SUPABASE_URL`: URL do projeto no Supabase (ex.: `https://ujsypwhnfgsatcsvlyxv.supabase.co`)
- `VITE_SUPABASE_ANON_KEY`: Chave pública `anon` ou `publishable` do projeto.

---

## Requisitos

- Node.js 18+ (recomendado Node 20 LTS)
- npm 9+

---

## Instalação e Execução Local

```bash
# Instalar dependências
npm install

# Iniciar servidor de desenvolvimento (Vite)
npm run dev

# Checagem estrita de tipos TypeScript
npm run typecheck

# Gerar build otimizado de produção
npm run build

# Testar o preview do build localmente
npm run preview
```

---

## Regra Oficial de Choque

Choque existe exclusivamente quando o mesmo **Grupo** aparece na mesma **Data** e no mesmo **Turno**, ainda que em disciplinas diferentes. Horários são informações de controle exibidas na Lotação e no Relatório PDF, mas não entram no cálculo de choque.

---

## Deploy na Vercel

O projeto está configurado para deploy contínuo na Vercel a partir do repositório GitHub:
- **Framework Preset:** Vite
- **Build Command:** `npm run build`
- **Output Directory:** `dist`
- **Root Directory:** `./`
- **Configuração de Rotas (SPA):** Definida no arquivo `vercel.json` na raiz do projeto, redirecionando rotas internas para `/index.html` e preservando assets públicos (`/logo.png`, favicon, etc.).

---

## Créditos

Desenvolvido por V3loz / Edgar Tavares.
