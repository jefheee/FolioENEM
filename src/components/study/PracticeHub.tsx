"use client";

import { BookOpen, FunctionSquare, Maximize2, Minimize2, Repeat } from "lucide-react";
import { useWorkspace } from "@/lib/store/workspace-store";
import type { PracticeSubTab } from "@/lib/workspace/types";
import { StudyWorkspace } from "@/components/study/StudyWorkspace";
import { ReviewWorkspace } from "@/components/review/ReviewWorkspace";
import { FormulasCatalog } from "@/components/formulas/FormulasCatalog";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const TABS: Array<{
  id: PracticeSubTab;
  label: string;
  icon: typeof BookOpen;
}> = [
  { id: "questions", label: "Questões", icon: BookOpen },
  { id: "review", label: "Revisão", icon: Repeat },
  { id: "formulas", label: "Fórmulas", icon: FunctionSquare },
];

export function PracticeHub() {
  const { data, practiceTab, navigate, focusMode, setFocusMode } = useWorkspace();

  return (
    <div className="h-full w-full flex flex-col overflow-hidden bg-background">
      {/* Compact top bar */}
      <header className="shrink-0 h-12 px-4 sm:px-6 border-b border-border bg-card/60 flex items-center justify-between gap-3">
        <nav
          aria-label="Sub-abas de Prática"
          className="inline-flex items-center gap-1 rounded-lg bg-muted/70 p-1"
        >
          {TABS.map((tab) => {
            const Icon = tab.icon;
            const active = practiceTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => navigate("practice", tab.id)}
                className={cn(
                  "inline-flex items-center gap-1.5 h-7 px-3 rounded-md text-xs font-medium transition-colors cursor-pointer",
                  active
                    ? "bg-background text-foreground shadow-xs"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{tab.label}</span>
                {tab.id === "review" && data.dashboard.dueCount > 0 && (
                  <span
                    className={cn(
                      "ml-0.5 font-mono text-[10px] px-1.5 py-0.2 rounded-full",
                      active
                        ? "bg-primary/15 text-primary font-semibold"
                        : "bg-secondary text-secondary-foreground",
                    )}
                  >
                    {data.dashboard.dueCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <Button
          type="button"
          variant={focusMode ? "secondary" : "ghost"}
          size="sm"
          onClick={() => setFocusMode(!focusMode)}
          className="text-xs text-muted-foreground hover:text-foreground"
          title={focusMode ? "Sair do Modo Foco" : "Ativar Modo Foco"}
        >
          {focusMode ? (
            <>
              <Minimize2 className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Sair do Foco</span>
            </>
          ) : (
            <>
              <Maximize2 className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Modo Foco</span>
            </>
          )}
        </Button>
      </header>

      {/* Locked 100dvh content area */}
      <div className="flex-1 min-h-0 overflow-hidden">
        {practiceTab === "questions" && (
          <StudyWorkspace
            questions={data.practice.initialQuestions}
            availableTopics={data.practice.availableTopics}
            answeredIds={data.practice.answeredIds}
            wrongIds={data.practice.wrongIds}
            guessedIds={data.practice.guessedIds}
            favoriteIds={data.practice.favoriteIds}
            cachedExplanationIds={data.practice.cachedExplanationIds}
            aiEnabled={data.aiEnabled}
          />
        )}

        {practiceTab === "review" && (
          <ReviewWorkspace
            dueItems={data.practice.dueItems}
            errorEntries={data.practice.errorEntries}
            sampleFlashcards={data.practice.sampleFlashcards}
          />
        )}

        {practiceTab === "formulas" && (
          <FormulasCatalog formulas={data.practice.formulas} />
        )}
      </div>
    </div>
  );
}
