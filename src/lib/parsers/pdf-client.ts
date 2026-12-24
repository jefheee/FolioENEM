"use client";

interface PdfTextItemLike {
  str?: string;
  transform?: number[];
  hasEOL?: boolean;
}

/**
 * Extrai texto de um arquivo PDF no navegador usando pdfjs-dist,
 * preservando a ordem visual das linhas por coordenada Y.
 * 100% determinístico e sem dependência de IA.
 */
export async function extractTextFromPdfFile(file: File): Promise<string> {
  if (typeof window === "undefined") {
    throw new Error("A leitura de PDF só pode ser executada no navegador.");
  }

  const pdfjs = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";

  const buffer = await file.arrayBuffer();
  const loadingTask = pdfjs.getDocument({ data: new Uint8Array(buffer) });
  const pdf = await loadingTask.promise;

  const pageTexts: string[] = [];

  for (let pageNum = 1; pageNum <= pdf.numPages; pageNum += 1) {
    const page = await pdf.getPage(pageNum);
    const content = await page.getTextContent();

    const lines: Array<{ y: number; items: Array<{ x: number; text: string }> }> = [];

    for (const rawItem of content.items) {
      const item = rawItem as PdfTextItemLike;
      const str = (item.str ?? "").trim();
      if (!str) continue;

      const x = Array.isArray(item.transform) ? Number(item.transform[4] ?? 0) : 0;
      const y = Array.isArray(item.transform) ? Number(item.transform[5] ?? 0) : 0;

      // Agrupa itens na mesma linha visual (tolerância de ~3pt na coordenada Y)
      const existingLine = lines.find((line) => Math.abs(line.y - y) <= 3.5);
      if (existingLine) {
        existingLine.items.push({ x, text: str });
      } else {
        lines.push({ y, items: [{ x, text: str }] });
      }
    }

    // Ordena linhas de cima para baixo (Y maior primeiro no sistema de coordenadas PDF)
    lines.sort((a, b) => b.y - a.y);

    const formattedLines = lines.map((line) => {
      line.items.sort((a, b) => a.x - b.x);
      return line.items.map((it) => it.text).join(" ");
    });

    pageTexts.push(formattedLines.join("\n"));
  }

  return pageTexts.join("\n\n").trim();
}
