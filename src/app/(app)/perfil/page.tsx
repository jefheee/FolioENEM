import { requireUser } from "@/lib/supabase/require-user";
import { ProfileForm } from "@/components/profile/ProfileForm";

export default async function ProfilePage() {
  const { user, profile } = await requireUser();

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="border-b border-border pb-5 space-y-1">
        <p className="font-mono text-xs uppercase tracking-widest text-muted-foreground">
          Conta Google: {user.email}
        </p>
        <h1 className="font-serif text-3xl font-medium">Perfil e Metas de Estudo</h1>
      </div>

      <ProfileForm
        initial={{
          fullName: profile?.full_name ?? "Estudante",
          handle: profile?.handle ?? "estudante",
          targetCourse: profile?.target_course ?? "",
          targetExamYear: profile?.target_exam_year ?? 2027,
          preferredLanguage: (profile?.preferred_language as "ingles" | "espanhol") ?? "ingles",
          themePreference: (profile?.theme_preference as "dark" | "paper") ?? "dark",
          dailyGoalQuestions: profile?.daily_goal_questions ?? 20,
        }}
      />
    </div>
  );
}
