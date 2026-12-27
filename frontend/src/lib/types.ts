// Shared TypeScript types mirroring the FastAPI Pydantic schemas.

export type Difficulty = "easy" | "medium" | "hard";
export type MemoryType = "number_memory" | "word_memory" | "pattern_memory";
export type AttentionType = "reaction_time" | "focus_challenge" | "visual_attention";
export type RecommendationCategory = "revision" | "memory" | "attention" | "schedule" | "break" | "general";

export interface User {
  id: number;
  name: string;
  email: string | null;
  learning_goal: string;
  daily_goal_minutes: number;
  preferred_session_minutes: number;
  is_demo: boolean;
  created_at: string;
}

export interface AuthOut {
  token: string;
  user: User;
}

export interface Assessment {
  id: number;
  domain: "memory" | "attention";
  assessment_type: string;
  difficulty: string | null;
  score: number;
  accuracy: number;
  avg_response_ms: number | null;
  raw_score: number | null;
  duration_ms: number;
  details: Record<string, unknown>;
  is_demo: boolean;
  created_at: string;
}

export interface Session {
  id: number;
  session_type: string;
  activity: string;
  started_at: string;
  ended_at: string;
  duration_seconds: number;
  items_completed: number;
  score: number | null;
  is_demo: boolean;
  created_at: string;
}

export interface AssessmentSubmission {
  assessment: Assessment;
  session: Session;
}

export interface TypeSummary {
  assessment_type: string;
  attempts: number;
  avg_score: number | null;
  best_score: number | null;
  latest_score: number | null;
  avg_response_ms: number | null;
}

export interface HistoryOut {
  assessments: Assessment[];
  by_type: TypeSummary[];
}

export interface WordSet {
  id: number;
  difficulty: string;
  theme: string;
  words: string[];
  distractors: string[];
  source: string;
}

export interface WordSetsOut {
  sets: WordSet[];
  source: string;
  notice: string | null;
}

export interface QuizQuestion {
  id: number;
  topic: string;
  question: string;
  options: string[];
  difficulty: string;
  source: string;
}

export interface QuizGenerateResponse {
  session_id: string;
  topic: string;
  difficulty: string;
  source: string;
  notice: string | null;
  questions: QuizQuestion[];
}

export interface Explanation {
  explanation: string;
  tip: string | null;
  misconception: string | null;
  source: "gemini" | "fallback";
  notice: string | null;
}

export interface RevisionState {
  question_id: number;
  ease_factor: number;
  interval_days: number;
  repetitions: number;
  lapses: number;
  due_at: string;
  last_quality: number | null;
  next_review_label: string;
}

export interface QuizAnswerResponse {
  result_id: number;
  question_id: number;
  topic: string;
  selected_index: number;
  correct_index: number;
  selected_option: string;
  correct_option: string;
  is_correct: boolean;
  explanation: Explanation;
  revision: RevisionState;
}

export interface RevisionReviewResponse extends QuizAnswerResponse {
  remaining_due: number;
}

export interface Recommendation {
  id: number;
  category: RecommendationCategory;
  title: string;
  body: string;
  rationale: string | null;
  source: string;
  priority: number;
  is_demo: boolean;
  created_at: string;
}

export interface RecommendationsOut {
  recommendations: Recommendation[];
  source: string | null;
  notice?: string | null;
}

export interface AIStatus {
  provider: string;
  model: string;
  configured: boolean;
  mode: "gemini" | "fallback";
  message: string;
}

export interface ActivityDay {
  date: string;
  label: string;
  minutes: number;
  sessions: number;
  memory: number;
  attention: number;
  quiz: number;
  revision: number;
}

export interface DashboardStats {
  memory_index: number | null;
  memory_delta: number | null;
  attention_index: number | null;
  attention_delta: number | null;
  streak_days: number;
  longest_streak: number;
  today_minutes: number;
  today_sessions: number;
  daily_goal_minutes: number;
  today_goal_pct: number;
  total_minutes_14d: number;
  total_sessions_14d: number;
}

export interface ProgressStats {
  questions_practiced: number;
  questions_tracked: number;
  questions_mastered: number;
  quiz_accuracy: number | null;
  quizzes_taken: number;
  due_revisions: number;
  reviews_completed_7d: number;
}

export interface UpcomingRevision {
  question_id: number;
  topic: string;
  question: string;
  due_at: string;
  interval_days: number;
  is_due: boolean;
}

export interface DashboardData {
  user: User;
  stats: DashboardStats;
  progress: ProgressStats;
  activity: ActivityDay[];
  recommendations: Recommendation[];
  recommendations_source: string | null;
  recent_assessments: Assessment[];
  upcoming_revisions: UpcomingRevision[];
  has_activity: boolean;
  generated_at: string;
}

export interface RevisionItem {
  id: number;
  question_id: number;
  topic: string;
  question: string;
  options: string[];
  difficulty: string;
  ease_factor: number;
  interval_days: number;
  repetitions: number;
  lapses: number;
  due_at: string;
  last_reviewed_at: string | null;
  last_quality: number | null;
  status: string;
}

export interface RevisionSummary {
  tracked: number;
  due_now: number;
  due_next_24h: number;
  upcoming_7d: number;
  avg_ease: number | null;
  avg_interval_days: number | null;
  mature_count: number;
  forecast: { date: string; count: number }[];
  reviews_7d: { date: string; reviews: number; accuracy: number | null }[];
  mastery: { name: string; value: number }[];
  next_due_at: string | null;
}

export interface RevisionDueOut {
  items: RevisionItem[];
  due_now: number;
}

export interface StudyPlanItem {
  day: string;
  focus: string;
  activity: string;
  minutes: number;
  reason: string;
}

export interface StudyPlanResponse {
  source: "gemini" | "rule_based";
  notice: string | null;
  plan: StudyPlanItem[];
}

export interface AnalyzeResponse {
  source: "gemini" | "rule_based";
  notice: string | null;
  headline: string;
  summary: string;
  strengths: string[];
  growth_areas: string[];
  suggested_next_steps: string[];
  disclaimer: string;
}

export interface AnalyticsOverview {
  days: number;
  has_activity: boolean;
  memory_trend: { date: string; number_memory: number | null; word_memory: number | null; pattern_memory: number | null; overall: number | null }[];
  memory_by_type: { type: string; label: string; attempts: number; avg_score: number | null; best_score: number | null; latest_score: number | null; avg_accuracy: number | null }[];
  attention_trend: { date: string; reaction_time: number | null; focus_challenge: number | null; visual_attention: number | null; overall: number | null }[];
  attention_by_type: { type: string; label: string; attempts: number; avg_score: number | null; best_score: number | null; avg_accuracy: number | null; avg_response_ms: number | null }[];
  quiz_trend: { date: string; accuracy: number; questions: number }[];
  quiz_by_topic: { topic: string; label: string; attempts: number; correct: number; accuracy: number }[];
  activity: ActivityDay[];
  activity_by_type: { type: string; label: string; minutes: number; sessions: number }[];
  revision_forecast: { date: string; count: number }[];
  revision_reviews: { date: string; reviews: number; accuracy: number | null }[];
  revision_mastery: { name: string; value: number }[];
  summary: {
    memory_index: number | null;
    memory_delta: number | null;
    attention_index: number | null;
    attention_delta: number | null;
    quiz_accuracy: number | null;
    total_minutes: number;
    total_sessions: number;
    active_days: number;
    tracked_questions: number;
    due_now: number;
    mature_questions: number;
    avg_ease: number | null;
    avg_interval_days: number | null;
    reviews_completed: number;
    revision_accuracy: number | null;
  };
}

export interface HealthOut {
  status: string;
  version: string;
  database: string;
  ai_mode: string;
  demo_profile_present: boolean;
}

export interface GenerateAIRequest {
  user_id: number;
  tz_offset?: number;
}

export interface QuizTopicsOut {
  topics: string[];
  mixed_topic: string;
}

export interface QuizHistoryItem {
  id: number;
  question_id: number;
  question: string;
  topic: string;
  selected_index: number;
  correct_index: number;
  is_correct: boolean;
  response_time_ms: number | null;
  mode: string;
  explanation_source: string | null;
  created_at: string;
}

export interface SessionCreatePayload {
  user_id: number;
  session_type: "quiz" | "revision";
  activity: string;
  duration_seconds: number;
  items_completed: number;
  score?: number | null;
}
