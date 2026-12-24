<div align="center">

<a href="#sobre-o-projeto">
  <img src="src/app/icon.svg" alt="Logo FólioENEM" width="96" height="96" />
</a>

<h1>
  Fólio<span style="color:#1450F5">ENEM</span>
</h1>

<p>
  <strong>Plataforma editorial de preparação para o ENEM</strong> — acervo oficial <strong>2009–2026</strong> (Regular, PPL e Digital), Caderno Oficial paginado em 2 colunas com caneta e zoom reais, revisão espaçada <strong>SM-2</strong>, estimativa <strong>TRI (3PL)</strong>, simulador de notas de corte (SiSU, ProUni e UDESC) e folha de redação de 30 linhas com corretor <strong>C1–C5 via Gemini AI</strong>.
</p>

<p>
  <a href="#-funcionalidades">Funcionalidades</a> ·
  <a href="#-identidade-visual-e-temas">Identidade Visual</a> ·
  <a href="#-arquitetura">Arquitetura</a> ·
  <a href="#-stack-técnica">Stack</a> ·
  <a href="#-como-rodar-localmente">Instalação</a> ·
  <a href="#-pipeline-de-ingestão-inep">Ingestão INEP</a>
</p>

<p>
  <img src="https://img.shields.io/badge/Next.js-16.5-09090B?style=flat-square&logo=next.js&logoColor=white" alt="Next.js 16.5" />
  <img src="https://img.shields.io/badge/React-19.3-1450F5?style=flat-square&logo=react&logoColor=white" alt="React 19.3" />
  <img src="https://img.shields.io/badge/TypeScript-5-3B82F6?style=flat-square&logo=typescript&logoColor=white" alt="TypeScript 5" />
  <img src="https://img.shields.io/badge/Tailwind_CSS-4.3-09090B?style=flat-square&logo=tailwindcss&logoColor=38BDF8" alt="Tailwind CSS 4.3" />
  <img src="https://img.shields.io/badge/Supabase-Postgres_%2B_Auth-00B517?style=flat-square&logo=supabase&logoColor=white" alt="Supabase" />
  <img src="https://img.shields.io/badge/Gemini_AI-Corretor_%26_Tutor-FFD000?style=flat-square&logo=googlegemini&logoColor=141413" alt="Google Gemini AI" />
</p>

</div>

---

## 📖 Sobre o Projeto

Estudar para o ENEM não deveria parecer uma planilha cansativa nem um banco de questões genérico. O **FólioENEM** une **experiência editorial** e **engenharia pedagógica** em um só ambiente — pensado para simular o dia da prova com fidelidade, priorizar o que realmente cai para o seu curso-alvo e transformar cada erro em revisão inteligente.

### Como funciona em 3 passos

| Passo | Etapa | O que acontece na prática |
| :---: | :--- | :--- |
| **01** | **Diagnóstico ou Boletim INEP** | Suba o PDF do seu boletim do INEP (parseado localmente no navegador) ou responda a um onboarding rápido para calibrar **curso-alvo, pesos, UF e meta diária**. |
| **02** | **Prática Adaptativa** | Resolva questões oficiais filtradas por incidência e peso do curso, com **explicações do Professor IA**, **validação pelo método Feynman**, **fórmulas KaTeX** vinculadas e **revisão espaçada SM-2**. |
| **03** | **Simulado & Ingresso** | Faça provas no **Caderno Oficial paginado em 2 colunas**, escreva redações na **folha pautada de 30 linhas** com correção **C1–C5** e acompanhe onde sua nota passa no **SiSU, ProUni e UDESC**. |

---

## ✨ Funcionalidades

### 📝 Caderno Oficial & Simulados (`/simulados`)
- Layout fiel ao caderno impresso do ENEM em **2 colunas**, com **capa personalizada** e frase de identificação.
- **6 cores oficiais de caderno** distribuídas por dia de prova:
  - **1º Dia:** Azul · Amarelo · Branco · Rosa
  - **2º Dia:** Amarelo · Cinza · Azul · Verde
- **Camada de anotações** (desenho/rascunho sobre o caderno) e **zoom interativo** em imagens e gráficos.
- Estimativa de nota pela **Teoria de Resposta ao Item (TRI — modelo logístico 3PL via EAP)** com escala ENEM (0–1000) e índice de coerência pedagógica.

### ✍️ Estúdio de Redação C1–C5 (`/redacao`)
- **Folha pautada de 30 linhas** com estética fiel à prova oficial.
- **Corretor de Redação** baseado na rubrica das **5 Competências (C1–C5)** da Cartilha do Participante do INEP via Google Gemini.
- **Transcrição de redação manuscrita** por imagem (`/api/ai/transcribe-essay`).
- Acervo de **temas oficiais** e **redações Nota 1000** comentadas + análise de DNA de escrita (`/historico`).

### 🧠 Estudo Inteligente & Revisão (`/estudar`, `/revisao`, `/formulas`)
- Questões oficiais de **2009 a 2026** (Regular, PPL e Digital) com renderização **Markdown + KaTeX**.
- **Professor IA** (`/api/ai/explain`) para destrinchar alternativas e raciocínios passo a passo.
- **Validação Feynman** (`/api/ai/feynman`): explique com suas palavras e receba feedback imediato.
- **Flashcards com algoritmo SM-2** (intervalos dinâmicos por avaliação: *Errei*, *Difícil*, *Bom*, *Fácil*).
- **Catálogo de Fórmulas KaTeX** vinculadas diretamente aos tópicos cobrados.
- **Timer Pomodoro** integrado no workspace para sessões de foco.

### 🎯 Estratégia, Histórico & Guia (`/dashboard`, `/ingresso`, `/historico`, `/guia`)
- **Dashboard analítico** com gráficos de domínio por área/assunto (Recharts).
- **Simulador de Ingresso** com cálculo ponderado de notas e cortes do **SiSU, ProUni e UDESC**.
- **Parser de Boletim INEP** client-side via `pdfjs-dist` (`src/lib/parsers/inep-participant.ts`).
- **Guia Oficial INEP** reunindo links, cronogramas e orientações confiáveis em um só lugar.
- **PWA** instalável (`public/manifest.webmanifest`) com ícones em `192x192` e `512x512`.

---

## 🎨 Identidade Visual e Temas

O FólioENEM nasce com dois temas nativos pensados para longas sessões de estudo sem fadiga visual — e uma logo geométrica que une a **dobra da folha (F)** com a **marcação do gabarito** nas cores oficiais:

- **Marcação visual da logo:** Quadrado arredondado em **Azul ENEM**, letra **F** em branco e pontos de gabarito em **Verde** e **Amarelo**.
- **Tipografia:** `Plus Jakarta Sans` (títulos) · `Inter` (interface) · `JetBrains Mono` (números/dados) · `Arial / Helvetica` (exclusiva no Caderno Oficial).

### Paleta Principal

| Token | Blackout Studio *(Padrão)* | Papel Oficial *(Claro)* | Função |
| :--- | :---: | :---: | :--- |
| **Background** | `#09090B` | `#FAFAF8` | Fundo principal da aplicação |
| **Card / Surface** | `#111114` | `#FFFFFF` | Cartões, painéis e modais |
| **Border** | `#242429` | `#E2E0D8` | Divisórias sutis e pauta da redação |
| **ENEM Blue (Primary)** | `#3B82F6` | `#1450F5` | Ações principais, foco e marca |
| **ENEM Green** | `#00B517` | `#00B517` | Acertos, domínio e aprovação |
| **ENEM Yellow** | `#FFD000` | `#FFD000` | Destaques, alertas e atenção |
| **ENEM Red** | `#EF4444` | `#EF4444` | Erros, revisão urgente e ações destrutivas |

### Cores do Caderno Oficial

| Azul | Amarelo | Branco | Rosa | Verde | Cinza |
| :---: | :---: | :---: | :---: | :---: | :---: |
| `#2B9ED8` | 1º e 2º Dia | 1º Dia | 1º Dia | 2º Dia | 2º Dia |

---

## 🏗️ Arquitetura

```mermaid
flowchart LR
    U["Estudante (Web / PWA)"] --> N["Next.js 16 App Router<br/>(React 19 + Tailwind v4)"]
    N --> SA["Server Actions & API Routes<br/>(/api/ai/*, /api/workspace/*)"]
    N --> PDF["Parser PDF Client-Side<br/>(pdfjs-dist)"]
    SA --> SB["Supabase<br/>(Auth OAuth + Postgres + Storage)"]
    SA --> AI["Google Gemini API<br/>(Explicação, Feynman, Redação C1-C5)"]
    PY["Pipeline Python<br/>(PyMuPDF / INEP PDFs)"] --> SB
```

### Estrutura de Pastas

```text
folioenem/
├── public/                     # PWA manifest, ícones (192/512) e worker pdfjs
├── scripts/
│   ├── ingest/                 # Extrator Python (PyMuPDF), seed SQL e sync de imagens
│   ├── sync-cutoffs.ts         # Sincronização de notas de corte
│   └── test-inep-parser.ts     # Testes do parser de boletim do INEP
├── src/
│   ├── app/
│   │   ├── (app)/              # Área autenticada: dashboard, estudar, simulados,
│   │   │                       # redacao, revisao, formulas, ingresso, historico,
│   │   │                       # guia, onboarding, perfil
│   │   ├── actions/            # Server Actions (study, simulation, essay, review...)
│   │   ├── api/                # Rotas de IA (explain, feynman, grade/transcribe-essay),
│   │   │                       # questões, admission e bootstrap do workspace
│   │   ├── auth/               # Callback OAuth Google e página de erro
│   │   ├── globals.css         # Tokens de tema (Blackout Studio & Papel Oficial) + KaTeX
│   │   ├── icon.svg            # Logo oficial do FólioENEM
│   │   └── page.tsx            # Landing page editorial com estatísticas em tempo real
│   ├── components/             # Módulos por domínio (simulation, essay, study,
│   │                           # dashboard, history, admission, guide, shell, ui...)
│   └── lib/
│       ├── admission/          # Calculadora de notas e cortes
│       ├── ai/                 # Cliente Gemini, rubrica C1-C5 e rate limit
│       ├── booklet/            # Paginação em 2 colunas e temas dos cadernos
│       ├── parsers/            # Parser de boletim INEP e utilitários PDF
│       ├── pedagogy/           # TRI 3PL, SM-2, domínio, incidência e análise de redação
│       ├── store/              # Estado global do workspace
│       ├── supabase/           # Clientes server/client/middleware e guards de auth
│       └── workspace/          # Bootstrap, pesos por curso e tipos
└── .env.example                # Modelo de variáveis de ambiente
```

---

## 🛠️ Stack Técnica

| Camada | Tecnologias |
| :--- | :--- |
| **Framework & UI** | Next.js `16.5.3` (App Router), React `19.3.1`, TypeScript `5`, Tailwind CSS `4.3.3` |
| **Componentes & Animação** | shadcn/ui (`4.24`), `@base-ui/react`, `lucide-react`, `framer-motion` |
| **Conteúdo Científico** | `react-markdown`, `remark-math`, `remark-gfm`, `rehype-katex`, `katex` |
| **Dados & Visualização** | `recharts` `3.11`, `pdfjs-dist` `6.5`, `zod` `4.6` |
| **Backend & Banco** | Supabase (`@supabase/supabase-js`, `@supabase/ssr`) — Auth Google, PostgreSQL, Storage |
| **Inteligência Artificial** | Google GenAI SDK (`@google/genai`) — Professor IA, Feynman, Corretor e Transcrição |
| **Ingestão de Dados** | Python + PyMuPDF (`scripts/ingest/import_inep_pdf.py`) |

---

## 🚀 Como Rodar Localmente

### Pré-requisitos
- **Node.js 20+** e `npm`
- Um projeto no **Supabase** (com Auth Google configurado e tabelas do catálogo)
- Uma chave da **Google Gemini API** (opcional para navegar, obrigatória para os recursos de IA)
- **Python 3 + `pymupdf`** *(apenas se for rodar a ingestão de novos PDFs do INEP)*

### Passo a passo

1. **Clone o repositório e instale as dependências:**
   ```bash
   git clone https://github.com/jefheee/folio.git
   cd folio
   npm install
   ```

2. **Configure as variáveis de ambiente:**
   ```bash
   cp .env.example .env.local
   ```
   Preencha o `.env.local`:
   ```env
   NEXT_PUBLIC_SUPABASE_URL=https://seu-projeto.supabase.co
   NEXT_PUBLIC_SUPABASE_ANON_KEY=sua-chave-anon-publica
   GEMINI_API_KEY=sua-chave-gemini
   SUPABASE_SERVICE_ROLE_KEY= # Opcional — apenas scripts locais (nunca com NEXT_PUBLIC_)
   NEXT_PUBLIC_SITE_URL=http://localhost:3000
   ```

3. **Inicie o servidor de desenvolvimento:**
   ```bash
   npm run dev
   ```
   Acesse **`http://localhost:3000`** no navegador.

### Scripts disponíveis

| Comando | Descrição |
| :--- | :--- |
| `npm run dev` | Inicia o servidor Next.js em modo desenvolvimento |
| `npm run build` | Gera o build de produção |
| `npm run start` | Executa o servidor de produção após o build |
| `npm run lint` | Executa verificação ESLint |
| `npm run ingest` | Executa o extrator Python `scripts/ingest/import_inep_pdf.py` |

---

## 📥 Pipeline de Ingestão INEP

O FólioENEM conta com scripts dedicados para importar cadernos oficiais diretamente dos PDFs do INEP (veja o guia completo em [`scripts/ingest/README.md`](scripts/ingest/README.md)):

```bash
pip install pymupdf

# 1. Extrair questões e gabarito de um Caderno Azul + Gabarito oficial
python scripts/ingest/import_inep_pdf.py \
  --year 2025 \
  --day 1 \
  --app regular \
  --prova scripts/ingest/pdfs/2025_d1_azul.pdf \
  --gabarito scripts/ingest/pdfs/2025_d1_gabarito.pdf \
  --out scripts/ingest/output/2025_d1_regular.json

# 2. (Opcional) Espelhar imagens extraídas no bucket question-images do Supabase Storage
npx tsx scripts/ingest/sync_images_to_storage.ts scripts/ingest/output/img_2025_regular_d1
```

---

## 🔒 Segurança e Boas Práticas

- **Chaves sensíveis server-only:** `GEMINI_API_KEY` e `SUPABASE_SERVICE_ROLE_KEY` nunca são expostas ao cliente (`NEXT_PUBLIC_`).
- **Sanitização de prompts:** Entradas enviadas à IA (como redações e notas Feynman) passam por sanitização de delimitadores XML e caracteres de controle em `src/lib/ai/gemini.ts`.
- **Rate limiting:** Endpoints de IA protegidos contra abuso via `src/lib/ai/rate-limit.ts`.
- **Autenticação obrigatória:** Helpers dedicados (`src/lib/supabase/require-user.ts`) protegem Server Actions e rotas privadas.
- **Processamento local:** O PDF do boletim do participante do INEP é lido no próprio navegador via `pdfjs-dist`.

---

## 📄 Licença

Projeto de uso privado/educacional. As questões, cadernos e gabaritos oficiais pertencem ao **INEP / Ministério da Educação**.

<div align="center">
  <br />
  <img src="src/app/icon.svg" alt="FólioENEM" width="28" height="28" />
  <p><sub>Feito com foco editorial e precisão pedagógica · <strong>FólioENEM</strong></sub></p>
</div>
