import { requireUser } from "@/lib/supabase/require-user";
import { FormulasCatalog, type FormulaItem } from "@/components/formulas/FormulasCatalog";

export default async function FormulasPage() {
  const { supabase } = await requireUser();

  const { data } = await supabase
    .from("formulas")
    .select("*")
    .order("discipline", { ascending: true })
    .order("title", { ascending: true });

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="border-b border-border pb-5 space-y-1">
        <p className="font-mono text-xs uppercase tracking-widest text-muted-foreground">
          Catálogo de Referência
        </p>
        <h1 className="font-serif text-3xl font-medium">
          Banco de Fórmulas (Matemática, Física e Química)
        </h1>
        <p className="text-sm text-muted-foreground">
          Expressões renderizadas com KaTeX, legenda de unidades no SI e contexto de aplicação no ENEM.
        </p>
      </div>

      <FormulasCatalog formulas={(data ?? []) as FormulaItem[]} />
    </div>
  );
}
