import Link from "next/link";
import { Compass, History } from "lucide-react";
import { requireUser } from "@/lib/supabase/require-user";
import { ProfileForm } from "@/components/profile/ProfileForm";
import { buttonVariants } from "@/components/ui/button";

export default async function ProfilePage() {
  const { user, profile } = await requireUser();

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-border pb-5">
        <div className="space-y-1">
          <p className="font-mono text-xs uppercase tracking-widest text-muted-foreground">
            Conta Google: {user.email}
          </p>
          <h1 className="font-serif text-3xl font-medium text-foreground">
            Perfil e Metas de Estudo
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/historico"
            className={buttonVariants({ variant: "outline", size: "sm" })}
          >
            <History className="w-3.5 h-3.5 mr-1.5" />
            Histórico ENEM
          </Link>
          <Link
            href="/onboarding"
            className={buttonVariants({ variant: "outline", size: "sm" })}
          >
            <Compass className="w-3.5 h-3.5 mr-1.5" />
            Refazer Diagnóstico
          </Link>
        </div>
      </div>

      <ProfileForm
        initial={{
          fullName: profile?.full_name ?? "Estudante",
          handle: profile?.handle ?? "estudante",
          targetCourse: profile?.target_course ?? "",
          targetExamYear: profile?.target_exam_year ?? 2027,
          preferredLanguage:
            (profile?.preferred_language as "ingles" | "espanhol") ?? "ingles",
          themePreference: (profile?.theme_preference as "dark" | "paper") ?? "dark",
          dailyGoalQuestions: profile?.daily_goal_questions ?? 20,
          weeklyStudyHours: profile?.weekly_study_hours ?? 10,
          targetScoreLc:
            profile?.target_score_lc != null ? Number(profile.target_score_lc) : null,
          targetScoreCh:
            profile?.target_score_ch != null ? Number(profile.target_score_ch) : null,
          targetScoreCn:
            profile?.target_score_cn != null ? Number(profile.target_score_cn) : null,
          targetScoreMt:
            profile?.target_score_mt != null ? Number(profile.target_score_mt) : null,
          targetScoreEssay:
            profile?.target_score_essay != null ? Number(profile.target_score_essay) : null,
        }}
      />
    </div>
  );
}
