"use client";

import { useState } from "react";
import Link from "next/link";
import { Check, Compass, History } from "lucide-react";
import { updateProfile } from "@/app/actions/profile";
import { useFolioTheme } from "@/components/shared/ThemeProvider";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

interface ProfileData {
  fullName: string;
  handle: string;
  targetCourse: string;
  targetExamYear: number;
  preferredLanguage: "ingles" | "espanhol";
  themePreference: "dark" | "paper";
  dailyGoalQuestions: number;
  weeklyStudyHours: number;
  targetScoreLc: number | null;
  targetScoreCh: number | null;
  targetScoreCn: number | null;
  targetScoreMt: number | null;
  targetScoreEssay: number | null;
}

function parseOptionalScore(value: string, integer = false): number | null {
  const cleaned = value.trim().replace(",", ".");
  if (!cleaned) return null;
  const parsed = Number(cleaned);
  if (!Number.isFinite(parsed)) return null;
  const clamped = Math.min(1000, Math.max(0, parsed));
  return integer ? Math.round(clamped) : clamped;
}

export function ProfileForm({ initial }: { initial: ProfileData }) {
  const { setTheme } = useFolioTheme();
  const [form, setForm] = useState<ProfileData>(initial);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSaved(false);
    setError(null);
    try {
      await updateProfile(form);
      setTheme(form.themePreference);
      setSaved(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao salvar perfil.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="max-w-2xl space-y-6 border border-border rounded-lg p-6 bg-card"
    >
      <div className="space-y-4">
        <h2 className="font-serif text-lg font-medium text-foreground">
          Identificação e Preferências
        </h2>

        <div className="grid sm:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-muted-foreground">
              Nome completo
            </label>
            <Input
              value={form.fullName}
              onChange={(e) => setForm({ ...form, fullName: e.target.value })}
              required
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-muted-foreground">
              Apelido (handle único)
            </label>
            <Input
              value={form.handle}
              onChange={(e) => setForm({ ...form, handle: e.target.value })}
              required
            />
          </div>
        </div>

        <div className="grid sm:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-muted-foreground">
              Curso-alvo
            </label>
            <Input
              placeholder="Ex.: Medicina, Ciência da Computação, Direito"
              value={form.targetCourse}
              onChange={(e) => setForm({ ...form, targetCourse: e.target.value })}
            />
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-muted-foreground">
              Ano do ENEM
            </label>
            <Input
              type="number"
              min={2026}
              max={2035}
              value={form.targetExamYear}
              onChange={(e) =>
                setForm({ ...form, targetExamYear: Number(e.target.value) })
              }
            />
          </div>
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-muted-foreground">
              Língua Estrangeira
            </label>
            <select
              value={form.preferredLanguage}
              onChange={(e) =>
                setForm({
                  ...form,
                  preferredLanguage: e.target.value as "ingles" | "espanhol",
                })
              }
              className="w-full h-9 rounded-md border border-input bg-background text-foreground px-3 text-sm"
            >
              <option value="ingles">Inglês</option>
              <option value="espanhol">Espanhol</option>
            </select>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-muted-foreground">
              Tema padrão
            </label>
            <select
              value={form.themePreference}
              onChange={(e) =>
                setForm({
                  ...form,
                  themePreference: e.target.value as "dark" | "paper",
                })
              }
              className="w-full h-9 rounded-md border border-input bg-background text-foreground px-3 text-sm"
            >
              <option value="dark">Blackout Studio</option>
              <option value="paper">Modo Papel Oficial</option>
            </select>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-muted-foreground">
              Meta diária (q.)
            </label>
            <Input
              type="number"
              min={5}
              max={180}
              value={form.dailyGoalQuestions}
              onChange={(e) =>
                setForm({ ...form, dailyGoalQuestions: Number(e.target.value) })
              }
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-muted-foreground">
              Horas / semana
            </label>
            <Input
              type="number"
              min={1}
              max={100}
              value={form.weeklyStudyHours}
              onChange={(e) =>
                setForm({ ...form, weeklyStudyHours: Number(e.target.value) })
              }
            />
          </div>
        </div>
      </div>

      {/* Metas de Nota por Área */}
      <div className="border-t border-border pt-5 space-y-4">
        <div className="space-y-0.5">
          <h2 className="font-serif text-lg font-medium text-foreground">
            Metas de Nota por Área (ENEM)
          </h2>
          <p className="text-xs text-muted-foreground">
            Usadas no Painel e no Histórico para calcular automaticamente o quanto falta
            em cada área e priorizar seus estudos.
          </p>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-muted-foreground">
              Linguagens (LC)
            </label>
            <Input
              type="number"
              min={0}
              max={1000}
              step="0.1"
              placeholder="Ex.: 680"
              value={form.targetScoreLc ?? ""}
              onChange={(e) =>
                setForm({ ...form, targetScoreLc: parseOptionalScore(e.target.value) })
              }
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-muted-foreground">
              Humanas (CH)
            </label>
            <Input
              type="number"
              min={0}
              max={1000}
              step="0.1"
              placeholder="Ex.: 720"
              value={form.targetScoreCh ?? ""}
              onChange={(e) =>
                setForm({ ...form, targetScoreCh: parseOptionalScore(e.target.value) })
              }
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-muted-foreground">
              Natureza (CN)
            </label>
            <Input
              type="number"
              min={0}
              max={1000}
              step="0.1"
              placeholder="Ex.: 740"
              value={form.targetScoreCn ?? ""}
              onChange={(e) =>
                setForm({ ...form, targetScoreCn: parseOptionalScore(e.target.value) })
              }
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-muted-foreground">
              Matemática (MT)
            </label>
            <Input
              type="number"
              min={0}
              max={1000}
              step="0.1"
              placeholder="Ex.: 820"
              value={form.targetScoreMt ?? ""}
              onChange={(e) =>
                setForm({ ...form, targetScoreMt: parseOptionalScore(e.target.value) })
              }
            />
          </div>

          <div className="space-y-1.5 col-span-2 sm:col-span-1">
            <label className="text-xs font-medium text-muted-foreground">
              Redação
            </label>
            <Input
              type="number"
              min={0}
              max={1000}
              step="20"
              placeholder="Ex.: 920"
              value={form.targetScoreEssay ?? ""}
              onChange={(e) =>
                setForm({
                  ...form,
                  targetScoreEssay: parseOptionalScore(e.target.value, true),
                })
              }
            />
          </div>
        </div>
      </div>

      {error && <p className="text-xs text-destructive">{error}</p>}

      <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-border">
        <div className="flex items-center gap-3">
          <Button type="submit" disabled={saving}>
            {saving ? "Salvando..." : "Salvar preferências e metas"}
          </Button>
          {saved && (
            <span className="inline-flex items-center gap-1 text-xs text-emerald-700 dark:text-emerald-400">
              <Check className="w-3.5 h-3.5" />
              Preferências atualizadas
            </span>
          )}
        </div>

        <div className="flex items-center gap-4 text-xs">
          <Link
            href="/historico"
            className="inline-flex items-center gap-1 text-primary hover:underline"
          >
            <History className="w-3.5 h-3.5" />
            Importar notas ENEM
          </Link>
          <Link
            href="/onboarding"
            className="inline-flex items-center gap-1 text-muted-foreground hover:text-foreground"
          >
            <Compass className="w-3.5 h-3.5" />
            Onboarding
          </Link>
        </div>
      </div>
    </form>
  );
}
