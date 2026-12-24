export interface FormattedQuestion {
  paragraphs: string[];
  bodyMd: string;
  references: string[];
  commandMd: string;
  hasContent: boolean;
}

const REFERENCE_LINE_RE =
  /^(Dispon[íi]vel\s+em:|Acesso\s+em:|Fonte:|Adaptado\s+de:|Refer[êe]ncia:)/i;

const REFERENCE_INLINE_RE =
  /(Dispon[íi]vel\s+em:\s*[^\n]+|Acesso\s+em:\s*[^\n]+)/i;

function isBibliographicReferenceLine(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed) return false;
  if (REFERENCE_LINE_RE.test(trimmed)) return true;
  if (/(Dispon[íi]vel\s+em:|Acesso\s+em:)/i.test(trimmed)) return true;

  const noMarkdown = trimmed.replace(/[*_`>#]/g, "").trim();
  // Ex: "CANDIDO, A. O direito à literatura. In: ..." ou "BRASIL. Ministério da..."
  if (
    /^[A-ZÁÉÍÓÚÂÊÔÃÕÇ]{2,}(?:\s+[A-ZÁÉÍÓÚÂÊÔÃÕÇ]{2,})*[,.]\s+[A-ZÁÉÍÓÚÂÊÔÃÕÇ]/.test(
      noMarkdown,
    ) &&
    (noMarkdown.includes(".") || /\bIn:\b/i.test(noMarkdown) || /\(\d{4}\)/.test(noMarkdown))
  ) {
    return true;
  }

  // Linha curta toda em caixa alta (não sendo "TEXTO I" / "TEXTO 1")
  if (
    noMarkdown.length >= 10 &&
    noMarkdown.length <= 180 &&
    noMarkdown === noMarkdown.toUpperCase() &&
    /[A-ZÁÉÍÓÚÂÊÔÃÕÇ]{4,}/.test(noMarkdown) &&
    !/^TEXTO\s+(?:\d+|[IVX]+)\b/i.test(noMarkdown)
  ) {
    return true;
  }

  return false;
}

/**
 * Quebra blocos muito longos sem parágrafo em parágrafos legíveis,
 * respeitando limites de sentenças.
 */
function splitLongParagraphs(text: string): string[] {
  const rawBlocks = text
    .split(/\n{2,}/)
    .map((b) => b.trim())
    .filter(Boolean);

  const result: string[] = [];
  for (const block of rawBlocks) {
    if (block.length <= 480 || block.includes("\n")) {
      result.push(block);
      continue;
    }

    // Divide em fronteiras de sentença para evitar paredão de texto
    const sentences = block.split(/(?<=[.!?])\s+(?=[A-ZÁÉÍÓÚÂÊÔÃÕÇ“"(\[])/);
    if (sentences.length <= 2) {
      result.push(block);
      continue;
    }

    let current = "";
    for (const s of sentences) {
      if (current && current.length + s.length > 420) {
        result.push(current.trim());
        current = s;
      } else {
        current = current ? `${current} ${s}` : s;
      }
    }
    if (current.trim()) result.push(current.trim());
  }

  return result;
}

/**
 * Tenta extrair o comando da questão a partir do final do contexto
 * quando `statement_md` vier vazio no banco.
 */
function extractCommandFromTail(text: string): {
  remainingBody: string;
  extractedCommand: string;
} {
  const trimmed = text.trim();
  if (!trimmed) return { remainingBody: "", extractedCommand: "" };

  // 1. Se todo o texto é curto (<= 260 chars) e não tem múltiplas quebras,
  // provavelmente é um enunciado direto sem texto-base.
  if (trimmed.length <= 260 && !trimmed.includes("\n\n")) {
    return { remainingBody: "", extractedCommand: trimmed };
  }

  // 2. Procura o último parágrafo ou última frase interrogativa/incompleta típica do ENEM
  const paragraphs = trimmed.split(/\n+/).map((p) => p.trim()).filter(Boolean);
  if (paragraphs.length > 1) {
    const lastP = paragraphs[paragraphs.length - 1];
    if (lastP.length <= 360) {
      return {
        remainingBody: paragraphs.slice(0, -1).join("\n\n"),
        extractedCommand: lastP,
      };
    }
  }

  // 3. Procura última sentença que termina em "?" ou é uma frase conectora sem ponto final
  const sentences = trimmed.split(/(?<=[.!?])\s+(?=[A-ZÁÉÍÓÚÂÊÔÃÕÇ“"(])/);
  if (sentences.length > 1) {
    const lastS = sentences[sentences.length - 1].trim();
    const looksLikeCommand =
      lastS.endsWith("?") ||
      lastS.endsWith(":") ||
      !/[.!]$/.test(lastS) ||
      /(assinale|indique|identifique|conclui-se|infere-se|depreende-se|corresponde|representa|evidencia|demonstra|apresenta|caracteriza|exemplifica|contribui|permite|provoca|resulta|explica|justifica)\b/i.test(
        lastS,
      );

    if (looksLikeCommand && lastS.length <= 380) {
      return {
        remainingBody: sentences.slice(0, -1).join(" "),
        extractedCommand: lastS,
      };
    }
  }

  return { remainingBody: trimmed, extractedCommand: "" };
}

/**
 * Normaliza e separa deterministicamente texto-base, referências bibliográficas
 * e comando da questão. Garante que nunca haja comando vazio quando houver texto.
 */
export function formatQuestion(raw: {
  context_md?: string | null;
  statement_md?: string | null;
}): FormattedQuestion {
  const rawContext = (raw.context_md ?? "").replace(/\r\n/g, "\n").trim();
  const rawStatement = (raw.statement_md ?? "").replace(/\r\n/g, "\n").trim();

  const references: string[] = [];
  const bodyLines: string[] = [];
  const afterRefLines: string[] = [];
  let seenReference = false;

  // Separa referências embutidas inline em blocos de texto
  const preSplitContext = rawContext.replace(
    /\s+(Dispon[íi]vel\s+em:\s*)/gi,
    "\n$1",
  );

  for (const line of preSplitContext.split("\n")) {
    const trimmed = line.trim();
    if (!trimmed) {
      if (seenReference) afterRefLines.push("");
      else bodyLines.push("");
      continue;
    }

    // Verifica se a linha tem uma referência no meio (ex: "... 2018. Esse poema...")
    const inlineMatch = trimmed.match(REFERENCE_INLINE_RE);
    if (isBibliographicReferenceLine(trimmed)) {
      // Se há texto após "(adaptado)." ou "2020." na mesma linha, separa
      const splitAfterYear = trimmed.match(
        /^(.*?\b(?:Acesso\s+em:\s*[^.]+\.|(?:\(adaptado\)|20\d{2}|19\d{2})\.))\s+([A-ZÁÉÍÓÚÂÊÔÃÕÇ].{15,})$/i,
      );
      if (splitAfterYear) {
        references.push(splitAfterYear[1].trim());
        seenReference = true;
        afterRefLines.push(splitAfterYear[2].trim());
      } else {
        references.push(trimmed);
        seenReference = true;
      }
    } else if (inlineMatch && inlineMatch.index !== undefined && inlineMatch.index > 0) {
      const before = trimmed.slice(0, inlineMatch.index).trim();
      const refPart = trimmed.slice(inlineMatch.index).trim();
      if (before) bodyLines.push(before);
      references.push(refPart);
      seenReference = true;
    } else if (seenReference) {
      afterRefLines.push(trimmed);
    } else {
      bodyLines.push(line);
    }
  }

  let bodyMd = bodyLines.join("\n").replace(/\n{3,}/g, "\n\n").trim();
  const tailAfterRef = afterRefLines.join("\n").replace(/\n{3,}/g, "\n\n").trim();
  let commandMd = rawStatement;

  if (!commandMd) {
    if (tailAfterRef) {
      // Se há texto depois da referência bibliográfica, o último parágrafo/bloco dele é o comando
      const extracted = extractCommandFromTail(tailAfterRef);
      if (extracted.extractedCommand) {
        if (extracted.remainingBody) {
          bodyMd = [bodyMd, extracted.remainingBody].filter(Boolean).join("\n\n");
        }
        commandMd = extracted.extractedCommand;
      } else {
        commandMd = tailAfterRef;
      }
    } else if (bodyMd) {
      const extracted = extractCommandFromTail(bodyMd);
      if (extracted.extractedCommand) {
        bodyMd = extracted.remainingBody;
        commandMd = extracted.extractedCommand;
      }
    }
  } else if (tailAfterRef) {
    // Se statement_md já existe, evita duplicar se tailAfterRef for idêntico
    if (tailAfterRef !== commandMd && !commandMd.includes(tailAfterRef)) {
      bodyMd = [bodyMd, tailAfterRef].filter(Boolean).join("\n\n");
    }
  }

  // Evita duplicação caso o comando também esteja no final de bodyMd
  if (commandMd && bodyMd.endsWith(commandMd)) {
    bodyMd = bodyMd.slice(0, bodyMd.length - commandMd.length).trim();
  }

  const paragraphs = splitLongParagraphs(bodyMd);
  const finalBodyMd = paragraphs.join("\n\n");
  const hasContent = Boolean(
    finalBodyMd.trim() || commandMd.trim() || references.length > 0,
  );

  return {
    paragraphs,
    bodyMd: finalBodyMd,
    references,
    commandMd: commandMd.trim(),
    hasContent,
  };
}
