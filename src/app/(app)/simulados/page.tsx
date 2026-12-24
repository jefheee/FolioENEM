import { requireUser } from "@/lib/supabase/require-user";
import {
  SimuladosHub,
  type ExamRow,
  type SimulationSummary,
} from "@/components/simulation/SimuladosHub";

export default async function SimuladosPage() {
  const { supabase, user, profile } = await requireUser();

  const [{ data: exams }, { data: sims }] = await Promise.all([
    supabase
      .from("exams")
      .select("id, year, application_type, day, title, total_questions, essay_theme, booklet_theme")
      .order("year", { ascending: false })
      .order("day", { ascending: true }),
    supabase
      .from("simulations")
      .select(
        "id, mode, status, started_at, finished_at, raw_score, estimated_tri_score, language_choice, exams(title)",
      )
      .eq("user_id", user.id)
      .order("started_at", { ascending: false })
      .limit(30),
  ]);

  const history: SimulationSummary[] = (sims ?? []).map((s) => {
    const ex = Array.isArray(s.exams) ? s.exams[0] : s.exams;
    return {
      id: s.id,
      mode: s.mode,
      status: s.status,
      started_at: s.started_at,
      finished_at: s.finished_at,
      raw_score: s.raw_score,
      estimated_tri_score: s.estimated_tri_score,
      language_choice: s.language_choice,
      exam_title: ex?.title ?? null,
    };
  });

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="border-b border-border pb-5 space-y-1">
        <p className="font-mono text-xs uppercase tracking-widest text-muted-foreground">
          Simulação Fiel ao Dia da Prova
        </p>
        <h1 className="font-serif text-3xl font-medium">Simulados Oficiais ENEM</h1>
      </div>

      <SimuladosHub
        exams={(exams ?? []) as ExamRow[]}
        history={history}
        defaultLanguage={(profile?.preferred_language as "ingles" | "espanhol") ?? "ingles"}
      />
    </div>
  );
}
