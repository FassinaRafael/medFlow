import { isoTimestampToLocalDateKey } from "./studyEngine";
import type { SpacedReview, StudyTopic } from "../types/domain";

/**
 * A topic is "dominado" once all its spaced reviews are done. No stored flag is needed:
 * rating the last review "Difícil" reopens it (see planReviewAdjustment), so "all done"
 * already means the 3rd review went Ok/Fácil.
 */

export interface TopicMastery {
  mastered: boolean;
  /** Local date key of the last completed review, when mastered. */
  masteredOn: string | null;
}

export function getTopicMastery(
  topicReviews: ReadonlyArray<SpacedReview>,
): TopicMastery {
  if (
    topicReviews.length === 0 ||
    topicReviews.some((r) => r.completedAt === null)
  ) {
    return { mastered: false, masteredOn: null };
  }
  const last = topicReviews
    .map((r) => r.completedAt!)
    .reduce((max, value) => (value > max ? value : max));
  return { mastered: true, masteredOn: isoTimestampToLocalDateKey(last) };
}

export interface SubjectMastery {
  totalTopics: number;
  masteredTopics: number;
  /** masteredTopics / totalTopics, 0–100. */
  percent: number;
  masteredTopicIds: ReadonlySet<string>;
}

export function summarizeSubjectMastery(
  subjectId: string,
  topics: ReadonlyArray<StudyTopic>,
  reviews: ReadonlyArray<SpacedReview>,
): SubjectMastery {
  const subjectTopics = topics.filter((t) => t.subjectId === subjectId);
  const reviewsByTopic = new Map<string, SpacedReview[]>();
  for (const review of reviews) {
    const list = reviewsByTopic.get(review.topicId);
    if (list) list.push(review);
    else reviewsByTopic.set(review.topicId, [review]);
  }

  const masteredTopicIds = new Set(
    subjectTopics
      .filter((t) => getTopicMastery(reviewsByTopic.get(t.id) ?? []).mastered)
      .map((t) => t.id),
  );
  const totalTopics = subjectTopics.length;
  return {
    totalTopics,
    masteredTopics: masteredTopicIds.size,
    percent:
      totalTopics > 0
        ? Math.round((masteredTopicIds.size / totalTopics) * 100)
        : 0,
    masteredTopicIds,
  };
}

export interface OverallMastery {
  totalTopics: number;
  masteredTopics: number;
  /** Topics whose mastery happened on or after `sinceKey`. */
  masteredSince: number;
}

/** Mastery across all given topics, plus how many were mastered since a date key. */
export function summarizeOverallMastery(
  topics: ReadonlyArray<StudyTopic>,
  reviews: ReadonlyArray<SpacedReview>,
  sinceKey: string,
): OverallMastery {
  const reviewsByTopic = new Map<string, SpacedReview[]>();
  for (const review of reviews) {
    const list = reviewsByTopic.get(review.topicId);
    if (list) list.push(review);
    else reviewsByTopic.set(review.topicId, [review]);
  }
  let masteredTopics = 0;
  let masteredSince = 0;
  for (const topic of topics) {
    const { mastered, masteredOn } = getTopicMastery(
      reviewsByTopic.get(topic.id) ?? [],
    );
    if (!mastered) continue;
    masteredTopics += 1;
    if (masteredOn !== null && masteredOn >= sinceKey) masteredSince += 1;
  }
  return { totalTopics: topics.length, masteredTopics, masteredSince };
}
