import fs from 'node:fs';
import path from 'node:path';
import { createClient } from '@supabase/supabase-js';
import { FORMULAS, FORMULA_SYMBOLS, FORMULA_TOPICS } from '../../_refs/openem/openem_backend/prisma/seed-formulas-lib';
import { classifyByKeywords } from '../../_refs/openem/openem_backend/src/common/classification/heuristic';

const ROOT = process.cwd();
const REFS_DIR = path.join(ROOT, '_refs');
const OUT_SQL_DIR = path.join(REFS_DIR, 'seed_sql');

type EnemArea = 'LC' | 'CH' | 'CN' | 'MT';

const AREA_FULL_NAME: Record<EnemArea, string> = {
  LC: 'Linguagens, Códigos e suas Tecnologias',
  CH: 'Ciências Humanas e suas Tecnologias',
  CN: 'Ciências da Natureza e suas Tecnologias',
  MT: 'Matemática e suas Tecnologias',
};

const AREA_DEFAULT_DISCIPLINE: Record<EnemArea, string> = {
  LC: 'Língua Portuguesa',
  CH: 'História',
  CN: 'Biologia',
  MT: 'Matemática',
};

const OFFICIAL_ESSAY_THEMES: Record<number, { title: string; axis: string }> = {
  2009: { title: 'O indivíduo frente à ética nacional', axis: 'Política e Sociedade' },
  2010: { title: 'O trabalho na construção da dignidade humana', axis: 'Trabalho e Cidadania' },
  2011: { title: 'Viver em rede no século XXI: os limites entre o público e o privado', axis: 'Ciência e Tecnologia' },
  2012: { title: 'Movimento imigratório para o Brasil no século XXI', axis: 'Sociedade e Cultura' },
  2013: { title: 'Efeitos da implantação da Lei Seca no Brasil', axis: 'Segurança e Saúde' },
  2014: { title: 'Publicidade infantil em questão no Brasil', axis: 'Sociedade e Cultura' },
  2015: { title: 'A persistência da violência contra a mulher na sociedade brasileira', axis: 'Direitos Humanos' },
  2016: { title: 'Caminhos para combater a intolerância religiosa no Brasil', axis: 'Sociedade e Cultura' },
  2017: { title: 'Desafios para a formação educacional de surdos no Brasil', axis: 'Educação e Inclusão' },
  2018: { title: 'Manipulação do comportamento do usuário pelo controle de dados na internet', axis: 'Ciência e Tecnologia' },
  2019: { title: 'Democratização do acesso ao cinema no Brasil', axis: 'Cultura e Cidadania' },
  2020: { title: 'O estigma associado às doenças mentais na sociedade brasileira', axis: 'Saúde' },
  2021: { title: 'Invisibilidade e registro civil: garantia de acesso à cidadania no Brasil', axis: 'Cidadania' },
  2022: { title: 'Desafios para a valorização de comunidades e povos tradicionais no Brasil', axis: 'Sociedade e Cultura' },
  2023: { title: 'Desafios para o enfrentamento da invisibilidade do trabalho de cuidado realizado pela mulher no Brasil', axis: 'Trabalho e Gênero' },
  2024: { title: 'Desafios para a valorização da herança africana no Brasil', axis: 'Sociedade e Cultura' },
  2025: { title: 'Perspectivas acerca do envelhecimento na sociedade brasileira', axis: 'Saúde e Sociedade' },
};

function sqlStr(val: string | null | undefined): string {
  if (val === null || val === undefined) return 'NULL';
  return `'${val.replace(/\u0000/g, '').replace(/'/g, "''")}'`;
}

function sqlJson(val: unknown): string {
  return `${sqlStr(JSON.stringify(val))}::jsonb`;
}

function mapDisciplineSlugToArea(slug: string): EnemArea {
  const s = slug.toLowerCase();
  if (s.includes('linguag')) return 'LC';
  if (s.includes('human')) return 'CH';
  if (s.includes('naturez')) return 'CN';
  return 'MT';
}

function stripMarkdownImages(md: string): string {
  return md.replace(/!\[[^\]]*\]\([^)]+\)/g, '').trim();
}

function normalizeImageUrl(url: string): string {
  if (!url) return url;
  return url.trim();
}

function estimateDifficulty(number: number, area: EnemArea, hasImage: boolean, textLen: number): number {
  // Heurística determinística calibrada (-1.8 a +1.8) para estimativa TRI inicial
  const base = ((number % 45) / 45 - 0.5) * 1.6;
  const areaOffset = area === 'MT' || area === 'CN' ? 0.25 : -0.1;
  const lenOffset = Math.min(0.45, textLen / 2000);
  const imgOffset = hasImage ? 0.1 : 0;
  return Number(Math.max(-2.2, Math.min(2.2, base + areaOffset + lenOffset + imgOffset)).toFixed(3));
}

interface QuestionRow {
  year: number;
  application_type: 'regular' | 'ppl' | 'digital';
  day: 1 | 2;
  booklet_color: string;
  number: number;
  area: EnemArea;
  discipline: string;
  topic: string;
  subtopic: string | null;
  language: 'ingles' | 'espanhol' | null;
  context_md: string;
  statement_md: string;
  alternatives_json: Array<{ letter: string; text: string; file: string | null; isCorrect: boolean }>;
  correct_option: string | null;
  is_annulled: boolean;
  images_json: string[];
  difficulty_param: number;
  discrimination_param: number;
  guessing_param: number;
}

function loadClassificacaoAssuntos(): Record<string, { assunto: string; confianca: number }> {
  const filePath = path.join(REFS_DIR, 'openem/openem_backend/prisma/classificacao-assuntos.json');
  if (!fs.existsSync(filePath)) return {};
  const raw = JSON.parse(fs.readFileSync(filePath, 'utf-8'));
  return raw.questoes ?? {};
}

function resolveClassification(
  year: number,
  number: number,
  area: EnemArea,
  language: 'ingles' | 'espanhol' | null,
  fullText: string,
  catalog: Record<string, { assunto: string; confianca: number }>,
): { discipline: string; topic: string } {
  if (language === 'ingles') {
    return { discipline: 'Língua Estrangeira', topic: 'Interpretação de texto em inglês' };
  }
  if (language === 'espanhol') {
    return { discipline: 'Língua Estrangeira', topic: 'Interpretação de texto em espanhol' };
  }

  const key = `enem:${year}:${number}`;
  const entry = catalog[key];
  if (entry?.assunto && entry.assunto.includes('/')) {
    const [disc, top] = entry.assunto.split('/').map((s) => s.trim());
    if (disc && top) return { discipline: disc, topic: top };
  }

  const heuristic = classifyByKeywords(fullText, AREA_FULL_NAME[area]);
  if (heuristic) {
    return { discipline: heuristic.subject, topic: heuristic.topic };
  }

  return { discipline: AREA_DEFAULT_DISCIPLINE[area], topic: 'Geral' };
}

function collectEnemApiQuestions(catalog: Record<string, { assunto: string; confianca: number }>): QuestionRow[] {
  const publicDir = path.join(REFS_DIR, 'enem-api/public');
  if (!fs.existsSync(publicDir)) return [];

  const rows: QuestionRow[] = [];
  const entries = fs.readdirSync(publicDir, { withFileTypes: true });

  for (const dir of entries) {
    if (!dir.isDirectory()) continue;
    const year = Number(dir.name);
    if (!Number.isInteger(year) || year < 2009 || year > 2026) continue;

    const qRoot = path.join(publicDir, dir.name, 'questions');
    if (!fs.existsSync(qRoot)) continue;

    for (const qDir of fs.readdirSync(qRoot, { withFileTypes: true })) {
      if (!qDir.isDirectory()) continue;
      const detailsPath = path.join(qRoot, qDir.name, 'details.json');
      if (!fs.existsSync(detailsPath)) continue;

      const d = JSON.parse(fs.readFileSync(detailsPath, 'utf-8'));
      const area = mapDisciplineSlugToArea(d.discipline ?? 'linguagens');
      const day: 1 | 2 = area === 'LC' || area === 'CH' ? 1 : 2;
      const language: 'ingles' | 'espanhol' | null =
        d.language === 'ingles' ? 'ingles' : d.language === 'espanhol' ? 'espanhol' : null;
      const number = Number(d.index);
      if (!Number.isInteger(number) || number < 1) continue;

      const rawContext = typeof d.context === 'string' ? d.context : '';
      const rawStatement = typeof d.alternativesIntroduction === 'string' ? d.alternativesIntroduction : '';
      const contextMd = stripMarkdownImages(rawContext);
      const images: string[] = Array.isArray(d.files) ? d.files.map(normalizeImageUrl).filter(Boolean) : [];
      const alts = Array.isArray(d.alternatives)
        ? d.alternatives.map((a: { letter: string; text: string | null; file: string | null; isCorrect: boolean }) => ({
            letter: a.letter,
            text: a.text ?? '',
            file: a.file ?? null,
            isCorrect: Boolean(a.isCorrect),
          }))
        : [];
      const correctOption =
        typeof d.correctAlternative === 'string' && ['A', 'B', 'C', 'D', 'E'].includes(d.correctAlternative)
          ? d.correctAlternative
          : null;
      const isAnnulled = correctOption === null;

      const fullText = `${contextMd}\n${rawStatement}\n${alts.map((a: { text: string }) => a.text).join(' ')}`;
      const { discipline, topic } = resolveClassification(year, number, area, language, fullText, catalog);

      rows.push({
        year,
        application_type: 'regular',
        day,
        booklet_color: 'azul',
        number,
        area,
        discipline,
        topic,
        subtopic: null,
        language,
        context_md: contextMd,
        statement_md: rawStatement.trim(),
        alternatives_json: alts,
        correct_option: correctOption,
        is_annulled: isAnnulled,
        images_json: images,
        difficulty_param: estimateDifficulty(number, area, images.length > 0, fullText.length),
        discrimination_param: 1.25,
        guessing_param: 0.2,
      });
    }
  }

  return rows;
}

function collectExtractor2024Dia1(catalog: Record<string, { assunto: string; confianca: number }>): QuestionRow[] {
  const jsonPath = path.join(REFS_DIR, 'enem-extractor/provas/2024/1/output.json');
  if (!fs.existsSync(jsonPath)) return [];
  const parsed = JSON.parse(fs.readFileSync(jsonPath, 'utf-8'));
  const items = Array.isArray(parsed.data) ? parsed.data : [];
  const rows: QuestionRow[] = [];

  for (const q of items) {
    const num = Number(q.number);
    if (!Number.isInteger(num) || num < 1 || num > 90) continue;

    // Em 2024 Dia 1: Q1..Q45 = LC, Q46..Q90 = CH. Q1..Q5 são Inglês/Espanhol.
    const area: EnemArea = num <= 45 ? 'LC' : 'CH';
    const images: string[] = [];
    const textParts: string[] = [];

    for (const block of q.content ?? []) {
      if (block.type === 'image' && block.content) {
        images.push(String(block.content));
      } else if (block.type === 'text' && block.content) {
        textParts.push(String(block.content));
      }
    }

    const joinedText = textParts.join(' ').replace(/\s+/g, ' ').trim();
    const altsObj = q.alternatives ?? {};
    const alts: Array<{ letter: string; text: string; file: string | null; isCorrect: boolean }> = [];
    let correctOption: string | null = null;

    for (const key of Object.keys(altsObj).sort()) {
      const a = altsObj[key];
      const altText = (a.content ?? [])
        .filter((c: { type: string }) => c.type === 'text')
        .map((c: { content: string }) => c.content)
        .join(' ')
        .replace(/\s+/g, ' ')
        .trim();
      const altImg = (a.content ?? []).find((c: { type: string }) => c.type === 'image')?.content ?? null;
      if (a.correct) correctOption = a.alternative;
      alts.push({
        letter: a.alternative,
        text: altText,
        file: altImg,
        isCorrect: Boolean(a.correct),
      });
    }

    const language: 'ingles' | 'espanhol' | null =
      num <= 5 ? (rows.some((r) => r.year === 2024 && r.number === num && r.language === 'ingles') ? 'espanhol' : 'ingles') : null;

    const { discipline, topic } = resolveClassification(2024, num, area, language, joinedText, catalog);

    rows.push({
      year: 2024,
      application_type: 'regular',
      day: 1,
      booklet_color: 'azul',
      number: num,
      area,
      discipline,
      topic,
      subtopic: null,
      language,
      context_md: joinedText,
      statement_md: '',
      alternatives_json: alts,
      correct_option: correctOption,
      is_annulled: correctOption === null,
      images_json: images,
      difficulty_param: estimateDifficulty(num, area, images.length > 0, joinedText.length),
      discrimination_param: 1.25,
      guessing_param: 0.2,
    });
  }

  return rows;
}

function collectFlashcards() {
  const filePath = path.join(REFS_DIR, 'openem/openem_backend/prisma/seed-flashcards-data.json');
  if (!fs.existsSync(filePath)) return [];
  const decks = JSON.parse(fs.readFileSync(filePath, 'utf-8'));
  const rows: Array<{ area: EnemArea; discipline: string; topic: string; front_md: string; back_md: string }> = [];

  for (const deck of decks) {
    const subj = String(deck.subject ?? '');
    const area: EnemArea = subj.includes('Humanas')
      ? 'CH'
      : subj.includes('Natureza')
        ? 'CN'
        : subj.includes('Matemática')
          ? 'MT'
          : 'LC';
    const discipline = String(deck.topic ?? AREA_DEFAULT_DISCIPLINE[area]);
    const topic = String(deck.subtheme ?? deck.title ?? 'Geral');
    for (const pair of deck.cards ?? []) {
      if (!Array.isArray(pair) || pair.length < 2) continue;
      const front = String(pair[0]).trim();
      const back = String(pair[1]).trim();
      if (!front || !back) continue;
      rows.push({ area, discipline, topic, front_md: front, back_md: back });
    }
  }
  return rows;
}

function collectFormulas() {
  return FORMULAS.map((f) => {
    const area: 'CN' | 'MT' = f.subject === 'Matemática' ? 'MT' : 'CN';
    const topic = FORMULA_TOPICS[f.title] ?? 'Geral';
    const symbols = FORMULA_SYMBOLS[f.title] ?? [];
    return {
      area,
      discipline: f.subject,
      topic,
      title: f.title,
      latex: f.latex,
      variables_json: symbols,
      when_to_use: f.description ?? '',
      common_trap: '',
    };
  });
}

function collectReferenceEssays() {
  const dir = path.join(REFS_DIR, 'corretor-enem/referencia/redacoes_nota_1000');
  if (!fs.existsSync(dir)) return [];
  const files = fs.readdirSync(dir).filter((f) => f.endsWith('.md'));
  const rows: Array<{
    year: number;
    theme_title: string;
    author_label: string;
    essay_text: string;
    commentary_md: string;
    repertoire_tags: string[];
  }> = [];

  for (const file of files) {
    const raw = fs.readFileSync(path.join(dir, file), 'utf-8');
    const yearMatch = file.match(/^(\d{4})_/);
    const year = yearMatch ? Number(yearMatch[1]) : 2024;
    const themeMatch = raw.match(/\*\*Tema:\*\*\s*(.+)/);
    const authorMatch = raw.match(/\*\*Autor:\*\*\s*(.+)/);
    const themeTitle = themeMatch ? themeMatch[1].trim() : file.replace('.md', '');
    const authorLabel = authorMatch ? authorMatch[1].trim() : file.replace('.md', '');

    const textSplit = raw.split(/##\s+Texto/i);
    const afterText = textSplit[1] ?? raw;
    const sections = afterText.split(/\n---\n/);
    const essayText = (sections[0] ?? '').trim();
    const commentaryMd = sections.slice(1).join('\n---\n').trim();

    rows.push({
      year,
      theme_title: themeTitle,
      author_label: authorLabel,
      essay_text: essayText,
      commentary_md: commentaryMd,
      repertoire_tags: [String(year), 'Nota 1000'],
    });
  }
  return rows;
}

function writeSqlChunks(statements: string[], maxBytes = 350_000): string[] {
  fs.mkdirSync(OUT_SQL_DIR, { recursive: true });
  for (const f of fs.readdirSync(OUT_SQL_DIR)) {
    fs.unlinkSync(path.join(OUT_SQL_DIR, f));
  }

  const files: string[] = [];
  let current: string[] = [];
  let currentBytes = 0;
  let idx = 1;

  const flush = () => {
    if (current.length === 0) return;
    const filePath = path.join(OUT_SQL_DIR, `chunk_${String(idx).padStart(3, '0')}.sql`);
    fs.writeFileSync(filePath, current.join('\n'), 'utf-8');
    files.push(filePath);
    idx += 1;
    current = [];
    currentBytes = 0;
  };

  for (const stmt of statements) {
    const b = Buffer.byteLength(stmt, 'utf-8') + 1;
    if (currentBytes + b > maxBytes && current.length > 0) {
      flush();
    }
    current.push(stmt);
    currentBytes += b;
  }
  flush();
  return files;
}

async function main() {
  const modeArg = process.argv.find((a) => a.startsWith('--mode='));
  const mode = modeArg ? modeArg.split('=')[1] : 'sql';
  const tokenArg = process.argv.find((a) => a.startsWith('--token='));
  const rpcToken = tokenArg ? tokenArg.split('=')[1] : '';

  // Carrega .env.local se variáveis não estiverem no ambiente
  const envPath = path.join(ROOT, '.env.local');
  if (fs.existsSync(envPath)) {
    for (const line of fs.readFileSync(envPath, 'utf-8').split(/\r?\n/)) {
      const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
      if (m && !process.env[m[1]]) {
        process.env[m[1]] = m[2].trim();
      }
    }
  }

  const catalog = loadClassificacaoAssuntos();
  const apiQuestions = collectEnemApiQuestions(catalog);
  const ext2024 = collectExtractor2024Dia1(catalog);
  const allQuestions = [...apiQuestions, ...ext2024];

  // Compute topic incidence weights across all collected questions
  const topicCounts = new Map<string, number>();
  for (const q of allQuestions) {
    if (q.topic === 'Geral') continue;
    const k = `${q.area}::${q.discipline}::${q.topic}`;
    topicCounts.set(k, (topicCounts.get(k) ?? 0) + 1);
  }
  const maxTopicCount = Math.max(1, ...topicCounts.values());

  // Build unique exams
  const examMap = new Map<string, { year: number; application_type: string; day: 1 | 2; booklet_color: string; count: number }>();
  for (const q of allQuestions) {
    const k = `${q.year}:${q.application_type}:${q.day}:${q.booklet_color}`;
    const prev = examMap.get(k);
    if (prev) prev.count += 1;
    else examMap.set(k, { year: q.year, application_type: q.application_type, day: q.day, booklet_color: q.booklet_color, count: 1 });
  }

  const flashcards = collectFlashcards();
  const formulas = collectFormulas();
  const refEssays = collectReferenceEssays();

  console.log(`[seed] Questões coletadas: ${allQuestions.length} (enem-api=${apiQuestions.length}, extractor-2024=${ext2024.length})`);
  console.log(`[seed] Provas (Dia 1/2): ${examMap.size}`);
  console.log(`[seed] Flashcards: ${flashcards.length} | Fórmulas: ${formulas.length} | Redações 1000: ${refEssays.length}`);

  if (mode === 'rpc') {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    if (!url || !anonKey || !rpcToken) {
      throw new Error('Defina NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY e --token=<token>');
    }
    const supabase = createClient(url, anonKey);
    const sendBatches = async (table: string, rows: unknown[], size = 100) => {
      let inserted = 0;
      for (let i = 0; i < rows.length; i += size) {
        const batch = rows.slice(i, i + size);
        const { data, error } = await supabase.rpc('_tmp_seed_batch', {
          p_token: rpcToken,
          p_table: table,
          p_rows: batch,
        });
        if (error) {
          throw new Error(`[rpc ${table}] ${error.message}`);
        }
        inserted += Number(data ?? 0);
      }
      console.log(`[rpc ${table}] inseridos/atualizados: ${inserted} (de ${rows.length})`);
    };

    const themeRows = Object.entries(OFFICIAL_ESSAY_THEMES).map(([y, info]) => ({
      year: Number(y),
      application_type: 'regular',
      title: info.title,
      axis: info.axis,
    }));
    await sendBatches('essay_themes', themeRows, 50);
    await sendBatches('reference_essays', refEssays, 10);
    await sendBatches('formulas', formulas, 50);
    await sendBatches('flashcards', flashcards, 100);

    const examRows = Array.from(examMap.values()).map((ex) => ({
      year: ex.year,
      application_type: ex.application_type,
      day: ex.day,
      booklet_color: ex.booklet_color,
      title: `ENEM ${ex.year} — ${ex.day}º Dia (${ex.application_type === 'regular' ? 'Caderno Azul' : ex.application_type.toUpperCase()})`,
      total_questions: Math.min(180, ex.count),
      essay_theme: ex.day === 1 ? OFFICIAL_ESSAY_THEMES[ex.year]?.title ?? null : null,
    }));
    await sendBatches('exams', examRows, 50);

    const questionRows = allQuestions.map((q) => {
      const tk = `${q.area}::${q.discipline}::${q.topic}`;
      const cnt = topicCounts.get(tk) ?? 0;
      const weight = q.topic === 'Geral' ? 1.0 : Number((1 + (cnt / maxTopicCount) * 4).toFixed(3));
      return {
        year: q.year,
        application_type: q.application_type,
        day: q.day,
        booklet_color: q.booklet_color,
        number: q.number,
        area: q.area,
        discipline: q.discipline,
        topic: q.topic,
        subtopic: q.subtopic,
        language: q.language,
        context_md: q.context_md,
        statement_md: q.statement_md,
        alternatives_json: q.alternatives_json,
        correct_option: q.correct_option,
        is_annulled: q.is_annulled,
        images_json: q.images_json,
        difficulty_param: q.difficulty_param,
        discrimination_param: q.discrimination_param,
        guessing_param: q.guessing_param,
        incidence_weight: weight,
      };
    });
    await sendBatches('questions', questionRows, 50);
    return;
  }

  if (mode === 'api') {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!url || !key) {
      throw new Error('Defina NEXT_PUBLIC_SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY para usar --mode=api');
    }
    const supabase = createClient(url, key);
    for (const f of formulas) {
      await supabase.from('formulas').upsert(f, { onConflict: 'discipline,title' });
    }
    console.log('[seed] --mode=api concluído para fórmulas (para carga completa inicial use --mode=sql).');
    return;
  }

  const stmts: string[] = [];

  // 1. Essay themes
  for (const [yearStr, info] of Object.entries(OFFICIAL_ESSAY_THEMES)) {
    const year = Number(yearStr);
    stmts.push(
      `INSERT INTO public.essay_themes (year, application_type, title, axis) VALUES (${year}, 'regular', ${sqlStr(info.title)}, ${sqlStr(info.axis)}) ON CONFLICT (year, application_type) DO NOTHING;`,
    );
  }

  // 2. Reference essays
  for (const r of refEssays) {
    const tagsSql = `ARRAY[${r.repertoire_tags.map((t) => sqlStr(t)).join(',')}]::text[]`;
    stmts.push(
      `INSERT INTO public.reference_essays (year, theme_title, author_label, essay_text, commentary_md, repertoire_tags) VALUES (${r.year}, ${sqlStr(r.theme_title)}, ${sqlStr(r.author_label)}, ${sqlStr(r.essay_text)}, ${sqlStr(r.commentary_md)}, ${tagsSql}) ON CONFLICT (year, author_label) DO NOTHING;`,
    );
  }

  // 3. Formulas
  for (const f of formulas) {
    stmts.push(
      `INSERT INTO public.formulas (area, discipline, topic, title, latex, variables_json, when_to_use, common_trap) VALUES (${sqlStr(f.area)}, ${sqlStr(f.discipline)}, ${sqlStr(f.topic)}, ${sqlStr(f.title)}, ${sqlStr(f.latex)}, ${sqlJson(f.variables_json)}, ${sqlStr(f.when_to_use)}, ${sqlStr(f.common_trap)}) ON CONFLICT (discipline, title) DO UPDATE SET latex = EXCLUDED.latex, variables_json = EXCLUDED.variables_json, topic = EXCLUDED.topic, when_to_use = EXCLUDED.when_to_use;`,
    );
  }

  // 4. Flashcards (batch 100 per INSERT)
  for (let i = 0; i < flashcards.length; i += 100) {
    const batch = flashcards.slice(i, i + 100);
    const values = batch
      .map(
        (c) =>
          `(NULL, ${sqlStr(c.area)}, ${sqlStr(c.discipline)}, ${sqlStr(c.topic)}, ${sqlStr(c.front_md)}, ${sqlStr(c.back_md)})`,
      )
      .join(',\n');
    stmts.push(
      `INSERT INTO public.flashcards (user_id, area, discipline, topic, front_md, back_md) VALUES\n${values}\nON CONFLICT DO NOTHING;`,
    );
  }

  // 5. Exams
  for (const ex of examMap.values()) {
    const theme = ex.day === 1 ? OFFICIAL_ESSAY_THEMES[ex.year]?.title ?? null : null;
    const title = `ENEM ${ex.year} — ${ex.day}º Dia (${ex.application_type === 'regular' ? 'Caderno Azul' : ex.application_type.toUpperCase()})`;
    stmts.push(
      `INSERT INTO public.exams (year, application_type, day, booklet_color, title, total_questions, essay_theme) VALUES (${ex.year}, ${sqlStr(ex.application_type)}, ${ex.day}, ${sqlStr(ex.booklet_color)}, ${sqlStr(title)}, ${Math.min(180, ex.count)}, ${sqlStr(theme)}) ON CONFLICT (year, application_type, day, booklet_color) DO NOTHING;`,
    );
  }

  // 6. Questions (grouped by exam, batch 25)
  const byExam = new Map<string, QuestionRow[]>();
  for (const q of allQuestions) {
    const k = `${q.year}:${q.application_type}:${q.day}:${q.booklet_color}`;
    const arr = byExam.get(k) ?? [];
    arr.push(q);
    byExam.set(k, arr);
  }

  for (const [k, list] of byExam) {
    const [yearStr, appType, dayStr, color] = k.split(':');
    for (let i = 0; i < list.length; i += 25) {
      const batch = list.slice(i, i + 25);
      const values = batch
        .map((q) => {
          const tk = `${q.area}::${q.discipline}::${q.topic}`;
          const cnt = topicCounts.get(tk) ?? 0;
          const weight = q.topic === 'Geral' ? 1.0 : Number((1 + (cnt / maxTopicCount) * 4).toFixed(3));
          return `(${q.number}, ${sqlStr(q.area)}, ${sqlStr(q.discipline)}, ${sqlStr(q.topic)}, ${sqlStr(q.subtopic)}, ${sqlStr(q.language)}, ${sqlStr(q.context_md)}, ${sqlStr(q.statement_md)}, ${sqlJson(q.alternatives_json)}, ${sqlStr(q.correct_option)}, ${q.is_annulled}, ${sqlJson(q.images_json)}, ${q.difficulty_param}, ${q.discrimination_param}, ${q.guessing_param}, ${weight})`;
        })
        .join(',\n');

      stmts.push(
        `WITH e AS (SELECT id FROM public.exams WHERE year = ${Number(yearStr)} AND application_type = ${sqlStr(appType)} AND day = ${Number(dayStr)} AND booklet_color = ${sqlStr(color)} LIMIT 1)\nINSERT INTO public.questions (exam_id, number, area, discipline, topic, subtopic, language, context_md, statement_md, alternatives_json, correct_option, is_annulled, images_json, difficulty_param, discrimination_param, guessing_param, incidence_weight)\nSELECT e.id, v.*\nFROM e CROSS JOIN (VALUES\n${values}\n) AS v(number, area, discipline, topic, subtopic, language, context_md, statement_md, alternatives_json, correct_option, is_annulled, images_json, difficulty_param, discrimination_param, guessing_param, incidence_weight)\nON CONFLICT DO NOTHING;`,
      );
    }
  }

  const chunkFiles = writeSqlChunks(stmts);
  console.log(`[seed] Gerados ${chunkFiles.length} arquivos SQL em ${OUT_SQL_DIR}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
