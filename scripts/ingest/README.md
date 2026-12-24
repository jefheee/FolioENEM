# Pipeline de Ingestão de Provas ENEM (2009–2026 Regular + PPL + Digital)

## 1. Seed Inicial (já executado)
- `npx tsx scripts/ingest/seed_to_supabase.ts --mode=sql`
- Gera os lotes SQL idempotentes a partir de `_refs/enem-api`, `_refs/enem-extractor/provas/2024`, `_refs/openem` (classificação de assuntos, flashcards, fórmulas) e `_refs/corretor-enem` (temas e redações nota 1000).

## 2. Importar Provas Recentes (2025, 2026, PPL, Digital) via PDF do INEP
1. Baixe o Caderno Azul (`prova.pdf`) e o Gabarito (`gabarito.pdf`) no portal oficial do INEP:
   `https://www.gov.br/inep/pt-br/areas-de-atuacao/avaliacao-e-exames-educacionais/enem/provas-e-gabaritos`
2. Salve os PDFs em `scripts/ingest/pdfs/` (pasta ignorada pelo Git).
3. Instale a dependência Python:
   `pip install pymupdf`
4. Execute o extrator:
   ```bash
   python scripts/ingest/import_inep_pdf.py --year 2025 --day 1 --app regular --prova scripts/ingest/pdfs/2025_d1_azul.pdf --gabarito scripts/ingest/pdfs/2025_d1_gabarito.pdf --out scripts/ingest/output/2025_d1_regular.json
   ```
5. Opcionalmente, envie as imagens extraídas para o bucket `question-images` no Supabase Storage:
   ```bash
   npx tsx scripts/ingest/sync_images_to_storage.ts scripts/ingest/output/img_2025_regular_d1
   ```
