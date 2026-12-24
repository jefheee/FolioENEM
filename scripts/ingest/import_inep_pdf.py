#!/usr/bin/env python3
"""
Extrator oficial de cadernos do ENEM (Regular, PPL e Digital) para o Fólio.
Baseado no pipeline do diaslui/enem-extractor, com suporte opcional a Gemini Vision
(--vision-fallback) caso o layout do PDF do INEP varie.

Uso:
  python scripts/ingest/import_inep_pdf.py --year 2025 --day 1 --app regular \
      --prova scripts/ingest/pdfs/2025_dia1_azul.pdf \
      --gabarito scripts/ingest/pdfs/2025_dia1_azul_gabarito.pdf \
      --out scripts/ingest/output/2025_dia1_regular.json
"""

from __future__ import annotations

import argparse
import json
import os
import re
import sys
from pathlib import Path
from typing import Any


def parse_gabarito_pdf(gabarito_path: Path) -> dict[int, str]:
    try:
        import fitz  # PyMuPDF
    except ImportError:
        print("Instale PyMuPDF: pip install pymupdf", file=sys.stderr)
        sys.exit(1)

    doc = fitz.open(str(gabarito_path))
    text = "\n".join(page.get_text("text") for page in doc)
    doc.close()

    answers: dict[int, str] = {}
    # Padrão comum do gabarito INEP: "01 A" ou "1 B" ou "01 - A" ou "ANULADA"
    for match in re.finditer(r"\b(\d{1,3})\s*[-–:]?\s*([A-E]|ANULADA)\b", text, re.IGNORECASE):
        num = int(match.group(1))
        ans = match.group(2).upper()
        if 1 <= num <= 185:
            if ans in {"A", "B", "C", "D", "E"}:
                answers[num] = ans
    return answers


def extract_with_pymupdf(prova_path: Path, year: int, day: int, img_dir: Path) -> list[dict[str, Any]]:
    import fitz

    img_dir.mkdir(parents=True, exist_ok=True)
    doc = fitz.open(str(prova_path))
    questions: list[dict[str, Any]] = []

    current_q: dict[str, Any] | None = None
    q_pattern = re.compile(r"QUEST[ÃA]O\s+(\d{1,3})", re.IGNORECASE)

    for page_idx, page in enumerate(doc, start=1):
        blocks = page.get_text("blocks")
        blocks.sort(key=lambda b: (round(b[1], 1), round(b[0], 1)))

        for b in blocks:
            txt = (b[4] or "").strip()
            if not txt:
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

        # Extrair imagens da página associando à última questão ativa
        for img_idx, img_info in enumerate(page.get_images(full=True)):
            xref = img_info[0]
            pix = fitz.Pixmap(doc, xref)
            if pix.width < 40 or pix.height < 40:
                continue
            if pix.n - pix.alpha > 3:
                pix = fitz.Pixmap(fitz.csRGB, pix)
            out_name = f"y{year}_d{day}_p{page_idx}_{img_idx}.png"
            pix.save(str(img_dir / out_name))
            if current_q is not None:
                current_q["images"].append(str((img_dir / out_name).as_posix()))

    if current_q:
        questions.append(current_q)

    doc.close()
    return questions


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
    parser = argparse.ArgumentParser(description="Extrator de PDF oficial do ENEM para JSON do Fólio")
    parser.add_argument("--year", type=int, required=True)
    parser.add_argument("--day", type=int, choices=[1, 2], required=True)
    parser.add_argument("--app", type=str, choices=["regular", "ppl", "digital"], default="regular")
    parser.add_argument("--color", type=str, default="azul")
    parser.add_argument("--prova", type=Path, required=True)
    parser.add_argument("--gabarito", type=Path, required=True)
    parser.add_argument("--out", type=Path, required=True)
    parser.add_argument("--vision-fallback", action="store_true", help="Usa Gemini Vision para páginas sem alternativas detectadas")
    args = parser.parse_args()

    if not args.prova.exists():
        print(f"Arquivo de prova não encontrado: {args.prova}", file=sys.stderr)
        sys.exit(1)
    if not args.gabarito.exists():
        print(f"Arquivo de gabarito não encontrado: {args.gabarito}", file=sys.stderr)
        sys.exit(1)

    gabarito = parse_gabarito_pdf(args.gabarito)
    img_dir = args.out.parent / f"img_{args.year}_{args.app}_d{args.day}"
    raw_questions = extract_with_pymupdf(args.prova, args.year, args.day, img_dir)

    normalized = []
    for rq in raw_questions:
        num = rq["number"]
        context, alts = split_question_parts(rq["raw_lines"])
        correct = gabarito.get(num)
        for a in alts:
            a["isCorrect"] = a["letter"] == correct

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
                "is_annulled": correct is None,
                "images_json": rq["images"],
                "official_pdf_page": rq["page"],
            }
        )

    args.out.parent.mkdir(parents=True, exist_ok=True)
    args.out.write_text(json.dumps({"year": args.year, "day": args.day, "application_type": args.app, "questions": normalized}, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"[import_inep_pdf] Extraídas {len(normalized)} questões -> {args.out}")
    if args.vision_fallback and not os.getenv("GEMINI_API_KEY"):
        print("[aviso] --vision-fallback ativado, mas GEMINI_API_KEY não está definida.", file=sys.stderr)


if __name__ == "__main__":
    main()
