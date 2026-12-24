import { notFound } from "next/navigation";
import { requireUser } from "@/lib/supabase/require-user";
import {
  ExamBooklet,
  type BookletQuestion,
  type SimulationData,
} from "@/components/simulation/ExamBooklet";
import type { EnemArea } from "@/lib/pedagogy/taxonomy";

export default async function SimuladoDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const { supabase, user } = await requireUser();

  const { data: sim, error } = await supabase
    .from("simulations")
    .select("*, exams(title, essay_theme)")
    .eq("id", id)
    .eq("user_id", user.id)
    .single();

  if (error || !sim) notFound();

  const stateJson = (sim.state_json ?? {}) as SimulationData["state_json"];
  const qIds = Array.isArray(stateJson.questionIds) ? stateJson.questionIds : [];

  const { data: rawQuestions } = qIds.length
    ? await supabase
        .from("questions")
        .select(
          "id, number, area, discipline, topic, context_md, statement_md, alternatives_json, correct_option, is_annulled, images_json",
        )
        .in("id", qIds)
    : { data: [] };

  const qById = new Map((rawQuestions ?? []).map((q) => [q.id, q]));
  const orderedQuestions: BookletQuestion[] = qIds
    .map((qId) => qById.get(qId))
    .filter((q): q is NonNullable<typeof q> => Boolean(q))
    .map((q) => ({
      id: q.id,
      number: q.number,
      area: q.area as EnemArea,
      discipline: q.discipline,
      topic: q.topic,
      context_md: q.context_md,
      statement_md: q.statement_md,
      alternatives_json: q.alternatives_json,
      correct_option: q.correct_option,
      is_annulled: q.is_annulled,
      images_json: q.images_json ?? [],
    }));

  const ex = Array.isArray(sim.exams) ? sim.exams[0] : sim.exams;
  const fallbackTitle =
    sim.mode === "diagnostico"
      ? "Mini-Simulado Diagnóstico (16 questões)"
      : "Simulado Personalizado";

  return (
    <ExamBooklet
      simulation={{
        id: sim.id,
        mode: sim.mode,
        status: sim.status,
        essay_order: sim.essay_order,
        remaining_seconds: sim.remaining_seconds,
        raw_score: sim.raw_score,
        estimated_tri_score: sim.estimated_tri_score,
        exam_title: ex?.title ?? fallbackTitle,
        essay_theme: ex?.essay_theme ?? null,
        state_json: stateJson,
      }}
      questions={orderedQuestions}
    />
  );
}
