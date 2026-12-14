import "fake-indexeddb/auto";
import Dexie from "dexie";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { MedFlowDatabase } from "../../db/medflowDb";
import {
  archiveSemester,
  clearAllData,
  createStudyTopicWithReviews,
  createStudyTopicsWithReviews,
  deleteExam,
  deleteStudyTopic,
  deleteSubject,
  importSemesterBatch,
  logFreeWindowBlockMinutes,
  rescheduleReview,
  resetLocalToSeedOnly,
  resetToSeed,
  saveExam,
  saveFieldNote,
  saveFieldNotes,
  saveFreeWindowBlock,
  saveFreeWindowBlocksBatch,
  savePracticeLocation,
  saveSubject,
  seedIfEmpty,
  setReviewDueDates,
  setClassAttendance,
  toggleChecklistItem,
  toggleReviewCompleted,
  updateSemester,
  updateStudyTopicExam,
  updateSubjectMaxAbsences,
} from "../../db/repository";
import { isUuid } from "../cloudSync";
import { parseScheduleFromTextOrJson } from "../scheduleImporter";

describe("repository & Dexie integration", () => {
  let testDb: MedFlowDatabase;

  beforeEach(() => {
    testDb = new MedFlowDatabase(`medflow_test_${Math.random().toString(36).slice(2)}`);
  });

  afterEach(async () => {
    await testDb.delete();
  });

  it("seeds initial P6A dataset cleanly and idempotently", async () => {
    const refDate = new Date("2026-08-10T09:00:00");
    await seedIfEmpty(testDb, refDate);
    await seedIfEmpty(testDb, refDate);

    expect(await testDb.semesters.count()).toBe(2);
    expect(await testDb.practiceLocations.count()).toBe(4);
    expect(await testDb.subjects.count()).toBe(9);
    expect(await testDb.classes.count()).toBe(13);
    expect(await testDb.fieldNotes.count()).toBe(4);
  });

  it("creates study topic with 3 spaced reviews and toggles completion", async () => {
    await seedIfEmpty(testDb, new Date("2026-08-10T09:00:00"));

    const topic = await createStudyTopicWithReviews(
      {
        semesterId: "sem-p6-2026-2",
        subjectId: "sub-cirurgia-geral",
        title: "Trauma Abdominal",
        studiedAt: "2026-08-10",
      },
      testDb,
    );

    const reviews = await testDb.reviews.where("topicId").equals(topic.id).toArray();
    expect(reviews).toHaveLength(3);
    expect(reviews.every((r) => r.completedAt === null)).toBe(true);

    await toggleReviewCompleted(reviews[0].id, new Date("2026-08-11T12:00:00Z"), testDb);
    const updated = await testDb.reviews.get(reviews[0].id);
    expect(updated?.completedAt).not.toBeNull();
  });

  it("persists checklist toggles per class and date", async () => {
    await seedIfEmpty(testDb, new Date("2026-08-10T09:00:00"));

    const afterAdd = await toggleChecklistItem(
      "cls-sex-emergencia-pratica",
      "2026-08-10",
      "Jaleco branco",
      testDb,
    );
    expect(afterAdd).toEqual(["Jaleco branco"]);

    const afterRemove = await toggleChecklistItem(
      "cls-sex-emergencia-pratica",
      "2026-08-10",
      "Jaleco branco",
      testDb,
    );
    expect(afterRemove).toEqual([]);
  });

  it("parses schedule lines filtering by subgroup and imports new semester batch", async () => {
    await seedIfEmpty(testDb, new Date("2026-08-10T09:00:00"));

    const text = [
      "SEG | 08:00-12:00 | Clínica Médica | Prática | SUBGRUPO 3 | HUCAM | Quinzenal | Dr. Silva",
      "TER | 08:00-12:00 | Clínica Médica | Prática | SUBGRUPO 1 | HUCAM | Quinzenal | Dr. Silva",
      "QUA | 14:00-16:00 | Pediatria | Teórica | TODOS | Sala 101 | Semanal | Dra. Ana",
    ].join("\n");

    const drafts = parseScheduleFromTextOrJson(text, "Subgrupo 3");
    expect(drafts).toHaveLength(2);

    const result = await importSemesterBatch(
      {
        semesterName: "7º Período (2027/1)",
        shortName: "7º Período",
        code: "P7",
        subgroup: "Subgrupo 3",
        weekAStartDate: "2027-02-08",
        archivePrevious: true,
        drafts,
      },
      testDb,
    );

    expect(result.classesCreated).toBe(2);
    expect(result.subjectsCreated).toBe(2);

    const p6 = await testDb.semesters.get("sem-p6-2026-2");
    expect(p6?.isActive).toBe(false);
    expect(p6?.isArchived).toBe(true);

    const p7 = await testDb.semesters.get(result.semester.id);
    expect(p7?.isActive).toBe(true);
  });

  it("clears all tables with clearAllData and restores P6A seed with resetLocalToSeedOnly", async () => {
    const refDate = new Date("2026-08-10T09:00:00");
    await seedIfEmpty(testDb, refDate);
    expect(await testDb.semesters.count()).toBe(2);

    await clearAllData(testDb);

    expect(await testDb.semesters.count()).toBe(0);
    expect(await testDb.practiceLocations.count()).toBe(0);
    expect(await testDb.subjects.count()).toBe(0);
    expect(await testDb.classes.count()).toBe(0);
    expect(await testDb.checklistStates.count()).toBe(0);
    expect(await testDb.exams.count()).toBe(0);
    expect(await testDb.studyTopics.count()).toBe(0);
    expect(await testDb.reviews.count()).toBe(0);
    expect(await testDb.fieldNotes.count()).toBe(0);

    await resetLocalToSeedOnly(testDb, refDate);

    expect(await testDb.semesters.count()).toBe(2);
    expect(await testDb.subjects.count()).toBe(9);
    expect(await testDb.classes.count()).toBe(13);
    expect(await testDb.fieldNotes.count()).toBe(4);
  });

  it("validates updateSemester with schema and blocks archiving the only active semester", async () => {
    await seedIfEmpty(testDb, new Date("2026-08-10T09:00:00"));

    await expect(
      updateSemester("sem-p6-2026-2", { shortName: "A" }, testDb),
    ).rejects.toThrow();

    await expect(archiveSemester("sem-p6-2026-2", testDb)).rejects.toThrow(
      "Não é possível arquivar o único período ativo",
    );
  });

  it("enforces http/https protocol when mapsUrl is provided on practice locations", async () => {
    await expect(
      savePracticeLocation(
        {
          name: "Hospital Teste",
          address: "Rua A, 100",
          mapsUrl: "javascript:alert(1)",
          defaultChecklist: ["Jaleco branco"],
        },
        testDb,
      ),
    ).rejects.toThrow("https://");

    const saved = await savePracticeLocation(
      {
        name: "Hospital Teste",
        address: "Rua A, 100",
        mapsUrl: "",
        defaultChecklist: ["Jaleco branco"],
      },
      testDb,
    );
    expect(saved.mapsUrl).toMatch(/^https:\/\//);
  });

  it("imports drafts into an existing semester (merging subjects and optionally replacing classes)", async () => {
    const refDate = new Date("2026-08-10T09:00:00");
    await seedIfEmpty(testDb, refDate);

    const p6Id = "sem-p6-2026-2";
    const beforeClasses = await testDb.classes.where("semesterId").equals(p6Id).count();
    expect(beforeClasses).toBeGreaterThan(0);

    const drafts = parseScheduleFromTextOrJson(
      [
        "SEG | 08:00-10:00 | Cirurgia Geral | Teórica | TODOS | Sala 301 | Semanal | Dr. Lima",
        "TER | 10:00-12:00 | Dermatologia Clínica | Teórica | TODOS | Sala 302 | Semanal | Dra. Costa",
      ].join("\n"),
      "Subgrupo 3",
    );

    const mergedRes = await importSemesterBatch(
      {
        mode: "existing",
        existingSemesterId: p6Id,
        replaceExistingClasses: false,
        drafts,
      },
      testDb,
    );

    expect(mergedRes.semester.id).toBe(p6Id);
    expect(mergedRes.classesCreated).toBe(2);
    // Reuses Cirurgia Geral, creates Dermatologia Clínica
    expect(mergedRes.subjectsCreated).toBe(1);
    expect(await testDb.classes.where("semesterId").equals(p6Id).count()).toBe(beforeClasses + 2);

    const replacedRes = await importSemesterBatch(
      {
        mode: "existing",
        existingSemesterId: p6Id,
        replaceExistingClasses: true,
        drafts,
      },
      testDb,
    );
    expect(replacedRes.classesCreated).toBe(2);
    expect(await testDb.classes.where("semesterId").equals(p6Id).count()).toBe(2);
  });

  it("creates basic PracticeLocation cards for accented Prática classes and skips Teórica or Sala de aula", async () => {
    const drafts = parseScheduleFromTextOrJson(
      [
        "SEG | 07:00-11:00 | Cirurgia Geral | Prática | SUBGRUPO 3 | CME Aprígio | Sem A | Dr. Silva",
        "TER | 07:00-11:00 | Trauma | Prática | SUBGRUPO 3 | CME Aprígio | Sem B | Dra. Lima",
        "QUI | 08:00-12:00 | APS VI | Prática | SUBGRUPO 3 | UBS Maria Ortiz | Sem A | Dra. Ana",
        "QUA | 14:00-16:00 | Simulação | Prática | SUBGRUPO 3 | Sala de aula | Semanal | Dr. Bruno",
        "SEX | 13:30-15:30 | Otorrinolaringologia | Teórica | TODOS | Auditório Central | Semanal | Dra. Carla",
      ].join("\n"),
      "Subgrupo 3",
    );

    const res = await importSemesterBatch(
      {
        semesterName: "7º Período (2027/1)",
        shortName: "7º Período",
        code: "P7",
        subgroup: "Subgrupo 3",
        weekAStartDate: "2027-02-08",
        archivePrevious: true,
        drafts,
      },
      testDb,
    );

    expect(res.classesCreated).toBe(5);
    expect(res.locationsCreated).toBe(2);

    const locs = await testDb.practiceLocations.toArray();
    const locNames = locs.map((l) => l.name).sort();
    expect(locNames).toEqual(["CME Aprígio", "UBS Maria Ortiz"]);

    const cme = locs.find((l) => l.name === "CME Aprígio");
    expect(cme?.mapsUrl).toContain("https://www.google.com/maps/search/");
    expect(cme?.defaultChecklist.length).toBeGreaterThan(0);

    const importedClasses = await testDb.classes
      .where("semesterId")
      .equals(res.semester.id)
      .toArray();
    const cmeClasses = importedClasses.filter((c) => c.locationId === cme?.id);
    expect(cmeClasses).toHaveLength(2);
    expect(cmeClasses.every((c) => c.classType === "practice")).toBe(true);
  });

  it("sets, updates, and clears class attendance and updates subject maxAbsences", async () => {
    await seedIfEmpty(testDb, new Date("2026-08-10T09:00:00"));
    const firstClass = (await testDb.classes.toArray())[0]!;

    const created = await setClassAttendance(
      {
        semesterId: firstClass.semesterId,
        subjectId: firstClass.subjectId,
        classId: firstClass.id,
        dateKey: "2026-08-17",
        status: "absent",
      },
      testDb,
    );
    expect(created?.status).toBe("absent");
    expect(await testDb.classAttendance.count()).toBe(1);

    const updated = await setClassAttendance(
      {
        semesterId: firstClass.semesterId,
        subjectId: firstClass.subjectId,
        classId: firstClass.id,
        dateKey: "2026-08-17",
        status: "present",
      },
      testDb,
    );
    expect(updated?.id).toBe(created?.id);
    expect(updated?.status).toBe("present");
    expect(await testDb.classAttendance.count()).toBe(1);

    const cleared = await setClassAttendance(
      {
        semesterId: firstClass.semesterId,
        subjectId: firstClass.subjectId,
        classId: firstClass.id,
        dateKey: "2026-08-17",
        status: null,
      },
      testDb,
    );
    expect(cleared).toBeNull();
    expect(await testDb.classAttendance.count()).toBe(0);

    const updatedSub = await updateSubjectMaxAbsences(firstClass.subjectId, 9, testDb);
    expect(updatedSub.maxAbsences).toBe(9);
  });

  it("logs focus minutes per date and batch-creates free window blocks", async () => {
    await seedIfEmpty(testDb, new Date("2026-08-10T09:00:00"));
    const firstSem = (await testDb.semesters.toArray())[0]!;
    const block = await saveFreeWindowBlock(
      {
        semesterId: firstSem.id,
        dayOfWeek: 1,
        startTime: "10:00",
        endTime: "11:00",
        category: "study",
        title: "Bloco teste",
        recurrence: "once",
        dateKey: "2026-08-17",
        subjectId: null,
        studyFormat: "theory",
        examId: null,
        reviewId: null,
        subtypeLabel: "",
        notes: "",
        completedDates: [],
        loggedMinutes: 0,
      },
      testDb,
    );

    await logFreeWindowBlockMinutes(block.id, 25, "2026-08-17", testDb);
    const afterLog = await logFreeWindowBlockMinutes(block.id, 15, "2026-08-18", testDb);
    expect(afterLog?.loggedMinutes).toBe(40);
    expect(afterLog?.focusLogs).toEqual({
      "2026-08-17": 25,
      "2026-08-18": 15,
    });

    const batch = await saveFreeWindowBlocksBatch(
      [
        {
          semesterId: firstSem.id,
          dayOfWeek: 3,
          startTime: "14:00",
          endTime: "15:00",
          category: "study",
          title: "Vespera 1",
          recurrence: "once",
          dateKey: "2026-08-19",
          subjectId: null,
          studyFormat: "questions",
          examId: null,
          reviewId: null,
          subtypeLabel: "",
          notes: "",
          completedDates: [],
          loggedMinutes: 0,
        },
        {
          semesterId: firstSem.id,
          dayOfWeek: 4,
          startTime: "14:00",
          endTime: "15:00",
          category: "study",
          title: "Vespera 2",
          recurrence: "once",
          dateKey: "2026-08-20",
          subjectId: null,
          studyFormat: "flashcards",
          examId: null,
          reviewId: null,
          subtypeLabel: "",
          notes: "",
          completedDates: [],
          loggedMinutes: 0,
        },
      ],
      testDb,
    );
    expect(batch).toHaveLength(2);
    expect(await testDb.freeWindowBlocks.count()).toBe(3);
  });

  it("reschedules a review date and clears completedAt", async () => {
    await seedIfEmpty(testDb, new Date("2026-08-10T09:00:00"));
    const firstSem = (await testDb.semesters.toArray())[0]!;
    const firstSub = (await testDb.subjects.toArray())[0]!;
    const topic = await createStudyTopicWithReviews(
      {
        semesterId: firstSem.id,
        subjectId: firstSub.id,
        title: "Choque Septico",
        studiedAt: "2026-08-10",
      },
      testDb,
    );
    const rev = (await testDb.reviews.where("topicId").equals(topic.id).toArray())[0]!;
    await toggleReviewCompleted(rev.id, new Date("2026-08-11T10:00:00Z"), testDb);

    const updated = await rescheduleReview(rev.id, "2026-08-14", testDb);
    expect(updated?.dueDate).toBe("2026-08-14");
    expect(updated?.completedAt).toBeNull();
  });

  it("creates several topics with their reviews in one go, or none on invalid input", async () => {
    await seedIfEmpty(testDb, new Date("2026-08-10T09:00:00"));
    const sem = (await testDb.semesters.toArray())[0]!;
    const sub = (await testDb.subjects.toArray())[0]!;
    const topicsBefore = await testDb.studyTopics.count();
    const base = { semesterId: sem.id, subjectId: sub.id, studiedAt: "2026-08-10" };

    const created = await createStudyTopicsWithReviews(
      [
        { ...base, title: "Sepse" },
        { ...base, title: "IAM" },
      ],
      testDb,
    );
    expect(created.map((t) => t.title)).toEqual(["Sepse", "IAM"]);
    expect(await testDb.studyTopics.count()).toBe(topicsBefore + 2);
    for (const topic of created) {
      const reviews = await testDb.reviews.where("topicId").equals(topic.id).sortBy("dueDate");
      expect(reviews.map((r) => r.dueDate)).toEqual(["2026-08-11", "2026-08-17", "2026-08-25"]);
    }

    await expect(
      createStudyTopicsWithReviews([{ ...base, title: "AVC" }, { ...base, title: "x" }], testDb),
    ).rejects.toThrow();
    expect(await testDb.studyTopics.count()).toBe(topicsBefore + 2);
  });

  it("moves several reviews at once and keeps their completion state", async () => {
    await seedIfEmpty(testDb, new Date("2026-08-10T09:00:00"));
    const firstSem = (await testDb.semesters.toArray())[0]!;
    const firstSub = (await testDb.subjects.toArray())[0]!;
    const topic = await createStudyTopicWithReviews(
      { semesterId: firstSem.id, subjectId: firstSub.id, title: "Sepse", studiedAt: "2026-08-01" },
      testDb,
    );
    const [d1, d7] = (await testDb.reviews.where("topicId").equals(topic.id).sortBy("dueDate"))!;
    await toggleReviewCompleted(d7!.id, new Date("2026-08-09T10:00:00Z"), testDb);

    const updated = await setReviewDueDates(
      [
        { reviewId: d1!.id, dueDate: "2026-08-12" },
        { reviewId: d7!.id, dueDate: "2026-08-13" },
        { reviewId: "missing", dueDate: "2026-08-14" },
      ],
      testDb,
    );

    expect(updated.map((r) => r.id)).toEqual([d1!.id, d7!.id]);
    expect((await testDb.reviews.get(d1!.id))?.dueDate).toBe("2026-08-12");
    const storedD7 = await testDb.reviews.get(d7!.id);
    expect(storedD7?.dueDate).toBe("2026-08-13");
    expect(storedD7?.completedAt).not.toBeNull();
    await expect(setReviewDueDates([{ reviewId: d1!.id, dueDate: "12/08" }], testDb)).rejects.toThrow();
  });

  it("clears orphaned freeWindowBlocks foreign keys on deleteSubject, deleteExam, and deleteStudyTopic", async () => {
    await seedIfEmpty(testDb, new Date("2026-08-10T09:00:00"));
    const sem = (await testDb.semesters.toArray())[0]!;

    const subA = await saveSubject(
      {
        semesterId: sem.id,
        name: "Cardiologia",
        professor: "Dr. Teste",
        colorToken: "theory",
        targetTopicsCount: 8,
      },
      testDb,
    );
    const subB = await saveSubject(
      {
        semesterId: sem.id,
        name: "Nefrologia",
        professor: "Dra. Teste",
        colorToken: "theory",
        targetTopicsCount: 8,
      },
      testDb,
    );

    const examA = await saveExam(
      {
        semesterId: sem.id,
        subjectId: subA.id,
        title: "P1 Cardio",
        examDate: "2026-08-25",
        examTime: "08:00",
        room: "Sala 1",
      },
      testDb,
    );
    const examB = await saveExam(
      {
        semesterId: sem.id,
        subjectId: subB.id,
        title: "P1 Nefro",
        examDate: "2026-08-26",
        examTime: "08:00",
        room: "Sala 2",
      },
      testDb,
    );

    const topicA = await createStudyTopicWithReviews(
      {
        semesterId: sem.id,
        subjectId: subA.id,
        title: "ICC",
        studiedAt: "2026-08-10",
      },
      testDb,
    );
    const revA = (await testDb.reviews.where("topicId").equals(topicA.id).toArray())[0]!;

    const topicB = await createStudyTopicWithReviews(
      {
        semesterId: sem.id,
        subjectId: subB.id,
        title: "IRA",
        studiedAt: "2026-08-10",
      },
      testDb,
    );
    const revB = (await testDb.reviews.where("topicId").equals(topicB.id).toArray())[0]!;

    const blkExamA = await saveFreeWindowBlock(
      {
        semesterId: sem.id,
        dayOfWeek: 1,
        startTime: "10:00",
        endTime: "11:00",
        category: "study",
        title: "Prep P1 Cardio",
        recurrence: "once",
        dateKey: "2026-08-24",
        subjectId: subA.id,
        studyFormat: "questions",
        examId: examA.id,
        reviewId: null,
        subtypeLabel: "",
        notes: "",
        completedDates: [],
        loggedMinutes: 0,
      },
      testDb,
    );
    const blkTopicA = await saveFreeWindowBlock(
      {
        semesterId: sem.id,
        dayOfWeek: 2,
        startTime: "10:00",
        endTime: "11:00",
        category: "review",
        title: "Rev ICC",
        recurrence: "once",
        dateKey: "2026-08-11",
        subjectId: subA.id,
        studyFormat: "summary",
        examId: null,
        reviewId: revA.id,
        subtypeLabel: "",
        notes: "",
        completedDates: [],
        loggedMinutes: 0,
      },
      testDb,
    );
    const blkFullB = await saveFreeWindowBlock(
      {
        semesterId: sem.id,
        dayOfWeek: 3,
        startTime: "10:00",
        endTime: "11:00",
        category: "study",
        title: "Prep Nefro",
        recurrence: "once",
        dateKey: "2026-08-25",
        subjectId: subB.id,
        studyFormat: "theory",
        examId: examB.id,
        reviewId: revB.id,
        subtypeLabel: "",
        notes: "",
        completedDates: [],
        loggedMinutes: 0,
      },
      testDb,
    );

    await deleteExam(examA.id, testDb);
    expect((await testDb.freeWindowBlocks.get(blkExamA.id))?.examId).toBeNull();
    expect((await testDb.freeWindowBlocks.get(blkExamA.id))?.subjectId).toBe(subA.id);

    await deleteStudyTopic(topicA.id, testDb);
    expect((await testDb.freeWindowBlocks.get(blkTopicA.id))?.reviewId).toBeNull();

    await deleteSubject(subB.id, testDb);
    const afterSubB = await testDb.freeWindowBlocks.get(blkFullB.id);
    expect(afterSubB?.subjectId).toBeNull();
    expect(afterSubB?.examId).toBeNull();
    expect(afterSubB?.reviewId).toBeNull();
  });

  it("remaps all seed IDs to valid UUIDs in resetToSeed and allows saving fieldNotes with empty semesterId", async () => {
    await resetToSeed(testDb, new Date("2026-08-10T09:00:00"));

    const semesters = await testDb.semesters.toArray();
    const subjects = await testDb.subjects.toArray();
    const classes = await testDb.classes.toArray();
    const exams = await testDb.exams.toArray();
    const topics = await testDb.studyTopics.toArray();
    const reviews = await testDb.reviews.toArray();
    const notes = await testDb.fieldNotes.toArray();

    expect(semesters.length).toBeGreaterThan(0);
    for (const item of [
      ...semesters,
      ...subjects,
      ...classes,
      ...exams,
      ...topics,
      ...reviews,
      ...notes,
    ]) {
      expect(isUuid(item.id)).toBe(true);
    }

    const orphanNote = await saveFieldNote(
      {
        semesterId: "",
        subjectId: null,
        locationId: null,
        title: "Nota sem período",
        content: "Texto",
        tags: [],
        researchLater: false,
      },
      testDb,
    );
    expect(orphanNote.semesterId).toBe("");
  });

  it("preserves pre-v3 loggedMinutes into focusLogs on first v3 logFreeWindowBlockMinutes call", async () => {
    await seedIfEmpty(testDb, new Date("2026-08-10T09:00:00"));
    const sem = (await testDb.semesters.toArray())[0]!;

    await testDb.freeWindowBlocks.add({
      id: "legacy-block-1",
      semesterId: sem.id,
      dayOfWeek: 1,
      startTime: "10:00",
      endTime: "11:00",
      category: "study",
      title: "Bloco v2 legado",
      recurrence: "weekly",
      dateKey: null,
      subjectId: null,
      studyFormat: "theory",
      examId: null,
      reviewId: null,
      subtypeLabel: "",
      notes: "",
      completedDates: [],
      loggedMinutes: 30,
      createdAt: "2026-08-10T10:00:00.000Z",
    });

    const updated = await logFreeWindowBlockMinutes("legacy-block-1", 15, "2026-08-17", testDb);
    expect(updated?.loggedMinutes).toBe(45);
    expect(updated?.focusLogs).toEqual({
      "2026-08-10": 30,
      "2026-08-17": 15,
    });
  });

  it("rejects non-finite maxAbsences and invalid dateKey on attendance removal", async () => {
    await seedIfEmpty(testDb, new Date("2026-08-10T09:00:00"));
    const firstClass = (await testDb.classes.toArray())[0]!;

    await expect(updateSubjectMaxAbsences(firstClass.subjectId, Number.NaN, testDb)).rejects.toThrow(
      "limite de faltas válido",
    );

    await expect(
      setClassAttendance(
        {
          semesterId: firstClass.semesterId,
          subjectId: firstClass.subjectId,
          classId: firstClass.id,
          dateKey: "invalid-date",
          status: null,
        },
        testDb,
      ),
    ).rejects.toThrow("Dados inválidos");
  });

  it("upgrades an existing Dexie v2 database to latest cleanly and supports classAttendance writes", async () => {
    const upgradeDbName = `medflow_v2_upgrade_${Math.random().toString(36).slice(2)}`;
    const v2Db = new Dexie(upgradeDbName);
    v2Db.version(1).stores({
      semesters: "id, isActive, isArchived, createdAt",
      practiceLocations: "id, name",
      subjects: "id, semesterId, name",
      classes: "id, semesterId, subjectId, locationId, dayOfWeek, frequency",
      checklistStates: "id, classId, dateKey",
      exams: "id, semesterId, subjectId, examDate",
      studyTopics: "id, semesterId, subjectId, studiedAt",
      reviews: "id, semesterId, topicId, dueDate, completedAt",
      fieldNotes: "id, semesterId, subjectId, locationId, researchLater, createdAt",
    });
    v2Db.version(2).stores({
      semesters: "id, isActive, isArchived, createdAt",
      practiceLocations: "id, name",
      subjects: "id, semesterId, name",
      classes: "id, semesterId, subjectId, locationId, dayOfWeek, frequency",
      checklistStates: "id, classId, dateKey",
      exams: "id, semesterId, subjectId, examDate",
      studyTopics: "id, semesterId, subjectId, studiedAt",
      reviews: "id, semesterId, topicId, dueDate, completedAt",
      fieldNotes: "id, semesterId, subjectId, locationId, researchLater, createdAt",
      freeWindowBlocks: "id, semesterId, dayOfWeek, recurrence, dateKey, subjectId, examId, reviewId",
    });

    await v2Db.open();
    await v2Db.table("semesters").add({
      id: "sem-v2",
      name: "6º Período",
      shortName: "6º Período",
      code: "P6",
      subgroup: "Subgrupo 3",
      weekAStartDate: "2026-08-03",
      isActive: true,
      isArchived: false,
      createdAt: "2026-08-01T08:00:00.000Z",
    });
    await v2Db.table("subjects").add({
      id: "sub-v2",
      semesterId: "sem-v2",
      name: "Cirurgia",
      professor: "Dr. V2",
      colorToken: "theory",
      targetTopicsCount: 10,
    });
    await v2Db.table("classes").add({
      id: "cls-v2",
      semesterId: "sem-v2",
      subjectId: "sub-v2",
      locationId: null,
      dayOfWeek: 1,
      startTime: "08:00",
      endTime: "10:00",
      classType: "theory",
      groupLabel: "TODOS",
      frequency: "weekly",
      roomOrObs: "Sala 1",
    });
    await v2Db.table("freeWindowBlocks").add({
      id: "blk-v2",
      semesterId: "sem-v2",
      dayOfWeek: 2,
      startTime: "14:00",
      endTime: "15:00",
      category: "study",
      title: "Bloco V2",
      recurrence: "once",
      dateKey: "2026-08-11",
      subjectId: "sub-v2",
      studyFormat: "theory",
      examId: null,
      reviewId: null,
      subtypeLabel: "",
      notes: "",
      completedDates: [],
      loggedMinutes: 25,
      createdAt: "2026-08-10T10:00:00.000Z",
    });
    v2Db.close();

    const v3Db = new MedFlowDatabase(upgradeDbName);
    try {
      await v3Db.open();
      expect(v3Db.verno).toBe(4);
      expect((await v3Db.subjects.get("sub-v2"))?.maxAbsences).toBeUndefined();
      expect((await v3Db.freeWindowBlocks.get("blk-v2"))?.loggedMinutes).toBe(25);

      const att = await setClassAttendance(
        {
          semesterId: "sem-v2",
          subjectId: "sub-v2",
          classId: "cls-v2",
          dateKey: "2026-08-10",
          status: "present",
        },
        v3Db,
      );
      expect(att?.status).toBe("present");
      expect(await v3Db.classAttendance.count()).toBe(1);
    } finally {
      await v3Db.delete();
    }
  });

  it("persists the practice day and the needs-review flag of a field note", async () => {
    const withFields = await saveFieldNote(
      {
        semesterId: "",
        subjectId: null,
        locationId: null,
        title: "Nota rápida",
        content: "",
        tags: [],
        researchLater: false,
        practiceDate: "2026-12-16",
        needsReview: true,
      },
      testDb,
    );
    expect(await testDb.fieldNotes.get(withFields.id)).toMatchObject({
      practiceDate: "2026-12-16",
      needsReview: true,
    });

    const plain = await saveFieldNote(
      { semesterId: "", subjectId: null, locationId: null, title: "Sem data", content: "", tags: [], researchLater: false },
      testDb,
    );
    expect(await testDb.fieldNotes.get(plain.id)).toMatchObject({ practiceDate: null, needsReview: false });
  });

  it("saves a batch of field notes all or nothing", async () => {
    const valid = { semesterId: "", subjectId: null, locationId: null, content: "", tags: [], researchLater: false };
    await expect(
      saveFieldNotes([{ ...valid, title: "Resumo" }, { ...valid, title: "?" }], testDb),
    ).rejects.toThrow();
    expect(await testDb.fieldNotes.count()).toBe(0);

    const saved = await saveFieldNotes([{ ...valid, title: "Resumo" }, { ...valid, title: "Dúvida" }], testDb);
    expect(saved).toHaveLength(2);
    expect(await testDb.fieldNotes.count()).toBe(2);
  });

  it("persists study topic examId, updates it, and clears it when the exam is deleted", async () => {
    await seedIfEmpty(testDb, new Date("2026-08-10T09:00:00"));
    const [subject] = await testDb.subjects.toArray();
    const exam = await saveExam(
      {
        semesterId: subject.semesterId,
        subjectId: subject.id,
        title: "P1 Teste",
        examDate: "2026-08-28",
        examTime: "08:00",
        room: "Sala 1",
      },
      testDb,
    );

    const [created] = await createStudyTopicsWithReviews(
      [{ semesterId: subject.semesterId, subjectId: subject.id, examId: exam.id, title: "Glomerulopatias", studiedAt: "2026-08-10" }],
      testDb,
    );
    expect(created?.examId).toBe(exam.id);

    const unlinked = await updateStudyTopicExam(created!.id, null, testDb);
    expect(unlinked?.examId).toBeNull();

    const relinked = await updateStudyTopicExam(created!.id, exam.id, testDb);
    expect(relinked?.examId).toBe(exam.id);

    await deleteExam(exam.id, testDb);
    expect((await testDb.studyTopics.get(created!.id))?.examId).toBeNull();
  });

});
