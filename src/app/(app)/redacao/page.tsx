import { isAiEnabled } from "@/lib/ai/gemini";
import { requireUser } from "@/lib/supabase/require-user";
import {
  EssayStudio,
  type EssayThemeRow,
  type ReferenceEssayRow,
  type SavedEssayRow,
} from "@/components/essay/EssayStudio";

export default async function RedacaoPage() {
  const { supabase, user } = await requireUser();
  const aiEnabled = isAiEnabled();

  const [{ data: themes }, { data: refs }, { data: saved }] = await Promise.all([
    supabase
      .from("essay_themes")
      .select("id, year, application_type, title, axis")
      .order("year", { ascending: false }),
    supabase
      .from("reference_essays")
      .select("id, year, theme_title, author_label, essay_text, commentary_md")
      .order("year", { ascending: false }),
    supabase
      .from("essays")
      .select("*")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false })
      .limit(30),
  ]);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="border-b border-border pb-5 space-y-1">
        <p className="font-mono text-xs uppercase tracking-widest text-muted-foreground">
          Cartilha INEP 2025 · Competências C1–C5
        </p>
        <h1 className="font-serif text-3xl font-medium text-foreground">
          Laboratório de Redação
        </h1>
      </div>

      <EssayStudio
        themes={(themes ?? []) as EssayThemeRow[]}
        referenceEssays={(refs ?? []) as ReferenceEssayRow[]}
        savedEssays={(saved ?? []) as SavedEssayRow[]}
        aiEnabled={aiEnabled}
      />
    </div>
  );
}
