import { cn } from "@/lib/utils";

export function FolioMark({
  className,
  size = 32,
}: {
  className?: string;
  size?: number;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 40 40"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={cn("shrink-0", className)}
      aria-hidden="true"
    >
      {/* Base do caderno / folha geométrica em Azul ENEM */}
      <rect
        x="4"
        y="4"
        width="32"
        height="32"
        rx="9"
        className="fill-[#1450F5] dark:fill-[#3B82F6]"
      />
      {/* Letra F geométrica formada pela dobra da folha */}
      <path
        d="M13 11.5H27V15.5H17.5V19H24.5V22.8H17.5V29.5H13V11.5Z"
        fill="#FFFFFF"
      />
      {/* Marcação geométrica de gabarito (verde e amarelo da paleta oficial) */}
      <circle cx="26.5" cy="26.5" r="2.6" fill="#00B517" />
      <rect x="21" y="25.2" width="3" height="2.6" rx="1.3" fill="#FFD000" />
    </svg>
  );
}

export function FolioWordmark({
  showMark = true,
  size = "md",
  className,
}: {
  showMark?: boolean;
  size?: "sm" | "md" | "lg";
  className?: string;
}) {
  const markSize = size === "lg" ? 36 : size === "sm" ? 24 : 28;
  const textSize =
    size === "lg"
      ? "text-2xl"
      : size === "sm"
        ? "text-base"
        : "text-xl";

  return (
    <span className={cn("inline-flex items-center gap-2 select-none", className)}>
      {showMark && <FolioMark size={markSize} />}
      <span
        className={cn(
          "font-heading font-bold tracking-tight leading-none",
          textSize,
        )}
      >
        <span className="text-foreground">Fólio</span>
        <span className="text-[#1450F5] dark:text-[#3B82F6]">ENEM</span>
      </span>
    </span>
  );
}
