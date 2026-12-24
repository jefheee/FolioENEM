import { GoogleGenAI } from "@google/genai";
import { z } from "zod";

let cachedClient: GoogleGenAI | null = null;

export function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY não configurada no servidor.");
  }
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
