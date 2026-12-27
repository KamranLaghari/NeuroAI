"use client";

import { useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowRight,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronRight,
  HelpCircle,
  Layers,
  Lightbulb,
  ListChecks,
  Loader2,
  RotateCcw,
  Sparkles,
  Target,
  X,
  XCircle,
  Zap,
} from "lucide-react";
import { PageIntro } from "@/components/layout/app-shell";
import { ScoreRing } from "@/components/memory/shared";
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorState,
  InfoNote,
  Progress,
  Skeleton,
  buttonClasses,
} from "@/components/ui/primitives";
import { apiRequest, errorMessage } from "@/lib/api";
import { useAsync } from "@/lib/hooks";
import type {
  Difficulty,
  QuizAnswerResponse,
  QuizGenerateResponse,
  QuizHistoryItem,
  QuizTopicsOut,
} from "@/lib/types";
import { useRequiredUser } from "@/lib/user-context";
import { cn, formatScore } from "@/lib/utils";

const FALLBACK_TOPICS = [
  "Memory & Learning",
  "Neuroscience Basics",
  "Attention & Cognitive Load",
  "Study Strategies",
  "Spaced Repetition",
];
const FALLBACK_MIXED = "Mixed review (your weak areas)";
const OPTION_LETTERS = ["A", "B", "C", "D", "E", "F"];

type Phase = "setup" | "generating" | "active" | "finished";

function difficultyLabel(value: string): string {
  return value.charAt(0).toUpperCase() + value.slice(1);
}

export function QuizStudio() {
  const { user, aiStatus, dataVersion, bumpData } = useRequiredUser();

  const topicsQuery = useAsync<QuizTopicsOut>((signal) => apiRequest<QuizTopicsOut>("/api/quiz/topics", { signal }), []);
  const topics = topicsQuery.data?.topics ?? FALLBACK_TOPICS;
  const mixedTopic = topicsQuery.data?.mixed_topic ?? FALLBACK_MIXED;

  const historyQuery = useAsync<QuizHistoryItem[]>(
    (signal) => apiRequest<QuizHistoryItem[]>("/api/quiz/history", { query: { user_id: user.id, limit: 200 }, signal }),
    [user.id, dataVersion],
  );

  // ------------------------------------------------------------------ setup state
  const [phase, setPhase] = useState<Phase>("setup");
  const [topic, setTopic] = useState("");
  const [customTopic, setCustomTopic] = useState("");
  const [difficulty, setDifficulty] = useState<Difficulty>("medium");
  const [numQuestions, setNumQuestions] = useState(4);
  const [generateError, setGenerateError] = useState<string | null>(null);

  // ------------------------------------------------------------------- quiz state
  const [quiz, setQuiz] = useState<QuizGenerateResponse | null>(null);
  const [answers, setAnswers] = useState<QuizAnswerResponse[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [sessionSaved, setSessionSaved] = useState(false);
  const [sessionError, setSessionError] = useState<string | null>(null);
  const [savingSession, setSavingSession] = useState(false);

  const questionStartRef = useRef(0);
  const quizStartedAtRef = useRef(0);
  const lastSettingsRef = useRef<{ topic: string; difficulty: Difficulty; count: number }>({
    topic: "",
    difficulty: "medium",
    count: 4,
  });

  const customTrimmed = customTopic.trim();
  const selectedTopic = topic || topics[0] || FALLBACK_TOPICS[0];
  const customTooShort = customTrimmed.length === 1;

  // ---------------------------------------------------------- data-driven focus areas
  const topicStats = useMemo(() => {
    const map = new Map<string, { attempts: number; correct: number }>();
    for (const item of historyQuery.data ?? []) {
      const entry = map.get(item.topic) ?? { attempts: 0, correct: 0 };
      entry.attempts += 1;
      if (item.is_correct) entry.correct += 1;
      map.set(item.topic, entry);
    }
    return [...map.entries()]
      .map(([name, value]) => ({
        topic: name,
        attempts: value.attempts,
        correct: value.correct,
        accuracy: Math.round((1000 * value.correct) / value.attempts) / 10,
      }))
      .sort((a, b) => a.accuracy - b.accuracy);
  }, [historyQuery.data]);

  const totalAnswered = (historyQuery.data ?? []).length;
  const totalCorrect = (historyQuery.data ?? []).filter((item) => item.is_correct).length;
  const overallAccuracy = totalAnswered > 0 ? Math.round((1000 * totalCorrect) / totalAnswered) / 10 : null;

  // ------------------------------------------------------------------- actions
  async function generate(overrides?: { topic?: string; difficulty?: Difficulty; count?: number }) {
    const useCustom = !overrides && customTrimmed.length >= 2;
    const requestedTopic = overrides?.topic ?? (useCustom ? customTrimmed : selectedTopic);
    const requestedDifficulty = overrides?.difficulty ?? difficulty;
    const requestedCount = overrides?.count ?? numQuestions;

    setPhase("generating");
    setGenerateError(null);
    setSubmitError(null);
    setSessionError(null);
    setSessionSaved(false);
    try {
      const result = await apiRequest<QuizGenerateResponse>("/api/quiz/generate", {
        method: "POST",
        body: {
          user_id: user.id,
          topic: requestedTopic,
          difficulty: requestedDifficulty,
          num_questions: requestedCount,
        },
      });
      lastSettingsRef.current = { topic: requestedTopic, difficulty: requestedDifficulty, count: requestedCount };
      setQuiz(result);
      setAnswers([]);
      setCurrentIndex(0);
      setSelectedIndex(null);
      quizStartedAtRef.current = Date.now();
      questionStartRef.current = performance.now();
      setPhase("active");
    } catch (error) {
      setGenerateError(errorMessage(error));
      setPhase("setup");
    }
  }

  async function submitAnswer() {
    if (!quiz || selectedIndex === null || submitting) return;
    const question = quiz.questions[currentIndex];
    if (!question) return;
    setSubmitting(true);
    setSubmitError(null);
    try {
      const responseMs = Math.min(600_000, Math.max(0, Math.round(performance.now() - questionStartRef.current)));
      const answer = await apiRequest<QuizAnswerResponse>("/api/quiz/answer", {
        method: "POST",
        body: {
          user_id: user.id,
          question_id: question.id,
          selected_index: selectedIndex,
          response_time_ms: responseMs,
          quiz_session_id: quiz.session_id,
          mode: "quiz",
        },
      });
      setAnswers((prev) => [...prev, answer]);
    } catch (error) {
      setSubmitError(errorMessage(error));
    } finally {
      setSubmitting(false);
    }
  }

  async function recordSession(finalAnswers: QuizAnswerResponse[], startedAt: number) {
    setSavingSession(true);
    setSessionError(null);
    try {
      const correct = finalAnswers.filter((item) => item.is_correct).length;
      const score = finalAnswers.length > 0 ? Math.round((1000 * correct) / finalAnswers.length) / 10 : 0;
      const durationSeconds = Math.min(7200, Math.max(1, Math.round((Date.now() - startedAt) / 1000)));
      await apiRequest("/api/sessions", {
        method: "POST",
        body: {
          user_id: user.id,
          session_type: "quiz",
          activity: "quiz",
          duration_seconds: durationSeconds,
          items_completed: finalAnswers.length,
          score,
        },
      });
      setSessionSaved(true);
      bumpData();
    } catch (error) {
      setSessionError(errorMessage(error));
    } finally {
      setSavingSession(false);
    }
  }

  function goNext() {
    if (!quiz) return;
    if (currentIndex + 1 < quiz.questions.length) {
      setCurrentIndex((index) => index + 1);
      setSelectedIndex(null);
      setSubmitError(null);
      questionStartRef.current = performance.now();
    } else {
      setPhase("finished");
      void recordSession(answers, quizStartedAtRef.current);
    }
  }

  function resetToSetup() {
    setPhase("setup");
    setQuiz(null);
    setAnswers([]);
    setCurrentIndex(0);
    setSelectedIndex(null);
    setGenerateError(null);
    setSubmitError(null);
    setSessionError(null);
    setSessionSaved(false);
  }

  // ------------------------------------------------------------------ rendering
  const questions = quiz?.questions ?? [];
  const currentQuestion = questions[currentIndex];
  const currentAnswer: QuizAnswerResponse | undefined = answers[currentIndex];
  const answeredCount = answers.length;

  return (
    <div>
      <PageIntro
        eyebrow="AI Learning Assistant"
        title="Quiz yourself, understand mistakes, plan the week"
        description="Gemini writes practice questions, explains wrong answers, drafts a five-day study schedule and summarises your recorded performance. Every AI response is validated JSON, and a built-in engine takes over when Gemini is unavailable."
        icon={Sparkles}
      >
        {aiStatus ? (
          <Badge tone={aiStatus.configured ? "emerald" : "amber"} icon={Sparkles}>
            {aiStatus.configured ? `Gemini live · ${aiStatus.model}` : "Fallback mode · no API key"}
          </Badge>
        ) : null}
      </PageIntro>

      <InfoNote tone="info" icon={Zap} className="mb-6" title="How AI is used here">
        {aiStatus?.configured
          ? "Gemini is configured on the backend. Only anonymised learning statistics — topic accuracy, scores, due reviews, the question being discussed — are sent with each request. Your name and email are never included."
          : "No Gemini API key is configured, so NeuroLearn AI is running in fallback mode: quizzes come from a curated 40-question bank, explanations from stored notes and plans from a rule-based engine. Add GEMINI_API_KEY to backend/.env to switch on live generation."}{" "}
        AI output is never trusted blindly — questions, explanations and plans are parsed and screened before display,
        and each card shows which source produced it.
      </InfoNote>

      {/* ================================================================ QUIZ STUDIO */}
      <Card className="overflow-hidden p-5 sm:p-7" data-testid="quiz-studio">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-violet-400/25 bg-violet-500/15 text-violet-100">
              <HelpCircle className="h-4 w-4" aria-hidden />
            </span>
            <div>
              <h3 className="text-base font-semibold text-white">Quiz Studio</h3>
              <p className="text-xs text-slate-400">Retrieval practice with instant grading and answer explanations</p>
            </div>
          </div>
          {phase === "active" && quiz ? (
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone={quiz.source === "gemini" ? "cyan" : "slate"} icon={quiz.source === "gemini" ? Sparkles : BookOpen}>
                {quiz.source === "gemini" ? "Gemini-generated" : "Built-in question bank"}
              </Badge>
              <Badge tone="slate" className="capitalize">{quiz.difficulty}</Badge>
            </div>
          ) : null}
        </div>

        {/* ------------------------------------------------------------- SETUP */}
        {phase === "setup" ? (
          <div className="grid gap-6 lg:grid-cols-[1.15fr_0.85fr]">
            <div className="space-y-5">
              {generateError ? (
                <InfoNote tone="warning" icon={AlertCircle} title="Quiz could not be generated">
                  {generateError}
                </InfoNote>
              ) : null}

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="quiz-topic" className="field-label">Topic</label>
                  <select
                    id="quiz-topic"
                    value={selectedTopic}
                    onChange={(event) => setTopic(event.target.value)}
                    className="field"
                    data-testid="quiz-topic"
                  >
                    {topics.map((item) => (
                      <option key={item} value={item}>{item}</option>
                    ))}
                    <option value={mixedTopic}>{mixedTopic}</option>
                  </select>
                  <p className="mt-1.5 text-[11px] leading-relaxed text-slate-500">
                    “Mixed review” picks your weakest topics from stored quiz results (or a balanced mix if you have no history yet).
                  </p>
                </div>
                <div>
                  <label htmlFor="quiz-custom-topic" className="field-label">Or ask your own topic</label>
                  <input
                    id="quiz-custom-topic"
                    type="text"
                    value={customTopic}
                    onChange={(event) => setCustomTopic(event.target.value.slice(0, 80))}
                    placeholder="e.g. How does sleep affect memory?"
                    className="field"
                    maxLength={80}
                    data-testid="quiz-custom-topic"
                  />
                  <p className={cn("mt-1.5 text-[11px] leading-relaxed", customTooShort ? "text-amber-300" : "text-slate-500")}>
                    {customTooShort
                      ? "Type at least 2 characters, or leave it empty to use the topic list."
                      : "Optional. If filled, it replaces the topic above."}
                  </p>
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <p className="field-label">Difficulty</p>
                  <div className="flex rounded-xl border border-white/[0.08] bg-[#060a1a]/70 p-1" role="group" aria-label="Quiz difficulty">
                    {(["easy", "medium", "hard"] as Difficulty[]).map((level) => (
                      <button
                        key={level}
                        type="button"
                        onClick={() => setDifficulty(level)}
                        aria-pressed={difficulty === level}
                        data-testid={`quiz-difficulty-${level}`}
                        className={cn(
                          "flex-1 rounded-lg px-3 py-2 text-xs font-medium capitalize transition",
                          difficulty === level ? "bg-gradient-to-r from-violet-500 to-indigo-500 text-white shadow" : "text-slate-400 hover:text-white",
                        )}
                      >
                        {level}
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <p className="field-label">Questions</p>
                  <div className="flex rounded-xl border border-white/[0.08] bg-[#060a1a]/70 p-1" role="group" aria-label="Number of questions">
                    {[3, 4, 5, 6].map((count) => (
                      <button
                        key={count}
                        type="button"
                        onClick={() => setNumQuestions(count)}
                        aria-pressed={numQuestions === count}
                        data-testid={`quiz-count-${count}`}
                        className={cn(
                          "flex-1 rounded-lg px-3 py-2 text-xs font-medium transition",
                          numQuestions === count ? "bg-gradient-to-r from-violet-500 to-indigo-500 text-white shadow" : "text-slate-400 hover:text-white",
                        )}
                      >
                        {count}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <Button
                  size="lg"
                  onClick={() => void generate()}
                  disabled={customTooShort || topicsQuery.loading}
                  data-testid="quiz-generate"
                >
                  <Sparkles className="h-4 w-4" aria-hidden />
                  Generate quiz
                </Button>
                <Button
                  variant="outline"
                  size="lg"
                  onClick={() => void generate({ topic: mixedTopic, difficulty: "easy", count: 4 })}
                  data-testid="quiz-mixed-generate"
                >
                  <Target className="h-4 w-4" aria-hidden />
                  Quick mixed review (4)
                </Button>
              </div>
              <p className="text-[11px] leading-relaxed text-slate-500">
                {aiStatus?.configured
                  ? "Gemini writes fresh questions for this topic; if any item fails validation, the built-in bank fills the gap and the quiz tells you."
                  : "Without a Gemini key, questions are drawn from the built-in bank (8 per topic). Once a key is added, Gemini writes new questions for any topic."}{" "}
                Correct answers stay on the server until you submit, and every answer updates your spaced-repetition schedule.
              </p>
            </div>

            <div className="rounded-2xl border border-white/[0.08] bg-[#060a1a]/55 p-4 sm:p-5">
              <div className="flex items-center justify-between gap-2">
                <h4 className="flex items-center gap-2 text-sm font-semibold text-white">
                  <Layers className="h-4 w-4 text-cyan-300" aria-hidden />
                  Your quiz profile
                </h4>
                {overallAccuracy !== null ? <Badge tone="slate">{formatScore(overallAccuracy)}% overall</Badge> : null}
              </div>
              <p className="mt-1 text-[11px] text-slate-500">
                Built from your stored quiz answers. Lower-accuracy topics are your revision priorities.
              </p>

              {historyQuery.loading && !historyQuery.data ? (
                <div className="mt-4 space-y-2.5">
                  <Skeleton className="h-12 w-full" />
                  <Skeleton className="h-12 w-full" />
                  <Skeleton className="h-12 w-full" />
                </div>
              ) : historyQuery.error && !historyQuery.data ? (
                <ErrorState compact className="mt-4" message={historyQuery.error} onRetry={historyQuery.reload} />
              ) : topicStats.length === 0 ? (
                <EmptyState
                  compact
                  className="mt-4"
                  icon={Target}
                  title="No quiz history yet"
                  description="Answer your first quiz and this panel will show accuracy per topic plus a data-driven list of revision priorities."
                />
              ) : (
                <>
                  <div className="mt-4 space-y-3">
                    {topicStats.slice(0, 5).map((row) => (
                      <div key={row.topic}>
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="truncate font-medium text-slate-200">{row.topic}</span>
                          <span className="flex shrink-0 items-center gap-2">
                            <span className="text-slate-400 tabular-nums">{formatScore(row.accuracy)}%</span>
                            <Badge tone={row.accuracy < 75 ? "amber" : row.accuracy >= 85 ? "emerald" : "violet"} className="px-2 py-0 text-[10px]">
                              {row.accuracy < 75 ? "Revise" : row.accuracy >= 85 ? "Strong" : "Developing"}
                            </Badge>
                          </span>
                        </div>
                        <Progress
                          value={row.accuracy}
                          size="sm"
                          tone={row.accuracy < 75 ? "amber" : row.accuracy >= 85 ? "emerald" : "violet"}
                          className="mt-1.5"
                          label={`${row.topic} accuracy`}
                        />
                        <p className="mt-1 text-[10px] text-slate-500">{row.correct} of {row.attempts} correct</p>
                      </div>
                    ))}
                  </div>
                  <div className="mt-4 rounded-xl border border-white/[0.07] bg-white/[0.03] p-3 text-[11px] leading-relaxed text-slate-400">
                    <span className="font-medium text-slate-200">Revision topics from your data:</span>{" "}
                    {topicStats.filter((row) => row.accuracy < 80).slice(0, 3).map((row) => row.topic).join(", ") || "none below 80% — keep mixing topics to stay sharp."}
                  </div>
                </>
              )}
            </div>
          </div>
        ) : null}

        {/* -------------------------------------------------------- GENERATING */}
        {phase === "generating" ? (
          <div className="flex flex-col items-center rounded-2xl border border-white/[0.07] bg-[#060a1a]/60 px-5 py-14 text-center" data-testid="quiz-generating">
            <span className="relative flex h-16 w-16 items-center justify-center">
              <span className="absolute inset-0 animate-ping rounded-2xl bg-violet-500/25" aria-hidden />
              <span className="relative flex h-14 w-14 items-center justify-center rounded-2xl border border-violet-400/30 bg-violet-500/15 text-violet-200">
                <Sparkles className="h-6 w-6" aria-hidden />
              </span>
            </span>
            <p className="font-display mt-5 text-xl font-semibold text-white">
              {aiStatus?.configured ? "Gemini is drafting your quiz…" : "Building your quiz from the question bank…"}
            </p>
            <p className="mt-2 max-w-md text-sm leading-relaxed text-slate-400">
              {aiStatus?.configured
                ? "Questions are checked for four distinct options, one correct answer and safe wording before they are shown."
                : "Selecting questions that match your topic, difficulty and weak areas."}
            </p>
            <div className="mt-6 w-full max-w-sm space-y-2.5">
              <Skeleton className="mx-auto h-3 w-3/4" />
              <Skeleton className="mx-auto h-3 w-1/2" />
              <Skeleton className="mx-auto h-3 w-2/3" />
            </div>
          </div>
        ) : null}

        {/* ------------------------------------------------------------ ACTIVE */}
        {phase === "active" && quiz && currentQuestion ? (
          <div className="space-y-5" data-testid="quiz-active">
            {quiz.notice ? (
              <InfoNote tone="warning" icon={AlertCircle}>{quiz.notice}</InfoNote>
            ) : null}

            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/[0.08] bg-[#060a1a]/55 px-4 py-3">
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone="violet">{quiz.topic}</Badge>
                <span className="text-xs text-slate-400">
                  Question {currentIndex + 1} of {questions.length}
                </span>
              </div>
              <div className="flex items-center gap-1.5" aria-label={`${answeredCount} of ${questions.length} answered`}>
                {questions.map((item, index) => {
                  const done = answers[index];
                  return (
                    <span
                      key={item.id}
                      className={cn(
                        "h-2 rounded-full transition-all",
                        done ? (done.is_correct ? "w-6 bg-emerald-400" : "w-6 bg-rose-400") : index === currentIndex ? "w-6 bg-indigo-400" : "w-2 bg-white/15",
                      )}
                    />
                  );
                })}
              </div>
              <span className="text-xs text-slate-400">
                {answers.filter((item) => item.is_correct).length} correct so far
              </span>
            </div>

            <div className="rounded-2xl border border-white/[0.08] bg-gradient-to-b from-white/[0.04] to-transparent p-5 sm:p-6">
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone="slate" className="capitalize">{difficultyLabel(quiz.difficulty)}</Badge>
                <Badge tone={currentQuestion.source === "gemini" ? "cyan" : "slate"} icon={currentQuestion.source === "gemini" ? Sparkles : BookOpen}>
                  {currentQuestion.source === "gemini" ? "Written by Gemini" : "From the built-in bank"}
                </Badge>
                <Badge tone="violet">{currentQuestion.topic}</Badge>
              </div>
              <h4 className="font-display mt-4 text-xl leading-snug font-semibold text-white sm:text-[22px]" data-testid="quiz-question">
                {currentQuestion.question}
              </h4>

              <div className="mt-5 grid gap-2.5" role="group" aria-label="Answer options">
                {currentQuestion.options.map((option, index) => {
                  const isSelected = selectedIndex === index;
                  const isCorrect = currentAnswer ? currentAnswer.correct_index === index : false;
                  const isPickedWrong = currentAnswer ? !currentAnswer.is_correct && currentAnswer.selected_index === index : false;
                  const locked = Boolean(currentAnswer);
                  return (
                    <button
                      key={`${currentQuestion.id}-${index}`}
                      type="button"
                      disabled={locked}
                      onClick={() => setSelectedIndex(index)}
                      aria-pressed={locked ? undefined : isSelected}
                      data-testid={`quiz-option-${index}`}
                      data-state={locked ? (isCorrect ? "correct" : isPickedWrong ? "wrong" : "idle") : isSelected ? "selected" : "idle"}
                      className={cn(
                        "flex w-full items-center gap-3.5 rounded-xl border px-4 py-3.5 text-left text-sm transition-all duration-150",
                        !locked && !isSelected && "border-white/[0.09] bg-white/[0.03] text-slate-200 hover:border-white/25 hover:bg-white/[0.06]",
                        !locked && isSelected && "border-indigo-400/70 bg-indigo-500/15 text-white shadow-[0_0_0_3px_rgba(99,102,241,0.15)]",
                        locked && isCorrect && "border-emerald-400/60 bg-emerald-500/15 text-emerald-50",
                        locked && isPickedWrong && "border-rose-400/60 bg-rose-500/15 text-rose-50",
                        locked && !isCorrect && !isPickedWrong && "border-white/[0.06] bg-white/[0.02] text-slate-500",
                      )}
                    >
                      <span
                        className={cn(
                          "flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border text-xs font-semibold",
                          !locked && !isSelected && "border-white/15 bg-white/[0.04] text-slate-300",
                          !locked && isSelected && "border-indigo-300 bg-indigo-500 text-white",
                          locked && isCorrect && "border-emerald-300 bg-emerald-500 text-white",
                          locked && isPickedWrong && "border-rose-300 bg-rose-500 text-white",
                          locked && !isCorrect && !isPickedWrong && "border-white/10 bg-white/[0.03] text-slate-500",
                        )}
                      >
                        {locked && isCorrect ? <Check className="h-3.5 w-3.5" strokeWidth={3} aria-hidden /> : locked && isPickedWrong ? <X className="h-3.5 w-3.5" strokeWidth={3} aria-hidden /> : OPTION_LETTERS[index]}
                      </span>
                      <span className="flex-1">{option}</span>
                    </button>
                  );
                })}
              </div>

              {submitError ? (
                <InfoNote tone="warning" icon={AlertCircle} className="mt-4" title="Answer could not be submitted">
                  {submitError}
                </InfoNote>
              ) : null}

              {!currentAnswer ? (
                <div className="mt-5 flex flex-wrap items-center gap-3">
                  <Button
                    size="lg"
                    onClick={() => void submitAnswer()}
                    disabled={selectedIndex === null}
                    loading={submitting}
                    data-testid="quiz-submit"
                  >
                    {submitting ? "Grading…" : "Submit answer"}
                    {!submitting ? <ArrowRight className="h-4 w-4" aria-hidden /> : null}
                  </Button>
                  <button
                    type="button"
                    onClick={resetToSetup}
                    className="text-xs text-slate-400 underline-offset-4 transition hover:text-slate-200 hover:underline"
                  >
                    Cancel quiz
                  </button>
                </div>
              ) : null}
            </div>

            {currentAnswer ? (
              <div className="animate-fade-up space-y-4" data-testid="quiz-feedback">
                <div
                  className={cn(
                    "flex flex-wrap items-center justify-between gap-3 rounded-2xl border px-4 py-3.5",
                    currentAnswer.is_correct
                      ? "border-emerald-400/30 bg-emerald-500/[0.09]"
                      : "border-rose-400/30 bg-rose-500/[0.09]",
                  )}
                >
                  <div className="flex items-center gap-3">
                    {currentAnswer.is_correct ? (
                      <CheckCircle2 className="h-5 w-5 text-emerald-300" aria-hidden />
                    ) : (
                      <XCircle className="h-5 w-5 text-rose-300" aria-hidden />
                    )}
                    <div>
                      <p className={cn("text-sm font-semibold", currentAnswer.is_correct ? "text-emerald-100" : "text-rose-100")}>
                        {currentAnswer.is_correct ? "Correct!" : `Not quite — the correct answer is “${currentAnswer.correct_option}”.`}
                      </p>
                      <p className="text-xs text-slate-400">
                        You chose “{currentAnswer.selected_option}”. Graded on the server and saved to your answer history.
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone={currentAnswer.is_correct ? "emerald" : "amber"} icon={RotateCcw}>
                      Next review: {currentAnswer.revision.next_review_label}
                    </Badge>
                    <Badge tone="slate">
                      Interval {currentAnswer.revision.interval_days}d · ease {currentAnswer.revision.ease_factor.toFixed(2)}
                    </Badge>
                  </div>
                </div>

                <div className="rounded-2xl border border-white/[0.08] bg-[#060a1a]/55 p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h4 className="flex items-center gap-2 text-sm font-semibold text-white">
                      <Lightbulb className="h-4 w-4 text-amber-300" aria-hidden />
                      {currentAnswer.is_correct ? "Why that's right" : "Why the right answer is right"}
                    </h4>
                    <Badge tone={currentAnswer.explanation.source === "gemini" ? "cyan" : "slate"} icon={currentAnswer.explanation.source === "gemini" ? Sparkles : BookOpen}>
                      {currentAnswer.explanation.source === "gemini" ? "Gemini explanation" : "Built-in explanation"}
                    </Badge>
                  </div>
                  <p className="mt-3 text-sm leading-relaxed text-slate-200">{currentAnswer.explanation.explanation}</p>

                  {currentAnswer.explanation.misconception ? (
                    <div className="mt-4 rounded-xl border border-amber-400/20 bg-amber-500/[0.06] p-3.5 text-[13px] leading-relaxed text-amber-50/90">
                      <p className="text-[11px] font-semibold tracking-wide text-amber-200 uppercase">Common misconception</p>
                      <p className="mt-1">{currentAnswer.explanation.misconception}</p>
                    </div>
                  ) : null}
                  {currentAnswer.explanation.tip ? (
                    <div className="mt-3 rounded-xl border border-cyan-400/20 bg-cyan-500/[0.06] p-3.5 text-[13px] leading-relaxed text-cyan-50/90">
                      <p className="text-[11px] font-semibold tracking-wide text-cyan-200 uppercase">Try this tip</p>
                      <p className="mt-1">{currentAnswer.explanation.tip}</p>
                    </div>
                  ) : null}
                  {currentAnswer.explanation.notice ? (
                    <p className="mt-3 text-[11px] leading-relaxed text-slate-500">{currentAnswer.explanation.notice}</p>
                  ) : null}
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <Button size="lg" onClick={goNext} data-testid="quiz-next">
                    {currentIndex + 1 < questions.length ? `Next question (${currentIndex + 2} of ${questions.length})` : "See my results"}
                    <ChevronRight className="h-4 w-4" aria-hidden />
                  </Button>
                  <span className="text-xs text-slate-500">
                    {currentAnswer.is_correct
                      ? "Nice — this question's next review moved further into the future."
                      : "No problem — this question comes back sooner so you can master it."}
                  </span>
                </div>
              </div>
            ) : null}
          </div>
        ) : null}

        {/* ---------------------------------------------------------- FINISHED */}
        {phase === "finished" && quiz ? (
          <QuizResults
            quiz={quiz}
            answers={answers}
            sessionSaved={sessionSaved}
            sessionError={sessionError}
            savingSession={savingSession}
            onRetrySession={() => void recordSession(answers, quizStartedAtRef.current)}
            onNewQuiz={resetToSetup}
            onRepeat={() => void generate(lastSettingsRef.current)}
          />
        ) : null}
      </Card>
    </div>
  );
}

function QuizResults({
  quiz,
  answers,
  sessionSaved,
  sessionError,
  savingSession,
  onRetrySession,
  onNewQuiz,
  onRepeat,
}: {
  quiz: QuizGenerateResponse;
  answers: QuizAnswerResponse[];
  sessionSaved: boolean;
  sessionError: string | null;
  savingSession: boolean;
  onRetrySession: () => void;
  onNewQuiz: () => void;
  onRepeat: () => void;
}) {
  const correct = answers.filter((item) => item.is_correct).length;
  const total = answers.length;
  const accuracy = total > 0 ? Math.round((1000 * correct) / total) / 10 : 0;
  const wrongAnswers = answers.filter((item) => !item.is_correct);

  const byTopic = new Map<string, { total: number; correct: number }>();
  answers.forEach((item) => {
    const entry = byTopic.get(item.topic) ?? { total: 0, correct: 0 };
    entry.total += 1;
    if (item.is_correct) entry.correct += 1;
    byTopic.set(item.topic, entry);
  });

  return (
    <div className="animate-fade-up space-y-6" data-testid="quiz-results">
      {quiz.notice ? <InfoNote tone="warning" icon={AlertCircle}>{quiz.notice}</InfoNote> : null}

      <div className="flex flex-col items-center gap-6 rounded-2xl border border-white/[0.08] bg-[#060a1a]/55 p-5 sm:flex-row sm:items-start sm:p-6">
        <ScoreRing score={accuracy} label="Accuracy" />
        <div className="min-w-0 flex-1 text-center sm:text-left">
          <div className="flex flex-wrap items-center justify-center gap-2 sm:justify-start">
            <Badge tone={quiz.source === "gemini" ? "cyan" : "slate"} icon={quiz.source === "gemini" ? Sparkles : BookOpen}>
              {quiz.source === "gemini" ? "Gemini-generated quiz" : "Built-in question bank"}
            </Badge>
            <Badge tone="violet">{quiz.topic}</Badge>
            <Badge tone="slate" className="capitalize">{quiz.difficulty}</Badge>
          </div>
          <h3 className="font-display mt-3 text-2xl font-semibold text-white" data-testid="quiz-score">
            {correct} of {total} correct
          </h3>
          <p className="mt-1.5 text-sm leading-relaxed text-slate-400">
            {accuracy >= 80
              ? "Strong round. These questions move further out in your review schedule; the ones you missed will come back sooner."
              : accuracy >= 50
                ? "Solid effort. Every answer — right or wrong — updated the spaced-repetition schedule, so the next review will target what slipped."
                : "Tricky set. That's useful information: the questions you missed are now queued for earlier review, and the explanations below are a good place to start."}
          </p>

          <div className="mt-4 flex flex-wrap items-center justify-center gap-2 sm:justify-start">
            {savingSession ? (
              <Badge tone="slate" icon={Loader2}>Saving session to your activity log…</Badge>
            ) : sessionSaved ? (
              <Badge tone="emerald" icon={CheckCircle2}>Session saved to your activity log</Badge>
            ) : sessionError ? (
              <Badge tone="rose" icon={AlertCircle}>Session not saved yet</Badge>
            ) : null}
          </div>
          {sessionError ? (
            <div className="mt-3 flex flex-col items-center gap-2 sm:items-start">
              <p className="text-xs text-rose-200/80">{sessionError} Your answers and schedule updates are already stored; only the session summary is missing.</p>
              <Button variant="secondary" size="sm" onClick={onRetrySession} loading={savingSession}>
                <RotateCcw className="h-3.5 w-3.5" aria-hidden />
                Retry saving session
              </Button>
            </div>
          ) : null}
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-[0.8fr_1.2fr]">
        <div className="rounded-2xl border border-white/[0.08] bg-white/[0.03] p-5">
          <h4 className="flex items-center gap-2 text-sm font-semibold text-white">
            <ListChecks className="h-4 w-4 text-cyan-300" aria-hidden />
            This quiz by topic
          </h4>
          <div className="mt-3.5 space-y-3">
            {[...byTopic.entries()].map(([topicName, value]) => {
              const pct = Math.round((1000 * value.correct) / value.total) / 10;
              return (
                <div key={topicName}>
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="truncate font-medium text-slate-200">{topicName}</span>
                    <span className="text-slate-400 tabular-nums">{value.correct}/{value.total} · {formatScore(pct)}%</span>
                  </div>
                  <Progress value={pct} size="sm" tone={pct >= 75 ? "emerald" : pct >= 50 ? "violet" : "amber"} className="mt-1.5" />
                </div>
              );
            })}
          </div>

          <div className="mt-5 border-t border-white/[0.07] pt-4">
            <p className="text-xs font-semibold tracking-wide text-slate-400 uppercase">Suggested next steps</p>
            <ul className="mt-2 space-y-2 text-[13px] leading-relaxed text-slate-400">
              {wrongAnswers.length > 0 ? (
                <li className="flex gap-2">
                  <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-amber-400" aria-hidden />
                  <span>
                    Your {wrongAnswers.length} missed question{wrongAnswers.length === 1 ? " is" : "s are"} now due for review{" "}
                    {wrongAnswers[0].revision.next_review_label === "tomorrow" ? "tomorrow" : wrongAnswers[0].revision.next_review_label.replace("in ", "in ")}. Check the{" "}
                    <Link href="/revision" className="text-indigo-300 underline-offset-2 hover:underline">revision queue</Link>.
                  </span>
                </li>
              ) : (
                <li className="flex gap-2">
                  <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-400" aria-hidden />
                  <span>Clean sweep — all {total} questions are scheduled further out. Try a harder difficulty or a mixed review to widen coverage.</span>
                </li>
              )}
              <li className="flex gap-2">
                <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-violet-400" aria-hidden />
                <span>Want a plan? Generate a five-day study schedule below — it uses your latest stats.</span>
              </li>
            </ul>
          </div>

          <div className="mt-5 flex flex-wrap gap-2.5">
            <Button onClick={onRepeat} data-testid="quiz-repeat">
              <Sparkles className="h-4 w-4" aria-hidden />
              Generate another like this
            </Button>
            <Button variant="secondary" onClick={onNewQuiz} data-testid="quiz-new">
              Change topic
            </Button>
            <Link href="/revision" className={buttonClasses("ghost", "md")}>
              Revision queue
              <ArrowRight className="h-4 w-4" aria-hidden />
            </Link>
          </div>
        </div>

        <div className="rounded-2xl border border-white/[0.08] bg-white/[0.03] p-5">
          <h4 className="flex items-center gap-2 text-sm font-semibold text-white">
            <BookOpen className="h-4 w-4 text-violet-300" aria-hidden />
            Answer review
          </h4>
          <p className="mt-1 text-xs text-slate-500">Every question with your answer, the correct answer and the explanation that was shown.</p>
          <div className="mt-4 space-y-3">
            {answers.map((item, index) => (
              <div
                key={item.result_id}
                className={cn(
                  "rounded-xl border p-4",
                  item.is_correct ? "border-emerald-400/20 bg-emerald-500/[0.04]" : "border-rose-400/20 bg-rose-500/[0.04]",
                )}
              >
                <div className="flex items-start gap-3">
                  <span
                    className={cn(
                      "mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-lg text-xs font-semibold",
                      item.is_correct ? "bg-emerald-500/20 text-emerald-200" : "bg-rose-500/20 text-rose-200",
                    )}
                  >
                    {index + 1}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-slate-100">{quiz.questions[index]?.question ?? `Question ${index + 1}`}</p>
                    <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
                      <span className={cn("inline-flex items-center gap-1 rounded-lg border px-2 py-0.5", item.is_correct ? "border-emerald-400/25 bg-emerald-500/10 text-emerald-100" : "border-rose-400/25 bg-rose-500/10 text-rose-100")}>
                        {item.is_correct ? <Check className="h-3 w-3" aria-hidden /> : <X className="h-3 w-3" aria-hidden />}
                        You: {item.selected_option}
                      </span>
                      {!item.is_correct ? (
                        <span className="inline-flex items-center gap-1 rounded-lg border border-emerald-400/25 bg-emerald-500/10 px-2 py-0.5 text-emerald-100">
                          <Check className="h-3 w-3" aria-hidden /> Correct: {item.correct_option}
                        </span>
                      ) : null}
                      <Badge tone={item.explanation.source === "gemini" ? "cyan" : "slate"} className="px-2 py-0 text-[10px]">
                        {item.explanation.source === "gemini" ? "Gemini explanation" : "Built-in explanation"}
                      </Badge>
                      <Badge tone="slate" className="px-2 py-0 text-[10px]">
                        Next: {item.revision.next_review_label}
                      </Badge>
                    </div>
                    <p className="mt-2.5 text-[13px] leading-relaxed text-slate-400">{item.explanation.explanation}</p>
                    {item.explanation.tip ? (
                      <p className="mt-1.5 text-xs leading-relaxed text-cyan-100/80">Tip: {item.explanation.tip}</p>
                    ) : null}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
