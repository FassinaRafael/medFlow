import Dexie, { type Table } from "dexie";
import type {
  ChecklistState,
  ClassSession,
  Exam,
  FieldNote,
  PracticeLocation,
  Semester,
  SpacedReview,
  StudyTopic,
  Subject,
} from "../types/domain";

export class MedFlowDatabase extends Dexie {
  semesters!: Table<Semester, string>;
  practiceLocations!: Table<PracticeLocation, string>;
  subjects!: Table<Subject, string>;
  classes!: Table<ClassSession, string>;
  checklistStates!: Table<ChecklistState, string>;
  exams!: Table<Exam, string>;
  studyTopics!: Table<StudyTopic, string>;
  reviews!: Table<SpacedReview, string>;
  fieldNotes!: Table<FieldNote, string>;

  constructor(name = "medflow_db") {
    super(name);
    this.version(1).stores({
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
  }
}

export const db = new MedFlowDatabase();
