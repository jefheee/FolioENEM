"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { computeNextReview, type ReviewRating } from "@/lib/pedagogy/spaced-repetition";

const RateSchema = z.object({
  reviewId: z.string().uuid(),
  rating: z.enum(["again", "hard", "good", "easy"]),
});

export async function rateReviewItem(input: z.infer<typeof RateSchema>) {
  const parsed = RateSchema.parse(input);
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("Não autenticado.");

  const { data: current, error } = await supabase
    .from("review_queue")
    .select("id, ease_factor, interval_days, repetitions")
    .eq("id", parsed.reviewId)
    .eq("user_id", user.id)
    .single();

  if (error || !current) throw new Error("Item não encontrado na fila.");

  const next = computeNextReview(
    {
      easeFactor: Number(current.ease_factor),
      intervalDays: Number(current.interval_days),
      repetitions: Number(current.repetitions),
    },
    parsed.rating as ReviewRating,
  );

  const { error: updErr } = await supabase
    .from("review_queue")
    .update({
      ease_factor: next.easeFactor,
      interval_days: next.intervalDays,
      repetitions: next.repetitions,
      next_review_at: next.nextReviewAt.toISOString(),
      last_reviewed_at: new Date().toISOString(),
    })
    .eq("id", parsed.reviewId)
    .eq("user_id", user.id);

  if (updErr) throw new Error(updErr.message);

  revalidatePath("/revisao");
  revalidatePath("/dashboard");
  return { nextReviewAt: next.nextReviewAt.toISOString(), intervalDays: next.intervalDays };
}

export async function addFlashcardToQueue(flashcardId: string) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("Não autenticado.");

  await supabase.from("review_queue").upsert(
    {
      user_id: user.id,
      flashcard_id: flashcardId,
      next_review_at: new Date().toISOString(),
    },
    { onConflict: "user_id,flashcard_id", ignoreDuplicates: true },
  );

  revalidatePath("/revisao");
  return { ok: true };
}
