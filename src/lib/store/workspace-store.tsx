"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { usePathname, useSearchParams } from "next/navigation";
import type { SavedEssayRow } from "@/components/essay/EssayStudio";
import type { HistoryRecordView } from "@/components/history/HistoryCharts";
import type { ReviewItem } from "@/components/review/ReviewWorkspace";
import type {
  AccountSubTab,
  PracticeSubTab,
  SimuladosSubTab,
  WorkspaceBootstrapData,
  WorkspaceProfile,
  WorkspaceSection,
  WorkspaceUserAnswerSummary,
  WritingProfile,
} from "@/lib/workspace/types";

interface RouteResolution {
  section: WorkspaceSection;
  practiceTab?: PracticeSubTab;
  simuladosTab?: SimuladosSubTab;
  accountTab?: AccountSubTab;
  openOnboarding?: boolean;
}

function resolveRoute(pathname: string, searchParams?: URLSearchParams | null): RouteResolution {
  if (pathname.startsWith("/estudar")) {
    return { section: "practice", practiceTab: "questions" };
  }
  if (pathname.startsWith("/revisao")) {
    return { section: "practice", practiceTab: "review" };
  }
  if (pathname.startsWith("/formulas")) {
    return { section: "practice", practiceTab: "formulas" };
  }
  if (pathname.startsWith("/simulados")) {
    const tab = searchParams?.get("tab");
    if (tab === "official" || tab === "history") {
      return { section: "simulados", simuladosTab: tab };
    }
    return { section: "simulados", simuladosTab: "custom" };
  }
  if (pathname.startsWith("/redacao")) {
    return { section: "essay" };
  }
  if (pathname.startsWith("/historico")) {
    return { section: "account", accountTab: "history" };
  }
  if (pathname.startsWith("/ingresso")) {
    return { section: "account", accountTab: "admission" };
  }
  if (pathname.startsWith("/guia")) {
    return { section: "account", accountTab: "guide" };
  }
  if (pathname.startsWith("/perfil")) {
    const tab = searchParams?.get("tab");
    if (
      tab === "history" ||
      tab === "admission" ||
      tab === "guide" ||
      tab === "preferences"
    ) {
      return { section: "account", accountTab: tab };
    }
    return { section: "account", accountTab: "profile" };
  }
  if (pathname.startsWith("/onboarding")) {
    return { section: "home", openOnboarding: true };
  }
  return { section: "home" };
}

function buildPathForNavigation(
  section: WorkspaceSection,
  subTab?: PracticeSubTab | SimuladosSubTab | AccountSubTab,
): string {
  switch (section) {
    case "home":
      return "/dashboard";
    case "practice":
      if (subTab === "review") return "/revisao";
      if (subTab === "formulas") return "/formulas";
      return "/estudar";
    case "simulados":
      return "/simulados";
    case "essay":
      return "/redacao";
    case "account":
      if (subTab === "history") return "/historico";
      if (subTab === "admission") return "/ingresso";
      if (subTab === "guide") return "/guia";
      if (subTab === "preferences") return "/perfil?tab=preferences";
      return "/perfil";
  }
}

interface WorkspaceContextValue {
  data: WorkspaceBootstrapData;
  activeSection: WorkspaceSection;
  practiceTab: PracticeSubTab;
  simuladosTab: SimuladosSubTab;
  accountTab: AccountSubTab;
  focusMode: boolean;
  setFocusMode: (v: boolean) => void;
  onboardingOpen: boolean;
  setOnboardingOpen: (v: boolean) => void;
  isRefreshing: boolean;
  navigate: (
    section: WorkspaceSection,
    subTab?: PracticeSubTab | SimuladosSubTab | AccountSubTab,
  ) => void;
  refreshBootstrap: () => Promise<void>;
  patchProfile: (patch: Partial<WorkspaceProfile>) => void;
  patchWritingProfile: (wp: WritingProfile | null) => void;
  patchHistory: (rows: HistoryRecordView[]) => void;
  patchEssays: (rows: SavedEssayRow[]) => void;
  recordAnswerLocal: (summary: WorkspaceUserAnswerSummary) => void;
  removeReviewItemLocal: (reviewId: string) => void;
  addReviewItemsLocal: (items: ReviewItem[], flashcardIds?: string[]) => void;
}

const WorkspaceContext = createContext<WorkspaceContextValue | null>(null);

export function WorkspaceProvider({
  initialData,
  children,
}: {
  initialData: WorkspaceBootstrapData;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const initialResolved = resolveRoute(pathname, searchParams);

  const [data, setData] = useState<WorkspaceBootstrapData>(initialData);
  const [activeSection, setActiveSection] = useState<WorkspaceSection>(
    initialResolved.section,
  );
  const [practiceTab, setPracticeTab] = useState<PracticeSubTab>(
    initialResolved.practiceTab ?? "questions",
  );
  const [simuladosTab, setSimuladosTab] = useState<SimuladosSubTab>(
    initialResolved.simuladosTab ?? "custom",
  );
  const [accountTab, setAccountTab] = useState<AccountSubTab>(
    initialResolved.accountTab ?? "profile",
  );
  const [focusMode, setFocusMode] = useState(false);
  const [onboardingOpen, setOnboardingOpen] = useState<boolean>(
    Boolean(initialResolved.openOnboarding || !initialData.profile.onboarding_completed),
  );
  const [isRefreshing, setIsRefreshing] = useState(false);

  // Sync with browser back/forward buttons
  useEffect(() => {
    const handlePopState = () => {
      const sp = new URLSearchParams(window.location.search);
      const res = resolveRoute(window.location.pathname, sp);
      setActiveSection(res.section);
      if (res.practiceTab) setPracticeTab(res.practiceTab);
      if (res.simuladosTab) setSimuladosTab(res.simuladosTab);
      if (res.accountTab) setAccountTab(res.accountTab);
      if (res.openOnboarding) setOnboardingOpen(true);
      setFocusMode(false);
    };

    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, []);

  // Sync if Next.js Link navigates to a new pathname/searchParams without calling setState in an effect
  const routeKey = `${pathname}?${searchParams?.toString() ?? ""}`;
  const [prevRouteKey, setPrevRouteKey] = useState(routeKey);
  if (routeKey !== prevRouteKey) {
    setPrevRouteKey(routeKey);
    if (!(pathname.startsWith("/simulados/") && pathname !== "/simulados")) {
      const res = resolveRoute(pathname, searchParams);
      setActiveSection(res.section);
      if (res.practiceTab) setPracticeTab(res.practiceTab);
      if (res.simuladosTab) setSimuladosTab(res.simuladosTab);
      if (res.accountTab) setAccountTab(res.accountTab);
      if (res.openOnboarding) setOnboardingOpen(true);
    }
  }

  const navigate = useCallback(
    (
      section: WorkspaceSection,
      subTab?: PracticeSubTab | SimuladosSubTab | AccountSubTab,
    ) => {
      setActiveSection(section);
      if (section === "practice" && subTab) {
        setPracticeTab(subTab as PracticeSubTab);
      } else if (section === "simulados" && subTab) {
        setSimuladosTab(subTab as SimuladosSubTab);
      } else if (section === "account" && subTab) {
        setAccountTab(subTab as AccountSubTab);
      }
      if (section !== "practice") {
        setFocusMode(false);
      }

      const targetPath = buildPathForNavigation(section, subTab);
      if (typeof window !== "undefined") {
        const current = window.location.pathname + window.location.search;
        if (current !== targetPath) {
          window.history.pushState({ folioSpa: true }, "", targetPath);
        }
      }
    },
    [],
  );

  const refreshBootstrap = useCallback(async () => {
    setIsRefreshing(true);
    try {
      const res = await fetch("/api/workspace/bootstrap", { cache: "no-store" });
      if (res.ok) {
        const fresh = (await res.json()) as WorkspaceBootstrapData;
        setData(fresh);
      }
    } finally {
      setIsRefreshing(false);
    }
  }, []);

  const patchProfile = useCallback((patch: Partial<WorkspaceProfile>) => {
    setData((prev) => ({
      ...prev,
      profile: { ...prev.profile, ...patch },
      user: {
        ...prev.user,
        name: patch.full_name ?? prev.user.name,
      },
    }));
  }, []);

  const patchWritingProfile = useCallback((wp: WritingProfile | null) => {
    setData((prev) => ({
      ...prev,
      profile: { ...prev.profile, writing_profile_json: wp },
    }));
  }, []);

  const patchHistory = useCallback((rows: HistoryRecordView[]) => {
    setData((prev) => ({
      ...prev,
      account: { ...prev.account, examHistory: rows },
    }));
  }, []);

  const patchEssays = useCallback((rows: SavedEssayRow[]) => {
    setData((prev) => ({
      ...prev,
      essay: { ...prev.essay, savedEssays: rows },
    }));
  }, []);

  const recordAnswerLocal = useCallback((summary: WorkspaceUserAnswerSummary) => {
    setData((prev) => {
      const answeredIds = prev.practice.answeredIds.includes(summary.question_id)
        ? prev.practice.answeredIds
        : [...prev.practice.answeredIds, summary.question_id];

      const wrongIds =
        !summary.is_correct && !prev.practice.wrongIds.includes(summary.question_id)
          ? [...prev.practice.wrongIds, summary.question_id]
          : prev.practice.wrongIds;

      const guessedIds =
        summary.confidence_level !== "certeza" &&
        !prev.practice.guessedIds.includes(summary.question_id)
          ? [...prev.practice.guessedIds, summary.question_id]
          : prev.practice.guessedIds;

      return {
        ...prev,
        dashboard: {
          ...prev.dashboard,
          answers: [summary, ...prev.dashboard.answers],
          dueCount:
            !summary.is_correct || summary.confidence_level !== "certeza"
              ? prev.dashboard.dueCount + 1
              : prev.dashboard.dueCount,
        },
        practice: {
          ...prev.practice,
          answeredIds,
          wrongIds,
          guessedIds,
        },
      };
    });
  }, []);

  const removeReviewItemLocal = useCallback((reviewId: string) => {
    setData((prev) => {
      const nextDue = prev.practice.dueItems.filter((item) => item.id !== reviewId);
      return {
        ...prev,
        dashboard: {
          ...prev.dashboard,
          dueCount: Math.max(0, prev.dashboard.dueCount - 1),
        },
        practice: {
          ...prev.practice,
          dueItems: nextDue,
        },
      };
    });
  }, []);

  const addReviewItemsLocal = useCallback(
    (items: ReviewItem[], flashcardIds: string[] = []) => {
      setData((prev) => {
        const existingIds = new Set(prev.practice.dueItems.map((i) => i.id));
        const newItems = items.filter((i) => !existingIds.has(i.id));
        const nextDue = [...newItems, ...prev.practice.dueItems];
        const queuedSet = new Set(prev.practice.queuedFlashcardIds);
        for (const fid of flashcardIds) queuedSet.add(fid);
        for (const item of items) {
          if (item.flashcard?.id) queuedSet.add(item.flashcard.id);
        }
        return {
          ...prev,
          dashboard: {
            ...prev.dashboard,
            dueCount: prev.dashboard.dueCount + newItems.length,
          },
          practice: {
            ...prev.practice,
            dueItems: nextDue,
            queuedFlashcardIds: Array.from(queuedSet),
          },
        };
      });
    },
    [],
  );

  const value = useMemo<WorkspaceContextValue>(
    () => ({
      data,
      activeSection,
      practiceTab,
      simuladosTab,
      accountTab,
      focusMode,
      setFocusMode,
      onboardingOpen,
      setOnboardingOpen,
      isRefreshing,
      navigate,
      refreshBootstrap,
      patchProfile,
      patchWritingProfile,
      patchHistory,
      patchEssays,
      recordAnswerLocal,
      removeReviewItemLocal,
      addReviewItemsLocal,
    }),
    [
      data,
      activeSection,
      practiceTab,
      simuladosTab,
      accountTab,
      focusMode,
      onboardingOpen,
      isRefreshing,
      navigate,
      refreshBootstrap,
      patchProfile,
      patchWritingProfile,
      patchHistory,
      patchEssays,
      recordAnswerLocal,
      removeReviewItemLocal,
      addReviewItemsLocal,
    ],
  );

  return (
    <WorkspaceContext.Provider value={value}>{children}</WorkspaceContext.Provider>
  );
}

export function useWorkspace(): WorkspaceContextValue {
  const ctx = useContext(WorkspaceContext);
  if (!ctx) {
    throw new Error("useWorkspace must be used inside WorkspaceProvider");
  }
  return ctx;
}
