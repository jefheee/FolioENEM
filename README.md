<div align="center">

<img src="src/app/icon.svg" alt="FólioENEM" width="72" height="72" />

# FólioENEM

Plataforma de preparação para o ENEM com acervo oficial 2009–2026 (Regular, PPL e Digital), simulados em caderno paginado de 2 colunas, revisão espaçada SM-2, estimativa TRI (3PL), simulador de notas de corte (SiSU, ProUni e UDESC) e correção de redação C1–C5 via Google Gemini.

[Funcionalidades](#funcionalidades) · [Arquitetura](#arquitetura) · [Stack](#stack) · [Instalação](#instalação) · [Ingestão INEP](#ingestão-inep)

</div>

<p align="center">
  <img src="docs/screenshots/landing.png" alt="Tela inicial do FólioENEM" width="100%" />
</p>

---

## Sobre

O FólioENEM reúne prática de questões oficiais, simulados fiéis ao caderno impresso, redação com folha pautada de 30 linhas e cálculo de notas de corte em um único ambiente. O fluxo é baseado em três etapas:

1. **Diagnóstico:** importe o PDF do boletim do INEP (processado localmente no navegador) ou responda ao onboarding para definir curso-alvo, pesos, UF e meta diária.
2. **Prática:** resolva questões oficiais filtradas por incidência e peso do curso, com explicações via IA, validação pelo método Feynman, fórmulas KaTeX e flashcards com revisão espaçada SM-2.
3. **Simulado e ingresso:** realize provas no caderno em 2 colunas, escreva redações corrigidas nas 5 competências (C1–C5) e compare sua nota no SiSU, ProUni e UDESC.

---

## Funcionalidades

### Caderno Oficial e Simulados (`/simulados`)
- Paginação fiel ao caderno impresso em 2 colunas com capa personalizada.
- Camada de anotações e rascunhos diretamente sobre a página, além de zoom em imagens e gráficos.
- Estimativa de nota pela Teoria de Resposta ao Item (modelo logístico 3PL via EAP) na escala 0–1000.

### Redação (`/redacao`)
- Folha pautada de 30 linhas.
- Correção baseada nas competências C1–C5 da Cartilha do Participante do INEP via Google Gemini.
- Transcrição de redação manuscrita a partir de imagem (`/api/ai/transcribe-essay`).
- Acervo de temas oficiais e redações Nota 1000 comentadas.

### Estudo e Revisão (`/estudar`, `/revisao`, `/formulas`)
- Questões oficiais de 2009 a 2026 (Regular, PPL e Digital) com suporte a Markdown e KaTeX.
- Explicações passo a passo via IA (`/api/ai/explain`) e validação Feynman (`/api/ai/feynman`).
- Flashcards com algoritmo SM-2 (intervalos ajustados por avaliação).
- Catálogo de fórmulas KaTeX vinculadas aos tópicos cobrados.
- Timer Pomodoro integrado.

### Dashboard, Ingresso e Guia (`/dashboard`, `/ingresso`, `/historico`, `/guia`)
- Gráficos de domínio por área e assunto (Recharts).
- Simulador de notas com pesos e cortes do SiSU, ProUni e UDESC.
- Leitura client-side do PDF do boletim do INEP (`pdfjs-dist`).
- Guia com links oficiais e orientações do INEP.
- Suporte a PWA (`public/manifest.webmanifest`).

---

## Arquitetura

```mermaid
flowchart LR
    U[Estudante] --> N[Next.js 16 App Router]
    N --> SA[Server Actions e API Routes]
    N --> PDF[Parser PDF Client-Side]
    SA --> SB[Supabase: Auth, Postgres, Storage]
    SA --> AI[Google Gemini API]
    PY[Pipeline Python PyMuPDF] --> SB
```

```text
folioenem/
├── public/                 # Manifest PWA, ícones e worker do pdfjs
├── scripts/
│   ├── ingest/             # Extrator Python (PyMuPDF), seed SQL e sync de imagens
│   ├── sync-cutoffs.ts     # Sincronização de notas de corte
│   └── test-inep-parser.ts # Teste do parser do boletim INEP
├── src/
│   ├── app/
│   │   ├── (app)/          # Área autenticada (dashboard, estudar, simulados,
│   │   │                   # redacao, revisao, formulas, ingresso, historico,
│   │   │                   # guia, onboarding, perfil)
│   │   ├── actions/        # Server Actions
│   │   ├── api/            # Rotas de IA, questões, ingresso e bootstrap
│   │   ├── auth/           # Callback OAuth Google e página de erro
│   │   ├── icon.svg        # Logo
│   │   └── page.tsx        # Landing page
│   ├── components/         # Componentes por módulo
│   └── lib/                # TRI, SM-2, parser INEP, cliente Gemini e Supabase
└── .env.example
```

---

## Stack

| Camada | Tecnologias |
| :--- | :--- |
| **Framework** | Next.js `16.5.3` (App Router), React `19.3.1`, TypeScript `5`, Tailwind CSS `4.3.3` |
| **UI e ícones** | shadcn/ui, `@base-ui/react`, `lucide-react`, `framer-motion` |
| **Matemática e gráficos** | `react-markdown`, `remark-math`, `remark-gfm`, `rehype-katex`, `katex`, `recharts` |
| **PDF e validação** | `pdfjs-dist` `6.5`, `zod` `4.6` |
| **Backend e dados** | Supabase (`@supabase/supabase-js`, `@supabase/ssr`) |
| **IA** | Google GenAI SDK (`@google/genai`) |
| **Ingestão** | Python + PyMuPDF |

---

## Instalação

### Pré-requisitos
- Node.js 20+ e npm
- Projeto Supabase com Auth Google configurado
- Chave da Google Gemini API (necessária para explicações, Feynman, correção e transcrição de redação)
- Python 3 + `pymupdf` (apenas para importar novos PDFs do INEP)

### Passo a passo

```bash
git clone https://github.com/jefheee/folio.git
cd folio
npm install
cp .env.example .env.local
```

Preencha `.env.local`:

```env
NEXT_PUBLIC_SUPABASE_URL=https://seu-projeto.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=sua-chave-anon-publica
GEMINI_API_KEY=sua-chave-gemini
SUPABASE_SERVICE_ROLE_KEY= # Opcional: apenas scripts locais (nunca com NEXT_PUBLIC_)
NEXT_PUBLIC_SITE_URL=http://localhost:3000
```

Inicie o ambiente de desenvolvimento:

```bash
npm run dev
```

Acesse `http://localhost:3000`.

### Scripts

| Comando | Descrição |
| :--- | :--- |
| `npm run dev` | Servidor de desenvolvimento |
| `npm run build` | Build de produção |
| `npm run start` | Servidor de produção |
| `npm run lint` | Verificação ESLint |
| `npm run ingest` | Extrator Python `scripts/ingest/import_inep_pdf.py` |

---

## Ingestão INEP

Instruções detalhadas em [`scripts/ingest/README.md`](scripts/ingest/README.md). Exemplo rápido:

```bash
pip install pymupdf

python scripts/ingest/import_inep_pdf.py \
  --year 2025 \
  --day 1 \
  --app regular \
  --prova scripts/ingest/pdfs/2025_d1_azul.pdf \
  --gabarito scripts/ingest/pdfs/2025_d1_gabarito.pdf \
  --out scripts/ingest/output/2025_d1_regular.json

npx tsx scripts/ingest/sync_images_to_storage.ts scripts/ingest/output/img_2025_regular_d1
```

---

## Segurança

- `GEMINI_API_KEY` e `SUPABASE_SERVICE_ROLE_KEY` são mantidas apenas no servidor.
- Entradas enviadas aos prompts de IA passam por sanitização em `src/lib/ai/gemini.ts`.
- Endpoints de IA utilizam rate limit (`src/lib/ai/rate-limit.ts`).
- Rotas privadas e Server Actions são protegidas via `src/lib/supabase/require-user.ts`.
- O PDF do boletim do INEP é processado no próprio navegador, sem upload do arquivo.

---

## Licença

Projeto de uso privado/educacional. As questões, cadernos e gabaritos oficiais pertencem ao INEP / Ministério da Educação.
