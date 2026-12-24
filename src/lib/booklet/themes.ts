export type BookletThemeKey =
  | "azul"
  | "amarelo"
  | "branco"
  | "rosa"
  | "verde"
  | "cinza";

export interface BookletThemeConfig {
  key: BookletThemeKey;
  label: string;
  cadernoNumber: number;
  codePrefix: string;
  defaultCoverPhrase: string;
  swatchHex: string;
  paper: {
    bannerBg: string;
    bannerText: string;
    bannerBorder: string;
    accentHex: string;
    accentText: string;
    softBg: string;
    watermarkText: string;
    areaBannerBg: string;
    areaBannerText: string;
    questionUnderline: string;
    phraseBorder: string;
  };
  blackout: {
    bannerBg: string;
    bannerText: string;
    bannerBorder: string;
    accentHex: string;
    accentText: string;
    softBg: string;
    watermarkText: string;
    areaBannerBg: string;
    areaBannerText: string;
    questionUnderline: string;
    phraseBorder: string;
  };
}

export const BOOKLET_COLORS_BY_DAY: Record<1 | 2, BookletThemeKey[]> = {
  1: ["azul", "amarelo", "branco", "rosa"],
  2: ["amarelo", "cinza", "azul", "verde"],
};

const DEFAULT_PHRASES: Record<BookletThemeKey, string> = {
  azul: "Maria é um dom, uma certa magia",
  amarelo: "A beleza mora no olhar de quem vê",
  branco: "Tudo vale a pena se a alma não é pequena",
  rosa: "Caminhando e cantando e seguindo a canção",
  verde: "O correr da vida embrulha tudo",
  cinza: "Viver é partir, voltar e repartir",
};

const BASE_THEMES: Record<
  BookletThemeKey,
  Omit<BookletThemeConfig, "cadernoNumber" | "codePrefix">
> = {
  azul: {
    key: "azul",
    label: "AZUL",
    defaultCoverPhrase: DEFAULT_PHRASES.azul,
    swatchHex: "#2B9ED8",
    paper: {
      bannerBg: "bg-[#2BA3DF]",
      bannerText: "text-[#0A1926]",
      bannerBorder: "border-[#1D87BE]",
      accentHex: "#1B8EC8",
      accentText: "text-[#1474A6]",
      softBg: "bg-[#E6F4FB]",
      watermarkText: "text-[#2BA3DF]/15",
      areaBannerBg: "bg-[#38AEE6]",
      areaBannerText: "text-[#081521]",
      questionUnderline: "border-[#2BA3DF]",
      phraseBorder: "border-[#2BA3DF]",
    },
    blackout: {
      bannerBg: "bg-[#123347]",
      bannerText: "text-[#D7F0FC]",
      bannerBorder: "border-[#24668C]",
      accentHex: "#4EB8EA",
      accentText: "text-[#6AC7F2]",
      softBg: "bg-[#0F2433]",
      watermarkText: "text-[#4EB8EA]/10",
      areaBannerBg: "bg-[#153D56]",
      areaBannerText: "text-[#E1F4FD]",
      questionUnderline: "border-[#4EB8EA]",
      phraseBorder: "border-[#2D7AA6]",
    },
  },
  amarelo: {
    key: "amarelo",
    label: "AMARELO",
    defaultCoverPhrase: DEFAULT_PHRASES.amarelo,
    swatchHex: "#EAB308",
    paper: {
      bannerBg: "bg-[#F4C430]",
      bannerText: "text-[#241B03]",
      bannerBorder: "border-[#D4A216]",
      accentHex: "#B8860B",
      accentText: "text-[#8A6304]",
      softBg: "bg-[#FEF7DC]",
      watermarkText: "text-[#EAB308]/15",
      areaBannerBg: "bg-[#F6CE4B]",
      areaBannerText: "text-[#241B03]",
      questionUnderline: "border-[#D4A216]",
      phraseBorder: "border-[#D4A216]",
    },
    blackout: {
      bannerBg: "bg-[#3B2E0B]",
      bannerText: "text-[#FDEEB8]",
      bannerBorder: "border-[#7A5E14]",
      accentHex: "#EAB308",
      accentText: "text-[#F5CC47]",
      softBg: "bg-[#261E08]",
      watermarkText: "text-[#EAB308]/10",
      areaBannerBg: "bg-[#46360D]",
      areaBannerText: "text-[#FEF2C7]",
      questionUnderline: "border-[#D4A216]",
      phraseBorder: "border-[#8A6A16]",
    },
  },
  branco: {
    key: "branco",
    label: "BRANCO",
    defaultCoverPhrase: DEFAULT_PHRASES.branco,
    swatchHex: "#E4E4E7",
    paper: {
      bannerBg: "bg-[#EAEAE6]",
      bannerText: "text-[#18181B]",
      bannerBorder: "border-[#BDBDB5]",
      accentHex: "#3F3F46",
      accentText: "text-[#27272A]",
      softBg: "bg-[#F5F5F2]",
      watermarkText: "text-[#71717A]/15",
      areaBannerBg: "bg-[#E4E4DF]",
      areaBannerText: "text-[#18181B]",
      questionUnderline: "border-[#52525B]",
      phraseBorder: "border-[#71717A]",
    },
    blackout: {
      bannerBg: "bg-[#242428]",
      bannerText: "text-[#F4F4F5]",
      bannerBorder: "border-[#4A4A52]",
      accentHex: "#D4D4D8",
      accentText: "text-[#E4E4E7]",
      softBg: "bg-[#1A1A1E]",
      watermarkText: "text-[#E4E4E7]/10",
      areaBannerBg: "bg-[#2A2A30]",
      areaBannerText: "text-[#F4F4F5]",
      questionUnderline: "border-[#A1A1AA]",
      phraseBorder: "border-[#52525B]",
    },
  },
  rosa: {
    key: "rosa",
    label: "ROSA",
    defaultCoverPhrase: DEFAULT_PHRASES.rosa,
    swatchHex: "#EC4899",
    paper: {
      bannerBg: "bg-[#F078AC]",
      bannerText: "text-[#2B0818]",
      bannerBorder: "border-[#D3558C]",
      accentHex: "#C23B78",
      accentText: "text-[#9E245B]",
      softBg: "bg-[#FCE9F2]",
      watermarkText: "text-[#EC4899]/15",
      areaBannerBg: "bg-[#F38CB9]",
      areaBannerText: "text-[#2B0818]",
      questionUnderline: "border-[#D3558C]",
      phraseBorder: "border-[#D3558C]",
    },
    blackout: {
      bannerBg: "bg-[#42152B]",
      bannerText: "text-[#FCD6E8]",
      bannerBorder: "border-[#8A2C5A]",
      accentHex: "#F472B6",
      accentText: "text-[#F9A8D4]",
      softBg: "bg-[#2A0E1C]",
      watermarkText: "text-[#F472B6]/10",
      areaBannerBg: "bg-[#4E1933]",
      areaBannerText: "text-[#FDE2EF]",
      questionUnderline: "border-[#EC4899]",
      phraseBorder: "border-[#9D3266]",
    },
  },
  verde: {
    key: "verde",
    label: "VERDE",
    defaultCoverPhrase: DEFAULT_PHRASES.verde,
    swatchHex: "#22C55E",
    paper: {
      bannerBg: "bg-[#5BC47C]",
      bannerText: "text-[#082411]",
      bannerBorder: "border-[#3FA660]",
      accentHex: "#258546",
      accentText: "text-[#196935]",
      softBg: "bg-[#E7F8EC]",
      watermarkText: "text-[#22C55E]/15",
      areaBannerBg: "bg-[#6FD08D]",
      areaBannerText: "text-[#082411]",
      questionUnderline: "border-[#3FA660]",
      phraseBorder: "border-[#3FA660]",
    },
    blackout: {
      bannerBg: "bg-[#123820]",
      bannerText: "text-[#D1FADF]",
      bannerBorder: "border-[#257342]",
      accentHex: "#4ADE80",
      accentText: "text-[#86EFAC]",
      softBg: "bg-[#0C2415]",
      watermarkText: "text-[#4ADE80]/10",
      areaBannerBg: "bg-[#164427]",
      areaBannerText: "text-[#DCFCE7]",
      questionUnderline: "border-[#4ADE80]",
      phraseBorder: "border-[#2A854C]",
    },
  },
  cinza: {
    key: "cinza",
    label: "CINZA",
    defaultCoverPhrase: DEFAULT_PHRASES.cinza,
    swatchHex: "#9CA3AF",
    paper: {
      bannerBg: "bg-[#B8BEC6]",
      bannerText: "text-[#111827]",
      bannerBorder: "border-[#9299A3]",
      accentHex: "#4B5563",
      accentText: "text-[#374151]",
      softBg: "bg-[#EFF1F4]",
      watermarkText: "text-[#6B7280]/15",
      areaBannerBg: "bg-[#C5CBD3]",
      areaBannerText: "text-[#111827]",
      questionUnderline: "border-[#6B7280]",
      phraseBorder: "border-[#6B7280]",
    },
    blackout: {
      bannerBg: "bg-[#272A30]",
      bannerText: "text-[#E5E7EB]",
      bannerBorder: "border-[#4B525E]",
      accentHex: "#9CA3AF",
      accentText: "text-[#D1D5DB]",
      softBg: "bg-[#1B1D22]",
      watermarkText: "text-[#9CA3AF]/10",
      areaBannerBg: "bg-[#30343C]",
      areaBannerText: "text-[#F3F4F6]",
      questionUnderline: "border-[#9CA3AF]",
      phraseBorder: "border-[#525866]",
    },
  },
};

const CADERNO_NUMBERS: Record<1 | 2, Partial<Record<BookletThemeKey, number>>> = {
  1: { azul: 1, amarelo: 2, branco: 3, rosa: 4 },
  2: { amarelo: 5, cinza: 6, azul: 7, verde: 8 },
};

const COLOR_CODES: Record<BookletThemeKey, string> = {
  azul: "AZ",
  amarelo: "AM",
  branco: "BR",
  rosa: "RO",
  verde: "VE",
  cinza: "CI",
};

export function normalizeBookletThemeKey(
  color?: string | null,
  day: 1 | 2 = 1,
): BookletThemeKey {
  const clean = (color ?? "").toLowerCase().trim() as BookletThemeKey;
  if (clean in BASE_THEMES) return clean;
  return day === 1 ? "azul" : "amarelo";
}

export function getBookletTheme(
  color?: string | null,
  day: 1 | 2 = 1,
): BookletThemeConfig {
  const key = normalizeBookletThemeKey(color, day);
  const base = BASE_THEMES[key];
  const cadernoNumber =
    CADERNO_NUMBERS[day][key] ?? (day === 1 ? 1 : 5);
  const dayStr = String(day).padStart(2, "0");
  const cadStr = String(cadernoNumber).padStart(2, "0");
  const codePrefix = `P${cadStr}${dayStr}75${COLOR_CODES[key]}RE`;

  return {
    ...base,
    cadernoNumber,
    codePrefix,
  };
}
