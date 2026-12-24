"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  Check,
  CheckCircle2,
  ClipboardPaste,
  ExternalLink,
  FileImage,
  FileText,
  Loader2,
  Pencil,
  Plus,
  Sparkles,
  Trash2,
  Upload,
  ZoomIn,
} from "lucide-react";
import {
  parseParticipantPaste,
  type ParsedParticipantData,
} from "@/lib/parsers/inep-participant";
import { extractTextFromPdfFile } from "@/lib/parsers/pdf-client";
import {
  deleteExamHistory,
  getHistoryDocumentSignedUrl,
  removeHistoryDocument,
  uploadHistoryDocument,
  upsertExamHistory,
} from "@/app/actions/history";
import {
  HistoryCharts,
  type HistoryRecordView,
  type UserScoreGoals,
} from "@/components/history/HistoryCharts";
import { EssayImageViewerModal } from "@/components/history/EssayImageViewerModal";
import { ExternalEssayDnaPanel } from "@/components/history/ExternalEssayDnaPanel";
import { useWorkspace } from "@/lib/store/workspace-store";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

type DocumentField =
  | "redacao_image_path"
  | "boletim_file_path"
  | "vista_pedagogica_file_path";

interface FormState {
  id: string | null;
  year: string;
  registrationNumber: string;
  languageChoice: "ingles" | "espanhol";
  lcScore: string;
  chScore: string;
  cnScore: string;
  mtScore: string;
  essayScore: string;
  c1Score: string;
  c2Score: string;
  c3Score: string;
  c4Score: string;
  c5Score: string;
  essayTranscription: string;
  notes: string;
  redacaoImagePath: string | null;
  boletimFilePath: string | null;
  vistaPedagogicaFilePath: string | null;
}

const PARTICIPANT_PORTAL_URL = "https://enem.inep.gov.br/participante/#!/";
const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;

function toNumStr(val: number | null | undefined): string {
  if (val === null || val === undefined || Number.isNaN(val)) return "";
  return String(val);
}

function parseOptionalNumber(raw: string): number | null {
  const cleaned = raw.trim().replace(",", ".");
  if (!cleaned) return null;
  const num = Number(cleaned);
  return Number.isFinite(num) ? num : null;
}

function parseOptionalInt(raw: string): number | null {
  const num = parseOptionalNumber(raw);
  return num === null ? null : Math.round(num);
}

function buildEmptyForm(
  preferredLanguage: "ingles" | "espanhol",
  existingYears: number[],
): FormState {
  const candidateYears = [2025, 2024, 2023, 2026, 2022, 2021];
  const defaultYear =
    candidateYears.find((yr) => !existingYears.includes(yr)) ?? 2025;

  return {
    id: null,
    year: String(defaultYear),
    registrationNumber: "",
    languageChoice: preferredLanguage,
    lcScore: "",
    chScore: "",
    cnScore: "",
    mtScore: "",
    essayScore: "",
    c1Score: "",
    c2Score: "",
    c3Score: "",
    c4Score: "",
    c5Score: "",
    essayTranscription: "",
    notes: "",
    redacaoImagePath: null,
    boletimFilePath: null,
    vistaPedagogicaFilePath: null,
  };
}

function recordToForm(
  rec: HistoryRecordView,
  fallbackLanguage: "ingles" | "espanhol",
): FormState {
  return {
    id: rec.id,
    year: String(rec.year),
    registrationNumber: rec.registration_number ?? "",
    languageChoice: rec.language_choice ?? fallbackLanguage,
    lcScore: toNumStr(rec.lc_score),
    chScore: toNumStr(rec.ch_score),
    cnScore: toNumStr(rec.cn_score),
    mtScore: toNumStr(rec.mt_score),
    essayScore: toNumStr(rec.essay_score),
    c1Score: toNumStr(rec.c1_score),
    c2Score: toNumStr(rec.c2_score),
    c3Score: toNumStr(rec.c3_score),
    c4Score: toNumStr(rec.c4_score),
    c5Score: toNumStr(rec.c5_score),
    essayTranscription: rec.essay_transcription ?? "",
    notes: rec.notes ?? "",
    redacaoImagePath: rec.redacao_image_path ?? null,
    boletimFilePath: rec.boletim_file_path ?? null,
    vistaPedagogicaFilePath: rec.vista_pedagogica_file_path ?? null,
  };
}

function computeSimpleAverage(rec: HistoryRecordView): number | null {
  const scores = [
    rec.lc_score,
    rec.ch_score,
    rec.cn_score,
    rec.mt_score,
    rec.essay_score,
  ].filter((v): v is number => v !== null && v !== undefined && !Number.isNaN(Number(v)));
  if (scores.length === 0) return null;
  const sum = scores.reduce((acc, n) => acc + Number(n), 0);
  return sum / scores.length;
}

export function HistoryWorkspace({
  initialHistory,
  goals,
  preferredLanguage,
  aiEnabled,
}: {
  initialHistory: HistoryRecordView[];
  goals: UserScoreGoals;
  preferredLanguage: "ingles" | "espanhol";
  aiEnabled: boolean;
}) {
  const router = useRouter();
  const { patchWritingProfile } = useWorkspace();
  const formRef = useRef<HTMLDivElement | null>(null);

  const [history, setHistory] = useState<HistoryRecordView[]>(initialHistory);
  const [selectedId, setSelectedId] = useState<string | null>(
    initialHistory[0]?.id ?? null,
  );

  const [activeTab, setActiveTab] = useState<"paste" | "manual">("paste");
  const [form, setForm] = useState<FormState>(() =>
    initialHistory[0]
      ? recordToForm(initialHistory[0], preferredLanguage)
      : buildEmptyForm(preferredLanguage, []),
  );

  // Estado da Colagem Rápida & PDF client-side
  const [pasteText, setPasteText] = useState("");
  const [pdfExtracting, setPdfExtracting] = useState(false);
  const pdfQuickInputRef = useRef<HTMLInputElement | null>(null);
  const [lastParsed, setLastParsed] = useState<ParsedParticipantData | null>(null);

  // Estados de persistência / feedback
  const [saving, setSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  // Estados de anexos e visualização
  const [uploadingField, setUploadingField] = useState<DocumentField | null>(null);
  const [removingField, setRemovingField] = useState<DocumentField | null>(null);
  const [redacaoPreview, setRedacaoPreview] = useState<{
    path: string;
    url: string;
  } | null>(null);
  const [viewerOpen, setViewerOpen] = useState(false);

  // Estado de transcrição opcional por IA
  const [transcribing, setTranscribing] = useState(false);
  const [aiInfoMessage, setAiInfoMessage] = useState<string | null>(null);

  const redacaoSignedUrl =
    form.redacaoImagePath && redacaoPreview?.path === form.redacaoImagePath
      ? redacaoPreview.url
      : null;

  // Carrega Signed URL para thumbnail da folha de redação quando houver path
  useEffect(() => {
    const path = form.redacaoImagePath;
    if (!path) return;
    let active = true;

    getHistoryDocumentSignedUrl(path)
      .then((res) => {
        if (!active) return;
        const url = typeof res === "string" ? res : res?.signedUrl ?? null;
        if (url) {
          setRedacaoPreview({ path, url });
        }
      })
      .catch(() => {
        // Falha silenciosa ao pré-carregar thumbnail; usuário ainda pode clicar em Ampliar
      });

    return () => {
      active = false;
    };
  }, [form.redacaoImagePath]);

  const existingYears = useMemo(() => history.map((h) => h.year), [history]);

  const scrollToForm = (tab?: "paste" | "manual") => {
    if (tab) setActiveTab(tab);
    formRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const handleStartNew = () => {
    setForm(buildEmptyForm(preferredLanguage, existingYears));
    setLastParsed(null);
    setPasteText("");
    setSaveMessage(null);
    setErrorMessage(null);
    setAiInfoMessage(null);
    scrollToForm("paste");
  };

  const handleEditRecord = (rec: HistoryRecordView) => {
    setSelectedId(rec.id);
    setForm(recordToForm(rec, preferredLanguage));
    setSaveMessage(null);
    setErrorMessage(null);
    setAiInfoMessage(null);
    scrollToForm("manual");
  };

  const applyParsedToForm = (rawText: string) => {
    setErrorMessage(null);
    setSaveMessage(null);
    const parsed = parseParticipantPaste(rawText);
    setLastParsed(parsed);

    const extractedCount = [
      parsed.year,
      parsed.registrationNumber,
      parsed.languageChoice,
      parsed.lcScore,
      parsed.chScore,
      parsed.cnScore,
      parsed.mtScore,
      parsed.essayScore,
      parsed.c1Score,
      parsed.c2Score,
      parsed.c3Score,
      parsed.c4Score,
      parsed.c5Score,
    ].filter((v) => v !== undefined).length;

    if (extractedCount === 0) {
      setErrorMessage(
        "Não encontramos notas reconhecíveis no texto. Confira se você copiou a tela de Versão Impressa, Edições Anteriores ou Vista Pedagógica, ou preencha manualmente.",
      );
      return;
    }

    setForm((prev) => {
      const targetYear = parsed.year ?? Number(prev.year);
      const matchingExisting = history.find((item) => item.year === targetYear);
      const base =
        matchingExisting && matchingExisting.id !== prev.id
          ? recordToForm(matchingExisting, preferredLanguage)
          : prev;

      return {
        ...base,
        year: parsed.year !== undefined ? String(parsed.year) : base.year,
        registrationNumber: parsed.registrationNumber ?? base.registrationNumber,
        languageChoice: parsed.languageChoice ?? base.languageChoice,
        lcScore: parsed.lcScore !== undefined ? String(parsed.lcScore) : base.lcScore,
        chScore: parsed.chScore !== undefined ? String(parsed.chScore) : base.chScore,
        cnScore: parsed.cnScore !== undefined ? String(parsed.cnScore) : base.cnScore,
        mtScore: parsed.mtScore !== undefined ? String(parsed.mtScore) : base.mtScore,
        essayScore:
          parsed.essayScore !== undefined ? String(parsed.essayScore) : base.essayScore,
        c1Score: parsed.c1Score !== undefined ? String(parsed.c1Score) : base.c1Score,
        c2Score: parsed.c2Score !== undefined ? String(parsed.c2Score) : base.c2Score,
        c3Score: parsed.c3Score !== undefined ? String(parsed.c3Score) : base.c3Score,
        c4Score: parsed.c4Score !== undefined ? String(parsed.c4Score) : base.c4Score,
        c5Score: parsed.c5Score !== undefined ? String(parsed.c5Score) : base.c5Score,
      };
    });
  };

  const handleExtractPaste = () => {
    applyParsedToForm(pasteText);
  };

  const handleQuickPdfUpload = async (file: File | null | undefined) => {
    if (!file) return;
    setPdfExtracting(true);
    setErrorMessage(null);
    setSaveMessage(null);
    try {
      const text = await extractTextFromPdfFile(file);
      setPasteText(text);
      applyParsedToForm(text);
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : "Não foi possível ler o arquivo PDF no navegador.",
      );
    } finally {
      setPdfExtracting(false);
    }
  };

  const handleSave = async (e?: React.FormEvent) => {
    e?.preventDefault();
    setSaving(true);
    setErrorMessage(null);
    setSaveMessage(null);

    try {
      const yearNum = Number(form.year);
      if (!Number.isInteger(yearNum) || yearNum < 2009 || yearNum > 2030) {
        throw new Error("Informe um ano válido do ENEM (entre 2009 e 2030).");
      }

      const { history: savedRecord, writingProfile } = await upsertExamHistory({
        year: yearNum,
        registrationNumber: form.registrationNumber.trim() || null,
        languageChoice: form.languageChoice,
        lcScore: parseOptionalNumber(form.lcScore),
        chScore: parseOptionalNumber(form.chScore),
        cnScore: parseOptionalNumber(form.cnScore),
        mtScore: parseOptionalNumber(form.mtScore),
        essayScore: parseOptionalInt(form.essayScore),
        c1Score: parseOptionalInt(form.c1Score),
        c2Score: parseOptionalInt(form.c2Score),
        c3Score: parseOptionalInt(form.c3Score),
        c4Score: parseOptionalInt(form.c4Score),
        c5Score: parseOptionalInt(form.c5Score),
        essayTranscription: form.essayTranscription.trim() || null,
        notes: form.notes.trim() || null,
        redacaoImagePath: form.redacaoImagePath,
        boletimFilePath: form.boletimFilePath,
        vistaPedagogicaFilePath: form.vistaPedagogicaFilePath,
      });

      const normalized = savedRecord as HistoryRecordView;
      setHistory((prev) => {
        const filtered = prev.filter(
          (item) => item.id !== normalized.id && item.year !== normalized.year,
        );
        return [normalized, ...filtered].sort((a, b) => b.year - a.year);
      });
      if (writingProfile !== undefined) {
        patchWritingProfile(writingProfile);
      }
      setSelectedId(normalized.id);
      setForm(recordToForm(normalized, preferredLanguage));
      setSaveMessage(`ENEM ${normalized.year} salvo no seu histórico.`);
      router.refresh();
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : "Não foi possível salvar esta edição do ENEM.",
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    setDeletingId(id);
    setErrorMessage(null);
    try {
      await deleteExamHistory(id);
      const nextList = history.filter((item) => item.id !== id);
      setHistory(nextList);
      setConfirmDeleteId(null);
      if (selectedId === id) {
        setSelectedId(nextList[0]?.id ?? null);
      }
      if (form.id === id) {
        setForm(
          nextList[0]
            ? recordToForm(nextList[0], preferredLanguage)
            : buildEmptyForm(preferredLanguage, []),
        );
      }
      router.refresh();
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : "Erro ao excluir edição.",
      );
    } finally {
      setDeletingId(null);
    }
  };

  const handleFileUpload = async (
    field: DocumentField,
    file: File | null | undefined,
  ) => {
    if (!file) return;
    if (file.size > MAX_UPLOAD_BYTES) {
      setErrorMessage("O arquivo excede o limite de 10 MB.");
      return;
    }

    const yearNum = Number(form.year);
    if (!Number.isInteger(yearNum) || yearNum < 2009 || yearNum > 2030) {
      setErrorMessage("Informe o ano da edição antes de anexar documentos.");
      return;
    }

    setUploadingField(field);
    setErrorMessage(null);
    setSaveMessage(null);

    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("year", String(yearNum));
      fd.append("field", field);
      if (form.id) {
        fd.append("historyId", form.id);
      }

      const result = await uploadHistoryDocument(fd);

      setForm((prev) => ({
        ...prev,
        ...(field === "redacao_image_path"
          ? { redacaoImagePath: result.path }
          : field === "boletim_file_path"
            ? { boletimFilePath: result.path }
            : { vistaPedagogicaFilePath: result.path }),
      }));

      if (field === "redacao_image_path" && result.signedUrl) {
        setRedacaoPreview({ path: result.path, url: result.signedUrl });
      }

      if (form.id) {
        setHistory((prev) =>
          prev.map((item) =>
            item.id === form.id ? { ...item, [field]: result.path } : item,
          ),
        );
      }

      setSaveMessage("Documento privado enviado com segurança.");
      router.refresh();
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : "Falha ao enviar documento.",
      );
    } finally {
      setUploadingField(null);
    }
  };

  const handleOpenDocument = async (path: string | null) => {
    if (!path) return;
    setErrorMessage(null);
    try {
      const res = await getHistoryDocumentSignedUrl(path);
      const url = typeof res === "string" ? res : res?.signedUrl;
      if (url) {
        window.open(url, "_blank", "noopener,noreferrer");
      }
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : "Não foi possível abrir o documento.",
      );
    }
  };

  const handleRemoveDocument = async (field: DocumentField) => {
    setRemovingField(field);
    setErrorMessage(null);
    try {
      if (form.id) {
        await removeHistoryDocument(form.id, field);
        setHistory((prev) =>
          prev.map((item) =>
            item.id === form.id ? { ...item, [field]: null } : item,
          ),
        );
      }

      setForm((prev) => ({
        ...prev,
        ...(field === "redacao_image_path"
          ? { redacaoImagePath: null }
          : field === "boletim_file_path"
            ? { boletimFilePath: null }
            : { vistaPedagogicaFilePath: null }),
      }));

      if (field === "redacao_image_path") {
        setRedacaoPreview(null);
      }
      router.refresh();
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : "Erro ao remover documento.",
      );
    } finally {
      setRemovingField(null);
    }
  };

  const handleTranscribeEssayImage = async () => {
    if (!form.redacaoImagePath || !aiEnabled) return;
    setTranscribing(true);
    setAiInfoMessage(null);
    setErrorMessage(null);

    try {
      const res = await fetch("/api/ai/transcribe-essay", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ imagePath: form.redacaoImagePath }),
      });
      const data = await res.json();

      if (data?.aiAvailable === false) {
        setAiInfoMessage(
          data.message ??
            "IA opcional não configurada neste ambiente. Você pode digitar a transcrição manualmente.",
        );
        return;
      }

      if (!res.ok) {
        throw new Error(data?.error ?? "Não foi possível transcrever a foto.");
      }

      if (typeof data?.transcription === "string" && data.transcription.trim()) {
        setForm((prev) => ({
          ...prev,
          essayTranscription: data.transcription.trim(),
        }));
        setSaveMessage(
          "Transcrição concluída. Revise o texto e clique em Salvar edição.",
        );
      }
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : "Erro ao transcrever redação.",
      );
    } finally {
      setTranscribing(false);
    }
  };

  const competencySum = useMemo(() => {
    const vals = [
      parseOptionalInt(form.c1Score),
      parseOptionalInt(form.c2Score),
      parseOptionalInt(form.c3Score),
      parseOptionalInt(form.c4Score),
      parseOptionalInt(form.c5Score),
    ];
    if (vals.every((v) => v !== null)) {
      return vals.reduce((acc, n) => acc + (n ?? 0), 0);
    }
    return null;
  }, [form.c1Score, form.c2Score, form.c3Score, form.c4Score, form.c5Score]);

  const extractedSummaryItems = useMemo(() => {
    if (!lastParsed) return [];
    const items: { label: string; value: string }[] = [];
    if (lastParsed.year !== undefined)
      items.push({ label: "Ano", value: String(lastParsed.year) });
    if (lastParsed.registrationNumber)
      items.push({ label: "Inscrição", value: lastParsed.registrationNumber });
    if (lastParsed.languageChoice)
      items.push({
        label: "Língua",
        value: lastParsed.languageChoice === "ingles" ? "Inglês" : "Espanhol",
      });
    if (lastParsed.lcScore !== undefined)
      items.push({ label: "LC", value: String(lastParsed.lcScore) });
    if (lastParsed.chScore !== undefined)
      items.push({ label: "CH", value: String(lastParsed.chScore) });
    if (lastParsed.cnScore !== undefined)
      items.push({ label: "CN", value: String(lastParsed.cnScore) });
    if (lastParsed.mtScore !== undefined)
      items.push({ label: "MT", value: String(lastParsed.mtScore) });
    if (lastParsed.essayScore !== undefined)
      items.push({ label: "Redação", value: String(lastParsed.essayScore) });
    if (lastParsed.c1Score !== undefined)
      items.push({ label: "C1", value: String(lastParsed.c1Score) });
    if (lastParsed.c2Score !== undefined)
      items.push({ label: "C2", value: String(lastParsed.c2Score) });
    if (lastParsed.c3Score !== undefined)
      items.push({ label: "C3", value: String(lastParsed.c3Score) });
    if (lastParsed.c4Score !== undefined)
      items.push({ label: "C4", value: String(lastParsed.c4Score) });
    if (lastParsed.c5Score !== undefined)
      items.push({ label: "C5", value: String(lastParsed.c5Score) });
    return items;
  }, [lastParsed]);

  return (
    <div className="space-y-8">
      {/* Cabeçalho da página */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="font-serif text-3xl font-medium tracking-tight">
            Histórico do Participante
          </h1>
          <p className="text-sm text-muted-foreground max-w-2xl">
            Registre suas edições anteriores do ENEM, acompanhe sua evolução por
            área e Vista Pedagógica (C1–C5) e arquive com privacidade sua folha
            de redação e boletins.
          </p>
        </div>

        <Button type="button" onClick={handleStartNew} className="self-start sm:self-auto">
          <Plus className="w-4 h-4 mr-1.5" />
          Nova edição
        </Button>
      </div>

      {/* Banner discreto do Portal do Participante + Instruções em 3 passos */}
      <section className="border border-border rounded-xl bg-card p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="font-serif text-lg font-medium">
              Importar da Página do Participante (INEP)
            </h2>
            <p className="text-xs text-muted-foreground mt-0.5">
              Preenchimento automático 100% local e sem IA a partir do texto
              oficial da sua conta Gov.br / INEP.
            </p>
          </div>
          <a
            href={PARTICIPANT_PORTAL_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 text-xs font-medium px-3 py-2 rounded-lg border border-primary/40 bg-primary/10 text-foreground hover:bg-primary/20 transition self-start sm:self-auto shrink-0"
          >
            Abrir Página do Participante
            <ExternalLink className="w-3.5 h-3.5 text-primary" />
          </a>
        </div>

        <div className="grid md:grid-cols-3 gap-3 pt-1">
          {[
            {
              step: "01",
              title: "Abra seus resultados no INEP",
              desc: "Na Página do Participante, acesse “Edições Anteriores”, “Versão Impressa” ou a “Vista Pedagógica” da redação.",
            },
            {
              step: "02",
              title: "Copie o texto ou baixe os arquivos",
              desc: "Selecione e copie o texto da tela (Ctrl+A → Ctrl+C) ou baixe a folha de redação e o boletim oficial.",
            },
            {
              step: "03",
              title: "Cole aqui sem precisar de IA",
              desc: "Use a aba Colagem Rápida abaixo para extrair notas e C1–C5 automaticamente, ou preencha manualmente.",
            },
          ].map((item) => (
            <div
              key={item.step}
              className="rounded-lg border border-border/80 bg-secondary/25 p-3.5 flex items-start gap-3"
            >
              <span className="font-mono text-xs font-semibold text-primary tabular-nums mt-0.5">
                {item.step}
              </span>
              <div className="space-y-0.5">
                <p className="text-xs font-medium text-foreground">{item.title}</p>
                <p className="text-xs text-muted-foreground leading-relaxed">
                  {item.desc}
                </p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Estado Vazio OU Gráficos + Lista de Edições */}
      {history.length === 0 ? (
        <section className="border border-dashed border-border rounded-xl bg-card/60 p-8 sm:p-10 text-center space-y-4">
          <div className="mx-auto w-10 h-10 rounded-full bg-primary/12 border border-primary/30 flex items-center justify-center text-primary">
            <FileText className="w-5 h-5" />
          </div>
          <div className="space-y-1.5 max-w-md mx-auto">
            <h2 className="font-serif text-xl font-medium">
              Nenhuma edição registrada ainda
            </h2>
            <p className="text-sm text-muted-foreground leading-relaxed">
              Ao cadastrar uma ou mais edições anteriores do ENEM, o FólioENEM compara
              suas notas reais com suas metas, destaca competências abaixo de 160
              na redação e calibra seu Radar de Prioridades.
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
            <Button type="button" onClick={() => scrollToForm("paste")}>
              <ClipboardPaste className="w-4 h-4 mr-1.5" />
              Colar da Página do Participante
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => scrollToForm("manual")}
            >
              Preencher manualmente
            </Button>
          </div>
        </section>
      ) : (
        <section className="space-y-5">
          {/* Seletor/cards das edições cadastradas */}
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {history.map((rec) => {
              const avg = computeSimpleAverage(rec);
              const isSelected = selectedId === rec.id;
              const isConfirmingDelete = confirmDeleteId === rec.id;

              return (
                <div
                  key={rec.id}
                  onClick={() => setSelectedId(rec.id)}
                  className={cn(
                    "cursor-pointer border rounded-xl p-4 bg-card transition space-y-3",
                    isSelected
                      ? "border-primary ring-1 ring-primary/30"
                      : "border-border hover:border-primary/40",
                  )}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-serif text-xl font-medium tabular-nums">
                          ENEM {rec.year}
                        </span>
                        {rec.language_choice && (
                          <span className="font-mono text-[10px] uppercase px-1.5 py-0.5 rounded bg-secondary text-muted-foreground">
                            {rec.language_choice === "ingles"
                              ? "Inglês"
                              : "Espanhol"}
                          </span>
                        )}
                      </div>
                      {avg !== null && (
                        <p className="text-xs text-muted-foreground font-mono tabular-nums mt-0.5">
                          Média simples: {avg.toFixed(1).replace(".", ",")}
                        </p>
                      )}
                    </div>

                    <div
                      className="flex items-center gap-1"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-xs"
                        onClick={() => handleEditRecord(rec)}
                        title={`Editar ENEM ${rec.year}`}
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </Button>

                      {isConfirmingDelete ? (
                        <Button
                          type="button"
                          variant="destructive"
                          size="xs"
                          disabled={deletingId === rec.id}
                          onClick={() => handleDelete(rec.id)}
                        >
                          {deletingId === rec.id ? "..." : "Confirmar"}
                        </Button>
                      ) : (
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-xs"
                          onClick={() => setConfirmDeleteId(rec.id)}
                          title={`Excluir ENEM ${rec.year}`}
                        >
                          <Trash2 className="w-3.5 h-3.5 text-muted-foreground hover:text-destructive" />
                        </Button>
                      )}
                    </div>
                  </div>

                  {/* Grade compacta das notas */}
                  <div className="grid grid-cols-5 gap-1.5 text-center font-mono text-[11px] tabular-nums">
                    {[
                      { k: "LC", v: rec.lc_score },
                      { k: "CH", v: rec.ch_score },
                      { k: "CN", v: rec.cn_score },
                      { k: "MT", v: rec.mt_score },
                      { k: "RED", v: rec.essay_score, highlight: true },
                    ].map((s) => (
                      <div
                        key={s.k}
                        className="rounded-md bg-secondary/45 py-1.5 px-1"
                      >
                        <div className="text-[9px] text-muted-foreground">
                          {s.k}
                        </div>
                        <div
                          className={cn(
                            "font-semibold",
                            s.highlight && "text-primary",
                          )}
                        >
                          {s.v !== null && s.v !== undefined
                            ? Number(s.v).toFixed(0)
                            : "—"}
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Badges de anexos */}
                  <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-mono text-muted-foreground">
                    {rec.redacao_image_path && (
                      <span className="px-1.5 py-0.5 rounded border border-border bg-background/60">
                        Folha anexada
                      </span>
                    )}
                    {rec.boletim_file_path && (
                      <span className="px-1.5 py-0.5 rounded border border-border bg-background/60">
                        Boletim
                      </span>
                    )}
                    {rec.vista_pedagogica_file_path && (
                      <span className="px-1.5 py-0.5 rounded border border-border bg-background/60">
                        Vista Pedagógica
                      </span>
                    )}
                    {!rec.redacao_image_path &&
                      !rec.boletim_file_path &&
                      !rec.vista_pedagogica_file_path && (
                        <span>Sem documentos anexados</span>
                      )}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Gráficos de Evolução e C1-C5 */}
          <HistoryCharts
            history={history}
            selectedId={selectedId}
            goals={goals}
          />
        </section>
      )}

      {/* Formulário de Cadastro / Edição por Ano com 2 abas integradas */}
      <section
        ref={formRef}
        className="border border-border rounded-xl bg-card overflow-hidden"
      >
        <div className="px-5 py-4 border-b border-border flex flex-wrap items-center justify-between gap-3 bg-secondary/25">
          <div>
            <h2 className="font-serif text-xl font-medium">
              {form.id
                ? `Editando ENEM ${form.year}`
                : `Cadastrar edição — ENEM ${form.year || "Novo"}`}
            </h2>
            <p className="text-xs text-muted-foreground mt-0.5">
              Cole o texto oficial para extração instantânea sem IA ou preencha e
              anexe seus documentos privados.
            </p>
          </div>

          <div className="inline-flex rounded-lg border border-border bg-background p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setActiveTab("paste")}
              className={cn(
                "inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md font-medium transition",
                activeTab === "paste"
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              <ClipboardPaste className="w-3.5 h-3.5" />
              Colagem Rápida (Sem IA)
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("manual")}
              className={cn(
                "inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md font-medium transition",
                activeTab === "manual"
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              <FileText className="w-3.5 h-3.5" />
              Formulário Manual + Anexos
            </button>
          </div>
        </div>

        {/* Mensagens globais do formulário */}
        {(errorMessage || saveMessage) && (
          <div className="px-5 pt-4">
            {errorMessage && (
              <div className="rounded-lg border border-destructive/40 bg-destructive/10 px-3.5 py-2.5 text-xs text-destructive flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{errorMessage}</span>
              </div>
            )}
            {saveMessage && (
              <div className="rounded-lg border border-primary/40 bg-primary/10 px-3.5 py-2.5 text-xs text-foreground flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-primary shrink-0" />
                <span>{saveMessage}</span>
              </div>
            )}
          </div>
        )}

        {/* ABA 1: Colagem Rápida (100% Sem IA) */}
        {activeTab === "paste" && (
          <div className="p-5 space-y-4">
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-muted-foreground">
                Cole o texto copiado da Versão Impressa, Edições Anteriores e/ou
                Vista Pedagógica
              </label>
              <Textarea
                rows={8}
                value={pasteText}
                onChange={(e) => setPasteText(e.target.value)}
                placeholder={`Exemplo:\nENEM 2024\nNúmero de Inscrição: 241000123456\nLíngua Estrangeira: Inglês\nLinguagens, Códigos e suas Tecnologias   Presente   642,8\nCiências Humanas e suas Tecnologias      Presente   689,1\nCiências da Natureza e suas Tecnologias  Presente   614,5\nMatemática e suas Tecnologias            Presente   748,0\nRedação                                  Presente   880\nCompetência 1 - Sua nota nessa competência foi: 160\n...`}
                className="font-mono text-xs leading-relaxed bg-background"
              />
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <input
                ref={pdfQuickInputRef}
                type="file"
                accept="application/pdf"
                className="hidden"
                onChange={(e) => handleQuickPdfUpload(e.target.files?.[0])}
              />
              <Button
                type="button"
                variant="outline"
                disabled={pdfExtracting}
                onClick={() => pdfQuickInputRef.current?.click()}
              >
                {pdfExtracting ? (
                  <Loader2 className="w-4 h-4 mr-1.5 animate-spin" />
                ) : (
                  <Upload className="w-4 h-4 mr-1.5" />
                )}
                Importar PDF (Boletim / Vista)
              </Button>
              <Button
                type="button"
                onClick={handleExtractPaste}
                disabled={!pasteText.trim()}
              >
                <ClipboardPaste className="w-4 h-4 mr-1.5" />
                Extrair Dados Automaticamente
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={() => setActiveTab("manual")}
              >
                Ir para o Formulário Manual
              </Button>
            </div>

            {lastParsed && (
              <div className="border border-border rounded-lg p-4 bg-secondary/20 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-medium text-foreground">
                    Resumo da extração ({extractedSummaryItems.length} campo
                    {extractedSummaryItems.length === 1 ? "" : "s"} identificado
                    {extractedSummaryItems.length === 1 ? "" : "s"})
                  </span>
                  {extractedSummaryItems.length > 0 && (
                    <div className="flex items-center gap-2">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => setActiveTab("manual")}
                      >
                        Revisar e anexar documentos
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        disabled={saving}
                        onClick={() => handleSave()}
                      >
                        {saving ? (
                          <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" />
                        ) : (
                          <Check className="w-3.5 h-3.5 mr-1.5" />
                        )}
                        Salvar edição agora
                      </Button>
                    </div>
                  )}
                </div>

                {extractedSummaryItems.length > 0 && (
                  <div className="flex flex-wrap gap-2">
                    {extractedSummaryItems.map((item) => (
                      <div
                        key={item.label}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-border bg-card text-xs font-mono tabular-nums"
                      >
                        <span className="text-muted-foreground">
                          {item.label}:
                        </span>
                        <span className="font-semibold text-foreground">
                          {item.value}
                        </span>
                      </div>
                    ))}
                  </div>
                )}

                {lastParsed.warnings.length > 0 && (
                  <div className="rounded-md border border-primary/30 bg-primary/10 px-3 py-2 space-y-1">
                    <p className="text-[11px] font-mono uppercase tracking-wider text-primary">
                      Avisos da extração
                    </p>
                    <ul className="text-xs text-foreground/90 list-disc pl-4 space-y-0.5">
                      {lastParsed.warnings.map((w, idx) => (
                        <li key={idx}>{w}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* ABA 2: Formulário Manual + Anexos Privados */}
        {activeTab === "manual" && (
          <form onSubmit={handleSave} className="p-5 space-y-6">
            {/* Identificação da edição */}
            <div className="grid sm:grid-cols-3 gap-4">
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-muted-foreground">
                  Ano da edição *
                </label>
                <Input
                  type="number"
                  min={2009}
                  max={2030}
                  required
                  value={form.year}
                  onChange={(e) => setForm({ ...form, year: e.target.value })}
                  className="font-mono tabular-nums"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-muted-foreground">
                  Nº de Inscrição (opcional)
                </label>
                <Input
                  placeholder="12 dígitos"
                  maxLength={20}
                  value={form.registrationNumber}
                  onChange={(e) =>
                    setForm({ ...form, registrationNumber: e.target.value })
                  }
                  className="font-mono tabular-nums"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-muted-foreground">
                  Língua Estrangeira
                </label>
                <select
                  value={form.languageChoice}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      languageChoice: e.target.value as "ingles" | "espanhol",
                    })
                  }
                  className="w-full h-8 rounded-lg border border-input bg-background px-2.5 text-sm text-foreground"
                >
                  <option value="ingles">Inglês</option>
                  <option value="espanhol">Espanhol</option>
                </select>
              </div>
            </div>

            {/* Notas Objetivas + Redação */}
            <div className="space-y-2.5">
              <p className="font-mono text-[11px] uppercase tracking-wider text-muted-foreground">
                Notas da Edição (0 a 1000)
              </p>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                {[
                  { key: "lcScore" as const, label: "Linguagens (LC)", ph: "Ex: 642,8" },
                  { key: "chScore" as const, label: "Humanas (CH)", ph: "Ex: 689,1" },
                  { key: "cnScore" as const, label: "Natureza (CN)", ph: "Ex: 614,5" },
                  { key: "mtScore" as const, label: "Matemática (MT)", ph: "Ex: 748,0" },
                  { key: "essayScore" as const, label: "Redação", ph: "Ex: 880" },
                ].map((field) => (
                  <div key={field.key} className="space-y-1">
                    <label className="text-xs text-muted-foreground">
                      {field.label}
                    </label>
                    <Input
                      inputMode="decimal"
                      placeholder={field.ph}
                      value={form[field.key]}
                      onChange={(e) =>
                        setForm({ ...form, [field.key]: e.target.value })
                      }
                      className="font-mono tabular-nums"
                    />
                  </div>
                ))}
              </div>
            </div>

            {/* Competências da Vista Pedagógica */}
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-mono text-[11px] uppercase tracking-wider text-muted-foreground">
                  Vista Pedagógica da Redação — C1 a C5 (0 a 200)
                </p>
                {competencySum !== null && (
                  <button
                    type="button"
                    onClick={() =>
                      setForm((prev) => ({
                        ...prev,
                        essayScore: String(competencySum),
                      }))
                    }
                    className="font-mono text-[11px] text-primary hover:underline"
                  >
                    Aplicar soma ({competencySum}) na nota da Redação
                  </button>
                )}
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                {[
                  { key: "c1Score" as const, label: "C1 · Norma culta" },
                  { key: "c2Score" as const, label: "C2 · Tema" },
                  { key: "c3Score" as const, label: "C3 · Argumentação" },
                  { key: "c4Score" as const, label: "C4 · Coesão" },
                  { key: "c5Score" as const, label: "C5 · Intervenção" },
                ].map((comp) => (
                  <div key={comp.key} className="space-y-1">
                    <label className="text-xs text-muted-foreground">
                      {comp.label}
                    </label>
                    <Input
                      type="number"
                      min={0}
                      max={200}
                      step={20}
                      placeholder="0–200"
                      value={form[comp.key]}
                      onChange={(e) =>
                        setForm({ ...form, [comp.key]: e.target.value })
                      }
                      className="font-mono tabular-nums"
                    />
                  </div>
                ))}
              </div>
            </div>

            {/* Uploads Privados (user-documents) */}
            <div className="space-y-3 border-t border-border pt-5">
              <div>
                <p className="font-mono text-[11px] uppercase tracking-wider text-muted-foreground">
                  Documentos Privados da Edição (até 10 MB · Acesso exclusivo à sua conta)
                </p>
              </div>

              <div className="grid md:grid-cols-3 gap-4">
                {/* 1. Folha de Redação (Imagem + Preview + Modal com Zoom) */}
                <div className="border border-border rounded-lg p-3.5 bg-background/60 flex flex-col justify-between gap-3">
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-medium flex items-center gap-1.5">
                        <FileImage className="w-3.5 h-3.5 text-primary" />
                        Folha de Redação
                      </span>
                      <span className="font-mono text-[10px] text-muted-foreground">
                        JPG/PNG/WebP
                      </span>
                    </div>

                    {form.redacaoImagePath ? (
                      <div className="space-y-2">
                        {redacaoSignedUrl && (
                          <button
                            type="button"
                            onClick={() => setViewerOpen(true)}
                            className="group relative block w-full overflow-hidden rounded-md border border-border bg-card"
                          >
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={redacaoSignedUrl}
                              alt={`Preview folha de redação ${form.year}`}
                              className="w-full h-32 object-cover object-top group-hover:opacity-90 transition"
                            />
                            <span className="absolute bottom-2 right-2 inline-flex items-center gap-1 rounded bg-background/90 border border-border px-2 py-0.5 text-[11px] font-medium text-foreground">
                              <ZoomIn className="w-3 h-3 text-primary" />
                              Ampliar
                            </span>
                          </button>
                        )}
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Button
                            type="button"
                            size="xs"
                            variant="outline"
                            onClick={() => setViewerOpen(true)}
                          >
                            <ZoomIn className="w-3 h-3 mr-1" />
                            Zoom (100–200%)
                          </Button>
                          <Button
                            type="button"
                            size="xs"
                            variant="ghost"
                            disabled={removingField === "redacao_image_path"}
                            onClick={() =>
                              handleRemoveDocument("redacao_image_path")
                            }
                          >
                            <Trash2 className="w-3 h-3 mr-1 text-destructive" />
                            Remover
                          </Button>
                        </div>
                      </div>
                    ) : (
                      <p className="text-xs text-muted-foreground">
                        Envie a foto/imagem da sua folha de redação oficial para
                        consultar e revisar com zoom.
                      </p>
                    )}
                  </div>

                  <label className="inline-flex items-center justify-center gap-1.5 text-xs font-medium px-3 py-1.5 rounded-lg border border-border bg-secondary/50 hover:bg-secondary cursor-pointer transition">
                    {uploadingField === "redacao_image_path" ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Upload className="w-3.5 h-3.5" />
                    )}
                    {form.redacaoImagePath ? "Trocar imagem" : "Enviar imagem"}
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      className="sr-only"
                      disabled={uploadingField !== null}
                      onChange={(e) => {
                        handleFileUpload(
                          "redacao_image_path",
                          e.target.files?.[0],
                        );
                        e.target.value = "";
                      }}
                    />
                  </label>
                </div>

                {/* 2. Versão Impressa / Boletim */}
                <div className="border border-border rounded-lg p-3.5 bg-background/60 flex flex-col justify-between gap-3">
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-medium flex items-center gap-1.5">
                        <FileText className="w-3.5 h-3.5 text-primary" />
                        Versão Impressa / Boletim
                      </span>
                      <span className="font-mono text-[10px] text-muted-foreground">
                        PDF/PNG/JPG
                      </span>
                    </div>

                    {form.boletimFilePath ? (
                      <div className="space-y-2">
                        <p className="text-xs text-primary flex items-center gap-1.5">
                          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                          Arquivo anexado com privacidade
                        </p>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Button
                            type="button"
                            size="xs"
                            variant="outline"
                            onClick={() =>
                              handleOpenDocument(form.boletimFilePath)
                            }
                          >
                            <ExternalLink className="w-3 h-3 mr-1" />
                            Visualizar
                          </Button>
                          <Button
                            type="button"
                            size="xs"
                            variant="ghost"
                            disabled={removingField === "boletim_file_path"}
                            onClick={() =>
                              handleRemoveDocument("boletim_file_path")
                            }
                          >
                            <Trash2 className="w-3 h-3 mr-1 text-destructive" />
                            Remover
                          </Button>
                        </div>
                      </div>
                    ) : (
                      <p className="text-xs text-muted-foreground">
                        Guarde o PDF ou print da Versão Impressa do boletim de
                        desempenho desta edição.
                      </p>
                    )}
                  </div>

                  <label className="inline-flex items-center justify-center gap-1.5 text-xs font-medium px-3 py-1.5 rounded-lg border border-border bg-secondary/50 hover:bg-secondary cursor-pointer transition">
                    {uploadingField === "boletim_file_path" ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Upload className="w-3.5 h-3.5" />
                    )}
                    {form.boletimFilePath ? "Trocar arquivo" : "Enviar boletim"}
                    <input
                      type="file"
                      accept="application/pdf,image/jpeg,image/png,image/webp"
                      className="sr-only"
                      disabled={uploadingField !== null}
                      onChange={(e) => {
                        handleFileUpload(
                          "boletim_file_path",
                          e.target.files?.[0],
                        );
                        e.target.value = "";
                      }}
                    />
                  </label>
                </div>

                {/* 3. Vista Pedagógica */}
                <div className="border border-border rounded-lg p-3.5 bg-background/60 flex flex-col justify-between gap-3">
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-medium flex items-center gap-1.5">
                        <FileText className="w-3.5 h-3.5 text-primary" />
                        Vista Pedagógica
                      </span>
                      <span className="font-mono text-[10px] text-muted-foreground">
                        PDF/PNG/JPG
                      </span>
                    </div>

                    {form.vistaPedagogicaFilePath ? (
                      <div className="space-y-2">
                        <p className="text-xs text-primary flex items-center gap-1.5">
                          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                          Arquivo anexado com privacidade
                        </p>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Button
                            type="button"
                            size="xs"
                            variant="outline"
                            onClick={() =>
                              handleOpenDocument(form.vistaPedagogicaFilePath)
                            }
                          >
                            <ExternalLink className="w-3 h-3 mr-1" />
                            Visualizar
                          </Button>
                          <Button
                            type="button"
                            size="xs"
                            variant="ghost"
                            disabled={
                              removingField === "vista_pedagogica_file_path"
                            }
                            onClick={() =>
                              handleRemoveDocument("vista_pedagogica_file_path")
                            }
                          >
                            <Trash2 className="w-3 h-3 mr-1 text-destructive" />
                            Remover
                          </Button>
                        </div>
                      </div>
                    ) : (
                      <p className="text-xs text-muted-foreground">
                        Arquive o PDF ou imagem do espelho / Vista Pedagógica com
                        o detalhamento de C1–C5.
                      </p>
                    )}
                  </div>

                  <label className="inline-flex items-center justify-center gap-1.5 text-xs font-medium px-3 py-1.5 rounded-lg border border-border bg-secondary/50 hover:bg-secondary cursor-pointer transition">
                    {uploadingField === "vista_pedagogica_file_path" ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Upload className="w-3.5 h-3.5" />
                    )}
                    {form.vistaPedagogicaFilePath
                      ? "Trocar arquivo"
                      : "Enviar Vista Pedagógica"}
                    <input
                      type="file"
                      accept="application/pdf,image/jpeg,image/png,image/webp"
                      className="sr-only"
                      disabled={uploadingField !== null}
                      onChange={(e) => {
                        handleFileUpload(
                          "vista_pedagogica_file_path",
                          e.target.files?.[0],
                        );
                        e.target.value = "";
                      }}
                    />
                  </label>
                </div>
              </div>
            </div>

            {/* Transcrição da Redação + Botão IA estritamente condicional */}
            <div className="space-y-2 border-t border-border pt-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="text-xs font-medium text-muted-foreground">
                  Transcrição da Redação (opcional)
                </label>

                {aiEnabled && form.redacaoImagePath && (
                  <Button
                    type="button"
                    size="xs"
                    variant="outline"
                    disabled={transcribing}
                    onClick={handleTranscribeEssayImage}
                  >
                    {transcribing ? (
                      <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" />
                    ) : (
                      <Sparkles className="w-3.5 h-3.5 mr-1.5 text-primary" />
                    )}
                    {transcribing
                      ? "Transcrevendo..."
                      : "Transcrever foto com IA"}
                  </Button>
                )}
              </div>

              {aiInfoMessage && (
                <p className="text-xs text-muted-foreground rounded-md border border-border bg-secondary/40 px-3 py-2">
                  {aiInfoMessage}
                </p>
              )}

              <Textarea
                rows={5}
                value={form.essayTranscription}
                onChange={(e) =>
                  setForm({ ...form, essayTranscription: e.target.value })
                }
                placeholder="Digite ou cole aqui o texto da sua redação oficial para comparar com suas redações atuais no Estúdio..."
                className="font-serif text-sm leading-relaxed bg-background"
              />
            </div>

            {/* Observações pessoais */}
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-muted-foreground">
                Observações sobre esta edição (opcional)
              </label>
              <Textarea
                rows={3}
                value={form.notes}
                onChange={(e) => setForm({ ...form, notes: e.target.value })}
                placeholder="Ex.: Faltou tempo em Matemática; preciso reforçar C3 na redação e Eletrodinâmica em CN."
                className="text-sm bg-background"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-border">
              <span className="text-xs text-muted-foreground">
                Os dados desta edição atualizam automaticamente seu Radar de
                Prioridades no Painel.
              </span>
              <Button type="submit" disabled={saving}>
                {saving ? (
                  <Loader2 className="w-4 h-4 mr-1.5 animate-spin" />
                ) : (
                  <Check className="w-4 h-4 mr-1.5" />
                )}
                {saving ? "Salvando..." : `Salvar ENEM ${form.year}`}
              </Button>
            </div>
          </form>
        )}
      </section>

      {/* DNA de Escrita & Cadastro de Rascunho Externo / Redação Anterior */}
      <ExternalEssayDnaPanel aiEnabled={aiEnabled} />

      {/* Modal com zoom para folha de redação */}
      <EssayImageViewerModal
        open={viewerOpen}
        onOpenChange={setViewerOpen}
        imageUrl={redacaoSignedUrl}
        year={Number(form.year) || new Date().getFullYear()}
      />
    </div>
  );
}
