/**
 * Terms of use and privacy policy shown in the app (pt-BR).
 *
 * Bump LEGAL_VERSION whenever the text changes in substance: sign-ups store the
 * version they accepted in the Supabase user metadata.
 */

export const LEGAL_VERSION = "2026-12-17";

export const LEGAL_CONTROLLER = {
  name: "Rafael Fassina",
  email: "fassinarafael1105@gmail.com",
} as const;

export type LegalDocumentId = "terms" | "privacy";

export interface LegalSection {
  heading: string;
  paragraphs: readonly string[];
}

export interface LegalDocument {
  id: LegalDocumentId;
  title: string;
  shortTitle: string;
  sections: readonly LegalSection[];
}

/** "17/12/2026" from "2026-12-17". */
export function formatLegalVersion(version: string = LEGAL_VERSION): string {
  const [year, month, day] = version.split("-");
  return `${day}/${month}/${year}`;
}

const contact = `${LEGAL_CONTROLLER.name}, pelo e-mail ${LEGAL_CONTROLLER.email}`;

const TERMS: LegalDocument = {
  id: "terms",
  title: "Termos de uso",
  shortTitle: "Termos",
  sections: [
    {
      heading: "1. Aceite",
      paragraphs: [
        "Ao criar uma conta no MedFlow, você declara que leu e concorda com estes Termos de uso e com a Política de privacidade. Se não concordar, não crie a conta; você ainda pode usar o app só no seu aparelho.",
      ],
    },
    {
      heading: "2. O que é o MedFlow",
      paragraphs: [
        "O MedFlow é um app de organização de estudos para estudantes de medicina: grade quinzenal de aulas, janelas livres e foco, presença, provas, revisões espaçadas e caderno de prática.",
        "O app funciona sem conta, com os dados guardados só no seu aparelho. A conta é opcional e serve para salvar os dados na nuvem e sincronizá-los entre aparelhos.",
        `O MedFlow é mantido por ${LEGAL_CONTROLLER.name}. Hoje o uso não é cobrado.`,
      ],
    },
    {
      heading: "3. Sua conta",
      paragraphs: [
        "Use um e-mail seu e uma senha que só você conheça. Você é responsável pelo que for feito com a sua conta e deve avisar pelo contato abaixo se suspeitar de acesso indevido.",
      ],
    },
    {
      heading: "4. Uso adequado",
      paragraphs: [
        "Não registre no app nome, prontuário, leito ou qualquer dado que identifique pacientes. O conteúdo que você escreve é seu e é de sua responsabilidade.",
        "Não tente acessar dados de outras pessoas, burlar a segurança do app ou usá-lo para fins ilegais.",
      ],
    },
    {
      heading: "5. Não é uma ferramenta clínica",
      paragraphs: [
        "O MedFlow é para organizar estudos. Ele não dá orientação médica e não deve ser usado para tomar decisões sobre pacientes.",
      ],
    },
    {
      heading: "6. Disponibilidade e backups",
      paragraphs: [
        "O app é oferecido como está, sem garantia de funcionamento contínuo. Falhas, perda de sincronização ou mudanças podem acontecer. Exporte backups com frequência em Ajustes > Dados.",
        "Na medida permitida pela lei, o responsável pelo MedFlow não responde por perdas indiretas decorrentes do uso do app.",
      ],
    },
    {
      heading: "7. Encerrar o uso",
      paragraphs: [
        "Você pode parar de usar o MedFlow a qualquer momento. Em Ajustes > Dados você apaga seus dados do aparelho e da nuvem; para excluir também o cadastro (e-mail), peça pelo contato abaixo.",
        "Contas usadas em desacordo com estes termos podem ser suspensas.",
      ],
    },
    {
      heading: "8. Mudanças nos termos",
      paragraphs: [
        "Estes termos podem mudar. Quando a mudança for relevante, o app avisará. A data da versão atual aparece no fim deste texto.",
      ],
    },
    {
      heading: "9. Lei aplicável e contato",
      paragraphs: [
        "Estes termos seguem as leis do Brasil.",
        `Dúvidas: ${contact}.`,
      ],
    },
  ],
};

const PRIVACY: LegalDocument = {
  id: "privacy",
  title: "Política de privacidade",
  shortTitle: "Privacidade",
  sections: [
    {
      heading: "1. Quem cuida dos seus dados",
      paragraphs: [
        `O responsável pelo tratamento dos dados (controlador, nos termos da LGPD, Lei 13.709/2018) é ${contact}.`,
      ],
    },
    {
      heading: "2. Sem conta",
      paragraphs: [
        "Sem conta, os dados que você cadastra ficam só no armazenamento do navegador do seu aparelho. Apenas registros técnicos de erro, sem ligação com você, são enviados para ajudar a corrigir problemas.",
      ],
    },
    {
      heading: "3. Que dados guardamos com conta",
      paragraphs: [
        "Cadastro: seu e-mail e sua senha. A senha é guardada de forma criptografada pelo serviço de autenticação; ninguém do MedFlow tem acesso a ela. Também guardamos a data e a versão dos termos que você aceitou.",
        "Dados de estudo que você cadastra: semestres, disciplinas e professores, aulas e horários, locais de prática (nome, endereço e link de mapa), checklists, presença, provas, tópicos, revisões, blocos de estudo e tempo de foco, e as notas do caderno de prática.",
        "Lembretes, se você ativar: o identificador de notificação do navegador, o tipo de aparelho, o fuso horário, suas preferências de lembrete e o registro de envio do resumo diário.",
        "Registros técnicos: nome do evento ou erro, mensagem curta, versão do app e a ligação com a sua conta.",
      ],
    },
    {
      heading: "4. Para que usamos",
      paragraphs: [
        "Para guardar e sincronizar seus dados entre aparelhos, enviar os lembretes que você ativar e corrigir erros do app. A base legal é a execução do serviço que você pediu ao criar a conta e, para os registros técnicos, o legítimo interesse em manter o app funcionando.",
        "Não vendemos dados, não mostramos anúncios e não usamos ferramentas de análise de terceiros.",
      ],
    },
    {
      heading: "5. Onde ficam e com quem são compartilhados",
      paragraphs: [
        "Os dados da conta ficam no Supabase, em servidores na região de São Paulo, Brasil. Uma cópia fica no seu aparelho.",
        "O site é hospedado na Vercel, que pode registrar dados técnicos de acesso, como endereço IP. As notificações passam pelo serviço de push do seu navegador (por exemplo, Apple, Google ou Mozilla).",
        "Esses serviços tratam os dados só para operar o MedFlow.",
      ],
    },
    {
      heading: "6. Dados de pacientes",
      paragraphs: [
        "O MedFlow não foi feito para dados de pacientes. Não registre nome, prontuário, leito ou qualquer informação que identifique alguém.",
      ],
    },
    {
      heading: "7. Por quanto tempo",
      paragraphs: [
        "Seus dados ficam guardados enquanto a conta existir. Em Ajustes > Dados você apaga seus dados de estudo do aparelho e da nuvem. Para excluir o cadastro, peça pelo contato acima; quando a conta é excluída, os registros técnicos deixam de ser ligados a você.",
      ],
    },
    {
      heading: "8. Seus direitos",
      paragraphs: [
        "Pela LGPD, você pode confirmar se tratamos seus dados, acessá-los, corrigi-los, pedir a exclusão, pedir a portabilidade e saber com quem são compartilhados.",
        "No próprio app: corrija qualquer dado na tela em que ele aparece, exporte tudo em Ajustes > Dados > Exportar backup e apague tudo em Ajustes > Dados. Para o resto, escreva para o contato acima.",
        "Você também pode reclamar à Autoridade Nacional de Proteção de Dados (ANPD).",
      ],
    },
    {
      heading: "9. Segurança",
      paragraphs: [
        "A comunicação com o servidor é criptografada (HTTPS) e cada conta só consegue ler os próprios dados. Nenhum sistema é totalmente seguro; se houver um incidente que afete você, avisaremos.",
      ],
    },
    {
      heading: "10. Mudanças nesta política",
      paragraphs: [
        "Esta política pode mudar. Quando a mudança for relevante, o app avisará. A data da versão atual aparece no fim deste texto.",
      ],
    },
  ],
};

export const LEGAL_DOCUMENTS: Readonly<Record<LegalDocumentId, LegalDocument>> = {
  terms: TERMS,
  privacy: PRIVACY,
};

export interface TermsAcceptanceMetadata {
  terms_version: string;
  terms_accepted_at: string;
}

/** Stored in the Supabase user metadata at sign-up as a record of consent. */
export function buildTermsAcceptanceMetadata(acceptedAt: Date): TermsAcceptanceMetadata {
  return {
    terms_version: LEGAL_VERSION,
    terms_accepted_at: acceptedAt.toISOString(),
  };
}

export type TermsAcceptanceStatus = "accepted" | "never-accepted" | "outdated";

/**
 * Where a signed-in account stands against the current terms, read from its
 * Supabase user metadata. Accounts created before the terms existed have no
 * version stored; a version older than LEGAL_VERSION means the terms changed
 * since the user accepted them. Versions are ISO dates, so they compare as text.
 */
export function getTermsAcceptanceStatus(
  metadata: { terms_version?: unknown } | null | undefined,
  currentVersion: string = LEGAL_VERSION,
): TermsAcceptanceStatus {
  const accepted = metadata?.terms_version;
  if (typeof accepted !== "string" || accepted.trim() === "") return "never-accepted";
  return accepted < currentVersion ? "outdated" : "accepted";
}
