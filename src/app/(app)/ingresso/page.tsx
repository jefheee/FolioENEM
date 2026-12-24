import { requireUser } from "@/lib/supabase/require-user";
import type {
  AdmissionPathway,
  CutoffCourse,
} from "@/lib/admission/calculator";
import {
  AdmissionWorkspace,
  type OfficialExamScoreOption,
  type SimulationScoreOption,
  type GradedEssayOption,
} from "@/components/admission/AdmissionWorkspace";

export default async function IngressoPage() {
  const { supabase, user, profile } = await requireUser();

  const [
    { data: rawCourses },
    { data: rawPathways },
    { data: rawHistory },
    { data: rawSimulations },
    { data: rawEssays },
  ] = await Promise.all([
    supabase
      .from("cutoff_courses")
      .select("*")
      .order("cutoff_score", { ascending: false }),
    supabase
      .from("admission_pathways")
      .select("*")
      .order("region", { ascending: false })
      .order("name", { ascending: true }),
    supabase
      .from("user_exam_history")
      .select("id, year, lc_score, ch_score, cn_score, mt_score, essay_score")
      .eq("user_id", user.id)
      .order("year", { ascending: false }),
    supabase
      .from("simulations")
      .select("id, mode, estimated_tri_score, finished_at, exams(title)")
      .eq("user_id", user.id)
      .eq("status", "completed")
      .order("finished_at", { ascending: false })
      .limit(20),
    supabase
      .from("essays")
      .select("id, theme, total_score, created_at")
      .eq("user_id", user.id)
      .eq("status", "graded")
      .order("created_at", { ascending: false })
      .limit(10),
  ]);

  const courses: CutoffCourse[] = (rawCourses ?? []).map((c) => ({
    id: c.id,
    program: c.program,
    edition_year: Number(c.edition_year),
    institution_sigla: c.institution_sigla,
    institution_name: c.institution_name,
    uf: c.uf,
    city: c.city,
    campus: c.campus ?? null,
    course_name: c.course_name,
    degree: c.degree,
    shift: c.shift,
    modality_code: c.modality_code,
    modality_label: c.modality_label,
    weight_lc: Number(c.weight_lc ?? 1),
    weight_ch: Number(c.weight_ch ?? 1),
    weight_cn: Number(c.weight_cn ?? 1),
    weight_mt: Number(c.weight_mt ?? 1),
    weight_essay: Number(c.weight_essay ?? 1),
    min_lc: Number(c.min_lc ?? 0),
    min_ch: Number(c.min_ch ?? 0),
    min_cn: Number(c.min_cn ?? 0),
    min_mt: Number(c.min_mt ?? 0),
    min_essay: Number(c.min_essay ?? 0),
    cutoff_score: Number(c.cutoff_score),
    vacancies: c.vacancies !== null && c.vacancies !== undefined ? Number(c.vacancies) : null,
    source_url: c.source_url ?? null,
    updated_at: c.updated_at,
  }));

  const pathways: AdmissionPathway[] = (rawPathways ?? []).map((p) => ({
    id: p.id,
    slug: p.slug,
    name: p.name,
    category: p.category,
    region: p.region,
    uses_enem: Boolean(p.uses_enem),
    eligibility_rules_json: p.eligibility_rules_json,
    calendar_events_json: p.calendar_events_json,
    required_docs_json: p.required_docs_json,
    official_url: p.official_url,
    last_verified_at: p.last_verified_at,
  }));

  const officialHistory: OfficialExamScoreOption[] = (rawHistory ?? []).map(
    (h) => ({
      id: h.id,
      year: Number(h.year),
      lc: Number(h.lc_score ?? 0),
      ch: Number(h.ch_score ?? 0),
      cn: Number(h.cn_score ?? 0),
      mt: Number(h.mt_score ?? 0),
      essay: Number(h.essay_score ?? 0),
    }),
  );

  const simulations: SimulationScoreOption[] = (rawSimulations ?? []).map(
    (s) => {
      const ex = Array.isArray(s.exams) ? s.exams[0] : s.exams;
      return {
        id: s.id,
        mode: s.mode,
        estimatedTriScore:
          s.estimated_tri_score !== null && s.estimated_tri_score !== undefined
            ? Number(s.estimated_tri_score)
            : null,
        finishedAt: s.finished_at,
        examTitle: ex?.title ?? "Simulado Fólio",
      };
    },
  );

  const gradedEssays: GradedEssayOption[] = (rawEssays ?? []).map((e) => ({
    id: e.id,
    theme: e.theme ?? "Redação corrigida",
    totalScore: Number(e.total_score ?? 0),
    createdAt: e.created_at,
  }));

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8">
      <AdmissionWorkspace
        courses={courses}
        pathways={pathways}
        officialHistory={officialHistory}
        simulations={simulations}
        gradedEssays={gradedEssays}
        targetCourse={profile?.target_course ?? null}
      />
    </div>
  );
}
