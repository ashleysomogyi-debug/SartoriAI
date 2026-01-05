import { useState } from "react";
import { useLocation } from "wouter";
import { Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { GraduationCap, Building2 } from "lucide-react";

type MarketType = "k12" | "enterprise" | null;

interface DiagnosticOption {
  value: string;
  label: string;
  score: number;
}

interface DiagnosticQuestion {
  id: number;
  question: string;
  options: DiagnosticOption[];
  category: string;
}

const questionsK12: DiagnosticQuestion[] = [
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
    question: "In K-12 EdTech, what is 'Learning Loss'?",
    options: [
      { value: "a", label: "When students forget their passwords", score: 0 },
      { value: "b", label: "Academic regression, especially after breaks or disruptions", score: 3 },
      { value: "c", label: "Loss of learning materials", score: 0 },
      { value: "d", label: "Teacher turnover", score: 1 },
    ],
    category: "identify_pain",
  },
  {
    id: 4,
    question: "What compliance standard is critical for K-12 student data?",
    options: [
      { value: "a", label: "HIPAA", score: 0 },
      { value: "b", label: "FERPA", score: 3 },
      { value: "c", label: "GDPR only", score: 1 },
      { value: "d", label: "PCI-DSS", score: 0 },
    ],
    category: "decision_criteria",
  },
  {
    id: 5,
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
    id: 6,
    question: "How do you align your ROI messaging with a district's 'School Improvement Plan'?",
    options: [
      { value: "a", label: "Ignore the plan and focus on product features", score: 0 },
      { value: "b", label: "Reference specific SIP goals and show how your tool addresses them", score: 3 },
      { value: "c", label: "Ask the teacher to explain the plan to you", score: 1 },
      { value: "d", label: "Send a generic ROI calculator", score: 1 },
    ],
    category: "metrics",
  },
  {
    id: 7,
    question: "A Principal loves your tool but says 'The Board makes all decisions.' What is your next move?",
    options: [
      { value: "a", label: "Wait for the next Board meeting and hope for the best", score: 0 },
      { value: "b", label: "Ask the Principal to introduce you to a Board member or the Superintendent", score: 3 },
      { value: "c", label: "Offer a bigger discount to speed things up", score: 1 },
      { value: "d", label: "Move on to a different district", score: 0 },
    ],
    category: "decision_process",
  },
  {
    id: 8,
    question: "What funding source is commonly used for EdTech in Title I schools?",
    options: [
      { value: "a", label: "PTA donations", score: 0 },
      { value: "b", label: "Federal Title I or ESSER funds", score: 3 },
      { value: "c", label: "Teacher personal funds", score: 0 },
      { value: "d", label: "State lottery funds only", score: 1 },
    ],
    category: "economic_buyer",
  },
];

const questionsB2B: DiagnosticQuestion[] = [
  {
    id: 1,
    question: "In Enterprise B2B sales, who is typically the 'Economic Buyer'?",
    options: [
      { value: "a", label: "The IT Help Desk Manager", score: 0 },
      { value: "b", label: "The CFO, CPO, or CHRO with budget authority", score: 3 },
      { value: "c", label: "The end users of the software", score: 0 },
      { value: "d", label: "The company receptionist", score: 0 },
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
      { value: "b", label: "The legal, security, and procurement review process", score: 3 },
      { value: "c", label: "Negotiating with the CEO directly", score: 1 },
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
    question: "The CHRO asks how your tool integrates with their existing Workday HRIS. How do you respond?",
    options: [
      { value: "a", label: "Say 'I'll get back to you' and change the subject", score: 0 },
      { value: "b", label: "Explain your native integration, SSO options, and API capabilities", score: 3 },
      { value: "c", label: "Tell them Workday integration isn't important", score: 0 },
      { value: "d", label: "Suggest they switch to a different HRIS", score: 0 },
    ],
    category: "decision_criteria",
  },
  {
    id: 6,
    question: "You have a Champion in L&D, but the Procurement Officer demands a 30% discount. How do you protect your margin?",
    options: [
      { value: "a", label: "Give the 30% discount immediately to close the deal", score: 0 },
      { value: "b", label: "Walk away from the deal entirely", score: 0 },
      { value: "c", label: "Work with your Champion to build a value case that justifies the price", score: 3 },
      { value: "d", label: "Go over Procurement's head to the CEO", score: 1 },
    ],
    category: "champion",
  },
  {
    id: 7,
    question: "What is 'Skills Gap' in Enterprise L&D?",
    options: [
      { value: "a", label: "The distance between office buildings", score: 0 },
      { value: "b", label: "The difference between current workforce skills and those needed for business goals", score: 3 },
      { value: "c", label: "Salary differences between departments", score: 0 },
      { value: "d", label: "The gap in software versions", score: 0 },
    ],
    category: "identify_pain",
  },
  {
    id: 8,
    question: "What integration standard is critical for Enterprise LMS connections?",
    options: [
      { value: "a", label: "FERPA", score: 0 },
      { value: "b", label: "LTI 1.3 / xAPI / SCORM", score: 3 },
      { value: "c", label: "Bluetooth pairing", score: 0 },
      { value: "d", label: "USB connectivity", score: 0 },
    ],
    category: "decision_criteria",
  },
];

export default function DiagnosticPage() {
  const [, setLocation] = useLocation();
  const [selectedMarket, setSelectedMarket] = useState<MarketType>(null);
  const [currentQuestion, setCurrentQuestion] = useState(0);
  const [answers, setAnswers] = useState<Record<number, string>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);

  const questions = selectedMarket === "k12" ? questionsK12 : questionsB2B;
  const totalQuestions = selectedMarket ? questions.length : 0;
  const progress = selectedMarket ? ((currentQuestion + 1) / totalQuestions) * 100 : 0;
  const currentQ = selectedMarket ? questions[currentQuestion] : null;

  const handleMarketSelect = (market: MarketType) => {
    setSelectedMarket(market);
    setCurrentQuestion(0);
    setAnswers({});
  };

  const handleAnswer = (value: string) => {
    if (currentQ) {
      setAnswers({ ...answers, [currentQ.id]: value });
    }
  };

  const calculateResults = () => {
    let totalScore = 0;
    
    questions.forEach((q) => {
      const answer = answers[q.id];
      const option = q.options.find((o) => o.value === answer);
      if (option) totalScore += option.score;
    });
    
    const maxScore = questions.length * 3;
    const percentage = (totalScore / maxScore) * 100;
    
    let level: string;
    if (percentage >= 70) level = "advanced";
    else if (percentage >= 40) level = "intermediate";
    else level = "novice";
    
    return { totalScore, percentage, level, track: selectedMarket };
  };

  const handleNext = () => {
    if (currentQuestion < totalQuestions - 1) {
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
      await apiRequest("POST", "/api/users", {
        name: "Sales Rep",
        baselineLevel: results.level,
        preferredTrack: results.track,
        diagnosticScore: results.totalScore,
      });
      queryClient.invalidateQueries({ queryKey: ["/api/users"] });
      setLocation("/");
    } catch (error) {
      console.error("Failed to save diagnostic results:", error);
      setLocation("/");
    }
  };

  const isLastQuestion = currentQuestion === totalQuestions - 1;
  const hasAnswered = currentQ ? answers[currentQ.id] !== undefined : false;

  if (!selectedMarket) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center p-4">
        <Card className="w-full max-w-2xl">
          <CardHeader>
            <CardTitle data-testid="text-diagnostic-title">Sales IQ Diagnostic</CardTitle>
            <CardDescription>
              First, select the market you primarily sell into. This will customize your diagnostic questions.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <Card 
                className="cursor-pointer hover-elevate transition-all border-2 hover:border-primary"
                onClick={() => handleMarketSelect("k12")}
                data-testid="card-market-k12"
              >
                <CardContent className="p-6">
                  <div className="flex flex-col items-center text-center gap-4">
                    <div className="p-4 rounded-full bg-primary/10">
                      <GraduationCap className="w-10 h-10 text-primary" />
                    </div>
                    <div>
                      <h3 className="text-xl font-bold mb-2">K-12 EdTech</h3>
                      <p className="text-sm text-muted-foreground">
                        Schools, Districts, and State Education. Focus on Board approvals, Title I funding, FERPA compliance.
                      </p>
                    </div>
                  </div>
                </CardContent>
              </Card>

              <Card 
                className="cursor-pointer hover-elevate transition-all border-2 hover:border-primary"
                onClick={() => handleMarketSelect("enterprise")}
                data-testid="card-market-enterprise"
              >
                <CardContent className="p-6">
                  <div className="flex flex-col items-center text-center gap-4">
                    <div className="p-4 rounded-full bg-primary/10">
                      <Building2 className="w-10 h-10 text-primary" />
                    </div>
                    <div>
                      <h3 className="text-xl font-bold mb-2">Enterprise B2B</h3>
                      <p className="text-sm text-muted-foreground">
                        Corporate Training and L&D. Focus on ROI, Procurement cycles, HRIS/LMS integrations.
                      </p>
                    </div>
                  </div>
                </CardContent>
              </Card>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background flex items-center justify-center p-4">
      <Card className="w-full max-w-2xl">
        <CardHeader>
          <div className="flex items-center justify-between mb-2">
            <CardTitle data-testid="text-diagnostic-title">
              {selectedMarket === "k12" ? "K-12 EdTech" : "Enterprise B2B"} Diagnostic
            </CardTitle>
            <Button 
              variant="ghost" 
              size="sm" 
              onClick={() => setSelectedMarket(null)}
              data-testid="button-change-market"
            >
              Change Market
            </Button>
          </div>
          <CardDescription>
            Answer these {selectedMarket === "k12" ? "K-12" : "Enterprise"}-specific questions to determine your baseline knowledge.
          </CardDescription>
          <Progress value={progress} className="mt-4" data-testid="progress-diagnostic" />
          <p className="text-sm text-muted-foreground mt-2">
            Question {currentQuestion + 1} of {totalQuestions}
          </p>
        </CardHeader>
        <CardContent>
          {currentQ && (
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
          )}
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
