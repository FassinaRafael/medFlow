import { useEffect, useMemo, useRef, useState } from "react";
import type { User } from "@supabase/supabase-js";
import { useLiveQuery } from "dexie-react-hooks";
import { useFocusTimer } from "./hooks/useFocusTimer";
import { useNow } from "./hooks/useNow";
import { m } from "motion/react";
import { AttendanceHistorySheet } from "./components/AttendanceHistorySheet";
import { AuthModal } from "./components/AuthModal";
import { TermsAcceptanceGate } from "./components/TermsAcceptanceGate";
import { BottomTabBar } from "./components/BottomTabBar";
import { ClassDetailSheet } from "./components/ClassDetailSheet";
import { ClassFormModal } from "./components/ClassFormModal";
import { ExamModal } from "./components/ExamModal";
import { ExamPrepSheet } from "./components/ExamPrepSheet";
import { FieldNoteModal, type FieldNoteDefaultContext } from "./components/FieldNoteModal";
import { FloatingFocusBar } from "./components/FloatingFocusBar";
import { GlobalSearchModal } from "./components/GlobalSearchModal";
import { PracticeDebriefSheet } from "./components/practice/PracticeDebriefSheet";
import { PracticeDebriefPrompt } from "./components/today/PracticeDebriefPrompt";
import { buildQuickNote } from "./lib/debriefEngine";
import { dismissDebrief, readDismissedDebriefs } from "./lib/debriefPrefs";
import type { FieldNotePayload } from "./lib/fieldNoteDraft";
import {
  debriefKey,
  selectDebriefPrompt,
  practiceForQuickCapture,
  selectFeaturedPractice,
  type FeaturedPractice,
} from "./lib/practiceTabEngine";
import { FreeWindowPlannerSheet } from "./components/FreeWindowPlannerSheet";
import { LocationModal } from "./components/LocationModal";
import { OnboardingTourModal } from "./components/OnboardingTourModal";
import {
  computeGettingStarted,
  hasOwnSchedule as computeHasOwnSchedule,
  isDemoSemester,
  shouldAutoOpenOnboarding,
} from "./lib/onboardingEngine";
import { useGettingStartedPrefs } from "./lib/gettingStartedPrefs";
import { buildBackupFileName, downloadJsonFile } from "./lib/backupExport";
import type { SettingsSectionId } from "./lib/settingsSections";
import { GettingStartedCard } from "./components/GettingStartedCard";
import { FirstUseHintsProvider, useFirstUseHintsState } from "./hooks/useFirstUseHints";
import { SemesterModal } from "./components/SemesterModal";
import { SidebarNav } from "./components/SidebarNav";
import { Skeleton, SkeletonGroup } from "./components/Skeleton";
import { StudyTopicModal } from "./components/StudyTopicModal";
import { SubjectModal } from "./components/SubjectModal";
import { ToastBanner, type ToastAction, type ToastMessage } from "./components/ToastBanner";
import { deleteWithSnapshot, restoreDeletionSnapshot, type DeletionTarget } from "./db/deletionUndo";
import { applyReviewRating, restoreReview } from "./db/reviewRating";
import type { ReviewRating } from "./lib/studyEngine";
import { db } from "./db/medflowDb";
import {
  activateSemester,
  archiveSemester,
  clearAllData,
  createSemester,
  createStudyTopicsWithReviews,
  deleteFreeWindowBlock,
  importSemesterBatch,
  logFreeWindowBlockMinutes,
  resetLocalToSeedOnly,
  resetToSeed,
  rescheduleReview,
  setReviewDueDates,
  saveClassSession,
  saveExam,
  saveFieldNote,
  saveFieldNotes,
  saveFreeWindowBlock,
  saveFreeWindowBlocksBatch,
  savePracticeLocation,
  saveSubject,
  seedIfEmpty,
  setClassAttendance,
  toggleChecklistItem,
  toggleFreeWindowBlockCompleted,
  toggleReviewCompleted,
  updateSemester,
  updateStudyTopicExam,
  updateSubjectMaxAbsences,
  exportBackupJson,
  restoreBackupSnapshot,
} from "./db/repository";
import {
  computeSubjectAttendanceStats,
  getAttendanceForOccurrence,
} from "./lib/attendanceEngine";
import { shareOrCopyText } from "./lib/clipboardUtils";
import {
  applyAppBadge,
  readReminderEnvironment,
  readReminderPrefs,
  writeReminderPrefs,
  type ReminderPrefs,
} from "./lib/notificationSupport";
import { buildDailyDigest } from "./lib/reminderEngine";
import { isPushNavigateMessage, resolveTabFromUrl } from "./lib/pushPayload";
import { disablePushOnDevice, refreshPushSubscription } from "./lib/pushSubscription";
import { getTermsAcceptanceStatus } from "./lib/legalDocuments";
import {
  pullCloudToLocal,
  resetCloudSyncState,
  subscribeCloudSyncState,
  syncOnSignIn,
  type CloudSyncState,
} from "./lib/cloudSync";
import { formatErrorMessage } from "./lib/errorUtils";
import {
  addDays,
  formatShortPtDate,
  getIsoWeekday,
  getWeekdayMediumName,
  minutesToTime,
  toDateKey,
} from "./lib/dateUtils";
import { suggestNextFreeBlockForReview } from "./lib/examPrepEngine";
import { placeReviewInWindow } from "./lib/gradePendingsEngine";
import { DAILY_FOCUS_GOAL_MINUTES } from "./lib/progressEngine";
import { computeWeekParity, invertWeekParity } from "./lib/scheduleEngine";
import { formatScheduleForSharing } from "./lib/scheduleImporter";
import { getDueReviewsForDate, getPendingReviewsCount, sortUpcomingExams } from "./lib/studyEngine";
import { planOverdueRedistribution } from "./lib/overdueReviewsEngine";
import { getNextPendingReviewForTopic } from "./lib/reviewGuide";
import { logAppEvent } from "./lib/appLogger";
import { EASE_CLINICAL } from "./lib/motion";
import { isSupabaseConfigured, supabase } from "./lib/supabaseClient";
import {
  applyThemePreference,
  readThemePreference,
  subscribeSystemThemeChange,
  type ThemePreference,
} from "./lib/theme";
import { ImportScheduleScreen } from "./screens/ImportScheduleScreen";
import { PracticeNotesScreen } from "./screens/PracticeNotesScreen";
import { ScheduleScreen } from "./screens/ScheduleScreen";
import { SettingsScreen } from "./screens/SettingsScreen";
import { StudiesScreen } from "./screens/StudiesScreen";
import { TodayScreen } from "./screens/TodayScreen";
import type {
  AppOverlayView,
  AppTab,
  AttendanceStatus,
  ClassSession,
  DayOfWeek,
  Exam,
  FieldNote,
  FreeWindowContext,
  PracticeLocation,
  Semester,
  SpacedReview,
  Subject,
  WeekParity,
} from "./types/domain";

const ONBOARDING_STORAGE_KEY = "medflow_onboarding_completed_v1";
const SELECTED_SEMESTER_STORAGE_KEY = "medflow_selected_semester_v1";
const WEEK_PARITY_OVERRIDES_STORAGE_KEY = "medflow_week_parity_overrides_v1";
const DAILY_FOCUS_GOAL_STORAGE_KEY = "medflow_daily_focus_goal_minutes_v1";

function readStoredDailyFocusGoal(): number {
  try {
    const raw = window.localStorage.getItem(DAILY_FOCUS_GOAL_STORAGE_KEY);
    const parsed = raw ? Number.parseInt(raw, 10) : Number.NaN;
    if (Number.isFinite(parsed) && parsed >= 15 && parsed <= 480) {
      return parsed;
    }
    return DAILY_FOCUS_GOAL_MINUTES;
  } catch {
    return DAILY_FOCUS_GOAL_MINUTES;
  }
}

function readStoredSelectedSemesterId(): string | null {
  try {
    return window.localStorage.getItem(SELECTED_SEMESTER_STORAGE_KEY) || null;
  } catch {
    return null;
  }
}

function readStoredWeekParityOverrides(): Record<string, WeekParity> {
  try {
    const raw = window.localStorage.getItem(WEEK_PARITY_OVERRIDES_STORAGE_KEY);
    if (!raw) return {};
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
    const result: Record<string, WeekParity> = {};
    for (const [key, val] of Object.entries(parsed)) {
      if (val === "week_a" || val === "week_b") {
        result[key] = val;
      }
    }
    return result;
  } catch {
    return {};
  }
}

export function App() {
  const [seeded, setSeeded] = useState(false);
  const [dailyGoalMinutes, setDailyGoalMinutes] = useState<number>(readStoredDailyFocusGoal);
  // Notification clicks open "/?tab=<tab>" (see src/sw.ts).
  const [activeTab, setActiveTab] = useState<AppTab>(() =>
    typeof window === "undefined" ? "hoje" : (resolveTabFromUrl(window.location.href) ?? "hoje"),
  );
  const [overlay, setOverlay] = useState<AppOverlayView>("none");
  const [settingsInitialSection, setSettingsInitialSection] = useState<
    SettingsSectionId | undefined
  >(undefined);
  /** Opens "Ajustes e Gestão", optionally straight into one category. */
  const openSettings = (section?: SettingsSectionId): void => {
    setSettingsInitialSection(section);
    setOverlay("settings");
  };
  const [importReturnOverlay, setImportReturnOverlay] = useState<"none" | "settings">("settings");
  const [previewMondayOnWeekend, setPreviewMondayOnWeekend] = useState(false);

  const [authUser, setAuthUser] = useState<User | null>(null);
  const [authModalState, setAuthModalState] = useState<{
    open: boolean;
    initialMode: "login" | "signup";
    reason: "default" | "import";
  }>({ open: false, initialMode: "login", reason: "default" });
  const pendingImportOriginRef = useRef<"none" | "settings" | null>(null);
  const [onboardingOpen, setOnboardingOpen] = useState(false);

  const openAuthModal = (
    initialMode: "login" | "signup" = "login",
    reason: "default" | "import" = "default",
  ): void => {
    setAuthModalState({ open: true, initialMode, reason });
  };
  const [syncState, setSyncState] = useState<CloudSyncState>({
    status: "idle",
    errorMessage: null,
    lastSyncedAt: null,
  });
  const syncedUserIdRef = useRef<string | null>(null);
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [noteFocusRequest, setNoteFocusRequest] = useState<{ noteId: string; nonce: number } | null>(
    null,
  );
  const [ratingPromptReviewIds, setRatingPromptReviewIds] = useState<ReadonlySet<string>>(() => new Set());
  const toastTimerRef = useRef<number | null>(null);
  const [themePreference, setThemePreference] = useState<ThemePreference>(readThemePreference);

  useEffect(() => {
    applyThemePreference(themePreference);
    if (themePreference !== "system") return;
    return subscribeSystemThemeChange(() => {
      applyThemePreference("system", false);
    });
  }, [themePreference]);

  const showToast = (
    message: string,
    kind: "success" | "error" = "success",
    action?: ToastAction,
  ): void => {
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    setToast({ id: Date.now(), kind, message, action });
    // Toasts with an action stay longer so there is time to reach the button.
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
      toastTimerRef.current = null;
    }, action ? 6000 : 3500);
  };

  const showUndoToast = (message: string, undo: () => Promise<unknown>, undoneMessage: string): void => {
    showToast(message, "success", {
      label: "Desfazer",
      onAction: () => {
        void undo()
          .then(() => showToast(undoneMessage))
          .catch((err) => showToast(formatErrorMessage(err, "Não foi possível desfazer."), "error"));
      },
    });
  };

  /** Deletes with a full cascade snapshot and offers "Desfazer" in the toast. */
  const deleteWithUndo = async (
    target: DeletionTarget,
    deletedMessage: string,
    restoredMessage: string,
    onRestored?: () => void,
  ): Promise<void> => {
    const snapshot = await deleteWithSnapshot(target);
    showUndoToast(
      deletedMessage,
      async () => {
        await restoreDeletionSnapshot(snapshot);
        onRestored?.();
      },
      restoredMessage,
    );
  };

  const deleteFieldNoteWithUndo = (noteId: string): Promise<void> =>
    deleteWithUndo({ kind: "fieldNote", id: noteId }, "Anotação excluída.", "Anotação restaurada.", () =>
      setNoteFocusRequest({ noteId, nonce: Date.now() }),
    );

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  // Ticks every minute and on resume, so a PWA left open overnight shows the new day.
  const now = useNow();
  const todayKey = toDateKey(now);
  const isoDay = getIsoWeekday(now);
  const initialDay: DayOfWeek = isoDay >= 1 && isoDay <= 5 ? (isoDay as DayOfWeek) : 1;

  const [selectedScheduleDay, setSelectedScheduleDay] = useState<DayOfWeek>(initialDay);
  // Crossing midnight with the app open: the Grade follows the new day, as on a fresh open.
  const [scheduleDayKey, setScheduleDayKey] = useState(todayKey);
  if (scheduleDayKey !== todayKey) {
    setScheduleDayKey(todayKey);
    setSelectedScheduleDay(initialDay);
  }
  const [selectedSemesterId, setSelectedSemesterIdState] = useState<string | null>(
    readStoredSelectedSemesterId,
  );
  const [weekParityOverrides, setWeekParityOverrides] = useState<Record<string, WeekParity>>(
    readStoredWeekParityOverrides,
  );

  const setSelectedSemesterId = (id: string | null): void => {
    setSelectedSemesterIdState(id);
    try {
      if (id) {
        window.localStorage.setItem(SELECTED_SEMESTER_STORAGE_KEY, id);
      } else {
        window.localStorage.removeItem(SELECTED_SEMESTER_STORAGE_KEY);
      }
    } catch {
      // Ignore storage errors in restricted contexts
    }
  };

  const setWeekParityForSemester = (semesterId: string, parity: WeekParity | null): void => {
    if (!semesterId) return;
    setWeekParityOverrides((prev) => {
      const next = { ...prev };
      if (parity) {
        next[semesterId] = parity;
      } else {
        delete next[semesterId];
      }
      try {
        if (Object.keys(next).length === 0) {
          window.localStorage.removeItem(WEEK_PARITY_OVERRIDES_STORAGE_KEY);
        } else {
          window.localStorage.setItem(WEEK_PARITY_OVERRIDES_STORAGE_KEY, JSON.stringify(next));
        }
      } catch {
        // Ignore storage errors in restricted contexts
      }
      return next;
    });
  };

  const clearWeekParityOverrides = (): void => {
    setWeekParityOverrides({});
    try {
      window.localStorage.removeItem(WEEK_PARITY_OVERRIDES_STORAGE_KEY);
    } catch {
      // Ignore storage errors in restricted contexts
    }
  };

  // Modals & bottom sheet / side drawer states
  const [detailTarget, setDetailTarget] = useState<{
    cls: ClassSession;
    dateKey: string;
  } | null>(null);
  const [classModalOpen, setClassModalOpen] = useState(false);
  const [editingClass, setEditingClass] = useState<ClassSession | null>(null);
  const [plannerContext, setPlannerContext] = useState<FreeWindowContext | null>(null);

  const [subjectModalState, setSubjectModalState] = useState<{
    open: boolean;
    subject: Subject | null;
  }>({ open: false, subject: null });
  const [examModalState, setExamModalState] = useState<{
    open: boolean;
    exam: Exam | null;
  }>({ open: false, exam: null });
  const [topicModalState, setTopicModalState] = useState<{
    open: boolean;
    defaultSubjectId?: string;
    defaultExamId?: string | null;
    defaultTitle?: string;
    sourceNote?: FieldNote | null;
    semesterIdOverride?: string;
  }>({ open: false });
  const [noteModalState, setNoteModalState] = useState<{
    open: boolean;
    note: FieldNote | null;
    defaultContext?: FieldNoteDefaultContext | null;
  }>({ open: false, note: null, defaultContext: null });
  const [semesterModalState, setSemesterModalState] = useState<{
    open: boolean;
    semester: Semester | null;
  }>({ open: false, semester: null });
  const [locationModalState, setLocationModalState] = useState<{
    open: boolean;
    location: PracticeLocation | null;
  }>({ open: false, location: null });
  const [attendanceHistorySubjectId, setAttendanceHistorySubjectId] = useState<string | null>(null);
  const [examPrepExamId, setExamPrepExamId] = useState<string | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent): void => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setSearchOpen((prev) => !prev);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  useEffect(() => {
    const unsubscribeSync = subscribeCloudSyncState(setSyncState);
    let active = true;

    const init = async (): Promise<void> => {
      let sessionUser: User | null = null;
      if (supabase) {
        const { data } = await supabase.auth.getSession();
        sessionUser = data.session?.user ?? null;
      }

      if (!active) return;
      setAuthUser(sessionUser);

      if (sessionUser) {
        if (syncedUserIdRef.current !== sessionUser.id) {
          syncedUserIdRef.current = sessionUser.id;
          try {
            await syncOnSignIn(sessionUser.id);
          } catch {
            // Sync error state is published via subscribeCloudSyncState
          }
        }
      } else {
        await seedIfEmpty();
      }

      if (!active) return;
      setSeeded(true);

      try {
        const completed = Boolean(window.localStorage.getItem(ONBOARDING_STORAGE_KEY));
        if (!completed) {
          const existingSemesters = await db.semesters.toArray();
          if (!active) return;
          if (
            shouldAutoOpenOnboarding({
              completed,
              isSignedIn: Boolean(sessionUser),
              semesters: existingSemesters,
            })
          ) {
            setOnboardingOpen(true);
          } else {
            // Returning user on a new device: they already know the app.
            window.localStorage.setItem(ONBOARDING_STORAGE_KEY, "true");
          }
        }
      } catch {
        // Ignore storage errors in restricted contexts
      }
    };

    void init();

    const authSub = supabase?.auth.onAuthStateChange((event, session) => {
      const nextUser = session?.user ?? null;
      setAuthUser(nextUser);

      if (!nextUser) {
        syncedUserIdRef.current = null;
        pendingImportOriginRef.current = null;
        setOverlay((prev) => (prev === "import" ? "none" : prev));
        resetCloudSyncState();
        return;
      }

      if (
        (event === "SIGNED_IN" || event === "INITIAL_SESSION") &&
        syncedUserIdRef.current !== nextUser.id
      ) {
        syncedUserIdRef.current = nextUser.id;
        void syncOnSignIn(nextUser.id)
          .then((syncResult) => {
            if (event === "SIGNED_IN") {
              void logAppEvent({
                level: "info",
                event: "auth_signed_in",
                metadata: { action: syncResult.action },
              });
            }
            if (pendingImportOriginRef.current !== null) {
              const pendingOrigin = pendingImportOriginRef.current;
              pendingImportOriginRef.current = null;
              setSelectedSemesterId(null);
              clearWeekParityOverrides();
              setImportReturnOverlay(pendingOrigin);
              setOverlay("import");
              showToast("Conta conectada! Agora você pode importar sua grade com segurança.");
            }
          })
          .catch(() => {
            if (pendingImportOriginRef.current !== null) {
              pendingImportOriginRef.current = null;
              showToast(
                "Não foi possível sincronizar a conta antes de importar. Tente novamente.",
                "error",
              );
            }
          });
      }
    });

    return () => {
      active = false;
      unsubscribeSync();
      authSub?.data.subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (!authUser || !supabase) return;
    const handleReconnect = (): void => {
      if (document.visibilityState === "hidden") return;
      void pullCloudToLocal(authUser.id).catch(() => {
        // Ignore background reconnect failures
      });
    };
    window.addEventListener("online", handleReconnect);
    document.addEventListener("visibilitychange", handleReconnect);
    return () => {
      window.removeEventListener("online", handleReconnect);
      document.removeEventListener("visibilitychange", handleReconnect);
    };
  }, [authUser]);

  const semesters = useLiveQuery(() => db.semesters.orderBy("createdAt").reverse().toArray(), []) ?? [];
  const locations = useLiveQuery(() => db.practiceLocations.orderBy("name").toArray(), []) ?? [];
  const subjects = useLiveQuery(() => db.subjects.toArray(), []) ?? [];
  const classes = useLiveQuery(() => db.classes.toArray(), []) ?? [];
  const checklistStates = useLiveQuery(() => db.checklistStates.toArray(), []) ?? [];
  const exams = useLiveQuery(() => db.exams.toArray(), []) ?? [];
  const studyTopics = useLiveQuery(() => db.studyTopics.toArray(), []) ?? [];
  const reviews = useLiveQuery(() => db.reviews.toArray(), []) ?? [];
  const fieldNotes = useLiveQuery(() => db.fieldNotes.toArray(), []) ?? [];
  const freeWindowBlocks = useLiveQuery(() => db.freeWindowBlocks.toArray(), []) ?? [];
  const classAttendance = useLiveQuery(() => db.classAttendance.toArray(), []) ?? [];

  const activeSemester = semesters.find((s) => s.isActive) ?? semesters[0];
  const currentSemester =
    semesters.find((s) => s.id === selectedSemesterId) ?? activeSemester;

  const computedParity: WeekParity = currentSemester
    ? computeWeekParity(todayKey, currentSemester.weekAStartDate)
    : "week_a";
  const weekParityOverride = currentSemester
    ? (weekParityOverrides[currentSemester.id] ?? null)
    : null;
  const effectiveWeekParity = weekParityOverride ?? computedParity;
  const isCurrentSemesterDemo = isDemoSemester(currentSemester);
  const userHasOwnSchedule = computeHasOwnSchedule(semesters);

  const gettingStartedPrefs = useGettingStartedPrefs();
  const gettingStarted = computeGettingStarted({
    semesters,
    exams,
    freeWindowBlocks,
    parityConfirmed: gettingStartedPrefs.parityConfirmed,
  });
  const showGettingStarted =
    Boolean(currentSemester) &&
    !isCurrentSemesterDemo &&
    !currentSemester?.isArchived &&
    !gettingStartedPrefs.dismissed;
  const canRestoreGettingStarted =
    gettingStartedPrefs.dismissed &&
    Boolean(currentSemester) &&
    !isCurrentSemesterDemo &&
    !currentSemester?.isArchived;

  /** Parity picked by the user in the UI (not the automatic reset on import). */
  const chooseWeekParity = (semesterId: string, parity: WeekParity): void => {
    setWeekParityForSemester(semesterId, parity);
    if (!isCurrentSemesterDemo) gettingStartedPrefs.confirmParity();
  };

  const currentSemesterId = currentSemester?.id ?? "";
  const activeSemesterId = activeSemester?.id ?? "";

  const currentSubjects = useMemo(
    () => subjects.filter((s) => s.semesterId === currentSemesterId),
    [subjects, currentSemesterId],
  );
  const currentClasses = useMemo(
    () => classes.filter((c) => c.semesterId === currentSemesterId),
    [classes, currentSemesterId],
  );
  // Post-practice debrief: invite once today's practice ended (device-local dismissals).
  const [dismissedDebriefs, setDismissedDebriefs] = useState<string[]>(() =>
    readDismissedDebriefs(toDateKey(new Date())),
  );
  const [debriefTarget, setDebriefTarget] = useState<FeaturedPractice | null>(null);
  const debriefPrompt = currentSemester?.isArchived
    ? null
    : selectDebriefPrompt(currentClasses, now, effectiveWeekParity, fieldNotes, dismissedDebriefs);
  const [quickCaptureFocus, setQuickCaptureFocus] = useState<number | undefined>(() =>
    typeof window !== "undefined" && new URLSearchParams(window.location.search).get("quick") === "1"
      ? Date.now()
      : undefined,
  );
  // The "Nota rápida" shortcut focuses the field once; leaving Prática drops the request so
  // coming back later does not pop the keyboard again.
  useEffect(() => {
    if (activeTab !== "pratica") setQuickCaptureFocus(undefined);
  }, [activeTab]);

  const currentExams = useMemo(
    () => exams.filter((e) => e.semesterId === currentSemesterId),
    [exams, currentSemesterId],
  );
  const currentTopics = useMemo(
    () => studyTopics.filter((t) => t.semesterId === currentSemesterId),
    [studyTopics, currentSemesterId],
  );
  const currentReviews = useMemo(
    () => reviews.filter((r) => r.semesterId === currentSemesterId),
    [reviews, currentSemesterId],
  );
  const currentFreeBlocks = useMemo(
    () => freeWindowBlocks.filter((b) => b.semesterId === currentSemesterId),
    [freeWindowBlocks, currentSemesterId],
  );
  const currentAttendance = useMemo(
    () => classAttendance.filter((a) => a.semesterId === currentSemesterId),
    [classAttendance, currentSemesterId],
  );

  const isSemesterArchived = (semesterId: string): boolean =>
    Boolean(semesters.find((s) => s.id === semesterId)?.isArchived);

  const pendingReviewsCount = getPendingReviewsCount(currentReviews, todayKey);
  const dueReviewsToday = getDueReviewsForDate(currentReviews, todayKey);

  const focusTimer = useFocusTimer({
    onCountdownComplete: () => {
      showToast("Tempo de foco concluído! Salve os minutos estudados.");
    },
  });

  // First-use hints: doing the thing a hint explains counts as having seen it.
  const firstUseHints = useFirstUseHintsState();
  const markHintSeen = firstUseHints.markSeen;
  const focusHintActive =
    plannerContext === null &&
    focusTimer.snapshot.hasSession &&
    !firstUseHints.seen.has("focus_floating_bar");
  useEffect(() => {
    if (detailTarget) markHintSeen("grade_class_tap");
  }, [detailTarget, markHintSeen]);
  useEffect(() => {
    if (plannerContext) markHintSeen("today_free_window");
  }, [plannerContext, markHintSeen]);
  useEffect(() => {
    if (searchOpen) markHintSeen("global_search");
  }, [searchOpen, markHintSeen]);

  const handleFinishFocusSession = async (options?: {
    fromFloatingBar?: boolean;
  }): Promise<{ reviewId?: string | null }> => {
    const { state: fState, snapshot: fSnap } = focusTimer;
    if (fSnap.elapsedSeconds <= 0) return {};
    const targetSemesterId = fState.semesterId ?? currentSemesterId;
    if (targetSemesterId && isSemesterArchived(targetSemesterId)) {
      showToast("Período arquivado: não é possível registrar foco.", "error");
      return {};
    }

    const loggedMins = Math.max(1, Math.round(fSnap.elapsedSeconds / 60));
    const linkedBlock = fState.blockId
      ? freeWindowBlocks.find((b) => b.id === fState.blockId)
      : undefined;
    const targetDateKey = fState.dateKey ?? todayKey;

    let pendingReviewId: string | null = null;
    if (linkedBlock) {
      await logFreeWindowBlockMinutes(linkedBlock.id, loggedMins, targetDateKey);
      if (linkedBlock.reviewId) {
        const rev = reviews.find((r) => r.id === linkedBlock.reviewId);
        if (rev && rev.completedAt === null) {
          pendingReviewId = rev.id;
        }
      }
      if (options?.fromFloatingBar && pendingReviewId) {
        const revIdToComplete = pendingReviewId;
        showToast(`${loggedMins} min registrados em "${linkedBlock.title}".`, "success", {
          label: "Concluir revisão",
          onAction: () => handleToggleReview(revIdToComplete),
        });
      } else {
        showToast(`${loggedMins} min registrados em "${linkedBlock.title}".`);
      }
    } else {
      showToast(`Sessão de foco concluída (${loggedMins} min).`);
    }

    focusTimer.clear();
    return { reviewId: pendingReviewId };
  };

  const handleExpandFloatingFocus = (): void => {
    firstUseHints.markSeen("focus_floating_bar");
    const savedCtx = focusTimer.state.windowContext;
    if (savedCtx) {
      setPlannerContext({
        ...savedCtx,
        initialMode: "focus",
        ...(focusTimer.state.blockId ? { initialBlockId: focusTimer.state.blockId } : {}),
      });
      return;
    }
    const dayOfWeek: DayOfWeek = isoDay >= 1 && isoDay <= 5 ? (isoDay as DayOfWeek) : 1;
    setPlannerContext({
      dayOfWeek,
      dateKey: todayKey,
      weekParity: effectiveWeekParity,
      startTime: "08:00",
      endTime: "10:00",
      shiftLabel: isoDay > 5 ? "FIM DE SEMANA" : "FOCO",
      initialMode: "focus",
    });
  };

  const dailyDigest = useMemo(
    () =>
      buildDailyDigest({
        todayKey,
        exams: currentExams,
        subjects: currentSubjects,
        topics: currentTopics,
        reviews: currentReviews,
        attendance: currentAttendance,
      }),
    [todayKey, currentExams, currentSubjects, currentTopics, currentReviews, currentAttendance],
  );

  const [reminderPrefs, setReminderPrefs] = useState<ReminderPrefs>(() => readReminderPrefs());
  const handleChangeReminderPrefs = (next: ReminderPrefs): void => {
    setReminderPrefs(next);
    writeReminderPrefs(next);
  };

  useEffect(() => {
    void applyAppBadge(reminderPrefs.badgeEnabled ? dailyDigest.badgeCount : 0);
  }, [reminderPrefs.badgeEnabled, dailyDigest.badgeCount]);

  // Keep this device's push subscription stored (endpoints rotate; iOS may drop it).
  const authUserId = authUser?.id ?? null;
  useEffect(() => {
    if (!authUserId || !reminderPrefs.pushEnabled) return;
    void refreshPushSubscription(authUserId, readReminderEnvironment().platform);
  }, [authUserId, reminderPrefs.pushEnabled]);

  // Clear the "?tab=" deep link once consumed, and follow clicks while the app is open.
  useEffect(() => {
    if (window.location.search.includes("tab=")) {
      window.history.replaceState(null, "", window.location.pathname);
    }
    if (!("serviceWorker" in navigator)) return;
    const handleMessage = (event: MessageEvent): void => {
      if (!isPushNavigateMessage(event.data)) return;
      const tab = resolveTabFromUrl(event.data.url);
      if (!tab) return;
      setOverlay("none");
      setActiveTab(tab);
    };
    navigator.serviceWorker.addEventListener("message", handleMessage);
    return () => navigator.serviceWorker.removeEventListener("message", handleMessage);
  }, []);

  const handleSyncNow = async (): Promise<void> => {
    if (!authUser) return;
    try {
      await pullCloudToLocal(authUser.id);
      showToast("Dados sincronizados com a nuvem.");
    } catch (err) {
      showToast(formatErrorMessage(err, "Erro ao sincronizar com a nuvem."), "error");
    }
  };

  const setRatingPrompt = (reviewId: string, visible: boolean): void => {
    setRatingPromptReviewIds((prev) => {
      if (prev.has(reviewId) === visible) return prev;
      const next = new Set(prev);
      if (visible) next.add(reviewId);
      else next.delete(reviewId);
      return next;
    });
  };

  const handleRateReview = (reviewId: string, rating: ReviewRating): void => {
    setRatingPrompt(reviewId, false);
    void applyReviewRating(reviewId, rating, todayKey)
      .then((applied) => {
        if (!applied) {
          const rated = reviews.find((r) => r.id === reviewId);
          const next = rated ? getNextPendingReviewForTopic(reviews, rated.topicId, reviewId) : null;
          const topicTitle = rated ? studyTopics.find((t) => t.id === rated.topicId)?.title : undefined;
          showToast(
            next
              ? `Datas mantidas. Próxima revisão em ${formatShortPtDate(next.dueDate)}.`
              : topicTitle
                ? `Tema dominado: ${topicTitle}.`
                : "Tema dominado: todas as revisões feitas.",
          );
          return;
        }
        const when = formatShortPtDate(applied.adjustment.dueDate);
        const message =
          applied.adjustment.effect === "sooner"
            ? `Próxima revisão antecipada para ${when}.`
            : applied.adjustment.effect === "later"
              ? `Próxima revisão adiada para ${when}.`
              : `O tema volta para revisão em ${when}.`;
        showUndoToast(
          message,
          async () => {
            await restoreReview(applied.previous);
            setRatingPrompt(reviewId, true);
          },
          "Cronograma restaurado.",
        );
      })
      .catch((err) => showToast(formatErrorMessage(err, "Erro ao ajustar revisões."), "error"));
  };

  const handleToggleReview = (reviewId: string): void => {
    if (currentSemester?.isArchived) return;
    const targetReview = reviews.find((r) => r.id === reviewId);
    const willComplete = targetReview ? targetReview.completedAt === null : true;
    setRatingPrompt(reviewId, willComplete);
    void toggleReviewCompleted(reviewId)
      .then(() => {
        showUndoToast(
          willComplete ? "Revisão marcada como concluída." : "Revisão reaberta.",
          () => toggleReviewCompleted(reviewId),
          willComplete ? "Revisão reaberta." : "Revisão marcada como concluída.",
        );
      })
      .catch((err) => {
        const msg = formatErrorMessage(err, "Erro ao atualizar revisão.");
        console.error(msg);
        showToast(msg, "error");
      });
  };

  const handleRescheduleReview = async (reviewId: string, daysOffset: 1 | 3): Promise<void> => {
    if (currentSemester?.isArchived) return;
    try {
      const nextDate = addDays(todayKey, daysOffset);
      await rescheduleReview(reviewId, nextDate);
      showToast(`Revisão reagendada para ${formatShortPtDate(nextDate)}.`);
    } catch (err) {
      showToast(formatErrorMessage(err, "Erro ao reagendar revisão."), "error");
    }
  };

  const handleRedistributeOverdueReviews = async (): Promise<void> => {
    if (currentSemester?.isArchived) return;
    try {
      const nextExamBySubject = new Map<string, string>();
      const upcomingById = new Map<string, string>();
      for (const exam of sortUpcomingExams(currentExams, todayKey)) {
        upcomingById.set(exam.id, exam.examDate);
        if (!nextExamBySubject.has(exam.subjectId)) nextExamBySubject.set(exam.subjectId, exam.examDate);
      }
      const nextExamDateByTopicId = new Map<string, string>();
      for (const topic of currentTopics) {
        const linkedDate = topic.examId ? upcomingById.get(topic.examId) : undefined;
        const examDate = linkedDate ?? nextExamBySubject.get(topic.subjectId);
        if (examDate) nextExamDateByTopicId.set(topic.id, examDate);
      }

      const moves = planOverdueRedistribution(currentReviews, todayKey, { nextExamDateByTopicId });
      if (moves.length === 0) return;
      await setReviewDueDates(moves.map((m) => ({ reviewId: m.reviewId, dueDate: m.toDate })));

      // Later stages pushed to keep the topic's order also move, but only overdue ones are reported.
      const overdueMoves = moves.filter((m) => m.fromDate < todayKey);
      const lastDate = overdueMoves.reduce((max, m) => (m.toDate > max ? m.toDate : max), todayKey);
      const count =
        overdueMoves.length === 1 ? "1 revisão atrasada" : `${overdueMoves.length} revisões atrasadas`;
      const span = lastDate === todayKey ? "para hoje" : `entre hoje e ${formatShortPtDate(lastDate)}`;
      showUndoToast(
        `${count} distribuída${overdueMoves.length === 1 ? "" : "s"} ${span}.`,
        () => setReviewDueDates(moves.map((m) => ({ reviewId: m.reviewId, dueDate: m.fromDate }))),
        "Datas anteriores restauradas.",
      );
    } catch (err) {
      showToast(formatErrorMessage(err, "Erro ao reorganizar revisões."), "error");
    }
  };

  const handleScheduleReviewInWindow = async (review: SpacedReview): Promise<void> => {
    if (!currentSemester || currentSemester.isArchived) return;
    const topic = studyTopics.find((t) => t.id === review.topicId);
    if (!topic) return;

    const now = new Date();
    const rounded = Math.ceil((now.getHours() * 60 + now.getMinutes()) / 15) * 15;
    const minStartTimeToday = minutesToTime(Math.min(23 * 60 + 45, rounded));

    const blockInput = suggestNextFreeBlockForReview({
      review,
      topicTitle: topic.title,
      subjectId: topic.subjectId,
      semester: currentSemester,
      classes: currentClasses,
      existingBlocks: currentFreeBlocks,
      todayKey,
      minStartTimeToday,
    });

    if (!blockInput) {
      showToast("Nenhuma janela livre disponível nos próximos 7 dias.", "error");
      return;
    }

    try {
      await saveFreeWindowBlock(blockInput);
      showToast(
        `Revisão encaixada na Grade (${getWeekdayMediumName(blockInput.dayOfWeek)}, ${blockInput.startTime}–${blockInput.endTime}).`,
      );
    } catch (err) {
      showToast(formatErrorMessage(err, "Erro ao encaixar revisão na Grade."), "error");
    }
  };

  const handleScheduleReviewAtWindow = async (
    review: SpacedReview,
    windowContext: FreeWindowContext,
  ): Promise<void> => {
    if (!currentSemester || currentSemester.isArchived) return;
    const topic = studyTopics.find((t) => t.id === review.topicId);
    const now = new Date();
    const rounded = Math.ceil((now.getHours() * 60 + now.getMinutes()) / 15) * 15;

    const result = placeReviewInWindow({
      review,
      topicTitle: topic?.title ?? "Tema",
      subjectId: topic?.subjectId ?? null,
      semesterId: currentSemester.id,
      window: windowContext,
      existingBlocks: currentFreeBlocks,
      todayKey,
      minStartTimeToday: minutesToTime(Math.min(23 * 60 + 45, rounded)),
    });

    if (!result.ok) {
      const message =
        result.reason === "already_scheduled"
          ? "Essa revisão já está na Grade."
          : result.reason === "window_past"
            ? "Essa janela já passou. Escolha outra."
            : "Não há 30 min livres nessa janela.";
      showToast(message, "error");
      return;
    }

    try {
      const saved = await saveFreeWindowBlock(result.block);
      showUndoToast(
        `Revisão encaixada (${getWeekdayMediumName(saved.dayOfWeek)}, ${saved.startTime}–${saved.endTime}).`,
        () => deleteFreeWindowBlock(saved.id),
        "Encaixe desfeito.",
      );
    } catch (err) {
      showToast(formatErrorMessage(err, "Erro ao encaixar revisão na Grade."), "error");
    }
  };

  const recordAttendance = async (
    cls: ClassSession,
    dateKey: string,
    status: AttendanceStatus | null,
    previousStatus: AttendanceStatus | null,
  ): Promise<void> => {
    if (previousStatus === status) return;
    const occurrence = {
      semesterId: cls.semesterId,
      subjectId: cls.subjectId,
      classId: cls.id,
      dateKey,
    };
    try {
      await setClassAttendance({ ...occurrence, status });
      showUndoToast(
        status === "present"
          ? "Presença registrada."
          : status === "absent"
            ? "Falta registrada."
            : "Registro de frequência removido.",
        () => setClassAttendance({ ...occurrence, status: previousStatus }),
        "Frequência restaurada.",
      );
    } catch (err) {
      showToast(formatErrorMessage(err, "Erro ao registrar frequência."), "error");
    }
  };

  const openFieldNoteForClass = (cls: ClassSession, dateKey?: string): void => {
    setNoteModalState({
      open: true,
      note: null,
      defaultContext: {
        semesterId: cls.semesterId,
        subjectId: cls.subjectId,
        locationId: cls.locationId,
        practiceDate: dateKey ?? todayKey,
      },
    });
  };

  const handleDismissDebrief = (target: FeaturedPractice): void => {
    setDismissedDebriefs(
      dismissDebrief(debriefKey(target.classSession.id, target.dateKey), todayKey),
    );
  };

  const handleSaveDebrief = async (
    payloads: FieldNotePayload[],
    target: FeaturedPractice,
  ): Promise<void> => {
    // All or nothing, so a retry after a failure never duplicates the summary.
    await saveFieldNotes(payloads);
    handleDismissDebrief(target);
    const doubts = payloads.filter((p) => p.researchLater).length;
    const summary = payloads.length - doubts;
    const parts = [
      summary > 0 ? "1 nota" : null,
      doubts > 0 ? `${doubts} ${doubts === 1 ? "dúvida" : "dúvidas"} para pesquisar` : null,
    ].filter(Boolean);
    showToast(`Registro salvo: ${parts.join(" e ")}.`);
  };

  const handleQuickCapture = async (text: string, isDoubt: boolean): Promise<boolean> => {
    if (!currentSemesterId) {
      showToast("Crie um período antes de anotar.", "error");
      return false;
    }
    if (currentSemester?.isArchived) {
      showToast("Período arquivado: escolha o período atual para anotar.", "error");
      return false;
    }
    const featured = selectFeaturedPractice(currentClasses, now, effectiveWeekParity);
    const practiceToday = practiceForQuickCapture(featured);
    const payload = buildQuickNote(text, isDoubt, {
      dateKey: todayKey,
      semesterId: currentSemesterId,
      subjectId: practiceToday?.subjectId ?? null,
      locationId: practiceToday?.locationId ?? null,
    });
    if (!payload) return false;
    try {
      await saveFieldNote(payload);
      showToast(isDoubt ? "Salvo em A pesquisar." : "Salvo em Para completar.");
      return true;
    } catch (err) {
      showToast(formatErrorMessage(err, "Erro ao salvar anotação."), "error");
      return false;
    }
  };

  const handleSignedOut = async (): Promise<void> => {
    syncedUserIdRef.current = null;
    pendingImportOriginRef.current = null;
    setOverlay((prev) => (prev === "import" ? "none" : prev));
    resetCloudSyncState();
    await resetLocalToSeedOnly();
    setSelectedSemesterId(null);
    clearWeekParityOverrides();
  };

  /** Sign-out from the terms gate: same steps as the account screen's "Sair". */
  const handleSignOutFromTermsGate = async (): Promise<void> => {
    if (!supabase) return;
    await disablePushOnDevice();
    await supabase.auth.signOut();
    await handleSignedOut();
    showToast("Você saiu da conta.");
  };

  const termsStatus = authUser ? getTermsAcceptanceStatus(authUser.user_metadata) : "accepted";

  const openImportFrom = (origin: "none" | "settings"): void => {
    // Coming back from the importer lands on the category that started it.
    if (origin === "settings") setSettingsInitialSection("schedule");
    if (isSupabaseConfigured && !authUser) {
      pendingImportOriginRef.current = origin;
      openAuthModal("signup", "import");
      return;
    }
    setImportReturnOverlay(origin);
    setOverlay("import");
  };

  const handleShareSchedule = async (): Promise<void> => {
    if (!currentSemester || currentClasses.length === 0) {
      showToast("Nenhuma aula cadastrada neste período para compartilhar.", "error");
      return;
    }
    const text = formatScheduleForSharing({
      semester: currentSemester,
      classes: currentClasses,
      subjects: currentSubjects,
      locations,
    });
    const outcome = await shareOrCopyText({
      title: `Grade ${currentSemester.shortName} — MedFlow`,
      text,
    });
    if (outcome === "shared") {
      showToast("Grade pronta para compartilhar.");
    } else if (outcome === "copied") {
      showToast("Grade copiada! Cole no WhatsApp da turma.");
    } else if (outcome === "failed") {
      showToast("Não foi possível compartilhar ou copiar a grade.", "error");
    }
  };

  const handleCompleteOnboarding = (): void => {
    setOnboardingOpen(false);
    try {
      window.localStorage.setItem(ONBOARDING_STORAGE_KEY, "true");
    } catch {
      // Ignore storage errors
    }
  };

  const handleConvertNoteToTopic = (note: FieldNote): void => {
    const targetSemesterId = note.semesterId || currentSemesterId || activeSemesterId;
    if (isSemesterArchived(targetSemesterId)) {
      showToast("Período arquivado: não é possível criar temas neste período.", "error");
      return;
    }
    setTopicModalState({
      open: true,
      defaultSubjectId: note.subjectId ?? undefined,
      defaultTitle: note.title,
      sourceNote: note,
      semesterIdOverride: targetSemesterId,
    });
  };

  const handleChangeDailyGoalMinutes = (minutes: number): void => {
    setDailyGoalMinutes(minutes);
    try {
      window.localStorage.setItem(DAILY_FOCUS_GOAL_STORAGE_KEY, String(minutes));
    } catch {
      // Ignore storage errors in restricted contexts
    }
    showToast(`Meta diária ajustada para ${minutes} min.`);
  };

  const detailClassLive = detailTarget
    ? classes.find((c) => c.id === detailTarget.cls.id) ?? detailTarget.cls
    : null;
  const detailSemester = detailClassLive
    ? semesters.find((s) => s.id === detailClassLive.semesterId)
    : undefined;
  const detailSubject = detailClassLive
    ? subjects.find((s) => s.id === detailClassLive.subjectId)
    : undefined;
  const detailLocation = detailClassLive?.locationId
    ? locations.find((l) => l.id === detailClassLive.locationId)
    : undefined;
  const detailDateKey = detailTarget?.dateKey ?? todayKey;
  const detailChecklist = detailClassLive
    ? checklistStates.find(
        (cs) => cs.classId === detailClassLive.id && cs.dateKey === detailDateKey,
      )?.checkedItems ?? []
    : [];
  const detailAttendanceStatus = detailClassLive
    ? getAttendanceForOccurrence(classAttendance, detailClassLive.id, detailDateKey)
    : null;
  const detailAttendanceStats = detailSubject
    ? computeSubjectAttendanceStats(detailSubject, classAttendance)
    : undefined;
  const attendanceHistorySubject = attendanceHistorySubjectId
    ? subjects.find((s) => s.id === attendanceHistorySubjectId) ?? null
    : null;
  const examPrepExam = examPrepExamId
    ? exams.find((e) => e.id === examPrepExamId) ?? null
    : null;

  const subjectModalTopics = useMemo(
    () =>
      subjectModalState.subject
        ? currentTopics.filter((t) => t.subjectId === subjectModalState.subject?.id)
        : [],
    [currentTopics, subjectModalState.subject],
  );
  const subjectModalReviews = useMemo(
    () => (subjectModalState.subject ? currentReviews : []),
    [currentReviews, subjectModalState.subject],
  );
  const attendanceHistoryClasses = useMemo(
    () => classes.filter((c) => c.semesterId === attendanceHistorySubject?.semesterId),
    [classes, attendanceHistorySubject?.semesterId],
  );
  const examPrepClasses = useMemo(
    () => classes.filter((c) => c.semesterId === examPrepExam?.semesterId),
    [classes, examPrepExam?.semesterId],
  );
  const examPrepTopics = useMemo(
    () => studyTopics.filter((t) => t.semesterId === examPrepExam?.semesterId),
    [studyTopics, examPrepExam?.semesterId],
  );
  const examPrepReviews = useMemo(
    () => reviews.filter((r) => r.semesterId === examPrepExam?.semesterId),
    [reviews, examPrepExam?.semesterId],
  );
  const examPrepBlocks = useMemo(
    () => freeWindowBlocks.filter((b) => b.semesterId === examPrepExam?.semesterId),
    [freeWindowBlocks, examPrepExam?.semesterId],
  );
  const topicModalSemesterId =
    topicModalState.semesterIdOverride || currentSemesterId || activeSemesterId;
  const topicModalSubjects = useMemo(
    () => subjects.filter((s) => s.semesterId === topicModalSemesterId),
    [subjects, topicModalSemesterId],
  );
  const topicModalExams = useMemo(
    () => exams.filter((e) => e.semesterId === topicModalSemesterId),
    [exams, topicModalSemesterId],
  );

  if (!seeded) {
    return (
      <SkeletonGroup label="Carregando MedFlow" className="min-h-screen w-full bg-surface lg:flex">
        <div className="hidden lg:flex w-[220px] shrink-0 h-screen bg-surface-card border-r border-outline p-page-margin flex-col gap-md">
          <Skeleton className="h-6 w-28 rounded-sm" />
          <Skeleton className="h-9 w-full rounded-md" />
          <Skeleton className="h-9 w-full rounded-md" />
          <Skeleton className="h-9 w-full rounded-md" />
          <Skeleton className="h-9 w-full rounded-md" />
        </div>
        <div className="flex-1 min-w-0 p-page-margin lg:p-lg flex flex-col gap-md max-w-3xl">
          <Skeleton className="h-4 w-24 rounded-sm" />
          <Skeleton className="h-7 w-56 rounded-sm" />
          <Skeleton className="h-28 w-full rounded-lg" />
          <Skeleton className="h-20 w-full rounded-lg" />
          <Skeleton className="h-20 w-full rounded-lg" />
        </div>
      </SkeletonGroup>
    );
  }

  return (
    <FirstUseHintsProvider
      state={firstUseHints}
      suppressed={onboardingOpen}
      overlayHintActive={focusHintActive}
    >
    <div className="min-h-screen w-full bg-surface text-on-surface lg:flex">
      <SidebarNav
        semesters={semesters}
        selectedSemester={currentSemester}
        onSelectSemester={(id) => {
          setSelectedSemesterId(id);
        }}
        activeTab={activeTab}
        overlay={overlay}
        onSelectTab={(tab) => {
          setOverlay("none");
          setActiveTab(tab);
        }}
        onOpenSettings={() => openSettings()}
        onOpenAuth={() => openAuthModal("login", "default")}
        onOpenSearch={() => setSearchOpen(true)}
        user={authUser}
        syncState={syncState}
        weekParity={effectiveWeekParity}
        onToggleWeekParity={() => {
          if (currentSemester) {
            chooseWeekParity(currentSemester.id, invertWeekParity(effectiveWeekParity));
          }
        }}
        pendingReviewsCount={pendingReviewsCount}
        practiceAttention={debriefPrompt !== null}
      />

      <div className="flex-1 min-w-0 w-full max-w-[560px] mx-auto lg:max-w-none lg:mx-0">
        {/* Opacity-only crossfade: a transform here would break fixed-position children. */}
        <m.div
          key={overlay === "none" ? activeTab : overlay}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.16, ease: EASE_CLINICAL }}
        >
        {overlay === "import" ? (
          <ImportScheduleScreen
            semesters={semesters}
            activeSemesterId={currentSemesterId || activeSemesterId}
            onClose={() => setOverlay(importReturnOverlay)}
            onNotify={showToast}
            onConfirmImport={async (payload) => {
              const res = await importSemesterBatch(payload);
              setSelectedSemesterId(res.semester.id);
              if (payload.mode !== "existing") {
                setWeekParityForSemester(res.semester.id, null);
              }
              setOverlay("none");
              setActiveTab("grade");
              const locSuffix =
                res.locationsCreated > 0
                  ? ` e ${res.locationsCreated} ${res.locationsCreated === 1 ? "local de prática criado" : "locais de prática criados"}`
                  : "";
              showToast(
                `${res.classesCreated} ${res.classesCreated === 1 ? "aula importada" : "aulas importadas"}${locSuffix}.`,
              );
              void logAppEvent({
                level: "info",
                event: "schedule_import_completed",
                metadata: {
                  mode: payload.mode,
                  classesCreated: res.classesCreated,
                  locationsCreated: res.locationsCreated,
                },
              });
            }}
          />
        ) : overlay === "settings" ? (
          <SettingsScreen
            initialSection={settingsInitialSection}
            semesters={semesters}
            locations={locations}
            user={authUser}
            syncState={syncState}
            onOpenAuth={() => openAuthModal("login", "default")}
            onOpenOnboarding={() => setOnboardingOpen(true)}
            onSyncNow={handleSyncNow}
            onBack={() => setOverlay("none")}
            onStartImport={() => openImportFrom("settings")}
            onShareSchedule={handleShareSchedule}
            canShareSchedule={Boolean(currentSemester && currentClasses.length > 0)}
            themePreference={themePreference}
            onChangeThemePreference={setThemePreference}
            onOpenSemesterModal={(semester) =>
              setSemesterModalState({ open: true, semester })
            }
            onOpenLocationModal={(location) =>
              setLocationModalState({ open: true, location })
            }
            onClearAllData={async () => {
              await clearAllData();
              setSelectedSemesterId(null);
              clearWeekParityOverrides();
            }}
            onNotify={showToast}
            reminderPrefs={reminderPrefs}
            onChangeReminderPrefs={handleChangeReminderPrefs}
            pendingReviewsCount={dailyDigest.badgeCount}
            onExportBackup={async () => {
              const content = await exportBackupJson();
              downloadJsonFile(buildBackupFileName(new Date()), content);
            }}
            onRestoreBackup={async (snapshot) => {
              await restoreBackupSnapshot(snapshot);
              setSelectedSemesterId(null);
              clearWeekParityOverrides();
            }}
            onResetHints={() => {
              firstUseHints.resetHints();
              showToast("As dicas vão aparecer de novo quando você usar cada recurso.");
            }}
            onShowGettingStarted={
              canRestoreGettingStarted
                ? () => {
                    gettingStartedPrefs.restore();
                    setOverlay("none");
                    setActiveTab("hoje");
                    showToast("Primeiros passos de volta na tela Hoje.");
                  }
                : undefined
            }
          />
        ) : (
          <>
            {activeTab === "hoje" ? (
              <TodayScreen
                practiceDebriefSlot={
                  debriefPrompt ? (
                    <PracticeDebriefPrompt
                      subjectName={subjects.find((s) => s.id === debriefPrompt.classSession.subjectId)?.name}
                      locationName={locations.find((l) => l.id === debriefPrompt.classSession.locationId)?.name}
                      onStart={() => setDebriefTarget(debriefPrompt)}
                      onDismiss={() => handleDismissDebrief(debriefPrompt)}
                    />
                  ) : null
                }
                now={now}
                semester={currentSemester}
                isReadOnly={currentSemester?.isArchived ?? false}
                weekParity={effectiveWeekParity}
                onToggleWeekParity={() => {
                  if (currentSemester) {
                    chooseWeekParity(
                      currentSemester.id,
                      invertWeekParity(effectiveWeekParity),
                    );
                  }
                }}
                onSelectWeekParity={(p) => {
                  if (currentSemester) {
                    chooseWeekParity(currentSemester.id, p);
                  }
                }}
                classes={currentClasses}
                subjects={currentSubjects}
                locations={locations}
                checklistStates={checklistStates}
                classAttendance={currentAttendance}
                dueReviews={dueReviewsToday}
                dailyDigest={dailyDigest}
                topics={currentTopics}
                freeWindowBlocks={currentFreeBlocks}
                pendingReviewsCount={pendingReviewsCount}
                selectedClassId={detailClassLive?.id ?? null}
                previewMondayOnWeekend={previewMondayOnWeekend}
                onTogglePreviewMonday={() => setPreviewMondayOnWeekend((v) => !v)}
                onOpenClassDetail={(cls, dateKey) => setDetailTarget({ cls, dateKey })}
                onToggleChecklistItem={(classId, dateKey, item) => {
                  if (currentSemester?.isArchived) return;
                  void toggleChecklistItem(classId, dateKey, item).catch((err) => {
                    console.error(formatErrorMessage(err, "Erro ao atualizar checklist."));
                  });
                }}
                onToggleReview={handleToggleReview}
                ratingPromptReviewIds={ratingPromptReviewIds}
                onRateReview={handleRateReview}
                onRescheduleReview={handleRescheduleReview}
                onScheduleReviewInWindow={handleScheduleReviewInWindow}
                onRedistributeOverdueReviews={handleRedistributeOverdueReviews}
                onToggleFreeBlockCompleted={(blockId, dateKey) => {
                  if (currentSemester?.isArchived) return;
                  void toggleFreeWindowBlockCompleted(blockId, dateKey)
                    .then((updated) => {
                      if (!updated) return;
                      const done = updated.completedDates.includes(dateKey);
                      showToast(done ? "Atividade concluída." : "Atividade reaberta.");
                    })
                    .catch((err) => {
                      showToast(formatErrorMessage(err, "Erro ao atualizar atividade."), "error");
                    });
                }}
                onOpenWindowPlanner={(ctx) => setPlannerContext(ctx)}
                onNavigateToStudies={() => setActiveTab("estudos")}
                onNavigateToSettings={() => openSettings("schedule")}
                onStartImport={() => openImportFrom("none")}
                onCreateSemester={() => setSemesterModalState({ open: true, semester: null })}
                isDemo={isCurrentSemesterDemo}
                gettingStartedSlot={
                  showGettingStarted && currentSemester ? (
                    <GettingStartedCard
                      progress={gettingStarted}
                      weekParity={effectiveWeekParity}
                      onConfirmParity={gettingStartedPrefs.confirmParity}
                      onSwapParity={() =>
                        chooseWeekParity(currentSemester.id, invertWeekParity(effectiveWeekParity))
                      }
                      onAddExam={() => setExamModalState({ open: true, exam: null })}
                      onDismiss={gettingStartedPrefs.dismiss}
                    />
                  ) : null
                }
                onLoadP6ATemplate={async () => {
                  try {
                    await resetToSeed();
                    setSelectedSemesterId(null);
                    clearWeekParityOverrides();
                    showToast("Modelo P6 A carregado com sucesso.");
                  } catch (err) {
                    showToast(
                      formatErrorMessage(err, "Erro ao carregar modelo P6 A."),
                      "error",
                    );
                  }
                }}
                user={authUser}
                onOpenAuth={() => openAuthModal("login", "default")}
                onOpenSearch={() => setSearchOpen(true)}
              />
            ) : null}

            {activeTab === "grade" ? (
              <ScheduleScreen
                semesters={semesters}
                selectedSemester={currentSemester}
                onSelectSemester={(id) => {
                  setSelectedSemesterId(id);
                }}
                weekParity={effectiveWeekParity}
                onSelectWeekParity={(p) => {
                  if (currentSemester) {
                    chooseWeekParity(currentSemester.id, p);
                  }
                }}
                selectedDay={selectedScheduleDay}
                onSelectDay={setSelectedScheduleDay}
                selectedClassId={detailClassLive?.id ?? null}
                classes={currentClasses}
                subjects={currentSubjects}
                locations={locations}
                exams={currentExams}
                freeWindowBlocks={currentFreeBlocks}
                reviews={currentReviews}
                topics={currentTopics}
                onToggleReview={handleToggleReview}
                onScheduleReviewInWindow={handleScheduleReviewInWindow}
                onScheduleReviewAtWindow={handleScheduleReviewAtWindow}
                classAttendance={currentAttendance}
                onSetAttendance={(cls, dateKey, status) => {
                  if (currentSemester?.isArchived) return;
                  void recordAttendance(
                    cls,
                    dateKey,
                    status,
                    getAttendanceForOccurrence(currentAttendance, cls.id, dateKey),
                  );
                }}
                onCreateFieldNote={openFieldNoteForClass}
                onOpenAddClass={() => {
                  setEditingClass(null);
                  setClassModalOpen(true);
                }}
                onOpenClassDetail={(cls, dateKey) => setDetailTarget({ cls, dateKey })}
                onOpenWindowPlanner={(ctx) => setPlannerContext(ctx)}
                onOpenExamModal={(exam) => setExamModalState({ open: true, exam })}
                onPlanExamPrep={(exam) => setExamPrepExamId(exam.id)}
                onCreateSemester={() => setSemesterModalState({ open: true, semester: null })}
                onStartImport={() => openImportFrom("none")}
                onShareSchedule={handleShareSchedule}
                onOpenSearch={() => setSearchOpen(true)}
              />
            ) : null}

            {activeTab === "estudos" ? (
              <StudiesScreen
                semester={currentSemester}
                exams={currentExams}
                reviews={currentReviews}
                topics={currentTopics}
                subjects={currentSubjects}
                classAttendance={currentAttendance}
                freeWindowBlocks={currentFreeBlocks}
                dailyGoalMinutes={dailyGoalMinutes}
                onChangeDailyGoalMinutes={handleChangeDailyGoalMinutes}
                onOpenAddTopic={(defaultSubjectId) =>
                  setTopicModalState({ open: true, defaultSubjectId })
                }
                onOpenExamModal={(exam) => setExamModalState({ open: true, exam })}
                onOpenSubjectModal={(subject) =>
                  setSubjectModalState({ open: true, subject })
                }
                onToggleReview={handleToggleReview}
                ratingPromptReviewIds={ratingPromptReviewIds}
                onRateReview={handleRateReview}
                onOpenAttendanceHistory={(subId) => setAttendanceHistorySubjectId(subId)}
                onPlanExamPrep={(exam) => setExamPrepExamId(exam.id)}
                onRescheduleReview={handleRescheduleReview}
                onRedistributeOverdueReviews={handleRedistributeOverdueReviews}
                onScheduleReviewInWindow={handleScheduleReviewInWindow}
                onCreateSemester={() => setSemesterModalState({ open: true, semester: null })}
                onStartImport={() => openImportFrom("none")}
                onOpenSearch={() => setSearchOpen(true)}
              />
            ) : null}

            {activeTab === "pratica" ? (
              <PracticeNotesScreen
                notes={fieldNotes}
                semesters={semesters}
                locations={locations}
                subjects={subjects}
                activeSemesterId={activeSemesterId}
                onOpenNoteModal={(note) => setNoteModalState({ open: true, note })}
                onSaveNote={async (payload, options) => {
                  const saved = await saveFieldNote(payload);
                  if (!options?.silent) {
                    showToast(
                      payload.id ? "Anotação atualizada." : "Anotação salva no caderno.",
                    );
                  }
                  return saved;
                }}
                onDeleteNote={deleteFieldNoteWithUndo}
                focusNoteRequest={noteFocusRequest}
                onConvertNoteToTopic={handleConvertNoteToTopic}
                onCreateSemester={() => setSemesterModalState({ open: true, semester: null })}
                onStartImport={() => openImportFrom("none")}
                onOpenSearch={() => setSearchOpen(true)}
                classes={currentClasses}
                checklistStates={checklistStates}
                now={now}
                weekParity={effectiveWeekParity}
                isReadOnly={currentSemester?.isArchived ?? false}
                onToggleChecklistItem={(classId, dateKey, item) => {
                  if (currentSemester?.isArchived) return;
                  void toggleChecklistItem(classId, dateKey, item).catch((err) => {
                    console.error(formatErrorMessage(err, "Erro ao atualizar checklist."));
                  });
                }}
                onCreateNoteForClass={openFieldNoteForClass}
                debriefPending={debriefPrompt !== null}
                onStartDebrief={() => setDebriefTarget(debriefPrompt)}
                onDismissDebrief={() => {
                  if (debriefPrompt) handleDismissDebrief(debriefPrompt);
                }}
                onQuickCapture={handleQuickCapture}
                quickCaptureFocus={quickCaptureFocus}
              />
            ) : null}

          </>
        )}
        </m.div>

        {overlay !== "import" ? (
          <BottomTabBar
            activeTab={activeTab}
            isSettingsActive={overlay === "settings"}
            onSelectTab={(tab) => {
              setOverlay("none");
              setActiveTab(tab);
            }}
            onOpenSettings={() => openSettings()}
            pendingReviewsCount={pendingReviewsCount}
            practiceAttention={debriefPrompt !== null}
          />
        ) : null}
      </div>

      {/* Tela 5: Bottom Sheet (mobile) / Side Drawer 360px (lg:) */}
      <ClassDetailSheet
        classSession={detailClassLive}
        dateKey={detailDateKey}
        subject={detailSubject}
        location={detailLocation}
        checkedItems={detailChecklist}
        attendanceStatus={detailAttendanceStatus}
        attendanceStats={detailAttendanceStats}
        isReadOnly={detailSemester?.isArchived ?? false}
        onClose={() => setDetailTarget(null)}
        onEdit={(cls) => {
          setDetailTarget(null);
          setEditingClass(cls);
          setClassModalOpen(true);
        }}
        onToggleChecklistItem={(item) => {
          if (!detailClassLive || detailSemester?.isArchived) return;
          void toggleChecklistItem(
            detailClassLive.id,
            detailDateKey,
            item,
          ).catch((err) => {
            showToast(formatErrorMessage(err, "Erro ao atualizar checklist."), "error");
          });
        }}
        onSetAttendance={async (status) => {
          if (!detailClassLive || detailSemester?.isArchived) return;
          await recordAttendance(detailClassLive, detailDateKey, status, detailAttendanceStatus);
        }}
        onOpenAttendanceHistory={(subjectId) => {
          setDetailTarget(null);
          setAttendanceHistorySubjectId(subjectId);
        }}
        onCreateFieldNote={(cls) => {
          const dateKey = detailTarget?.dateKey;
          setDetailTarget(null);
          openFieldNoteForClass(cls, dateKey);
        }}
      />

      <AuthModal
        open={authModalState.open}
        user={authUser}
        syncState={syncState}
        initialMode={authModalState.initialMode}
        reason={authModalState.reason}
        onClose={(authenticated) => {
          setAuthModalState((prev) => ({ ...prev, open: false }));
          if (!authenticated) {
            pendingImportOriginRef.current = null;
          }
        }}
        onSyncNow={handleSyncNow}
        onSignedOut={handleSignedOut}
        onNotify={showToast}
      />

      {termsStatus !== "accepted" && !authModalState.open ? (
        <TermsAcceptanceGate
          status={termsStatus}
          onSignOut={handleSignOutFromTermsGate}
          onNotify={showToast}
        />
      ) : null}

      <OnboardingTourModal
        open={onboardingOpen}
        isSignedIn={Boolean(authUser)}
        hasOwnSchedule={userHasOwnSchedule}
        weekParity={currentSemester && !isCurrentSemesterDemo ? effectiveWeekParity : undefined}
        onSelectWeekParity={(p) => {
          if (currentSemester) {
            chooseWeekParity(currentSemester.id, p);
          }
        }}
        onComplete={handleCompleteOnboarding}
        onStartImport={() => openImportFrom("none")}
        onCreateSemester={() => setSemesterModalState({ open: true, semester: null })}
      />

      {/* Modais CRUD (adaptativos via AdaptivePanel) */}
      <ClassFormModal
        open={classModalOpen}
        semesterId={currentSemesterId || activeSemesterId}
        initialClass={editingClass}
        defaultDayOfWeek={selectedScheduleDay}
        subjects={currentSubjects}
        locations={locations}
        onClose={() => setClassModalOpen(false)}
        onSave={async (payload) => {
          const isEdit = Boolean(editingClass);
          await saveClassSession(payload);
          showToast(isEdit ? "Aula atualizada." : "Aula adicionada.");
        }}
        onDelete={(id) => deleteWithUndo({ kind: "class", id }, "Aula excluída.", "Aula restaurada.")}
      />

      <FreeWindowPlannerSheet
        windowContext={plannerContext}
        semesterId={currentSemesterId || activeSemesterId}
        isReadOnly={currentSemester?.isArchived ?? false}
        subjects={currentSubjects}
        exams={currentExams}
        reviews={currentReviews}
        topics={currentTopics}
        blocks={currentFreeBlocks}
        onClose={() => setPlannerContext(null)}
        onSaveBlock={saveFreeWindowBlock}
        onDeleteBlock={(id) =>
          deleteWithUndo(
            { kind: "freeWindowBlock", id },
            "Atividade removida da janela.",
            "Atividade restaurada.",
          )
        }
        onToggleBlockCompleted={async (blockId, dateKey) => {
          const updated = await toggleFreeWindowBlockCompleted(blockId, dateKey);
          if (updated) {
            showToast(
              updated.completedDates.includes(dateKey)
                ? "Atividade concluída."
                : "Atividade reaberta.",
            );
          }
        }}
        focusTimer={focusTimer}
        onFinishFocus={() => handleFinishFocusSession()}
        onToggleReview={handleToggleReview}
        onNotify={showToast}
      />

      <SubjectModal
        open={subjectModalState.open}
        semesterId={currentSemesterId || activeSemesterId}
        initialSubject={subjectModalState.subject}
        topics={subjectModalTopics}
        reviews={subjectModalReviews}
        exams={currentExams}
        isReadOnly={currentSemester?.isArchived ?? false}
        onClose={() => setSubjectModalState({ open: false, subject: null })}
        onSave={async (payload) => {
          const isEdit = Boolean(subjectModalState.subject);
          await saveSubject(payload);
          showToast(isEdit ? "Disciplina atualizada." : "Disciplina adicionada.");
        }}
        onDelete={(id) =>
          deleteWithUndo(
            { kind: "subject", id },
            "Disciplina excluída.",
            "Disciplina restaurada com aulas, temas e provas.",
          )
        }
        onQuickAddTopic={(subjId) =>
          setTopicModalState({ open: true, defaultSubjectId: subjId })
        }
        onDeleteTopic={(topicId) =>
          deleteWithUndo(
            { kind: "topic", id: topicId },
            "Tema de estudo excluído.",
            "Tema restaurado com as revisões.",
          )
        }
        onUpdateTopicExam={async (topicId, examId) => {
          if (currentSemester?.isArchived) return;
          await updateStudyTopicExam(topicId, examId);
          showToast(examId ? "Tema vinculado à prova." : "Vínculo com prova removido.");
        }}
        onOpenAttendanceHistory={(subId) => setAttendanceHistorySubjectId(subId)}
      />

      <ExamModal
        open={examModalState.open}
        semesterId={currentSemesterId || activeSemesterId}
        initialExam={examModalState.exam}
        subjects={currentSubjects}
        isReadOnly={currentSemester?.isArchived ?? false}
        onClose={() => setExamModalState({ open: false, exam: null })}
        onSave={async (payload) => {
          if (isSemesterArchived(payload.semesterId)) return;
          const isEdit = Boolean(examModalState.exam);
          await saveExam(payload);
          showToast(isEdit ? "Prova atualizada." : "Prova cadastrada.");
        }}
        onDelete={async (id) => {
          if (examModalState.exam && isSemesterArchived(examModalState.exam.semesterId)) return;
          await deleteWithUndo({ kind: "exam", id }, "Prova excluída.", "Prova restaurada.");
        }}
        onPlanExamPrep={(ex) => setExamPrepExamId(ex.id)}
      />

      <AttendanceHistorySheet
        open={Boolean(attendanceHistorySubject)}
        subject={attendanceHistorySubject}
        classes={attendanceHistoryClasses}
        records={classAttendance}
        readOnly={
          semesters.find((s) => s.id === attendanceHistorySubject?.semesterId)?.isArchived ?? false
        }
        onClose={() => setAttendanceHistorySubjectId(null)}
        onUpdateMaxAbsences={async (subjectId, maxAbsences) => {
          await updateSubjectMaxAbsences(subjectId, maxAbsences);
          showToast("Limite de faltas atualizado.");
        }}
        onSetAttendance={async (input) => {
          await setClassAttendance(input);
          showToast(
            input.status === "present"
              ? "Presença registrada."
              : input.status === "absent"
                ? "Falta registrada."
                : "Registro removido.",
          );
        }}
      />

      <ExamPrepSheet
        open={Boolean(examPrepExam)}
        exam={examPrepExam}
        semester={semesters.find((s) => s.id === examPrepExam?.semesterId) ?? currentSemester}
        isReadOnly={
          examPrepExam
            ? isSemesterArchived(examPrepExam.semesterId)
            : (currentSemester?.isArchived ?? false)
        }
        subjects={subjects}
        classes={examPrepClasses}
        topics={examPrepTopics}
        reviews={examPrepReviews}
        existingBlocks={examPrepBlocks}
        onClose={() => setExamPrepExamId(null)}
        onSaveBlocks={async (inputs) => {
          if (inputs.some((i) => isSemesterArchived(i.semesterId))) return;
          await saveFreeWindowBlocksBatch(inputs);
          showToast(
            `${inputs.length} bloco${inputs.length === 1 ? "" : "s"} de preparo adicionado${inputs.length === 1 ? "" : "s"} na Grade.`,
          );
        }}
        onAddTopicForExam={(ex) => {
          setExamPrepExamId(null);
          setTopicModalState({
            open: true,
            defaultSubjectId: ex.subjectId,
            defaultExamId: ex.id,
            semesterIdOverride: ex.semesterId,
          });
        }}
      />

      <StudyTopicModal
        open={topicModalState.open}
        semesterId={topicModalSemesterId}
        defaultSubjectId={topicModalState.defaultSubjectId}
        defaultExamId={topicModalState.defaultExamId}
        defaultTitle={topicModalState.defaultTitle}
        sourceNoteTitle={topicModalState.sourceNote?.title}
        subjects={topicModalSubjects}
        exams={topicModalExams}
        onClose={() => setTopicModalState({ open: false })}
        onSave={async (payloads, options) => {
          if (payloads.length === 0 || isSemesterArchived(payloads[0]!.semesterId)) return;
          await createStudyTopicsWithReviews(payloads);
          const created =
            payloads.length === 1 ? "Tema criado" : `${payloads.length} temas criados`;
          if (options?.resolveSourceNote && topicModalState.sourceNote) {
            // Only clear the flag on the latest copy: the note may have been edited since the
            // modal opened (e.g. autosave in the Practice editor), so never write the old snapshot.
            const sourceId = topicModalState.sourceNote.id;
            const latest = fieldNotes.find((n) => n.id === sourceId) ?? topicModalState.sourceNote;
            await saveFieldNote({
              ...latest,
              researchLater: false,
              needsReview: false,
              tags: latest.tags.filter((t) => t !== "pesquisar"),
            });
            showToast(`${created} com revisões agendadas e dúvida resolvida.`);
          } else {
            showToast(`${created} com revisões agendadas.`);
          }
        }}
      />

      <PracticeDebriefSheet
        target={debriefTarget}
        subjects={subjects}
        locations={locations}
        todayKey={todayKey}
        onClose={() => setDebriefTarget(null)}
        onSave={handleSaveDebrief}
      />

      <FieldNoteModal
        open={noteModalState.open}
        todayKey={todayKey}
        initialNote={noteModalState.note}
        defaultContext={noteModalState.defaultContext ?? null}
        activeSemesterId={activeSemesterId}
        semesters={semesters}
        locations={locations}
        subjects={subjects}
        onClose={() => setNoteModalState({ open: false, note: null, defaultContext: null })}
        onSave={async (payload) => {
          const isEdit = Boolean(noteModalState.note);
          await saveFieldNote(payload);
          showToast(isEdit ? "Anotação atualizada." : "Anotação criada.");
        }}
        onDelete={deleteFieldNoteWithUndo}
        onConvertToTopic={handleConvertNoteToTopic}
      />

      <SemesterModal
        open={semesterModalState.open}
        initialSemester={semesterModalState.semester}
        canArchive={
          semesterModalState.semester
            ? semesters.some(
                (s) => s.id !== semesterModalState.semester?.id && !s.isArchived,
              )
            : false
        }
        onClose={() => setSemesterModalState({ open: false, semester: null })}
        onCreate={async (payload) => {
          const sem = await createSemester(payload);
          setSelectedSemesterId(sem.id);
          setWeekParityForSemester(sem.id, null);
          showToast("Período criado e ativado.");
        }}
        onUpdate={async (id, updates) => {
          await updateSemester(id, updates);
          showToast("Período atualizado.");
        }}
        onActivate={async (id) => {
          await activateSemester(id);
          setSelectedSemesterId(id);
          showToast("Período ativado.");
        }}
        onArchive={async (id) => {
          await archiveSemester(id);
          showToast("Período arquivado.");
        }}
      />

      <LocationModal
        open={locationModalState.open}
        initialLocation={locationModalState.location}
        onClose={() => setLocationModalState({ open: false, location: null })}
        onSave={async (payload) => {
          const isEdit = Boolean(locationModalState.location);
          await savePracticeLocation(payload);
          showToast(isEdit ? "Local atualizado." : "Local de prática adicionado.");
        }}
        onDelete={(id) =>
          deleteWithUndo(
            { kind: "location", id },
            "Local de prática excluído.",
            "Local de prática restaurado.",
          )
        }
      />

      <FloatingFocusBar
        controller={focusTimer}
        visible={plannerContext === null}
        hasBottomTabBar={overlay !== "import"}
        isReadOnly={
          focusTimer.state.semesterId
            ? isSemesterArchived(focusTimer.state.semesterId)
            : (currentSemester?.isArchived ?? false)
        }
        onExpand={handleExpandFloatingFocus}
        onFinish={async () => {
          try {
            await handleFinishFocusSession({ fromFloatingBar: true });
          } catch (err) {
            showToast(formatErrorMessage(err, "Erro ao registrar tempo focado."), "error");
          }
        }}
      />

      <GlobalSearchModal
        open={searchOpen}
        onClose={() => setSearchOpen(false)}
        input={{
          notes: fieldNotes,
          topics: currentTopics,
          exams: currentExams,
          subjects: currentSubjects,
          classes: currentClasses,
          locations,
          todayKey,
        }}
        onSelect={(item) => {
          switch (item.kind) {
            case "note": {
              const note = fieldNotes.find((n) => n.id === item.entityId);
              if (!note) return;
              setOverlay("none");
              setActiveTab("pratica");
              if (window.matchMedia("(min-width: 1024px)").matches) {
                setNoteFocusRequest({ noteId: note.id, nonce: Date.now() });
              } else {
                setNoteModalState({ open: true, note });
              }
              break;
            }
            case "topic": {
              const topic = currentTopics.find((t) => t.id === item.entityId);
              if (!topic) return;
              const subject = currentSubjects.find((s) => s.id === topic.subjectId) ?? null;
              setOverlay("none");
              setActiveTab("estudos");
              if (subject) setSubjectModalState({ open: true, subject });
              break;
            }
            case "exam": {
              const exam = currentExams.find((e) => e.id === item.entityId);
              if (!exam) return;
              setOverlay("none");
              setActiveTab("estudos");
              if (exam.examDate >= todayKey) {
                setExamPrepExamId(exam.id);
              } else {
                setExamModalState({ open: true, exam });
              }
              break;
            }
            case "subject": {
              const subject = currentSubjects.find((s) => s.id === item.entityId);
              if (!subject) return;
              setOverlay("none");
              setActiveTab("estudos");
              setSubjectModalState({ open: true, subject });
              break;
            }
            case "class": {
              const cls = currentClasses.find((c) => c.id === item.entityId);
              if (!cls) return;
              setOverlay("none");
              setDetailTarget({ cls, dateKey: todayKey });
              break;
            }
            case "location": {
              const location = locations.find((l) => l.id === item.entityId);
              if (!location) return;
              setLocationModalState({ open: true, location });
              break;
            }
          }
        }}
      />

      <ToastBanner
        toast={toast}
        onDismiss={() => setToast(null)}
        hasBottomTabBar={overlay !== "import"}
      />
    </div>
    </FirstUseHintsProvider>
  );
}
export default App;
