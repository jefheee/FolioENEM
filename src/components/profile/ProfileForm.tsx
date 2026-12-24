"use client";

import { useState } from "react";
import { Check } from "lucide-react";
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
    <form onSubmit={handleSubmit} className="max-w-xl space-y-5 border border-border rounded-lg p-6 bg-card">
      <div className="space-y-1.5">
        <label className="text-xs font-medium text-muted-foreground">Nome completo</label>
        <Input
          value={form.fullName}
          onChange={(e) => setForm({ ...form, fullName: e.target.value })}
          required
        />
      </div>

      <div className="space-y-1.5">
        <label className="text-xs font-medium text-muted-foreground">Apelido (handle único)</label>
        <Input
          value={form.handle}
          onChange={(e) => setForm({ ...form, handle: e.target.value })}
          required
        />
      </div>

      <div className="grid sm:grid-cols-2 gap-4">
        <div className="space-y-1.5">
          <label className="text-xs font-medium text-muted-foreground">Curso-alvo</label>
          <Input
            placeholder="Ex.: Medicina, Ciência da Computação"
            value={form.targetCourse}
            onChange={(e) => setForm({ ...form, targetCourse: e.target.value })}
          />
        </div>
        <div className="space-y-1.5">
          <label className="text-xs font-medium text-muted-foreground">Ano do ENEM</label>
          <Input
            type="number"
            min={2026}
            max={2035}
            value={form.targetExamYear}
            onChange={(e) => setForm({ ...form, targetExamYear: Number(e.target.value) })}
          />
        </div>
      </div>

      <div className="grid sm:grid-cols-3 gap-4">
        <div className="space-y-1.5">
          <label className="text-xs font-medium text-muted-foreground">Língua Estrangeira</label>
          <select
            value={form.preferredLanguage}
            onChange={(e) =>
              setForm({ ...form, preferredLanguage: e.target.value as "ingles" | "espanhol" })
            }
            className="w-full h-9 rounded-md border border-input bg-background px-3 text-sm"
          >
            <option value="ingles">Inglês</option>
            <option value="espanhol">Espanhol</option>
          </select>
        </div>

        <div className="space-y-1.5">
          <label className="text-xs font-medium text-muted-foreground">Tema padrão</label>
          <select
            value={form.themePreference}
            onChange={(e) =>
              setForm({ ...form, themePreference: e.target.value as "dark" | "paper" })
            }
            className="w-full h-9 rounded-md border border-input bg-background px-3 text-sm"
          >
            <option value="dark">Blackout Studio</option>
            <option value="paper">Modo Papel Oficial</option>
          </select>
        </div>

        <div className="space-y-1.5">
          <label className="text-xs font-medium text-muted-foreground">Meta diária (questões)</label>
          <Input
            type="number"
            min={5}
            max={180}
            value={form.dailyGoalQuestions}
            onChange={(e) => setForm({ ...form, dailyGoalQuestions: Number(e.target.value) })}
          />
        </div>
      </div>

      {error && <p className="text-xs text-destructive">{error}</p>}

      <div className="flex items-center gap-3 pt-2">
        <Button type="submit" disabled={saving}>
          {saving ? "Salvando..." : "Salvar preferências"}
        </Button>
        {saved && (
          <span className="inline-flex items-center gap-1 text-xs text-primary">
            <Check className="w-3.5 h-3.5" />
            Preferências atualizadas
          </span>
        )}
      </div>
    </form>
  );
}
