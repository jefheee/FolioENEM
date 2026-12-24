import { createClient } from "@/lib/supabase/server";

export type AiEndpoint = "explain" | "feynman" | "grade_essay" | "transcribe_essay";

const HOURLY_LIMITS: Record<AiEndpoint, number> = {
  explain: 40,
  feynman: 25,
  grade_essay: 12,
  transcribe_essay: 15,
};

/**
 * Rate limiter fail-closed por usuário autenticado via public.ai_usage_logs.
 * Se a verificação falhar por erro de banco, bloqueia a requisição (fail-closed).
 */
export async function checkAndRecordAiUsage(
  userId: string,
  endpoint: AiEndpoint,
): Promise<{ allowed: boolean; remaining: number }> {
  const supabase = await createClient();
  const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000).toISOString();

  const { count, error: countError } = await supabase
    .from("ai_usage_logs")
    .select("*", { count: "exact", head: true })
    .eq("user_id", userId)
    .eq("endpoint", endpoint)
    .gte("created_at", oneHourAgo);

  if (countError || count === null) {
    return { allowed: false, remaining: 0 };
  }

  const limit = HOURLY_LIMITS[endpoint];
  if (count >= limit) {
    return { allowed: false, remaining: 0 };
  }

  const { error: insertError } = await supabase
    .from("ai_usage_logs")
    .insert({ user_id: userId, endpoint });

  if (insertError) {
    return { allowed: false, remaining: 0 };
  }

  return { allowed: true, remaining: Math.max(0, limit - count - 1) };
}
