"use client";

import type { BookletThemeConfig } from "@/lib/booklet/themes";
import { cn } from "@/lib/utils";

interface BookletCoverPageProps {
  year: number;
  day: 1 | 2;
  theme: BookletThemeConfig;
  isPaper: boolean;
  coverPhrase?: string | null;
  examTitle?: string;
  onStart?: () => void;
  annotationLayer?: React.ReactNode;
}

function CssBarcode({ code, className }: { code: string; className?: string }) {
  const bars = Array.from(code).flatMap((ch, idx) => {
    const v = ch.charCodeAt(0) + idx * 7;
    return [
      (v % 3) + 1,
      ((v >> 1) % 2) + 1,
      ((v >> 2) % 3) + 1,
      1,
    ];
  });

  return (
    <div className={cn("inline-flex flex-col items-center select-none", className)}>
      <div className="flex items-stretch h-5 bg-white px-1.5 py-0.5 border border-black/15">
        {bars.map((w, i) => (
          <span
            key={i}
            style={{ width: `${w}px` }}
            className={i % 2 === 0 ? "bg-black" : "bg-white"}
          />
        ))}
      </div>
      <span className="font-mono text-[8px] tracking-[0.18em] mt-0.5 opacity-80">
        *{code}*
      </span>
    </div>
  );
}

export function BookletCoverPage({
  year,
  day,
  theme,
  isPaper,
  coverPhrase,
  onStart,
  annotationLayer,
}: BookletCoverPageProps) {
  const palette = isPaper ? theme.paper : theme.blackout;
  const phrase = coverPhrase?.trim() || theme.defaultCoverPhrase;
  const dayLabel = day === 1 ? "1º DIA" : "2º DIA";
  const areaLine1 =
    day === 1
      ? "PROVA DE LINGUAGENS, CÓDIGOS E SUAS TECNOLOGIAS E REDAÇÃO"
      : "PROVA DE CIÊNCIAS DA NATUREZA E SUAS TECNOLOGIAS";
  const areaLine2 =
    day === 1
      ? "PROVA DE CIÊNCIAS HUMANAS E SUAS TECNOLOGIAS"
      : "PROVA DE MATEMÁTICA E SUAS TECNOLOGIAS";
  const durationLabel =
    day === 1 ? "cinco horas e trinta minutos" : "cinco horas";
  const barcodeCode = `${theme.codePrefix}1`;

  return (
    <div
      className={cn(
        "booklet-official-font relative h-full w-full flex flex-col justify-between rounded-sm border shadow-sm overflow-hidden select-none p-4 sm:p-5",
        isPaper
          ? "bg-white text-[#141413] border-[#D4D2CA]"
          : "bg-[#111113] text-[#F4F4F5] border-[#27272C]",
      )}
    >
      {annotationLayer}

      {/* Top Strip */}
      <div className="space-y-2 shrink-0">
        <div className="flex items-center justify-between gap-2 border-b border-border/60 pb-1.5">
          <div className="text-[11px] font-bold tracking-wide uppercase">
            CADERNO {theme.cadernoNumber} · {theme.label}
          </div>

          <div className="hidden sm:flex flex-col items-center">
            <div className="flex items-stretch h-4 bg-white px-1.5 py-0.5 border border-black/15">
              {[2, 1, 3, 1, 2, 2, 1, 3, 1, 1, 2, 1, 3, 2].map((w, i) => (
                <span
                  key={i}
                  style={{ width: `${w}px` }}
                  className={i % 2 === 0 ? "bg-black" : "bg-white"}
                />
              ))}
            </div>
            <span className="font-mono text-[8px] mt-0.5 opacity-75">
              {String(theme.cadernoNumber).padStart(2, "0")}
            </span>
          </div>

          <div
            className={cn(
              "px-2.5 py-1 text-xs font-extrabold tracking-wider",
              isPaper ? "bg-[#141413] text-white" : "bg-[#F4F4F5] text-[#0A0A0B]",
            )}
          >
            {dayLabel}
          </div>
        </div>

        {/* Colored Main Banner */}
        <div
          className={cn(
            "rounded-xs border px-3 py-2 text-center space-y-0.5",
            palette.bannerBg,
            palette.bannerText,
            palette.bannerBorder,
          )}
        >
          <h1 className="text-sm sm:text-base font-black tracking-tight uppercase">
            EXAME NACIONAL DO ENSINO MÉDIO
          </h1>
          <p className="text-[9.5px] sm:text-[10px] font-bold uppercase tracking-wide">
            {areaLine1}
          </p>
          <p className="text-[9.5px] sm:text-[10px] font-bold uppercase tracking-wide">
            {areaLine2}
          </p>
        </div>

        {/* Logo + Caderno Box over Watermark Band */}
        <div
          className={cn(
            "relative rounded-xs px-3 py-2.5 overflow-hidden border",
            palette.softBg,
            palette.bannerBorder,
          )}
        >
          <div
            aria-hidden="true"
            className={cn(
              "pointer-events-none absolute inset-0 flex items-center justify-center text-3xl font-black tracking-tighter whitespace-nowrap overflow-hidden",
              palette.watermarkText,
            )}
          >
            enem{year} · enem{year} · enem{year}
          </div>

          <div className="relative flex items-center justify-between gap-3">
            <div className="flex items-baseline gap-1">
              <span
                className={cn(
                  "text-2xl sm:text-3xl font-black tracking-tight",
                  palette.accentText,
                )}
              >
                enem
              </span>
              <span className="text-2xl sm:text-3xl font-light tracking-tight opacity-85">
                {year}
              </span>
            </div>

            <div
              className={cn(
                "rounded-xs border px-3 py-1 text-center min-w-[88px]",
                isPaper
                  ? "bg-white/90 border-black/20 text-[#141413]"
                  : "bg-[#18181C]/90 border-white/15 text-[#F4F4F5]",
              )}
            >
              <div className="text-[8.5px] font-bold uppercase tracking-wider opacity-75">
                CADERNO
              </div>
              <div className="text-lg font-black leading-none my-0.5">
                {theme.cadernoNumber}
              </div>
              <div className="text-[10px] font-bold uppercase tracking-wider">
                {theme.label}
              </div>
            </div>
          </div>
        </div>

        {/* Transcription Phrase Box */}
        <div
          className={cn(
            "rounded-xs border-2 p-2 text-center space-y-1",
            palette.phraseBorder,
            palette.softBg,
          )}
        >
          <p className="text-[9.5px] sm:text-[10px] leading-snug">
            <strong>ATENÇÃO:</strong> transcreva no espaço apropriado do seu{" "}
            <strong>CARTÃO-RESPOSTA</strong>, com sua caligrafia usual,
            considerando as letras maiúsculas e minúsculas, a seguinte frase:
          </p>
          <div
            className={cn(
              "border px-2.5 py-1 text-xs sm:text-sm font-bold",
              isPaper
                ? "bg-white border-black/30 text-[#141413]"
                : "bg-[#0A0A0B] border-white/20 text-[#F4F4F5]",
            )}
          >
            {phrase}
          </div>
        </div>
      </div>

      {/* Instructions 1-9 */}
      <div className="flex-1 min-h-0 overflow-y-auto folio-scroll my-2 space-y-1 text-[9.5px] sm:text-[10.5px] leading-snug pr-1">
        <p className="text-center font-bold uppercase tracking-wide pb-0.5">
          LEIA ATENTAMENTE AS INSTRUÇÕES SEGUINTES:
        </p>
        <ol className="list-decimal pl-4 space-y-0.5">
          <li>
            Este <strong>CADERNO DE QUESTÕES</strong> contém questões
            {day === 1
              ? " e a Proposta de Redação"
              : " objetivas"}
            , dispostas da seguinte maneira:
            {day === 1 ? (
              <div className="pl-2.5 mt-0.5 space-y-0.5">
                <div>a) Linguagens, Códigos e suas Tecnologias;</div>
                <div>b) Proposta de Redação;</div>
                <div>c) Ciências Humanas e suas Tecnologias.</div>
                <div>
                  <strong>ATENÇÃO:</strong> as 5 primeiras questões de Linguagens referem-se à língua estrangeira escolhida.
                </div>
              </div>
            ) : (
              <div className="pl-2.5 mt-0.5 space-y-0.5">
                <div>a) Ciências da Natureza e suas Tecnologias;</div>
                <div>b) Matemática e suas Tecnologias.</div>
              </div>
            )}
          </li>
          <li>
            Confira a quantidade e a ordem das questões do seu{" "}
            <strong>CADERNO DE QUESTÕES</strong>.
          </li>
          <li>
            Para cada questão objetiva são apresentadas 5 opções. Apenas uma
            responde corretamente à questão.
          </li>
          <li>
            O tempo disponível para estas provas é de{" "}
            <strong>{durationLabel}</strong>.
          </li>
          <li>
            Reserve tempo suficiente para preencher o{" "}
            <strong>CARTÃO-RESPOSTA</strong>
            {day === 1 ? " e a FOLHA DE REDAÇÃO." : "."}
          </li>
          <li>
            Os rascunhos e marcações no <strong>CADERNO DE QUESTÕES</strong> não
            serão considerados na avaliação.
          </li>
          {day === 1 && (
            <li>
              Somente serão corrigidas as redações transcritas na{" "}
              <strong>FOLHA DE REDAÇÃO</strong>.
            </li>
          )}
          <li>
            Ao terminar, entregue este caderno e o <strong>CARTÃO-RESPOSTA</strong>.
          </li>
        </ol>
      </div>

      {/* Footer with INEP / MEC + Barcode */}
      <div className="border-t border-border/70 pt-2 flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2.5">
          <div className="flex items-center gap-1.5">
            <span className={cn("text-sm font-black tracking-tight", palette.accentText)}>
              INEP
            </span>
            <span className="text-[8px] leading-tight uppercase font-semibold opacity-75 border-l border-border pl-1.5">
              Ministério da
              <br />
              Educação
            </span>
          </div>
          {onStart && (
            <button
              type="button"
              onClick={onStart}
              className={cn(
                "px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors cursor-pointer",
                palette.bannerBg,
                palette.bannerText,
                palette.bannerBorder,
              )}
            >
              Abrir Caderno →
            </button>
          )}
        </div>

        <CssBarcode code={barcodeCode} />
      </div>
    </div>
  );
}
