"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { computeNextReview, type ReviewRating } from "@/lib/pedagogy/spaced-repetition";
import type { GlobalFlashcard, ReviewItem } from "@/components/review/ReviewWorkspace";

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

export async function getFlashcardsByDiscipline(
  discipline: string,
  page = 0,
  pageSize = 9,
): Promise<{
  cards: GlobalFlashcard[];
  total: number;
  page: number;
  pageSize: number;
}> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("Não autenticado.");

  const cleanDiscipline = discipline.trim();
  if (!cleanDiscipline) {
    return { cards: [], total: 0, page: 0, pageSize };
  }

  const safePage = Math.max(0, Math.floor(page));
  const safeSize = Math.min(30, Math.max(1, Math.floor(pageSize)));
  const from = safePage * safeSize;
  const to = from + safeSize - 1;

  const { data, count, error } = await supabase
    .from("flashcards")
    .select("id, area, discipline, topic, front_md, back_md", { count: "exact" })
    .eq("discipline", cleanDiscipline)
    .or(`user_id.is.null,user_id.eq.${user.id}`)
    .order("topic", { ascending: true })
    .order("id", { ascending: true })
    .range(from, to);

  if (error) throw new Error(error.message);

  return {
    cards: (data ?? []) as GlobalFlashcard[],
    total: count ?? 0,
    page: safePage,
    pageSize: safeSize,
  };
}

export async function addFlashcardToQueue(
  flashcardId: string,
): Promise<{ ok: true; item: ReviewItem }> {
  const validId = z.string().uuid().parse(flashcardId);
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("Não autenticado.");

  const { data: card, error: cardErr } = await supabase
    .from("flashcards")
    .select("id, area, discipline, topic, front_md, back_md")
    .eq("id", validId)
    .single();

  if (cardErr || !card) {
    throw new Error(cardErr?.message ?? "Flashcard não encontrado.");
  }

  const nowIso = new Date().toISOString();

  const { data: existing, error: selErr } = await supabase
    .from("review_queue")
    .select("id, interval_days, repetitions")
    .eq("user_id", user.id)
    .eq("flashcard_id", validId)
    .maybeSingle();

  if (selErr) throw new Error(selErr.message);

  let queueRow: { id: string; interval_days: number; repetitions: number };

  if (existing) {
    const { data: updated, error: updErr } = await supabase
      .from("review_queue")
      .update({ next_review_at: nowIso })
      .eq("id", existing.id)
      .eq("user_id", user.id)
      .select("id, interval_days, repetitions")
      .single();

    if (updErr || !updated) {
      throw new Error(updErr?.message ?? "Erro ao atualizar fila de revisão.");
    }
    queueRow = updated;
  } else {
    const { data: inserted, error: insErr } = await supabase
      .from("review_queue")
      .insert({
        user_id: user.id,
        flashcard_id: validId,
        next_review_at: nowIso,
      })
      .select("id, interval_days, repetitions")
      .single();

    if (insErr || !inserted) {
      throw new Error(insErr?.message ?? "Erro ao adicionar flashcard à fila.");
    }
    queueRow = inserted;
  }

  revalidatePath("/revisao");
  revalidatePath("/dashboard");

  return {
    ok: true,
    item: {
      id: queueRow.id,
      interval_days: Number(queueRow.interval_days ?? 1),
      repetitions: Number(queueRow.repetitions ?? 0),
      flashcard: {
        id: card.id,
        area: card.area,
        discipline: card.discipline,
        topic: card.topic,
        front_md: card.front_md,
        back_md: card.back_md,
      },
    },
  };
}

export async function addDeckBatchToQueue(
  discipline: string,
  limit = 10,
): Promise<{
  ok: true;
  items: ReviewItem[];
  flashcardIds: string[];
  addedCount: number;
}> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("Não autenticado.");

  const cleanDiscipline = discipline.trim();
  const safeLimit = Math.min(30, Math.max(1, Math.floor(limit)));
  if (!cleanDiscipline) {
    return { ok: true, items: [], flashcardIds: [], addedCount: 0 };
  }

  const [{ data: existingRows, error: exErr }, { data: deckCards, error: deckErr }] =
    await Promise.all([
      supabase
        .from("review_queue")
        .select("id, flashcard_id")
        .eq("user_id", user.id)
        .not("flashcard_id", "is", null),
      supabase
        .from("flashcards")
        .select("id, area, discipline, topic, front_md, back_md")
        .eq("discipline", cleanDiscipline)
        .or(`user_id.is.null,user_id.eq.${user.id}`)
        .order("topic", { ascending: true })
        .order("id", { ascending: true })
        .limit(100),
    ]);

  if (exErr) throw new Error(exErr.message);
  if (deckErr) throw new Error(deckErr.message);

  const cards = deckCards ?? [];
  if (cards.length === 0) {
    return { ok: true, items: [], flashcardIds: [], addedCount: 0 };
  }

  const existingByFlashcardId = new Map<string, string>();
  for (const row of existingRows ?? []) {
    if (row.flashcard_id) {
      existingByFlashcardId.set(String(row.flashcard_id), String(row.id));
    }
  }

  const notQueued = cards.filter((c) => !existingByFlashcardId.has(c.id));
  const alreadyQueued = cards.filter((c) => existingByFlashcardId.has(c.id));
  const selected = [...notQueued, ...alreadyQueued].slice(0, safeLimit);

  const cardById = new Map(selected.map((c) => [c.id, c]));
  const toInsert = selected.filter((c) => !existingByFlashcardId.has(c.id));
  const toUpdateIds = selected
    .filter((c) => existingByFlashcardId.has(c.id))
    .map((c) => existingByFlashcardId.get(c.id)!)
    .filter(Boolean);

  const nowIso = new Date().toISOString();
  const resultItems: ReviewItem[] = [];

  if (toInsert.length > 0) {
    const { data: inserted, error: insErr } = await supabase
      .from("review_queue")
      .insert(
        toInsert.map((c) => ({
          user_id: user.id,
          flashcard_id: c.id,
          next_review_at: nowIso,
        })),
      )
      .select("id, interval_days, repetitions, flashcard_id");

    if (insErr) throw new Error(insErr.message);
    for (const row of inserted ?? []) {
      const card = row.flashcard_id ? cardById.get(String(row.flashcard_id)) : null;
      if (card) {
        resultItems.push({
          id: row.id,
          interval_days: Number(row.interval_days ?? 1),
          repetitions: Number(row.repetitions ?? 0),
          flashcard: {
            id: card.id,
            area: card.area,
            discipline: card.discipline,
            topic: card.topic,
            front_md: card.front_md,
            back_md: card.back_md,
          },
        });
      }
    }
  }

  if (toUpdateIds.length > 0) {
    const { data: updated, error: updErr } = await supabase
      .from("review_queue")
      .update({ next_review_at: nowIso })
      .in("id", toUpdateIds)
      .eq("user_id", user.id)
      .select("id, interval_days, repetitions, flashcard_id");

    if (updErr) throw new Error(updErr.message);
    for (const row of updated ?? []) {
      const card = row.flashcard_id ? cardById.get(String(row.flashcard_id)) : null;
      if (card) {
        resultItems.push({
          id: row.id,
          interval_days: Number(row.interval_days ?? 1),
          repetitions: Number(row.repetitions ?? 0),
          flashcard: {
            id: card.id,
            area: card.area,
            discipline: card.discipline,
            topic: card.topic,
            front_md: card.front_md,
            back_md: card.back_md,
          },
        });
      }
    }
  }

  revalidatePath("/revisao");
  revalidatePath("/dashboard");

  return {
    ok: true,
    items: resultItems,
    flashcardIds: selected.map((c) => c.id),
    addedCount: resultItems.length,
  };
}
