import assert from "node:assert/strict";
import {
  parseParticipantPaste,
  parseVersaoImpressaText,
  parseVistaPedagogicaText,
} from "../src/lib/parsers/inep-participant";
import {
  analyzeEssayLocally,
  buildLocalSelfEvaluation,
  C5_ELEMENTS,
  INEP_RUBRIC_COMPETENCIES,
} from "../src/lib/pedagogy/essay-local-analyzer";
import {
  computeDynamicPriorityRadar,
  computePersonalizationSummary,
  type ExamHistoryRow,
} from "../src/lib/pedagogy/personalization";

// 1. Versão Impressa real (tabela multi-linha com Presente e vírgula decimal)
const versaoImpressaSample = `
INSTITUTO NACIONAL DE ESTUDOS E PESQUISAS EDUCACIONAIS ANÍSIO TEIXEIRA
Exame Nacional do Ensino Médio - ENEM 2024
Página do Participante - Versão Impressa

Número de Inscrição: 241012345678
Opção de Língua Estrangeira: Inglês

Área do Conhecimento\tSituação\tNota
Linguagens, Códigos e suas Tecnologias\tPresente\t579,2
Ciências Humanas e suas Tecnologias\tPresente\t642,8
Ciências da Natureza e suas Tecnologias\tPresente\t588,4
Matemática e suas Tecnologias\tPresente\t712,5
Redação\tPresente\t840
`;

const r1 = parseVersaoImpressaText(versaoImpressaSample);
assert.equal(r1.year, 2024);
assert.equal(r1.registrationNumber, "241012345678");
assert.equal(r1.languageChoice, "ingles");
assert.equal(r1.lcScore, 579.2);
assert.equal(r1.chScore, 642.8);
assert.equal(r1.cnScore, 588.4);
assert.equal(r1.mtScore, 712.5);
assert.equal(r1.essayScore, 840);
assert.equal(r1.warnings.length, 0);

// 2. Edições Anteriores com "Faltou" no Dia 2 e Espanhol
const faltouSample = `
Edição 2023
Inscrição: 2310.9876.5432
Língua Estrangeira: Espanhol
Linguagens, Códigos e suas Tecnologias
Presente
610,0
Ciências Humanas e suas Tecnologias
Presente
655,3
Ciências da Natureza e suas Tecnologias
Faltou
Matemática e suas Tecnologias
Eliminado
Redação
Presente
760
`;

const r2 = parseVersaoImpressaText(faltouSample);
assert.equal(r2.year, 2023);
assert.equal(r2.registrationNumber, "231098765432");
assert.equal(r2.languageChoice, "espanhol");
assert.equal(r2.lcScore, 610);
assert.equal(r2.chScore, 655.3);
assert.equal(r2.cnScore, undefined);
assert.equal(r2.mtScore, undefined);
assert.equal(r2.essayScore, 760);
assert.equal(r2.warnings.length, 2);

// 3. Vista Pedagógica formato real INEP ("Sua nota nessa competência foi: ...")
const vistaRealSample = `
Vista Pedagógica da Redação - ENEM 2024
Competência 1
Demonstrar domínio da modalidade escrita formal da língua portuguesa.
Sua nota nessa competência foi: 160

Competência 2
Compreender a proposta de redação e aplicar conceitos das várias áreas de conhecimento.
Sua nota nessa competência foi: 180

Competência 3
Selecionar, relacionar, organizar e interpretar informações, fatos, opiniões e argumentos.
Sua nota nessa competência foi: 140

Competência 4
Demonstrar conhecimento dos mecanismos linguísticos necessários para a construção da argumentação.
Sua nota nessa competência foi: 160

Competência 5
Elaborar proposta de intervenção para o problema abordado, respeitando os direitos humanos.
Sua nota nessa competência foi: 120

Nota da redação: 760
`;

const v1 = parseVistaPedagogicaText(vistaRealSample);
assert.equal(v1.c1Score, 160);
assert.equal(v1.c2Score, 180);
assert.equal(v1.c3Score, 140);
assert.equal(v1.c4Score, 160);
assert.equal(v1.c5Score, 120);
assert.equal(v1.essayScore, 760);
assert.equal(v1.warnings.length, 0);

// 4. Vista Pedagógica formato compacto (Romanos e C1-C5 sem nota final explícita -> soma automática)
const vistaCompacta = `
Competência I: 160
Competência II - 200
C3 - 140
C4: 180
C5 = 160
`;
const v2 = parseVistaPedagogicaText(vistaCompacta);
assert.equal(v2.c1Score, 160);
assert.equal(v2.c2Score, 200);
assert.equal(v2.c3Score, 140);
assert.equal(v2.c4Score, 180);
assert.equal(v2.c5Score, 160);
assert.equal(v2.essayScore, 840);

// 5. Colagem combinada (Versão Impressa + Vista Pedagógica)
const combined = parseParticipantPaste(`${versaoImpressaSample}\n\n${vistaCompacta}`);
assert.equal(combined.year, 2024);
assert.equal(combined.mtScore, 712.5);
assert.equal(combined.c2Score, 200);
assert.equal(combined.essayScore, 840);
assert.equal(combined.warnings.length, 0);

// 6. Motor local de redação (sem IA)
assert.equal(INEP_RUBRIC_COMPETENCIES.length, 5);
assert.equal(C5_ELEMENTS.length, 5);

const sampleEssay = `A Constituição Federal de 1988 assegura a educação como direito social fundamental, entretanto ainda persistem barreiras estruturais no acesso ao ensino de qualidade no Brasil. Nesse sentido, cabe analisar tanto a desigualdade regional quanto a insuficiência de investimentos contínuos.

Em primeiro plano, observa-se que a disparidade socioeconômica compromete a permanência escolar, visto que muitos estudantes precisam ingressar precocemente no mercado de trabalho. Além disso, a precariedade de infraestrutura nas redes públicas limita o aprendizado e amplia as lacunas formativas.

Ademais, a ausência de políticas permanentes de valorização docente acentua a defasagem pedagógica, haja vista que professores sobrecarregados enfrentam dificuldades para acompanhar individualmente cada turma. Consequentemente, os indicadores educacionais permanecem estagnados.

Portanto, medidas urgentes são necessárias para enfrentar o impasse. O Ministério da Educação, órgão responsável pelas diretrizes nacionais, deve ampliar o financiamento de escolas em tempo integral, por meio de repasses vinculados a metas de infraestrutura e formação continuada, a fim de reduzir a evasão escolar e garantir equidade no aprendizado.`;

const metrics = analyzeEssayLocally(sampleEssay);
assert.equal(metrics.paragraphCount, 4);
assert.ok(metrics.wordCount > 150);
assert.ok(metrics.interParagraphConnectives.includes("em primeiro plano"));
assert.ok(metrics.interParagraphConnectives.includes("ademais"));
assert.ok(metrics.interParagraphConnectives.includes("portanto"));
assert.ok(metrics.intraParagraphConnectives.includes("entretanto"));
assert.ok(metrics.intraParagraphConnectives.includes("visto que"));

const evalResult = buildLocalSelfEvaluation({
  text: sampleEssay,
  scores: { c1: 160, c2: 160, c3: 160, c4: 200, c5: 200 },
  c5Checklist: {
    agente: true,
    acao: true,
    meio_modo: true,
    efeito: true,
    detalhamento: true,
  },
  notes: "Revisar vírgulas na introdução.",
});
assert.equal(evalResult.totalScore, 880);
assert.equal(evalResult.source, "self");

// 7. Personalização dinâmica (Histórico vs. Autoavaliação)
const mockHistory: ExamHistoryRow = {
  id: "11111111-1111-1111-1111-111111111111",
  user_id: "22222222-2222-2222-2222-222222222222",
  year: 2024,
  registration_number: "241012345678",
  language_choice: "ingles",
  lc_score: 620,
  ch_score: 680,
  cn_score: 520,
  mt_score: 790,
  essay_score: 760,
  c1_score: 160,
  c2_score: 180,
  c3_score: 140,
  c4_score: 160,
  c5_score: 120,
  essay_transcription: null,
  redacao_image_path: null,
  boletim_file_path: null,
  vista_pedagogica_file_path: null,
  notes: null,
  created_at: new Date().toISOString(),
  updated_at: new Date().toISOString(),
};

const summaryWithHistory = computePersonalizationSummary({
  profile: {
    target_score_lc: 700,
    target_score_ch: 700,
    target_score_cn: 720,
    target_score_mt: 800,
    target_score_essay: 920,
    weekly_study_hours: 18,
  },
  history: [mockHistory],
});
assert.equal(summaryWithHistory.source, "historico");
assert.equal(summaryWithHistory.areaRecommendations[0].area, "CN");
assert.equal(summaryWithHistory.essayAlerts[0].key, "c5");
assert.equal(summaryWithHistory.essayAlerts[0].status, "atencao");

const summarySelf = computePersonalizationSummary({
  profile: {
    self_assessment_json: {
      LC: "avancado",
      CH: "intermediario",
      CN: "iniciante",
      MT: "iniciante",
    },
  },
  history: [],
});
assert.equal(summarySelf.source, "autoavaliacao");
assert.equal(summarySelf.priorityBoostByArea.LC, 0.85);
assert.equal(summarySelf.priorityBoostByArea.CN, 1.35);

const radar = computeDynamicPriorityRadar(
  [
    { area: "LC", discipline: "Português", topic: "Interpretação", incidenceWeight: 5, answered: 5, accuracyPct: 60 },
    { area: "CN", discipline: "Física", topic: "Eletrodinâmica", incidenceWeight: 5, answered: 5, accuracyPct: 60 },
  ],
  summarySelf.priorityBoostByArea,
);
assert.equal(radar[0].area, "CN");

console.log("✅ Todos os testes de parsers INEP, motor local de redação e personalização passaram!");
