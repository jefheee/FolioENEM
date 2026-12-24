import { AppShell } from "@/components/shared/AppShell";
import { requireUser } from "@/lib/supabase/require-user";

export default async function ProtectedAppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { user, profile } = await requireUser();

  const userName =
    profile?.full_name ??
    (user.user_metadata?.full_name as string | undefined) ??
    (user.user_metadata?.name as string | undefined) ??
    user.email ??
    "Estudante";

  const userAvatar =
    profile?.avatar_url ??
    (user.user_metadata?.avatar_url as string | undefined) ??
    (user.user_metadata?.picture as string | undefined) ??
    null;

  return (
    <AppShell userName={userName} userAvatar={userAvatar}>
      {children}
    </AppShell>
  );
}
