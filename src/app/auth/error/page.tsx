import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";

export default function AuthErrorPage() {
  return (
    <main className="min-h-screen flex items-center justify-center px-6 bg-background text-foreground">
      <div className="max-w-md w-full border border-border bg-card p-8 rounded-lg space-y-4">
        <p className="font-mono text-xs uppercase tracking-widest text-muted-foreground">
          Autenticação Google
        </p>
        <h1 className="font-serif text-2xl font-medium">
          Não foi possível concluir o acesso
        </h1>
        <p className="text-sm text-muted-foreground leading-relaxed">
          Ocorreu uma falha ao validar a sessão com sua conta Google. Verifique se
          o provedor Google OAuth está ativo no projeto Supabase e tente novamente.
        </p>
        <div className="pt-2">
          <Link href="/" className={buttonVariants()}>
            Voltar para o início
          </Link>
        </div>
      </div>
    </main>
  );
}
