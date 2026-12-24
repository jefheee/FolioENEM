"use client";

import {
  BookOpen,
  FileText,
  Home,
  PenTool,
  User,
} from "lucide-react";
import { useWorkspace } from "@/lib/store/workspace-store";
import type { WorkspaceSection } from "@/lib/workspace/types";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { FolioMark } from "@/components/shared/FolioLogo";
import { cn } from "@/lib/utils";

const RAIL_ITEMS: Array<{
  section: WorkspaceSection;
  label: string;
  icon: typeof Home;
}> = [
  { section: "home", label: "Início", icon: Home },
  { section: "practice", label: "Praticar", icon: BookOpen },
  { section: "simulados", label: "Simulado", icon: FileText },
  { section: "essay", label: "Redação", icon: PenTool },
];

export function IconRail() {
  const { data, activeSection, navigate, focusMode } = useWorkspace();

  if (focusMode) {
    return null;
  }

  return (
    <>
      {/* Desktop Left Icon Rail (60px) */}
      <aside
        aria-label="Navegação principal"
        className="hidden md:flex w-[60px] shrink-0 h-dvh flex-col items-center justify-between py-3.5 border-r border-border bg-card/70 select-none z-30"
      >
        <div className="flex flex-col items-center gap-4">
          <Tooltip>
            <TooltipTrigger
              render={
                <button
                  type="button"
                  onClick={() => navigate("home")}
                  aria-label="FólioENEM — Início"
                  className="size-9 rounded-xl flex items-center justify-center hover:opacity-90 transition-opacity cursor-pointer"
                />
              }
            >
              <FolioMark size={28} />
            </TooltipTrigger>
            <TooltipContent side="right">FólioENEM</TooltipContent>
          </Tooltip>

          <nav className="flex flex-col items-center gap-1.5 pt-2">
            {RAIL_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = activeSection === item.section;
              return (
                <Tooltip key={item.section}>
                  <TooltipTrigger
                    render={
                      <button
                        type="button"
                        onClick={() => navigate(item.section)}
                        aria-label={item.label}
                        className={cn(
                          "size-10 rounded-xl flex items-center justify-center transition-colors cursor-pointer",
                          active
                            ? "bg-primary text-primary-foreground"
                            : "text-muted-foreground hover:text-foreground hover:bg-secondary",
                        )}
                      />
                    }
                  >
                    <Icon className="w-[18px] h-[18px]" />
                  </TooltipTrigger>
                  <TooltipContent side="right">{item.label}</TooltipContent>
                </Tooltip>
              );
            })}
          </nav>
        </div>

        {/* Footer: Circular Avatar only */}
        <Tooltip>
          <TooltipTrigger
            render={
              <button
                type="button"
                onClick={() => navigate("account", "profile")}
                aria-label="Conta & Estratégia"
                className={cn(
                  "size-10 rounded-full p-0.5 transition-all cursor-pointer border-2",
                  activeSection === "account"
                    ? "border-primary"
                    : "border-transparent hover:border-border",
                )}
              />
            }
          >
            {data.user.avatarUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={data.user.avatarUrl}
                alt={data.user.name}
                className="w-full h-full rounded-full object-cover"
              />
            ) : (
              <span className="w-full h-full rounded-full bg-secondary flex items-center justify-center text-foreground">
                <User className="w-4 h-4" />
              </span>
            )}
          </TooltipTrigger>
          <TooltipContent side="right">Conta &amp; Estratégia</TooltipContent>
        </Tooltip>
      </aside>

      {/* Mobile Bottom Icon Bar */}
      <nav
        aria-label="Navegação móvel"
        className="md:hidden fixed bottom-0 inset-x-0 h-14 border-t border-border bg-card/95 backdrop-blur-md flex items-center justify-around px-2 z-40"
      >
        {RAIL_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = activeSection === item.section;
          return (
            <button
              key={item.section}
              type="button"
              onClick={() => navigate(item.section)}
              aria-label={item.label}
              className={cn(
                "size-10 rounded-xl flex items-center justify-center transition-colors",
                active
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              <Icon className="w-5 h-5" />
            </button>
          );
        })}

        <button
          type="button"
          onClick={() => navigate("account", "profile")}
          aria-label="Conta & Estratégia"
          className={cn(
            "size-9 rounded-full p-0.5 border-2 transition-colors",
            activeSection === "account" ? "border-primary" : "border-transparent",
          )}
        >
          {data.user.avatarUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={data.user.avatarUrl}
              alt={data.user.name}
              className="w-full h-full rounded-full object-cover"
            />
          ) : (
            <span className="w-full h-full rounded-full bg-secondary flex items-center justify-center text-foreground">
              <User className="w-4 h-4" />
            </span>
          )}
        </button>
      </nav>
    </>
  );
}
