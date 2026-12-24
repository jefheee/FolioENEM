import type { CutoffCourse } from "@/lib/admission/calculator";
import type { CourseWeights } from "@/lib/workspace/types";

function normalizeText(val: string | null | undefined): string {
  return (val ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

export function computeCourseWeightsFromCutoffs(
  courses: CutoffCourse[],
  targetCourse: string | null | undefined,
  targetUf?: string | null,
): CourseWeights | null {
  const cleanCourse = normalizeText(targetCourse);
  if (!cleanCourse || courses.length === 0) return null;

  const matchingCourse = courses.filter((c) => {
    const name = normalizeText(c.course_name);
    return name === cleanCourse || name.includes(cleanCourse) || cleanCourse.includes(name);
  });

  if (matchingCourse.length === 0) return null;

  const cleanUf = normalizeText(targetUf);
  const ufFiltered = cleanUf
    ? matchingCourse.filter((c) => normalizeText(c.uf) === cleanUf)
    : [];

  const pool = ufFiltered.length > 0 ? ufFiltered : matchingCourse;
  const acPool = pool.filter((c) => c.modality_code === "AC" || c.modality_code === "UDESC_AC");
  const samplePool = acPool.length > 0 ? acPool : pool;

  const count = samplePool.length;
  const sum = samplePool.reduce(
    (acc, c) => ({
      lc: acc.lc + Number(c.weight_lc || 1),
      ch: acc.ch + Number(c.weight_ch || 1),
      cn: acc.cn + Number(c.weight_cn || 1),
      mt: acc.mt + Number(c.weight_mt || 1),
      essay: acc.essay + Number(c.weight_essay || 1),
      cutoff: acc.cutoff + Number(c.cutoff_score || 0),
    }),
    { lc: 0, ch: 0, cn: 0, mt: 0, essay: 0, cutoff: 0 },
  );

  const round2 = (n: number) => Math.round((n / count) * 100) / 100;
  const topSample = samplePool[0];

  return {
    lc: round2(sum.lc),
    ch: round2(sum.ch),
    cn: round2(sum.cn),
    mt: round2(sum.mt),
    essay: round2(sum.essay),
    referenceCutoff: Math.round((sum.cutoff / count) * 10) / 10,
    institutionSample: topSample ? `${topSample.institution_sigla} (${topSample.uf})` : null,
  };
}

export function computeDailyGoalFromSchedule(
  daysPerWeek: number,
  minutesPerDay: 30 | 60 | 120 | 180,
): { dailyGoalQuestions: number; weeklyStudyHours: number } {
  const safeDays = Math.min(7, Math.max(1, Math.round(daysPerWeek)));
  const weeklyStudyHours = Math.max(1, Math.round((safeDays * minutesPerDay) / 60));

  const questionsMap: Record<30 | 60 | 120 | 180, number> = {
    30: 10,
    60: 20,
    120: 35,
    180: 50,
  };

  return {
    dailyGoalQuestions: questionsMap[minutesPerDay] ?? 20,
    weeklyStudyHours,
  };
}
