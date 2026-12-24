import { Suspense } from "react";
import { requireUser } from "@/lib/supabase/require-user";
import { getWorkspaceBootstrapData } from "@/lib/workspace/bootstrap";
import { WorkspaceProvider } from "@/lib/store/workspace-store";
import { WorkspaceShell } from "@/components/shell/WorkspaceShell";

export default async function ProtectedAppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { supabase, user, profile } = await requireUser();
  const initialData = await getWorkspaceBootstrapData(
    supabase,
    user,
    (profile as Record<string, unknown> | null) ?? null,
  );

  return (
    <Suspense fallback={<div className="h-dvh w-full bg-background" />}>
      <WorkspaceProvider initialData={initialData}>
        <WorkspaceShell>{children}</WorkspaceShell>
      </WorkspaceProvider>
    </Suspense>
  );
}
