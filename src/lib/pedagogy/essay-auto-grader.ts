import {
  analyzeEssayLocally,
  type C5ElementKey,
  type CompetencyKey,
  type CompetencyLevelScore,
  type LocalEssayMetrics,
} from "@/lib/pedagogy/essay-local-analyzer";

export interface EssayHighlight {
  excerpt: string;
  competence: "C1" | "C2" | "C3" | "C4" | "C5";
  issue: string;
  rewriteSuggestion: string;
}

export interface AutoEssayGradeInput {
  text: string;
  themeTitle: string;
  supportingTexts?: string[];
  lineCount?: number;
}

export interface AutoEssayGradeResult {
  totalScore: number;
  scores: Record<CompetencyKey, CompetencyLevelScore>;
  justifications: Record<CompetencyKey, string>;
  strengths: string[];
  improvements: string[];
  suggestions: string[];
  highlights: EssayHighlight[];
  repeatedConnectives: Array<{ term: string; count: number }>;
  c5Elements: Record<C5ElementKey, boolean>;
  riskAlert: {
    hasRisk: boolean;
    reason: string;
    evidence: string;
  };
  metrics: LocalEssayMetrics;
  source: "local";
}

function stripAccents(value: string): string {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}

function snapScore40(raw: number): CompetencyLevelScore {
  const clamped = Math.max(0, Math.min(200, raw));
  const rounded = Math.round(clamped / 40) * 40;
  return rounded as CompetencyLevelScore;
}

const STOPWORDS = new Set([
  "para",
  "como",
  "sobre",
  "entre",
  "pelo",
  "pela",
  "pelos",
  "pelas",
  "mais",
  "menos",
  "brasil",
  "brasileiro",
  "brasileira",
  "sociedade",
  "contemporanea",
  "atual",
  "desafios",
  "caminhos",
  "impactos",
  "questao",
  "perspectivas",
  "papel",
  "frente",
  "diante",
  "meio",
  "forma",
  "essa",
  "esse",
  "este",
  "esta",
  "isso",
  "tudo",
  "cada",
  "todo",
  "toda",
  "muito",
  "muita",
  "seus",
  "suas",
]);

const ORALITY_PATTERNS: Array<{ re: RegExp; label: string; suggestion: string }> = [
  {
    re: /\b(tipo assim|meio que|né|tá|pra gente|a gente|coisa|coisas|vc|pq|tb|kkk)\b/gi,
    label: "Marca de oralidade/informalidade",
    suggestion: "Substitua por registro formal (ex.: 'a população', 'aspecto', 'para').",
  },
  {
    re: /\b(eu acho|na minha opinião|eu penso|eu acredito|eu vejo|meu ponto de vista)\b/gi,
    label: "Uso de 1ª pessoa do singular",
    suggestion: "Em dissertação ENEM, prefira impessoalidade (3ª pessoa).",
  },
  {
    re: /\b(nao|tambem|alem|atraves|saude|educacao|politica|publica|cidadao|constituicao|porem|entao|sao|estao|possivel|necessario|historia|memoria)\b/g,
    label: "Possível ausência de acentuação gráfica",
    suggestion: "Verifique a acentuação oficial da palavra na norma culta.",
  },
];

const REPERTOIRE_PATTERNS: RegExp[] = [
  /\b(constituição|artigo \d+|estatuto|eca|código|lei\s+\d+|marco civil|declaração universal)\b/i,
  /\b(onu|oms|unesco|ibge|ipea|unicef|ocde|fiocruz|ministério)\b/i,
  /\b(bauman|foucault|aristóteles|platão|kant|durkheim|bourdieu|arendt|paulo freire|habermas|rousseau|locke|hobbes|beauvoir|angela davis|krenak|milton santos|darcy ribeiro|gilberto freyre|sérgio buarque|byung-chul han|adichie|gramsci|weber|marx|simone de beauvoir)\b/i,
  /\b(filósofo|sociólogo|historiador|pensador|escritor|autor|obra|livro|romance|filme|documentário|série|revolução industrial|iluminismo|idade média|século\s+[ivx\d]+|ditadura|constituição de 1988)\b/i,
  /\b(\d{1,3}(?:,\d+)?%|\d+\s*(?:milhões|bilhões|milhares))\b/i,
];

const ARGUMENT_MARKERS = [
  "porque",
  "visto que",
  "uma vez que",
  "ja que",
  "em virtude de",
  "devido a",
  "consequentemente",
  "como consequencia",
  "por conseguinte",
  "desse modo",
  "dessa forma",
  "nesse sentido",
  "sob essa otica",
  "tal cenario",
  "acarreta",
  "provoca",
  "agrava",
  "evidencia",
  "comprova",
  "entretanto",
  "todavia",
  "contudo",
  "no entanto",
];

const ALL_CONNECTIVES_TO_COUNT = [
  "portanto",
  "entretanto",
  "todavia",
  "contudo",
  "no entanto",
  "ademais",
  "outrossim",
  "alem disso",
  "nesse sentido",
  "dessa forma",
  "desse modo",
  "visto que",
  "uma vez que",
  "ja que",
  "consequentemente",
  "por conseguinte",
  "a fim de",
  "para que",
  "por meio de",
  "atraves de",
  "em primeiro plano",
  "primeiramente",
  "sob essa otica",
  "diante disso",
];

function countOccurrences(normalizedText: string, term: string): number {
  const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const re = new RegExp(`(?:^|[^a-z0-9])${escaped}(?:$|[^a-z0-9])`, "gi");
  return (normalizedText.match(re) ?? []).length;
}

function detectSupportingCopy(text: string, supportingTexts: string[]): string | null {
  if (!supportingTexts || supportingTexts.length === 0) return null;
  const normEssay = stripAccents(text).replace(/\s+/g, " ");
  for (const rawSupp of supportingTexts) {
    const words = stripAccents(rawSupp)
      .replace(/[^\w\s]/g, " ")
      .split(/\s+/)
      .filter(Boolean);
    if (words.length < 7) continue;
    for (let i = 0; i <= words.length - 7; i += 3) {
      const ngram = words.slice(i, i + 7).join(" ");
      if (normEssay.includes(ngram)) {
        return ngram;
      }
    }
  }
  return null;
}

export function autoGradeEssay(input: AutoEssayGradeInput): AutoEssayGradeResult {
  const text = (input.text ?? "").trim();
  const themeTitle = (input.themeTitle ?? "").trim();
  const supportingTexts = input.supportingTexts ?? [];

  const metrics = analyzeEssayLocally(text);
  const effectiveLines = input.lineCount ?? metrics.estimatedLines;
  const paragraphs = text
    .split(/\n+/)
    .map((p) => p.trim())
    .filter(Boolean);

  const highlights: EssayHighlight[] = [];
  const strengths: string[] = [];
  const improvements: string[] = [];
  const suggestions: string[] = [];

  // Risco de anulação (< 8 linhas)
  const hasInsufficientLength = effectiveLines < 8 || metrics.wordCount < 45;
  const riskAlert = hasInsufficientLength
    ? {
        hasRisk: true,
        reason: "Texto insuficiente (mínimo oficial de 8 linhas)",
        evidence: `Aproximadamente ${effectiveLines} linha(s) e ${metrics.wordCount} palavra(s).`,
      }
    : { hasRisk: false, reason: "", evidence: "" };

  // =====================================================================
  // COMPETÊNCIA 1 — Norma Culta
  // =====================================================================
  let c1Deductions = 0;
  for (const pat of ORALITY_PATTERNS) {
    const matches = Array.from(text.matchAll(pat.re));
    for (const m of matches.slice(0, 3)) {
      c1Deductions += 18;
      if (highlights.length < 8 && m[0]) {
        highlights.push({
          excerpt: m[0],
          competence: "C1",
          issue: pat.label,
          rewriteSuggestion: pat.suggestion,
        });
      }
    }
  }

  // Períodos muito longos sem pontuação
  const sentences = text.split(/[.!?]+/).map((s) => s.trim()).filter(Boolean);
  let longSentenceCount = 0;
  for (const s of sentences) {
    const wCount = s.split(/\s+/).length;
    if (wCount > 52) {
      longSentenceCount++;
      c1Deductions += 20;
      if (highlights.length < 8) {
        highlights.push({
          excerpt: `${s.slice(0, 75)}...`,
          competence: "C1",
          issue: `Período muito longo (${wCount} palavras sem ponto final)`,
          rewriteSuggestion: "Divida em dois períodos para evitar truncamento ou perda de clareza.",
        });
      }
    }
  }

  // Início de parágrafo com letra minúscula
  let lowercaseStartCount = 0;
  for (const p of paragraphs) {
    if (/^[a-záéíóúâêôãõç]/.test(p)) {
      lowercaseStartCount++;
      c1Deductions += 15;
    }
  }

  // Repetições próximas de palavras >= 5 letras
  const rawWords = stripAccents(text).match(/[a-z]{5,}/g) ?? [];
  let closeRepeatCount = 0;
  for (let i = 0; i < rawWords.length; i++) {
    const w = rawWords[i];
    if (STOPWORDS.has(w)) continue;
    for (let j = i + 1; j < Math.min(i + 10, rawWords.length); j++) {
      if (rawWords[j] === w) {
        closeRepeatCount++;
        break;
      }
    }
  }
  if (closeRepeatCount >= 3) {
    c1Deductions += Math.min(40, closeRepeatCount * 6);
  }

  const c1Score: CompetencyLevelScore = hasInsufficientLength
    ? 40
    : snapScore40(200 - c1Deductions);

  const c1Just =
    c1Score >= 160
      ? "Bom domínio da norma culta, com estrutura sintática clara e poucos desvios formais."
      : `Foram detectados pontos de atenção gramatical/estilística (${longSentenceCount} período(s) longo(s), ${lowercaseStartCount} início(s) minúsculo(s), ${closeRepeatCount} repetição(ões) próxima(s)).`;

  // =====================================================================
  // COMPETÊNCIA 2 — Tema, Estrutura e Repertório
  // =====================================================================
  const normTheme = stripAccents(themeTitle);
  const themeKeywords = normTheme
    .replace(/[^\w\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length >= 4 && !STOPWORDS.has(w));

  const normText = stripAccents(text);
  const matchedKeywords = themeKeywords.filter((kw) => normText.includes(kw));
  const themeCoverage =
    themeKeywords.length > 0 ? matchedKeywords.length / themeKeywords.length : 0.7;

  const repertoireHits = REPERTOIRE_PATTERNS.filter((re) => re.test(text)).length;
  const copiedNgram = detectSupportingCopy(text, supportingTexts);

  let c2Raw = 80;
  if (themeCoverage >= 0.45) c2Raw += 40;
  else if (themeCoverage >= 0.2) c2Raw += 20;
  else c2Raw -= 40;

  if (paragraphs.length >= 4) c2Raw += 40;
  else if (paragraphs.length === 3) c2Raw += 20;

  if (repertoireHits >= 2) c2Raw += 40;
  else if (repertoireHits === 1) c2Raw += 20;

  if (copiedNgram) {
    c2Raw = Math.min(c2Raw, 80);
    highlights.push({
      excerpt: copiedNgram,
      competence: "C2",
      issue: "Trecho muito próximo aos textos motivadores",
      rewriteSuggestion: "Parafraseie com suas próprias palavras e conecte ao seu argumento.",
    });
  }

  const c2Score: CompetencyLevelScore = hasInsufficientLength
    ? 40
    : snapScore40(c2Raw);

  const c2Just =
    c2Score >= 160
      ? `Tema bem abordado (${matchedKeywords.length}/${Math.max(1, themeKeywords.length)} palavras-chave) com estrutura dissertativa em ${paragraphs.length} parágrafos e ${repertoireHits} referência(s) sociocultural(is).`
      : `Aderência parcial ao tema ou repertório limitado (${repertoireHits} referência(s) sociocultural(is) detectada(s) em ${paragraphs.length} parágrafo(s)).`;

  // =====================================================================
  // COMPETÊNCIA 3 — Projeto de Texto e Argumentação
  // =====================================================================
  const argMarkerHits = ARGUMENT_MARKERS.filter((m) => normText.includes(m)).length;
  const devParagraphs = paragraphs.slice(1, Math.max(1, paragraphs.length - 1));
  const balancedDevs =
    devParagraphs.length >= 2 &&
    devParagraphs.every((p) => p.split(/\s+/).length >= 38);

  let c3Raw = 80;
  if (paragraphs.length >= 4 && balancedDevs) c3Raw += 40;
  else if (paragraphs.length >= 3) c3Raw += 20;

  if (argMarkerHits >= 5) c3Raw += 60;
  else if (argMarkerHits >= 3) c3Raw += 40;
  else if (argMarkerHits >= 1) c3Raw += 20;

  if (effectiveLines >= 22) c3Raw += 20;

  const c3Score: CompetencyLevelScore = hasInsufficientLength
    ? 40
    : snapScore40(c3Raw);

  const c3Just =
    c3Score >= 160
      ? "Projeto de texto consistente, com desenvolvimento equilibrado e relações claras de causa e consequência."
      : "Aprofunde a relação de causa e consequência nos parágrafos de desenvolvimento (D1 e D2) para fortalecer a autoria.";

  // =====================================================================
  // COMPETÊNCIA 4 — Coesão e Operadores Argumentativos
  // =====================================================================
  const repeatedConnectives: Array<{ term: string; count: number }> = [];
  for (const term of ALL_CONNECTIVES_TO_COUNT) {
    const count = countOccurrences(normText, term);
    if (count >= 3) {
      repeatedConnectives.push({ term, count });
    }
  }

  let c4Raw = 60;
  if (metrics.interParagraphConnectives.length >= 2) c4Raw += 60;
  else if (metrics.interParagraphConnectives.length === 1) c4Raw += 30;

  if (metrics.intraParagraphConnectives.length >= 5) c4Raw += 60;
  else if (metrics.intraParagraphConnectives.length >= 3) c4Raw += 40;
  else if (metrics.intraParagraphConnectives.length >= 1) c4Raw += 20;

  if (repeatedConnectives.length === 0 && metrics.totalConnectivesCount >= 6) {
    c4Raw += 20;
  } else if (repeatedConnectives.length > 0) {
    c4Raw -= Math.min(40, repeatedConnectives.length * 20);
  }

  const c4Score: CompetencyLevelScore = hasInsufficientLength
    ? 40
    : snapScore40(c4Raw);

  const c4Just =
    c4Score >= 160
      ? `Boa articulação coesiva: ${metrics.interParagraphConnectives.length} operador(es) interparágrafos e ${metrics.intraParagraphConnectives.length} intraparágrafos.`
      : `Amplie operadores no início dos parágrafos (${metrics.interParagraphConnectives.length} detectado(s)) e evite repetições de conectivos.`;

  // =====================================================================
  // COMPETÊNCIA 5 — Proposta de Intervenção (5 elementos x 40 pts)
  // =====================================================================
  const conclusionText =
    paragraphs.length > 0 ? paragraphs[paragraphs.length - 1] : text;
  const normConc = stripAccents(conclusionText);

  const hasAgente =
    /\b(governo|estado|ministerio|poder publico|escola|escolas|midia|familia|ong|ongs|prefeitura|prefeituras|congresso|secretaria|sociedade civil|estado brasileiro)\b/i.test(
      normConc,
    );
  const hasAcao =
    /\b(deve|devem|precisa|precisam|cabe|promover|criar|implementar|ampliar|investir|fiscalizar|garantir|realizar|desenvolver|capacitar|fomentar|assegurar)\b/i.test(
      normConc,
    );
  const hasMeio =
    /\b(por meio de|por meio da|por meio do|atraves de|atraves da|atraves do|mediante|por intermedio de|com o uso de|a partir de|via )\b/i.test(
      normConc,
    );
  const hasEfeito =
    /\b(a fim de|para que|com o intuito de|com o objetivo de|visando|de modo a|para garantir|para combater|para mitigar|para reduzir|para assegurar)\b/i.test(
      normConc,
    );
  const hasDetalhamento =
    /(?:,\s*(?:como|por exemplo|ou seja|isto e|orgao|responsavel|visto que|ja que)|[—–(])/i.test(
      normConc,
    ) || conclusionText.split(/\s+/).length >= 45;

  const c5Elements: Record<C5ElementKey, boolean> = {
    agente: hasAgente,
    acao: hasAcao,
    meio_modo: hasMeio,
    efeito: hasEfeito,
    detalhamento: hasDetalhamento,
  };

  const c5Count = Object.values(c5Elements).filter(Boolean).length;
  const c5Score: CompetencyLevelScore = hasInsufficientLength
    ? 0
    : ((c5Count * 40) as CompetencyLevelScore);

  const missingC5Labels = (
    [
      ["agente", "Agente"],
      ["acao", "Ação"],
      ["meio_modo", "Meio/Modo"],
      ["efeito", "Efeito/Finalidade"],
      ["detalhamento", "Detalhamento"],
    ] as const
  )
    .filter(([k]) => !c5Elements[k])
    .map(([, label]) => label);

  const c5Just =
    c5Count === 5
      ? "Proposta de intervenção completa no parágrafo final com os 5 elementos oficiais."
      : `Detectados ${c5Count}/5 elementos na conclusão. Faltou explicitar: ${missingC5Labels.join(", ")}.`;

  // =====================================================================
  // Consolidação
  // =====================================================================
  const scores: Record<CompetencyKey, CompetencyLevelScore> = {
    c1: c1Score,
    c2: c2Score,
    c3: c3Score,
    c4: c4Score,
    c5: c5Score,
  };

  const totalScore = hasInsufficientLength
    ? 0
    : c1Score + c2Score + c3Score + c4Score + c5Score;

  const justifications: Record<CompetencyKey, string> = {
    c1: c1Just,
    c2: c2Just,
    c3: c3Just,
    c4: c4Just,
    c5: c5Just,
  };

  if (c1Score >= 160) strengths.push(`C1 (${c1Score}/200): bom domínio formal da língua.`);
  else improvements.push(`C1 (${c1Score}/200): revise pontuação, oralidade e norma culta.`);

  if (c2Score >= 160) strengths.push(`C2 (${c2Score}/200): boa abordagem temática e repertório.`);
  else improvements.push(`C2 (${c2Score}/200): inclua repertório sociocultural legitimado e retome palavras-chave do tema.`);

  if (c3Score >= 160) strengths.push(`C3 (${c3Score}/200): projeto de texto claro e argumentação consistente.`);
  else improvements.push(`C3 (${c3Score}/200): explicite causa e consequência nos parágrafos de desenvolvimento.`);

  if (c4Score >= 160) strengths.push(`C4 (${c4Score}/200): coesão bem articulada inter e intraparágrafos.`);
  else improvements.push(`C4 (${c4Score}/200): use operadores argumentativos na abertura de pelo menos 2 parágrafos.`);

  if (c5Score === 200) strengths.push("C5 (200/200): proposta de intervenção com os 5 elementos válidos.");
  else improvements.push(`C5 (${c5Score}/200): complete os 5 elementos na conclusão (${missingC5Labels.join(", ")}).`);

  if (repeatedConnectives.length > 0) {
    suggestions.push(
      `Substitua conectivos repetidos (${repeatedConnectives.map((r) => `'${r.term}' (${r.count}x)`).join(", ")}) por sinônimos.`,
    );
  }
  if (missingC5Labels.length > 0) {
    suggestions.push(
      `Na conclusão, garanta explicitamente: ${missingC5Labels.join(", ")}.`,
    );
  }
  if (repertoireHits === 0) {
    suggestions.push(
      "Adicione ao menos um repertório sociocultural legitimado (ex.: Constituição de 1988, dados do IBGE ou pensador pertinente).",
    );
  }
  if (suggestions.length === 0) {
    suggestions.push(
      "Excelente base! Faça uma leitura final focada em precisão vocabular e pontuação para buscar a nota máxima.",
    );
  }

  return {
    totalScore,
    scores,
    justifications,
    strengths,
    improvements,
    suggestions,
    highlights,
    repeatedConnectives,
    c5Elements,
    riskAlert,
    metrics,
    source: "local",
  };
}
