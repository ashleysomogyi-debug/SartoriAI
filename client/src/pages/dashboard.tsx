import { useState, useMemo } from "react";
import { useRoleplays, useCreateRoleplay } from "@/hooks/use-roleplays";
import Layout from "@/components/layout";
import { Button } from "@/components/ui/button";
import { Plus, MessageSquare, Trophy, Calendar, ArrowRight, Loader2, User, Sparkles, ClipboardCheck, BarChart3, ArrowLeft, Building2, GraduationCap, Target, Lightbulb, BookOpen } from "lucide-react";
import { useLocation, Link } from "wouter";
import { format } from "date-fns";
import { motion } from "framer-motion";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Card, CardContent } from "@/components/ui/card";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Radar, RadarChart, PolarGrid, PolarAngleAxis, PolarRadiusAxis, ResponsiveContainer } from "recharts";
import { useQuery } from "@tanstack/react-query";
import type { User as UserType, ReviewProgress } from "@shared/schema";
import { getStaticAvatarForPersona, inferGenderFromName, GENDER_AVATARS, PERSONA_PROFILES } from "@/lib/avatar-utils";

interface MyOrganization {
  id: number;
  name: string;
  slug: string | null;
  logoUrl: string | null;
  brandColor: string | null;
  defaultTrack: string | null;
  hasCustomContent?: boolean;
}

type MarketKey = "k12" | "enterprise";

const marketData = {
  k12: {
    label: "K-12 EdTech (District)",
    description: "Focus on Board approvals, Grants, and Teacher Adoption.",
    icon: GraduationCap,
    personas: [
      { id: 'economic_buyer', name: "Alessandro Flores", title: 'CFO / Assistant Superintendent of Finance', difficulty: 'Hard', description: 'Economic Buyer - Obsessed with ROI', avatar: GENDER_AVATARS.male, gender: 'male' as const },
      { id: 'champion_maya', name: 'Dr. Maya Patel', title: 'Director of Innovation / Digital Learning', difficulty: 'Easy', description: 'Champion - Your internal ally', avatar: GENDER_AVATARS.female, gender: 'female' as const },
      { id: 'tech_gatekeeper_greg', name: 'Greg Simmons', title: 'Chief Information Officer (CIO)', difficulty: 'Medium', description: 'Tech Gatekeeper - Cold, technical', avatar: GENDER_AVATARS.male, gender: 'male' as const },
      { id: 'compliance_blocker', name: 'Linda Wu', title: 'Data Privacy & Security Officer', difficulty: 'Hard', description: 'Compliance Blocker - The Risk Manager', avatar: GENDER_AVATARS.female, gender: 'female' as const },
      { id: 'influencer_karen', name: 'Karen Whitmore', title: 'Professional Development (PD) Coordinator', difficulty: 'Medium', description: 'Influencer - The Skeptical Trainer', avatar: GENDER_AVATARS.female, gender: 'female' as const },
    ]
  },
  enterprise: {
    label: "Enterprise EdTech (B2B SaaS)",
    description: "Focus on ROI, HR Tech stacks, and Procurement cycles.",
    icon: Building2,
    personas: [
      { id: 'enterprise_procurement', name: 'Heidi Brockmeyer', title: 'Head of Procurement', difficulty: 'Easy', description: 'Initial Contact - Uncertain seeker needing guidance', avatar: GENDER_AVATARS.female, gender: 'female' as const },
      { id: 'enterprise_economic_buyer', name: "Richard 'Rick' Morrison", title: 'Chief Financial Officer (CFO)', difficulty: 'Hard', description: 'Economic Buyer - ROI obsessed', avatar: GENDER_AVATARS.male, gender: 'male' as const },
      { id: 'enterprise_champion', name: 'Sarah Chen', title: 'VP of Learning & Development', difficulty: 'Easy', description: 'Champion - Ambitious L&D innovator', avatar: GENDER_AVATARS.female, gender: 'female' as const },
      { id: 'enterprise_cio', name: 'David Park', title: 'Chief Information Officer (CIO)', difficulty: 'Hard', description: 'Tech Gatekeeper - Integration architect', avatar: GENDER_AVATARS.male, gender: 'male' as const },
      { id: 'enterprise_compliance', name: 'Valeria Cruz', title: 'Chief Privacy Officer', difficulty: 'Medium', description: 'Compliance - Risk eliminator', avatar: GENDER_AVATARS.female, gender: 'female' as const },
      { id: 'enterprise_influencer', name: 'Marcus Thompson', title: 'Director of Talent Development', difficulty: 'Medium', description: 'Influencer - Skeptical practitioner', avatar: GENDER_AVATARS.male, gender: 'male' as const },
    ]
  }
};

const difficultyColor = (difficulty: string) => {
  switch (difficulty) {
    case 'Easy': return 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400';
    case 'Medium': return 'bg-yellow-100 text-yellow-700 dark:bg-yellow-900/30 dark:text-yellow-400';
    case 'Hard': return 'bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400';
    default: return 'bg-slate-100 text-slate-700';
  }
};

const weeklyMeddicTips = [
  {
    letter: 'M',
    title: 'Metrics',
    tip: 'Always quantify impact. Ask: "What would a 10% improvement mean for your bottom line?" Numbers build urgency and justify budget.',
    color: 'bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400'
  },
  {
    letter: 'E',
    title: 'Economic Buyer',
    tip: 'Find out who controls the budget early. Ask: "Who signs off on investments like this?" Selling to non-buyers wastes months.',
    color: 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400'
  },
  {
    letter: 'D',
    title: 'Decision Criteria',
    tip: 'Uncover what matters most. Ask: "What would make this a must-have vs. a nice-to-have?" Shape their criteria around your strengths.',
    color: 'bg-purple-100 text-purple-700 dark:bg-purple-900/30 dark:text-purple-400'
  },
  {
    letter: 'D',
    title: 'Decision Process',
    tip: 'Map every step to close. Ask: "Walk me through how you\'ve bought similar solutions before." No surprises means faster deals.',
    color: 'bg-indigo-100 text-indigo-700 dark:bg-indigo-900/30 dark:text-indigo-400'
  },
  {
    letter: 'I',
    title: 'Identify Pain',
    tip: 'Dig three levels deep. When they mention a problem, ask "Why is that a challenge?" three times to find the real pain that drives action.',
    color: 'bg-orange-100 text-orange-700 dark:bg-orange-900/30 dark:text-orange-400'
  },
  {
    letter: 'C',
    title: 'Champion',
    tip: 'Arm your champion. Ask: "What would you need to confidently present this to your leadership?" Give them the ammunition to sell internally.',
    color: 'bg-pink-100 text-pink-700 dark:bg-pink-900/30 dark:text-pink-400'
  },
];

// Industry-specific tips for organizational design consulting
const orgDesignTips = [
  {
    letter: 'S',
    title: 'Structure',
    tip: 'Always start with strategy. Ask: "How does your current structure support your 3-year strategic goals?" Misalignment reveals immediate redesign opportunities.',
    color: 'bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400'
  },
  {
    letter: 'A',
    title: 'Alignment',
    tip: 'Map decision rights clearly. Ask: "Who has authority to make this decision today, and is that working?" Unclear authority is the #1 source of org friction.',
    color: 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400'
  },
  {
    letter: 'C',
    title: 'Capabilities',
    tip: 'Audit skills gaps early. Ask: "What capabilities will you need 18 months from now that you don\'t have today?" Future-proofing drives urgency.',
    color: 'bg-purple-100 text-purple-700 dark:bg-purple-900/30 dark:text-purple-400'
  },
  {
    letter: 'P',
    title: 'Process',
    tip: 'Follow the friction. Ask: "Which cross-functional handoffs cause the most delays?" Process bottlenecks reveal structural design flaws.',
    color: 'bg-indigo-100 text-indigo-700 dark:bg-indigo-900/30 dark:text-indigo-400'
  },
  {
    letter: 'G',
    title: 'Governance',
    tip: 'Clarify escalation paths. Ask: "When a decision stalls, what happens next?" Effective governance prevents transformation paralysis.',
    color: 'bg-orange-100 text-orange-700 dark:bg-orange-900/30 dark:text-orange-400'
  },
  {
    letter: 'M',
    title: 'Metrics',
    tip: 'Define success upfront. Ask: "How will you measure whether this redesign worked in 12 months?" Quantifiable outcomes justify investment.',
    color: 'bg-pink-100 text-pink-700 dark:bg-pink-900/30 dark:text-pink-400'
  },
];

const getWeeklyTip = (vertical?: string | null) => {
  const now = new Date();
  const startOfYear = new Date(now.getFullYear(), 0, 1);
  const weekNumber = Math.ceil(((now.getTime() - startOfYear.getTime()) / 86400000 + startOfYear.getDay() + 1) / 7);
  
  // Use industry-specific tips for organizational design
  if (vertical?.toLowerCase().includes('organizational design')) {
    return orgDesignTips[weekNumber % orgDesignTips.length];
  }
  
  return weeklyMeddicTips[weekNumber % weeklyMeddicTips.length];
};

interface UserRoles {
  roles: string[];
  isOrgAdmin: boolean;
  isLearner: boolean;
}

interface OrgAnalytics {
  totalUsers: number;
  totalRoleplays: number;
  averageScore: number;
  completedRoleplays: number;
}

interface BlueprintPersona {
  name?: string;
  title: string;
  archetype?: string;
  description: string;
  painPoints: string[];
  motivations: string;
  objections: string[];
  imageUrl?: string;
}

interface Blueprint {
  id: number;
  name: string;
  courseTitle?: string;
  lessonTitle?: string;
  vertical?: string | null;
  extractedData: {
    buyerPersonas?: BlueprintPersona[];
    scenarioContext?: string;
    discoveryMastery?: string[];
    discoveryQuestions?: { question: string }[] | string[];
  } | null;
}

export default function Dashboard() {
  const { data: roleplays, isLoading } = useRoleplays();
  const { data: users } = useQuery<UserType[]>({ queryKey: ["/api/users"] });
  const { data: reviewProgress } = useQuery<ReviewProgress>({ queryKey: ["/api/review-progress"] });
  const { data: myOrg } = useQuery<MyOrganization | null>({ queryKey: ["/api/my-organization"] });
  const { data: myRoles } = useQuery<UserRoles>({ 
    queryKey: ["/api/my-roles"],
    staleTime: 60000,
  });
  
  // Fetch org analytics for org admins
  const { data: orgAnalytics, isLoading: isLoadingOrgAnalytics } = useQuery<OrgAnalytics>({
    queryKey: ["/api/org-analytics"],
    queryFn: async () => {
      const res = await fetch("/api/org-analytics", { credentials: "include" });
      if (!res.ok) return null;
      return res.json();
    },
    enabled: myRoles?.isOrgAdmin === true,
    staleTime: 60000,
  });
  
  // Fetch blueprints for custom content organizations
  const { data: blueprints } = useQuery<Blueprint[]>({
    queryKey: ["/api/my-blueprints"],
    enabled: !!myOrg?.hasCustomContent,
  });
  
  const createMutation = useCreateRoleplay();
  const [, setLocation] = useLocation();
  const [selectorOpen, setSelectorOpen] = useState(false);
  const [selectedMarket, setSelectedMarket] = useState<MarketKey | null>(null);
  const [selectedBlueprintId, setSelectedBlueprintId] = useState<number | null>(null);
  const [selectedCustomPersona, setSelectedCustomPersona] = useState<BlueprintPersona | null>(null);
  
  // Use organization's brand color or default
  const brandColor = myOrg?.brandColor || "#4900E7";

  const handleCreate = async (persona: string, market: MarketKey) => {
    try {
      const track = market === "enterprise" ? "enterprise" : "k12";
      const newRoleplay = await createMutation.mutateAsync({
        title: `Session with ${persona}`,
        persona,
        track
      });
      setSelectorOpen(false);
      setSelectedMarket(null);
      setLocation(`/roleplay/${newRoleplay.id}`);
    } catch (e) {
      console.error(e);
    }
  };

  const handleRandomCreate = async () => {
    const markets: MarketKey[] = ["k12", "enterprise"];
    const randomMarket = markets[Math.floor(Math.random() * markets.length)];
    const personas = marketData[randomMarket].personas;
    const randomPersona = personas[Math.floor(Math.random() * personas.length)];
    try {
      const newRoleplay = await createMutation.mutateAsync({
        title: `Session with ${randomPersona.name}`,
        persona: randomPersona.name,
        track: randomMarket
      });
      setLocation(`/roleplay/${newRoleplay.id}`);
    } catch (e) {
      console.error(e);
    }
  };

  const handleCustomPersonaPractice = async (blueprint: Blueprint, persona: BlueprintPersona) => {
    try {
      const discoveryQuestions = blueprint.extractedData?.discoveryMastery || 
        blueprint.extractedData?.discoveryQuestions?.map(dq => 
          typeof dq === 'string' ? dq : dq.question
        ) || [];
      
      const newRoleplay = await createMutation.mutateAsync({
        title: `Practice: ${persona.title}`,
        persona: persona.title,
        track: "custom",
        blueprintId: blueprint.id,
        scenarioContext: blueprint.extractedData?.scenarioContext || "",
        discoveryQuestions
      });
      setSelectorOpen(false);
      setSelectedBlueprintId(null);
      setSelectedCustomPersona(null);
      setLocation(`/roleplay/${newRoleplay.id}`);
    } catch (e) {
      console.error(e);
    }
  };

  // Get one persona per blueprint/lesson for custom content orgs
  const allCustomPersonas = useMemo(() => {
    if (!blueprints) return [];
    return blueprints
      .filter(bp => bp.extractedData?.buyerPersonas && bp.extractedData.buyerPersonas.length > 0)
      .map(bp => {
        const persona = bp.extractedData!.buyerPersonas![0];
        return {
          ...persona,
          blueprintId: bp.id,
          blueprintName: bp.name,
          lessonTitle: bp.lessonTitle || bp.name,
          blueprint: bp
        };
      });
  }, [blueprints]);

  // Calculate aggregated MEDDIC/MEDDPIC skills from diagnostic results and completed roleplay sessions
  const skillsData = useMemo(() => {
    // Get user's preferred track for display (MEDDIC vs MEDDPIC)
    const latestUser = users && users.length > 0 ? users[0] : null;
    const userTrack = latestUser?.preferredTrack || "k12";
    
    // Check if any enterprise roleplays exist - if so, show MEDDPIC to capture all data
    const hasEnterpriseRoleplays = roleplays?.some(rp => rp.track === "enterprise") || false;
    const isEnterprise = userTrack === "enterprise" || hasEnterpriseRoleplays;
    
    // K-12 uses MEDDIC, Enterprise uses MEDDPIC (with Paper Process)
    const skillLabels: Record<string, { full: string; short: string }> = isEnterprise ? {
      metrics: { full: 'Metrics', short: 'M' },
      economic_buyer: { full: 'Economic Buyer', short: 'EB' },
      decision_criteria: { full: 'Decision Criteria', short: 'DC' },
      decision_process: { full: 'Decision Process', short: 'DP' },
      paper_process: { full: 'Paper Process', short: 'PP' },
      identify_pain: { full: 'Identify Pain', short: 'IP' },
      champion: { full: 'Champion', short: 'C' },
    } : {
      metrics: { full: 'Metrics', short: 'M' },
      economic_buyer: { full: 'Economic Buyer', short: 'EB' },
      decision_criteria: { full: 'Decision Criteria', short: 'DC' },
      decision_process: { full: 'Decision Process', short: 'DP' },
      identify_pain: { full: 'Identify Pain', short: 'IP' },
      champion: { full: 'Champion', short: 'C' },
    };
    
    const diagnosticScores = latestUser?.diagnosticCategoryScores as Record<string, number> | null;
    
    // Calculate roleplay-based scores - include all possible keys for accurate aggregation
    const skillCounts: Record<string, { completed: number; total: number }> = {
      metrics: { completed: 0, total: 0 },
      economic_buyer: { completed: 0, total: 0 },
      decision_criteria: { completed: 0, total: 0 },
      decision_process: { completed: 0, total: 0 },
      paper_process: { completed: 0, total: 0 },
      identify_pain: { completed: 0, total: 0 },
      champion: { completed: 0, total: 0 },
    };

    if (roleplays && roleplays.length > 0) {
      roleplays.forEach((rp) => {
        const status = rp.meddicStatus as Record<string, boolean> | null;
        const rpTrack = rp.track || "k12";
        
        // Determine which keys to count based on this roleplay's track
        const keysToCount = rpTrack === "enterprise" 
          ? ['metrics', 'economic_buyer', 'decision_criteria', 'decision_process', 'paper_process', 'identify_pain', 'champion']
          : ['metrics', 'economic_buyer', 'decision_criteria', 'decision_process', 'identify_pain', 'champion'];
        
        if (status) {
          keysToCount.forEach((key) => {
            if (skillCounts[key]) {
              skillCounts[key].total += 1;
              if (status[key]) {
                skillCounts[key].completed += 1;
              }
            }
          });
        }
      });
    }

    // Combine diagnostic, roleplay, and lesson progress scores
    // Priority: Use weighted average of all available data sources
    return Object.entries(skillLabels).map(([key, labels]) => {
      const diagnosticScore = diagnosticScores ? (diagnosticScores[key] || 0) : 0;
      const roleplayData = skillCounts[key];
      const roleplayScore = roleplayData && roleplayData.total > 0 
        ? Math.round((roleplayData.completed / roleplayData.total) * 100) 
        : 0;
      
      // Get lesson progress score for this skill
      const lessonData = reviewProgress?.[key as keyof ReviewProgress];
      const lessonScore = lessonData && lessonData.total > 0
        ? Math.round((lessonData.correct / lessonData.total) * 100)
        : 0;
      
      // Calculate final score with weighted average from all sources
      // Weights: 40% conversations, 30% lessons, 30% diagnostic
      const hasRoleplayData = roleplayData && roleplayData.total > 0;
      const hasLessonData = lessonData && lessonData.total > 0;
      const hasDiagnosticData = !!diagnosticScores && diagnosticScores[key] !== undefined;
      
      let finalScore = 0;
      let totalWeight = 0;
      
      if (hasRoleplayData) {
        finalScore += roleplayScore * 0.4;
        totalWeight += 0.4;
      }
      if (hasLessonData) {
        finalScore += lessonScore * 0.3;
        totalWeight += 0.3;
      }
      if (hasDiagnosticData) {
        finalScore += diagnosticScore * 0.3;
        totalWeight += 0.3;
      }
      
      // Normalize by total weight to get final percentage
      if (totalWeight > 0) {
        finalScore = Math.round(finalScore / totalWeight);
      }
      
      return {
        skill: labels.full,
        skillShort: labels.short,
        value: finalScore,
        fullMark: 100,
      };
    });
  }, [roleplays, users, reviewProgress]);

  if (isLoading) {
    return (
      <Layout>
        <div className="h-[80vh] flex items-center justify-center">
          <Loader2 className="w-10 h-10 text-primary animate-spin" />
        </div>
      </Layout>
    );
  }

  const totalSessions = roleplays?.length || 0;
  const avgScore = totalSessions > 0 ? (roleplays?.reduce((acc, curr) => acc + (curr.score || 0), 0) || 0) / totalSessions : 0;
  const bestScore = totalSessions > 0 ? Math.max(...(roleplays?.map(r => r.score || 0) || [0])) : 0;

  return (
    <Layout>
      <div className="pt-20 px-6 pb-8 md:p-12 lg:p-16 space-y-16 max-w-5xl mx-auto">

        <div className="flex flex-col md:flex-row justify-between items-start md:items-end gap-8">
          <div className="space-y-4">
            <h1 className="text-4xl md:text-5xl font-semibold tracking-tight">
              Ready to practice?
            </h1>
            <p className="text-lg text-muted-foreground max-w-lg leading-relaxed">
              Master sales qualification frameworks through realistic AI role-plays.
            </p>
          </div>
          
          <div className="flex gap-3 flex-wrap">
            <Button 
              size="lg"
              onClick={() => setSelectorOpen(true)}
              className="px-8 py-7 text-lg rounded-2xl shadow-lg transition-all duration-300 hover:shadow-xl hover:scale-[1.02] text-white font-semibold"
              style={{ backgroundColor: brandColor }}
              data-testid="button-pick-persona"
            >
              <Sparkles className="w-6 h-6 mr-3" />
              Start Training
            </Button>
          </div>
        </div>

        {/* Org Admin Analytics Section - Only visible to org admins */}
        {myRoles?.isOrgAdmin && (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5 }}
          >
            <Card className="border-2 border-primary/20">
              <div className="p-6 space-y-4">
                <div className="flex items-center gap-2 mb-4">
                  <Badge variant="default" className="bg-primary text-xs">Admin</Badge>
                  <h2 className="text-lg font-semibold">Organization Overview</h2>
                </div>
                {isLoadingOrgAnalytics ? (
                  <div className="flex items-center justify-center py-8">
                    <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
                  </div>
                ) : orgAnalytics ? (
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                    <div className="bg-muted/50 rounded-lg p-4 text-center">
                      <div className="text-2xl font-bold" style={{ color: brandColor }}>
                        {orgAnalytics.totalUsers}
                      </div>
                      <div className="text-xs text-muted-foreground">Team Members</div>
                    </div>
                    <div className="bg-muted/50 rounded-lg p-4 text-center">
                      <div className="text-2xl font-bold" style={{ color: brandColor }}>
                        {orgAnalytics.totalRoleplays}
                      </div>
                      <div className="text-xs text-muted-foreground">Total Sessions</div>
                    </div>
                    <div className="bg-muted/50 rounded-lg p-4 text-center">
                      <div className="text-2xl font-bold" style={{ color: brandColor }}>
                        {orgAnalytics.completedRoleplays}
                      </div>
                      <div className="text-xs text-muted-foreground">Completed</div>
                    </div>
                    <div className="bg-muted/50 rounded-lg p-4 text-center">
                      <div className="text-2xl font-bold" style={{ color: brandColor }}>
                        {orgAnalytics.averageScore}%
                      </div>
                      <div className="text-xs text-muted-foreground">Avg Score</div>
                    </div>
                  </div>
                ) : (
                  <div className="text-center py-4 text-muted-foreground">
                    No analytics data available yet
                  </div>
                )}
              </div>
            </Card>
          </motion.div>
        )}

        <Dialog open={selectorOpen} onOpenChange={(open) => {
          setSelectorOpen(open);
          if (!open) setSelectedMarket(null);
        }}>
          <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle>
                {myOrg?.hasCustomContent 
                  ? "Start Training Session"
                  : myOrg?.defaultTrack === "custom"
                    ? "Custom Training"
                    : selectedMarket 
                      ? "Select Your Roleplay Partner" 
                      : "Choose Your Market"}
              </DialogTitle>
              <DialogDescription>
                {myOrg?.hasCustomContent
                  ? "Your organization has custom training content. Start a practice session to begin."
                  : myOrg?.defaultTrack === "custom"
                    ? "Your organization uses a custom sales methodology."
                    : selectedMarket 
                      ? "Pick a buyer persona to practice your skills with."
                      : "Select the market you want to train for."}
              </DialogDescription>
            </DialogHeader>

            {myOrg?.hasCustomContent ? (
              <div className="mt-4 space-y-4">
                {allCustomPersonas.length > 0 ? (
                  <>
                    <p className="text-sm text-muted-foreground">
                      Select a buyer persona to start an AI-powered practice session.
                    </p>
                    <div className="grid gap-3 max-h-[400px] overflow-y-auto">
                      {allCustomPersonas.map((persona, index) => (
                        <Card
                          key={`${persona.blueprintId}-${index}`}
                          className="cursor-pointer hover-elevate transition-all"
                          onClick={() => handleCustomPersonaPractice(persona.blueprint, persona)}
                          data-testid={`card-custom-persona-${index}`}
                        >
                          <CardContent className="p-4">
                            <div className="flex items-center justify-between gap-4">
                              <div className="flex items-center gap-3">
                                <Avatar className="w-10 h-10" data-testid={`avatar-persona-${index}`}>
                                  <AvatarImage src={getStaticAvatarForPersona(persona)} alt={persona.name || persona.title} />
                                  <AvatarFallback>
                                    <User className="w-5 h-5" />
                                  </AvatarFallback>
                                </Avatar>
                                <div>
                                  <h4 className="font-semibold">{persona.name || persona.title}</h4>
                                  <p className="text-sm text-muted-foreground">{persona.title}</p>
                                  <p className="text-xs text-muted-foreground/70">
                                    {persona.archetype || persona.role_in_meddic || 'Buyer Persona'}
                                  </p>
                                </div>
                              </div>
                              <ArrowRight className="w-5 h-5 text-muted-foreground" />
                            </div>
                          </CardContent>
                        </Card>
                      ))}
                    </div>
                    <div className="flex justify-between pt-2 border-t">
                      <Button 
                        variant="outline"
                        onClick={() => {
                          setSelectorOpen(false);
                          setLocation('/lessons');
                        }}
                        data-testid="button-go-to-lessons"
                      >
                        <BookOpen className="w-4 h-4 mr-2" />
                        View Lessons
                      </Button>
                      <Button 
                        variant="ghost"
                        onClick={() => setSelectorOpen(false)}
                        data-testid="button-close-dialog"
                      >
                        Close
                      </Button>
                    </div>
                  </>
                ) : (
                  <div className="text-center py-6">
                    <User className="w-12 h-12 mx-auto mb-4 text-muted-foreground opacity-50" />
                    <p className="text-muted-foreground mb-2">
                      No AI personas have been configured yet.
                    </p>
                    <p className="text-sm text-muted-foreground">
                      Visit the Lessons page to explore your training content.
                    </p>
                    <div className="flex justify-center gap-3 mt-4">
                      <Button 
                        onClick={() => {
                          setSelectorOpen(false);
                          setLocation('/lessons');
                        }}
                        data-testid="button-go-to-lessons"
                      >
                        <BookOpen className="w-4 h-4 mr-2" />
                        Go to Lessons
                      </Button>
                    </div>
                  </div>
                )}
              </div>
            ) : myOrg?.defaultTrack === "custom" ? (
              <div className="mt-4 space-y-4">
                <div className="text-center py-6">
                  <BookOpen className="w-12 h-12 mx-auto mb-4 text-muted-foreground opacity-50" />
                  <p className="text-muted-foreground">
                    Your organization's custom training content is being prepared by your administrator.
                  </p>
                  <p className="text-sm text-muted-foreground mt-2">
                    Please check back soon or contact your administrator for more information.
                  </p>
                </div>
                <Button 
                  variant="outline"
                  onClick={() => setSelectorOpen(false)}
                  className="w-full"
                  data-testid="button-close-dialog"
                >
                  Close
                </Button>
              </div>
            ) : !selectedMarket ? (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-4">
                {(Object.entries(marketData) as [MarketKey, typeof marketData.k12][]).map(([key, data]) => {
                  const Icon = data.icon;
                  return (
                    <Card 
                      key={key}
                      className="cursor-pointer hover-elevate transition-all"
                      onClick={() => setSelectedMarket(key)}
                      data-testid={`card-market-${key}`}
                    >
                      <CardContent className="p-6">
                        <div className="flex items-start gap-4">
                          <div className="p-3 rounded-xl bg-primary/10">
                            <Icon className="w-6 h-6 text-primary" />
                          </div>
                          <div>
                            <h3 className="text-lg font-bold mb-1">{data.label}</h3>
                            <p className="text-sm text-muted-foreground">{data.description}</p>
                          </div>
                        </div>
                      </CardContent>
                    </Card>
                  );
                })}
              </div>
            ) : (
              <div className="mt-4 space-y-4">
                <Button 
                  variant="ghost" 
                  size="sm" 
                  onClick={() => setSelectedMarket(null)}
                  className="gap-2"
                  data-testid="button-back-to-markets"
                >
                  <ArrowLeft className="w-4 h-4" />
                  Back to Market Selection
                </Button>

                <div className="grid gap-3">
                  {marketData[selectedMarket].personas.map((persona) => (
                    <Card
                      key={persona.id}
                      className="cursor-pointer hover-elevate transition-all"
                      onClick={() => handleCreate(persona.name, selectedMarket)}
                      data-testid={`card-persona-${persona.id}`}
                    >
                      <CardContent className="p-4">
                        <div className="flex items-center justify-between gap-4">
                          <div className="flex items-center gap-3">
                            <Avatar className="w-10 h-10" data-testid={`avatar-market-persona-${persona.id}`}>
                              <AvatarImage src={getStaticAvatarForPersona(persona)} alt={persona.name} />
                              <AvatarFallback>
                                <User className="w-5 h-5" />
                              </AvatarFallback>
                            </Avatar>
                            <div>
                              <div className="font-bold">{persona.name}</div>
                              <div className="text-sm text-muted-foreground">{persona.title}</div>
                              <div className="text-xs text-muted-foreground mt-0.5">{persona.description}</div>
                            </div>
                          </div>
                          <Badge variant="secondary" className={difficultyColor(persona.difficulty)}>
                            {persona.difficulty}
                          </Badge>
                        </div>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              </div>
            )}
          </DialogContent>
        </Dialog>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {[
            { label: "Total Sessions", value: totalSessions, icon: MessageSquare },
            { label: "Average Score", value: `${Math.round(avgScore)}%`, icon: Trophy },
            { label: "Best Performance", value: `${Math.round(bestScore)}%`, icon: AwardIcon },
          ].map((stat, i) => (
            <motion.div
              key={i}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.1 }}
              className="bg-card p-6 rounded-2xl border border-border/50 shadow-soft"
            >
              <div className="flex items-center gap-4">
                <div className="p-3 rounded-xl bg-muted">
                  <stat.icon className="w-5 h-5 text-muted-foreground" />
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">{stat.label}</p>
                  <p className="text-3xl font-semibold">{stat.value}</p>
                </div>
              </div>
            </motion.div>
          ))}
        </div>

        {/* Weekly Tip - shows for standard orgs and custom content orgs with industry vertical */}
        {(() => {
          // Get vertical from first active blueprint for custom content orgs
          const vertical = blueprints?.[0]?.vertical;
          // Show tips for standard orgs OR custom content orgs with a vertical
          const shouldShowTip = (!myOrg?.hasCustomContent && myOrg?.defaultTrack !== "custom") || 
                                (myOrg?.hasCustomContent && vertical);
          
          if (!shouldShowTip) return null;
          
          const tip = getWeeklyTip(vertical);
          return (
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.25 }}
              className="p-[2px] rounded-2xl"
              style={{ background: 'linear-gradient(to right, #4D8E8E, #5176A7, #6F52D1)' }}
            >
              <div
                className="bg-card p-6 rounded-2xl"
                data-testid="card-weekly-tip"
              >
                <div className="flex items-start gap-4">
                  <div className="p-3 rounded-xl bg-amber-100 dark:bg-amber-900/30">
                    <Lightbulb className="w-5 h-5 text-amber-600 dark:text-amber-400" />
                  </div>
                  <div className="flex-1">
                    <div className="flex items-center gap-3 mb-2 flex-wrap">
                      <h3 className="text-lg font-semibold">Tip of the Week</h3>
                      <Badge className={tip.color}>
                        {tip.letter} - {tip.title}
                      </Badge>
                    </div>
                    <p className="text-muted-foreground leading-relaxed">{tip.tip}</p>
                  </div>
                </div>
              </div>
            </motion.div>
          );
        })()}

        {/* Skills Spider Diagram - hidden when organization has custom content or custom track */}
        {!myOrg?.hasCustomContent && myOrg?.defaultTrack !== "custom" && (() => {
          const latestUser = users && users.length > 0 ? users[0] : null;
          const hasDiagnosticData = !!(latestUser?.diagnosticCategoryScores);
          const hasRoleplayData = totalSessions > 0;
          const hasLessonProgress = reviewProgress && Object.values(reviewProgress).some(p => p && p.total > 0);
          const hasData = hasDiagnosticData || hasRoleplayData || hasLessonProgress;
          const userTrack = latestUser?.preferredTrack || "k12";
          const frameworkName = userTrack === "enterprise" ? "MEDDPIC" : "MEDDIC";
          
          return (
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.3 }}
              className="bg-[#111827] p-8 rounded-2xl border border-gray-800 shadow-soft"
            >
              <div className="flex items-center gap-3 mb-8">
                <div className="p-2.5 rounded-xl bg-primary/10">
                  <Target className="w-5 h-5 text-primary" />
                </div>
                <div>
                  <h2 className="text-xl font-semibold text-white">Skills Graph</h2>
                  <p className="text-sm text-gray-400">Based on your learnings</p>
                </div>
              </div>
              
              {!hasData ? (
                <div className="text-center py-16 text-gray-400">
                  <Target className="w-12 h-12 mx-auto mb-4 opacity-20 text-gray-500" />
                  <p>Complete lessons, roleplay sessions, or the diagnostic quiz to see your skills</p>
                </div>
              ) : (
                <div className="aspect-square w-full max-w-lg mx-auto">
                  <ResponsiveContainer width="100%" height="100%">
                    <RadarChart data={skillsData} margin={{ top: 30, right: 30, bottom: 30, left: 30 }} cx="50%" cy="50%" outerRadius="80%">
                      <PolarGrid stroke="hsl(var(--muted-foreground))" strokeOpacity={0.5} />
                      <PolarAngleAxis 
                        dataKey="skillShort" 
                        tick={{ fill: "#ffffff", fontSize: 15, fontWeight: 700 }}
                        tickLine={false}
                      />
                      <PolarRadiusAxis 
                        angle={30} 
                        domain={[0, 100]} 
                        tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 10 }}
                        tickCount={5}
                        axisLine={false}
                      />
                      <Radar
                        name="Skills"
                        dataKey="value"
                        stroke="hsl(var(--primary))"
                        fill="hsl(var(--primary))"
                        fillOpacity={0.3}
                        strokeWidth={2.5}
                      />
                    </RadarChart>
                  </ResponsiveContainer>
                </div>
              )}
              
              {hasData && (
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-x-6 gap-y-3 mt-6 pt-6 border-t border-gray-800">
                  {skillsData.map((skill) => (
                    <div key={skill.skill} className="flex items-center justify-between gap-2 text-sm">
                      <span className="text-gray-400">
                        <span className="font-semibold text-white">{skill.skillShort}</span>
                        <span className="hidden sm:inline"> - {skill.skill}</span>
                      </span>
                      <span className="font-medium text-white">
                        {skill.value}%
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </motion.div>
          );
        })()}

        <div className="space-y-6">
          <h2 className="text-2xl font-semibold">Recent Sessions</h2>
          
          <div className="grid gap-3">
            {roleplays?.length === 0 ? (
              <div className="text-center py-20 bg-muted/50 rounded-2xl border border-dashed border-border">
                <div className="inline-flex p-4 rounded-full bg-card shadow-soft mb-4">
                  <MessageSquare className="w-8 h-8 text-muted-foreground/50" />
                </div>
                <h3 className="text-lg font-medium">No sessions yet</h3>
                <p className="text-muted-foreground">Start your first roleplay to see your progress.</p>
              </div>
            ) : (
              roleplays?.slice(0, 5).map((rp, i) => (
                <motion.div
                  key={rp.id}
                  initial={{ opacity: 0, x: -20 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: i * 0.05 }}
                  onClick={() => setLocation(`/roleplay/${rp.id}`)}
                  className="group bg-card p-5 rounded-xl border border-border/50 shadow-soft hover:shadow-soft-lg cursor-pointer transition-all duration-200 flex items-center justify-between"
                  data-testid={`card-session-${rp.id}`}
                >
                  <div className="flex items-center gap-4">
                    <div className="w-10 h-10 rounded-lg bg-muted flex items-center justify-center text-muted-foreground group-hover:bg-primary group-hover:text-primary-foreground transition-colors">
                      <MessageSquare className="w-5 h-5" />
                    </div>
                    <div>
                      <h3 className="font-medium group-hover:text-primary transition-colors">
                        {rp.title || "Untitled Session"}
                      </h3>
                      <div className="flex items-center gap-3 text-sm text-muted-foreground flex-wrap">
                        <span className="flex items-center gap-1">
                          <Calendar className="w-3.5 h-3.5" />
                          {rp.createdAt ? format(new Date(rp.createdAt), "MMM d, yyyy") : "Just now"}
                        </span>
                        {rp.score !== null && (
                          <span className="px-2 py-0.5 rounded-md bg-primary/10 text-primary font-medium text-xs">
                            {rp.score}%
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                  
                  <div className="flex items-center gap-4">
                    <div className="text-right hidden sm:block">
                      <div className="flex gap-1 justify-end">
                        {Object.values(rp.meddicStatus || {}).map((done, idx) => (
                          <div 
                            key={idx} 
                            className={`w-2 h-2 rounded-full transition-colors ${done ? "bg-primary" : "bg-border"}`}
                          />
                        ))}
                      </div>
                    </div>
                    <ArrowRight className="w-4 h-4 text-muted-foreground/50 group-hover:text-primary group-hover:translate-x-1 transition-all" />
                  </div>
                </motion.div>
              ))
            )}
          </div>
        </div>
      </div>
    </Layout>
  );
}

function AwardIcon(props: any) {
  return (
    <svg
      {...props}
      xmlns="http://www.w3.org/2000/svg"
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <circle cx="12" cy="8" r="7" />
      <polyline points="8.21 13.89 7 23 12 20 17 23 15.79 13.88" />
    </svg>
  );
}
