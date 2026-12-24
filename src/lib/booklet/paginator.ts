import type { EnemArea } from "@/lib/pedagogy/taxonomy";

export interface BookletAlternative {
  letter: string;
  text: string;
  file: string | null;
}

export interface BookletQuestion {
  id: string;
  number: number;
  area: EnemArea;
  discipline: string;
  topic: string;
  context_md: string;
  statement_md: string;
  alternatives_json: BookletAlternative[];
  correct_option: string | null;
  is_annulled: boolean;
  images_json: string[];
  shared_passage_id?: string | null;
  booklet_page?: number | null;
}

export interface EssaySupportingText {
  label: string;
  title?: string;
  body: string;
  citation?: string;
  image?: string | null;
}

export type BookletPage =
  | {
      type: "cover";
      pageNumber: number;
    }
  | {
      type: "shared_passage";
      pageNumber: number;
      area: EnemArea;
      isAreaStart: boolean;
      areaRangeLabel: string;
      sharedPassageId: string;
      title: string;
      subtitle?: string;
      body: string;
      citation?: string;
      questionNumbers: number[];
    }
  | {
      type: "questions";
      pageNumber: number;
      area: EnemArea;
      isAreaStart: boolean;
      areaRangeLabel: string;
      leftColumn: BookletQuestion[];
      rightColumn: BookletQuestion[];
      allQuestions: BookletQuestion[];
    }
  | {
      type: "essay_proposal";
      pageNumber: number;
      theme: string | null;
      supportingTexts: EssaySupportingText[];
    }
  | {
      type: "essay_draft";
      pageNumber: number;
    };

export interface PaginatedBooklet {
  pages: BookletPage[];
  questionToPageIndex: Record<string, number>;
  essayProposalPageIndex: number | null;
  essayDraftPageIndex: number | null;
}

export interface PaginateOptions {
  hasEssay: boolean;
  essayTheme: string | null;
  essaySupportingTexts?: EssaySupportingText[] | null;
  day: 1 | 2;
}

function getAreaRangeLabel(area: EnemArea, questions: BookletQuestion[]): string {
  const areaQs = questions.filter((q) => q.area === area);
  if (areaQs.length === 0) return "";
  const min = Math.min(...areaQs.map((q) => q.number));
  const max = Math.max(...areaQs.map((q) => q.number));
  if (min === max) return `Questão ${String(min).padStart(2, "0")}`;
  return `Questões de ${String(min).padStart(2, "0")} a ${String(max).padStart(2, "0")}`;
}

function estimateQuestionWeight(q: BookletQuestion): number {
  const textLen = (q.context_md?.length ?? 0) + (q.statement_md?.length ?? 0);
  const altLen = (q.alternatives_json ?? []).reduce(
    (sum, a) => sum + (a.text?.length ?? 0),
    0,
  );
  const imgWeight = (q.images_json?.length ?? 0) * 1.4;
  return 0.95 + (textLen + altLen) / 620 + imgWeight;
}

function splitIntoTwoColumns(qs: BookletQuestion[]): {
  leftColumn: BookletQuestion[];
  rightColumn: BookletQuestion[];
} {
  if (qs.length <= 1) {
    return { leftColumn: qs, rightColumn: [] };
  }
  const mid = Math.ceil(qs.length / 2);
  return {
    leftColumn: qs.slice(0, mid),
    rightColumn: qs.slice(mid),
  };
}

/**
 * Extrai título, corpo e citação ABNT de um bloco de texto-base compartilhado.
 */
function parseSharedPassage(
  group: BookletQuestion[],
  sharedId: string,
): {
  title: string;
  subtitle?: string;
  body: string;
  citation?: string;
} {
  const nums = group.map((q) => q.number).sort((a, b) => a - b);
  const min = String(nums[0]).padStart(2, "0");
  const max = String(nums[nums.length - 1]).padStart(2, "0");
  const fallbackTitle =
    nums.length > 1
      ? `Texto para as Questões de ${min} a ${max}.`
      : `Texto para a Questão ${min}.`;

  const sourceText = group[0]?.context_md?.trim() ?? "";
  if (!sourceText) {
    return {
      title: fallbackTitle,
      body: `Texto-base compartilhado (${sharedId}).`,
    };
  }

  const lines = sourceText.split("\n");
  let title = fallbackTitle;
  let startIdx = 0;

  if (/^texto para as quest[õo]es/i.test(lines[0] ?? "")) {
    title = lines[0].trim();
    startIdx = 1;
  }

  const remaining = lines.slice(startIdx).join("\n").trim();
  const paragraphs = remaining.split(/\n{2,}/);

  let subtitle: string | undefined;
  let body = remaining;
  let citation: string | undefined;

  if (paragraphs.length >= 2 && paragraphs[0].length < 90 && !paragraphs[0].includes(".")) {
    subtitle = paragraphs[0].trim();
    body = paragraphs.slice(1).join("\n\n").trim();
  }

  const bodyLines = body.split("\n");
  const lastLine = bodyLines[bodyLines.length - 1]?.trim() ?? "";
  if (
    bodyLines.length > 2 &&
    (/^[A-ZÁÉÍÓÚÂÊÔÃÕÇ]{2,},/.test(lastLine) || /Disponível em:/i.test(lastLine))
  ) {
    citation = lastLine;
    body = bodyLines.slice(0, -1).join("\n").trim();
  }

  return { title, subtitle, body, citation };
}

export function paginateBooklet(
  questions: BookletQuestion[],
  options: PaginateOptions,
): PaginatedBooklet {
  const pages: BookletPage[] = [{ type: "cover", pageNumber: 1 }];
  const questionToPageIndex: Record<string, number> = {};
  const seenAreas = new Set<EnemArea>();
  const emittedSharedPassages = new Set<string>();

  let essayProposalPageIndex: number | null = null;
  let essayDraftPageIndex: number | null = null;
  let essayInserted = false;

  const insertEssayPages = () => {
    if (!options.hasEssay || essayInserted) return;
    essayInserted = true;

    essayProposalPageIndex = pages.length;
    pages.push({
      type: "essay_proposal",
      pageNumber: pages.length + 1,
      theme: options.essayTheme,
      supportingTexts: options.essaySupportingTexts ?? [],
    });

    essayDraftPageIndex = pages.length;
    pages.push({
      type: "essay_draft",
      pageNumber: pages.length + 1,
    });
  };

  let i = 0;
  while (i < questions.length) {
    const q = questions[i];

    // No Dia 1 oficial, a Proposta de Redação e o Rascunho vêm logo após Linguagens (<= 45) e antes de Humanas (>= 46)
    if (options.hasEssay && !essayInserted && options.day === 1 && q.area === "CH") {
      insertEssayPages();
    }

    // Se houver texto compartilhado ainda não emitido, cria página dedicada com linhas numeradas
    if (q.shared_passage_id && !emittedSharedPassages.has(q.shared_passage_id)) {
      const spId = q.shared_passage_id;
      emittedSharedPassages.add(spId);
      const group = questions.filter((item) => item.shared_passage_id === spId);
      const parsed = parseSharedPassage(group, spId);
      const isAreaStart = !seenAreas.has(q.area);
      if (isAreaStart) seenAreas.add(q.area);

      pages.push({
        type: "shared_passage",
        pageNumber: pages.length + 1,
        area: q.area,
        isAreaStart,
        areaRangeLabel: getAreaRangeLabel(q.area, questions),
        sharedPassageId: spId,
        title: parsed.title,
        subtitle: parsed.subtitle,
        body: parsed.body,
        citation: parsed.citation,
        questionNumbers: group.map((g) => g.number),
      });
    }

    const currentArea = q.area;
    const isAreaStart = !seenAreas.has(currentArea);
    if (isAreaStart) seenAreas.add(currentArea);

    const pageQuestions: BookletQuestion[] = [];
    let accumulatedWeight = 0;
    const fixedBookletPage = q.booklet_page ?? null;

    while (i < questions.length) {
      const candidate = questions[i];
      if (candidate.area !== currentArea) break;

      // Se a próxima questão abre um novo texto compartilhado diferente, fecha esta página antes
      if (
        candidate.shared_passage_id &&
        !emittedSharedPassages.has(candidate.shared_passage_id) &&
        pageQuestions.length > 0
      ) {
        break;
      }

      if (
        fixedBookletPage !== null &&
        candidate.booklet_page !== null &&
        candidate.booklet_page !== fixedBookletPage
      ) {
        break;
      }

      const w = estimateQuestionWeight(candidate);
      if (
        pageQuestions.length >= 2 &&
        (pageQuestions.length >= 4 || accumulatedWeight + w > 3.6)
      ) {
        break;
      }

      pageQuestions.push(candidate);
      accumulatedWeight += w;
      i++;
    }

    const pageIndex = pages.length;
    for (const pq of pageQuestions) {
      questionToPageIndex[pq.id] = pageIndex;
    }

    const { leftColumn, rightColumn } = splitIntoTwoColumns(pageQuestions);
    pages.push({
      type: "questions",
      pageNumber: pages.length + 1,
      area: currentArea,
      isAreaStart,
      areaRangeLabel: getAreaRangeLabel(currentArea, questions),
      leftColumn,
      rightColumn,
      allQuestions: pageQuestions,
    });
  }

  // Se ainda não inseriu a redação (ex: simulado só com LC ou ordem custom), insere ao final
  if (options.hasEssay && !essayInserted) {
    insertEssayPages();
  }

  return {
    pages,
    questionToPageIndex,
    essayProposalPageIndex,
    essayDraftPageIndex,
  };
}
