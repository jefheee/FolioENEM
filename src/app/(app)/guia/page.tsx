import { requireUser } from "@/lib/supabase/require-user";
import {
  InepGuideWorkspace,
  type InepOfficialInfoRow,
} from "@/components/guide/InepGuideWorkspace";

export default async function GuiaInepPage() {
  const { supabase } = await requireUser();

  const { data, error } = await supabase
    .from("inep_official_info")
    .select(
      "id, slug, section, category, title, summary, content_json, display_order, is_active, source_url, last_verified_at",
    )
    .eq("is_active", true)
    .order("display_order", { ascending: true });

  const items: InepOfficialInfoRow[] =
    !error && Array.isArray(data) ? (data as InepOfficialInfoRow[]) : [];

  return <InepGuideWorkspace items={items} />;
}
