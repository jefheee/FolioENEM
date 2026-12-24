export type InepOfficialDomain = "INEP.GOV.BR" | "ACESSOUNICO.MEC.GOV.BR";

export interface InepOfficialLink {
  title: string;
  description: string;
  href: string;
  domain: InepOfficialDomain;
  category: string;
}

export const INEP_OFFICIAL_LINKS: readonly InepOfficialLink[] = [
  {
    title: "Página do Participante",
    description:
      "Boletim de notas, cartão de confirmação, folha de redação e vista pedagógica",
    href: "https://enem.inep.gov.br/participante/#!/",
    domain: "INEP.GOV.BR",
    category: "Área do Candidato",
  },
  {
    title: "Provas e Gabaritos",
    description:
      "Cadernos oficiais e gabaritos definitivos publicados pelo INEP",
    href: "https://www.gov.br/inep/pt-br/areas-de-atuacao/avaliacao-e-exames-educacionais/enem/provas-e-gabaritos",
    domain: "INEP.GOV.BR",
    category: "Acervo Oficial",
  },
  {
    title: "Cartilha da Redação 2026",
    description:
      "Critérios oficiais das cinco competências e redações de referência",
    href: "https://www.gov.br/inep/pt-br/centrais-de-conteudo/acervo-linha-editorial/publicacoes-institucionais/avaliacoes-e-exames-da-educacao-basica/a-redacao-do-enem-2026-cartilha-do-a-participante",
    domain: "INEP.GOV.BR",
    category: "Redação",
  },
  {
    title: "Editais e Legislação",
    description:
      "Editais oficiais, portarias, regras de isenção e documentação",
    href: "https://www.gov.br/inep/pt-br/centrais-de-conteudo/legislacao/enem",
    domain: "INEP.GOV.BR",
    category: "Normas e Editais",
  },
  {
    title: "Acesso Único (SiSU, ProUni, FIES)",
    description:
      "Portal oficial do MEC para SiSU, ProUni e FIES com a nota do ENEM",
    href: "https://acessounico.mec.gov.br/",
    domain: "ACESSOUNICO.MEC.GOV.BR",
    category: "Ingresso Superior",
  },
  {
    title: "Orientações e Cronograma",
    description:
      "Datas oficiais, horários dos portões, documentos aceitos e orientações",
    href: "https://www.gov.br/inep/pt-br/areas-de-atuacao/avaliacao-e-exames-educacionais/enem/orientacoes",
    domain: "INEP.GOV.BR",
    category: "Cronograma e Regras",
  },
  {
    title: "Perguntas Frequentes (FAQ)",
    description:
      "Respostas oficiais do INEP sobre isenção, TRI, Pé-de-Meia e prova",
    href: "https://www.gov.br/inep/pt-br/acesso-a-informacao/perguntas-frequentes/exame-nacional-do-ensino-medio-enem",
    domain: "INEP.GOV.BR",
    category: "Dúvidas Oficiais",
  },
] as const;
