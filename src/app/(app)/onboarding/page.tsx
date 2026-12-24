import { requireUser } from "@/lib/supabase/require-user";
import {
  OnboardingFlow,
  type OnboardingInitialData,
} from "@/components/onboarding/OnboardingFlow";

export default async function OnboardingPage() {
  const { user, profile } = await requireUser();

  const initial: OnboardingInitialData = {
    fullName:
      profile?.full_name ??
      (user.user_metadata?.full_name as string | undefined) ??
      (user.user_metadata?.name as string | undefined) ??
      null,
    targetCourse: profile?.target_course ?? "",
    preferredLanguage:
      profile?.preferred_language === "espanhol" ? "espanhol" : "ingles",
    weeklyStudyHours:
      profile?.weekly_study_hours !== null &&
      profile?.weekly_study_hours !== undefined
        ? Number(profile.weekly_study_hours)
        : 10,
    targetScoreLc:
      profile?.target_score_lc !== null && profile?.target_score_lc !== undefined
        ? Number(profile.target_score_lc)
        : null,
    targetScoreCh:
      profile?.target_score_ch !== null && profile?.target_score_ch !== undefined
        ? Number(profile.target_score_ch)
        : null,
    targetScoreCn:
      profile?.target_score_cn !== null && profile?.target_score_cn !== undefined
        ? Number(profile.target_score_cn)
        : null,
    targetScoreMt:
      profile?.target_score_mt !== null && profile?.target_score_mt !== undefined
        ? Number(profile.target_score_mt)
        : null,
    targetScoreEssay:
      profile?.target_score_essay !== null &&
      profile?.target_score_essay !== undefined
        ? Number(profile.target_score_essay)
        : null,
  };

  return <OnboardingFlow initial={initial} />;
}
