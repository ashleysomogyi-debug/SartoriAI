import { useState } from "react";
import { useLocation } from "wouter";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Progress } from "@/components/ui/progress";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { motion, AnimatePresence } from "framer-motion";
import { ArrowRight, CheckCircle2, Target, Users, TrendingUp, Sparkles, Building2, GraduationCap, Rocket, Heart, Zap } from "lucide-react";
import { Radar, RadarChart, PolarGrid, PolarAngleAxis, PolarRadiusAxis, ResponsiveContainer } from "recharts";
import iphoneMockup from "@assets/generated_images/iphone_with_sales_training_app.png";
import laptopMockup from "@assets/generated_images/laptop_with_training_dashboard.png";

type QuizStep = "hero" | "quiz" | "lead-capture" | "results";

interface QuizQuestion {
  id: number;
  question: string;
  options: { value: string; label: string; k12Score: number; enterpriseScore: number; metricsScore: number; economicBuyerScore: number; decisionProcessScore: number }[];
}

const quizQuestions: QuizQuestion[] = [
  {
    id: 1,
    question: "Who is typically your primary decision-maker in a deal?",
    options: [
      { value: "a", label: "Superintendent or School Board", k12Score: 3, enterpriseScore: 0, metricsScore: 1, economicBuyerScore: 2, decisionProcessScore: 1 },
      { value: "b", label: "CFO or VP of Learning & Development", k12Score: 0, enterpriseScore: 3, metricsScore: 2, economicBuyerScore: 2, decisionProcessScore: 1 },
      { value: "c", label: "IT Director or CIO", k12Score: 1, enterpriseScore: 2, metricsScore: 1, economicBuyerScore: 1, decisionProcessScore: 2 },
      { value: "d", label: "Individual teachers or department heads", k12Score: 2, enterpriseScore: 1, metricsScore: 0, economicBuyerScore: 0, decisionProcessScore: 1 },
    ],
  },
  {
    id: 2,
    question: "What's your typical sales cycle length?",
    options: [
      { value: "a", label: "1-3 months", k12Score: 1, enterpriseScore: 1, metricsScore: 1, economicBuyerScore: 1, decisionProcessScore: 0 },
      { value: "b", label: "3-6 months (aligned with budget cycles)", k12Score: 3, enterpriseScore: 1, metricsScore: 2, economicBuyerScore: 2, decisionProcessScore: 2 },
      { value: "c", label: "6-12 months with multiple stakeholders", k12Score: 1, enterpriseScore: 3, metricsScore: 2, economicBuyerScore: 2, decisionProcessScore: 3 },
      { value: "d", label: "We're still figuring this out", k12Score: 1, enterpriseScore: 1, metricsScore: 0, economicBuyerScore: 0, decisionProcessScore: 0 },
    ],
  },
  {
    id: 3,
    question: "How do you typically quantify ROI for prospects?",
    options: [
      { value: "a", label: "Student outcomes, test scores, and learning gains", k12Score: 3, enterpriseScore: 0, metricsScore: 3, economicBuyerScore: 1, decisionProcessScore: 1 },
      { value: "b", label: "Time-to-competency and productivity improvements", k12Score: 0, enterpriseScore: 3, metricsScore: 3, economicBuyerScore: 2, decisionProcessScore: 1 },
      { value: "c", label: "Cost savings vs. existing solutions", k12Score: 2, enterpriseScore: 2, metricsScore: 2, economicBuyerScore: 2, decisionProcessScore: 1 },
      { value: "d", label: "We struggle to quantify ROI effectively", k12Score: 1, enterpriseScore: 1, metricsScore: 0, economicBuyerScore: 0, decisionProcessScore: 0 },
    ],
  },
  {
    id: 4,
    question: "What compliance requirements do you most commonly encounter?",
    options: [
      { value: "a", label: "FERPA, COPPA, and state data privacy laws", k12Score: 3, enterpriseScore: 0, metricsScore: 1, economicBuyerScore: 1, decisionProcessScore: 2 },
      { value: "b", label: "SOC 2, GDPR, and enterprise security standards", k12Score: 0, enterpriseScore: 3, metricsScore: 1, economicBuyerScore: 1, decisionProcessScore: 2 },
      { value: "c", label: "Both educational and enterprise compliance", k12Score: 2, enterpriseScore: 2, metricsScore: 1, economicBuyerScore: 1, decisionProcessScore: 2 },
      { value: "d", label: "Compliance rarely comes up in our sales process", k12Score: 1, enterpriseScore: 1, metricsScore: 0, economicBuyerScore: 0, decisionProcessScore: 0 },
    ],
  },
  {
    id: 5,
    question: "What's your biggest challenge in closing deals?",
    options: [
      { value: "a", label: "Navigating budget approval and board meetings", k12Score: 3, enterpriseScore: 1, metricsScore: 1, economicBuyerScore: 2, decisionProcessScore: 3 },
      { value: "b", label: "Getting buy-in from multiple departments", k12Score: 1, enterpriseScore: 3, metricsScore: 1, economicBuyerScore: 2, decisionProcessScore: 3 },
      { value: "c", label: "Proving measurable business impact", k12Score: 2, enterpriseScore: 2, metricsScore: 3, economicBuyerScore: 2, decisionProcessScore: 1 },
      { value: "d", label: "Finding the right person to talk to", k12Score: 1, enterpriseScore: 1, metricsScore: 0, economicBuyerScore: 3, decisionProcessScore: 1 },
    ],
  },
];

interface QuizResults {
  k12Score: number;
  enterpriseScore: number;
  metricsScore: number;
  economicBuyerScore: number;
  decisionProcessScore: number;
  recommendedTrack: "k12" | "enterprise";
}

export default function LandingPage() {
  const [, setLocation] = useLocation();
  const [step, setStep] = useState<QuizStep>("hero");
  const [currentQuestion, setCurrentQuestion] = useState(0);
  const [answers, setAnswers] = useState<Record<number, string>>({});
  const [email, setEmail] = useState("");
  const [companySize, setCompanySize] = useState("");
  const [results, setResults] = useState<QuizResults | null>(null);

  const progress = ((currentQuestion + 1) / quizQuestions.length) * 100;
  const currentQ = quizQuestions[currentQuestion];

  const handleStartQuiz = () => {
    setStep("quiz");
  };

  const handleAnswer = (value: string) => {
    setAnswers({ ...answers, [currentQ.id]: value });
  };

  const handleNext = () => {
    if (currentQuestion < quizQuestions.length - 1) {
      setCurrentQuestion(currentQuestion + 1);
    } else {
      setStep("lead-capture");
    }
  };

  const handlePrevious = () => {
    if (currentQuestion > 0) {
      setCurrentQuestion(currentQuestion - 1);
    }
  };

  const calculateResults = (): QuizResults => {
    let k12 = 0, enterprise = 0, metrics = 0, economicBuyer = 0, decisionProcess = 0;

    quizQuestions.forEach((q) => {
      const answer = answers[q.id];
      const option = q.options.find((o) => o.value === answer);
      if (option) {
        k12 += option.k12Score;
        enterprise += option.enterpriseScore;
        metrics += option.metricsScore;
        economicBuyer += option.economicBuyerScore;
        decisionProcess += option.decisionProcessScore;
      }
    });

    const maxPossible = 15;
    return {
      k12Score: k12,
      enterpriseScore: enterprise,
      metricsScore: Math.round((metrics / maxPossible) * 100),
      economicBuyerScore: Math.round((economicBuyer / maxPossible) * 100),
      decisionProcessScore: Math.round((decisionProcess / maxPossible) * 100),
      recommendedTrack: k12 >= enterprise ? "k12" : "enterprise",
    };
  };

  const handleSubmitLead = (e: React.FormEvent) => {
    e.preventDefault();
    const calculatedResults = calculateResults();
    setResults(calculatedResults);
    setStep("results");
  };

  const hasAnswered = currentQ ? answers[currentQ.id] !== undefined : false;

  if (step === "hero") {
    return (
      <div className="min-h-screen bg-background relative">
        {/* Fluid Gradient Background */}
        <div className="fluid-gradient-bg" />
        
        <header className="glass-panel sticky top-0 z-50 mx-4 mt-4 rounded-2xl">
          <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-xl bg-primary/15 glow-primary">
                <Target className="w-5 h-5 text-primary" />
              </div>
              <span className="heading-display text-xl">SartoriAI</span>
            </div>
            <Button variant="outline" onClick={() => setLocation("/dashboard")} className="rounded-xl" data-testid="button-login">
              Log In
            </Button>
          </div>
        </header>

        <main className="relative z-10">
          {/* Hero Section */}
          <section className="py-24 md:py-32 px-6">
            <div className="max-w-4xl mx-auto text-center">
              <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.6 }}
              >
                <p className="heading-wide text-primary mb-6">AI-POWERED SALES TRAINING</p>
                <h1 className="text-4xl md:text-6xl heading-display mb-6">
                  Is Your EdTech Sales Team{" "}
                  <span className="text-gradient">MEDDIC-Ready?</span>
                </h1>
                <p className="text-xl md:text-2xl text-muted-foreground max-w-2xl mx-auto mb-10 leading-relaxed">
                  Take the 2-minute Sales IQ test to identify gaps in your K-12 or Enterprise B2B strategy.
                </p>
                <Button
                  size="lg"
                  onClick={handleStartQuiz}
                  className="px-10 py-7 text-lg rounded-2xl glow-primary transition-all duration-300"
                  data-testid="button-start-diagnostic"
                >
                  Start Free Diagnostic
                  <ArrowRight className="w-5 h-5 ml-2" />
                </Button>
                <p className="text-sm text-muted-foreground mt-4">
                  No credit card required
                </p>
              </motion.div>
            </div>
          </section>

          {/* Bento Grid Section */}
          <section className="py-16 px-6">
            <div className="max-w-6xl mx-auto">
              <div className="bento-grid">
                {/* Product Showcase - Laptop */}
                <motion.div
                  initial={{ opacity: 0, y: 30 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.5, delay: 0.1 }}
                  className="bento-span-8 bento-item overflow-hidden"
                >
                  <div className="flex flex-col h-full">
                    <div className="heading-wide text-primary mb-3">DASHBOARD</div>
                    <h3 className="text-2xl heading-display mb-4">Full Performance Analytics</h3>
                    <p className="text-muted-foreground mb-6">
                      Track progress, review lessons, and analyze your MEDDIC performance in real-time.
                    </p>
                    <div className="rounded-2xl overflow-hidden mt-auto">
                      <img 
                        src={laptopMockup} 
                        alt="SartoriAI dashboard on laptop" 
                        className="w-full h-auto"
                        data-testid="img-laptop-mockup"
                      />
                    </div>
                  </div>
                </motion.div>

                {/* Mobile */}
                <motion.div
                  initial={{ opacity: 0, y: 30 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.5, delay: 0.2 }}
                  className="bento-span-4 bento-item overflow-hidden"
                >
                  <div className="flex flex-col h-full">
                    <div className="heading-wide text-accent mb-3">MOBILE</div>
                    <h3 className="text-xl heading-display mb-4">Practice On-the-Go</h3>
                    <p className="text-muted-foreground text-sm mb-4">
                      AI roleplay sessions that fit in your pocket.
                    </p>
                    <div className="rounded-2xl overflow-hidden mt-auto flex justify-center">
                      <img 
                        src={iphoneMockup} 
                        alt="SartoriAI roleplay on iPhone" 
                        className="w-48 h-auto"
                        data-testid="img-iphone-mockup"
                      />
                    </div>
                  </div>
                </motion.div>

                {/* Feature Cards */}
                {[
                  { icon: Target, title: "Your MEDDIC Gaps", description: "Identify which qualification areas need the most improvement", span: "bento-span-4" },
                  { icon: Users, title: "Your Ideal Track", description: "K-12 or Enterprise? Find out which market fits your sales style", span: "bento-span-4" },
                  { icon: TrendingUp, title: "Personalized Plan", description: "Get actionable recommendations to close more deals", span: "bento-span-4" },
                ].map((feature, i) => (
                  <motion.div
                    key={i}
                    initial={{ opacity: 0, y: 30 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.5, delay: 0.3 + i * 0.1 }}
                    className={`${feature.span} bento-item`}
                  >
                    <div className="p-3 rounded-xl bg-primary/10 w-fit mb-4">
                      <feature.icon className="w-6 h-6 text-primary" />
                    </div>
                    <h3 className="text-lg heading-display mb-2">{feature.title}</h3>
                    <p className="text-muted-foreground text-sm">{feature.description}</p>
                  </motion.div>
                ))}
              </div>
            </div>
          </section>

          {/* Our Mission Section - Bento Style */}
          <section className="py-16 px-6">
            <div className="max-w-6xl mx-auto">
              <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.5 }}
                className="text-center mb-12"
              >
                <p className="heading-wide text-accent mb-4">WHY WE EXIST</p>
                <h2 className="text-3xl md:text-4xl heading-display mb-4">
                  Our Mission
                </h2>
                <p className="text-lg text-muted-foreground max-w-2xl mx-auto">
                  We believe every sales professional deserves world-class training.
                </p>
              </motion.div>

              <div className="bento-grid">
                {/* What We Do */}
                <motion.div
                  initial={{ opacity: 0, y: 30 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.1 }}
                  className="bento-span-6 bento-item"
                >
                  <div className="p-3 rounded-xl bg-primary/10 w-fit mb-5">
                    <Rocket className="w-6 h-6 text-primary" />
                  </div>
                  <h3 className="text-xl heading-display mb-4">What We Do</h3>
                  <p className="text-muted-foreground leading-relaxed">
                    We build AI-powered sales training that transforms how EdTech teams master complex B2B selling. 
                    Through realistic roleplay simulations with AI personas, we help reps practice discovery, 
                    qualification, and objection handling in a safe environment where mistakes become lessons, not lost deals.
                  </p>
                </motion.div>

                {/* The Company We're Building */}
                <motion.div
                  initial={{ opacity: 0, y: 30 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.2 }}
                  className="bento-span-6 bento-item"
                >
                  <div className="p-3 rounded-xl bg-accent/10 w-fit mb-5">
                    <Building2 className="w-6 h-6 text-accent" />
                  </div>
                  <h3 className="text-xl heading-display mb-4">The Company We're Building</h3>
                  <p className="text-muted-foreground leading-relaxed">
                    We're creating the definitive sales training platform for education technology. 
                    A place where ambitious sales professionals come to sharpen their craft, 
                    where AI meets proven methodology, and where the best reps become even better.
                  </p>
                </motion.div>

                {/* What We're Obsessed With */}
                <motion.div
                  initial={{ opacity: 0, y: 30 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.3 }}
                  className="bento-span-12 bento-item"
                >
                  <div className="flex flex-col md:flex-row gap-6 items-start">
                    <div className="p-3 rounded-xl bg-primary/10 w-fit">
                      <Heart className="w-6 h-6 text-primary" />
                    </div>
                    <div>
                      <h3 className="text-xl heading-display mb-4">What We're Obsessed With</h3>
                      <p className="text-muted-foreground leading-relaxed max-w-3xl">
                        Authentic practice that transfers to real conversations. The nuance of K-12 district politics 
                        and enterprise procurement cycles. Helping reps feel confident walking into any meeting. 
                        Measurable skill development, not just completion rates. Making MEDDIC mastery accessible to everyone.
                      </p>
                    </div>
                  </div>
                </motion.div>
              </div>
            </div>
          </section>

          {/* CTA Section */}
          <section className="py-20 px-6">
            <div className="max-w-3xl mx-auto">
              <motion.div
                initial={{ opacity: 0, y: 30 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.5 }}
                className="glass-card p-10 text-center glow-primary"
              >
                <h2 className="text-2xl md:text-3xl heading-display mb-6">
                  Ready to Level Up Your Sales Game?
                </h2>
                <p className="text-lg text-muted-foreground mb-8">
                  Join thousands of EdTech sales professionals who've improved their close rates with MEDDIC mastery.
                </p>
                <Button
                  size="lg"
                  onClick={handleStartQuiz}
                  className="px-10 py-7 text-lg rounded-2xl glow-primary"
                  data-testid="button-start-diagnostic-2"
                >
                  Take the Free Diagnostic
                  <ArrowRight className="w-5 h-5 ml-2" />
                </Button>
              </motion.div>
            </div>
          </section>
        </main>

        <footer className="glass-panel mx-4 mb-4 rounded-2xl py-6 px-6">
          <div className="max-w-6xl mx-auto text-center text-sm text-muted-foreground">
            SartoriAI - AI-Powered Sales Training Platform
          </div>
        </footer>
      </div>
    );
  }

  if (step === "quiz") {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center p-4">
        <Card className="w-full max-w-2xl shadow-soft-lg">
          <CardHeader className="space-y-4">
            <div className="flex items-center justify-between">
              <CardTitle className="text-xl">Sales IQ Diagnostic</CardTitle>
              <span className="text-sm text-muted-foreground">
                {currentQuestion + 1} of {quizQuestions.length}
              </span>
            </div>
            <Progress value={progress} className="h-2" />
          </CardHeader>
          <CardContent>
            <AnimatePresence mode="wait">
              <motion.div
                key={currentQuestion}
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -20 }}
                transition={{ duration: 0.2 }}
                className="space-y-6"
              >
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
                      className={`flex items-center space-x-3 p-4 rounded-xl border transition-all cursor-pointer ${
                        answers[currentQ.id] === option.value
                          ? "border-primary bg-primary/5"
                          : "border-border/50 hover:border-border"
                      }`}
                      onClick={() => handleAnswer(option.value)}
                    >
                      <RadioGroupItem
                        value={option.value}
                        id={`q${currentQ.id}-${option.value}`}
                        data-testid={`radio-q${currentQ.id}-${option.value}`}
                      />
                      <Label
                        htmlFor={`q${currentQ.id}-${option.value}`}
                        className="flex-1 cursor-pointer text-base"
                      >
                        {option.label}
                      </Label>
                    </div>
                  ))}
                </RadioGroup>
              </motion.div>
            </AnimatePresence>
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
            <Button
              onClick={handleNext}
              disabled={!hasAnswered}
              className=""
              data-testid="button-next"
            >
              {currentQuestion === quizQuestions.length - 1 ? "See Results" : "Next"}
              <ArrowRight className="w-4 h-4 ml-2" />
            </Button>
          </CardFooter>
        </Card>
      </div>
    );
  }

  if (step === "lead-capture") {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center p-4">
        <Card className="w-full max-w-md shadow-soft-lg">
          <CardHeader className="text-center">
            <div className="inline-flex p-4 rounded-full bg-primary/10 mx-auto mb-4">
              <CheckCircle2 className="w-8 h-8 text-primary" />
            </div>
            <CardTitle className="text-2xl">Almost There!</CardTitle>
            <CardDescription className="text-base">
              Enter your details to unlock your personalized MEDDIC coaching report.
            </CardDescription>
          </CardHeader>
          <form onSubmit={handleSubmitLead}>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="email">Work Email</Label>
                <Input
                  id="email"
                  type="email"
                  placeholder="you@company.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  className="h-12"
                  data-testid="input-email"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="company-size">Company Size</Label>
                <Select value={companySize} onValueChange={setCompanySize} required>
                  <SelectTrigger className="h-12" data-testid="select-company-size">
                    <SelectValue placeholder="Select company size" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="1-10">1-10 employees</SelectItem>
                    <SelectItem value="11-50">11-50 employees</SelectItem>
                    <SelectItem value="51-200">51-200 employees</SelectItem>
                    <SelectItem value="201-500">201-500 employees</SelectItem>
                    <SelectItem value="500+">500+ employees</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </CardContent>
            <CardFooter>
              <Button
                type="submit"
                className="w-full h-12 text-base"
                disabled={!email || !companySize}
                data-testid="button-unlock-results"
              >
                Unlock My Results
                <Sparkles className="w-4 h-4 ml-2" />
              </Button>
            </CardFooter>
          </form>
          <p className="text-xs text-muted-foreground text-center pb-6 px-6">
            We respect your privacy. No spam, ever.
          </p>
        </Card>
      </div>
    );
  }

  if (step === "results" && results) {
    const radarData = [
      { skill: "Metrics", value: results.metricsScore, fullMark: 100 },
      { skill: "Economic Buyer", value: results.economicBuyerScore, fullMark: 100 },
      { skill: "Decision Process", value: results.decisionProcessScore, fullMark: 100 },
    ];

    const overallScore = Math.round(
      (results.metricsScore + results.economicBuyerScore + results.decisionProcessScore) / 3
    );

    return (
      <div className="min-h-screen bg-background p-4 py-12">
        <div className="max-w-3xl mx-auto space-y-8">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="text-center"
          >
            <h1 className="text-3xl md:text-4xl font-semibold mb-2">Your Sales IQ Results</h1>
            <p className="text-muted-foreground">Here's what we discovered about your MEDDIC readiness</p>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.1 }}
          >
            <Card className="shadow-soft-lg">
              <CardHeader className="text-center pb-0">
                <CardTitle className="text-6xl font-bold text-primary">{overallScore}%</CardTitle>
                <CardDescription className="text-lg">Overall MEDDIC Readiness</CardDescription>
              </CardHeader>
              <CardContent className="pt-6">
                <div className="h-72">
                  <ResponsiveContainer width="100%" height="100%">
                    <RadarChart data={radarData} margin={{ top: 20, right: 40, bottom: 20, left: 40 }}>
                      <PolarGrid stroke="hsl(var(--border))" strokeDasharray="3 3" />
                      <PolarAngleAxis
                        dataKey="skill"
                        tick={{ fill: "hsl(var(--foreground))", fontSize: 12 }}
                      />
                      <PolarRadiusAxis
                        angle={30}
                        domain={[0, 100]}
                        tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 10 }}
                      />
                      <Radar
                        name="Score"
                        dataKey="value"
                        stroke="#2563eb"
                        fill="#2563eb"
                        fillOpacity={0.3}
                        strokeWidth={2}
                      />
                    </RadarChart>
                  </ResponsiveContainer>
                </div>

                <div className="grid grid-cols-3 gap-4 mt-6">
                  {radarData.map((item) => (
                    <div key={item.skill} className="text-center p-4 rounded-xl bg-muted/50">
                      <p className="text-2xl font-semibold">{item.value}%</p>
                      <p className="text-sm text-muted-foreground">{item.skill}</p>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.2 }}
          >
            <Card className="shadow-soft-lg overflow-hidden">
              <div className={`p-6 ${results.recommendedTrack === "k12" ? "bg-gradient-to-r from-emerald-500/10 to-teal-500/10" : "bg-gradient-to-r from-blue-500/10 to-indigo-500/10"}`}>
                <div className="flex items-center gap-4">
                  <div className={`p-4 rounded-2xl ${results.recommendedTrack === "k12" ? "bg-emerald-500/20" : "bg-blue-500/20"}`}>
                    {results.recommendedTrack === "k12" ? (
                      <GraduationCap className="w-8 h-8 text-emerald-600" />
                    ) : (
                      <Building2 className="w-8 h-8 text-blue-600" />
                    )}
                  </div>
                  <div>
                    <p className="text-sm font-medium text-muted-foreground uppercase tracking-wider">Recommended Track</p>
                    <h3 className="text-2xl font-semibold">
                      {results.recommendedTrack === "k12" ? "K-12 EdTech" : "Enterprise B2B"}
                    </h3>
                  </div>
                </div>
              </div>
              <CardContent className="p-6">
                <p className="text-muted-foreground">
                  {results.recommendedTrack === "k12"
                    ? "Your answers suggest you're best suited for K-12 education sales. Focus on district-level procurement, board presentations, and aligning with Title I funding cycles."
                    : "Your answers suggest you're best suited for Enterprise B2B sales. Focus on multi-stakeholder deals, ROI quantification, and navigating complex procurement processes."}
                </p>
              </CardContent>
            </Card>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.3 }}
            className="text-center space-y-4"
          >
            <h2 className="text-2xl font-semibold">Ready to Master MEDDIC?</h2>
            <p className="text-muted-foreground max-w-lg mx-auto">
              Practice with AI-powered role-play scenarios tailored to your recommended track.
            </p>
            <Button
              size="lg"
              onClick={() => setLocation("/dashboard")}
              className="px-10 py-7 text-lg rounded-xl shadow-lg shadow-primary/25"
              data-testid="button-start-trial"
            >
              Start Your 7-Day Free Trial of the AI Role-Play Coach
              <ArrowRight className="w-5 h-5 ml-2" />
            </Button>
          </motion.div>
        </div>
      </div>
    );
  }

  return null;
}
