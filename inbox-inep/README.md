# Inbox INEP — Provas, Gabaritos e Cartilhas

Esta pasta (`inbox-inep/`) serve como caixa de entrada local para novos PDFs oficiais do INEP (Provas, Gabaritos e Cartilhas de Redação) que serão convertidos para o formato JSON do Fólio.

## Estrutura sugerida

```text
inbox-inep/
├── provas/       # Ex.: 2026_PV_impresso_D1_CD1.pdf
├── gabaritos/    # Ex.: 2026_GB_impresso_D1_CD1.pdf (opcional)
└── redacao/      # Ex.: cartilha_redacao_2026.pdf (opcional)
```

## Pré-requisitos (Python)

Instale o PyMuPDF caso ainda não esteja disponível no seu ambiente Python:

```bash
pip install pymupdf
```

## Como rodar a ingestão (`npm run ingest`)

### 1. Prova + Gabarito oficial
```bash
npm run ingest -- --year 2026 --day 1 --app regular --color azul \
  --prova inbox-inep/provas/2026_PV_impresso_D1_CD1.pdf \
  --gabarito inbox-inep/gabaritos/2026_GB_impresso_D1_CD1.pdf \
  --out scripts/ingest/output/2026_dia1_azul.json
```

### 2. Prova recém-aplicada SEM gabarito ainda
O parâmetro `--gabarito` é **opcional**. Se omitido, o JSON gerado marca `"gabarito_pendente": true` e `"correct_option": null` nas questões para preenchimento posterior:

```bash
npm run ingest -- --year 2026 --day 1 --app regular --color azul \
  --prova 2026_PV_impresso_D1_CD1.pdf \
  --out scripts/ingest/output/2026_dia1_azul.json
```

## O que o extrator gera
- **Questões:** `number`, `area`, `context_md`, `alternatives_json`, `images_json` (filtrando logos/códigos de barras repetidos de cabeçalho/rodapé), `shared_passage_id` (quando detecta *"Texto para as Questões de XX a YY"*), e `booklet_page`.
- **Proposta de Redação (Dia 1):** `essay_theme` e `essay_supporting_texts` (`TEXTO 1`..`TEXTO 5`).
