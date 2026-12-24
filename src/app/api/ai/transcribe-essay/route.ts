import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { getGeminiClient, isAiEnabled } from "@/lib/ai/gemini";
import { checkAndRecordAiUsage } from "@/lib/ai/rate-limit";

const RequestSchema = z
  .object({
    imagePath: z.string().trim().min(3).max(500),
  })
  .strict();

const HISTORY_BUCKET = "user-documents";
const MAX_IMAGE_BYTES = 10 * 1024 * 1024;

function isSafeUserStoragePath(path: string, userId: string): boolean {
  if (!path || path.includes("..") || path.includes("\\") || path.includes("\0")) {
    return false;
  }
  return path.startsWith(`${userId}/`) && path.length > userId.length + 1;
}

function detectImageMime(bytes: Uint8Array): "image/jpeg" | "image/png" | "image/webp" | null {
  if (bytes.length < 12) return null;
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return "image/jpeg";
  }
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
    return "image/png";
  }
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
    return "image/webp";
  }
  return null;
}

export async function POST(request: Request) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
    }

    if (!isAiEnabled()) {
      return NextResponse.json({
        aiAvailable: false,
        message:
          "Transcrição por IA opcional não configurada neste ambiente. Você pode digitar ou revisar o texto da redação manualmente.",
      });
    }

    const body = await request.json();
    const parsed = RequestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Caminho da imagem inválido." }, { status: 400 });
    }

    const { imagePath } = parsed.data;
    if (!isSafeUserStoragePath(imagePath, user.id)) {
      return NextResponse.json({ error: "Acesso negado ao arquivo solicitado." }, { status: 403 });
    }

    const rate = await checkAndRecordAiUsage(user.id, "transcribe_essay");
    if (!rate.allowed) {
      return NextResponse.json(
        { error: "Limite horário de transcrições de redação atingido." },
        { status: 429 },
      );
    }

    const { data: blob, error: downloadError } = await supabase.storage
      .from(HISTORY_BUCKET)
      .download(imagePath);

    if (downloadError || !blob) {
      return NextResponse.json(
        { error: "Não foi possível localizar a folha de redação enviada." },
        { status: 404 },
      );
    }

    const arrayBuffer = await blob.arrayBuffer();
    if (arrayBuffer.byteLength === 0 || arrayBuffer.byteLength > MAX_IMAGE_BYTES) {
      return NextResponse.json({ error: "Tamanho da imagem inválido." }, { status: 400 });
    }

    const bytes = new Uint8Array(arrayBuffer);
    const mimeType = detectImageMime(bytes);
    if (!mimeType) {
      return NextResponse.json(
        { error: "O arquivo precisa ser uma imagem JPG, PNG ou WebP válida." },
        { status: 400 },
      );
    }

    const base64Data = Buffer.from(bytes).toString("base64");
    const ai = getGeminiClient();

    const prompt =
      "Transcreva fielmente, palavra por palavra, o texto manuscrito desta folha de redação do ENEM em português. Preserve a divisão em parágrafos (use uma linha em branco entre parágrafos), mantenha a ortografia e pontuação exatamente como escritas pelo candidato (sem corrigir erros), ignore números de linha impressos na margem e cabeçalhos do INEP, e retorne APENAS o texto transcrito sem comentários adicionais. Caso alguma palavra esteja completamente ilegível, sinalize como [ilegível].";

    const modelsToTry = ["gemini-4-hydrogen", "gemini-helium"] as const;
    let transcription = "";
    let lastError: unknown = null;

    for (const model of modelsToTry) {
      try {
        const response = await ai.models.generateContent({
          model,
          contents: [
            {
              role: "user",
              parts: [
                { inlineData: { mimeType, data: base64Data } },
                { text: prompt },
              ],
            },
          ],
        });

        const text = response.text?.trim();
        if (text) {
          transcription = text;
          break;
        }
      } catch (err) {
        lastError = err;
      }
    }

    if (!transcription) {
      throw lastError instanceof Error
        ? lastError
        : new Error("Não foi possível extrair texto da imagem.");
    }

    return NextResponse.json({
      aiAvailable: true,
      transcription,
    });
  } catch {
    return NextResponse.json(
      { error: "Não foi possível transcrever a folha de redação agora." },
      { status: 500 },
    );
  }
}
