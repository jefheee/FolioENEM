/**
 * Motor local de análise e autoavaliação de redação ENEM (100% SEM IA).
 * Alinhado integralmente à Cartilha do Participante INEP 2025.
 */

export type CompetencyLevelScore = 0 | 40 | 80 | 120 | 160 | 200;

export type CompetencyKey = "c1" | "c2" | "c3" | "c4" | "c5";

export type C5ElementKey = "agente" | "acao" | "meio_modo" | "efeito" | "detalhamento";

export interface LocalEssayMetrics {
  wordCount: number;
  charCount: number;
  estimatedLines: number;
  paragraphCount: number;
  interParagraphConnectives: string[];
  intraParagraphConnectives: string[];
  totalConnectivesCount: number;
  lengthStatus: "insuficiente" | "curta" | "adequada" | "excedida";
  alerts: string[];
}

export interface RubricLevelDescriptor {
  score: CompetencyLevelScore;
  title: string;
  summary: string;
}

export interface InepRubricCompetency {
  key: CompetencyKey;
  label: string;
  shortTitle: string;
  description: string;
  levels: RubricLevelDescriptor[];
}

export interface C5ElementDescriptor {
  key: C5ElementKey;
  label: string;
  description: string;
  example: string;
}

export const INEP_RUBRIC_COMPETENCIES: InepRubricCompetency[] = [
  {
    key: "c1",
    label: "Competência 1",
    shortTitle: "Norma Culta (Escrita Formal)",
    description:
      "Demonstrar domínio da modalidade escrita formal da língua portuguesa (estrutura sintática, concordância, regência, crase, ortografia e pontuação).",
    levels: [
      {
        score: 0,
        title: "Desconhecimento da escrita formal",
        summary: "Estrutura sintática inexistente ou texto incompreensível.",
      },
      {
        score: 40,
        title: "Domínio precário",
        summary:
          "Estrutura sintática deficitária com muitos desvios gramaticais, de escolha de registro e de convenções da escrita.",
      },
      {
        score: 80,
        title: "Domínio insuficiente",
        summary:
          "Estrutura sintática deficitária OU muitos desvios gramaticais e de convenções da escrita ao longo do texto.",
      },
      {
        score: 120,
        title: "Domínio mediano",
        summary:
          "Estrutura sintática regular com alguns desvios gramaticais, de registro ou de pontuação.",
      },
      {
        score: 160,
        title: "Bom domínio",
        summary:
          "Boa estrutura sintática com poucos desvios gramaticais e de convenções da escrita.",
      },
      {
        score: 200,
        title: "Excelente domínio",
        summary:
          "Estrutura sintática excelente (no máximo uma falha pontual) e no máximo dois desvios leves admitidos como excepcionalidade.",
      },
    ],
  },
  {
    key: "c2",
    label: "Competência 2",
    shortTitle: "Tema, Estrutura e Repertório",
    description:
      "Compreender a proposta de redação e aplicar conceitos das várias áreas de conhecimento para desenvolver o tema dentro do texto dissertativo-argumentativo.",
    levels: [
      {
        score: 0,
        title: "Fuga ao tema / não atendimento",
        summary:
          "Fuga total ao tema ou não atendimento à estrutura dissertativo-argumentativa.",
      },
      {
        score: 40,
        title: "Tangenciamento do tema",
        summary:
          "Apresenta o assunto, tangenciando o tema, ou demonstra domínio precário do tipo textual com traços constantes de outros tipos.",
      },
      {
        score: 80,
        title: "Cópia ou estrutura embrionária",
        summary:
          "Desenvolve o tema recorrendo à cópia de trechos dos textos motivadores ou apresenta domínio insuficiente da dissertação.",
      },
      {
        score: 120,
        title: "Argumentação previsível",
        summary:
          "Desenvolve o tema por meio de argumentação previsível com repertório baseado apenas nos textos motivadores ou não legitimado.",
      },
      {
        score: 160,
        title: "Repertório legitimado",
        summary:
          "Desenvolve bem o tema com domínio da dissertação e repertório sociocultural legitimado e pertinente, porém sem uso plenamente produtivo.",
      },
      {
        score: 200,
        title: "Repertório produtivo e autoral",
        summary:
          "Excelente domínio do texto dissertativo-argumentativo com repertório sociocultural legitimado, pertinente ao tema e usado de forma produtiva (sem 'repertório de bolso').",
      },
    ],
  },
  {
    key: "c3",
    label: "Competência 3",
    shortTitle: "Projeto de Texto e Argumentação",
    description:
      "Selecionar, relacionar, organizar e interpretar informações, fatos, opiniões e argumentos em defesa de um ponto de vista.",
    levels: [
      {
        score: 0,
        title: "Sem defesa de ponto de vista",
        summary:
          "Informações, fatos e opiniões não relacionados ao tema e sem defesa de um ponto de vista.",
      },
      {
        score: 40,
        title: "Desorganização / contradição",
        summary:
          "Informações pouco relacionadas ao tema ou incoerentes, sem defesa efetiva de tese.",
      },
      {
        score: 80,
        title: "Projeto com muitas falhas",
        summary:
          "Apresenta informações e opiniões relacionadas ao tema, mas desorganizadas ou contraditórias, limitadas aos textos motivadores.",
      },
      {
        score: 120,
        title: "Projeto com algumas falhas",
        summary:
          "Apresenta tese e argumentos relacionados ao tema, mas com lacunas de desenvolvimento (causas/consequências pouco aprofundadas).",
      },
      {
        score: 160,
        title: "Bom projeto de texto",
        summary:
          "Projeto de texto claro com seleção e organização consistentes de argumentos, apresentando apenas poucas lacunas de aprofundamento.",
      },
      {
        score: 200,
        title: "Projeto estratégico completo",
        summary:
          "Projeto de texto estratégico de ponta a ponta: tese clara, argumentos desenvolvidos com relações de causa e consequência e autoria consistente.",
      },
    ],
  },
  {
    key: "c4",
    label: "Competência 4",
    shortTitle: "Coesão e Operadores Argumentativos",
    description:
      "Demonstrar conhecimento dos mecanismos linguísticos necessários para a construção da argumentação (articulação inter e intraparágrafos).",
    levels: [
      {
        score: 0,
        title: "Ausência de articulação",
        summary: "Não articula as informações no texto.",
      },
      {
        score: 40,
        title: "Articulação precária",
        summary: "Articula as partes do texto de forma precária, com frases soltas.",
      },
      {
        score: 80,
        title: "Articulação insuficiente",
        summary:
          "Articula as partes do texto de forma insuficiente, com muitas inadequações e repertório muito limitado de conectivos.",
      },
      {
        score: 120,
        title: "Articulação mediana",
        summary:
          "Articula as partes do texto de forma mediana, com inadequações ou repetições mecânicas de conectivos.",
      },
      {
        score: 160,
        title: "Boa articulação",
        summary:
          "Articula bem as partes do texto com repertório diversificado de recursos coesivos e poucas inadequações.",
      },
      {
        score: 200,
        title: "Articulação expressiva",
        summary:
          "Articula muito bem o texto com presença expressiva de operadores argumentativos interparágrafos (ao menos 2 parágrafos) e intraparágrafos, sem repetições excessivas ou inadequações.",
      },
    ],
  },
  {
    key: "c5",
    label: "Competência 5",
    shortTitle: "Proposta de Intervenção",
    description:
      "Elaborar proposta de intervenção para o problema abordado, respeitando os direitos humanos, contendo os 5 elementos válidos.",
    levels: [
      {
        score: 0,
        title: "Ausente ou fere Direitos Humanos",
        summary:
          "Não apresenta proposta de intervenção, propõe algo sem relação com o assunto ou desrespeita os Direitos Humanos.",
      },
      {
        score: 40,
        title: "1 elemento válido",
        summary:
          "Apresenta proposta vaga, precária ou apenas 1 elemento válido (ou tangencia o tema).",
      },
      {
        score: 80,
        title: "2 elementos válidos",
        summary:
          "Elabora proposta insuficiente relacionada ao tema com apenas 2 elementos válidos.",
      },
      {
        score: 120,
        title: "3 elementos válidos",
        summary:
          "Elabora proposta mediana relacionada ao tema com 3 elementos válidos.",
      },
      {
        score: 160,
        title: "4 elementos válidos",
        summary:
          "Elabora boa proposta articulada à discussão desenvolvida no texto com 4 elementos válidos.",
      },
      {
        score: 200,
        title: "5 elementos válidos completos",
        summary:
          "Elabora proposta muito bem detalhada, articulada ao projeto de texto, com Agente + Ação + Meio/Modo + Efeito + Detalhamento.",
      },
    ],
  },
];

export const C5_ELEMENTS: C5ElementDescriptor[] = [
  {
    key: "agente",
    label: "Agente",
    description:
      "Quem vai executar a ação (evite agentes nulos como 'alguém', 'todos', 'a sociedade' sem especificação; prefira Ministérios, Estado, escolas, mídia).",
    example: "O Ministério da Educação, em parceria com as secretarias estaduais...",
  },
  {
    key: "acao",
    label: "Ação",
    description:
      "O que deve ser feito de forma concreta e prática para enfrentar o problema central.",
    example: "...deve implementar programas contínuos de letramento digital nas escolas públicas...",
  },
  {
    key: "meio_modo",
    label: "Meio / Modo",
    description:
      "Como ou por intermédio de que a ação será realizada ('por meio de', 'mediante', 'através de').",
    example: "...por meio do redirecionamento de verbas federais e de oficinas semanais obrigatórias...",
  },
  {
    key: "efeito",
    label: "Efeito / Finalidade",
    description:
      "Para que a ação será feita e qual resultado concreto se espera alcançar ('a fim de', 'com o intuito de', 'para que').",
    example: "...a fim de reduzir a vulnerabilidade juvenil à desinformação e ampliar o senso crítico.",
  },
  {
    key: "detalhamento",
    label: "Detalhamento",
    description:
      "Informação extra (exemplificação, justificativa ou especificação) que aprofunda qualquer um dos 4 elementos acima.",
    example: "...órgão responsável pelas diretrizes curriculares nacionais (detalhamento do agente).",
  },
];

const INTER_PARAGRAPH_CONNECTIVES: string[] = [
  "em primeiro plano",
  "primeiramente",
  "a princípio",
  "em primeira análise",
  "sob essa ótica",
  "sob esse viés",
  "sob essa perspectiva",
  "nesse contexto",
  "nesse sentido",
  "nesse cenário",
  "diante disso",
  "diante desse cenário",
  "ademais",
  "além disso",
  "outrossim",
  "em segundo plano",
  "em segunda análise",
  "paralelamente",
  "soma-se a isso",
  "por outro lado",
  "em contrapartida",
  "não obstante",
  "todavia",
  "entretanto",
  "contudo",
  "portanto",
  "desse modo",
  "dessa forma",
  "dessa maneira",
  "em suma",
  "logo",
  "assim",
  "sendo assim",
  "por fim",
  "em conclusão",
  "por conseguinte",
  "infere-se",
  "torna-se evidente",
];

const INTRA_PARAGRAPH_CONNECTIVES: string[] = [
  "visto que",
  "haja vista",
  "uma vez que",
  "já que",
  "porque",
  "porquanto",
  "pois",
  "entretanto",
  "todavia",
  "contudo",
  "no entanto",
  "porém",
  "embora",
  "ainda que",
  "apesar de",
  "mesmo que",
  "consequentemente",
  "por conseguinte",
  "como consequência",
  "além de",
  "ou seja",
  "isto é",
  "a fim de",
  "com o intuito de",
  "para que",
  "por meio de",
  "mediante",
  "através de",
  "assim como",
  "tal como",
  "bem como",
  "enquanto",
  "portanto",
  "logo",
  "desse modo",
  "dessa forma",
  "nesse sentido",
  "por sua vez",
  "de modo que",
  "de maneira que",
  "sob essa lógica",
  "em virtude de",
  "devido a",
  "graças a",
];

function stripAccents(value: string): string {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function containsPhrase(normalizedText: string, phrase: string): boolean {
  const normPhrase = stripAccents(phrase);
  const re = new RegExp(`(?:^|[^a-z0-9])${escapeRegExp(normPhrase)}(?:$|[^a-z0-9])`, "i");
  return re.test(normalizedText);
}

/**
 * Estima a quantidade de linhas na folha oficial pautada do ENEM (~70 caracteres/linha por parágrafo).
 */
function estimateOfficialLines(paragraphs: string[]): number {
  if (paragraphs.length === 0) return 0;
  const CHARS_PER_LINE = 70;
  return paragraphs.reduce((acc, p) => acc + Math.max(1, Math.ceil(p.length / CHARS_PER_LINE)), 0);
}

export function analyzeEssayLocally(text: string): LocalEssayMetrics {
  const trimmed = text.trim();
  if (!trimmed) {
    return {
      wordCount: 0,
      charCount: 0,
      estimatedLines: 0,
      paragraphCount: 0,
      interParagraphConnectives: [],
      intraParagraphConnectives: [],
      totalConnectivesCount: 0,
      lengthStatus: "insuficiente",
      alerts: ["Comece escrevendo sua redação para ativar a análise em tempo real."],
    };
  }

  const paragraphs = trimmed
    .split(/\n+/)
    .map((p) => p.trim())
    .filter((p) => p.length > 0);

  const words = trimmed.split(/\s+/).filter(Boolean);
  const wordCount = words.length;
  const charCount = trimmed.length;
  const paragraphCount = paragraphs.length;
  const estimatedLines = estimateOfficialLines(paragraphs);

  // Interparágrafos: verifica a abertura (primeiros 90 chars) de cada parágrafo (especialmente a partir do 2º)
  const interFound = new Set<string>();
  const normalizedOpenings = paragraphs.map((p, idx) => ({
    idx,
    opening: stripAccents(p.slice(0, 90)),
  }));

  for (const conn of INTER_PARAGRAPH_CONNECTIVES) {
    for (const item of normalizedOpenings) {
      // No 1º parágrafo, aceita conectivos iniciais explícitos; nos demais, qualquer operador de abertura
      if (item.idx === 0 && !["em primeiro plano", "primeiramente", "a princípio"].includes(conn)) {
        continue;
      }
      if (containsPhrase(item.opening, conn)) {
        interFound.add(conn);
        break;
      }
    }
  }

  // Intraparágrafos: analisa o corpo completo do texto
  const normalizedFull = stripAccents(trimmed);
  const intraFound = new Set<string>();
  for (const conn of INTRA_PARAGRAPH_CONNECTIVES) {
    if (containsPhrase(normalizedFull, conn)) {
      intraFound.add(conn);
    }
  }

  const interParagraphConnectives = Array.from(interFound);
  const intraParagraphConnectives = Array.from(intraFound);
  const totalConnectivesCount =
    interParagraphConnectives.length + intraParagraphConnectives.length;

  let lengthStatus: LocalEssayMetrics["lengthStatus"] = "adequada";
  const alerts: string[] = [];

  if (estimatedLines < 8) {
    lengthStatus = "insuficiente";
    alerts.push(
      `Texto com ~${estimatedLines} linha(s): o ENEM atribui nota zero a redações com até 7 linhas escritas (texto insuficiente).`,
    );
  } else if (estimatedLines < 20) {
    lengthStatus = "curta";
    alerts.push(
      `Texto relativamente curto (~${estimatedLines} linhas). Redações 900+ costumam utilizar entre 24 e 30 linhas para desenvolver repertório e argumentação.`,
    );
  } else if (estimatedLines > 30) {
    lengthStatus = "excedida";
    alerts.push(
      `Estimativa de ~${estimatedLines} linhas ultrapassa o limite máximo oficial de 30 linhas da folha do ENEM.`,
    );
  }

  if (paragraphCount < 3) {
    alerts.push(
      `Apenas ${paragraphCount} parágrafo(s) detectado(s). Recomenda-se dividir o texto em 4 parágrafos (Introdução, D1, D2 e Conclusão).`,
    );
  } else if (paragraphCount > 5) {
    alerts.push(
      `${paragraphCount} parágrafos detectados. Avalie se algum parágrafo ficou curto demais (embrionário).`,
    );
  }

  if (paragraphCount >= 3 && interParagraphConnectives.length < 2) {
    alerts.push(
      "C4 (Coesão): poucos operadores argumentativos interparágrafos detectados no início dos parágrafos. Para alcançar 200 na C4, articule explicitamente ao menos 2 parágrafos.",
    );
  }

  if (wordCount >= 120 && intraParagraphConnectives.length < 3) {
    alerts.push(
      "C4 (Coesão): amplie a variedade de conectivos intraparágrafos (ex.: 'visto que', 'entretanto', 'por conseguinte', 'a fim de').",
    );
  }

  return {
    wordCount,
    charCount,
    estimatedLines,
    paragraphCount,
    interParagraphConnectives,
    intraParagraphConnectives,
    totalConnectivesCount,
    lengthStatus,
    alerts,
  };
}

export interface LocalSelfEvaluationInput {
  text: string;
  scores: Record<CompetencyKey, CompetencyLevelScore>;
  c5Checklist: Record<C5ElementKey, boolean>;
  notes?: string;
}

export interface LocalSelfEvaluationResult {
  totalScore: number;
  scores: Record<CompetencyKey, CompetencyLevelScore>;
  metrics: LocalEssayMetrics;
  source: "self";
  summary: string;
  strengths: string[];
  improvements: string[];
  c5Checklist: Record<C5ElementKey, boolean>;
  notes: string;
}

export function buildLocalSelfEvaluation(
  input: LocalSelfEvaluationInput,
): LocalSelfEvaluationResult {
  const { text, scores, c5Checklist, notes } = input;
  const metrics = analyzeEssayLocally(text);
  const totalScore =
    scores.c1 + scores.c2 + scores.c3 + scores.c4 + scores.c5;

  const strengths: string[] = [];
  const improvements: string[] = [];

  for (const comp of INEP_RUBRIC_COMPETENCIES) {
    const sc = scores[comp.key];
    if (sc >= 160) {
      strengths.push(`${comp.label} (${comp.shortTitle}): ${sc}/200.`);
    } else {
      const targetNext = Math.min(200, sc + 40);
      improvements.push(
        `${comp.label} (${comp.shortTitle}): ${sc}/200 — priorize evoluir para ${targetNext} revisando os critérios da Cartilha INEP.`,
      );
    }
  }

  const missingC5 = C5_ELEMENTS.filter((el) => !c5Checklist[el.key]);
  const presentC5Count = C5_ELEMENTS.length - missingC5.length;

  if (missingC5.length === 0) {
    strengths.push("Proposta de Intervenção (C5) com os 5 elementos marcados no checklist.");
  } else {
    improvements.push(
      `C5: faltam ${missingC5.length} elemento(s) no checklist (${missingC5.map((m) => m.label).join(", ")}).`,
    );
  }

  const expectedC5Score = presentC5Count * 40;
  if (scores.c5 !== expectedC5Score) {
    improvements.push(
      `Atenção à coerência na C5: você marcou ${presentC5Count} elemento(s) (referência ${expectedC5Score} pts), mas selecionou ${scores.c5} pts.`,
    );
  }

  for (const alert of metrics.alerts) {
    if (!improvements.includes(alert)) {
      improvements.push(alert);
    }
  }

  let bandText = "em construção inicial";
  if (totalScore >= 900) bandText = "de excelência (faixa 900+)";
  else if (totalScore >= 800) bandText = "muito consistente (faixa 800+)";
  else if (totalScore >= 640) bandText = "intermediário sólido, com ganho direto ao fechar lacunas específicas";
  else if (totalScore >= 440) bandText = "em consolidação estrutural";

  const summary = `Autoavaliação concluída com ${totalScore}/1000 pontos — desempenho ${bandText}. Texto com ${metrics.wordCount} palavras (~${metrics.estimatedLines} linhas em ${metrics.paragraphCount} parágrafo(s)) e ${metrics.totalConnectivesCount} conectivo(s) identificado(s).`;

  return {
    totalScore,
    scores,
    metrics,
    source: "self",
    summary,
    strengths,
    improvements,
    c5Checklist,
    notes: notes?.trim() ?? "",
  };
}
