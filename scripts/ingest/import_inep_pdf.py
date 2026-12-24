#!/usr/bin/env python3
"""
Extrator oficial de cadernos do ENEM (Regular, PPL e Digital) para o Fólio.

Suporta:
- --gabarito opcional (se omitido, gera gabarito_pendente: true e correct_option: null)
- Detecção de textos-base compartilhados ("Texto para as Questões de XX a YY") -> shared_passage_id
- Atribuição de booklet_page
- Extração de imagens/charges filtrando logos repetidos de cabeçalho/rodapé e códigos de barras
- Extração da Proposta de Redação (essay_theme e essay_supporting_texts)

Uso:
  python scripts/ingest/import_inep_pdf.py --year 2026 --day 1 --app regular \
      --color azul --prova 2026_PV_impresso_D1_CD1.pdf \
      --out scripts/ingest/output/2026_dia1_azul.json
"""

from __future__ import annotations

import argparse
import json
import os
import re
import sys
from collections import Counter
from pathlib import Path
from typing import Any


def parse_gabarito_pdf(gabarito_path: Path) -> dict[int, str | None]:
    try:
        import fitz  # PyMuPDF
    except ImportError:
        print("Instale PyMuPDF: pip install pymupdf", file=sys.stderr)
        sys.exit(1)

    doc = fitz.open(str(gabarito_path))
    text = "\n".join(page.get_text("text") for page in doc)
    doc.close()

    answers: dict[int, str | None] = {}
    for match in re.finditer(
        r"\b(\d{1,3})\s*[-–:]?\s*([A-E]|ANULADA)\b", text, re.IGNORECASE
    ):
        num = int(match.group(1))
        ans = match.group(2).upper()
        if 1 <= num <= 185:
            answers[num] = ans if ans in {"A", "B", "C", "D", "E"} else None
    return answers


def extract_essay_proposal(page_text: str) -> tuple[str | None, list[dict[str, Any]]]:
    """Extrai o tema e os textos motivadores (TEXTO 1..5) da página PROPOSTA DE REDAÇÃO."""
    theme: str | None = None
    theme_match = re.search(
        r"sobre o tema\s*[“\"]([^”\"]+)[”\"]", page_text, re.IGNORECASE | re.DOTALL
    )
    if theme_match:
        theme = re.sub(r"\s+", " ", theme_match.group(1)).strip()

    supporting_texts: list[dict[str, Any]] = []
    text_splits = list(
        re.finditer(r"(?:^|\n)\s*(TEXTO\s+[1-5])\b", page_text, re.IGNORECASE)
    )
    for idx, m in enumerate(text_splits):
        label = m.group(1).upper().strip()
        start = m.end()
        end = text_splits[idx + 1].start() if idx + 1 < len(text_splits) else len(page_text)
        block = page_text[start:end].strip()

        lines = [ln.strip() for ln in block.splitlines() if ln.strip()]
        citation: str | None = None
        if lines and (
            re.match(r"^[A-ZÁÉÍÓÚÂÊÔÃÕÇ]{2,},", lines[-1])
            or "Disponível em:" in lines[-1]
            or "Acesso em:" in lines[-1]
        ):
            citation = lines.pop()

        supporting_texts.append(
            {
                "label": label,
                "body": "\n".join(lines).strip(),
                "citation": citation,
                "image": None,
            }
        )

    return theme, supporting_texts


def extract_with_pymupdf(
    prova_path: Path, year: int, day: int, img_dir: Path
) -> tuple[list[dict[str, Any]], str | None, list[dict[str, Any]]]:
    try:
        import fitz  # PyMuPDF
    except ImportError:
        print("Instale PyMuPDF: pip install pymupdf", file=sys.stderr)
        sys.exit(1)

    img_dir.mkdir(parents=True, exist_ok=True)
    doc = fitz.open(str(prova_path))

    # Contar xrefs de imagens repetidas em várias páginas (logos INEP/enem, barras)
    xref_page_count: Counter[int] = Counter()
    for page in doc:
        seen_on_page = set()
        for img_info in page.get_images(full=True):
            xref = img_info[0]
            if xref not in seen_on_page:
                xref_page_count[xref] += 1
                seen_on_page.add(xref)

    questions: list[dict[str, Any]] = []
    current_q: dict[str, Any] | None = None
    essay_theme: str | None = None
    essay_supporting_texts: list[dict[str, Any]] = []

    q_pattern = re.compile(r"QUEST[ÃA]O\s+(\d{1,3})", re.IGNORECASE)
    shared_pattern = re.compile(
        r"Texto\s+para\s+as\s+Quest[õo]es\s+de\s+(\d{1,3})\s+a\s+(\d{1,3})",
        re.IGNORECASE,
    )

    # Mapa: numero_questao -> (shared_passage_id, texto_compartilhado)
    shared_ranges: list[tuple[int, int, str, str]] = []

    for page_idx, page in enumerate(doc, start=1):
        page_text = page.get_text("text") or ""
        page_rect = page.rect

        # Detectar Proposta de Redação
        if re.search(r"PROPOSTA\s+DE\s+REDA[ÇC][ÃA]O", page_text, re.IGNORECASE):
            parsed_theme, parsed_texts = extract_essay_proposal(page_text)
            if parsed_theme:
                essay_theme = parsed_theme
            if parsed_texts:
                essay_supporting_texts = parsed_texts
            continue

        # Ignorar página de Instruções / Rascunho da Redação
        if re.search(r"INSTRU[ÇC][ÕO]ES\s+PARA\s+A\s+REDA[ÇC][ÃA]O", page_text, re.IGNORECASE):
            continue

        # Detectar página de Texto Compartilhado
        sp_match = shared_pattern.search(page_text)
        if sp_match and not q_pattern.search(page_text):
            q_start = int(sp_match.group(1))
            q_end = int(sp_match.group(2))
            sp_id = f"y{year}_d{day}_q{q_start}_{q_end}"
            shared_ranges.append((q_start, q_end, sp_id, page_text.strip()))
            continue

        blocks = page.get_text("blocks")
        # Ordenar por coluna (esquerda < meia página, direita >= meia página) e depois Y
        mid_x = page_rect.width / 2
        blocks.sort(key=lambda b: (0 if b[0] < mid_x - 20 else 1, round(b[1], 1)))

        for b in blocks:
            txt = (b[4] or "").strip()
            if not txt:
                continue
            # Ignorar cabeçalho/rodapé padrão
            if b[1] < 55 or b[3] > page_rect.height - 40:
                continue

            m = q_pattern.search(txt)
            if m:
                if current_q:
                    questions.append(current_q)
                num = int(m.group(1))
                current_q = {
                    "number": num,
                    "page": page_idx,
                    "raw_lines": [],
                    "images": [],
                }
            elif current_q is not None:
                current_q["raw_lines"].append(txt)

        # Extrair imagens da página filtrando logos repetidos e códigos de barras
        for img_idx, img_info in enumerate(page.get_images(full=True)):
            xref = img_info[0]
            if xref_page_count[xref] >= 3:
                continue
            pix = fitz.Pixmap(doc, xref)
            if pix.width < 55 or pix.height < 55:
                continue
            aspect = pix.width / max(1, pix.height)
            if aspect > 5.5:
                continue
            if pix.n - pix.alpha > 3:
                pix = fitz.Pixmap(fitz.csRGB, pix)
            out_name = f"y{year}_d{day}_p{page_idx}_{img_idx}.png"
            pix.save(str(img_dir / out_name))
            if current_q is not None:
                current_q["images"].append(str((img_dir / out_name).as_posix()))

    if current_q:
        questions.append(current_q)

    # Associar shared_passage_id às questões no intervalo
    for q in questions:
        q_num = q["number"]
        q["shared_passage_id"] = None
        for q_start, q_end, sp_id, sp_text in shared_ranges:
            if q_start <= q_num <= q_end:
                q["shared_passage_id"] = sp_id
                if q_num == q_start:
                    q["raw_lines"] = [sp_text, *q["raw_lines"]]
                break

    doc.close()
    return questions, essay_theme, essay_supporting_texts


def split_question_parts(raw_lines: list[str]) -> tuple[str, list[dict[str, Any]]]:
    joined = "\n".join(raw_lines)
    alt_pattern = re.compile(r"(?:^|\n)\s*([A-E])\s*[\)\.]?\s+", re.MULTILINE)
    matches = list(alt_pattern.finditer(joined))

    if len(matches) < 5:
        return joined.strip(), []

    context = joined[: matches[0].start()].strip()
    alts: list[dict[str, Any]] = []
    for idx, m in enumerate(matches[:5]):
        letter = m.group(1).upper()
        start = m.end()
        end = matches[idx + 1].start() if idx + 1 < len(matches) else len(joined)
        text = joined[start:end].strip()
        alts.append({"letter": letter, "text": text, "file": None, "isCorrect": False})
    return context, alts


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Extrator de PDF oficial do ENEM para JSON do Fólio"
    )
    parser.add_argument("--year", type=int, required=True)
    parser.add_argument("--day", type=int, choices=[1, 2], required=True)
    parser.add_argument(
        "--app", type=str, choices=["regular", "ppl", "digital"], default="regular"
    )
    parser.add_argument("--color", type=str, default="azul")
    parser.add_argument("--prova", type=Path, required=True)
    parser.add_argument(
        "--gabarito",
        type=Path,
        required=False,
        default=None,
        help="Opcional. Se omitido, gera correct_option=null e gabarito_pendente=true",
    )
    parser.add_argument("--out", type=Path, required=True)
    parser.add_argument(
        "--vision-fallback",
        action="store_true",
        help="Usa Gemini Vision para páginas sem alternativas detectadas",
    )
    args = parser.parse_args()

    if not args.prova.exists():
        print(f"Arquivo de prova não encontrado: {args.prova}", file=sys.stderr)
        sys.exit(1)

    gabarito_pendente = True
    gabarito: dict[int, str | None] = {}
    if args.gabarito is not None:
        if not args.gabarito.exists():
            print(f"Arquivo de gabarito não encontrado: {args.gabarito}", file=sys.stderr)
            sys.exit(1)
        gabarito = parse_gabarito_pdf(args.gabarito)
        gabarito_pendente = False

    img_dir = args.out.parent / f"img_{args.year}_{args.app}_d{args.day}"
    raw_questions, essay_theme, essay_supporting_texts = extract_with_pymupdf(
        args.prova, args.year, args.day, img_dir
    )

    normalized = []
    for rq in raw_questions:
        num = rq["number"]
        context, alts = split_question_parts(rq["raw_lines"])
        correct = None if gabarito_pendente else gabarito.get(num)
        for a in alts:
            a["isCorrect"] = bool(correct and a["letter"] == correct)

        if args.day == 1:
            area = "LC" if num <= 45 else "CH"
        else:
            area = "CN" if num <= 135 else "MT"

        normalized.append(
            {
                "year": args.year,
                "application_type": args.app,
                "day": args.day,
                "booklet_color": args.color,
                "number": num,
                "area": area,
                "context_md": context,
                "statement_md": "",
                "alternatives_json": alts,
                "correct_option": correct,
                "is_annulled": False if gabarito_pendente else (correct is None),
                "images_json": rq["images"],
                "shared_passage_id": rq["shared_passage_id"],
                "booklet_page": rq["page"],
                "official_pdf_page": rq["page"],
            }
        )

    payload = {
        "year": args.year,
        "day": args.day,
        "application_type": args.app,
        "booklet_theme": args.color,
        "gabarito_pendente": gabarito_pendente,
        "essay_theme": essay_theme,
        "essay_supporting_texts": essay_supporting_texts,
        "questions": normalized,
    }

    args.out.parent.mkdir(parents=True, exist_ok=True)
    args.out.write_text(
        json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8"
    )
    print(
        f"[import_inep_pdf] Extraídas {len(normalized)} questões "
        f"(gabarito_pendente={gabarito_pendente}) -> {args.out}"
    )
    if args.vision_fallback and not os.getenv("GEMINI_API_KEY"):
        print(
            "[aviso] --vision-fallback ativado, mas GEMINI_API_KEY não está definida.",
            file=sys.stderr,
        )


if __name__ == "__main__":
    main()
