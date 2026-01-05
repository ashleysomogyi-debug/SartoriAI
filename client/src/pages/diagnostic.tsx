import { useState } from "react";
import { useLocation } from "wouter";
import { Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { GraduationCap, Building2, Target, AlertTriangle, Rocket, TrendingUp } from "lucide-react";
import { Radar, RadarChart, PolarGrid, PolarAngleAxis, PolarRadiusAxis, ResponsiveContainer } from "recharts";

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

interface CategoryScore {
  category: string;
  label: string;
  score: number;
  maxScore: number;
  percentage: number;
}

interface DiagnosticResults {
  totalScore: number;
  percentage: number;
  level: string;
  track: MarketType;
  categoryScores: CategoryScore[];
  primaryWeakness: CategoryScore | null;
}

const MEDDIC_LABELS: Record<string, string> = {
  metrics: "Metrics",
  economic_buyer: "Economic Buyer",
  decision_criteria: "Decision Criteria",
  decision_process: "Decision Process",
  identify_pain: "Identify Pain",
  champion: "Champion",
};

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
    question: "How do you quantify the ROI of an EdTech tool for a district?",
    options: [
      { value: "a", label: "Focus only on the purchase price", score: 0 },
      { value: "b", label: "Show time savings, learning gains, and cost per student impact", score: 3 },
      { value: "c", label: "Let them figure it out themselves", score: 0 },
      { value: "d", label: "Compare to competitor pricing only", score: 1 },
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
    question: "How do you build a compelling ROI case for Enterprise L&D software?",
    options: [
      { value: "a", label: "Focus only on license costs", score: 0 },
      { value: "b", label: "Quantify productivity gains, reduced turnover, and time-to-competency", score: 3 },
      { value: "c", label: "Let the customer calculate ROI themselves", score: 0 },
      { value: "d", label: "Promise vague 'efficiency improvements'", score: 1 },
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

function DiagnosticResultsView({ results, onStartTraining }: { results: DiagnosticResults; onStartTraining: () => void }) {
  const radarData = results.categoryScores.map(cs => ({
    category: cs.label,
    score: cs.percentage,
    fullMark: 100,
  }));

  const getLevelColor = (level: string) => {
    switch (level) {
      case "advanced": return "text-green-600 dark:text-green-400";
      case "intermediate": return "text-yellow-600 dark:text-yellow-400";
      default: return "text-red-600 dark:text-red-400";
    }
  };

  const getLevelLabel = (level: string) => {
    switch (level) {
      case "advanced": return "Advanced";
      case "intermediate": return "Intermediate";
      default: return "Novice";
    }
  };

  return (
    <div className="min-h-screen bg-background flex items-center justify-center p-4">
      <Card className="w-full max-w-3xl">
        <CardHeader className="text-center">
          <div className="flex justify-center mb-4">
            <div className="p-4 rounded-full bg-primary/10">
              <Target className="w-10 h-10 text-primary" />
            </div>
          </div>
          <CardTitle className="text-2xl" data-testid="text-results-title">
            Your Sales Maturity Profile
          </CardTitle>
          <CardDescription>
            {results.track === "k12" ? "K-12 EdTech" : "Enterprise B2B"} Track
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="flex items-center justify-center gap-6 flex-wrap">
            <div className="text-center">
              <p className="text-sm text-muted-foreground">Overall Score</p>
              <p className="text-3xl font-bold" data-testid="text-overall-score">
                {Math.round(results.percentage)}%
              </p>
            </div>
            <div className="text-center">
              <p className="text-sm text-muted-foreground">Skill Level</p>
              <p className={`text-3xl font-bold ${getLevelColor(results.level)}`} data-testid="text-skill-level">
                {getLevelLabel(results.level)}
              </p>
            </div>
          </div>

          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <RadarChart data={radarData} margin={{ top: 20, right: 30, bottom: 20, left: 30 }}>
                <PolarGrid stroke="hsl(var(--border))" />
                <PolarAngleAxis 
                  dataKey="category" 
                  tick={{ fill: "hsl(var(--foreground))", fontSize: 11 }}
                />
                <PolarRadiusAxis 
                  angle={30} 
                  domain={[0, 100]} 
                  tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 10 }}
                />
                <Radar
                  name="Score"
                  dataKey="score"
                  stroke="hsl(var(--primary))"
                  fill="hsl(var(--primary))"
                  fillOpacity={0.3}
                  strokeWidth={2}
                />
              </RadarChart>
            </ResponsiveContainer>
          </div>

          {results.primaryWeakness && (
            <Card className="border-destructive/50 bg-destructive/5">
              <CardContent className="p-4">
                <div className="flex items-start gap-3">
                  <AlertTriangle className="w-5 h-5 text-destructive mt-0.5 flex-shrink-0" />
                  <div>
                    <p className="font-semibold text-destructive" data-testid="text-primary-weakness">
                      Primary Weakness: {results.primaryWeakness.label}
                    </p>
                    <p className="text-sm text-muted-foreground mt-1">
                      You scored {Math.round(results.primaryWeakness.percentage)}% in this area. 
                      Focus your training on {results.primaryWeakness.label.toLowerCase()} skills to improve your overall sales effectiveness.
                    </p>
                  </div>
                </div>
              </CardContent>
            </Card>
          )}

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            {results.categoryScores.map((cs) => (
              <div 
                key={cs.category} 
                className="p-3 rounded-md border bg-card"
                data-testid={`card-category-${cs.category}`}
              >
                <p className="text-xs text-muted-foreground truncate">{cs.label}</p>
                <div className="flex items-center gap-2 mt-1">
                  <Progress 
                    value={cs.percentage} 
                    className="h-2 flex-1" 
                  />
                  <span className="text-sm font-medium w-10 text-right">
                    {Math.round(cs.percentage)}%
                  </span>
                </div>
              </div>
            ))}
          </div>
        </CardContent>
        <CardFooter className="flex flex-col gap-3">
          <Button 
            onClick={onStartTraining} 
            className="w-full gap-2"
            size="lg"
            data-testid="button-start-training"
          >
            <Rocket className="w-5 h-5" />
            Start Training on {results.primaryWeakness?.label || "MEDDIC"}
          </Button>
          <p className="text-xs text-muted-foreground text-center">
            Practice with AI-powered role-play scenarios tailored to your weakness areas
          </p>
        </CardFooter>
      </Card>
    </div>
  );
}

export default function DiagnosticPage() {
  const [, setLocation] = useLocation();
  const [selectedMarket, setSelectedMarket] = useState<MarketType>(null);
  const [currentQuestion, setCurrentQuestion] = useState(0);
  const [answers, setAnswers] = useState<Record<number, string>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [results, setResults] = useState<DiagnosticResults | null>(null);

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

  const calculateResults = (): DiagnosticResults => {
    const categoryTotals: Record<string, { score: number; maxScore: number }> = {};
    
    Object.keys(MEDDIC_LABELS).forEach(cat => {
      categoryTotals[cat] = { score: 0, maxScore: 0 };
    });
    
    questions.forEach((q) => {
      const answer = answers[q.id];
      const option = q.options.find((o) => o.value === answer);
      const category = q.category;
      
      if (categoryTotals[category]) {
        categoryTotals[category].maxScore += 3;
        if (option) {
          categoryTotals[category].score += option.score;
        }
      }
    });
    
    const categoryScores: CategoryScore[] = Object.entries(categoryTotals)
      .filter(([_, data]) => data.maxScore > 0)
      .map(([category, data]) => ({
        category,
        label: MEDDIC_LABELS[category] || category,
        score: data.score,
        maxScore: data.maxScore,
        percentage: data.maxScore > 0 ? (data.score / data.maxScore) * 100 : 0,
      }));
    
    const primaryWeakness = categoryScores.length > 0
      ? categoryScores.reduce((min, cs) => cs.percentage < min.percentage ? cs : min)
      : null;
    
    const totalScore = categoryScores.reduce((sum, cs) => sum + cs.score, 0);
    const maxScore = categoryScores.reduce((sum, cs) => sum + cs.maxScore, 0);
    const percentage = maxScore > 0 ? (totalScore / maxScore) * 100 : 0;
    
    let level: string;
    if (percentage >= 70) level = "advanced";
    else if (percentage >= 40) level = "intermediate";
    else level = "novice";
    
    return { totalScore, percentage, level, track: selectedMarket, categoryScores, primaryWeakness };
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
    const calculatedResults = calculateResults();
    
    try {
      await apiRequest("POST", "/api/users", {
        name: "Sales Rep",
        baselineLevel: calculatedResults.level,
        preferredTrack: calculatedResults.track,
        diagnosticScore: calculatedResults.totalScore,
      });
      queryClient.invalidateQueries({ queryKey: ["/api/users"] });
      setResults(calculatedResults);
    } catch (error) {
      console.error("Failed to save diagnostic results:", error);
      setResults(calculatedResults);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleStartTraining = () => {
    setLocation("/");
  };

  const isLastQuestion = currentQuestion === totalQuestions - 1;
  const hasAnswered = currentQ ? answers[currentQ.id] !== undefined : false;

  if (results) {
    return <DiagnosticResultsView results={results} onStartTraining={handleStartTraining} />;
  }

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
              {isSubmitting ? "Analyzing..." : "See My Results"}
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
