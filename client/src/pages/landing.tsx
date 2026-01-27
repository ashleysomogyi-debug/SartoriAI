import { useState, useEffect } from "react";
import { useLocation } from "wouter";
import { SignIn, useSignIn } from "@clerk/clerk-react";
import { useMutation } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Progress } from "@/components/ui/progress";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { motion, AnimatePresence } from "framer-motion";
import { ArrowRight, CheckCircle2, Target, Users, TrendingUp, Sparkles, Building2, GraduationCap, Rocket, Heart, Zap, X, Building, Mail, UserCircle, Loader2 } from "lucide-react";
import { Radar, RadarChart, PolarGrid, PolarAngleAxis, PolarRadiusAxis, ResponsiveContainer } from "recharts";
import iphoneMockup from "@assets/generated_images/bright_sharp_iphone_flatlay.png";
import laptopMockup from "@assets/generated_images/laptop_with_realistic_shadows.png";

const CLERK_PUBLISHABLE_KEY = import.meta.env.VITE_CLERK_PUBLISHABLE_KEY;

const chatMessages = [
  { type: 'cfo', text: "What's the expected ROI timeline for this implementation?", stage: 0 },
  { type: 'user', text: "Based on similar deployments, clients see 15-20% productivity gains within 90 days.", stage: 1 },
  { type: 'cfo', text: "How does that compare to our current training costs?", stage: 1 },
  { type: 'user', text: "You mentioned spending $2.4M annually. Our solution typically reduces that by 40% while improving outcomes.", stage: 2 },
  { type: 'cfo', text: "What about implementation disruption to our current workflows?", stage: 2 },
  { type: 'user', text: "We use a phased rollout approach. Most teams are fully onboarded within 2 weeks with zero downtime.", stage: 3 },
  { type: 'cfo', text: "And the ongoing support costs?", stage: 3 },
  { type: 'user', text: "Support is included in the subscription. Plus, the AI coach is available 24/7 for your team.", stage: 4 },
];

const meddpicLabels = ['M', 'E', 'D', 'D', 'P', 'I', 'C'];

function MeddpicProgress({ completed }: { completed: number }) {
  return (
    <div className="flex items-center gap-3" data-testid="meddpic-progress">
      <div className="flex items-center gap-1">
        {meddpicLabels.map((label, i) => (
          <motion.div
            key={i}
            initial={{ scale: 1, backgroundColor: '#374151' }}
            animate={{ 
              scale: i < completed ? [1, 1.2, 1] : 1,
              backgroundColor: i < completed ? '#7C3AED' : '#374151'
            }}
            transition={{ duration: 0.3 }}
            className="w-5 h-5 rounded-full flex items-center justify-center"
          >
            <span className={`text-[9px] font-semibold ${i < completed ? 'text-white' : 'text-gray-500'}`}>
              {label}
            </span>
          </motion.div>
        ))}
      </div>
      <div className="text-xs text-gray-400">
        <span className="text-[#7C3AED] font-semibold">{completed}</span>/7
      </div>
    </div>
  );
}

function DynamicChatPanel() {
  const [visibleMessages, setVisibleMessages] = useState<number[]>([]);
  const [isTyping, setIsTyping] = useState(false);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [meddpicProgress, setMeddpicProgress] = useState(0);

  useEffect(() => {
    const showNextMessage = () => {
      if (currentIndex < chatMessages.length) {
        setIsTyping(true);
        setTimeout(() => {
          setIsTyping(false);
          setVisibleMessages(prev => [...prev, currentIndex]);
          const msg = chatMessages[currentIndex];
          if (msg.type === 'user') {
            setMeddpicProgress(msg.stage);
          }
          setCurrentIndex(prev => prev + 1);
        }, 800);
      } else {
        setTimeout(() => {
          setVisibleMessages([]);
          setCurrentIndex(0);
          setMeddpicProgress(0);
        }, 3000);
      }
    };

    const timer = setTimeout(showNextMessage, currentIndex === 0 ? 500 : 1500);
    return () => clearTimeout(timer);
  }, [currentIndex]);

  return (
    <div className="border-r border-gray-800 p-4 flex flex-col" data-testid="chat-panel">
      {/* MEDDPIC Progress Header */}
      <div className="pb-3 border-b border-gray-800 mb-3">
        <MeddpicProgress completed={meddpicProgress} />
      </div>
      
      {/* Persona Header */}
      <div className="flex items-center gap-3 pb-3 border-b border-gray-800 mb-3">
        <div className="w-10 h-10 rounded-full bg-[#7C3AED]/20 flex items-center justify-center">
          <Users className="w-5 h-5 text-[#7C3AED]" />
        </div>
        <div>
          <div className="flex items-center gap-2">
            <div className="w-2 h-2 rounded-full bg-[#7C3AED]" />
            <span className="text-sm font-semibold text-white">Heidi Brockmeyer</span>
          </div>
          <div className="text-xs text-gray-500">Head of Procurement</div>
        </div>
      </div>
      
      {/* Animated Chat Messages */}
      <div className="flex-1 h-[160px] overflow-hidden relative" data-testid="chat-messages">
        <motion.div 
          className="absolute bottom-0 left-0 right-0 space-y-3"
          animate={{ y: 0 }}
          transition={{ duration: 0.3 }}
        >
          <AnimatePresence initial={false}>
            {visibleMessages.map((msgIdx) => {
              const msg = chatMessages[msgIdx];
              return msg.type === 'cfo' ? (
                <motion.div 
                  key={msgIdx}
                  initial={{ opacity: 0, y: 30 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, height: 0, marginBottom: 0 }}
                  transition={{ duration: 0.3 }}
                  className="flex gap-2"
                >
                  <div className="w-6 h-6 rounded-full bg-gray-700 flex-shrink-0 flex items-center justify-center">
                    <span className="text-[10px] text-gray-300">HB</span>
                  </div>
                  <div className="bg-gray-800 rounded-lg rounded-tl-none px-3 py-2 max-w-[85%]">
                    <p className="text-xs text-gray-300">{msg.text}</p>
                  </div>
                </motion.div>
              ) : (
                <motion.div 
                  key={msgIdx}
                  initial={{ opacity: 0, y: 30 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, height: 0, marginBottom: 0 }}
                  transition={{ duration: 0.3 }}
                  className="flex gap-2 justify-end"
                >
                  <div className="bg-[#7C3AED] rounded-lg rounded-tr-none px-3 py-2 max-w-[85%]">
                    <p className="text-xs text-white">{msg.text}</p>
                  </div>
                </motion.div>
              );
            })}
          </AnimatePresence>
          
          {isTyping && (
            <motion.div 
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              className="flex gap-2"
            >
              <div className="w-6 h-6 rounded-full bg-gray-700 flex-shrink-0 flex items-center justify-center">
                <span className="text-[10px] text-gray-300">{chatMessages[currentIndex]?.type === 'cfo' ? 'HB' : ''}</span>
              </div>
              <div className="bg-gray-800 rounded-lg rounded-tl-none px-3 py-2">
                <div className="flex gap-1">
                  <motion.div animate={{ opacity: [0.4, 1, 0.4] }} transition={{ repeat: Infinity, duration: 1, delay: 0 }} className="w-1.5 h-1.5 bg-gray-500 rounded-full" />
                  <motion.div animate={{ opacity: [0.4, 1, 0.4] }} transition={{ repeat: Infinity, duration: 1, delay: 0.2 }} className="w-1.5 h-1.5 bg-gray-500 rounded-full" />
                  <motion.div animate={{ opacity: [0.4, 1, 0.4] }} transition={{ repeat: Infinity, duration: 1, delay: 0.4 }} className="w-1.5 h-1.5 bg-gray-500 rounded-full" />
                </div>
              </div>
            </motion.div>
          )}
        </motion.div>
        
        {/* Fade gradient at top */}
        <div className="absolute top-0 left-0 right-0 h-8 bg-gradient-to-b from-[#111827] to-transparent pointer-events-none z-10" />
      </div>
      
      {/* Input Area */}
      <div className="mt-3 pt-3 border-t border-gray-800">
        <div className="bg-gray-800 rounded-lg px-3 py-2 flex items-center gap-2">
          <span className="text-xs text-gray-500 flex-1">Type your response...</span>
          <div className="w-6 h-6 rounded bg-[#7C3AED] flex items-center justify-center">
            <ArrowRight className="w-3 h-3 text-white" />
          </div>
        </div>
      </div>
    </div>
  );
}

function EnterpriseSSO({ onClose }: { onClose: () => void }) {
  const { signIn, isLoaded } = useSignIn();
  const [email, setEmail] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState("");

  const handleSSOSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isLoaded || !signIn) return;

    setIsLoading(true);
    setError("");

    try {
      await signIn.authenticateWithRedirect({
        identifier: email,
        strategy: "enterprise_sso",
        redirectUrl: "/sso-callback",
        redirectUrlComplete: "/dashboard",
      });
    } catch (err: any) {
      setError(err.errors?.[0]?.message || "SSO sign-in failed. Please check your email domain.");
      setIsLoading(false);
    }
  };

  return (
    <form onSubmit={handleSSOSignIn} className="space-y-4">
      <div className="space-y-2">
        <Label htmlFor="sso-email">Work Email</Label>
        <Input
          id="sso-email"
          type="email"
          placeholder="you@company.com"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
          data-testid="input-sso-email"
        />
      </div>
      {error && (
        <p className="text-sm text-destructive" data-testid="text-sso-error">{error}</p>
      )}
      <Button 
        type="submit" 
        className="w-full" 
        disabled={isLoading || !email}
        data-testid="button-sso-signin"
      >
        {isLoading ? "Redirecting..." : "Sign in with SSO"}
      </Button>
      <p className="text-xs text-muted-foreground text-center">
        Enter your corporate email to be redirected to your company's login portal
      </p>
    </form>
  );
}

function LoginModal({ isOpen, onClose }: { isOpen: boolean; onClose: () => void }) {
  const [, setLocation] = useLocation();
  
  const guestLoginMutation = useMutation({
    mutationFn: async () => {
      console.log("[GuestLogin] Starting guest login...");
      const res = await apiRequest("POST", "/api/auth/guest-login", { track: "k12" });
      if (!res.ok) {
        console.log("[GuestLogin] Failed, status:", res.status);
        throw new Error("Failed to create guest session");
      }
      const data = await res.json();
      console.log("[GuestLogin] Success, received token:", !!data.sessionToken);
      return data;
    },
    onSuccess: (data) => {
      console.log("[GuestLogin] Storing session data...");
      try {
        localStorage.setItem("guestSession", JSON.stringify(data));
        localStorage.setItem("guestToken", data.sessionToken);
        console.log("[GuestLogin] Session stored, verifying:", !!localStorage.getItem("guestToken"));
      } catch (e) {
        console.error("[GuestLogin] localStorage error:", e);
      }
      onClose();
      setLocation("/dashboard");
    },
    onError: (error) => {
      console.error("[GuestLogin] Mutation error:", error);
    },
  });

  if (!isOpen) return null;

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4"
        onClick={onClose}
      >
        <motion.div
          initial={{ opacity: 0, scale: 0.95, y: 20 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.95, y: 20 }}
          transition={{ duration: 0.2 }}
          onClick={(e) => e.stopPropagation()}
        >
          <Card className="w-full max-w-md relative bg-[#111827] border-gray-800">
            <Button
              variant="ghost"
              size="icon"
              className="absolute right-2 top-2 z-10 text-gray-400"
              onClick={onClose}
              data-testid="button-close-login"
            >
              <X className="w-4 h-4" />
            </Button>
            <CardHeader className="text-center pb-2">
              <div className="flex items-center justify-center gap-2 mb-2">
                <div className="p-2 rounded-xl bg-[#7C3AED]/20">
                  <Target className="w-5 h-5 text-[#7C3AED]" />
                </div>
                <span className="text-xl font-bold text-white" style={{ fontFamily: "'Playfair Display', serif" }}>SartoriAI</span>
              </div>
              <CardTitle className="text-xl text-white" style={{ fontFamily: "'Playfair Display', serif" }}>Welcome Back</CardTitle>
              <CardDescription className="text-gray-400">
                Choose your sign-in method
              </CardDescription>
            </CardHeader>
            <CardContent>
              {CLERK_PUBLISHABLE_KEY ? (
                <Tabs defaultValue="standard" className="w-full">
                  <TabsList className="grid w-full grid-cols-2 mb-4">
                    <TabsTrigger value="standard" className="gap-2" data-testid="tab-standard-login">
                      <Mail className="w-4 h-4" />
                      Email
                    </TabsTrigger>
                    <TabsTrigger value="sso" className="gap-2" data-testid="tab-sso-login">
                      <Building className="w-4 h-4" />
                      Enterprise SSO
                    </TabsTrigger>
                  </TabsList>
                  <TabsContent value="standard">
                    <SignIn 
                      appearance={{
                        elements: {
                          rootBox: "w-full",
                          card: "shadow-none border-0 p-0",
                          headerTitle: "hidden",
                          headerSubtitle: "hidden",
                          socialButtonsBlockButton: "w-full",
                          formButtonPrimary: "w-full bg-primary hover:bg-primary/90",
                        }
                      }}
                      routing="hash"
                      afterSignInUrl="/dashboard"
                    />
                  </TabsContent>
                  <TabsContent value="sso">
                    <EnterpriseSSO onClose={onClose} />
                  </TabsContent>
                </Tabs>
              ) : (
                <div className="text-center py-4">
                  <p className="text-muted-foreground text-sm">
                    Authentication is not configured. Please set up Clerk credentials.
                  </p>
                </div>
              )}
              
              <div className="mt-6 pt-4 border-t border-gray-700">
                <p className="text-center text-sm text-gray-400 mb-3">
                  Just want to try it out?
                </p>
                <Button
                  variant="outline"
                  className="w-full gap-2"
                  onClick={() => guestLoginMutation.mutate()}
                  disabled={guestLoginMutation.isPending}
                  data-testid="button-guest-login"
                >
                  {guestLoginMutation.isPending ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <UserCircle className="h-4 w-4" />
                  )}
                  Continue as Guest
                </Button>
                <p className="text-xs text-gray-500 text-center mt-2">
                  No account needed - explore the platform instantly
                </p>
              </div>
            </CardContent>
          </Card>
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
}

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
  const [showLoginModal, setShowLoginModal] = useState(false);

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
      <div className="min-h-screen bg-[#F9FAFB] dark:bg-[#0B0E14] relative">
        
        <header className="bg-[#111827]/90 backdrop-blur-md sticky top-0 z-50 mx-4 mt-4 rounded-2xl border border-gray-800" data-testid="header">
          <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-xl bg-[#7C3AED]/20">
                <Target className="w-5 h-5 text-[#7C3AED]" />
              </div>
              <span className="text-xl font-bold text-white" style={{ fontFamily: "'Playfair Display', serif" }}>SartoriAI</span>
            </div>
            <Button variant="outline" onClick={() => setShowLoginModal(true)} data-testid="button-login">
              Log In
            </Button>
          </div>
        </header>

        <main className="relative z-10">
          {/* Hero Section - Split Layout */}
          <section className="relative bg-[#F9FAFB] dark:bg-[#0B0E14] overflow-hidden py-20 px-6 sm:px-12">
            <div className="max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-2 gap-12 items-center">
              
              {/* Left Column: Copy & CTA */}
              <div className="z-10">
                <motion.h1 
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="text-5xl lg:text-6xl font-bold text-[#1F2937] dark:text-white leading-tight"
                  style={{ fontFamily: "'Playfair Display', serif" }}
                >
                  Level Up Your Sales Team with <span className="text-[#7C3AED]">AI Powered</span> Coaching
                </motion.h1>
                <p className="mt-6 text-lg text-gray-600 dark:text-gray-400 max-w-lg">
                  Our white-label platform transforms proprietary knowledge into interactive, 
                  scalable learning experiences for SMEs and Fortune 500s.
                </p>
                <div className="mt-10 flex flex-wrap gap-4">
                  <Button 
                    size="lg"
                    onClick={handleStartQuiz}
                    className="bg-[#7C3AED] text-white"
                    data-testid="button-start-diagnostic"
                  >
                    Request a Demo
                    <ArrowRight className="w-5 h-5 ml-2" />
                  </Button>
                  <Button 
                    variant="outline"
                    size="lg"
                    onClick={() => setShowLoginModal(true)}
                    data-testid="button-watch-demo"
                  >
                    Learn More
                  </Button>
                </div>
              </div>

              {/* Right Column: Full Screen Dashboard */}
              <motion.div 
                initial={{ opacity: 0, x: 50 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ duration: 0.8, ease: "easeOut" }}
                className="relative group"
                whileHover={{ scale: 1.02, rotateY: -2, rotateX: 2 }}
                style={{ transformStyle: 'preserve-3d', perspective: 1000 }}
              >
                {/* Full Screen Computer Display */}
                <motion.div 
                  className="bg-[#111827] rounded-2xl border border-gray-800 shadow-2xl overflow-hidden transition-shadow duration-300 group-hover:shadow-[0_25px_50px_-12px_rgba(124,58,237,0.25)]" 
                  data-testid="hero-screen"
                >
                  {/* Screen Header - Browser Style */}
                  <div className="flex items-center gap-2 bg-gray-900 px-4 py-3 border-b border-gray-800" data-testid="screen-header">
                    <div className="flex gap-1.5" data-testid="traffic-lights">
                      <div className="w-3 h-3 rounded-full bg-red-500" />
                      <div className="w-3 h-3 rounded-full bg-yellow-500" />
                      <div className="w-3 h-3 rounded-full bg-green-500" />
                    </div>
                    <div className="flex-1 flex justify-center">
                      <div className="bg-gray-800 rounded-md px-4 py-1 text-xs text-gray-400">sartori.ai/roleplay</div>
                    </div>
                  </div>
                  
                  {/* Screen Content - Two Column Layout */}
                  <div className="grid grid-cols-2 gap-0 min-h-[360px]">
                    {/* Left: Chat Conversation with MEDDPIC Progress */}
                    <DynamicChatPanel />
                    
                    {/* Right: Spider Diagram with Legend */}
                    <div className="p-4 flex flex-col" data-testid="metrics-panel">
                      <div className="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-3">Your MEDDPIC Progress</div>
                      
                      {/* Spider Diagram - 7 point heptagon for MEDDPIC */}
                      <div className="flex-1 flex items-center justify-center" data-testid="spider-diagram">
                        <svg viewBox="0 0 140 130" className="w-full max-w-[200px]">
                          {/* Grid lines - heptagon */}
                          <polygon points="70,15 105,32 114,70 89,101 51,101 26,70 35,32" fill="none" stroke="#374151" strokeWidth="0.5" />
                          <polygon points="70,35 92,46 98,70 82,90 58,90 42,70 48,46" fill="none" stroke="#374151" strokeWidth="0.5" />
                          <polygon points="70,50 80,55 83,68 76,78 64,78 57,68 60,55" fill="none" stroke="#374151" strokeWidth="0.5" />
                          {/* Axis lines from center to each vertex */}
                          <line x1="70" y1="60" x2="70" y2="15" stroke="#374151" strokeWidth="0.5" />
                          <line x1="70" y1="60" x2="105" y2="32" stroke="#374151" strokeWidth="0.5" />
                          <line x1="70" y1="60" x2="114" y2="70" stroke="#374151" strokeWidth="0.5" />
                          <line x1="70" y1="60" x2="89" y2="101" stroke="#374151" strokeWidth="0.5" />
                          <line x1="70" y1="60" x2="51" y2="101" stroke="#374151" strokeWidth="0.5" />
                          <line x1="70" y1="60" x2="26" y2="70" stroke="#374151" strokeWidth="0.5" />
                          <line x1="70" y1="60" x2="35" y2="32" stroke="#374151" strokeWidth="0.5" />
                          {/* Data polygon - uneven skill levels */}
                          <motion.polygon
                            initial={{ opacity: 0, scale: 0.5 }}
                            animate={{ opacity: 1, scale: 1 }}
                            transition={{ duration: 0.8 }}
                            style={{ transformOrigin: '70px 60px' }}
                            points="70,18 88,46 85,64 85,93 65,70 41,66 46,40"
                            fill="rgba(124, 58, 237, 0.3)"
                            stroke="#7C3AED"
                            strokeWidth="1.5"
                          />
                          {/* Data points - varying skill strengths */}
                          {[[70,18], [88,46], [85,64], [85,93], [65,70], [41,66], [46,40]].map(([cx, cy], i) => (
                            <motion.circle
                              key={i}
                              initial={{ scale: 0 }}
                              animate={{ scale: 1 }}
                              transition={{ duration: 0.3, delay: 0.8 + i * 0.1 }}
                              cx={cx}
                              cy={cy}
                              r="3"
                              fill="#7C3AED"
                            />
                          ))}
                          {/* Labels - MEDDPIC */}
                          <text x="70" y="10" textAnchor="middle" className="fill-gray-400 text-[8px]">M</text>
                          <text x="110" y="32" textAnchor="start" className="fill-gray-400 text-[8px]">E</text>
                          <text x="119" y="72" textAnchor="start" className="fill-gray-400 text-[8px]">D</text>
                          <text x="92" y="110" textAnchor="middle" className="fill-gray-400 text-[8px]">D</text>
                          <text x="48" y="110" textAnchor="middle" className="fill-gray-400 text-[8px]">P</text>
                          <text x="21" y="72" textAnchor="end" className="fill-gray-400 text-[8px]">I</text>
                          <text x="30" y="32" textAnchor="end" className="fill-gray-400 text-[8px]">C</text>
                        </svg>
                      </div>
                      
                      {/* Legend */}
                      <div className="mt-4 space-y-2" data-testid="spider-legend">
                        <div className="text-[10px] font-semibold text-gray-500 uppercase tracking-wider mb-2">Legend</div>
                        <div className="grid grid-cols-2 gap-x-3 gap-y-1.5 text-[10px]">
                          <div className="flex items-center gap-2">
                            <div className="w-2 h-2 rounded-full bg-[#7C3AED]" />
                            <span className="text-gray-400">M - Metrics</span>
                          </div>
                          <div className="flex items-center gap-2">
                            <div className="w-2 h-2 rounded-full bg-[#7C3AED]" />
                            <span className="text-gray-400">E - Economic Buyer</span>
                          </div>
                          <div className="flex items-center gap-2">
                            <div className="w-2 h-2 rounded-full bg-[#7C3AED]" />
                            <span className="text-gray-400">D - Decision Criteria</span>
                          </div>
                          <div className="flex items-center gap-2">
                            <div className="w-2 h-2 rounded-full bg-[#7C3AED]" />
                            <span className="text-gray-400">D - Decision Process</span>
                          </div>
                          <div className="flex items-center gap-2">
                            <div className="w-2 h-2 rounded-full bg-[#7C3AED]" />
                            <span className="text-gray-400">P - Paper Process</span>
                          </div>
                          <div className="flex items-center gap-2">
                            <div className="w-2 h-2 rounded-full bg-[#7C3AED]" />
                            <span className="text-gray-400">I - Identify Pain</span>
                          </div>
                          <div className="flex items-center gap-2">
                            <div className="w-2 h-2 rounded-full bg-[#7C3AED]" />
                            <span className="text-gray-400">C - Champion</span>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                </motion.div>
                
                {/* Subtle Shadow */}
                <div className="absolute -bottom-6 left-4 right-4 h-12 bg-black/30 blur-2xl -z-10 rounded-full" />
              </motion.div>

            </div>
          </section>

          {/* Bento Grid Section */}
          <section className="py-16 px-6 bg-[#F9FAFB] dark:bg-[#0B0E14]" data-testid="section-bento">
            <div className="max-w-6xl mx-auto">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {/* Product Showcase - Laptop */}
                <motion.div
                  initial={{ opacity: 0, y: 30 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.5, delay: 0.1 }}
                  className="bg-[#111827] rounded-2xl border border-gray-800 p-6 overflow-hidden"
                  data-testid="card-dashboard"
                >
                  <div className="flex flex-col h-full">
                    <div className="text-xs font-semibold text-[#7C3AED] uppercase tracking-wider mb-3">DASHBOARD</div>
                    <h3 className="text-xl font-bold text-white mb-3" style={{ fontFamily: "'Playfair Display', serif" }}>Full Performance Analytics</h3>
                    <p className="text-gray-400 text-sm mb-4">
                      Track progress, review lessons, and analyze your MEDDIC/MEDDPIC performance in real-time.
                    </p>
                    <div className="rounded-xl overflow-hidden mt-auto aspect-square bg-gray-900/50 border border-gray-800">
                      <img 
                        src={laptopMockup} 
                        alt="SartoriAI dashboard on laptop" 
                        className="w-full h-full object-contain"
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
                  className="bg-[#111827] rounded-2xl border border-gray-800 p-6 overflow-hidden"
                  data-testid="card-mobile"
                >
                  <div className="flex flex-col h-full">
                    <div className="text-xs font-semibold text-[#7C3AED] uppercase tracking-wider mb-3">MOBILE</div>
                    <h3 className="text-xl font-bold text-white mb-3" style={{ fontFamily: "'Playfair Display', serif" }}>Practice On-the-Go</h3>
                    <p className="text-gray-400 text-sm mb-4">
                      AI roleplay sessions that fit in your pocket.
                    </p>
                    <div className="rounded-xl overflow-hidden mt-auto aspect-square bg-gray-900/50 border border-gray-800 flex items-center justify-center">
                      <img 
                        src={iphoneMockup} 
                        alt="SartoriAI roleplay on iPhone" 
                        className="w-full h-full object-contain"
                        data-testid="img-iphone-mockup"
                      />
                    </div>
                  </div>
                </motion.div>
              </div>

              {/* Feature Cards - Equal size grid */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mt-12">
                {[
                  { icon: Target, title: "Your Qualification Gaps", description: "Identify which MEDDIC or MEDDPIC areas need the most improvement" },
                  { icon: Users, title: "Your Ideal Track", description: "K-12 or Enterprise? Find out which market fits your sales style" },
                  { icon: TrendingUp, title: "Personalized Plan", description: "Get actionable recommendations to close more deals" },
                ].map((feature, i) => (
                  <motion.div
                    key={i}
                    data-testid={`card-feature-${i}`}
                    initial={{ opacity: 0, y: 30 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.5, delay: 0.3 + i * 0.1 }}
                    className="bg-[#111827] rounded-2xl border border-gray-800 p-6"
                  >
                    <div className="p-3 rounded-xl bg-[#7C3AED]/20 w-fit mb-4">
                      <feature.icon className="w-6 h-6 text-[#7C3AED]" />
                    </div>
                    <h3 className="text-lg font-bold text-white mb-2" style={{ fontFamily: "'Playfair Display', serif" }}>{feature.title}</h3>
                    <p className="text-gray-400 text-sm">{feature.description}</p>
                  </motion.div>
                ))}
              </div>
            </div>
          </section>

          {/* Our Mission Section - Bento Style */}
          <section className="py-16 px-6 bg-[#F9FAFB] dark:bg-[#0B0E14]" data-testid="section-mission">
            <div className="max-w-6xl mx-auto">
              <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.5 }}
                className="text-center mb-12"
              >
                <p className="text-xs font-semibold text-[#7C3AED] uppercase tracking-wider mb-4">WHY WE EXIST</p>
                <h2 className="text-3xl md:text-4xl font-bold text-[#1F2937] dark:text-white mb-4" style={{ fontFamily: "'Playfair Display', serif" }}>
                  Our Mission
                </h2>
                <p className="text-lg text-gray-600 dark:text-gray-400 max-w-2xl mx-auto">
                  We believe every sales professional deserves world-class training.
                </p>
              </motion.div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                {/* What We Do */}
                <motion.div
                  initial={{ opacity: 0, y: 30 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.1 }}
                  className="bg-[#7C3AED] rounded-2xl p-6"
                  data-testid="card-mission-1"
                >
                  <div className="p-3 rounded-xl bg-white/20 w-fit mb-5">
                    <Rocket className="w-6 h-6 text-white" />
                  </div>
                  <h3 className="text-lg font-bold text-white mb-3" style={{ fontFamily: "'Playfair Display', serif" }}>What We Do</h3>
                  <p className="text-white/80 text-sm leading-relaxed">
                    We build AI-powered sales training that transforms how EdTech teams master complex B2B selling through realistic roleplay simulations.
                  </p>
                </motion.div>

                {/* The Company We're Building */}
                <motion.div
                  initial={{ opacity: 0, y: 30 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.2 }}
                  className="bg-[#7C3AED] rounded-2xl p-6"
                  data-testid="card-mission-2"
                >
                  <div className="p-3 rounded-xl bg-white/20 w-fit mb-5">
                    <Building2 className="w-6 h-6 text-white" />
                  </div>
                  <h3 className="text-lg font-bold text-white mb-3" style={{ fontFamily: "'Playfair Display', serif" }}>The Company We're Building</h3>
                  <p className="text-white/80 text-sm leading-relaxed">
                    The definitive sales training platform for education technology where AI meets proven methodology.
                  </p>
                </motion.div>

                {/* What We're Obsessed With */}
                <motion.div
                  initial={{ opacity: 0, y: 30 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.3 }}
                  className="bg-[#7C3AED] rounded-2xl p-6"
                  data-testid="card-mission-3"
                >
                  <div className="p-3 rounded-xl bg-white/20 w-fit mb-5">
                    <Heart className="w-6 h-6 text-white" />
                  </div>
                  <h3 className="text-lg font-bold text-white mb-3" style={{ fontFamily: "'Playfair Display', serif" }}>What We're Obsessed With</h3>
                  <p className="text-white/80 text-sm leading-relaxed">
                    Authentic practice that transfers to real conversations. Measurable skill development, not just completion rates.
                  </p>
                </motion.div>
              </div>
            </div>
          </section>

          {/* CTA Section */}
          <section className="py-20 px-6 bg-[#F9FAFB] dark:bg-[#0B0E14]" data-testid="section-cta">
            <div className="max-w-3xl mx-auto">
              <motion.div
                initial={{ opacity: 0, y: 30 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.5 }}
                className="bg-[#111827] rounded-2xl border border-gray-800 p-10 text-center"
              >
                <h2 className="text-2xl md:text-3xl font-bold text-white mb-6" style={{ fontFamily: "'Playfair Display', serif" }}>
                  Ready to Level Up Your Sales Game?
                </h2>
                <p className="text-lg text-gray-400 mb-8">
                  Join thousands of EdTech sales professionals who've improved their close rates with MEDDIC and MEDDPIC mastery.
                </p>
                <div className="flex justify-center">
                  <Button
                    size="lg"
                    onClick={handleStartQuiz}
                    className="bg-[#7C3AED] text-white"
                    data-testid="button-start-diagnostic-2"
                  >
                    Take the Free Diagnostic
                    <ArrowRight className="w-5 h-5 ml-2" />
                  </Button>
                </div>
              </motion.div>
            </div>
          </section>
        </main>

        <footer className="bg-[#111827] mx-4 mb-4 rounded-2xl border border-gray-800 py-6 px-6" data-testid="footer">
          <div className="max-w-6xl mx-auto text-center text-sm text-gray-400">
            SartoriAI - AI-Powered Sales Training Platform
          </div>
        </footer>

        <LoginModal isOpen={showLoginModal} onClose={() => setShowLoginModal(false)} />
      </div>
    );
  }

  if (step === "quiz") {
    return (
      <div className="min-h-screen bg-[#F9FAFB] dark:bg-[#0B0E14] flex items-center justify-center p-4">
        <Card className="w-full max-w-2xl bg-[#111827] border-gray-800">
          <CardHeader className="space-y-4">
            <div className="flex items-center justify-between">
              <CardTitle className="text-xl text-white" style={{ fontFamily: "'Playfair Display', serif" }}>Sales IQ Diagnostic</CardTitle>
              <span className="text-sm text-gray-400">
                {currentQuestion + 1} of {quizQuestions.length}
              </span>
            </div>
            <Progress value={progress} className="h-2 bg-gray-800" />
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
                <h3 className="text-lg font-medium text-white" data-testid={`text-question-${currentQ.id}`}>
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
                          ? "border-[#7C3AED] bg-[#7C3AED]/10"
                          : "border-gray-700 hover:border-gray-600"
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
                        className="flex-1 cursor-pointer text-base text-gray-300"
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
      <div className="min-h-screen bg-[#F9FAFB] dark:bg-[#0B0E14] flex items-center justify-center p-4">
        <Card className="w-full max-w-md bg-[#111827] border-gray-800">
          <CardHeader className="text-center">
            <div className="inline-flex p-4 rounded-full bg-[#7C3AED]/20 mx-auto mb-4">
              <CheckCircle2 className="w-8 h-8 text-[#7C3AED]" />
            </div>
            <CardTitle className="text-2xl text-white" style={{ fontFamily: "'Playfair Display', serif" }}>Almost There!</CardTitle>
            <CardDescription className="text-base text-gray-400">
              Enter your details to unlock your personalized sales coaching report.
            </CardDescription>
          </CardHeader>
          <form onSubmit={handleSubmitLead}>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="email" className="text-gray-300">Work Email</Label>
                <Input
                  id="email"
                  type="email"
                  placeholder="you@company.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  className="h-12 bg-gray-900/50 border-gray-700 text-white placeholder:text-gray-500"
                  data-testid="input-email"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="company-size" className="text-gray-300">Company Size</Label>
                <Select value={companySize} onValueChange={setCompanySize} required>
                  <SelectTrigger className="h-12 bg-gray-900/50 border-gray-700 text-white" data-testid="select-company-size">
                    <SelectValue placeholder="Select company size" />
                  </SelectTrigger>
                  <SelectContent className="bg-[#111827] border-gray-700">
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
                className="w-full bg-[#7C3AED] text-white"
                disabled={!email || !companySize}
                data-testid="button-unlock-results"
              >
                Unlock My Results
                <Sparkles className="w-4 h-4 ml-2" />
              </Button>
            </CardFooter>
          </form>
          <p className="text-xs text-gray-500 text-center pb-6 px-6">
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
      <div className="min-h-screen bg-[#F9FAFB] dark:bg-[#0B0E14] p-4 py-12">
        <div className="max-w-3xl mx-auto space-y-8">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="text-center"
          >
            <h1 className="text-3xl md:text-4xl font-bold text-[#1F2937] dark:text-white mb-2" style={{ fontFamily: "'Playfair Display', serif" }}>Your Sales IQ Results</h1>
            <p className="text-gray-600 dark:text-gray-400">Here's what we discovered about your {results.recommendedTrack === "k12" ? "MEDDIC" : "MEDDPIC"} readiness</p>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.1 }}
          >
            <Card className="bg-[#111827] border-gray-800">
              <CardHeader className="text-center pb-0">
                <CardTitle className="text-6xl font-bold text-[#7C3AED]">{overallScore}%</CardTitle>
                <CardDescription className="text-lg text-gray-400">Overall {results.recommendedTrack === "k12" ? "MEDDIC" : "MEDDPIC"} Readiness</CardDescription>
              </CardHeader>
              <CardContent className="pt-6">
                <div className="h-72">
                  <ResponsiveContainer width="100%" height="100%">
                    <RadarChart data={radarData} margin={{ top: 20, right: 40, bottom: 20, left: 40 }}>
                      <PolarGrid stroke="#374151" strokeDasharray="3 3" />
                      <PolarAngleAxis
                        dataKey="skill"
                        tick={{ fill: "#fff", fontSize: 12 }}
                      />
                      <PolarRadiusAxis
                        angle={30}
                        domain={[0, 100]}
                        tick={{ fill: "#9CA3AF", fontSize: 10 }}
                      />
                      <Radar
                        name="Score"
                        dataKey="value"
                        stroke="#7C3AED"
                        fill="#7C3AED"
                        fillOpacity={0.3}
                        strokeWidth={2}
                      />
                    </RadarChart>
                  </ResponsiveContainer>
                </div>

                <div className="grid grid-cols-3 gap-4 mt-6">
                  {radarData.map((item) => (
                    <div key={item.skill} className="text-center p-4 rounded-xl bg-gray-900/50 border border-gray-800">
                      <p className="text-2xl font-semibold text-white">{item.value}%</p>
                      <p className="text-sm text-gray-400">{item.skill}</p>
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
            <Card className="bg-[#111827] border-gray-800 overflow-hidden">
              <div className="p-6 bg-[#7C3AED]/10">
                <div className="flex items-center gap-4">
                  <div className="p-4 rounded-2xl bg-[#7C3AED]/20">
                    {results.recommendedTrack === "k12" ? (
                      <GraduationCap className="w-8 h-8 text-[#7C3AED]" />
                    ) : (
                      <Building2 className="w-8 h-8 text-[#7C3AED]" />
                    )}
                  </div>
                  <div>
                    <p className="text-sm font-medium text-gray-400 uppercase tracking-wider">Recommended Track</p>
                    <h3 className="text-2xl font-semibold text-white" style={{ fontFamily: "'Playfair Display', serif" }}>
                      {results.recommendedTrack === "k12" ? "K-12 EdTech" : "Enterprise B2B"}
                    </h3>
                  </div>
                </div>
              </div>
              <CardContent className="p-6">
                <p className="text-gray-400">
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
            <h2 className="text-2xl font-bold text-[#1F2937] dark:text-white" style={{ fontFamily: "'Playfair Display', serif" }}>Ready to Master {results.recommendedTrack === "k12" ? "MEDDIC" : "MEDDPIC"}?</h2>
            <p className="text-gray-600 dark:text-gray-400 max-w-lg mx-auto">
              Practice with AI-powered role-play scenarios tailored to your recommended track.
            </p>
            <Button
              size="lg"
              onClick={() => setLocation("/dashboard")}
              className="bg-[#7C3AED] text-white"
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
