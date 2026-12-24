import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";

const RandomQuestionsQuerySchema = z.object({
  area: z.enum(["LC", "CH", "CN", "MT"]).optional().nullable(),
  year: z.coerce.number().int().min(2009).max(2030).optional().nullable(),
  app: z.enum(["regular", "ppl", "digital"]).optional().nullable(),
  topic: z.string().trim().max(160).optional().nullable(),
  status: z.enum(["all", "unanswered", "wrong", "guessed", "favorite"]).optional().nullable(),
  search: z.string().trim().max(160).optional().nullable(),
  language: z.enum(["ingles", "espanhol"]).optional().nullable(),
  limit: z.coerce.number().int().min(1).max(120).optional().default(30),
  excludeIds: z.array(z.string().uuid()).max(500).optional().default([]),
});

async function handleRandomQuery(rawInput: unknown) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
  }

  const parsed = RandomQuestionsQuerySchema.safeParse(rawInput);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Parâmetros inválidos.", details: parsed.error.flatten() },
      { status: 400 },
    );
  }

  const f = parsed.data;
  let language = f.language ?? null;
  if (!language) {
    const { data: profile } = await supabase
      .from("profiles")
      .select("preferred_language")
      .eq("id", user.id)
      .maybeSingle();
    language = profile?.preferred_language === "espanhol" ? "espanhol" : "ingles";
  }

  const { data: rows, error } = await supabase.rpc("get_random_questions", {
    p_area: f.area ?? null,
    p_year: f.year ?? null,
    p_app: f.app ?? null,
    p_topic: f.topic ?? null,
    p_status: f.status ?? "all",
    p_search: f.search ?? null,
    p_language: language,
    p_limit: f.limit,
    p_exclude_ids: f.excludeIds.length > 0 ? f.excludeIds : null,
  });

  if (error) {
    return NextResponse.json(
      { error: "Erro ao sortear questões." },
      { status: 500 },
    );
  }

  const questions = ((rows ?? []) as Array<Record<string, unknown>>).map((row) => ({
    id: String(row.id),
    number: Number(row.number),
    area: String(row.area),
    discipline: String(row.discipline ?? ""),
    topic: String(row.topic ?? "Geral"),
    language: (row.language as string | null) ?? null,
    context_md: String(row.context_md ?? ""),
    statement_md: String(row.statement_md ?? ""),
    alternatives_json: row.alternatives_json ?? [],
    correct_option: (row.correct_option as string | null) ?? null,
    is_annulled: Boolean(row.is_annulled),
    images_json: row.images_json ?? [],
    incidence_weight: Number(row.incidence_weight ?? 1),
    exam_year: Number(row.exam_year ?? 2024),
    application_type: String(row.application_type ?? "regular"),
  }));

  const qIds = questions.map((q) => q.id);
  const { data: cachedRows } = qIds.length
    ? await supabase
        .from("question_explanations_cache")
        .select("question_id")
        .in("question_id", qIds)
    : { data: [] };

  const cachedExplanationIds = (cachedRows ?? []).map((r) => String(r.question_id));

  return NextResponse.json(
    { questions, cachedExplanationIds },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}

export async function POST(req: NextRequest) {
  let body: unknown = {};
  try {
    body = await req.json();
  } catch {
    body = {};
  }
  return handleRandomQuery(body);
}

export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const excludeParam = sp.get("excludeIds");
  const excludeIds = excludeParam
    ? excludeParam
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean)
    : [];

  return handleRandomQuery({
    area: sp.get("area") || null,
    year: sp.get("year") || null,
    app: sp.get("app") || null,
    topic: sp.get("topic") || null,
    status: sp.get("status") || "all",
    search: sp.get("search") || null,
    language: sp.get("language") || null,
    limit: sp.get("limit") || 30,
    excludeIds,
  });
}
