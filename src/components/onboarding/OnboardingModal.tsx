"use client";

import { useWorkspace } from "@/lib/store/workspace-store";
import { OnboardingFlow } from "@/components/onboarding/OnboardingFlow";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

export function OnboardingModal() {
  const { onboardingOpen, setOnboardingOpen } = useWorkspace();

  return (
    <Dialog open={onboardingOpen} onOpenChange={setOnboardingOpen}>
      <DialogContent
        showCloseButton={true}
        className="sm:max-w-2xl max-h-[90dvh] overflow-y-auto p-6"
      >
        <DialogHeader>
          <DialogTitle className="font-heading text-xl">
            Diagnóstico Inteligente FólioENEM
          </DialogTitle>
          <DialogDescription>
            Calibre seu plano de estudos, pesos do curso-alvo e metas do ENEM em
            menos de 2 minutos.
          </DialogDescription>
        </DialogHeader>

        <OnboardingFlow onComplete={() => setOnboardingOpen(false)} />
      </DialogContent>
    </Dialog>
  );
}
