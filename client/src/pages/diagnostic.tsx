import { useState } from "react";
import { useLocation } from "wouter";
import { Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { GraduationCap, Building2, Target, AlertTriangle, Rocket, TrendingUp, Trophy, BookOpen } from "lucide-react";
import { Radar, RadarChart, PolarGrid, PolarAngleAxis, PolarRadiusAxis, ResponsiveContainer } from "recharts";
import { useQuery } from "@tanstack/react-query";

interface MyOrganization {
  id: number;
  name: string;
  slug: string | null;
  logoUrl: string | null;
  brandColor: string | null;
  defaultTrack: string | null;
  hasCustomContent?: boolean;
}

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
  paper_process: "Paper Process",
  identify_pain: "Identify Pain",
  champion: "Champion",
};

const questionsK12: DiagnosticQuestion[] = [
  {
    id: 1,
    question: "How do you identify the 'Economic Buyer' in a district where the Superintendent delegates to a committee?",
    options: [
      { value: "a", label: "Ask the Principal who to talk to", score: 1 },
      { value: "b", label: "Review the School Board's public budget and procurement policies", score: 3 },
      { value: "c", label: "Wait for an RFP to be issued", score: 0 },
      { value: "d", label: "Email the general district inbox", score: 0 },
    ],
    category: "economic_buyer",
  },
  {
    id: 2,
    question: "A Champion (Teacher) loves your tool but says 'The Board makes all decisions.' Your next move is:",
    options: [
      { value: "a", label: "Request a meeting with the Board Chair directly", score: 1 },
      { value: "b", label: "Ask for the Board meeting schedule and approval criteria", score: 3 },
      { value: "c", label: "Offer a discount to the Champion to push harder", score: 0 },
      { value: "d", label: "Wait until the Board contacts you", score: 0 },
    ],
    category: "decision_process",
  },
  {
    id: 3,
    question: "To quantify 'Metrics' for a K-12 deal, what data should you gather?",
    options: [
      { value: "a", label: "Number of computers in the district", score: 0 },
      { value: "b", label: "Current test scores, learning loss data, and cost per student", score: 3 },
      { value: "c", label: "The Superintendent's salary", score: 0 },
      { value: "d", label: "Competitor pricing information", score: 1 },
    ],
    category: "metrics",
  },
  {
    id: 4,
    question: "The Curriculum Director says 'We need FERPA compliance and SIS integration.' This reveals which MEDDIC element?",
    options: [
      { value: "a", label: "Champion", score: 0 },
      { value: "b", label: "Decision Criteria", score: 3 },
      { value: "c", label: "Metrics", score: 0 },
      { value: "d", label: "Identify Pain", score: 1 },
    ],
    category: "decision_criteria",
  },
  {
    id: 5,
    question: "A teacher tells you 'Our students lost 6 months of progress during COVID.' What MEDDIC element is this?",
    options: [
      { value: "a", label: "Economic Buyer", score: 0 },
      { value: "b", label: "Decision Process", score: 0 },
      { value: "c", label: "Identify Pain", score: 3 },
      { value: "d", label: "Champion", score: 1 },
    ],
    category: "identify_pain",
  },
  {
    id: 6,
    question: "How do you turn a supportive Principal into a true 'Champion'?",
    options: [
      { value: "a", label: "Give them free product access", score: 1 },
      { value: "b", label: "Coach them on how to present ROI to the Superintendent", score: 3 },
      { value: "c", label: "Ask them to sign the contract themselves", score: 0 },
      { value: "d", label: "Send them marketing materials to forward", score: 0 },
    ],
    category: "champion",
  },
  {
    id: 7,
    question: "What funding source is commonly used for EdTech in Title I schools?",
    options: [
      { value: "a", label: "PTA donations", score: 0 },
      { value: "b", label: "Federal Title I or ESSER funds", score: 3 },
      { value: "c", label: "Teacher personal funds", score: 0 },
      { value: "d", label: "State lottery funds only", score: 1 },
    ],
    category: "economic_buyer",
  },
  {
    id: 8,
    question: "How do you align your ROI messaging with a district's 'School Improvement Plan' (SIP)?",
    options: [
      { value: "a", label: "Ignore the plan and focus on product features", score: 0 },
      { value: "b", label: "Reference specific SIP goals and show measurable outcomes", score: 3 },
      { value: "c", label: "Ask the teacher to explain the plan to you during the demo", score: 1 },
      { value: "d", label: "Send a generic ROI calculator spreadsheet", score: 1 },
    ],
    category: "metrics",
  },
  {
    id: 9,
    question: "The IT Director says 'We only approve vendors on our state-approved list.' How do you handle this?",
    options: [
      { value: "a", label: "Ignore them and go directly to the Superintendent", score: 0 },
      { value: "b", label: "Ask how to get on the approved list and timeline for review", score: 3 },
      { value: "c", label: "Tell them your product doesn't need approval", score: 0 },
      { value: "d", label: "Offer a special discount to bypass the process", score: 0 },
    ],
    category: "decision_process",
  },
  {
    id: 10,
    question: "During a pilot, what success metrics should you track to close the deal?",
    options: [
      { value: "a", label: "Number of logins only", score: 0 },
      { value: "b", label: "Student engagement, teacher satisfaction, and measurable learning gains", score: 3 },
      { value: "c", label: "How many emails the Champion sends you", score: 0 },
      { value: "d", label: "Competitor mentions in meetings", score: 1 },
    ],
    category: "metrics",
  },
];

const questionsB2B: DiagnosticQuestion[] = [
  {
    id: 1,
    question: "The CHRO asks how your tool integrates with their Workday HRIS. To test 'Decision Criteria', you should:",
    options: [
      { value: "a", label: "Confirm it works and move on", score: 0 },
      { value: "b", label: "Ask who specifically evaluates the technical integration requirements", score: 3 },
      { value: "c", label: "Send a generic security whitepaper", score: 1 },
      { value: "d", label: "Tell them integration isn't important", score: 0 },
    ],
    category: "decision_criteria",
  },
  {
    id: 2,
    question: "Procurement is demanding a 20% discount to close by EOY. To protect your 'Metrics' score, you:",
    options: [
      { value: "a", label: "Agree to the discount to close faster", score: 0 },
      { value: "b", label: "Re-validate the quantified ROI with your Champion before negotiating", score: 3 },
      { value: "c", label: "Call the CEO to override Procurement", score: 0 },
      { value: "d", label: "Walk away from the deal", score: 1 },
    ],
    category: "metrics",
  },
  {
    id: 3,
    question: "In Enterprise B2B sales, who is typically the 'Economic Buyer'?",
    options: [
      { value: "a", label: "The IT Help Desk Manager", score: 0 },
      { value: "b", label: "The CFO, CPO, or CHRO with budget authority", score: 3 },
      { value: "c", label: "The end users of the software", score: 0 },
      { value: "d", label: "The department admin assistant", score: 0 },
    ],
    category: "economic_buyer",
  },
  {
    id: 4,
    question: "Your L&D contact says 'This has to go through Legal, Security, and then Procurement.' This reveals:",
    options: [
      { value: "a", label: "Champion", score: 0 },
      { value: "b", label: "Decision Process", score: 3 },
      { value: "c", label: "Metrics", score: 0 },
      { value: "d", label: "Economic Buyer", score: 1 },
    ],
    category: "decision_process",
  },
  {
    id: 5,
    question: "The VP of Sales tells you 'Our new hires take 9 months to hit quota.' What MEDDIC element is this?",
    options: [
      { value: "a", label: "Decision Criteria", score: 0 },
      { value: "b", label: "Identify Pain", score: 3 },
      { value: "c", label: "Champion", score: 0 },
      { value: "d", label: "Economic Buyer", score: 0 },
    ],
    category: "identify_pain",
  },
  {
    id: 6,
    question: "How do you turn a supportive L&D Manager into a true 'Champion'?",
    options: [
      { value: "a", label: "Give them free product access and hope they promote it", score: 1 },
      { value: "b", label: "Coach them on presenting business impact to the CFO", score: 3 },
      { value: "c", label: "Ask them to sign the contract themselves", score: 0 },
      { value: "d", label: "Send them case studies to forward", score: 1 },
    ],
    category: "champion",
  },
  {
    id: 7,
    question: "The CIO says 'We need SOC 2 compliance and SSO integration.' This is an example of:",
    options: [
      { value: "a", label: "Identify Pain", score: 0 },
      { value: "b", label: "Decision Criteria", score: 3 },
      { value: "c", label: "Metrics", score: 0 },
      { value: "d", label: "Champion", score: 0 },
    ],
    category: "decision_criteria",
  },
  {
    id: 8,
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
    id: 9,
    question: "Your Champion says 'I love this, but I need to convince Finance.' Your best response is:",
    options: [
      { value: "a", label: "Ask them to forward your proposal to Finance", score: 0 },
      { value: "b", label: "Offer to build a joint business case with quantified ROI for their Finance meeting", score: 3 },
      { value: "c", label: "Wait for Finance to reach out to you", score: 0 },
      { value: "d", label: "Offer a bigger discount to make the decision easier", score: 1 },
    ],
    category: "champion",
  },
  {
    id: 10,
    question: "During a pilot, what success metrics should you track to strengthen your 'Metrics' position?",
    options: [
      { value: "a", label: "Number of user logins only", score: 0 },
      { value: "b", label: "Completion rates, time-to-competency improvement, and user NPS scores", score: 3 },
      { value: "c", label: "How often your Champion emails you", score: 0 },
      { value: "d", label: "Competitor mentions in meetings", score: 1 },
    ],
    category: "metrics",
  },
  {
    id: 11,
    question: "[PROSPECTING] An inbound lead mentions 'multiple divisions are interested.' Your first priority is to:",
    options: [
      { value: "a", label: "Schedule demos with all divisions immediately", score: 1 },
      { value: "b", label: "Qualify which division has the most urgent pain and budget authority", score: 3 },
      { value: "c", label: "Send pricing to all divisions at once", score: 0 },
      { value: "d", label: "Ask them to consolidate into one meeting", score: 1 },
    ],
    category: "economic_buyer",
  },
  {
    id: 12,
    question: "[DISCOVERY] The VP of Operations mentions 'We're losing talent to competitors.' To uncover the full pain, you should:",
    options: [
      { value: "a", label: "Immediately pitch your retention features", score: 0 },
      { value: "b", label: "Ask what the annual cost of turnover is and which roles are most affected", score: 3 },
      { value: "c", label: "Share a case study about retention", score: 1 },
      { value: "d", label: "Suggest they raise salaries", score: 0 },
    ],
    category: "identify_pain",
  },
  {
    id: 13,
    question: "[QUALIFICATION] You've had great calls with the L&D Director, but they say 'Budget decisions are above my pay grade.' Your next step is:",
    options: [
      { value: "a", label: "Ask them to forward your proposal to their boss", score: 1 },
      { value: "b", label: "Request an introduction to the budget holder and offer to prep your contact with talking points", score: 3 },
      { value: "c", label: "Wait for them to escalate when ready", score: 0 },
      { value: "d", label: "Offer a discount to make the decision easier for them", score: 0 },
    ],
    category: "economic_buyer",
  },
  {
    id: 14,
    question: "[VALIDATION] During a proof-of-concept, the pilot users love the product but stakeholders aren't engaged. You should:",
    options: [
      { value: "a", label: "Extend the pilot timeline and hope they notice", score: 0 },
      { value: "b", label: "Schedule an executive briefing with quantified pilot results tied to their strategic priorities", score: 3 },
      { value: "c", label: "Ask pilot users to advocate internally on their own", score: 1 },
      { value: "d", label: "Focus only on expanding the pilot user base", score: 1 },
    ],
    category: "metrics",
  },
  {
    id: 15,
    question: "[NEGOTIATION] The CFO says 'We like your solution but your competitor is 30% cheaper.' Your best response is:",
    options: [
      { value: "a", label: "Match the competitor's price immediately", score: 0 },
      { value: "b", label: "Reframe the conversation around total cost of ownership and quantified business outcomes", score: 3 },
      { value: "c", label: "Tell them the competitor's product is inferior", score: 0 },
      { value: "d", label: "Offer a small discount and hope they accept", score: 1 },
    ],
    category: "decision_criteria",
  },
  {
    id: 16,
    question: "[POST-SALE] After closing the deal, how do you ensure long-term success and potential expansion?",
    options: [
      { value: "a", label: "Hand off to Customer Success and move on to new deals", score: 1 },
      { value: "b", label: "Establish a joint success plan with your Champion and schedule quarterly business reviews", score: 3 },
      { value: "c", label: "Wait for the customer to reach out if they have problems", score: 0 },
      { value: "d", label: "Only re-engage when the renewal is approaching", score: 0 },
    ],
    category: "champion",
  },
  {
    id: 17,
    question: "[PAPER PROCESS] Legal has flagged concerns about data residency in your MSA. Your best response is:",
    options: [
      { value: "a", label: "Tell them to talk to your legal team directly", score: 1 },
      { value: "b", label: "Proactively provide a data processing addendum and compliance documentation addressing their specific concerns", score: 3 },
      { value: "c", label: "Say 'our standard terms cover that' and move on", score: 0 },
      { value: "d", label: "Offer a discount to overlook the issue", score: 0 },
    ],
    category: "paper_process",
  },
  {
    id: 18,
    question: "[PAPER PROCESS] Procurement wants to add a 90-day termination clause. To protect the deal without losing it, you should:",
    options: [
      { value: "a", label: "Reject the clause outright and risk losing the deal", score: 0 },
      { value: "b", label: "Negotiate for mutual termination rights with reasonable notice period and quantify the impact on pricing", score: 3 },
      { value: "c", label: "Accept all procurement terms without question", score: 0 },
      { value: "d", label: "Ignore it and hope it doesn't come up again", score: 0 },
    ],
    category: "paper_process",
  },
  {
    id: 19,
    question: "[PAPER PROCESS] The deal is stalled because Security hasn't completed their vendor assessment. Your next step is:",
    options: [
      { value: "a", label: "Wait patiently for Security to finish their review", score: 0 },
      { value: "b", label: "Ask your Champion for the assessment questionnaire and offer to pre-populate it with your compliance documentation", score: 3 },
      { value: "c", label: "Escalate to the CEO to pressure Security", score: 0 },
      { value: "d", label: "Suggest skipping the security review", score: 0 },
    ],
    category: "paper_process",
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

  const getLevelRecommendation = (level: string) => {
    switch (level) {
      case "advanced":
        return {
          icon: Rocket,
          iconColor: "text-green-600",
          bgColor: "bg-green-50 dark:bg-green-900/20",
          borderColor: "border-green-500/50",
          title: "Enterprise Negotiation Unlocked",
          description: "Impressive! You've demonstrated mastery of MEDDIC fundamentals. You're ready for high-difficulty avatars and complex enterprise negotiation scenarios.",
          ctaText: "Start Advanced Training",
        };
      case "intermediate":
        return {
          icon: TrendingUp,
          iconColor: "text-yellow-600",
          bgColor: "bg-yellow-50 dark:bg-yellow-900/20",
          borderColor: "border-yellow-500/50",
          title: "Identify Pain Labs Recommended",
          description: "You have a solid foundation. We recommend starting with 'Identify Pain' Avatar Labs to strengthen your discovery skills before tackling harder personas.",
          ctaText: "Start Pain Discovery Training",
        };
      default:
        return {
          icon: Target,
          iconColor: "text-blue-600",
          bgColor: "bg-blue-50 dark:bg-blue-900/20",
          borderColor: "border-blue-500/50",
          title: "MEDDIC Foundations Unlocked",
          description: "Let's build your foundation. Start with the MEDDIC Foundations content to learn the core framework, then practice with guided role-plays.",
          ctaText: "Start Foundations Training",
        };
    }
  };

  const recommendation = getLevelRecommendation(results.level);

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

          <Card className={`${recommendation.borderColor} ${recommendation.bgColor}`}>
            <CardContent className="p-4">
              <div className="flex items-start gap-3">
                <recommendation.icon className={`w-5 h-5 ${recommendation.iconColor} mt-0.5 flex-shrink-0`} />
                <div>
                  <p className={`font-semibold ${recommendation.iconColor}`} data-testid="text-level-recommendation">
                    {recommendation.title}
                  </p>
                  <p className="text-sm text-muted-foreground mt-1">
                    {recommendation.description}
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>

          {results.primaryWeakness && results.level !== "advanced" && (
            <Card className="border-destructive/50 bg-destructive/5">
              <CardContent className="p-4">
                <div className="flex items-start gap-3">
                  <AlertTriangle className="w-5 h-5 text-destructive mt-0.5 flex-shrink-0" />
                  <div>
                    <p className="font-semibold text-destructive" data-testid="text-primary-weakness">
                      Focus Area: {results.primaryWeakness.label}
                    </p>
                    <p className="text-sm text-muted-foreground mt-1">
                      You scored {Math.round(results.primaryWeakness.percentage)}% in this area. 
                      Prioritize training on {results.primaryWeakness.label.toLowerCase()} skills.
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
            <recommendation.icon className="w-5 h-5" />
            {recommendation.ctaText}
          </Button>
          <p className="text-xs text-muted-foreground text-center">
            Your initial diagnostic score ({Math.round(results.percentage)}%) has been saved. 
            Complete training to compare your final certification score.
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
  const { data: myOrg } = useQuery<MyOrganization | null>({ queryKey: ["/api/my-organization"] });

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
    
    const lowestCategory = categoryScores.length > 0
      ? categoryScores.reduce((min, cs) => cs.percentage < min.percentage ? cs : min)
      : null;
    
    // Only set primaryWeakness if the lowest score is below 100%
    const primaryWeakness = lowestCategory && lowestCategory.percentage < 100 ? lowestCategory : null;
    
    const totalScore = categoryScores.reduce((sum, cs) => sum + cs.score, 0);
    const maxScore = categoryScores.reduce((sum, cs) => sum + cs.maxScore, 0);
    const percentage = maxScore > 0 ? (totalScore / maxScore) * 100 : 0;
    
    let level: string;
    if (percentage > 80) level = "advanced";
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
    
    // Convert category scores to the format needed for storage
    const categoryScoresMap: Record<string, number> = {};
    calculatedResults.categoryScores.forEach(cs => {
      categoryScoresMap[cs.category] = cs.percentage;
    });
    
    const diagnosticCategoryScores = {
      metrics: categoryScoresMap.metrics || 0,
      economic_buyer: categoryScoresMap.economic_buyer || 0,
      decision_criteria: categoryScoresMap.decision_criteria || 0,
      decision_process: categoryScoresMap.decision_process || 0,
      identify_pain: categoryScoresMap.identify_pain || 0,
      champion: categoryScoresMap.champion || 0,
    };
    
    try {
      await apiRequest("POST", "/api/users", {
        name: "Sales Rep",
        baselineLevel: calculatedResults.level,
        preferredTrack: calculatedResults.track,
        diagnosticScore: Math.round(calculatedResults.percentage),
        diagnosticCategoryScores,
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
    setLocation("/dashboard");
  };

  const isLastQuestion = currentQuestion === totalQuestions - 1;
  const hasAnswered = currentQ ? answers[currentQ.id] !== undefined : false;

  if (results) {
    return <DiagnosticResultsView results={results} onStartTraining={handleStartTraining} />;
  }

  // Show custom content message when organization has custom methodology
  if (myOrg?.hasCustomContent) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center p-4">
        <Card className="w-full max-w-2xl">
          <CardHeader>
            <CardTitle data-testid="text-diagnostic-title">Custom Training Program</CardTitle>
            <CardDescription>
              Your organization uses a custom sales methodology.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <p className="text-muted-foreground">
              The diagnostic assessment is designed for standard MEDDIC/MEDDPIC frameworks. 
              Since your organization has custom training content, please proceed directly to the lessons page to begin your training.
            </p>
            <Button 
              onClick={() => setLocation("/lessons")}
              className="w-full gap-2"
              data-testid="button-go-to-lessons"
            >
              <BookOpen className="w-4 h-4" />
              Go to Training Lessons
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (!selectedMarket) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center p-4">
        <Card className="w-full max-w-2xl">
          <CardHeader>
            <CardTitle data-testid="text-diagnostic-title">SartoriAI Diagnostic</CardTitle>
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
