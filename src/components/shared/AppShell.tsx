"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  BookOpen,
  FileText,
  FunctionSquare,
  LayoutDashboard,
  LogOut,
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
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";

const NAV_ITEMS = [
  { href: "/dashboard", label: "Painel", icon: LayoutDashboard },
  { href: "/estudar", label: "Estudar", icon: BookOpen },
  { href: "/simulados", label: "Simulados", icon: FileText },
  { href: "/redacao", label: "Redação", icon: PenTool },
  { href: "/revisao", label: "Revisão", icon: Repeat },
  { href: "/formulas", label: "Fórmulas", icon: FunctionSquare },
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

  const handleSignOut = async () => {
    const supabase = createClient();
    await supabase.auth.signOut();
    router.push("/");
    router.refresh();
  };

  return (
    <div className="min-h-screen flex flex-col bg-background text-foreground">
      <header className="sticky top-0 z-40 border-b border-border bg-background/90 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-4">
          <div className="flex items-center gap-6">
            <Link
              href="/dashboard"
              className="font-serif text-xl tracking-tight font-medium flex items-center gap-2"
            >
              <span>Fólio</span>
              <span className="font-mono text-[10px] uppercase tracking-widest px-1.5 py-0.5 rounded border border-border text-muted-foreground">
                ENEM
              </span>
            </Link>

            <nav className="hidden lg:flex items-center gap-1">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active =
                  pathname === item.href || pathname.startsWith(`${item.href}/`);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={cn(
                      "inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors",
                      active
                        ? "bg-secondary text-foreground border border-border"
                        : "text-muted-foreground hover:text-foreground hover:bg-secondary/50",
                    )}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    {item.label}
                  </Link>
                );
              })}
            </nav>
          </div>

          <div className="flex items-center gap-2">
            <PomodoroWidget />

            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={toggleTheme}
              className="h-8 text-xs gap-1.5"
              title="Alternar entre Blackout Studio e Modo Papel Oficial"
            >
              {theme === "dark" ? (
                <>
                  <Sun className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Modo Papel</span>
                </>
              ) : (
                <>
                  <Moon className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Blackout</span>
                </>
              )}
            </Button>

            <DropdownMenu>
              <DropdownMenuTrigger
                render={<Button variant="ghost" size="sm" className="h-8 gap-2 px-2" />}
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
                  <span className="hidden sm:inline text-xs max-w-[120px] truncate">
                    {userName ?? "Conta"}
                  </span>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-48">
                <DropdownMenuItem render={<Link href="/perfil" className="cursor-pointer" />}>
                  <User className="w-3.5 h-3.5 mr-2" />
                  Perfil e Metas
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  onClick={handleSignOut}
                  className="text-destructive focus:text-destructive cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5 mr-2" />
                  Sair
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>

        {/* Mobile navigation */}
        <nav className="lg:hidden border-t border-border px-3 py-1.5 flex items-center gap-1 overflow-x-auto">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active =
              pathname === item.href || pathname.startsWith(`${item.href}/`);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "inline-flex items-center gap-1.5 px-2.5 py-1 rounded text-xs whitespace-nowrap",
                  active
                    ? "bg-secondary text-foreground border border-border"
                    : "text-muted-foreground",
                )}
              >
                <Icon className="w-3 h-3" />
                {item.label}
              </Link>
            );
          })}
        </nav>
      </header>

      <main className="flex-1">{children}</main>
    </div>
  );
}
