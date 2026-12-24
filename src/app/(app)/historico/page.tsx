import { requireUser } from "@/lib/supabase/require-user";
import { isAiEnabled } from "@/lib/ai/gemini";
import { listExamHistory } from "@/app/actions/history";
import { HistoryWorkspace } from "@/components/history/HistoryWorkspace";
import type {
  HistoryRecordView,
  UserScoreGoals,
} from "@/components/history/HistoryCharts";

export default async function HistoricoPage() {
  const [{ profile }, historyRows] = await Promise.all([
    requireUser(),
    listExamHistory(),
  ]);

  const goals: UserScoreGoals = {
    targetCourse: profile?.target_course ?? null,
    lc:
      profile?.target_score_lc !== null && profile?.target_score_lc !== undefined
        ? Number(profile.target_score_lc)
        : null,
    ch:
      profile?.target_score_ch !== null && profile?.target_score_ch !== undefined
        ? Number(profile.target_score_ch)
        : null,
    cn:
      profile?.target_score_cn !== null && profile?.target_score_cn !== undefined
        ? Number(profile.target_score_cn)
        : null,
    mt:
      profile?.target_score_mt !== null && profile?.target_score_mt !== undefined
        ? Number(profile.target_score_mt)
        : null,
    essay:
      profile?.target_score_essay !== null &&
      profile?.target_score_essay !== undefined
        ? Number(profile.target_score_essay)
        : null,
  };

  const preferredLanguage: "ingles" | "espanhol" =
    profile?.preferred_language === "espanhol" ? "espanhol" : "ingles";

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8">
      <HistoryWorkspace
        initialHistory={(historyRows ?? []) as HistoryRecordView[]}
        goals={goals}
        preferredLanguage={preferredLanguage}
        aiEnabled={isAiEnabled()}
      />
    </div>
  );
}
