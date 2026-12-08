import { addDays, toDateKey } from "../lib/dateUtils";
import type {
  ClassSession,
  Exam,
  FieldNote,
  FreeWindowBlock,
  PracticeLocation,
  Semester,
  SpacedReview,
  StudyTopic,
  Subject,
} from "../types/domain";

export interface SeedPayload {
  semesters: Semester[];
  practiceLocations: PracticeLocation[];
  subjects: Subject[];
  classes: ClassSession[];
  exams: Exam[];
  studyTopics: StudyTopic[];
  reviews: SpacedReview[];
  fieldNotes: FieldNote[];
  freeWindowBlocks: FreeWindowBlock[];
}

export const SEED_SEMESTER_P6_ID = "sem-p6-2026-2";
export const SEED_SEMESTER_P5_ID = "sem-p5-2026-1";

export function buildInitialSeed(referenceDate = new Date()): SeedPayload {
  const todayKey = toDateKey(referenceDate);

  const semesters: Semester[] = [
    {
      id: SEED_SEMESTER_P6_ID,
      name: "6º Período (2026/2)",
      shortName: "6º Período",
      code: "P6",
      subgroup: "Subgrupo 3",
      weekAStartDate: "2026-08-03",
      isActive: true,
      isArchived: false,
      createdAt: "2026-08-01T08:00:00.000Z",
    },
    {
      id: SEED_SEMESTER_P5_ID,
      name: "5º Período (2026/1)",
      shortName: "5º Período",
      code: "P5",
      subgroup: "Subgrupo 3",
      weekAStartDate: "2026-02-09",
      isActive: false,
      isArchived: true,
      createdAt: "2026-02-01T08:00:00.000Z",
    },
  ];

  const practiceLocations: PracticeLocation[] = [
    {
      id: "loc-upa-castelandia",
      name: "UPA Castelândia",
      address: "Av. Nossa Senhora dos Navegantes, s/n · Castelândia, Serra - ES",
      mapsUrl:
        "https://www.google.com/maps/search/?api=1&query=UPA+Castelandia+Serra+ES",
      defaultChecklist: [
        "Jaleco branco",
        "Estetoscópio",
        "Carimbo e caneta",
        "Sapato fechado / crachá da faculdade",
      ],
    },
    {
      id: "loc-ubs-maria-ortiz",
      name: "UBS Maria Ortiz",
      address: "Rua Prof. Fernando Duarte Rabelo, s/n · Maria Ortiz, Vitória - ES",
      mapsUrl:
        "https://www.google.com/maps/search/?api=1&query=UBS+Maria+Ortiz+Vitoria+ES",
      defaultChecklist: [
        "Jaleco branco",
        "Estetoscópio e esfigmomanômetro",
        "Crachá da faculdade e carimbo",
      ],
    },
    {
      id: "loc-cme-aprigio",
      name: "CME Aprígio",
      address: "Centro Médico Especializado Aprígio da Silva · Vitória - ES",
      mapsUrl:
        "https://www.google.com/maps/search/?api=1&query=CME+Aprigio+Vitoria+ES",
      defaultChecklist: [
        "Pijama cirúrgico / jaleco",
        "Touca e máscara cirúrgica",
        "Crachá da faculdade",
        "Sapato fechado",
      ],
    },
    {
      id: "loc-cithabs",
      name: "CITHABS",
      address: "Centro Integrado de Atenção à Saúde · Vitória - ES",
      mapsUrl:
        "https://www.google.com/maps/search/?api=1&query=CITHABS+Multivix+Vitoria+ES",
      defaultChecklist: [
        "Jaleco branco",
        "Crachá da faculdade",
        "Caderno de anotações clínicas",
      ],
    },
  ];

  const subjects: Subject[] = [
    {
      id: "sub-cirurgia-geral",
      semesterId: SEED_SEMESTER_P6_ID,
      name: "Cirurgia Geral",
      professor: "Alana Paterli",
      colorToken: "theory",
      targetTopicsCount: 14,
      maxAbsences: 6,
    },
    {
      id: "sub-emergencia",
      semesterId: SEED_SEMESTER_P6_ID,
      name: "Medicina de Emergência",
      professor: "Tammer Ferreira Zogheib",
      colorToken: "practice",
      targetTopicsCount: 18,
      maxAbsences: 5,
    },
    {
      id: "sub-integracao-clinica",
      semesterId: SEED_SEMESTER_P6_ID,
      name: "Integração Clínica",
      professor: "Leticia Dalvi",
      colorToken: "theory",
      targetTopicsCount: 10,
      maxAbsences: 4,
    },
    {
      id: "sub-pic",
      semesterId: SEED_SEMESTER_P6_ID,
      name: "PIC",
      professor: "José Lucas Souza Ramos",
      colorToken: "theory",
      targetTopicsCount: 8,
      maxAbsences: 4,
    },
    {
      id: "sub-cirurgia-especializada",
      semesterId: SEED_SEMESTER_P6_ID,
      name: "Cirurgia Especializada",
      professor: "Helena / Clauder",
      colorToken: "theory",
      targetTopicsCount: 12,
      maxAbsences: 5,
    },
    {
      id: "sub-aps-vi",
      semesterId: SEED_SEMESTER_P6_ID,
      name: "APS VI",
      professor: "Marina Broschetti",
      colorToken: "practice",
      targetTopicsCount: 10,
      maxAbsences: 6,
    },
    {
      id: "sub-to",
      semesterId: SEED_SEMESTER_P6_ID,
      name: "TO",
      professor: "Mauricio Guerra",
      colorToken: "practice",
      targetTopicsCount: 8,
      maxAbsences: 4,
    },
    {
      id: "sub-diagnostico-imagem",
      semesterId: SEED_SEMESTER_P6_ID,
      name: "Diagnóstico por Imagem",
      professor: "Ernesto",
      colorToken: "theory",
      targetTopicsCount: 10,
      maxAbsences: 4,
    },
    {
      id: "sub-otorrino",
      semesterId: SEED_SEMESTER_P6_ID,
      name: "Otorrinolaringologia",
      professor: "Gustavo Rossoni",
      colorToken: "theory",
      targetTopicsCount: 8,
      maxAbsences: 4,
    },
  ];

  // 13 seed classes from Section 5 (P6A 2026/2, Subgrupo 3 + Todos)
  const classes: ClassSession[] = [
    {
      id: "cls-seg-cirurgia-pratica",
      semesterId: SEED_SEMESTER_P6_ID,
      subjectId: "sub-cirurgia-geral",
      locationId: "loc-cme-aprigio",
      dayOfWeek: 1,
      startTime: "07:00",
      endTime: "11:00",
      classType: "practice",
      groupLabel: "SUBGRUPO 3/4",
      frequency: "week_a",
      roomOrObs: "CME Aprígio",
      professorOverride: "Deolindo Sarmenghi Filho",
    },
    {
      id: "cls-seg-emergencia-teorica",
      semesterId: SEED_SEMESTER_P6_ID,
      subjectId: "sub-emergencia",
      locationId: null,
      dayOfWeek: 1,
      startTime: "13:30",
      endTime: "15:30",
      classType: "theory",
      groupLabel: "TODOS - 6A",
      frequency: "weekly",
      roomOrObs: "Sala de aula",
      professorOverride: "Tammer Ferreira Zogheib",
    },
    {
      id: "cls-seg-integracao",
      semesterId: SEED_SEMESTER_P6_ID,
      subjectId: "sub-integracao-clinica",
      locationId: null,
      dayOfWeek: 1,
      startTime: "16:30",
      endTime: "18:30",
      classType: "theory",
      groupLabel: "TODOS DO 6A",
      frequency: "weekly",
      roomOrObs: "Sala de aula",
      professorOverride: "Leticia Dalvi",
    },
    {
      id: "cls-ter-pic",
      semesterId: SEED_SEMESTER_P6_ID,
      subjectId: "sub-pic",
      locationId: null,
      dayOfWeek: 2,
      startTime: "15:30",
      endTime: "17:30",
      classType: "theory",
      groupLabel: "TODOS DO P6",
      frequency: "week_a",
      roomOrObs: "Sala de aula",
      professorOverride: "José Lucas Souza Ramos",
    },
    {
      id: "cls-ter-cirurgia-espec",
      semesterId: SEED_SEMESTER_P6_ID,
      subjectId: "sub-cirurgia-especializada",
      locationId: null,
      dayOfWeek: 2,
      startTime: "17:30",
      endTime: "18:30",
      classType: "theory",
      groupLabel: "TODOS - P6",
      frequency: "weekly",
      roomOrObs: "Sala de aula",
      professorOverride: "Helena / Clauder",
    },
    {
      id: "cls-ter-aps-teorica",
      semesterId: SEED_SEMESTER_P6_ID,
      subjectId: "sub-aps-vi",
      locationId: null,
      dayOfWeek: 2,
      startTime: "18:30",
      endTime: "20:30",
      classType: "theory",
      groupLabel: "TODOS do P6",
      frequency: "weekly",
      roomOrObs: "Sala de aula",
      professorOverride: "Marina Broschetti",
    },
    {
      id: "cls-qua-to-pratica",
      semesterId: SEED_SEMESTER_P6_ID,
      subjectId: "sub-to",
      locationId: "loc-cithabs",
      dayOfWeek: 3,
      startTime: "08:00",
      endTime: "11:00",
      classType: "practice",
      groupLabel: "SUBGRUPO 3 e 4",
      frequency: "weekly",
      roomOrObs: "CITHABS",
      professorOverride: "Mauricio Guerra",
    },
    {
      id: "cls-qua-diag-imagem",
      semesterId: SEED_SEMESTER_P6_ID,
      subjectId: "sub-diagnostico-imagem",
      locationId: null,
      dayOfWeek: 3,
      startTime: "14:00",
      endTime: "16:00",
      classType: "theory",
      groupLabel: "TODOS DO P6",
      frequency: "weekly",
      roomOrObs: "Não informado",
      professorOverride: "Ernesto",
    },
    {
      id: "cls-qua-cirurgia-vascular",
      semesterId: SEED_SEMESTER_P6_ID,
      subjectId: "sub-cirurgia-especializada",
      locationId: null,
      dayOfWeek: 3,
      startTime: "16:30",
      endTime: "17:30",
      classType: "theory",
      groupLabel: "TODOS DO P6",
      frequency: "weekly",
      roomOrObs: "Sala de aula (Cirurgia vascular)",
      professorOverride: "Alana Paterli",
    },
    {
      id: "cls-qua-cirurgia-geral-teorica",
      semesterId: SEED_SEMESTER_P6_ID,
      subjectId: "sub-cirurgia-geral",
      locationId: null,
      dayOfWeek: 3,
      startTime: "17:30",
      endTime: "19:30",
      classType: "theory",
      groupLabel: "TODOS DO P6",
      frequency: "weekly",
      roomOrObs: "Sala de aula",
      professorOverride: "Alana Paterli",
    },
    {
      id: "cls-qui-aps-pratica",
      semesterId: SEED_SEMESTER_P6_ID,
      subjectId: "sub-aps-vi",
      locationId: "loc-ubs-maria-ortiz",
      dayOfWeek: 4,
      startTime: "08:00",
      endTime: "12:00",
      classType: "practice",
      groupLabel: "SUBGRUPO 3/4",
      frequency: "week_a",
      roomOrObs: "UBS Maria Ortiz",
      professorOverride: "Marina Broschetti",
    },
    {
      id: "cls-sex-emergencia-pratica",
      semesterId: SEED_SEMESTER_P6_ID,
      subjectId: "sub-emergencia",
      locationId: "loc-upa-castelandia",
      dayOfWeek: 5,
      startTime: "08:00",
      endTime: "12:00",
      classType: "practice",
      groupLabel: "SUBGRUPO 4/3",
      frequency: "week_a",
      roomOrObs: "UPA Castelândia",
      professorOverride: "Deborah Dellabianca Bento",
    },
    {
      id: "cls-sex-otorrino",
      semesterId: SEED_SEMESTER_P6_ID,
      subjectId: "sub-otorrino",
      locationId: null,
      dayOfWeek: 5,
      startTime: "13:30",
      endTime: "15:30",
      classType: "theory",
      groupLabel: "TODOS - 6A",
      frequency: "weekly",
      roomOrObs: "Não informado",
      professorOverride: "Gustavo Rossoni",
    },
  ];

  const exams: Exam[] = [
    {
      id: "exam-p1-cirurgia",
      semesterId: SEED_SEMESTER_P6_ID,
      subjectId: "sub-cirurgia-geral",
      title: "P1 Cirurgia Geral",
      examDate: addDays(todayKey, 6),
      examTime: "08:00",
      room: "Sala 102",
    },
    {
      id: "exam-p1-emergencia",
      semesterId: SEED_SEMESTER_P6_ID,
      subjectId: "sub-emergencia",
      title: "P1 Medicina de Emergência",
      examDate: addDays(todayKey, 14),
      examTime: "13:30",
      room: "Auditório B",
    },
    {
      id: "exam-p1-imagem",
      semesterId: SEED_SEMESTER_P6_ID,
      subjectId: "sub-diagnostico-imagem",
      title: "P1 Diag. por Imagem",
      examDate: addDays(todayKey, 21),
      examTime: "10:00",
      room: "Sala 204",
    },
  ];

  // Study topics & spaced reviews (2 reviews due today, plus completed history)
  const sevenDaysAgo = addDays(todayKey, -7);
  const oneDayAgo = addDays(todayKey, -1);
  const tenDaysAgo = addDays(todayKey, -10);

  const studyTopics: StudyTopic[] = [
    {
      id: "top-abdome-agudo",
      semesterId: SEED_SEMESTER_P6_ID,
      subjectId: "sub-cirurgia-geral",
      title: "Abdome Agudo Inflamatório",
      studiedAt: sevenDaysAgo,
    },
    {
      id: "top-sepse",
      semesterId: SEED_SEMESTER_P6_ID,
      subjectId: "sub-emergencia",
      title: "Manejo de Sepse na Emergência",
      studiedAt: oneDayAgo,
    },
    {
      id: "top-sca",
      semesterId: SEED_SEMESTER_P6_ID,
      subjectId: "sub-emergencia",
      title: "Síndrome Coronariana Aguda (IAMCSST)",
      studiedAt: tenDaysAgo,
    },
    {
      id: "top-hernias",
      semesterId: SEED_SEMESTER_P6_ID,
      subjectId: "sub-cirurgia-geral",
      title: "Hérnias da Parede Abdominal",
      studiedAt: tenDaysAgo,
    },
    {
      id: "top-rx-torax",
      semesterId: SEED_SEMESTER_P6_ID,
      subjectId: "sub-diagnostico-imagem",
      title: "Padrões Radiológicos em Tórax",
      studiedAt: tenDaysAgo,
    },
    {
      id: "top-otite",
      semesterId: SEED_SEMESTER_P6_ID,
      subjectId: "sub-otorrino",
      title: "Otite Média Aguda e Crônica",
      studiedAt: tenDaysAgo,
    },
    {
      id: "top-vascular",
      semesterId: SEED_SEMESTER_P6_ID,
      subjectId: "sub-cirurgia-especializada",
      title: "Insuficiência Arterial Periférica",
      studiedAt: tenDaysAgo,
    },
  ];

  const reviews: SpacedReview[] = [
    // Abdome Agudo (studied 7 days ago -> D+1 completed, D+7 due TODAY, D+15 future)
    {
      id: "rev-abdome-1",
      semesterId: SEED_SEMESTER_P6_ID,
      topicId: "top-abdome-agudo",
      intervalDays: 1,
      dueDate: addDays(sevenDaysAgo, 1),
      completedAt: `${addDays(sevenDaysAgo, 1)}T19:00:00.000Z`,
    },
    {
      id: "rev-abdome-7",
      semesterId: SEED_SEMESTER_P6_ID,
      topicId: "top-abdome-agudo",
      intervalDays: 7,
      dueDate: todayKey,
      completedAt: null,
    },
    {
      id: "rev-abdome-15",
      semesterId: SEED_SEMESTER_P6_ID,
      topicId: "top-abdome-agudo",
      intervalDays: 15,
      dueDate: addDays(sevenDaysAgo, 15),
      completedAt: null,
    },
    // Sepse (studied yesterday -> D+1 due TODAY, D+7 and D+15 future)
    {
      id: "rev-sepse-1",
      semesterId: SEED_SEMESTER_P6_ID,
      topicId: "top-sepse",
      intervalDays: 1,
      dueDate: todayKey,
      completedAt: null,
    },
    {
      id: "rev-sepse-7",
      semesterId: SEED_SEMESTER_P6_ID,
      topicId: "top-sepse",
      intervalDays: 7,
      dueDate: addDays(oneDayAgo, 7),
      completedAt: null,
    },
    {
      id: "rev-sepse-15",
      semesterId: SEED_SEMESTER_P6_ID,
      topicId: "top-sepse",
      intervalDays: 15,
      dueDate: addDays(oneDayAgo, 15),
      completedAt: null,
    },
    // Completed reviews for SCA
    {
      id: "rev-sca-1",
      semesterId: SEED_SEMESTER_P6_ID,
      topicId: "top-sca",
      intervalDays: 1,
      dueDate: addDays(tenDaysAgo, 1),
      completedAt: `${addDays(tenDaysAgo, 1)}T20:00:00.000Z`,
    },
    {
      id: "rev-sca-7",
      semesterId: SEED_SEMESTER_P6_ID,
      topicId: "top-sca",
      intervalDays: 7,
      dueDate: addDays(tenDaysAgo, 7),
      completedAt: `${addDays(tenDaysAgo, 7)}T20:00:00.000Z`,
    },
    {
      id: "rev-sca-15",
      semesterId: SEED_SEMESTER_P6_ID,
      topicId: "top-sca",
      intervalDays: 15,
      dueDate: addDays(tenDaysAgo, 15),
      completedAt: null,
    },
  ];

  // 4 Field Notes (3 in P6, 1 in P5) matching Stitch Screen 4
  const fieldNotes: FieldNote[] = [
    {
      id: "note-dor-toracica",
      semesterId: SEED_SEMESTER_P6_ID,
      subjectId: "sub-emergencia",
      locationId: "loc-upa-castelandia",
      title: "Conduta inicial em dor torácica típica",
      content:
        "ECG em até 10 min na admissão, solicitar troponina seriada (0h e 3h) e checar contraindicações antes de nitrato.",
      tags: ["conduta", "pesquisar"],
      researchLater: true,
      createdAt: "2026-09-04T10:30:00.000Z",
    },
    {
      id: "note-anti-hipertensivo",
      semesterId: SEED_SEMESTER_P6_ID,
      subjectId: "sub-aps-vi",
      locationId: "loc-ubs-maria-ortiz",
      title: "Ajuste de anti-hipertensivo em idoso frágil",
      content:
        "Alvo pressórico menos restritivo para evitar hipotensão ortostática e risco de quedas na atenção primária.",
      tags: ["aps", "farmacologia"],
      researchLater: false,
      createdAt: "2026-08-28T11:15:00.000Z",
    },
    {
      id: "note-paramentacao-sutura",
      semesterId: SEED_SEMESTER_P6_ID,
      subjectId: "sub-cirurgia-geral",
      locationId: "loc-cme-aprigio",
      title: "Paramentação e técnica de sutura simples",
      content:
        "Revisar sequência de escovação cirúrgica e espaçamento uniforme dos pontos em pele com fio nylon 4-0.",
      tags: ["cirurgia", "procedimento"],
      researchLater: false,
      createdAt: "2026-08-19T09:40:00.000Z",
    },
    {
      id: "note-hemocultura-p5",
      semesterId: SEED_SEMESTER_P5_ID,
      subjectId: null,
      locationId: "loc-cithabs",
      title: "Coleta de hemoculturas em paciente febril",
      content:
        "Dois pares de frascos (aeróbio e anaeróbio) em sítios distintos antes do início do antibiótico empírico.",
      tags: ["infectologia", "rotina"],
      researchLater: false,
      createdAt: "2026-05-12T10:20:00.000Z",
    },
  ];

  return {
    semesters,
    practiceLocations,
    subjects,
    classes,
    exams,
    studyTopics,
    reviews,
    fieldNotes,
    freeWindowBlocks: [],
  };
}
