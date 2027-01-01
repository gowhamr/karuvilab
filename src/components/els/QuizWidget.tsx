"use client";

import React, { useMemo, useState } from 'react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { CheckCircle2, XCircle, HelpCircle, RotateCcw, ChevronLeft, ChevronRight } from 'lucide-react';
import { cn } from '@/src/lib/utils';

interface QuizOption {
  id: string;
  text: string;
  isCorrect: boolean;
  explanation: string;
}

interface LegacyQuizQuestion {
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

interface QuizWidgetProps {
  question?: string;
  options?: QuizOption[];
  questions?: LegacyQuizQuestion[];
}

export function QuizWidget({ question, options, questions }: QuizWidgetProps) {
  const quizItems = useMemo(() => {
    if (question && options && options.length > 0) {
      return [{ question, options }];
    }
    if (questions && questions.length > 0) {
      return questions
        .filter((q) => Boolean(q?.question) && Array.isArray(q.options) && q.options.length > 0)
        .map((q) => ({
          question: q.question,
          options: q.options.map((opt, i) => ({
            id: String(i),
            text: opt,
            isCorrect: i === q.correctIndex,
            explanation: q.explanation,
          })),
        }));
    }
    return [];
  }, [question, options, questions]);

  const [currentIndex, setCurrentIndex] = useState(0);
  const [selectedByIndex, setSelectedByIndex] = useState<Record<number, string>>({});
  const [submittedByIndex, setSubmittedByIndex] = useState<Record<number, boolean>>({});

  if (quizItems.length === 0) return null;

  const safeIndex = Math.min(currentIndex, quizItems.length - 1);
  const activeItem = quizItems[safeIndex]!;
  const selectedId = selectedByIndex[safeIndex] ?? null;
  const isSubmitted = Boolean(submittedByIndex[safeIndex]);
  const selectedOption = activeItem.options.find((o) => o.id === selectedId);
  const isCorrect = selectedOption?.isCorrect;
  const totalQuestions = quizItems.length;
  const answeredCount = quizItems.reduce((acc, _, idx) => acc + (submittedByIndex[idx] ? 1 : 0), 0);
  const correctCount = quizItems.reduce((acc, item, idx) => {
    if (!submittedByIndex[idx]) return acc;
    const picked = item.options.find((o) => o.id === selectedByIndex[idx]);
    return acc + (picked?.isCorrect ? 1 : 0);
  }, 0);

  return (
    <Card variant="interactive" padding="lg" className="border-border/50 bg-bg space-y-6 scroll-mt-20 scroll-mb-24">
      <div className="flex gap-3">
        <div className="w-8 h-8 rounded-full bg-primary/10 flex items-center justify-center text-accent-text shrink-0">
          <HelpCircle className="w-4 h-4" aria-hidden="true" />
        </div>
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h4 className="text-xs font-bold uppercase tracking-widest text-text-3">Concept Check</h4>
            {totalQuestions > 1 && (
              <span className="text-xs font-mono text-text-muted tabular-nums">
                Question {safeIndex + 1} of {totalQuestions}
              </span>
            )}
          </div>
          <p className="text-body font-medium text-text-primary">{activeItem.question}</p>
        </div>
      </div>

      <div className="space-y-3">
        {activeItem.options.map((option) => {
          const isSelected = selectedId === option.id;
          const showSuccess = isSubmitted && isSelected && option.isCorrect;
          const showError = isSubmitted && isSelected && !option.isCorrect;
          const showMissed = isSubmitted && !isSelected && option.isCorrect;

          return (
            <button
              key={option.id}
              type="button"
              onClick={() => {
                if (!isSubmitted) {
                  setSelectedByIndex((prev) => ({ ...prev, [safeIndex]: option.id }));
                }
              }}
              disabled={isSubmitted}
              aria-pressed={isSelected}
              className={cn(
                "w-full min-h-11 text-left p-4 rounded-xl border transition-all flex items-center justify-between gap-3 cursor-pointer disabled:cursor-default focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus",
                !isSubmitted && isSelected ? "border-primary bg-primary/5 shadow-sm" : "border-border/60 hover:border-border-strong bg-surface text-text-primary",
                showSuccess ? "border-success bg-success/10 text-success font-bold" : "",
                showError ? "border-danger bg-danger/10 text-danger-text font-bold" : "",
                showMissed ? "border-success/50 bg-success/5 text-success font-medium" : "",
                isSubmitted && !isSelected && !option.isCorrect ? "opacity-50 grayscale" : ""
              )}
            >
              <span className="font-medium">{option.text}</span>
              {showSuccess && <CheckCircle2 className="w-5 h-5 text-success shrink-0" aria-label="Correct Option" />}
              {showError && <XCircle className="w-5 h-5 text-danger-text shrink-0" aria-label="Incorrect Option" />}
            </button>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 scroll-mt-20 scroll-mb-24">
        {totalQuestions > 1 ? (
          <div className="flex items-center gap-2">
            <Button
              variant="secondary"
              size="sm"
              disabled={safeIndex === 0}
              onClick={() => setCurrentIndex((i) => Math.max(0, i - 1))}
              className="flex items-center gap-1"
            >
              <ChevronLeft className="w-4 h-4" aria-hidden="true" />
              Previous
            </Button>
            <Button
              variant="secondary"
              size="sm"
              disabled={safeIndex >= totalQuestions - 1}
              onClick={() => setCurrentIndex((i) => Math.min(totalQuestions - 1, i + 1))}
              className="flex items-center gap-1"
            >
              Next
              <ChevronRight className="w-4 h-4" aria-hidden="true" />
            </Button>
          </div>
        ) : (
          <div />
        )}

        <div className="flex items-center gap-2">
          {!isSubmitted ? (
            <Button
              variant="primary"
              disabled={!selectedId}
              onClick={() => setSubmittedByIndex((prev) => ({ ...prev, [safeIndex]: true }))}
            >
              Check Answer
            </Button>
          ) : (
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                setSubmittedByIndex((prev) => ({ ...prev, [safeIndex]: false }));
                setSelectedByIndex((prev) => {
                  const next = { ...prev };
                  delete next[safeIndex];
                  return next;
                });
              }}
              className="flex items-center gap-1.5 font-bold"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              Try Again
            </Button>
          )}
        </div>
      </div>

      {isSubmitted && selectedOption && (
        <div
          role="alert"
          aria-live="polite"
          className={cn(
            "p-4 rounded-xl border mt-4 animate-in fade-in slide-in-from-top-2",
            isCorrect ? "bg-success/10 border-success/20 text-text" : "bg-primary/10 border-primary/20 text-text"
          )}
        >
          <p className="font-bold mb-1">
            {isCorrect ? "Correct!" : "Not quite."}
          </p>
          <p className="text-sm text-text-2">
            {selectedOption.explanation}
          </p>
        </div>
      )}

      {totalQuestions > 1 && answeredCount === totalQuestions && (
        <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-border/60 text-sm">
          <span className="font-semibold text-text">
            Completed: {correctCount}/{totalQuestions} correct
          </span>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => {
              setSelectedByIndex({});
              setSubmittedByIndex({});
              setCurrentIndex(0);
            }}
            className="flex items-center gap-1.5"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            Reset Quiz
          </Button>
        </div>
      )}
    </Card>
  );
}
