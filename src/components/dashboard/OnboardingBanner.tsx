"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowRight, Compass, X } from "lucide-react";
import { skipOnboarding } from "@/app/actions/onboarding";
import { Button, buttonVariants } from "@/components/ui/button";

export function OnboardingBanner() {
  const [dismissed, setDismissed] = useState(false);
  const [loading, setLoading] = useState(false);

  if (dismissed) return null;

  const handleDismiss = async () => {
    setLoading(true);
    try {
      await skipOnboarding();
      setDismissed(true);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="border border-primary/40 bg-card rounded-lg p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
      <div className="flex items-start gap-3">
        <span className="w-8 h-8 rounded-md bg-primary/15 border border-primary/30 flex items-center justify-center shrink-0 mt-0.5">
          <Compass className="w-4 h-4 text-primary" />
        </span>
        <div className="space-y-1">
          <p className="text-sm font-medium text-foreground">
            Personalize seu Radar de Prioridades em 2 minutos
          </p>
          <p className="text-xs text-muted-foreground leading-relaxed">
            Informe se você já fez o ENEM (cole seu boletim sem IA), defina suas metas por área
            ou faça o Mini-Simulado Diagnóstico de 16 questões.
          </p>
        </div>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        <Link href="/onboarding" className={buttonVariants({ size: "sm" })}>
          Configurar agora
          <ArrowRight className="w-3.5 h-3.5 ml-1.5" />
        </Link>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          disabled={loading}
          onClick={handleDismiss}
          className="text-muted-foreground hover:text-foreground"
        >
          <X className="w-3.5 h-3.5 mr-1" />
          Dispensar
        </Button>
      </div>
    </div>
  );
}
