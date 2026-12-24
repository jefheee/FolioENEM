"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import type { ExamHistoryRow } from "@/lib/pedagogy/personalization";
import { autoGradeEssay } from "@/lib/pedagogy/essay-auto-grader";
import { recalculateUserWritingProfile } from "@/lib/pedagogy/writing-profile";

export type HistoryDocumentField =
  | "redacao_image_path"
  | "boletim_file_path"
  | "vista_pedagogica_file_path";

const HISTORY_BUCKET = "user-documents";
const MAX_DOCUMENT_BYTES = 10 * 1024 * 1024; // 10MB

const HistoryDocumentFieldSchema = z.enum([
  "redacao_image_path",
  "boletim_file_path",
  "vista_pedagogica_file_path",
]);

const UpsertExamHistorySchema = z.object({
  year: z.number().int().min(2009).max(2030),
  registrationNumber: z
    .string()
    .trim()
    .max(24)
    .optional()
    .nullable()
    .transform((v) => {
      if (!v) return null;
      const digits = v.replace(/\D/g, "");
      return digits.length > 0 ? digits : null;
    })
    .refine((v) => v === null || /^\d{12}$/.test(v), {
      message: "Número de inscrição deve conter exatamente 12 dígitos.",
    }),
  languageChoice: z.enum(["ingles", "espanhol"]).optional().nullable(),
  lcScore: z.number().min(0).max(1000).optional().nullable(),
  chScore: z.number().min(0).max(1000).optional().nullable(),
  cnScore: z.number().min(0).max(1000).optional().nullable(),
  mtScore: z.number().min(0).max(1000).optional().nullable(),
  essayScore: z.number().min(0).max(1000).optional().nullable(),
  c1Score: z.number().int().min(0).max(200).optional().nullable(),
  c2Score: z.number().int().min(0).max(200).optional().nullable(),
  c3Score: z.number().int().min(0).max(200).optional().nullable(),
  c4Score: z.number().int().min(0).max(200).optional().nullable(),
  c5Score: z.number().int().min(0).max(200).optional().nullable(),
  essayTranscription: z.string().max(12000).optional().nullable(),
  redacaoImagePath: z.string().max(500).optional().nullable(),
  boletimFilePath: z.string().max(500).optional().nullable(),
  vistaPedagogicaFilePath: z.string().max(500).optional().nullable(),
  notes: z.string().max(4000).optional().nullable(),
});

export type UpsertExamHistoryInput = z.input<typeof UpsertExamHistorySchema>;

function isSafeUserStoragePath(path: string, userId: string): boolean {
  if (!path || typeof path !== "string") return false;
  if (path.includes("..") || path.includes("\\") || path.includes("\0")) return false;
  return path.startsWith(`${userId}/`) && path.length > userId.length + 1;
}

interface DetectedFileType {
  ext: "jpg" | "png" | "webp" | "pdf";
  mime: "image/jpeg" | "image/png" | "image/webp" | "application/pdf";
  isImage: boolean;
}

function detectFileMagicBytes(bytes: Uint8Array): DetectedFileType | null {
  if (bytes.length < 12) return null;

  // JPEG: FF D8 FF
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return { ext: "jpg", mime: "image/jpeg", isImage: true };
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return { ext: "png", mime: "image/png", isImage: true };
  }

  // WebP: RIFF....WEBP
  if (
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return { ext: "webp", mime: "image/webp", isImage: true };
  }

  // PDF: %PDF (25 50 44 46)
  if (
    bytes[0] === 0x25 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x44 &&
    bytes[3] === 0x46
  ) {
    return { ext: "pdf", mime: "application/pdf", isImage: false };
  }

  return null;
}

export async function listExamHistory(): Promise<ExamHistoryRow[]> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("Não autenticado.");

  const { data, error } = await supabase
    .from("user_exam_history")
    .select("*")
    .eq("user_id", user.id)
    .order("year", { ascending: false });

  if (error) throw new Error("Não foi possível carregar o histórico de edições.");
  return (data ?? []) as ExamHistoryRow[];
}

export async function upsertExamHistory(input: UpsertExamHistoryInput) {
  const parsed = UpsertExamHistorySchema.parse(input);
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("Não autenticado.");

  const payload: Record<string, unknown> = {
    user_id: user.id,
    year: parsed.year,
    registration_number: parsed.registrationNumber ?? null,
    language_choice: parsed.languageChoice ?? null,
    lc_score: parsed.lcScore ?? null,
    ch_score: parsed.chScore ?? null,
    cn_score: parsed.cnScore ?? null,
    mt_score: parsed.mtScore ?? null,
    essay_score:
      parsed.essayScore !== undefined && parsed.essayScore !== null
        ? Math.round(parsed.essayScore)
        : null,
    c1_score: parsed.c1Score ?? null,
    c2_score: parsed.c2Score ?? null,
    c3_score: parsed.c3Score ?? null,
    c4_score: parsed.c4Score ?? null,
    c5_score: parsed.c5Score ?? null,
    essay_transcription: parsed.essayTranscription?.trim() || null,
    notes: parsed.notes?.trim() || null,
  };

  if (parsed.redacaoImagePath !== undefined) {
    if (
      parsed.redacaoImagePath !== null &&
      !isSafeUserStoragePath(parsed.redacaoImagePath, user.id)
    ) {
      throw new Error("Caminho de imagem de redação inválido.");
    }
    payload.redacao_image_path = parsed.redacaoImagePath;
  }

  if (parsed.boletimFilePath !== undefined) {
    if (
      parsed.boletimFilePath !== null &&
      !isSafeUserStoragePath(parsed.boletimFilePath, user.id)
    ) {
      throw new Error("Caminho de arquivo do boletim inválido.");
    }
    payload.boletim_file_path = parsed.boletimFilePath;
  }

  if (parsed.vistaPedagogicaFilePath !== undefined) {
    if (
      parsed.vistaPedagogicaFilePath !== null &&
      !isSafeUserStoragePath(parsed.vistaPedagogicaFilePath, user.id)
    ) {
      throw new Error("Caminho de arquivo da Vista Pedagógica inválido.");
    }
    payload.vista_pedagogica_file_path = parsed.vistaPedagogicaFilePath;
  }

  const { data, error } = await supabase
    .from("user_exam_history")
    .upsert(payload, { onConflict: "user_id,year" })
    .select("*")
    .single();

  if (error || !data) {
    throw new Error("Não foi possível salvar os dados desta edição do ENEM.");
  }

  const hasCompetencyScores =
    parsed.c1Score != null ||
    parsed.c2Score != null ||
    parsed.c3Score != null ||
    parsed.c4Score != null ||
    parsed.c5Score != null;

  let writingProfile = null;
  if (hasCompetencyScores) {
    writingProfile = await recalculateUserWritingProfile(supabase, user.id);
  }

  revalidatePath("/historico");
  revalidatePath("/dashboard");

  return { history: data as ExamHistoryRow, writingProfile };
}

export async function deleteExamHistory(id: string) {
  const validId = z.string().uuid().parse(id);
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("Não autenticado.");

  const { data: existing } = await supabase
    .from("user_exam_history")
    .select("redacao_image_path, boletim_file_path, vista_pedagogica_file_path")
    .eq("id", validId)
    .eq("user_id", user.id)
    .maybeSingle();

  const { error } = await supabase
    .from("user_exam_history")
    .delete()
    .eq("id", validId)
    .eq("user_id", user.id);

  if (error) {
    throw new Error("Não foi possível excluir o registro desta edição.");
  }

  if (existing) {
    const pathsToRemove = [
      existing.redacao_image_path,
      existing.boletim_file_path,
      existing.vista_pedagogica_file_path,
    ].filter((p): p is string => typeof p === "string" && isSafeUserStoragePath(p, user.id));

    if (pathsToRemove.length > 0) {
      await supabase.storage.from(HISTORY_BUCKET).remove(pathsToRemove);
    }
  }

  revalidatePath("/historico");
  revalidatePath("/dashboard");
  return { ok: true };
}

export async function uploadHistoryDocument(formData: FormData) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("Não autenticado.");

  const file = formData.get("file");
  const rawYear = formData.get("year");
  const rawField = formData.get("field");
  const rawHistoryId = formData.get("historyId");

  if (!(file instanceof File)) {
    throw new Error("Selecione um arquivo válido para envio.");
  }

  const year = z.coerce.number().int().min(2009).max(2030).parse(rawYear);
  const field = HistoryDocumentFieldSchema.parse(rawField);
  const historyId =
    rawHistoryId && typeof rawHistoryId === "string" && rawHistoryId.trim() !== ""
      ? z.string().uuid().parse(rawHistoryId.trim())
      : null;

  if (file.size <= 0) {
    throw new Error("O arquivo enviado está vazio.");
  }
  if (file.size > MAX_DOCUMENT_BYTES) {
    throw new Error("O arquivo ultrapassa o limite máximo de 10 MB.");
  }

  const allowedDeclaredMimes = new Set([
    "image/jpeg",
    "image/jpg",
    "image/png",
    "image/webp",
    "application/pdf",
    "",
  ]);
  if (!allowedDeclaredMimes.has(file.type.toLowerCase())) {
    throw new Error("Formato de arquivo não permitido. Envie JPG, PNG, WebP ou PDF.");
  }

  const arrayBuffer = await file.arrayBuffer();
  const bytes = new Uint8Array(arrayBuffer);
  const detected = detectFileMagicBytes(bytes);

  if (!detected) {
    throw new Error(
      "Assinatura de arquivo inválida. Envie uma imagem JPG, PNG, WebP ou documento PDF legítimo.",
    );
  }

  if (field === "redacao_image_path" && !detected.isImage) {
    throw new Error("A folha de redação deve ser uma imagem (JPG, PNG ou WebP).");
  }

  const sanitizedField = field.replace(/[^a-z0-9_]/g, "");
  const storagePath = `${user.id}/${year}/${sanitizedField}-${Date.now()}.${detected.ext}`;

  const { error: uploadError } = await supabase.storage
    .from(HISTORY_BUCKET)
    .upload(storagePath, bytes, {
      contentType: detected.mime,
      upsert: false,
    });

  if (uploadError) {
    throw new Error("Falha ao armazenar o arquivo no cofre privado.");
  }

  if (historyId) {
    const { data: prevRow } = await supabase
      .from("user_exam_history")
      .select(field)
      .eq("id", historyId)
      .eq("user_id", user.id)
      .maybeSingle();

    const { error: updateErr } = await supabase
      .from("user_exam_history")
      .update({ [field]: storagePath })
      .eq("id", historyId)
      .eq("user_id", user.id);

    if (updateErr) {
      await supabase.storage.from(HISTORY_BUCKET).remove([storagePath]);
      throw new Error("Não foi possível vincular o arquivo ao histórico da edição.");
    }

    const prevPath = (prevRow as Record<string, unknown> | null)?.[field];
    if (
      typeof prevPath === "string" &&
      prevPath !== storagePath &&
      isSafeUserStoragePath(prevPath, user.id)
    ) {
      await supabase.storage.from(HISTORY_BUCKET).remove([prevPath]);
    }
  }

  const { data: signed, error: signErr } = await supabase.storage
    .from(HISTORY_BUCKET)
    .createSignedUrl(storagePath, 3600);

  if (signErr || !signed?.signedUrl) {
    throw new Error("Arquivo salvo, mas não foi possível gerar o link temporário.");
  }

  revalidatePath("/historico");
  return { path: storagePath, signedUrl: signed.signedUrl };
}

export async function getHistoryDocumentSignedUrl(path: string) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("Não autenticado.");

  if (!isSafeUserStoragePath(path, user.id)) {
    throw new Error("Acesso negado ao documento solicitado.");
  }

  const { data, error } = await supabase.storage
    .from(HISTORY_BUCKET)
    .createSignedUrl(path, 3600);

  if (error || !data?.signedUrl) {
    throw new Error("Não foi possível gerar a URL de visualização do documento.");
  }

  return { signedUrl: data.signedUrl };
}

export async function removeHistoryDocument(
  historyId: string,
  field: HistoryDocumentField,
) {
  const validId = z.string().uuid().parse(historyId);
  const validField = HistoryDocumentFieldSchema.parse(field);

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("Não autenticado.");

  const { data: existing, error: fetchErr } = await supabase
    .from("user_exam_history")
    .select(validField)
    .eq("id", validId)
    .eq("user_id", user.id)
    .maybeSingle();

  if (fetchErr || !existing) {
    throw new Error("Registro de histórico não encontrado.");
  }

  const { error: updErr } = await supabase
    .from("user_exam_history")
    .update({ [validField]: null })
    .eq("id", validId)
    .eq("user_id", user.id);

  if (updErr) {
    throw new Error("Não foi possível desvincular o documento.");
  }

  const oldPath = (existing as Record<string, unknown>)[validField];
  if (typeof oldPath === "string" && isSafeUserStoragePath(oldPath, user.id)) {
    await supabase.storage.from(HISTORY_BUCKET).remove([oldPath]);
  }

  revalidatePath("/historico");
  return { ok: true };
}

const SaveExternalEssaySchema = z.object({
  origin: z.enum(["enem_anterior", "rascunho_externo"]),
  examYear: z.number().int().min(2009).max(2030).optional().nullable(),
  themeTitle: z.string().trim().min(3, "Informe o tema da redação.").max(300),
  text: z.string().trim().max(15000).optional().default(""),
  lineCount: z.number().int().min(0).max(60).optional().nullable(),
  c1Score: z.number().int().min(0).max(200).optional().nullable(),
  c2Score: z.number().int().min(0).max(200).optional().nullable(),
  c3Score: z.number().int().min(0).max(200).optional().nullable(),
  c4Score: z.number().int().min(0).max(200).optional().nullable(),
  c5Score: z.number().int().min(0).max(200).optional().nullable(),
  totalScore: z.number().int().min(0).max(1000).optional().nullable(),
  sourceImagePath: z.string().max(500).optional().nullable(),
  ocrRawText: z.string().max(15000).optional().nullable(),
});

export type SaveExternalEssayInput = z.input<typeof SaveExternalEssaySchema>;

export async function saveExternalEssayToDna(input: SaveExternalEssayInput) {
  const parsed = SaveExternalEssaySchema.parse(input);
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("Não autenticado.");

  if (
    parsed.sourceImagePath &&
    !isSafeUserStoragePath(parsed.sourceImagePath, user.id)
  ) {
    throw new Error("Caminho de imagem de redação inválido.");
  }

  const cleanText = parsed.text.trim();
  const hasOfficialScores =
    parsed.c1Score != null &&
    parsed.c2Score != null &&
    parsed.c3Score != null &&
    parsed.c4Score != null &&
    parsed.c5Score != null;

  if (!hasOfficialScores && cleanText.length < 30) {
    throw new Error(
      "Informe as notas C1–C5 ou cole/transcreva o texto da redação (mínimo de 30 caracteres) para calcular o DNA de Escrita.",
    );
  }

  const estimatedLines =
    parsed.lineCount && parsed.lineCount > 0
      ? parsed.lineCount
      : Math.max(1, Math.min(30, Math.ceil(cleanText.length / 55)));

  const localAnalysis =
    cleanText.length >= 30
      ? autoGradeEssay({
          text: cleanText,
          themeTitle: parsed.themeTitle,
          lineCount: estimatedLines,
        })
      : null;

  const c1 = hasOfficialScores ? parsed.c1Score! : (localAnalysis?.scores.c1 ?? 0);
  const c2 = hasOfficialScores ? parsed.c2Score! : (localAnalysis?.scores.c2 ?? 0);
  const c3 = hasOfficialScores ? parsed.c3Score! : (localAnalysis?.scores.c3 ?? 0);
  const c4 = hasOfficialScores ? parsed.c4Score! : (localAnalysis?.scores.c4 ?? 0);
  const c5 = hasOfficialScores ? parsed.c5Score! : (localAnalysis?.scores.c5 ?? 0);
  const totalScore = hasOfficialScores
    ? (parsed.totalScore ?? c1 + c2 + c3 + c4 + c5)
    : (localAnalysis?.totalScore ?? c1 + c2 + c3 + c4 + c5);

  const graderEngine = hasOfficialScores
    ? parsed.origin === "enem_anterior"
      ? "oficial_inep"
      : "manual"
    : "local";

  const evaluationMode = hasOfficialScores
    ? parsed.origin === "enem_anterior"
      ? "oficial_inep"
      : "self"
    : "auto_local";

  const { data: inserted, error } = await supabase
    .from("essays")
    .insert({
      user_id: user.id,
      exam_year: parsed.examYear ?? null,
      theme_title: parsed.themeTitle,
      draft_text: cleanText,
      final_text: cleanText,
      line_count: estimatedLines,
      status: "graded",
      origin: parsed.origin,
      source_image_path: parsed.sourceImagePath ?? null,
      ocr_raw_text: parsed.ocrRawText ?? null,
      grader_engine: graderEngine,
      evaluation_mode: evaluationMode,
      total_score: totalScore,
      c1_score: c1,
      c2_score: c2,
      c3_score: c3,
      c4_score: c4,
      c5_score: c5,
      ai_feedback_json: localAnalysis ?? null,
    })
    .select("*")
    .single();

  if (error || !inserted) {
    throw new Error("Não foi possível salvar a redação no seu DNA de Escrita.");
  }

  const writingProfile = await recalculateUserWritingProfile(supabase, user.id);

  revalidatePath("/historico");
  revalidatePath("/redacao");
  revalidatePath("/dashboard");

  return { essay: inserted, writingProfile };
}
