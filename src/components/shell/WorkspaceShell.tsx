"use client";

import { usePathname } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { useWorkspace } from "@/lib/store/workspace-store";
import { IconRail } from "@/components/shell/IconRail";
import { DashboardHub } from "@/components/dashboard/DashboardHub";
import { PracticeHub } from "@/components/study/PracticeHub";
import { SimuladosHub } from "@/components/simulation/SimuladosHub";
import { EssayStudio } from "@/components/essay/EssayStudio";
import { AccountHub } from "@/components/profile/AccountHub";
import { OnboardingModal } from "@/components/onboarding/OnboardingModal";

export function WorkspaceShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { data, activeSection, focusMode, onboardingOpen } = useWorkspace();

  const isBookletFullScreen =
    pathname.startsWith("/simulados/") && pathname !== "/simulados";

  if (isBookletFullScreen) {
    return (
      <div className="h-dvh w-full overflow-hidden bg-background text-foreground">
        {children}
      </div>
    );
  }

  return (
    <div className="h-dvh w-full overflow-hidden flex flex-col md:flex-row bg-background text-foreground">
      <IconRail />

      <main
        className={
          focusMode
            ? "flex-1 min-w-0 h-dvh overflow-hidden relative"
            : "flex-1 min-w-0 h-[calc(100dvh-3.5rem)] md:h-dvh overflow-hidden relative"
        }
      >
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={activeSection}
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.14, ease: "easeOut" }}
            className="h-full w-full overflow-hidden"
          >
            {activeSection === "home" && <DashboardHub />}
            {activeSection === "practice" && <PracticeHub />}
            {activeSection === "simulados" && (
              <div className="h-full overflow-y-auto folio-scroll p-4 sm:p-6 max-w-7xl mx-auto">
                <SimuladosHub
                  exams={data.simulados.exams}
                  history={data.simulados.history}
                  defaultLanguage={data.profile.preferred_language}
                />
              </div>
            )}
            {activeSection === "essay" && (
              <div className="h-full overflow-hidden p-4 sm:p-6 max-w-7xl mx-auto">
                <EssayStudio
                  themes={data.essay.themes}
                  referenceEssays={data.essay.referenceEssays}
                  savedEssays={data.essay.savedEssays}
                  aiEnabled={data.aiEnabled}
                />
              </div>
            )}
            {activeSection === "account" && <AccountHub />}
          </motion.div>
        </AnimatePresence>
      </main>

      {onboardingOpen && <OnboardingModal />}
    </div>
  );
}
