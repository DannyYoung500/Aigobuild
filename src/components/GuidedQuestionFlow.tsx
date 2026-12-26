import { useState } from 'react';
import { ArrowLeft, ArrowRight, Check, PencilLine, X } from 'lucide-react';

export function GuidedQuestionFlow({
  questions,
  onClose,
  onSubmit,
}: {
  questions: string[];
  onClose: () => void;
  onSubmit: (answers: string[]) => void;
}) {
  const [step, setStep] = useState(0);
  const [choice, setChoice] = useState<'recommended' | 'custom' | null>(null);
  const [customAnswer, setCustomAnswer] = useState('');
  const [answers, setAnswers] = useState<string[]>([]);

  if (questions.length === 0) return null;

  const question = questions[step];
  const isLast = step === questions.length - 1;
  const canContinue = choice === 'recommended' || (choice === 'custom' && customAnswer.trim().length > 0);

  const advance = (answer: string) => {
    const next = [...answers];
    next[step] = answer;
    setAnswers(next);
    setChoice(null);
    setCustomAnswer('');
    if (isLast) {
      onSubmit(next.map((item, index) => item || `Question ${index + 1}: skipped`));
    } else {
      setStep((current) => current + 1);
    }
  };

  const skip = () => {
    const next = [...answers];
    next[step] = '';
    setAnswers(next);
    setChoice(null);
    setCustomAnswer('');
    if (isLast) {
      onSubmit(next.map((item, index) => item || `Question ${index + 1}: skipped`));
    } else {
      setStep((current) => current + 1);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[70] flex items-end justify-center bg-black/65 p-3 backdrop-blur-md sm:items-center sm:p-6"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="guided-question-title"
        className="w-full max-w-[650px] overflow-hidden rounded-[28px] border border-zinc-700/80 bg-[#202023] text-zinc-100 shadow-[0_30px_100px_rgba(0,0,0,.6)]"
      >
        <div className="flex items-start justify-between gap-4 border-b border-white/10 px-5 py-5 sm:px-7">
          <div className="min-w-0">
            <p className="mb-1 text-[11px] font-medium uppercase tracking-[0.16em] text-zinc-500">AigoBuild · Project setup</p>
            <h2 id="guided-question-title" className="text-lg font-semibold tracking-tight sm:text-xl">
              Let’s shape your project
            </h2>
            <p className="mt-1 text-sm text-zinc-400">A few quick answers will help AigoBuild get it right.</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close questions" className="rounded-full p-2 text-zinc-400 hover:bg-white/10 hover:text-white">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="px-5 pb-5 pt-5 sm:px-7 sm:pb-6">
          <div className="mb-5 flex items-center justify-between text-xs text-zinc-400">
            <span>Question {step + 1} of {questions.length}</span>
            <span className="font-mono tabular-nums">{step + 1} / {questions.length}</span>
          </div>
          <div className="mb-6 h-1.5 overflow-hidden rounded-full bg-white/10">
            <div className="h-full rounded-full bg-zinc-100 transition-all duration-300" style={{ width: `${((step + 1) / questions.length) * 100}%` }} />
          </div>

          <h3 className="mb-5 text-[17px] font-medium leading-relaxed sm:text-xl">{question}</h3>

          <div className="space-y-2.5">
            <button
              type="button"
              aria-pressed={choice === 'recommended'}
              onClick={() => setChoice('recommended')}
              className={`flex w-full items-center gap-3 rounded-xl border px-3.5 py-3.5 text-left transition-colors sm:px-4 ${choice === 'recommended' ? 'border-zinc-200 bg-zinc-100 text-zinc-950' : 'border-white/10 bg-[#29292d] text-zinc-200 hover:border-white/25 hover:bg-[#303035]'}`}
            >
              <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-xs ${choice === 'recommended' ? 'bg-zinc-900 text-white' : 'bg-black/30 text-zinc-300'}`}>
                {choice === 'recommended' ? <Check className="h-4 w-4" /> : '1'}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-medium">Use AigoBuild’s recommendation</span>
                <span className={`mt-0.5 block text-xs ${choice === 'recommended' ? 'text-zinc-600' : 'text-zinc-500'}`}>Choose the most suitable option for this project.</span>
              </span>
              <span className="rounded-md bg-blue-500/15 px-2 py-1 text-[10px] font-semibold text-blue-300">Recommended</span>
            </button>

            <button
              type="button"
              aria-pressed={choice === 'custom'}
              onClick={() => setChoice('custom')}
              className={`flex w-full items-center gap-3 rounded-xl border px-3.5 py-3.5 text-left transition-colors sm:px-4 ${choice === 'custom' ? 'border-zinc-200 bg-zinc-100 text-zinc-950' : 'border-white/10 bg-[#29292d] text-zinc-200 hover:border-white/25 hover:bg-[#303035]'}`}
            >
              <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-xs ${choice === 'custom' ? 'bg-zinc-900 text-white' : 'bg-black/30 text-zinc-300'}`}>
                <PencilLine className="h-3.5 w-3.5" />
              </span>
              <span className="text-sm font-medium">Something else…</span>
            </button>
          </div>

          {choice === 'custom' && (
            <textarea
              autoFocus
              value={customAnswer}
              onChange={(event) => setCustomAnswer(event.target.value)}
              placeholder="Type your answer…"
              rows={3}
              className="mt-3 w-full resize-none rounded-xl border border-white/15 bg-[#151518] px-4 py-3 text-sm text-white outline-none placeholder:text-zinc-600 focus:border-zinc-400"
            />
          )}
        </div>

        <div className="flex items-center justify-between border-t border-white/10 px-5 py-4 sm:px-7">
          <button type="button" onClick={() => { setStep((current) => Math.max(0, current - 1)); setChoice(null); setCustomAnswer(''); }} disabled={step === 0} className="inline-flex items-center gap-1.5 text-sm text-zinc-400 hover:text-white disabled:invisible">
            <ArrowLeft className="h-4 w-4" /> Back
          </button>
          <div className="flex items-center gap-4">
            <button type="button" onClick={skip} className="text-sm text-zinc-400 hover:text-white">Skip</button>
            <button
              type="button"
              disabled={!canContinue}
              onClick={() => advance(choice === 'recommended' ? 'Use AigoBuild’s recommended option.' : customAnswer.trim())}
              className="inline-flex h-10 items-center gap-2 rounded-xl bg-zinc-100 px-5 text-sm font-semibold text-zinc-950 transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-35"
            >
              {isLast ? 'Finish' : 'Next'} <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
