"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";

const SaveEssaySchema = z.object({
  essayId: z.string().uuid().optional().nullable(),
  simulationId: z.string().uuid().optional().nullable(),
  examYear: z.number().int().min(2009).max(2030).optional().nullable(),
  themeTitle: z.string().trim().min(3).max(400),
  draftText: z.string().max(8000),
  finalText: z.string().max(8000),
  lineCount: z.number().int().min(0).max(60),
});

export async function saveEssayDraft(input: z.infer<typeof SaveEssaySchema>) {
  const parsed = SaveEssaySchema.parse(input);
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("Não autenticado.");

  const payload = {
    user_id: user.id,
    simulation_id: parsed.simulationId ?? null,
    exam_year: parsed.examYear ?? null,
    theme_title: parsed.themeTitle,
    draft_text: parsed.draftText,
    final_text: parsed.finalText,
    line_count: parsed.lineCount,
    status: "draft" as const,
  };

  if (parsed.essayId) {
    const { error } = await supabase
      .from("essays")
      .update(payload)
      .eq("id", parsed.essayId)
      .eq("user_id", user.id);
    if (error) throw new Error(error.message);
    revalidatePath("/redacao");
    return { essayId: parsed.essayId };
  }

  const { data, error } = await supabase
    .from("essays")
    .insert(payload)
    .select("id")
    .single();
  if (error || !data) throw new Error(error?.message ?? "Erro ao salvar rascunho.");
  revalidatePath("/redacao");
  return { essayId: data.id };
}
