import fs from 'node:fs';
import path from 'node:path';
import { createClient } from '@supabase/supabase-js';

/**
 * Opcional: envia imagens locais (ex.: extraídas de PDFs 2025/2026/PPL)
 * para o bucket público `question-images` no Supabase Storage.
 * Requer NEXT_PUBLIC_SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY em .env.local.
 */
async function main() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) {
    throw new Error('Defina NEXT_PUBLIC_SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY para sincronizar o Storage.');
  }

  const folder = process.argv[2];
  if (!folder || !fs.existsSync(folder)) {
    throw new Error('Informe a pasta de imagens: npx tsx scripts/ingest/sync_images_to_storage.ts <pasta>');
  }

  const supabase = createClient(url, serviceKey);
  const files = fs.readdirSync(folder).filter((f) => /\.(png|jpe?g|webp)$/i.test(f));

  let uploaded = 0;
  for (const file of files) {
    const full = path.join(folder, file);
    const buf = fs.readFileSync(full);
    const ext = path.extname(file).toLowerCase();
    const contentType = ext === '.webp' ? 'image/webp' : ext === '.png' ? 'image/png' : 'image/jpeg';

    const { error } = await supabase.storage
      .from('question-images')
      .upload(`inep/${file}`, buf, { contentType, upsert: true });

    if (error) {
      console.error(`Falha em ${file}:`, error.message);
    } else {
      uploaded += 1;
    }
  }
  console.log(`[sync_images] ${uploaded}/${files.length} imagens enviadas ao bucket question-images.`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
