"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  BookOpen,
  Compass,
  ExternalLink,
  FileText,
  FunctionSquare,
  Globe,
  History,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  PenTool,
  Repeat,
  Sun,
  User,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useFolioTheme } from "@/components/shared/ThemeProvider";
import { PomodoroWidget } from "@/components/shared/PomodoroWidget";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { cn } from "@/lib/utils";

const NAV_ITEMS = [
  { href: "/dashboard", label: "Painel", icon: LayoutDashboard },
  { href: "/estudar", label: "Estudar", icon: BookOpen },
  { href: "/simulados", label: "Simulados", icon: FileText },
  { href: "/redacao", label: "Redação", icon: PenTool },
  { href: "/revisao", label: "Revisão", icon: Repeat },
  { href: "/formulas", label: "Fórmulas", icon: FunctionSquare },
  { href: "/historico", label: "Histórico", icon: History },
];

const INEP_LINKS = [
  {
    label: "Página do Participante",
    description: "Boletim, Vista Pedagógica e inscrição",
    href: "https://enem.inep.gov.br/participante/#!/",
  },
  {
    label: "Provas e Gabaritos",
    description: "Cadernos oficiais anteriores",
    href: "https://www.gov.br/inep/pt-br/areas-de-atuacao/avaliacao-e-exames-educacionais/enem/provas-e-gabaritos",
  },
  {
    label: "Cartilha da Redação",
    description: "Critérios oficiais das 5 competências",
    href: "https://www.gov.br/inep/pt-br/areas-de-atuacao/avaliacao-e-exames-educacionais/enem",
  },
  {
    label: "Editais e Cronograma",
    description: "Datas, regras e documentos oficiais",
    href: "https://www.gov.br/inep/pt-br/areas-de-atuacao/avaliacao-e-exames-educacionais/enem",
  },
  {
    label: "Use sua Nota — SISU/ProUni/FIES",
    description: "Programas de acesso ao ensino superior",
    href: "https://www.gov.br/inep/pt-br/areas-de-atuacao/avaliacao-e-exames-educacionais/enem",
  },
];

interface AppShellProps {
  children: React.ReactNode;
  userName?: string | null;
  userAvatar?: string | null;
}

export function AppShell({ children, userName, userAvatar }: AppShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const { theme, toggleTheme } = useFolioTheme();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const handleSignOut = async () => {
    const supabase = createClient();
    await supabase.auth.signOut();
    router.push("/");
    router.refresh();
  };

  return (
    <div className="min-h-screen flex flex-col bg-background text-foreground overflow-x-clip">
      <header className="sticky top-0 z-40 border-b border-border bg-background/95 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 h-14 flex items-center justify-between gap-2 sm:gap-4">
          <div className="flex items-center gap-3 xl:gap-5 min-w-0">
            <Sheet open={mobileMenuOpen} onOpenChange={setMobileMenuOpen}>
              <SheetTrigger
                render={
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    className="lg:hidden shrink-0"
                    aria-label="Abrir menu de navegação"
                  />
                }
              >
                <Menu className="w-4 h-4" />
              </SheetTrigger>
              <SheetContent side="left" className="bg-card border-border w-72 p-0">
                <SheetHeader className="border-b border-border px-5 py-4">
                  <SheetTitle className="font-serif text-xl font-medium text-left">
                    Fólio
                  </SheetTitle>
                </SheetHeader>
                <div className="flex flex-col justify-between flex-1 overflow-y-auto p-3 space-y-6">
                  <div className="space-y-1">
                    <p className="px-2.5 pb-1 font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
                      Navegação
                    </p>
                    {NAV_ITEMS.map((item) => {
                      const Icon = item.icon;
                      const active =
                        pathname === item.href ||
                        pathname.startsWith(`${item.href}/`);
                      return (
                        <Link
                          key={item.href}
                          href={item.href}
                          onClick={() => setMobileMenuOpen(false)}
                          className={cn(
                            "flex items-center gap-2.5 px-3 py-2 rounded-md text-sm font-medium transition-colors",
                            active
                              ? "bg-secondary text-foreground border border-border"
                              : "text-muted-foreground hover:text-foreground hover:bg-secondary/60",
                          )}
                        >
                          <Icon className="w-4 h-4 shrink-0" />
                          {item.label}
                        </Link>
                      );
                    })}
                  </div>

                  <div className="space-y-1 border-t border-border pt-4">
                    <p className="px-2.5 pb-1 font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
                      Portal INEP (Oficial)
                    </p>
                    {INEP_LINKS.map((link) => (
                      <a
                        key={link.label}
                        href={link.href}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center justify-between gap-2 px-3 py-2 rounded-md text-xs text-muted-foreground hover:text-foreground hover:bg-secondary/60 transition-colors"
                      >
                        <span className="truncate">{link.label}</span>
                        <ExternalLink className="w-3.5 h-3.5 shrink-0 opacity-70" />
                      </a>
                    ))}
                  </div>
                </div>
              </SheetContent>
            </Sheet>

            <Link
              href="/dashboard"
              className="font-serif text-xl tracking-tight font-medium flex items-center gap-2 shrink-0"
            >
              <span>Fólio</span>
            </Link>

            <nav className="hidden lg:flex items-center gap-0.5 xl:gap-1">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active =
                  pathname === item.href || pathname.startsWith(`${item.href}/`);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={cn(
                      "inline-flex items-center gap-1.5 px-2.5 xl:px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap",
                      active
                        ? "bg-secondary text-foreground border border-border"
                        : "text-muted-foreground hover:text-foreground hover:bg-secondary/50",
                    )}
                  >
                    <Icon className="w-3.5 h-3.5 shrink-0" />
                    {item.label}
                  </Link>
                );
              })}
            </nav>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <div className="hidden xl:block">
              <PomodoroWidget />
            </div>

            <DropdownMenu>
              <DropdownMenuTrigger
                render={
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-8 text-xs gap-1.5 px-2 sm:px-2.5"
                    title="Atalhos oficiais do Portal INEP"
                  />
                }
              >
                <Globe className="w-3.5 h-3.5 shrink-0" />
                <span className="hidden sm:inline">Portal INEP</span>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-72">
                <DropdownMenuLabel className="font-mono text-[10px] uppercase tracking-wider">
                  Atalhos Oficiais · INEP / ENEM
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                {INEP_LINKS.map((link) => (
                  <DropdownMenuItem
                    key={link.label}
                    render={
                      <a
                        href={link.href}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="cursor-pointer flex items-start justify-between gap-2 py-2"
                      />
                    }
                  >
                    <div className="space-y-0.5 min-w-0">
                      <div className="text-xs font-medium text-foreground leading-tight">
                        {link.label}
                      </div>
                      <div className="text-[11px] text-muted-foreground leading-tight">
                        {link.description}
                      </div>
                    </div>
                    <ExternalLink className="w-3.5 h-3.5 shrink-0 text-muted-foreground mt-0.5" />
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>

            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={toggleTheme}
              className="h-8 text-xs gap-1.5 px-2 sm:px-2.5"
              title="Alternar entre Blackout Studio e Modo Papel Oficial"
            >
              {theme === "dark" ? (
                <>
                  <Sun className="w-3.5 h-3.5 shrink-0" />
                  <span className="hidden md:inline">Modo Papel</span>
                </>
              ) : (
                <>
                  <Moon className="w-3.5 h-3.5 shrink-0" />
                  <span className="hidden md:inline">Blackout</span>
                </>
              )}
            </Button>

            <DropdownMenu>
              <DropdownMenuTrigger
                render={<Button variant="ghost" size="sm" className="h-8 gap-2 px-1.5 sm:px-2" />}
              >
                {userAvatar ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={userAvatar}
                    alt={userName ?? "Perfil"}
                    className="w-6 h-6 rounded-full object-cover border border-border"
                  />
                ) : (
                  <span className="w-6 h-6 rounded-full bg-secondary flex items-center justify-center border border-border">
                    <User className="w-3.5 h-3.5" />
                  </span>
                )}
                <span className="hidden sm:inline text-xs max-w-[100px] truncate">
                  {userName ?? "Conta"}
                </span>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-52">
                <DropdownMenuItem render={<Link href="/perfil" className="cursor-pointer" />}>
                  <User className="w-3.5 h-3.5 mr-2" />
                  Perfil e Metas
                </DropdownMenuItem>
                <DropdownMenuItem render={<Link href="/historico" className="cursor-pointer" />}>
                  <History className="w-3.5 h-3.5 mr-2" />
                  Histórico ENEM
                </DropdownMenuItem>
                <DropdownMenuItem render={<Link href="/onboarding" className="cursor-pointer" />}>
                  <Compass className="w-3.5 h-3.5 mr-2" />
                  Configurar Diagnóstico
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  onClick={handleSignOut}
                  variant="destructive"
                  className="cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5 mr-2" />
                  Sair
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>

        {/* Mobile horizontal quick-navigation strip */}
        <nav
          aria-label="Navegação rápida"
          className="lg:hidden border-t border-border px-3 py-1.5 flex items-center gap-1 overflow-x-auto"
        >
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active =
              pathname === item.href || pathname.startsWith(`${item.href}/`);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "inline-flex items-center gap-1.5 px-2.5 py-1 rounded text-xs whitespace-nowrap shrink-0 transition-colors",
                  active
                    ? "bg-secondary text-foreground border border-border font-medium"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                <Icon className="w-3 h-3 shrink-0" />
                {item.label}
              </Link>
            );
          })}
        </nav>
      </header>

      <main className="flex-1 min-w-0">{children}</main>
    </div>
  );
}
