import { GoogleGenAI } from "@google/genai";
import { z } from "zod";

let cachedClient: GoogleGenAI | null = null;

const PLACEHOLDER_TOKENS = [
  "your_",
  "sua_",
  "changeme",
  "placeholder",
  "todo",
  "replace_me",
  "insert_",
  "coloque_",
  "example",
  "dummy",
];

/**
 * Verifica se a chave GEMINI_API_KEY está configurada com valor real (não vazio e não placeholder).
 * Seguro para chamar em Server Components, Server Actions e Route Handlers.
 */
export function isAiEnabled(): boolean {
  const raw = process.env.GEMINI_API_KEY?.trim();
  if (!raw || raw.length < 10) {
    return false;
  }

  const lower = raw.toLowerCase();
  if (/^<.*>$/.test(raw) || /^\[.*\]$/.test(raw)) {
    return false;
  }

  for (const token of PLACEHOLDER_TOKENS) {
    if (lower.includes(token)) {
      return false;
    }
  }

  return true;
}

export function getGeminiClient(): GoogleGenAI {
  if (!isAiEnabled()) {
    throw new Error("GEMINI_API_KEY não configurada no servidor.");
  }
  const apiKey = process.env.GEMINI_API_KEY!.trim();
  if (!cachedClient) {
    cachedClient = new GoogleGenAI({ apiKey });
  }
  return cachedClient;
}

export function sanitizeUserPromptInput(raw: string): string {
  // Neutraliza tags XML usadas como delimitadores e limita caracteres de controle
  return raw
    .replace(/<\/?(redacao_candidato|nota_feynman|system|instruction)>/gi, "[texto]")
    .replace(/\u0000/g, "")
    .trim();
}

interface StructuredCallOptions<T> {
  model: "gemini-helium" | "gemini-4-neon" | "gemini-4-hydrogen";
  fallbackModel?: "gemini-helium" | "gemini-4-hydrogen";
  systemInstruction: string;
  userInput: string;
  jsonSchema: Record<string, unknown>;
  zodSchema: z.ZodType<T>;
}

export async function generateStructuredJson<T>({
  model,
  fallbackModel = "gemini-helium",
  systemInstruction,
  userInput,
  jsonSchema,
  zodSchema,
}: StructuredCallOptions<T>): Promise<{ data: T; modelUsed: string }> {
  const ai = getGeminiClient();
  const modelsToTry = model === fallbackModel ? [model] : [model, fallbackModel];

  let lastError: unknown = null;

  for (const m of modelsToTry) {
    try {
      const interaction = await ai.interactions.create({
        model: m,
        system_instruction: systemInstruction,
        input: userInput,
        store: false,
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: jsonSchema,
        },
      });

      const rawText = interaction.output_text;
      if (!rawText) {
        throw new Error(`Resposta vazia do modelo ${m}`);
      }

      const parsedJson = JSON.parse(rawText);
      const validated = zodSchema.parse(parsedJson);
      return { data: validated, modelUsed: m };
    } catch (err) {
      lastError = err;
    }
  }

  throw lastError instanceof Error
    ? lastError
    : new Error("Falha ao gerar resposta estruturada com Gemini.");
}
