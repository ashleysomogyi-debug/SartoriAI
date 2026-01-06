import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { CheckCircle2, XCircle, HelpCircle, RefreshCw } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";

export interface MultipleChoiceQuestion {
  type: "multiple_choice";
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

export interface FillBlankQuestion {
  type: "fill_blank";
  question: string;
  blank: string;
  acceptableAnswers: string[];
  explanation: string;
}

export interface MatchingQuestion {
  type: "matching";
  question: string;
  pairs: { left: string; right: string }[];
  explanation: string;
}

export type ReviewQuestion = MultipleChoiceQuestion | FillBlankQuestion | MatchingQuestion;

interface ReviewQuestionsProps {
  questions: ReviewQuestion[];
}

function MultipleChoiceQuestionCard({ 
  question, 
  onComplete 
}: { 
  question: MultipleChoiceQuestion;
  onComplete: () => void;
}) {
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);
  const [submitted, setSubmitted] = useState(false);
  const isCorrect = selectedIndex === question.correctIndex;

  const handleSubmit = () => {
    if (selectedIndex !== null) {
      setSubmitted(true);
      if (selectedIndex === question.correctIndex) {
        setTimeout(onComplete, 1500);
      }
    }
  };

  const handleRetry = () => {
    setSelectedIndex(null);
    setSubmitted(false);
  };

  return (
    <div className="space-y-4">
      <p className="text-foreground font-medium">{question.question}</p>
      <div className="space-y-2">
        {question.options.map((option, index) => (
          <button
            key={index}
            onClick={() => !submitted && setSelectedIndex(index)}
            disabled={submitted}
            className={`w-full text-left p-3 rounded-lg border transition-all ${
              submitted
                ? index === question.correctIndex
                  ? "border-green-500 bg-green-50 dark:bg-green-900/20"
                  : index === selectedIndex
                    ? "border-red-500 bg-red-50 dark:bg-red-900/20"
                    : "border-border bg-muted/30"
                : selectedIndex === index
                  ? "border-primary bg-primary/10"
                  : "border-border hover:border-primary/50 hover:bg-muted/50"
            }`}
            data-testid={`option-${index}`}
          >
            <div className="flex items-center gap-3">
              <div className={`w-6 h-6 rounded-full flex items-center justify-center text-sm font-medium ${
                submitted
                  ? index === question.correctIndex
                    ? "bg-green-500 text-white"
                    : index === selectedIndex
                      ? "bg-red-500 text-white"
                      : "bg-muted text-muted-foreground"
                  : selectedIndex === index
                    ? "bg-primary text-primary-foreground"
                    : "bg-muted text-muted-foreground"
              }`}>
                {String.fromCharCode(65 + index)}
              </div>
              <span className="flex-1">{option}</span>
              {submitted && index === question.correctIndex && (
                <CheckCircle2 className="w-5 h-5 text-green-500" />
              )}
              {submitted && index === selectedIndex && index !== question.correctIndex && (
                <XCircle className="w-5 h-5 text-red-500" />
              )}
            </div>
          </button>
        ))}
      </div>
      
      <AnimatePresence>
        {submitted && (
          <motion.div
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            className={`p-4 rounded-lg ${
              isCorrect 
                ? "bg-green-50 dark:bg-green-900/20 border border-green-200 dark:border-green-800" 
                : "bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800"
            }`}
          >
            <p className={`font-medium mb-1 ${isCorrect ? "text-green-700 dark:text-green-400" : "text-amber-700 dark:text-amber-400"}`}>
              {isCorrect ? "Correct!" : "Not quite right"}
            </p>
            <p className="text-sm text-muted-foreground">{question.explanation}</p>
          </motion.div>
        )}
      </AnimatePresence>

      <div className="flex gap-2">
        {!submitted ? (
          <Button 
            onClick={handleSubmit} 
            disabled={selectedIndex === null}
            data-testid="button-submit-answer"
          >
            Check Answer
          </Button>
        ) : !isCorrect ? (
          <Button onClick={handleRetry} variant="outline" className="gap-2">
            <RefreshCw className="w-4 h-4" />
            Try Again
          </Button>
        ) : null}
      </div>
    </div>
  );
}

function FillBlankQuestionCard({ 
  question, 
  onComplete 
}: { 
  question: FillBlankQuestion;
  onComplete: () => void;
}) {
  const [answer, setAnswer] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const isCorrect = question.acceptableAnswers.some(
    a => a.toLowerCase().trim() === answer.toLowerCase().trim()
  );

  const handleSubmit = () => {
    if (answer.trim()) {
      setSubmitted(true);
      if (isCorrect) {
        setTimeout(onComplete, 1500);
      }
    }
  };

  const handleRetry = () => {
    setAnswer("");
    setSubmitted(false);
  };

  const parts = question.question.split("_____");

  return (
    <div className="space-y-4">
      <p className="text-foreground font-medium">
        {parts[0]}
        <span className="inline-block min-w-[120px] mx-1 px-2 py-1 bg-muted rounded border-b-2 border-primary">
          {submitted ? (
            <span className={isCorrect ? "text-green-600 dark:text-green-400" : "text-red-600 dark:text-red-400"}>
              {answer || question.blank}
            </span>
          ) : (
            <Input
              value={answer}
              onChange={(e) => setAnswer(e.target.value)}
              placeholder={question.blank}
              className="h-auto py-0 px-0 border-0 bg-transparent focus-visible:ring-0 inline-block"
              onKeyDown={(e) => e.key === "Enter" && handleSubmit()}
              data-testid="input-fill-blank"
            />
          )}
        </span>
        {parts[1]}
      </p>

      <AnimatePresence>
        {submitted && (
          <motion.div
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            className={`p-4 rounded-lg ${
              isCorrect 
                ? "bg-green-50 dark:bg-green-900/20 border border-green-200 dark:border-green-800" 
                : "bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800"
            }`}
          >
            <p className={`font-medium mb-1 ${isCorrect ? "text-green-700 dark:text-green-400" : "text-amber-700 dark:text-amber-400"}`}>
              {isCorrect ? "Correct!" : "Not quite right"}
            </p>
            {!isCorrect && (
              <p className="text-sm text-muted-foreground mb-2">
                The correct answer is: <strong>{question.acceptableAnswers[0]}</strong>
              </p>
            )}
            <p className="text-sm text-muted-foreground">{question.explanation}</p>
          </motion.div>
        )}
      </AnimatePresence>

      <div className="flex gap-2">
        {!submitted ? (
          <Button 
            onClick={handleSubmit} 
            disabled={!answer.trim()}
            data-testid="button-submit-fill"
          >
            Check Answer
          </Button>
        ) : !isCorrect ? (
          <Button onClick={handleRetry} variant="outline" className="gap-2">
            <RefreshCw className="w-4 h-4" />
            Try Again
          </Button>
        ) : null}
      </div>
    </div>
  );
}

function MatchingQuestionCard({ 
  question, 
  onComplete 
}: { 
  question: MatchingQuestion;
  onComplete: () => void;
}) {
  const [matches, setMatches] = useState<Record<number, number | null>>({});
  const [submitted, setSubmitted] = useState(false);
  const [selectedLeft, setSelectedLeft] = useState<number | null>(null);
  
  const shuffledRight = useState(() => 
    [...question.pairs].map((_, i) => i).sort(() => Math.random() - 0.5)
  )[0];

  const allMatched = Object.keys(matches).length === question.pairs.length;
  const allCorrect = question.pairs.every((_, i) => matches[i] === i);

  const handleLeftClick = (index: number) => {
    if (submitted) return;
    setSelectedLeft(index);
  };

  const handleRightClick = (originalIndex: number) => {
    if (submitted || selectedLeft === null) return;
    setMatches(prev => ({ ...prev, [selectedLeft]: originalIndex }));
    setSelectedLeft(null);
  };

  const handleSubmit = () => {
    setSubmitted(true);
    if (allCorrect) {
      setTimeout(onComplete, 1500);
    }
  };

  const handleRetry = () => {
    setMatches({});
    setSubmitted(false);
    setSelectedLeft(null);
  };

  return (
    <div className="space-y-4">
      <p className="text-foreground font-medium">{question.question}</p>
      <p className="text-sm text-muted-foreground">Click an item on the left, then click its match on the right.</p>
      
      <div className="grid grid-cols-2 gap-4">
        <div className="space-y-2">
          {question.pairs.map((pair, index) => {
            const isMatched = matches[index] !== undefined;
            const matchedTo = matches[index];
            const isCorrectMatch = submitted && matchedTo === index;
            const isIncorrectMatch = submitted && matchedTo !== undefined && matchedTo !== index;
            
            return (
              <button
                key={index}
                onClick={() => handleLeftClick(index)}
                disabled={submitted}
                className={`w-full text-left p-3 rounded-lg border transition-all ${
                  submitted
                    ? isCorrectMatch
                      ? "border-green-500 bg-green-50 dark:bg-green-900/20"
                      : isIncorrectMatch
                        ? "border-red-500 bg-red-50 dark:bg-red-900/20"
                        : "border-border"
                    : selectedLeft === index
                      ? "border-primary bg-primary/10"
                      : isMatched
                        ? "border-primary/50 bg-primary/5"
                        : "border-border hover:border-primary/50"
                }`}
                data-testid={`match-left-${index}`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span>{pair.left}</span>
                  {isMatched && !submitted && (
                    <Badge variant="secondary" className="text-xs">
                      {String.fromCharCode(65 + shuffledRight.indexOf(matchedTo!))}
                    </Badge>
                  )}
                  {isCorrectMatch && <CheckCircle2 className="w-4 h-4 text-green-500" />}
                  {isIncorrectMatch && <XCircle className="w-4 h-4 text-red-500" />}
                </div>
              </button>
            );
          })}
        </div>
        
        <div className="space-y-2">
          {shuffledRight.map((originalIndex, displayIndex) => {
            const pair = question.pairs[originalIndex];
            const isSelected = Object.values(matches).includes(originalIndex);
            
            return (
              <button
                key={displayIndex}
                onClick={() => handleRightClick(originalIndex)}
                disabled={submitted || selectedLeft === null}
                className={`w-full text-left p-3 rounded-lg border transition-all ${
                  isSelected
                    ? "border-primary/50 bg-primary/5"
                    : selectedLeft !== null
                      ? "border-border hover:border-primary/50 hover:bg-muted/50"
                      : "border-border bg-muted/30"
                }`}
                data-testid={`match-right-${displayIndex}`}
              >
                <div className="flex items-center gap-2">
                  <span className="w-6 h-6 rounded-full bg-muted flex items-center justify-center text-sm font-medium">
                    {String.fromCharCode(65 + displayIndex)}
                  </span>
                  <span>{pair.right}</span>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      <AnimatePresence>
        {submitted && (
          <motion.div
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            className={`p-4 rounded-lg ${
              allCorrect 
                ? "bg-green-50 dark:bg-green-900/20 border border-green-200 dark:border-green-800" 
                : "bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800"
            }`}
          >
            <p className={`font-medium mb-1 ${allCorrect ? "text-green-700 dark:text-green-400" : "text-amber-700 dark:text-amber-400"}`}>
              {allCorrect ? "Perfect matching!" : "Some matches need correction"}
            </p>
            <p className="text-sm text-muted-foreground">{question.explanation}</p>
          </motion.div>
        )}
      </AnimatePresence>

      <div className="flex gap-2">
        {!submitted ? (
          <Button 
            onClick={handleSubmit} 
            disabled={!allMatched}
            data-testid="button-submit-matching"
          >
            Check Matches
          </Button>
        ) : !allCorrect ? (
          <Button onClick={handleRetry} variant="outline" className="gap-2">
            <RefreshCw className="w-4 h-4" />
            Try Again
          </Button>
        ) : null}
      </div>
    </div>
  );
}

export default function ReviewQuestions({ questions }: ReviewQuestionsProps) {
  const [currentIndex, setCurrentIndex] = useState(0);
  const [completedCount, setCompletedCount] = useState(0);

  const handleComplete = () => {
    setCompletedCount(prev => prev + 1);
    if (currentIndex < questions.length - 1) {
      setTimeout(() => setCurrentIndex(prev => prev + 1), 500);
    }
  };

  const currentQuestion = questions[currentIndex];
  const allCompleted = completedCount === questions.length;

  return (
    <Card>
      <CardHeader className="flex flex-row items-center gap-3">
        <div className="p-2 rounded-lg bg-blue-100 dark:bg-blue-900/30">
          <HelpCircle className="w-5 h-5 text-blue-600 dark:text-blue-400" />
        </div>
        <div className="flex-1">
          <CardTitle>Knowledge Check</CardTitle>
        </div>
        <Badge variant="secondary">
          {completedCount}/{questions.length}
        </Badge>
      </CardHeader>
      <CardContent>
        {allCompleted ? (
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className="text-center py-6"
          >
            <CheckCircle2 className="w-12 h-12 text-green-500 mx-auto mb-3" />
            <p className="text-lg font-medium text-foreground">Great work!</p>
            <p className="text-muted-foreground">You've completed all the review questions.</p>
          </motion.div>
        ) : (
          <div className="space-y-4">
            <div className="flex items-center gap-2 mb-4">
              {questions.map((_, i) => (
                <div
                  key={i}
                  className={`h-1.5 flex-1 rounded-full transition-colors ${
                    i < completedCount
                      ? "bg-green-500"
                      : i === currentIndex
                        ? "bg-primary"
                        : "bg-muted"
                  }`}
                />
              ))}
            </div>
            
            <AnimatePresence mode="wait">
              <motion.div
                key={currentIndex}
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -20 }}
              >
                {currentQuestion.type === "multiple_choice" && (
                  <MultipleChoiceQuestionCard 
                    question={currentQuestion} 
                    onComplete={handleComplete} 
                  />
                )}
                {currentQuestion.type === "fill_blank" && (
                  <FillBlankQuestionCard 
                    question={currentQuestion} 
                    onComplete={handleComplete} 
                  />
                )}
                {currentQuestion.type === "matching" && (
                  <MatchingQuestionCard 
                    question={currentQuestion} 
                    onComplete={handleComplete} 
                  />
                )}
              </motion.div>
            </AnimatePresence>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
