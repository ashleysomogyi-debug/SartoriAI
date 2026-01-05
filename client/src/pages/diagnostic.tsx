import { useState } from "react";
import { useLocation } from "wouter";
import { Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { apiRequest, queryClient } from "@/lib/queryClient";

const diagnosticQuestions = [
  {
    id: 0,
    question: "Which sales environment do you primarily work in?",
    options: [
      { value: "k12", label: "K-12 Education (Schools and Districts)", score: 0, track: "k12" },
      { value: "enterprise", label: "Enterprise B2B (Corporate Training)", score: 0, track: "enterprise" },
    ],
    category: "track_selection",
  },
  {
    id: 1,
    question: "When selling to a K-12 district, who typically controls the budget for EdTech purchases?",
    options: [
      { value: "a", label: "The IT Director", score: 1 },
      { value: "b", label: "The Superintendent or CFO (General Fund/Title I)", score: 3 },
      { value: "c", label: "Individual teachers", score: 0 },
      { value: "d", label: "The School Board directly", score: 2 },
    ],
    category: "economic_buyer",
  },
  {
    id: 2,
    question: "What does the 'M' in MEDDIC stand for?",
    options: [
      { value: "a", label: "Money", score: 1 },
      { value: "b", label: "Metrics", score: 3 },
      { value: "c", label: "Management", score: 0 },
      { value: "d", label: "Marketing", score: 0 },
    ],
    category: "metrics",
  },
  {
    id: 3,
    question: "In Enterprise B2B sales, what is the 'Procurement Gauntlet'?",
    options: [
      { value: "a", label: "A sales competition between vendors", score: 0 },
      { value: "b", label: "The legal and security review process", score: 3 },
      { value: "c", label: "Negotiating with the CEO", score: 1 },
      { value: "d", label: "The product demo phase", score: 0 },
    ],
    category: "decision_process",
  },
  {
    id: 4,
    question: "What is a 'Champion' in the MEDDIC framework?",
    options: [
      { value: "a", label: "The person who signs the contract", score: 0 },
      { value: "b", label: "Your sales manager", score: 0 },
      { value: "c", label: "An internal advocate who sells on your behalf", score: 3 },
      { value: "d", label: "The end user of the product", score: 1 },
    ],
    category: "champion",
  },
  {
    id: 5,
    question: "In K-12 EdTech, what is 'Learning Loss'?",
    options: [
      { value: "a", label: "When students forget their passwords", score: 0 },
      { value: "b", label: "Academic regression, especially after breaks", score: 3 },
      { value: "c", label: "Loss of learning materials", score: 0 },
      { value: "d", label: "Teacher turnover", score: 1 },
    ],
    category: "identify_pain",
  },
  {
    id: 6,
    question: "What compliance standard is critical for K-12 student data?",
    options: [
      { value: "a", label: "HIPAA", score: 0 },
      { value: "b", label: "FERPA", score: 3 },
      { value: "c", label: "GDPR only", score: 1 },
      { value: "d", label: "PCI-DSS", score: 0 },
    ],
    category: "decision_criteria",
  },
];

export default function DiagnosticPage() {
  const [, setLocation] = useLocation();
  const [currentQuestion, setCurrentQuestion] = useState(0);
  const [answers, setAnswers] = useState<Record<number, string>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);

  const progress = ((currentQuestion + 1) / diagnosticQuestions.length) * 100;
  const currentQ = diagnosticQuestions[currentQuestion];

  const handleAnswer = (value: string) => {
    setAnswers({ ...answers, [currentQ.id]: value });
  };

  const calculateResults = () => {
    let totalScore = 0;
    const scoringQuestions = diagnosticQuestions.filter(q => q.category !== "track_selection");
    
    scoringQuestions.forEach((q) => {
      const answer = answers[q.id];
      const option = q.options.find((o) => o.value === answer);
      if (option) totalScore += option.score;
    });
    
    const maxScore = scoringQuestions.length * 3;
    const percentage = (totalScore / maxScore) * 100;
    
    let level: string;
    if (percentage >= 70) level = "advanced";
    else if (percentage >= 40) level = "intermediate";
    else level = "novice";
    
    // Determine track from first question
    const trackAnswer = answers[0];
    const track = trackAnswer === "enterprise" ? "enterprise" : "k12";
    
    return { totalScore, percentage, level, track };
  };

  const handleNext = () => {
    if (currentQuestion < diagnosticQuestions.length - 1) {
      setCurrentQuestion(currentQuestion + 1);
    }
  };

  const handlePrevious = () => {
    if (currentQuestion > 0) {
      setCurrentQuestion(currentQuestion - 1);
    }
  };

  const handleSubmit = async () => {
    setIsSubmitting(true);
    const results = calculateResults();
    
    try {
      await apiRequest("/api/users", {
        method: "POST",
        body: JSON.stringify({
          name: "Sales Rep",
          baselineLevel: results.level,
          preferredTrack: results.track,
          diagnosticScore: results.totalScore,
        }),
      });
      queryClient.invalidateQueries({ queryKey: ["/api/users"] });
      setLocation("/");
    } catch (error) {
      console.error("Failed to save diagnostic results:", error);
      setLocation("/");
    }
  };

  const isLastQuestion = currentQuestion === diagnosticQuestions.length - 1;
  const hasAnswered = answers[currentQ.id] !== undefined;

  return (
    <div className="min-h-screen bg-background flex items-center justify-center p-4">
      <Card className="w-full max-w-2xl">
        <CardHeader>
          <CardTitle data-testid="text-diagnostic-title">Sales IQ Diagnostic</CardTitle>
          <CardDescription>
            Answer these questions to determine your baseline sales knowledge level.
          </CardDescription>
          <Progress value={progress} className="mt-4" data-testid="progress-diagnostic" />
          <p className="text-sm text-muted-foreground mt-2">
            Question {currentQuestion + 1} of {diagnosticQuestions.length}
          </p>
        </CardHeader>
        <CardContent>
          <div className="space-y-6">
            <h3 className="text-lg font-medium" data-testid={`text-question-${currentQ.id}`}>
              {currentQ.question}
            </h3>
            <RadioGroup
              value={answers[currentQ.id] || ""}
              onValueChange={handleAnswer}
              className="space-y-3"
            >
              {currentQ.options.map((option) => (
                <div
                  key={option.value}
                  className="flex items-center space-x-3 p-3 rounded-md border hover-elevate"
                >
                  <RadioGroupItem
                    value={option.value}
                    id={`q${currentQ.id}-${option.value}`}
                    data-testid={`radio-q${currentQ.id}-${option.value}`}
                  />
                  <Label
                    htmlFor={`q${currentQ.id}-${option.value}`}
                    className="flex-1 cursor-pointer"
                  >
                    {option.label}
                  </Label>
                </div>
              ))}
            </RadioGroup>
          </div>
        </CardContent>
        <CardFooter className="flex justify-between gap-4">
          <Button
            variant="outline"
            onClick={handlePrevious}
            disabled={currentQuestion === 0}
            data-testid="button-previous"
          >
            Previous
          </Button>
          {isLastQuestion ? (
            <Button
              onClick={handleSubmit}
              disabled={!hasAnswered || isSubmitting}
              data-testid="button-submit-diagnostic"
            >
              {isSubmitting ? "Submitting..." : "Complete Diagnostic"}
            </Button>
          ) : (
            <Button
              onClick={handleNext}
              disabled={!hasAnswered}
              data-testid="button-next"
            >
              Next
            </Button>
          )}
        </CardFooter>
      </Card>
    </div>
  );
}
