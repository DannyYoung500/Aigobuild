import { useMemo, useState } from 'react';
import { ArrowLeft, ArrowRight, Check, ChevronDown, ChevronUp, Pencil } from 'lucide-react';
import {
  formatClarificationAnswers,
  getClarificationProgress,
  type ClarificationAnswer,
  type ClarificationFlow,
} from '../utils/clarificationParser';

interface GuidedQuestionsCardProps {
  flow: ClarificationFlow;
  busy?: boolean;
  /** True when a subsequent user message already answered or superseded this card */
  submitted?: boolean;
  onSubmitAnswers: (
    summaryText: string,
    intent: 'plan' | 'build',
    answers: Record<string, ClarificationAnswer>
  ) => void;
}

export function GuidedQuestionsCard({
  flow,
  busy = false,
  submitted = false,
  onSubmitAnswers,
}: GuidedQuestionsCardProps) {
  const totalQuestions = flow.questions.length;
  const [stepIndex, setStepIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<string, ClarificationAnswer>>({});
  const [customOpenById, setCustomOpenById] = useState<Record<string, boolean>>({});
  const [customDraftById, setCustomDraftById] = useState<Record<string, string>>({});
  const [localSubmitted, setLocalSubmitted] = useState(false);
  const [showSummaryDetails, setShowSummaryDetails] = useState(false);

  const isReviewStep = stepIndex >= totalQuestions;
  const currentQuestion = !isReviewStep ? flow.questions[stepIndex] : null;
  const currentAnswer = currentQuestion ? answers[currentQuestion.id] : undefined;
  const hasSavedAnswers = useMemo(
    () => Object.keys(answers).length > 0,
    [answers]
  );

  const progress = isReviewStep
    ? { current: totalQuestions, total: totalQuestions, percent: 100 }
    : getClarificationProgress(stepIndex, totalQuestions);

  if (submitted || localSubmitted) {
    return (
      <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#111113] p-3.5 space-y-2.5">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <span className="w-5 h-5 rounded-full bg-[#09090b] dark:bg-[#fafafa] text-[#fafafa] dark:text-[#09090b] inline-flex items-center justify-center shrink-0">
              <Check className="w-3 h-3" />
            </span>
            <div className="min-w-0">
              <p className="text-xs font-medium text-[#09090b] dark:text-[#fafafa] truncate">
                {flow.title}
              </p>
              <p className="text-[11px] text-zinc-500">
                Preferences applied to this conversation
              </p>
            </div>
          </div>
          {hasSavedAnswers && (
            <button
              type="button"
              onClick={() => setShowSummaryDetails((v) => !v)}
              className="h-7 px-2.5 rounded-md border border-zinc-200 dark:border-zinc-800 text-[11px] font-medium text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 inline-flex items-center gap-1 shrink-0"
            >
              {showSummaryDetails ? 'Hide' : 'View'}
              {showSummaryDetails ? (
                <ChevronUp className="w-3 h-3" />
              ) : (
                <ChevronDown className="w-3 h-3" />
              )}
            </button>
          )}
        </div>

        {showSummaryDetails && hasSavedAnswers && (
          <div className="pt-2 border-t border-zinc-200 dark:border-zinc-800 divide-y divide-zinc-200/70 dark:divide-zinc-800/70">
            {flow.questions.map((q) => {
              const ans = answers[q.id];
              const display =
                !ans || ans.skipped || !ans.value.trim() ? 'Skipped' : ans.value.trim();
              return (
                <div key={q.id} className="py-2 flex flex-col gap-0.5 text-xs">
                  <span className="text-zinc-500">{q.question}</span>
                  <span className="font-medium text-[#09090b] dark:text-[#fafafa]">
                    {display}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </div>
    );
  }

  const selectOption = (qId: string, label: string) => {
    setAnswers((prev) => ({
      ...prev,
      [qId]: { value: label, isCustom: false, skipped: false },
    }));
    setCustomOpenById((prev) => ({ ...prev, [qId]: false }));
  };

  const toggleCustomInput = (qId: string) => {
    const nextOpen = !customOpenById[qId];
    setCustomOpenById((prev) => ({ ...prev, [qId]: nextOpen }));
    if (nextOpen) {
      const draft = (customDraftById[qId] ?? '').trim();
      setAnswers((prev) => {
        if (draft) {
          return { ...prev, [qId]: { value: draft, isCustom: true, skipped: false } };
        }
        const copy = { ...prev };
        if (copy[qId] && !copy[qId].isCustom) {
          delete copy[qId];
        }
        return copy;
      });
    }
  };

  const handleCustomChange = (qId: string, value: string) => {
    setCustomDraftById((prev) => ({ ...prev, [qId]: value }));
    const trimmed = value.trim();
    setAnswers((prev) => {
      if (!trimmed) {
        const copy = { ...prev };
        delete copy[qId];
        return copy;
      }
      return {
        ...prev,
        [qId]: { value: trimmed, isCustom: true, skipped: false },
      };
    });
  };

  const handleSkipCurrent = () => {
    if (!currentQuestion) return;
    setAnswers((prev) => ({
      ...prev,
      [currentQuestion.id]: { value: '', isCustom: false, skipped: true },
    }));
    setStepIndex((i) => Math.min(i + 1, totalQuestions));
  };

  const handleNext = () => {
    if (!currentQuestion) return;
    if (currentAnswer && !currentAnswer.skipped && !currentAnswer.value.trim()) return;
    setStepIndex((i) => Math.min(i + 1, totalQuestions));
  };

  const handleBack = () => {
    setStepIndex((i) => Math.max(0, i - 1));
  };

  const handleConfirm = (intent: 'plan' | 'build') => {
    if (busy) return;
    const summary = formatClarificationAnswers(flow.title, flow.questions, answers, intent);
    setLocalSubmitted(true);
    onSubmitAnswers(summary, intent, answers);
  };

  const isCustomVisible = currentQuestion
    ? currentQuestion.options.length === 0 || Boolean(customOpenById[currentQuestion.id])
    : false;

  const canAdvanceCurrent = currentQuestion
    ? Boolean(
        currentQuestion.optional ||
          (currentAnswer && !currentAnswer.skipped && currentAnswer.value.trim().length > 0)
      )
    : false;

  const hasValueForCurrent = currentQuestion
    ? Boolean(currentAnswer && !currentAnswer.skipped && currentAnswer.value.trim().length > 0)
    : false;

  return (
    <div
      role="region"
      aria-label={flow.title}
      className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] shadow-sm overflow-hidden"
    >
      {/* Header + progress indicator */}
      <div className="px-4 sm:px-5 pt-4 pb-3 border-b border-zinc-100 dark:border-zinc-800/80 space-y-3">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h3 className="text-sm font-semibold tracking-tight text-[#09090b] dark:text-[#fafafa]">
              {isReviewStep ? 'Review your answers' : flow.title}
            </h3>
            <p className="text-[11px] text-zinc-500 mt-0.5">
              {isReviewStep
                ? 'Confirm your preferences to update the plan or start building.'
                : 'Choose an option below or write your own answer.'}
            </p>
          </div>
          <span
            aria-label={
              isReviewStep
                ? 'Review step'
                : `Question ${progress.current} of ${progress.total}`
            }
            className="text-[11px] font-mono tabular-nums text-zinc-500 shrink-0 pt-0.5"
          >
            {isReviewStep ? 'Review' : `${progress.current}/${progress.total}`}
          </span>
        </div>

        <div
          role="progressbar"
          aria-valuenow={progress.percent}
          aria-valuemin={0}
          aria-valuemax={100}
          className="h-1 w-full rounded-full bg-zinc-200 dark:bg-zinc-800 overflow-hidden"
        >
          <div
            className="h-full rounded-full bg-[#09090b] dark:bg-[#fafafa] transition-all duration-300 ease-out"
            style={{ width: `${progress.percent}%` }}
          />
        </div>
      </div>

      {/* Step Body */}
      <div className="p-4 sm:p-5">
        {!isReviewStep && currentQuestion ? (
          <div key={currentQuestion.id} className="aigo-step-in space-y-3.5">
            <div className="flex items-start justify-between gap-2">
              <p className="text-sm font-medium leading-snug text-[#09090b] dark:text-[#fafafa]">
                {currentQuestion.question}
              </p>
              {currentQuestion.optional && (
                <span className="text-[10px] font-medium text-zinc-500 border border-zinc-200 dark:border-zinc-800 rounded px-1.5 py-0.5 shrink-0">
                  Optional
                </span>
              )}
            </div>

            {currentQuestion.options.length > 0 && (
              <div className="space-y-2" role="radiogroup" aria-label={currentQuestion.question}>
                {currentQuestion.options.map((opt) => {
                  const selected =
                    Boolean(currentAnswer) &&
                    !currentAnswer?.isCustom &&
                    !currentAnswer?.skipped &&
                    currentAnswer?.value === opt.label;
                  return (
                    <button
                      key={opt.label}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      onClick={() => selectOption(currentQuestion.id, opt.label)}
                      className={`w-full min-h-[46px] px-3.5 py-2.5 rounded-xl border text-left transition-colors flex items-start gap-3 ${
                        selected
                          ? 'border-[#09090b] dark:border-[#fafafa] bg-zinc-100 dark:bg-zinc-900'
                          : opt.recommended
                            ? 'border-zinc-300 dark:border-zinc-700 bg-zinc-50/70 dark:bg-[#141417] hover:border-zinc-400 dark:hover:border-zinc-600'
                            : 'border-zinc-200 dark:border-zinc-800 hover:bg-zinc-50 dark:hover:bg-zinc-900/70'
                      }`}
                    >
                      <span
                        aria-hidden="true"
                        className={`mt-0.5 w-4 h-4 rounded-full border inline-flex items-center justify-center shrink-0 transition-colors ${
                          selected
                            ? 'border-[#09090b] dark:border-[#fafafa] bg-[#09090b] dark:bg-[#fafafa] text-[#fafafa] dark:text-[#09090b]'
                            : 'border-zinc-300 dark:border-zinc-600'
                        }`}
                      >
                        {selected && <Check className="w-2.5 h-2.5" />}
                      </span>
                      <span className="min-w-0 flex-1 space-y-0.5">
                        <span className="flex items-center flex-wrap gap-2">
                          <span className="text-[13px] font-medium text-[#09090b] dark:text-[#fafafa]">
                            {opt.label}
                          </span>
                          {opt.recommended && (
                            <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-[#09090b] dark:bg-[#fafafa] text-[#fafafa] dark:text-[#09090b] text-[10px] font-medium uppercase tracking-wider leading-none">
                              Recommended
                            </span>
                          )}
                        </span>
                        {opt.description && (
                          <span className="block text-[11px] text-zinc-500 leading-relaxed">
                            {opt.description}
                          </span>
                        )}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}

            {/* Custom answer option */}
            <div className="space-y-2">
              {currentQuestion.options.length > 0 && (
                <button
                  type="button"
                  onClick={() => toggleCustomInput(currentQuestion.id)}
                  aria-expanded={isCustomVisible}
                  className={`w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-dashed text-left text-xs font-medium inline-flex items-center gap-2 transition-colors ${
                    isCustomVisible || currentAnswer?.isCustom
                      ? 'border-[#09090b] dark:border-[#fafafa] bg-zinc-50 dark:bg-zinc-900 text-[#09090b] dark:text-[#fafafa]'
                      : 'border-zinc-300 dark:border-zinc-700 text-zinc-600 dark:text-zinc-400 hover:bg-zinc-50 dark:hover:bg-zinc-900/60'
                  }`}
                >
                  <Pencil className="w-3.5 h-3.5 shrink-0" />
                  <span>Write a custom answer</span>
                </button>
              )}

              {isCustomVisible && (
                <input
                  type="text"
                  value={customDraftById[currentQuestion.id] ?? ''}
                  onChange={(e) => handleCustomChange(currentQuestion.id, e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && (customDraftById[currentQuestion.id] ?? '').trim()) {
                      e.preventDefault();
                      handleNext();
                    }
                  }}
                  placeholder="Type your answer..."
                  aria-label="Custom answer"
                  className="w-full h-11 px-3.5 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-[#0d0d10] text-sm text-[#09090b] dark:text-[#fafafa] placeholder:text-zinc-400 dark:placeholder:text-zinc-600 outline-none focus:border-[#09090b] dark:focus:border-[#fafafa]"
                />
              )}
            </div>
          </div>
        ) : (
          <div key="review" className="aigo-step-in divide-y divide-zinc-200/80 dark:divide-zinc-800/80">
            {flow.questions.map((q, idx) => {
              const ans = answers[q.id];
              const answeredText =
                !ans || ans.skipped || !ans.value.trim() ? null : ans.value.trim();
              return (
                <div key={q.id} className="py-2.5 first:pt-0 last:pb-0 flex items-start justify-between gap-3">
                  <div className="min-w-0 space-y-0.5">
                    <p className="text-[11px] text-zinc-500">
                      {idx + 1}. {q.question}
                    </p>
                    <p
                      className={`text-xs font-medium break-words ${
                        answeredText
                          ? 'text-[#09090b] dark:text-[#fafafa]'
                          : 'text-zinc-400 dark:text-zinc-500 italic'
                      }`}
                    >
                      {answeredText || 'Skipped (AI will decide)'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setStepIndex(idx)}
                    aria-label={`Edit answer for question ${idx + 1}`}
                    className="h-7 px-2.5 rounded-md border border-zinc-200 dark:border-zinc-800 text-[11px] font-medium text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 shrink-0"
                  >
                    Edit
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Footer Actions */}
      <div className="px-4 sm:px-5 py-3 border-t border-zinc-100 dark:border-zinc-800/80 bg-zinc-50/60 dark:bg-[#0e0e11] flex items-center justify-between gap-2 flex-wrap">
        <button
          type="button"
          onClick={handleBack}
          disabled={stepIndex === 0 || busy}
          className="h-9 px-3 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#141417] text-xs font-medium text-zinc-700 dark:text-zinc-300 inline-flex items-center gap-1.5 hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-40 disabled:pointer-events-none"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Back
        </button>

        {!isReviewStep ? (
          <div className="flex items-center gap-2">
            {currentQuestion?.optional && (
              <button
                type="button"
                onClick={handleSkipCurrent}
                disabled={busy}
                className="h-9 px-3 rounded-lg text-xs font-medium text-zinc-500 hover:text-[#09090b] dark:hover:text-[#fafafa] hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-40"
              >
                Skip
              </button>
            )}
            <button
              type="button"
              onClick={handleNext}
              disabled={busy || (!hasValueForCurrent && !canAdvanceCurrent)}
              className="h-9 px-3.5 rounded-lg bg-[#09090b] dark:bg-[#fafafa] text-[#fafafa] dark:text-[#09090b] text-xs font-medium inline-flex items-center gap-1.5 hover:opacity-90 disabled:opacity-40 disabled:pointer-events-none"
            >
              {stepIndex === totalQuestions - 1 ? 'Review' : 'Next'}
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        ) : (
          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              disabled={busy}
              onClick={() => handleConfirm('plan')}
              className="h-9 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-[#141417] text-xs font-medium text-[#09090b] dark:text-[#fafafa] hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-40"
            >
              Update plan
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => handleConfirm('build')}
              className="h-9 px-3.5 rounded-lg bg-[#09090b] dark:bg-[#fafafa] text-[#fafafa] dark:text-[#09090b] text-xs font-medium hover:opacity-90 disabled:opacity-40"
            >
              Continue to Build
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
