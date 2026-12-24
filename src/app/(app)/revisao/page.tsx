import { requireUser } from "@/lib/supabase/require-user";
import {
  ReviewWorkspace,
  type ErrorEntry,
  type GlobalFlashcard,
  type ReviewItem,
} from "@/components/review/ReviewWorkspace";

export default async function RevisaoPage() {
  const { supabase, user } = await requireUser();
  const nowIso = new Date().toISOString();

  const [{ data: dueRows }, { data: errRows }, { data: globalCards }] =
    await Promise.all([
      supabase
        .from("review_queue")
        .select(
          "id, interval_days, repetitions, question_id, questions(id, number, area, discipline, topic, context_md, statement_md, correct_option), flashcards(id, area, discipline, topic, front_md, back_md)",
        )
        .eq("user_id", user.id)
        .lte("next_review_at", nowIso)
        .order("next_review_at", { ascending: true })
        .limit(50),
      supabase
        .from("user_answers")
        .select(
          "id, question_id, selected_option, confidence_level, error_reason, feynman_note, answered_at, questions(number, area, discipline, topic, statement_md, correct_option)",
        )
        .eq("user_id", user.id)
        .or("is_correct.eq.false,confidence_level.neq.certeza")
        .order("answered_at", { ascending: false })
        .limit(80),
      supabase
        .from("flashcards")
        .select("id, area, discipline, topic, front_md")
        .is("user_id", null)
        .limit(40),
    ]);

  const dueQuestionIds = Array.from(
    new Set(
      (dueRows ?? [])
        .map((r) => {
          const q = Array.isArray(r.questions) ? r.questions[0] : r.questions;
          return q?.id ?? r.question_id ?? null;
        })
        .filter((id): id is string => Boolean(id)),
    ),
  );

  const feynmanByQuestionId = new Map<
    string,
    { feynman_note: string | null; error_reason: string | null }
  >();

  if (dueQuestionIds.length > 0) {
    const { data: noteRows } = await supabase
      .from("user_answers")
      .select("question_id, feynman_note, error_reason, answered_at")
      .eq("user_id", user.id)
      .in("question_id", dueQuestionIds)
      .order("answered_at", { ascending: false });

    for (const row of noteRows ?? []) {
      const existing = feynmanByQuestionId.get(row.question_id);
      if (!existing) {
        feynmanByQuestionId.set(row.question_id, {
          feynman_note: row.feynman_note || null,
          error_reason: row.error_reason || null,
        });
      } else {
        if (!existing.feynman_note && row.feynman_note) {
          existing.feynman_note = row.feynman_note;
        }
        if (!existing.error_reason && row.error_reason) {
          existing.error_reason = row.error_reason;
        }
      }
    }
  }

  const dueItems: ReviewItem[] = (dueRows ?? []).map((r) => {
    const q = Array.isArray(r.questions) ? r.questions[0] : r.questions;
    const fc = Array.isArray(r.flashcards) ? r.flashcards[0] : r.flashcards;
    const noteInfo = q?.id ? feynmanByQuestionId.get(q.id) : undefined;
    return {
      id: r.id,
      interval_days: r.interval_days,
      repetitions: r.repetitions,
      question: q ?? null,
      flashcard: fc ?? null,
      feynman_note: noteInfo?.feynman_note ?? null,
      error_reason: noteInfo?.error_reason ?? null,
    };
  });

  const errorEntries: ErrorEntry[] = (errRows ?? []).map((e) => ({
    id: e.id,
    question_id: e.question_id,
    selected_option: e.selected_option,
    confidence_level: e.confidence_level,
    error_reason: e.error_reason,
    feynman_note: e.feynman_note,
    answered_at: e.answered_at,
    question: Array.isArray(e.questions) ? e.questions[0] : e.questions,
  }));

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="border-b border-border pb-5 space-y-1">
        <p className="font-mono text-xs uppercase tracking-widest text-muted-foreground">
          Repetição Espaçada (SM-2)
        </p>
        <h1 className="font-serif text-3xl font-medium">
          Revisão Diária &amp; Caderno de Erros
        </h1>
      </div>

      <ReviewWorkspace
        dueItems={dueItems}
        errorEntries={errorEntries}
        sampleFlashcards={(globalCards ?? []) as GlobalFlashcard[]}
      />
    </div>
  );
}
