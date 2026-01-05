import { useRoleplays, useCreateRoleplay } from "@/hooks/use-roleplays";
import Layout from "@/components/layout";
import { Button } from "@/components/ui/button";
import { Plus, MessageSquare, Trophy, Calendar, ArrowRight, Loader2, User, Sparkles, ClipboardCheck, BarChart3 } from "lucide-react";
import { useLocation, Link } from "wouter";
import { format } from "date-fns";
import { motion } from "framer-motion";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

export default function Dashboard() {
  const { data: roleplays, isLoading } = useRoleplays();
  const createMutation = useCreateRoleplay();
  const [, setLocation] = useLocation();

  const handleCreate = async (persona: string) => {
    try {
      const newRoleplay = await createMutation.mutateAsync({
        title: `Session with ${persona}`,
        persona
      });
      setLocation(`/roleplay/${newRoleplay.id}`);
    } catch (e) {
      console.error(e);
    }
  };

  const personas = [
    { name: 'Dr. Aris Thorne', description: 'Focus: Privacy & Security (CTO)' },
    { name: 'Sarah Jenkins', description: 'Focus: Metrics & Retention (Superintendent)' },
    { name: 'Marcus Chen', description: 'Focus: Innovation & Process (Curriculum)' },
    { name: 'Elena Rodriguez', description: 'Focus: Implementation & Pain (Math Head)' },
    { name: 'Robert Sterling', description: 'Focus: ROI & Budgets (CFO)' },
    { name: 'Dr. Maya Patel', description: 'Focus: Teacher Burnout (Digital Learning)' },
    { name: 'Greg Simmons', description: 'Focus: Systems & Integration (CIO)' },
  ];

  if (isLoading) {
    return (
      <Layout>
        <div className="h-[80vh] flex items-center justify-center">
          <Loader2 className="w-10 h-10 text-primary animate-spin" />
        </div>
      </Layout>
    );
  }

  // Calculate stats
  const totalSessions = roleplays?.length || 0;
  const avgScore = totalSessions > 0 ? (roleplays?.reduce((acc, curr) => acc + (curr.score || 0), 0) || 0) / totalSessions : 0;
  const bestScore = totalSessions > 0 ? Math.max(...(roleplays?.map(r => r.score || 0) || [0])) : 0;

  return (
    <Layout>
      <div className="p-6 md:p-8 lg:p-12 space-y-12 max-w-6xl mx-auto">
        
        {/* Hero / Welcome */}
        {/* Quick Links */}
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
            <h1 className="text-4xl md:text-5xl font-display font-bold text-slate-900 tracking-tight">
              Ready to practice?
            </h1>
            <p className="text-lg text-slate-500 max-w-xl leading-relaxed">
              Master the MEDDIC framework through realistic AI role-plays. Sharpen your skills before the real deal.
            </p>
          </div>
          
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <div className="flex gap-4">
                <Button 
                  disabled={createMutation.isPending}
                  size="lg"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleCreate("");
                  }}
                  className="
                    text-lg px-8 py-6 rounded-2xl shadow-xl shadow-primary/25 
                    hover:shadow-2xl hover:shadow-primary/30 hover:-translate-y-1 transition-all duration-300
                  "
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
                  className="text-lg px-8 py-6 rounded-2xl border-2 hover:bg-slate-50 transition-all duration-300"
                >
                  <Plus className="w-6 h-6 mr-2" />
                  Pick Persona
                </Button>
              </div>
            </DropdownMenuTrigger>
            <DropdownMenuContent className="w-72 p-2 rounded-xl" align="end">
              <DropdownMenuLabel>Choose a Persona</DropdownMenuLabel>
              <DropdownMenuSeparator />
              {personas.map((p) => (
                <DropdownMenuItem 
                  key={p.name}
                  onClick={() => handleCreate(p.name)}
                  className="flex flex-col items-start gap-1 p-3 rounded-lg cursor-pointer"
                >
                  <div className="flex items-center gap-2 font-bold text-slate-900">
                    <User className="w-4 h-4 text-primary" />
                    {p.name}
                  </div>
                  <div className="text-xs text-slate-500">{p.description}</div>
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>

        {/* Stats Grid */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {[
            { label: "Total Sessions", value: totalSessions, icon: MessageSquare, color: "text-blue-600 bg-blue-50" },
            { label: "Average Score", value: `${Math.round(avgScore)}%`, icon: Trophy, color: "text-amber-600 bg-amber-50" },
            { label: "Best Performance", value: `${Math.round(bestScore)}%`, icon: AwardIcon, color: "text-purple-600 bg-purple-50" },
          ].map((stat, i) => (
            <motion.div
              key={i}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.1 }}
              className="bg-white p-6 rounded-2xl border border-slate-100 shadow-sm hover:shadow-md transition-shadow"
            >
              <div className="flex items-center gap-4">
                <div className={`p-3 rounded-xl ${stat.color}`}>
                  <stat.icon className="w-6 h-6" />
                </div>
                <div>
                  <p className="text-sm font-medium text-slate-500">{stat.label}</p>
                  <p className="text-3xl font-bold font-display text-slate-900">{stat.value}</p>
                </div>
              </div>
            </motion.div>
          ))}
        </div>

        {/* Recent Activity List */}
        <div className="space-y-6">
          <h2 className="text-2xl font-bold font-display text-slate-900">Recent Sessions</h2>
          
          <div className="grid gap-4">
            {roleplays?.length === 0 ? (
              <div className="text-center py-20 bg-slate-50 rounded-3xl border border-dashed border-slate-200">
                <div className="inline-flex p-4 rounded-full bg-white shadow-sm mb-4">
                  <MessageSquare className="w-8 h-8 text-slate-300" />
                </div>
                <h3 className="text-lg font-medium text-slate-900">No sessions yet</h3>
                <p className="text-slate-500">Start your first roleplay to see your progress.</p>
              </div>
            ) : (
              roleplays?.map((rp, i) => (
                <motion.div
                  key={rp.id}
                  initial={{ opacity: 0, x: -20 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: i * 0.05 }}
                  onClick={() => setLocation(`/roleplay/${rp.id}`)}
                  className="
                    group bg-white p-5 rounded-2xl border border-slate-100 shadow-sm 
                    hover:shadow-lg hover:border-primary/20 hover:scale-[1.01] 
                    cursor-pointer transition-all duration-300 flex items-center justify-between
                  "
                >
                  <div className="flex items-center gap-4">
                    <div className="w-12 h-12 rounded-xl bg-slate-100 flex items-center justify-center text-slate-500 group-hover:bg-primary group-hover:text-white transition-colors">
                      <MessageSquare className="w-6 h-6" />
                    </div>
                    <div>
                      <h3 className="font-bold text-lg text-slate-900 group-hover:text-primary transition-colors">
                        {rp.title || "Untitled Session"}
                      </h3>
                      <div className="flex items-center gap-3 text-sm text-slate-500">
                        <span className="flex items-center gap-1">
                          <Calendar className="w-3.5 h-3.5" />
                          {rp.createdAt ? format(new Date(rp.createdAt), "MMM d, yyyy • h:mm a") : "Just now"}
                        </span>
                        {rp.score !== null && (
                          <span className="px-2 py-0.5 rounded-md bg-green-100 text-green-700 font-medium text-xs">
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
                            className={`w-2 h-2 rounded-full ${done ? "bg-green-500" : "bg-slate-200"}`}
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
