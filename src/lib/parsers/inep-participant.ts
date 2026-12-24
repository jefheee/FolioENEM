/**
 * Parser determinístico 100% SEM IA para textos copiados da Página do Participante do INEP:
 * - Versão Impressa / Boletim de Desempenho / Edições Anteriores
 * - Vista Pedagógica da Redação (Competências 1 a 5 + Nota Final)
 */

export interface ParsedParticipantReport {
  year?: number;
  registrationNumber?: string;
  languageChoice?: "ingles" | "espanhol";
  lcScore?: number;
  chScore?: number;
  cnScore?: number;
  mtScore?: number;
  essayScore?: number;
  warnings: string[];
}

export interface ParsedVistaPedagogica {
  c1Score?: number;
  c2Score?: number;
  c3Score?: number;
  c4Score?: number;
  c5Score?: number;
  essayScore?: number;
  warnings: string[];
}

export type ParsedParticipantData = ParsedParticipantReport & ParsedVistaPedagogica;

const MIN_ENEM_YEAR = 2009;
const MAX_ENEM_YEAR = 2030;

const ABSENT_OR_INVALID_RE =
  /\b(faltou|ausente|eliminad[oa]|anulad[oa]|em\s+branco|fuga\s+ao\s+tema|c[oó]pia\s+de\s+texto|parte\s+desconectada|texto\s+insuficiente|n[aã]o\s+atendimento)\b/i;

function normalizeInput(raw: string): string {
  return raw
    .replace(/\r\n?/g, "\n")
    .replace(/[\u200B-\u200D\uFEFF]/g, "")
    .replace(/\u00A0/g, " ")
    .trim();
}

function parseBrazilianNumber(raw: string): number | undefined {
  const cleaned = raw.trim().replace(/\s+/g, "");
  if (!cleaned) return undefined;
  // Rejeita strings que parecem datas ou horas ou números com separador de milhar inesperado
  if (/^\d{1,3},\d{1,2}$/.test(cleaned) || /^\d{1,4}(?:\.\d{1,2})?$/.test(cleaned)) {
    const num = Number(cleaned.replace(",", "."));
    if (Number.isFinite(num)) {
      return Math.round(num * 100) / 100;
    }
  }
  return undefined;
}

function isValidEnemYear(n: number): boolean {
  return Number.isInteger(n) && n >= MIN_ENEM_YEAR && n <= MAX_ENEM_YEAR;
}

function extractYear(text: string): number | undefined {
  const explicitPatterns = [
    /ENEM\s*(?:DIGITAL|IMPRESSO|PPL|REAPLICA[CÇ][AÃ]O)?\s*[-–—:/]?\s*(20\d{2})\b/i,
    /Exame\s+Nacional\s+do\s+Ensino\s+M[eé]dio\s*[-–—:/]?\s*(20\d{2})\b/i,
    /Edi[cç][aã]o\s*(?:do\s+ENEM\s*)?[:\-–—]?\s*(20\d{2})\b/i,
    /Ano\s*(?:da\s+edi[cç][aã]o|do\s+exame)?\s*[:\-–—]?\s*(20\d{2})\b/i,
    /Resultados?\s+(?:do\s+)?ENEM\s*(20\d{2})\b/i,
  ];

  for (const re of explicitPatterns) {
    const match = text.match(re);
    if (match?.[1]) {
      const yr = Number(match[1]);
      if (isValidEnemYear(yr)) return yr;
    }
  }

  // Fallback: ano isolado fora de datas dd/mm/aaaa e fora de números de inscrição de 12 dígitos
  const sanitized = text
    .replace(/\b\d{12}\b/g, " ")
    .replace(/\b\d{2}\/\d{2}\/\d{4}\b/g, " ");
  const fallbackMatch = sanitized.match(/\b(20(?:09|1\d|2\d|30))\b/);
  if (fallbackMatch?.[1]) {
    const yr = Number(fallbackMatch[1]);
    if (isValidEnemYear(yr)) return yr;
  }

  return undefined;
}

function extractRegistrationNumber(text: string): string | undefined {
  const labeled = text.match(
    /(?:n[º°o\.]?\s*(?:de\s+)?)?inscri[cç][aã]o\s*[:\-–—]?\s*([0-9][0-9.\-\s]{10,16}[0-9])/i,
  );
  if (labeled?.[1]) {
    const digits = labeled[1].replace(/\D/g, "");
    if (digits.length === 12) return digits;
  }

  const standalone = text.match(/\b(\d{12})\b/);
  if (standalone?.[1]) {
    return standalone[1];
  }

  return undefined;
}

function extractLanguageChoice(text: string): "ingles" | "espanhol" | undefined {
  const labeled = text.match(
    /(?:op[cç][aã]o\s+de\s+)?l[ií]ngua\s+estrangeira\s*[:\-–—]?\s*(ingl[eê]s|espanhol)/i,
  );
  if (labeled?.[1]) {
    return /espanhol/i.test(labeled[1]) ? "espanhol" : "ingles";
  }

  const hasIngles = /\bingl[eê]s\b/i.test(text);
  const hasEspanhol = /\bespanhol\b/i.test(text);
  if (hasIngles && !hasEspanhol) return "ingles";
  if (hasEspanhol && !hasIngles) return "espanhol";

  return undefined;
}

interface AreaPatternDef {
  key: "lcScore" | "chScore" | "cnScore" | "mtScore";
  label: string;
  patterns: RegExp[];
}

const AREA_PATTERNS: AreaPatternDef[] = [
  {
    key: "lcScore",
    label: "Linguagens (LC)",
    patterns: [
      /Linguagens,\s*C[oó]digos\s+e\s+suas\s+Tecnologias/i,
      /Linguagens\s+e\s+C[oó]digos/i,
      /\bLC\b(?=\s*[:\-–—\t]|\s+\d)/i,
    ],
  },
  {
    key: "chScore",
    label: "Ciências Humanas (CH)",
    patterns: [
      /Ci[eê]ncias\s+Humanas\s+e\s+suas\s+Tecnologias/i,
      /Ci[eê]ncias\s+Humanas/i,
      /\bCH\b(?=\s*[:\-–—\t]|\s+\d)/i,
    ],
  },
  {
    key: "cnScore",
    label: "Ciências da Natureza (CN)",
    patterns: [
      /Ci[eê]ncias\s+da\s+Natureza\s+e\s+suas\s+Tecnologias/i,
      /Ci[eê]ncias\s+da\s+Natureza/i,
      /\bCN\b(?=\s*[:\-–—\t]|\s+\d)/i,
    ],
  },
  {
    key: "mtScore",
    label: "Matemática (MT)",
    patterns: [
      /Matem[aá]tica\s+e\s+suas\s+Tecnologias/i,
      /\bMatem[aá]tica\b/i,
      /\bMT\b(?=\s*[:\-–—\t]|\s+\d)/i,
    ],
  },
];

const NEXT_SECTION_BOUNDARY_RE =
  /(Linguagens,\s*C[oó]digos|Ci[eê]ncias\s+Humanas|Ci[eê]ncias\s+da\s+Natureza|Matem[aá]tica\s+e\s+suas|Reda[cç][aã]o|Compet[eê]ncia\s+[1-5IVX]|\b(?:LC|CH|CN|MT)\s*[:\-–—])/i;

function extractWindowAfterMatch(text: string, matchEnd: number, maxChars = 140): string {
  const slice = text.slice(matchEnd, matchEnd + maxChars);
  // Corta caso o próximo bloco de área/redação comece dentro da janela
  const boundary = slice.search(NEXT_SECTION_BOUNDARY_RE);
  if (boundary > 0) {
    return slice.slice(0, boundary);
  }
  return slice;
}

function extractScoreFromWindow(
  windowText: string,
  label: string,
  warnings: string[],
): number | undefined {
  const absentMatch = windowText.match(ABSENT_OR_INVALID_RE);
  if (absentMatch) {
    warnings.push(`${label}: situação "${absentMatch[1]}" detectada — nota ignorada.`);
    return undefined;
  }

  // Aceita opcionalmente "Presente", "Nota:", ":", "-", tabs e quebras de linha antes do número
  const scoreMatch = windowText.match(
    /(?:presente|nota(?:\s+final)?|pontua[cç][aã]o|escore)?[\s:\-–—\t|]*(1000(?:[.,]0{1,2})?|\d{1,3}(?:[.,]\d{1,2})?)(?!\d)/i,
  );
  if (!scoreMatch?.[1]) return undefined;

  const val = parseBrazilianNumber(scoreMatch[1]);
  if (val === undefined) return undefined;
  if (val < 0 || val > 1000) {
    warnings.push(`${label}: valor "${scoreMatch[1]}" fora da faixa 0–1000 foi ignorado.`);
    return undefined;
  }
  return val;
}

function extractEssayScoreFromReport(text: string, warnings: string[]): number | undefined {
  // 1. Padrões explícitos de nota da redação (mais seguros)
  const explicit = text.match(
    /Nota\s+(?:final\s+)?da\s+Reda[cç][aã]o\s*(?:foi)?\s*[:\-–—\t\s]*(1000(?:[.,]0{1,2})?|\d{1,3}(?:[.,]\d{1,2})?)\b/i,
  );
  if (explicit?.[1]) {
    const val = parseBrazilianNumber(explicit[1]);
    if (val !== undefined && val >= 0 && val <= 1000) {
      return Math.round(val);
    }
  }

  // 2. Linha / célula de tabela "Redação ... Presente ... 840" ou "Redação: 840"
  // Ignora ocorrências como "Vista Pedagógica da Redação" ou "Espelho da Redação"
  const redacaoRegex = /(?:^|[\n\t|])[\s]*Reda[cç][aã]o\b/gi;
  let m: RegExpExecArray | null;
  while ((m = redacaoRegex.exec(text)) !== null) {
    const afterStart = m.index + m[0].length;
    const win = extractWindowAfterMatch(text, afterStart, 120);
    // Pula cabeçalhos como "Redação - Vista Pedagógica"
    if (/^\s*[-–—]?\s*(?:vista\s+pedag[oó]gica|espelho|folha|tema)/i.test(win)) {
      continue;
    }
    const absentMatch = win.match(ABSENT_OR_INVALID_RE);
    if (absentMatch) {
      warnings.push(`Redação: situação "${absentMatch[1]}" detectada — nota ignorada.`);
      return undefined;
    }
    const scoreMatch = win.match(
      /^(?:[\s:\-–—\t|]|presente|regular|nota|final|sim|ok)*(1000(?:[.,]0{1,2})?|\d{1,3}(?:[.,]\d{1,2})?)(?!\d)/i,
    );
    if (scoreMatch?.[1]) {
      const val = parseBrazilianNumber(scoreMatch[1]);
      if (val !== undefined && val >= 0 && val <= 1000) {
        return Math.round(val);
      }
    }
  }

  return undefined;
}

/**
 * Extrai dados do boletim / "Versão Impressa" / "Edições Anteriores" da Página do Participante do INEP.
 */
export function parseVersaoImpressaText(raw: string): ParsedParticipantReport {
  const warnings: string[] = [];
  const text = normalizeInput(raw);
  if (!text) {
    return { warnings: ["Texto vazio para extração."] };
  }

  const result: ParsedParticipantReport = { warnings };

  const year = extractYear(text);
  if (year !== undefined) result.year = year;

  const registrationNumber = extractRegistrationNumber(text);
  if (registrationNumber !== undefined) result.registrationNumber = registrationNumber;

  const languageChoice = extractLanguageChoice(text);
  if (languageChoice !== undefined) result.languageChoice = languageChoice;

  for (const areaDef of AREA_PATTERNS) {
    for (const pat of areaDef.patterns) {
      const match = pat.exec(text);
      if (match) {
        const win = extractWindowAfterMatch(text, match.index + match[0].length, 150);
        const score = extractScoreFromWindow(win, areaDef.label, warnings);
        if (score !== undefined) {
          result[areaDef.key] = score;
        }
        break;
      }
    }
  }

  const essayScore = extractEssayScoreFromReport(text, warnings);
  if (essayScore !== undefined) {
    result.essayScore = essayScore;
  }

  return result;
}

const COMP_DEFINITIONS: Array<{
  num: 1 | 2 | 3 | 4 | 5;
  roman: string;
  key: "c1Score" | "c2Score" | "c3Score" | "c4Score" | "c5Score";
}> = [
  { num: 1, roman: "I", key: "c1Score" },
  { num: 2, roman: "II", key: "c2Score" },
  { num: 3, roman: "III", key: "c3Score" },
  { num: 4, roman: "IV", key: "c4Score" },
  { num: 5, roman: "V", key: "c5Score" },
];

function extractCompetencyScore(
  text: string,
  num: 1 | 2 | 3 | 4 | 5,
  roman: string,
  warnings: string[],
): number | undefined {
  // 1. Forma longa "Competência 1" / "Competência I" / "Comp. 1" (com bloco descritivo da Vista Pedagógica)
  const longHeaderRe = new RegExp(
    `(?:Compet[eê]ncia|Comp\\.?)\\s*(?:${num}|${roman})\\b`,
    "gi",
  );
  let headerMatch: RegExpExecArray | null;
  while ((headerMatch = longHeaderRe.exec(text)) !== null) {
    const start = headerMatch.index + headerMatch[0].length;
    const rest = text.slice(start, start + 520);
    // Limita até a próxima Competência ou Nota da Redação
    const nextBoundary = rest.search(
      /(?:Compet[eê]ncia|Comp\.?)\s*(?:[1-5]|I{1,3}|IV|V)\b|Nota\s+(?:final\s+)?da\s+reda[cç][aã]o/i,
    );
    const block = nextBoundary > 0 ? rest.slice(0, nextBoundary) : rest;

    // 1a. Frase oficial da Vista Pedagógica do INEP:
    // "Sua nota nessa competência foi: 120" / "Nota obtida: 160" / "Nota: 160" / "Pontuação: 160"
    const phraseMatch = block.match(
      /(?:sua\s+nota\s+ness?a\s+compet[eê]ncia\s+foi|nota\s+obtida|pontua[cç][aã]o|nota)\s*[:\-–—]?\s*(\d{1,3})(?:[.,]0{1,2})?\b/i,
    );
    if (phraseMatch?.[1]) {
      const val = Number(phraseMatch[1]);
      if (val >= 0 && val <= 200) {
        if (val % 20 !== 0) {
          warnings.push(`Competência ${num}: nota ${val} incomum (esperado múltiplo de 20).`);
        }
        return val;
      }
    }

    // 1b. Direto após o rótulo: "Competência 1: 160" / "Competência I - 180" / tabela com quebra de linha
    const directMatch = block.match(
      /^[\s:\-–—\t|]*(\d{1,3})(?:[.,]0{1,2})?(?:\s*pontos?)?(?!\d)/i,
    );
    if (directMatch?.[1]) {
      const val = Number(directMatch[1]);
      if (val >= 0 && val <= 200) {
        if (val % 20 !== 0) {
          warnings.push(`Competência ${num}: nota ${val} incomum (esperado múltiplo de 20).`);
        }
        return val;
      }
    }

    // 1c. Tabela multi-linha onde a descrição da competência aparece e a nota vem isolada em uma linha própria
    const isolatedLineMatch = block.match(/(?:^|\n)\s*(\d{1,3})(?:[.,]0{1,2})?\s*(?:pontos?)?\s*(?:\n|$)/i);
    if (isolatedLineMatch?.[1]) {
      const val = Number(isolatedLineMatch[1]);
      if (val >= 0 && val <= 200) {
        if (val % 20 !== 0) {
          warnings.push(`Competência ${num}: nota ${val} incomum (esperado múltiplo de 20).`);
        }
        return val;
      }
    }
  }

  // 2. Forma compacta "C1: 160" / "C1 - 180" / "C1 = 140" / "C1 160"
  const compactRe = new RegExp(
    `\\bC${num}\\b\\s*(?:[:=\\-–—\\t|]|nota)?\\s*(\\d{1,3})(?:[.,]0{1,2})?(?!\\d)`,
    "i",
  );
  const compactMatch = text.match(compactRe);
  if (compactMatch?.[1]) {
    const val = Number(compactMatch[1]);
    if (val >= 0 && val <= 200) {
      if (val % 20 !== 0) {
        warnings.push(`Competência ${num}: nota ${val} incomum (esperado múltiplo de 20).`);
      }
      return val;
    }
  }

  return undefined;
}

/**
 * Extrai notas por competência (C1–C5) e nota final da Vista Pedagógica da Redação do INEP.
 */
export function parseVistaPedagogicaText(raw: string): ParsedVistaPedagogica {
  const warnings: string[] = [];
  const text = normalizeInput(raw);
  if (!text) {
    return { warnings: ["Texto vazio para extração da Vista Pedagógica."] };
  }

  const result: ParsedVistaPedagogica = { warnings };

  for (const def of COMP_DEFINITIONS) {
    const score = extractCompetencyScore(text, def.num, def.roman, warnings);
    if (score !== undefined) {
      result[def.key] = score;
    }
  }

  // Nota final explícita na Vista Pedagógica
  const totalMatch = text.match(
    /(?:nota\s+(?:final\s+)?da\s+reda[cç][aã]o|nota\s+final|pontua[cç][aã]o\s+total|total\s+da\s+reda[cç][aã]o)\s*(?:foi)?\s*[:\-–—\t\s]*(1000(?:[.,]0{1,2})?|\d{1,3}(?:[.,]\d{1,2})?)\b/i,
  );
  let explicitEssay: number | undefined;
  if (totalMatch?.[1]) {
    const parsed = parseBrazilianNumber(totalMatch[1]);
    if (parsed !== undefined && parsed >= 0 && parsed <= 1000) {
      explicitEssay = Math.round(parsed);
    }
  }

  const allFive =
    result.c1Score !== undefined &&
    result.c2Score !== undefined &&
    result.c3Score !== undefined &&
    result.c4Score !== undefined &&
    result.c5Score !== undefined;

  if (allFive) {
    const sum =
      result.c1Score! +
      result.c2Score! +
      result.c3Score! +
      result.c4Score! +
      result.c5Score!;
    if (explicitEssay !== undefined) {
      result.essayScore = explicitEssay;
      if (explicitEssay !== sum) {
        warnings.push(
          `Nota da redação informada (${explicitEssay}) difere da soma das competências C1–C5 (${sum}). Verifique os valores.`,
        );
      }
    } else {
      result.essayScore = sum;
    }
  } else if (explicitEssay !== undefined) {
    result.essayScore = explicitEssay;
  }

  return result;
}

/**
 * Combina inteligentemente a extração da Versão Impressa (notas das 4 áreas + metadados)
 * com a Vista Pedagógica (C1–C5 + nota da redação) em uma única colagem.
 */
export function parseParticipantPaste(raw: string): ParsedParticipantData {
  const report = parseVersaoImpressaText(raw);
  const vista = parseVistaPedagogicaText(raw);

  const warningsSet = new Set<string>([...report.warnings, ...vista.warnings]);
  // Se pelo menos um parser extraiu algo, remove mensagem genérica de texto vazio
  if (raw.trim().length > 0) {
    warningsSet.delete("Texto vazio para extração.");
    warningsSet.delete("Texto vazio para extração da Vista Pedagógica.");
  }

  let essayScore = report.essayScore ?? vista.essayScore;
  if (
    report.essayScore !== undefined &&
    vista.essayScore !== undefined &&
    report.essayScore !== vista.essayScore
  ) {
    warningsSet.add(
      `Nota de redação do boletim (${report.essayScore}) difere da Vista Pedagógica (${vista.essayScore}). Mantido ${report.essayScore}; revise antes de salvar.`,
    );
    essayScore = report.essayScore;
  }

  const merged: ParsedParticipantData = {
    ...(report.year !== undefined ? { year: report.year } : {}),
    ...(report.registrationNumber !== undefined
      ? { registrationNumber: report.registrationNumber }
      : {}),
    ...(report.languageChoice !== undefined ? { languageChoice: report.languageChoice } : {}),
    ...(report.lcScore !== undefined ? { lcScore: report.lcScore } : {}),
    ...(report.chScore !== undefined ? { chScore: report.chScore } : {}),
    ...(report.cnScore !== undefined ? { cnScore: report.cnScore } : {}),
    ...(report.mtScore !== undefined ? { mtScore: report.mtScore } : {}),
    ...(vista.c1Score !== undefined ? { c1Score: vista.c1Score } : {}),
    ...(vista.c2Score !== undefined ? { c2Score: vista.c2Score } : {}),
    ...(vista.c3Score !== undefined ? { c3Score: vista.c3Score } : {}),
    ...(vista.c4Score !== undefined ? { c4Score: vista.c4Score } : {}),
    ...(vista.c5Score !== undefined ? { c5Score: vista.c5Score } : {}),
    ...(essayScore !== undefined ? { essayScore } : {}),
    warnings: Array.from(warningsSet),
  };

  return merged;
}
