import { useState, useMemo } from "react";
import { useRoleplays, useCreateRoleplay } from "@/hooks/use-roleplays";
import Layout from "@/components/layout";
import { Button } from "@/components/ui/button";
import { Plus, MessageSquare, Trophy, Calendar, ArrowRight, Loader2, User, Sparkles, ClipboardCheck, BarChart3, ArrowLeft, Building2, GraduationCap, Target } from "lucide-react";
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
import { Radar, RadarChart, PolarGrid, PolarAngleAxis, PolarRadiusAxis, ResponsiveContainer } from "recharts";

type MarketKey = "k12" | "enterprise";

const marketData = {
  k12: {
    label: "K-12 EdTech (District)",
    description: "Focus on Board approvals, Grants, and Teacher Adoption.",
    icon: GraduationCap,
    personas: [
      { id: 'economic_buyer', name: "Robert 'Bob' Sterling", title: 'CFO / Assistant Superintendent of Finance', difficulty: 'Hard', description: 'Economic Buyer - Obsessed with ROI' },
      { id: 'champion_maya', name: 'Dr. Maya Patel', title: 'Director of Innovation / Digital Learning', difficulty: 'Easy', description: 'Champion - Your internal ally' },
      { id: 'tech_gatekeeper_greg', name: 'Greg Simmons', title: 'Chief Information Officer (CIO)', difficulty: 'Medium', description: 'Tech Gatekeeper - Cold, technical' },
      { id: 'compliance_blocker', name: 'Linda Wu', title: 'Data Privacy & Security Officer', difficulty: 'Hard', description: 'Compliance Blocker - The Risk Manager' },
      { id: 'influencer_karen', name: 'Karen Whitmore', title: 'Professional Development (PD) Coordinator', difficulty: 'Medium', description: 'Influencer - The Skeptical Trainer' },
    ]
  },
  enterprise: {
    label: "Enterprise EdTech (B2B)",
    description: "Focus on ROI, HR Tech stacks, and Procurement cycles.",
    icon: Building2,
    personas: [
      { id: 'economic_buyer', name: "Robert 'Bob' Sterling", title: 'CFO / VP of Finance', difficulty: 'Hard', description: 'Economic Buyer - Controls the budget' },
      { id: 'tech_gatekeeper_greg', name: 'Greg Simmons', title: 'Chief Information Officer', difficulty: 'Medium', description: 'Tech Gatekeeper - Integration focused' },
      { id: 'champion_maya', name: 'Dr. Maya Patel', title: 'Director of L&D', difficulty: 'Easy', description: 'Champion - Needs ammunition to sell internally' },
      { id: 'compliance_blocker', name: 'Linda Wu', title: 'Legal/Compliance Officer', difficulty: 'Hard', description: 'Compliance Blocker - Data privacy guardian' },
      { id: 'influencer_karen', name: 'Karen Whitmore', title: 'Training Manager', difficulty: 'Medium', description: 'Influencer - End user advocate' },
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

export default function Dashboard() {
  const { data: roleplays, isLoading } = useRoleplays();
  const createMutation = useCreateRoleplay();
  const [, setLocation] = useLocation();
  const [selectorOpen, setSelectorOpen] = useState(false);
  const [selectedMarket, setSelectedMarket] = useState<MarketKey | null>(null);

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

  // Calculate aggregated MEDDIC skills from all completed sessions (must be before conditional returns)
  const skillsData = useMemo(() => {
    if (!roleplays || roleplays.length === 0) {
      return [
        { skill: 'Metrics', value: 0, fullMark: 100 },
        { skill: 'Economic Buyer', value: 0, fullMark: 100 },
        { skill: 'Decision Criteria', value: 0, fullMark: 100 },
        { skill: 'Decision Process', value: 0, fullMark: 100 },
        { skill: 'Identify Pain', value: 0, fullMark: 100 },
        { skill: 'Champion', value: 0, fullMark: 100 },
      ];
    }

    const skillCounts = {
      metrics: { completed: 0, total: 0 },
      economic_buyer: { completed: 0, total: 0 },
      decision_criteria: { completed: 0, total: 0 },
      decision_process: { completed: 0, total: 0 },
      identify_pain: { completed: 0, total: 0 },
      champion: { completed: 0, total: 0 },
    };

    roleplays.forEach((rp) => {
      const status = rp.meddicStatus as Record<string, boolean> | null;
      if (status) {
        Object.entries(status).forEach(([key, value]) => {
          if (skillCounts[key as keyof typeof skillCounts]) {
            skillCounts[key as keyof typeof skillCounts].total += 1;
            if (value) {
              skillCounts[key as keyof typeof skillCounts].completed += 1;
            }
          }
        });
      }
    });

    const skillLabels: Record<string, string> = {
      metrics: 'Metrics',
      economic_buyer: 'Economic Buyer',
      decision_criteria: 'Decision Criteria',
      decision_process: 'Decision Process',
      identify_pain: 'Identify Pain',
      champion: 'Champion',
    };

    return Object.entries(skillCounts).map(([key, data]) => ({
      skill: skillLabels[key],
      value: data.total > 0 ? Math.round((data.completed / data.total) * 100) : 0,
      fullMark: 100,
    }));
  }, [roleplays]);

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
      <div className="p-6 md:p-8 lg:p-12 space-y-12 max-w-6xl mx-auto">
        
        <div className="flex gap-4 flex-wrap">
          <Link href="/diagnostic">
            <Button variant="outline" className="gap-2" data-testid="link-diagnostic">
              <ClipboardCheck className="w-4 h-4" />
              Take Sales IQ Diagnostic
            </Button>
          </Link>
          <Link href="/manager">
            <Button variant="outline" className="gap-2" data-testid="link-manager">
              <BarChart3 className="w-4 h-4" />
              Manager Dashboard
            </Button>
          </Link>
        </div>

        <div className="flex flex-col md:flex-row justify-between items-start md:items-end gap-6">
          <div className="space-y-2">
            <h1 className="text-4xl md:text-5xl font-display font-bold text-slate-900 dark:text-slate-100 tracking-tight">
              Ready to practice?
            </h1>
            <p className="text-lg text-slate-500 dark:text-slate-400 max-w-xl leading-relaxed">
              Master the MEDDIC framework through realistic AI role-plays. Sharpen your skills before the real deal.
            </p>
          </div>
          
          <div className="flex gap-4 flex-wrap">
            <Button 
              disabled={createMutation.isPending}
              size="lg"
              onClick={handleRandomCreate}
              className="text-lg px-8 py-6 rounded-2xl shadow-xl shadow-primary/25 hover:shadow-2xl hover:shadow-primary/30 hover:-translate-y-1 transition-all duration-300"
              data-testid="button-random-simulation"
            >
              {createMutation.isPending ? (
                <Loader2 className="w-6 h-6 animate-spin mr-2" />
              ) : (
                <Sparkles className="w-6 h-6 mr-2 stroke-[3]" />
              )}
              Start Random Simulation
            </Button>
            <Button 
              variant="outline"
              size="lg"
              onClick={() => setSelectorOpen(true)}
              className="text-lg px-8 py-6 rounded-2xl border-2 hover:bg-slate-50 dark:hover:bg-slate-800 transition-all duration-300"
              data-testid="button-pick-persona"
            >
              <Plus className="w-6 h-6 mr-2" />
              Pick Persona
            </Button>
          </div>
        </div>

        <Dialog open={selectorOpen} onOpenChange={(open) => {
          setSelectorOpen(open);
          if (!open) setSelectedMarket(null);
        }}>
          <DialogContent className="max-w-2xl">
            <DialogHeader>
              <DialogTitle>
                {selectedMarket ? "Select Your Roleplay Partner" : "Choose Your Market"}
              </DialogTitle>
              <DialogDescription>
                {selectedMarket 
                  ? "Pick a buyer persona to practice your MEDDIC skills with."
                  : "Select the market you want to train for."}
              </DialogDescription>
            </DialogHeader>

            {!selectedMarket ? (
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
                            <div className="p-2 rounded-lg bg-slate-100 dark:bg-slate-800">
                              <User className="w-5 h-5 text-slate-600 dark:text-slate-400" />
                            </div>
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

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {[
            { label: "Total Sessions", value: totalSessions, icon: MessageSquare, color: "text-blue-600 bg-blue-50 dark:bg-blue-900/30" },
            { label: "Average Score", value: `${Math.round(avgScore)}%`, icon: Trophy, color: "text-amber-600 bg-amber-50 dark:bg-amber-900/30" },
            { label: "Best Performance", value: `${Math.round(bestScore)}%`, icon: AwardIcon, color: "text-purple-600 bg-purple-50 dark:bg-purple-900/30" },
          ].map((stat, i) => (
            <motion.div
              key={i}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.1 }}
              className="bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-100 dark:border-slate-800 shadow-sm hover:shadow-md transition-shadow"
            >
              <div className="flex items-center gap-4">
                <div className={`p-3 rounded-xl ${stat.color}`}>
                  <stat.icon className="w-6 h-6" />
                </div>
                <div>
                  <p className="text-sm font-medium text-slate-500 dark:text-slate-400">{stat.label}</p>
                  <p className="text-3xl font-bold font-display text-slate-900 dark:text-slate-100">{stat.value}</p>
                </div>
              </div>
            </motion.div>
          ))}
        </div>

        {/* Skills Spider Diagram */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.3 }}
          className="bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-100 dark:border-slate-800 shadow-sm"
        >
          <div className="flex items-center gap-3 mb-6">
            <div className="p-2.5 rounded-xl bg-indigo-50 dark:bg-indigo-900/30">
              <Target className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
            </div>
            <div>
              <h2 className="text-xl font-bold font-display text-slate-900 dark:text-slate-100">Your MEDDIC Skills</h2>
              <p className="text-sm text-slate-500 dark:text-slate-400">Based on your conversation outcomes</p>
            </div>
          </div>
          
          {totalSessions === 0 ? (
            <div className="text-center py-12 text-slate-400 dark:text-slate-500">
              <Target className="w-12 h-12 mx-auto mb-3 opacity-30" />
              <p>Complete roleplay sessions to see your skills develop</p>
            </div>
          ) : (
            <div className="h-72">
              <ResponsiveContainer width="100%" height="100%">
                <RadarChart data={skillsData} margin={{ top: 20, right: 30, bottom: 20, left: 30 }}>
                  <PolarGrid stroke="hsl(var(--border))" />
                  <PolarAngleAxis 
                    dataKey="skill" 
                    tick={{ fill: "hsl(var(--foreground))", fontSize: 11 }}
                  />
                  <PolarRadiusAxis 
                    angle={30} 
                    domain={[0, 100]} 
                    tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 10 }}
                  />
                  <Radar
                    name="Skills"
                    dataKey="value"
                    stroke="hsl(var(--primary))"
                    fill="hsl(var(--primary))"
                    fillOpacity={0.3}
                    strokeWidth={2}
                  />
                </RadarChart>
              </ResponsiveContainer>
            </div>
          )}
          
          {totalSessions > 0 && (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 mt-4 pt-4 border-t border-slate-100 dark:border-slate-800">
              {skillsData.map((skill) => (
                <div key={skill.skill} className="flex items-center justify-between gap-2 text-sm">
                  <span className="text-slate-600 dark:text-slate-400 truncate">{skill.skill}</span>
                  <span className={`font-semibold ${skill.value >= 70 ? 'text-green-600 dark:text-green-400' : skill.value >= 40 ? 'text-yellow-600 dark:text-yellow-400' : 'text-slate-400'}`}>
                    {skill.value}%
                  </span>
                </div>
              ))}
            </div>
          )}
        </motion.div>

        <div className="space-y-6">
          <h2 className="text-2xl font-bold font-display text-slate-900 dark:text-slate-100">Recent Sessions</h2>
          
          <div className="grid gap-4">
            {roleplays?.length === 0 ? (
              <div className="text-center py-20 bg-slate-50 dark:bg-slate-900 rounded-3xl border border-dashed border-slate-200 dark:border-slate-700">
                <div className="inline-flex p-4 rounded-full bg-white dark:bg-slate-800 shadow-sm mb-4">
                  <MessageSquare className="w-8 h-8 text-slate-300 dark:text-slate-600" />
                </div>
                <h3 className="text-lg font-medium text-slate-900 dark:text-slate-100">No sessions yet</h3>
                <p className="text-slate-500 dark:text-slate-400">Start your first roleplay to see your progress.</p>
              </div>
            ) : (
              roleplays?.slice(0, 5).map((rp, i) => (
                <motion.div
                  key={rp.id}
                  initial={{ opacity: 0, x: -20 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: i * 0.05 }}
                  onClick={() => setLocation(`/roleplay/${rp.id}`)}
                  className="group bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-100 dark:border-slate-800 shadow-sm hover:shadow-lg hover:border-primary/20 hover:scale-[1.01] cursor-pointer transition-all duration-300 flex items-center justify-between"
                  data-testid={`card-session-${rp.id}`}
                >
                  <div className="flex items-center gap-4">
                    <div className="w-12 h-12 rounded-xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-500 group-hover:bg-primary group-hover:text-white transition-colors">
                      <MessageSquare className="w-6 h-6" />
                    </div>
                    <div>
                      <h3 className="font-bold text-lg text-slate-900 dark:text-slate-100 group-hover:text-primary transition-colors">
                        {rp.title || "Untitled Session"}
                      </h3>
                      <div className="flex items-center gap-3 text-sm text-slate-500 dark:text-slate-400 flex-wrap">
                        <span className="flex items-center gap-1">
                          <Calendar className="w-3.5 h-3.5" />
                          {rp.createdAt ? format(new Date(rp.createdAt), "MMM d, yyyy") : "Just now"}
                        </span>
                        {rp.score !== null && (
                          <span className="px-2 py-0.5 rounded-md bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-400 font-medium text-xs">
                            Score: {rp.score}%
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                  
                  <div className="flex items-center gap-4">
                    <div className="text-right hidden sm:block">
                      <p className="text-xs font-medium text-slate-400 uppercase tracking-wider mb-1">MEDDIC Progress</p>
                      <div className="flex gap-1 justify-end">
                        {Object.values(rp.meddicStatus || {}).map((done, idx) => (
                          <div 
                            key={idx} 
                            className={`w-2 h-2 rounded-full ${done ? "bg-green-500" : "bg-slate-200 dark:bg-slate-700"}`}
                          />
                        ))}
                      </div>
                    </div>
                    <ArrowRight className="w-5 h-5 text-slate-300 group-hover:text-primary group-hover:translate-x-1 transition-all" />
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
