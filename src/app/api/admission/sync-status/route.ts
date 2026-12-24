import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function GET() {
  try {
    const supabase = await createClient();

    const { data, error } = await supabase
      .from("cutoff_courses")
      .select("program, uf, updated_at");

    if (error) {
      return NextResponse.json(
        { error: "Não foi possível consultar o status dos cortes." },
        { status: 500 },
      );
    }

    const rows = data ?? [];
    const byProgram: Record<string, number> = {
      sisu: 0,
      prouni: 0,
      fies: 0,
      udesc: 0,
    };

    let scCourses = 0;
    let latestUpdatedAt: string | null = null;

    for (const row of rows) {
      if (row.program && row.program in byProgram) {
        byProgram[row.program] += 1;
      } else if (row.program) {
        byProgram[row.program] = (byProgram[row.program] ?? 0) + 1;
      }

      if (row.uf === "SC") {
        scCourses += 1;
      }

      if (
        row.updated_at &&
        (!latestUpdatedAt || row.updated_at > latestUpdatedAt)
      ) {
        latestUpdatedAt = row.updated_at;
      }
    }

    return NextResponse.json(
      {
        totalCourses: rows.length,
        scCourses,
        byProgram,
        latestUpdatedAt,
      },
      {
        status: 200,
        headers: {
          "Cache-Control": "public, s-maxage=300, stale-while-revalidate=600",
        },
      },
    );
  } catch {
    return NextResponse.json(
      { error: "Erro interno ao consultar status de ingresso." },
      { status: 500 },
    );
  }
}
