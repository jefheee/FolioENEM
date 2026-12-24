"use client";

import { useMemo, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  FileImage,
  Loader2,
  PenTool,
  Save,
  Sparkles,
  Upload,
  ZoomIn,
} from "lucide-react";
import {
  saveExternalEssayToDna,
  uploadHistoryDocument,
} from "@/app/actions/history";
import type { SavedEssayRow } from "@/components/essay/EssayStudio";
import { ImageZoomModal } from "@/components/shared/ImageZoomModal";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { computeWritingProfile } from "@/lib/pedagogy/writing-profile";
import { useWorkspace } from "@/lib/store/workspace-store";
import { cn } from "@/lib/utils";

const COMPETENCY_KEYS = ["c1", "c2", "c3", "c4", "c5"] as const;

export function ExternalEssayDnaPanel({ aiEnabled }: { aiEnabled: boolean }) {
  const { data, patchWritingProfile, patchEssays, navigate } = useWorkspace();

  const writingProfile = useMemo(() => {
    if (data.profile.writing_profile_json) {
      return data.profile.writing_profile_json;
    }
    return computeWritingProfile(data.dashboard.recentEssays);
  }, [data.profile.writing_profile_json, data.dashboard.recentEssays]);

  const [origin, setOrigin] = useState<"enem_anterior" | "rascunho_externo">(
    "enem_anterior",
  );
  const [examYear, setExamYear] = useState("2024");
  const [themeTitle, setThemeTitle] = useState("");
  const [text, setText] = useState("");
  const [c1, setC1] = useState("");
  const [c2, setC2] = useState("");
  const [c3, setC3] = useState("");
  const [c4, setC4] = useState("");
  const [c5, setC5] = useState("");

  const [imagePath, setImagePath] = useState<string | null>(null);
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [ocrRawText, setOcrRawText] = useState<string | null>(null);
  const [zoomOpen, setZoomOpen] = useState(false);

  const [uploading, setUploading] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const parseOptInt = (raw: string): number | null => {
    const clean = raw.trim();
    if (!clean) return null;
    const num = Number(clean);
    return Number.isFinite(num) ? Math.round(num) : null;
  };

  const handlePhotoUpload = async (file?: File) => {
    if (!file) return;
    setUploading(true);
    setErrorMsg(null);
    setFeedbackMsg(null);

    try {
      const yr = Number(examYear);
      const safeYear =
        Number.isInteger(yr) && yr >= 2009 && yr <= 2030 ? yr : 2025;
      const fd = new FormData();
      fd.append("file", file);
      fd.append("year", String(safeYear));
      fd.append("field", "redacao_image_path");

      const res = await uploadHistoryDocument(fd);
      setImagePath(res.path);
      setImageUrl(res.signedUrl);
      setFeedbackMsg("Foto da folha anexada. Você pode ampliar ou extrair o texto.");
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Erro ao enviar foto da redação.",
      );
    } finally {
      setUploading(false);
    }
  };

  const handleExtractOcr = async () => {
    if (!imagePath) return;
    setTranscribing(true);
    setErrorMsg(null);
    setFeedbackMsg(null);

    try {
      const res = await fetch("/api/ai/transcribe-essay", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ imagePath }),
      });
      const json = await res.json();

      if (json?.aiAvailable === false) {
        setFeedbackMsg(
          json.message ??
            "OCR por IA opcional indisponível sem GEMINI_API_KEY. Amplie a imagem ao lado e transcreva manualmente.",
        );
        return;
      }

      if (!res.ok) {
        throw new Error(json?.error ?? "Falha ao extrair texto da imagem.");
      }

      if (typeof json?.transcription === "string" && json.transcription.trim()) {
        const clean = json.transcription.trim();
        setOcrRawText(clean);
        setText(clean);
        setFeedbackMsg("Texto extraído da foto! Revise antes de salvar no DNA.");
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Erro na extração de texto.",
      );
    } finally {
      setTranscribing(false);
    }
  };

  const handleSaveExternal = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setErrorMsg(null);
    setFeedbackMsg(null);

    try {
      const yr = parseOptInt(examYear);
      const res = await saveExternalEssayToDna({
        origin,
        examYear: yr && yr >= 2009 && yr <= 2030 ? yr : null,
        themeTitle: themeTitle.trim() || "Redação externa",
        text,
        c1Score: parseOptInt(c1),
        c2Score: parseOptInt(c2),
        c3Score: parseOptInt(c3),
        c4Score: parseOptInt(c4),
        c5Score: parseOptInt(c5),
        sourceImagePath: imagePath,
        ocrRawText,
      });

      if (res.writingProfile !== undefined) {
        patchWritingProfile(res.writingProfile);
      }
      if (res.essay) {
        patchEssays([
          res.essay as SavedEssayRow,
          ...data.essay.savedEssays.filter((item) => item.id !== res.essay.id),
        ]);
      }

      setFeedbackMsg(
        `Redação salva (${res.essay.total_score ?? 0} pts) e DNA de Escrita atualizado!`,
      );
      setThemeTitle("");
      setText("");
      setC1("");
      setC2("");
      setC3("");
      setC4("");
      setC5("");
      setImagePath(null);
      setImageUrl(null);
      setOcrRawText(null);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : "Não foi possível salvar a redação no DNA.",
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="space-y-6">
      {/* 1. Painel DNA de Escrita */}
      <div className="rounded-xl border border-border bg-card p-5 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <PenTool className="w-4 h-4 text-primary" />
              <h2 className="font-heading text-lg font-semibold text-foreground">
                DNA de Escrita (C1–C5)
              </h2>
            </div>
            <p className="text-xs text-muted-foreground">
              Diagnóstico consolidado das suas redações no laboratório e edições anteriores.
            </p>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => navigate("essay")}
          >
            Abrir Laboratório de Redação
          </Button>
        </div>

        {writingProfile ? (
          <div className="space-y-5">
            {/* Médias C1–C5 */}
            <div className="grid grid-cols-2 sm:grid-cols-6 gap-2.5">
              <div className="rounded-lg border border-primary/30 bg-primary/5 p-3 text-center">
                <div className="font-mono text-[10px] uppercase text-muted-foreground">
                  Média Geral ({writingProfile.essayCount})
                </div>
                <div className="font-mono text-xl font-bold text-primary tabular-nums mt-0.5">
                  {writingProfile.avgTotal}
                </div>
              </div>
              {COMPETENCY_KEYS.map((key) => {
                const score = writingProfile.averages[key];
                const isStrongest = writingProfile.strongest.key === key;
                const isWeakest = writingProfile.weakest.key === key;
                return (
                  <div
                    key={key}
                    className={cn(
                      "rounded-lg border p-3 text-center",
                      isStrongest
                        ? "border-[#00B517]/40 bg-[#00B517]/10"
                        : isWeakest
                          ? "border-amber-500/40 bg-amber-500/10"
                          : "border-border bg-secondary/20",
                    )}
                  >
                    <div className="font-mono text-[10px] uppercase text-muted-foreground">
                      {key.toUpperCase()}
                    </div>
                    <div className="font-mono text-lg font-semibold tabular-nums text-foreground mt-0.5">
                      {score}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* O que manter vs O que corrigir primeiro */}
            <div className="grid md:grid-cols-2 gap-4">
              <div className="rounded-lg border border-border/80 bg-secondary/15 p-4 space-y-2">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-[#00B517]">
                  O que manter
                </h3>
                <ul className="space-y-1.5 text-xs text-foreground leading-relaxed">
                  {writingProfile.keepDoing.map((item) => (
                    <li key={item} className="flex items-start gap-2">
                      <CheckCircle2 className="w-3.5 h-3.5 text-[#00B517] shrink-0 mt-0.5" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="rounded-lg border border-border/80 bg-secondary/15 p-4 space-y-2">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-amber-600 dark:text-[#FFD000]">
                  O que corrigir primeiro
                </h3>
                <ul className="space-y-1.5 text-xs text-foreground leading-relaxed">
                  {writingProfile.fixFirst.map((item) => (
                    <li key={item} className="flex items-start gap-2">
                      <AlertCircle className="w-3.5 h-3.5 text-amber-600 dark:text-[#FFD000] shrink-0 mt-0.5" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            {/* Conectivos repetidos */}
            {writingProfile.repeatedConnectives.length > 0 && (
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <span className="text-xs font-medium text-muted-foreground">
                  Conectivos mais repetidos:
                </span>
                {writingProfile.repeatedConnectives.map((c) => (
                  <span
                    key={c.term}
                    className="font-mono text-[11px] px-2.5 py-0.5 rounded-full border border-border bg-secondary/40 text-foreground"
                  >
                    {c.term} ({c.count}x)
                  </span>
                ))}
              </div>
            )}
          </div>
        ) : (
          <div className="rounded-lg border border-dashed border-border p-5 text-xs text-muted-foreground">
            Nenhuma redação corrigida encontrada ainda. Avalie uma redação no Laboratório ou cadastre abaixo uma redação anterior / rascunho externo para gerar seu DNA de Escrita.
          </div>
        )}
      </div>

      {/* 2. Cadastrar Rascunho Externo / Redação Anterior */}
      <form
        onSubmit={handleSaveExternal}
        className="rounded-xl border border-border bg-card p-5 sm:p-6 space-y-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-heading text-base font-semibold text-foreground">
              Cadastrar Redação Anterior ou Rascunho Externo
            </h3>
            <p className="text-xs text-muted-foreground mt-0.5">
              Envie foto manuscrita, transcreva (manualmente ou via OCR IA) e alimente seu DNA de Escrita.
            </p>
          </div>

          <div className="flex items-center gap-1 rounded-lg border border-border bg-secondary/30 p-1">
            <button
              type="button"
              onClick={() => setOrigin("enem_anterior")}
              className={cn(
                "px-3 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer",
                origin === "enem_anterior"
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              ENEM Anterior
            </button>
            <button
              type="button"
              onClick={() => setOrigin("rascunho_externo")}
              className={cn(
                "px-3 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer",
                origin === "rascunho_externo"
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              Rascunho Externo
            </button>
          </div>
        </div>

        <div className="grid sm:grid-cols-4 gap-3">
          <div className="sm:col-span-3 space-y-1.5">
            <label className="text-xs font-medium text-muted-foreground">
              Tema da Redação
            </label>
            <Input
              value={themeTitle}
              onChange={(e) => setThemeTitle(e.target.value)}
              placeholder="Ex.: Desafios para a valorização da herança africana no Brasil"
              required
            />
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-muted-foreground">
              Ano (opcional)
            </label>
            <Input
              type="number"
              min={2009}
              max={2030}
              value={examYear}
              onChange={(e) => setExamYear(e.target.value)}
              placeholder="2024"
            />
          </div>
        </div>

        {/* Upload de foto + Visualização lado a lado com transcrição */}
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="inline-flex items-center gap-1.5 text-xs font-medium px-3 py-1.5 rounded-lg border border-border bg-secondary/50 hover:bg-secondary cursor-pointer transition">
              {uploading ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Upload className="w-3.5 h-3.5" />
              )}
              {imagePath ? "Trocar foto manuscrita" : "Enviar foto da folha manuscrita"}
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="sr-only"
                disabled={uploading}
                onChange={(e) => {
                  handlePhotoUpload(e.target.files?.[0]);
                  e.target.value = "";
                }}
              />
            </label>

            {imagePath && (
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  size="xs"
                  variant="outline"
                  onClick={() => setZoomOpen(true)}
                >
                  <ZoomIn className="w-3.5 h-3.5" />
                  Ampliar (1x–4.5x)
                </Button>
                <Button
                  type="button"
                  size="xs"
                  variant="secondary"
                  disabled={transcribing || !aiEnabled}
                  title={
                    aiEnabled
                      ? "Extrair texto manuscrito com IA"
                      : "Requer GEMINI_API_KEY configurada; use o zoom ao lado para transcrever manualmente"
                  }
                  onClick={handleExtractOcr}
                >
                  {transcribing ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Sparkles className="w-3.5 h-3.5 text-primary" />
                  )}
                  {transcribing ? "Extraindo..." : "Extrair Texto da Foto (OCR IA)"}
                </Button>
              </div>
            )}
          </div>

          <div
            className={cn(
              "grid gap-4",
              imageUrl ? "lg:grid-cols-2 items-start" : "grid-cols-1",
            )}
          >
            {imageUrl && (
              <div className="rounded-lg border border-border bg-secondary/20 p-3 space-y-2">
                <div className="flex items-center justify-between text-xs text-muted-foreground">
                  <span className="inline-flex items-center gap-1.5 font-medium text-foreground">
                    <FileImage className="w-3.5 h-3.5 text-primary" />
                    Folha manuscrita
                  </span>
                  <button
                    type="button"
                    onClick={() => setZoomOpen(true)}
                    className="text-primary hover:underline cursor-pointer"
                  >
                    Abrir zoom fluido
                  </button>
                </div>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={imageUrl}
                  alt="Folha manuscrita da redação"
                  onClick={() => setZoomOpen(true)}
                  className="w-full max-h-72 object-contain rounded border border-border bg-white cursor-zoom-in"
                />
              </div>
            )}

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-muted-foreground">
                Texto da Redação (para análise C1–C5 e conectivos)
              </label>
              <Textarea
                rows={imageUrl ? 11 : 6}
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder="Cole ou digite o texto da redação aqui. Se não informar notas C1–C5 abaixo, o Corretor Automático Local avaliará automaticamente."
                className="font-serif text-sm leading-relaxed bg-background"
              />
            </div>
          </div>
        </div>

        {/* Notas C1–C5 opcionais */}
        <div className="space-y-2">
          <p className="text-xs font-medium text-muted-foreground">
            Notas oficiais C1–C5 (opcional — deixe em branco para correção automática local)
          </p>
          <div className="grid grid-cols-5 gap-2">
            {[
              { label: "C1", val: c1, set: setC1 },
              { label: "C2", val: c2, set: setC2 },
              { label: "C3", val: c3, set: setC3 },
              { label: "C4", val: c4, set: setC4 },
              { label: "C5", val: c5, set: setC5 },
            ].map((item) => (
              <div key={item.label} className="space-y-1">
                <label className="font-mono text-[10px] text-muted-foreground">
                  {item.label} (0–200)
                </label>
                <Input
                  type="number"
                  min={0}
                  max={200}
                  step={20}
                  value={item.val}
                  onChange={(e) => item.set(e.target.value)}
                  placeholder="160"
                  className="font-mono text-xs"
                />
              </div>
            ))}
          </div>
        </div>

        {errorMsg && (
          <p className="text-xs text-destructive rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2">
            {errorMsg}
          </p>
        )}
        {feedbackMsg && (
          <p className="text-xs text-primary rounded-md border border-primary/30 bg-primary/10 px-3 py-2">
            {feedbackMsg}
          </p>
        )}

        <div className="flex justify-end">
          <Button type="submit" disabled={saving}>
            {saving ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Save className="w-4 h-4" />
            )}
            {saving ? "Salvando no DNA..." : "Salvar Redação no DNA"}
          </Button>
        </div>
      </form>

      <ImageZoomModal
        open={zoomOpen}
        onOpenChange={setZoomOpen}
        src={imageUrl}
        alt="Folha manuscrita da redação"
        title={themeTitle.trim() || "Folha de Redação"}
        subtitle="Use o scroll (1x–4.5x), pinça ou duplo clique para ampliar e transcrever."
        downloadName={`redacao-${examYear || "externa"}.jpg`}
        whiteBackdrop={true}
      />
    </section>
  );
}
