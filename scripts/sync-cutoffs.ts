import fs from "node:fs";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";
import { z } from "zod";

const PROGRAMS = ["sisu", "prouni", "fies", "udesc"] as const;
const DEGREES = ["bacharelado", "licenciatura", "tecnologo"] as const;
const MODALITIES = [
  "AC",
  "L1",
  "L2",
  "L5",
  "L6",
  "L9",
  "L10",
  "L13",
  "L14",
  "PROUNI_100",
  "PROUNI_50",
  "UDESC_AC",
  "UDESC_EP",
] as const;

const CutoffRowSchema = z.object({
  program: z.enum(PROGRAMS),
  edition_year: z.number().int().min(2015).max(2035),
  institution_sigla: z.string().trim().min(1),
  institution_name: z.string().trim().min(1),
  uf: z.string().trim().length(2).toUpperCase(),
  city: z.string().trim().min(1),
  campus: z.string().trim().nullable().optional().default(null),
  course_name: z.string().trim().min(1),
  degree: z.enum(DEGREES).default("bacharelado"),
  shift: z.string().trim().min(1).default("Integral"),
  modality_code: z.enum(MODALITIES),
  modality_label: z.string().trim().min(1),
  weight_lc: z.number().min(0).max(20).default(1),
  weight_ch: z.number().min(0).max(20).default(1),
  weight_cn: z.number().min(0).max(20).default(1),
  weight_mt: z.number().min(0).max(20).default(1),
  weight_essay: z.number().min(0).max(20).default(1),
  min_lc: z.number().min(0).max(1000).default(0),
  min_ch: z.number().min(0).max(1000).default(0),
  min_cn: z.number().min(0).max(1000).default(0),
  min_mt: z.number().min(0).max(1000).default(0),
  min_essay: z.number().min(0).max(1000).default(0),
  cutoff_score: z.number().min(0).max(1000),
  vacancies: z.number().int().min(0).nullable().optional().default(null),
  source_url: z.string().trim().nullable().optional().default(null),
});

type CutoffInsertRow = z.infer<typeof CutoffRowSchema>;

function loadEnvLocal() {
  const envPath = path.join(process.cwd(), ".env.local");
  if (!fs.existsSync(envPath)) return;

  const content = fs.readFileSync(envPath, "utf-8");
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const eqIdx = line.indexOf("=");
    if (eqIdx === -1) continue;
    const key = line.slice(0, eqIdx).trim();
    let val = line.slice(eqIdx + 1).trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    if (!process.env[key]) {
      process.env[key] = val;
    }
  }
}

function parsePtNumber(raw: unknown, fallback = 0): number {
  if (typeof raw === "number" && Number.isFinite(raw)) return raw;
  if (typeof raw !== "string") return fallback;
  const cleaned = raw.trim().replace(/\./g, "").replace(",", ".");
  if (!cleaned) return fallback;
  const parsed = Number(cleaned);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function parseDegree(raw: unknown): "bacharelado" | "licenciatura" | "tecnologo" {
  const val = String(raw ?? "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
  if (val.includes("licenc")) return "licenciatura";
  if (val.includes("tecnol")) return "tecnologo";
  return "bacharelado";
}

function parseModalityCode(raw: unknown, program: string): (typeof MODALITIES)[number] {
  const s = String(raw ?? "").trim().toUpperCase();
  if ((MODALITIES as readonly string[]).includes(s)) {
    return s as (typeof MODALITIES)[number];
  }
  if (program === "prouni") {
    return s.includes("50") ? "PROUNI_50" : "PROUNI_100";
  }
  if (program === "udesc") {
    return s.includes("EP") || s.includes("PUBLIC") ? "UDESC_EP" : "UDESC_AC";
  }
  if (s.includes("AMPLA")) return "AC";
  return "AC";
}

function parseCsvLine(line: string, delimiter: string): string[] {
  const cells: string[] = [];
  let current = "";
  let inQuotes = false;

  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === delimiter && !inQuotes) {
      cells.push(current.trim());
      current = "";
    } else {
      current += ch;
    }
  }
  cells.push(current.trim());
  return cells;
}

function parseCsvFile(content: string): Record<string, string>[] {
  const lines = content
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length < 2) return [];

  const headerLine = lines[0].replace(/^\uFEFF/, "");
  const semicolonCount = (headerLine.match(/;/g) ?? []).length;
  const commaCount = (headerLine.match(/,/g) ?? []).length;
  const delimiter = semicolonCount >= commaCount ? ";" : ",";

  const headers = parseCsvLine(headerLine, delimiter);
  const rows: Record<string, string>[] = [];

  for (let i = 1; i < lines.length; i += 1) {
    const values = parseCsvLine(lines[i], delimiter);
    const obj: Record<string, string> = {};
    headers.forEach((h, idx) => {
      obj[h] = values[idx] ?? "";
    });
    rows.push(obj);
  }
  return rows;
}

function pick(row: Record<string, unknown>, keys: string[]): unknown {
  for (const key of keys) {
    if (row[key] !== undefined && row[key] !== null && String(row[key]).trim() !== "") {
      return row[key];
    }
  }
  return undefined;
}

function mapRawRow(
  raw: Record<string, unknown>,
  defaultProgram?: string,
  defaultYear?: number,
): CutoffInsertRow | null {
  const programRaw = String(
    pick(raw, ["program", "PROGRAMA", "DS_PROGRAMA"]) ?? defaultProgram ?? "sisu",
  )
    .trim()
    .toLowerCase();

  const program = (PROGRAMS as readonly string[]).includes(programRaw)
    ? (programRaw as (typeof PROGRAMS)[number])
    : "sisu";

  const editionYear = Math.round(
    parsePtNumber(
      pick(raw, ["edition_year", "NU_ANO", "ANO"]),
      defaultYear ?? new Date().getFullYear(),
    ),
  );

  const modalityCode = parseModalityCode(
    pick(raw, ["modality_code", "CO_MODALIDADE", "TIPO_MODALIDADE", "MODALIDADE"]),
    program,
  );

  const candidate = {
    program,
    edition_year: editionYear,
    institution_sigla: String(
      pick(raw, ["institution_sigla", "SG_IES", "SIGLA_IES"]) ?? "",
    ).trim(),
    institution_name: String(
      pick(raw, ["institution_name", "NO_IES", "NOME_IES"]) ?? "",
    ).trim(),
    uf: String(
      pick(raw, ["uf", "SG_UF_CAMPUS", "SG_UF_IES", "UF"]) ?? "",
    )
      .trim()
      .toUpperCase(),
    city: String(
      pick(raw, ["city", "NO_MUNICIPIO_CAMPUS", "MUNICIPIO"]) ?? "",
    ).trim(),
    campus:
      pick(raw, ["campus", "NO_CAMPUS", "CAMPUS"]) !== undefined
        ? String(pick(raw, ["campus", "NO_CAMPUS", "CAMPUS"])).trim()
        : null,
    course_name: String(
      pick(raw, ["course_name", "NO_CURSO", "CURSO"]) ?? "",
    ).trim(),
    degree: parseDegree(pick(raw, ["degree", "DS_GRAU", "GRAU"])),
    shift: String(
      pick(raw, ["shift", "DS_TURNO", "TURNO"]) ?? "Integral",
    ).trim(),
    modality_code: modalityCode,
    modality_label: String(
      pick(raw, ["modality_label", "DS_MOD_CONCORRENCIA", "DESCRICAO_MODALIDADE"]) ??
        modalityCode,
    ).trim(),
    weight_lc: parsePtNumber(pick(raw, ["weight_lc", "NU_PESO_L", "PESO_LC"]), 1),
    weight_ch: parsePtNumber(pick(raw, ["weight_ch", "NU_PESO_CH", "PESO_CH"]), 1),
    weight_cn: parsePtNumber(pick(raw, ["weight_cn", "NU_PESO_CN", "PESO_CN"]), 1),
    weight_mt: parsePtNumber(pick(raw, ["weight_mt", "NU_PESO_M", "PESO_MT"]), 1),
    weight_essay: parsePtNumber(
      pick(raw, ["weight_essay", "NU_PESO_R", "PESO_REDACAO"]),
      1,
    ),
    min_lc: parsePtNumber(pick(raw, ["min_lc", "NU_NOTA_MIN_L", "MIN_LC"]), 0),
    min_ch: parsePtNumber(pick(raw, ["min_ch", "NU_NOTA_MIN_CH", "MIN_CH"]), 0),
    min_cn: parsePtNumber(pick(raw, ["min_cn", "NU_NOTA_MIN_CN", "MIN_CN"]), 0),
    min_mt: parsePtNumber(pick(raw, ["min_mt", "NU_NOTA_MIN_M", "MIN_MT"]), 0),
    min_essay: parsePtNumber(
      pick(raw, ["min_essay", "NU_NOTA_MIN_R", "MIN_REDACAO"]),
      0,
    ),
    cutoff_score: parsePtNumber(
      pick(raw, ["cutoff_score", "NU_NOTACORTE", "NOTA_CORTE"]),
      -1,
    ),
    vacancies:
      pick(raw, ["vacancies", "QT_VAGAS_CONCORRENCIA", "VAGAS"]) !== undefined
        ? Math.round(
            parsePtNumber(
              pick(raw, ["vacancies", "QT_VAGAS_CONCORRENCIA", "VAGAS"]),
              0,
            ),
          )
        : null,
    source_url:
      pick(raw, ["source_url", "URL_ORIGEM"]) !== undefined
        ? String(pick(raw, ["source_url", "URL_ORIGEM"])).trim()
        : null,
  };

  const parsed = CutoffRowSchema.safeParse(candidate);
  if (!parsed.success) {
    return null;
  }
  return parsed.data;
}

function naturalKey(row: Pick<
  CutoffInsertRow,
  | "program"
  | "edition_year"
  | "institution_sigla"
  | "course_name"
  | "shift"
  | "modality_code"
  | "campus"
>): string {
  return [
    row.program,
    row.edition_year,
    row.institution_sigla.toUpperCase(),
    row.course_name.toLowerCase(),
    row.shift.toLowerCase(),
    row.modality_code,
    (row.campus ?? "").toLowerCase(),
  ].join("|");
}

async function main() {
  loadEnvLocal();

  const args = process.argv.slice(2);
  const fileArg = args.find((a) => !a.startsWith("--"));
  const dryRun = args.includes("--dry-run");
  const programFlag = args
    .find((a) => a.startsWith("--program="))
    ?.split("=")[1];
  const yearFlagRaw = args.find((a) => a.startsWith("--year="))?.split("=")[1];
  const yearFlag = yearFlagRaw ? Number(yearFlagRaw) : undefined;

  if (!fileArg) {
    console.error(
      "Uso: npx tsx scripts/sync-cutoffs.ts <caminho-csv-ou-json> [--dry-run] [--program=sisu|prouni|fies|udesc] [--year=2025]",
    );
    process.exit(1);
  }

  const resolvedPath = path.resolve(process.cwd(), fileArg);
  if (!fs.existsSync(resolvedPath)) {
    console.error(`Arquivo não encontrado: ${resolvedPath}`);
    process.exit(1);
  }

  const rawContent = fs.readFileSync(resolvedPath, "utf-8");
  const ext = path.extname(resolvedPath).toLowerCase();

  let rawRows: Record<string, unknown>[] = [];
  if (ext === ".json") {
    const parsed = JSON.parse(rawContent);
    rawRows = Array.isArray(parsed) ? parsed : [];
  } else if (ext === ".csv") {
    rawRows = parseCsvFile(rawContent);
  } else {
    console.error("Formato não suportado. Use .csv ou .json.");
    process.exit(1);
  }

  const validRows: CutoffInsertRow[] = [];
  let skipped = 0;

  for (const raw of rawRows) {
    const mapped = mapRawRow(raw, programFlag, yearFlag);
    if (mapped) {
      validRows.push(mapped);
    } else {
      skipped += 1;
    }
  }

  console.log(
    `[sync-cutoffs] Lidos: ${rawRows.length} | Válidos: ${validRows.length} | Ignorados: ${skipped}`,
  );

  if (dryRun || validRows.length === 0) {
    console.log("[sync-cutoffs] Dry-run concluído (nenhuma escrita no banco).");
    return;
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!supabaseUrl || !serviceKey) {
    console.error(
      "Variáveis NEXT_PUBLIC_SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY são obrigatórias.",
    );
    process.exit(1);
  }

  const supabase = createClient(supabaseUrl, serviceKey, {
    auth: { persistSession: false },
  });

  const { data: existing, error: fetchErr } = await supabase
    .from("cutoff_courses")
    .select(
      "id, program, edition_year, institution_sigla, course_name, shift, modality_code, campus",
    );

  if (fetchErr) {
    console.error("Erro ao consultar cutoff_courses:", fetchErr.message);
    process.exit(1);
  }

  const existingMap = new Map<string, string>();
  for (const row of existing ?? []) {
    existingMap.set(naturalKey(row), row.id);
  }

  const toInsert: CutoffInsertRow[] = [];
  const toUpdate: { id: string; row: CutoffInsertRow }[] = [];

  for (const row of validRows) {
    const existingId = existingMap.get(naturalKey(row));
    if (existingId) {
      toUpdate.push({ id: existingId, row });
    } else {
      toInsert.push(row);
    }
  }

  let insertedCount = 0;
  let updatedCount = 0;
  let errorCount = 0;

  for (let i = 0; i < toInsert.length; i += 100) {
    const batch = toInsert.slice(i, i + 100);
    const { error } = await supabase.from("cutoff_courses").insert(batch);
    if (error) {
      console.error(`Erro ao inserir lote ${i}:`, error.message);
      errorCount += batch.length;
    } else {
      insertedCount += batch.length;
    }
  }

  for (const item of toUpdate) {
    const { error } = await supabase
      .from("cutoff_courses")
      .update({
        ...item.row,
        updated_at: new Date().toISOString(),
      })
      .eq("id", item.id);
    if (error) {
      console.error(`Erro ao atualizar id ${item.id}:`, error.message);
      errorCount += 1;
    } else {
      updatedCount += 1;
    }
  }

  console.log(
    `[sync-cutoffs] Concluído: ${insertedCount} inseridos, ${updatedCount} atualizados, ${errorCount} erros.`,
  );
}

main().catch((err) => {
  console.error("[sync-cutoffs] Falha fatal:", err);
  process.exit(1);
});
