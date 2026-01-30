import { useQuery } from "@tanstack/react-query";
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Link } from "wouter";
import { ArrowLeft, Users, TrendingUp, Target, Award, AlertTriangle, Download, Activity, Sparkles, RefreshCw, GraduationCap, Building2, Expand, ChevronDown } from "lucide-react";
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from "recharts";
import type { User, Roleplay } from "@shared/schema";
import { format, subDays } from "date-fns";
import { useState, useEffect, useMemo } from "react";
import { apiRequest } from "@/lib/queryClient";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

type MeddicStatus = {
  metrics: boolean;
  economic_buyer: boolean;
  decision_criteria: boolean;
  decision_process: boolean;
  paper_process?: boolean;
  identify_pain: boolean;
  champion: boolean;
};

const MEDDIC_CATEGORIES = [
  { key: "metrics", label: "Metrics" },
  { key: "economic_buyer", label: "Economic Buyer" },
  { key: "decision_criteria", label: "Decision Criteria" },
  { key: "decision_process", label: "Decision Process" },
  { key: "identify_pain", label: "Identify Pain" },
  { key: "champion", label: "Champion" },
] as const;

const MEDDPIC_CATEGORIES = [
  { key: "metrics", label: "Metrics" },
  { key: "economic_buyer", label: "Economic Buyer" },
  { key: "decision_criteria", label: "Decision Criteria" },
  { key: "decision_process", label: "Decision Process" },
  { key: "paper_process", label: "Paper Process" },
  { key: "identify_pain", label: "Identify Pain" },
  { key: "champion", label: "Champion" },
] as const;

const getCategories = (track: string) => track === "enterprise" ? MEDDPIC_CATEGORIES : MEDDIC_CATEGORIES;

interface AIInsight {
  category: string;
  score: number;
  insight: string;
  fallbackTip: string;
}

type HeatmapSortOption = "alphabetical" | "performance" | "sessions" | "average" | "metrics" | "economic_buyer" | "decision_criteria" | "decision_process" | "paper_process" | "identify_pain" | "champion";

export default function ManagerDashboard() {
  const [aiInsight, setAiInsight] = useState<AIInsight | null>(null);
  const [isLoadingInsight, setIsLoadingInsight] = useState(false);
  const [selectedTrackView, setSelectedTrackView] = useState<"k12" | "enterprise">("k12");
  const [heatmapSortBy, setHeatmapSortBy] = useState<HeatmapSortOption>("alphabetical");
  const [heatmapExpanded, setHeatmapExpanded] = useState(false);

  const { data: users = [], isLoading: usersLoading } = useQuery<User[]>({
    queryKey: ["/api/users"],
  });

  const { data: roleplays = [], isLoading: roleplaysLoading } = useQuery<Roleplay[]>({
    queryKey: ["/api/roleplays"],
  });

  const trackStats = useMemo(() => {
    const k12Users = users.filter(u => u.preferredTrack === "k12").length;
    const enterpriseUsers = users.filter(u => u.preferredTrack === "enterprise").length;
    const k12Roleplays = roleplays.filter(r => r.track === "k12" || !r.track).length;
    const enterpriseRoleplays = roleplays.filter(r => r.track === "enterprise").length;
    return { k12Users, enterpriseUsers, k12Roleplays, enterpriseRoleplays };
  }, [users, roleplays]);

  const hasK12Data = trackStats.k12Users > 0 || trackStats.k12Roleplays > 0;
  const hasEnterpriseData = trackStats.enterpriseUsers > 0 || trackStats.enterpriseRoleplays > 0;
  const hasBothTracks = hasK12Data && hasEnterpriseData;

  const dominantTrack = useMemo(() => {
    const k12Count = users.filter(u => u.preferredTrack === "k12").length;
    const enterpriseCount = users.filter(u => u.preferredTrack === "enterprise").length;
    return k12Count >= enterpriseCount ? "k12" : "enterprise";
  }, [users]);

  const activeCategories = useMemo(() => getCategories(dominantTrack), [dominantTrack]);

  const teamMeddicAverages = useMemo(() => {
    if (!users.length || !roleplays.length) return null;
    
    const categoryTotals: Record<string, { passed: number; total: number }> = {};
    activeCategories.forEach(cat => {
      categoryTotals[cat.key] = { passed: 0, total: 0 };
    });

    roleplays.forEach(rp => {
      const status = rp.meddicStatus as MeddicStatus | null;
      if (status && typeof status === 'object' && 'metrics' in status) {
        activeCategories.forEach(cat => {
          categoryTotals[cat.key].total++;
          if (status[cat.key as keyof MeddicStatus]) {
            categoryTotals[cat.key].passed++;
          }
        });
      }
    });

    const averages: { key: string; label: string; percentage: number }[] = activeCategories.map(cat => ({
      key: cat.key,
      label: cat.label,
      percentage: categoryTotals[cat.key].total > 0 
        ? Math.round((categoryTotals[cat.key].passed / categoryTotals[cat.key].total) * 100)
        : 0
    }));

    return averages;
  }, [users, roleplays, activeCategories]);

  const trackAverages = useMemo(() => {
    const computeAverages = (trackRoleplays: Roleplay[], categories: typeof MEDDIC_CATEGORIES | typeof MEDDPIC_CATEGORIES) => {
      const categoryTotals: Record<string, { passed: number; total: number }> = {};
      categories.forEach(cat => {
        categoryTotals[cat.key] = { passed: 0, total: 0 };
      });

      trackRoleplays.forEach(rp => {
        const status = rp.meddicStatus as MeddicStatus | null;
        if (status && typeof status === 'object' && 'metrics' in status) {
          categories.forEach(cat => {
            categoryTotals[cat.key].total++;
            if (status[cat.key as keyof MeddicStatus]) {
              categoryTotals[cat.key].passed++;
            }
          });
        }
      });

      return categories.map(cat => ({
        key: cat.key,
        label: cat.label,
        percentage: categoryTotals[cat.key].total > 0 
          ? Math.round((categoryTotals[cat.key].passed / categoryTotals[cat.key].total) * 100)
          : 0,
        total: categoryTotals[cat.key].total
      }));
    };

    const k12Roleplays = roleplays.filter(r => r.track === "k12" || !r.track);
    const enterpriseRoleplays = roleplays.filter(r => r.track === "enterprise");

    return {
      k12: computeAverages(k12Roleplays, MEDDIC_CATEGORIES),
      enterprise: computeAverages(enterpriseRoleplays, MEDDPIC_CATEGORIES)
    };
  }, [roleplays]);

  // Track-specific lowest category based on selectedTrackView
  const trackLowestCategory = useMemo(() => {
    const averages = selectedTrackView === "k12" 
      ? trackAverages.k12 
      : trackAverages.enterprise;
    
    if (!averages || averages.length === 0) return null;
    
    // Filter out categories with no data
    const categoriesWithData = averages.filter(cat => cat.total > 0);
    if (categoriesWithData.length === 0) return null;
    
    return categoriesWithData.reduce((min, cat) => 
      cat.percentage < min.percentage ? cat : min
    );
  }, [trackAverages, selectedTrackView]);

  const fetchAIInsight = async () => {
    if (!trackLowestCategory) return;
    
    setIsLoadingInsight(true);
    try {
      const response = await apiRequest("POST", "/api/manager/insight", {
        lowestCategory: trackLowestCategory.key,
        categoryScore: trackLowestCategory.percentage,
        track: selectedTrackView
      });
      const data = await response.json();
      setAiInsight(data);
    } catch (error) {
      console.error("Failed to fetch AI insight:", error);
      setAiInsight({
        category: trackLowestCategory.key,
        score: trackLowestCategory.percentage,
        insight: getFallbackTip(trackLowestCategory.key, selectedTrackView),
        fallbackTip: getFallbackTip(trackLowestCategory.key, selectedTrackView)
      });
    } finally {
      setIsLoadingInsight(false);
    }
  };

  // Clear insight when track changes
  useEffect(() => {
    setAiInsight(null);
  }, [selectedTrackView]);

  const getFallbackTip = (category: string, track: string): string => {
    const tips: Record<string, string> = {
      metrics: "Your team is struggling to quantify the value proposition. Remind them to always ask: 'What would a 10% improvement in [outcome] mean for your budget?'",
      economic_buyer: "Your team isn't reaching the economic buyer. Coach them to ask: 'Who controls the discretionary budget for initiatives like this?' early in discovery.",
      decision_criteria: "Your team needs to better understand evaluation criteria. Train them to ask: 'What would a successful pilot look like?'",
      decision_process: track === "k12" 
        ? "Your team is struggling with EdTech procurement timelines. Remind them to ask about the March Board Approval window for the upcoming school year."
        : "Your team needs to map enterprise buying processes. Coach them to ask: 'Walk me through how you've purchased similar solutions before.'",
      paper_process: "Your team is struggling with contract and procurement processes. Coach them to ask: 'What does your legal review timeline typically look like, and who needs to sign off on the MSA?'",
      identify_pain: "Your team isn't digging deep enough into pain points. Train them to use the 3-Why technique to get to the real pain.",
      champion: "Your team isn't cultivating champions. Remind them to ask: 'If you loved this solution, who else would you need to convince?'"
    };
    return tips[category] || tips.decision_process;
  };

  useEffect(() => {
    if (trackLowestCategory && !aiInsight && !isLoadingInsight) {
      fetchAIInsight();
    }
  }, [trackLowestCategory, aiInsight]);

  if (usersLoading || roleplaysLoading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <p className="text-muted-foreground">Loading team data...</p>
      </div>
    );
  }

  // Filter data based on selected track view
  const filteredRoleplays = roleplays.filter(r => 
    selectedTrackView === "k12" 
      ? (r.track === "k12" || !r.track) 
      : r.track === "enterprise"
  );
  const filteredUsers = users.filter(u => u.preferredTrack === selectedTrackView);
  
  const totalUsers = filteredUsers.length;
  const completedDiagnostics = filteredUsers.filter((u) => u.diagnosticCompleted).length;
  const totalSessions = filteredRoleplays.length;
  
  const sessionsWithScores = filteredRoleplays.filter((r) => r.score !== null && r.score > 0);
  const avgScore = sessionsWithScores.length > 0
    ? Math.round(sessionsWithScores.reduce((sum, r) => sum + (r.score || 0), 0) / sessionsWithScores.length)
    : 0;
  
  const currentCategories = selectedTrackView === "enterprise" ? MEDDPIC_CATEGORIES : MEDDIC_CATEGORIES;
  const frameworkName = selectedTrackView === "enterprise" ? "MEDDPIC" : "MEDDIC";

  const userStats = users.map((user) => {
    const userRoleplays = roleplays.filter((r) => r.userId === user.id);
    const scores = userRoleplays.filter((r) => r.score !== null).map((r) => r.score || 0);
    
    // Use the user's preferred track to determine which categories to track
    const userTrack = user.preferredTrack || "k12";
    const userCategories = getCategories(userTrack);
    
    const meddicScores: Record<string, { total: number; passed: number }> = {};
    // Initialize all possible categories (both MEDDIC and MEDDPIC)
    [...MEDDIC_CATEGORIES, ...MEDDPIC_CATEGORIES].forEach(cat => {
      meddicScores[cat.key] = { total: 0, passed: 0 };
    });

    userRoleplays.forEach((rp) => {
      const status = rp.meddicStatus as MeddicStatus | null;
      const rpTrack = rp.track || "k12";
      const rpCategories = getCategories(rpTrack);
      
      if (status && typeof status === 'object' && 'metrics' in status) {
        // Count only the categories relevant to this roleplay's track
        rpCategories.forEach(cat => {
          meddicScores[cat.key].total++;
          if (status[cat.key as keyof MeddicStatus]) {
            meddicScores[cat.key].passed++;
          }
        });
      }
    });

    const meddicPercentages: Record<string, number> = {};
    // Calculate percentages for all categories
    [...MEDDIC_CATEGORIES, ...MEDDPIC_CATEGORIES].forEach(cat => {
      const { total, passed } = meddicScores[cat.key];
      meddicPercentages[cat.key] = total > 0 ? Math.round((passed / total) * 100) : 0;
    });
    
    return {
      ...user,
      userTrack,
      userCategories,
      sessionsCompleted: userRoleplays.length,
      averageScore: scores.length > 0 ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : 0,
      meddicPercentages,
      k12SessionCount: userRoleplays.filter(r => r.track === "k12" || !r.track).length,
      enterpriseSessionCount: userRoleplays.filter(r => r.track === "enterprise").length,
    };
  });

  // Sorted user stats based on selected sort option
  const sortedUserStats = useMemo(() => {
    const sorted = [...userStats];
    
    switch (heatmapSortBy) {
      case "alphabetical":
        sorted.sort((a, b) => (a.name || "").localeCompare(b.name || ""));
        break;
      case "performance":
        // Sort by overall average of all skill percentages (descending)
        sorted.sort((a, b) => {
          const aAvg = Object.values(a.meddicPercentages).reduce((sum, v) => sum + v, 0) / Object.keys(a.meddicPercentages).length;
          const bAvg = Object.values(b.meddicPercentages).reduce((sum, v) => sum + v, 0) / Object.keys(b.meddicPercentages).length;
          return bAvg - aAvg;
        });
        break;
      case "sessions":
        sorted.sort((a, b) => b.sessionsCompleted - a.sessionsCompleted);
        break;
      case "average":
        sorted.sort((a, b) => b.averageScore - a.averageScore);
        break;
      case "metrics":
      case "economic_buyer":
      case "decision_criteria":
      case "decision_process":
      case "paper_process":
      case "identify_pain":
      case "champion":
        // Sort by specific skill (descending)
        sorted.sort((a, b) => (b.meddicPercentages[heatmapSortBy] || 0) - (a.meddicPercentages[heatmapSortBy] || 0));
        break;
    }
    
    return sorted;
  }, [userStats, heatmapSortBy]);

  const HEATMAP_DISPLAY_LIMIT = 10;

  const teamMeddicWeaknesses: { category: string; percentage: number; scenario: string }[] = [];
  activeCategories.forEach(cat => {
    const allUserPercentages = userStats.map(u => u.meddicPercentages[cat.key]);
    const avgPercentage = allUserPercentages.length > 0 
      ? Math.round(allUserPercentages.reduce((a, b) => a + b, 0) / allUserPercentages.length)
      : 0;
    
    if (avgPercentage < 50) {
      const failingUsers = userStats.filter(u => u.meddicPercentages[cat.key] < 50);
      const failPercentage = Math.round((failingUsers.length / Math.max(userStats.length, 1)) * 100);
      
      const failingRoleplays = roleplays.filter(rp => {
        const status = rp.meddicStatus as MeddicStatus | null;
        return status && typeof status === 'object' && !status[cat.key as keyof MeddicStatus];
      });
      
      const trackCounts: Record<string, number> = {};
      failingRoleplays.forEach(rp => {
        const track = rp.track || "k12";
        trackCounts[track] = (trackCounts[track] || 0) + 1;
      });
      
      let scenario = "K-12 scenario";
      let maxCount = 0;
      Object.entries(trackCounts).forEach(([track, count]) => {
        if (count > maxCount) {
          maxCount = count;
          if (track === "enterprise") {
            scenario = "Enterprise/Higher-Ed scenario";
          } else {
            scenario = "K-12 scenario";
          }
        }
      });
      
      teamMeddicWeaknesses.push({
        category: cat.label,
        percentage: failPercentage,
        scenario,
      });
    }
  });

  const recentSessions = [...roleplays]
    .sort((a, b) => {
      const dateA = a.createdAt ? new Date(a.createdAt).getTime() : 0;
      const dateB = b.createdAt ? new Date(b.createdAt).getTime() : 0;
      return dateB - dateA;
    })
    .slice(0, 10);

  const chartData: { date: string; score: number }[] = [];
  
  for (let i = 29; i >= 0; i--) {
    const date = subDays(new Date(), i);
    const dateStr = format(date, "yyyy-MM-dd");
    
    const dayRoleplays = roleplays.filter(r => {
      if (!r.createdAt || r.score === null) return false;
      const rpDate = format(new Date(r.createdAt), "yyyy-MM-dd");
      return rpDate === dateStr;
    });
    
    if (dayRoleplays.length > 0) {
      const dayAvg = Math.round(dayRoleplays.reduce((sum, r) => sum + (r.score || 0), 0) / dayRoleplays.length);
      chartData.push({
        date: format(date, "MMM dd"),
        score: dayAvg,
      });
    }
  }

  const getHeatmapColor = (percentage: number) => {
    if (percentage >= 70) return "bg-green-500 text-white";
    if (percentage >= 40) return "bg-yellow-500 text-black";
    return "bg-red-500 text-white";
  };

  const generateCoachingReport = () => {
    let report = "SALES DOJO - COACHING REPORT\n";
    report += "Generated: " + format(new Date(), "MMMM dd, yyyy") + "\n";
    report += "=" .repeat(50) + "\n\n";

    report += "EXECUTIVE SUMMARY\n";
    report += "-".repeat(30) + "\n";
    report += `Team Size: ${totalUsers} members\n`;
    report += `Total Practice Sessions: ${totalSessions}\n`;
    report += `Average MEDDIC Score: ${avgScore}%\n`;
    report += `Diagnostics Completed: ${completedDiagnostics}/${totalUsers}\n\n`;

    report += "TEAM SKILL HEATMAP\n";
    report += "-".repeat(30) + "\n";
    userStats.forEach(user => {
      report += `\n${user.name} (${user.baselineLevel} - ${user.preferredTrack === "k12" ? "K-12" : "Enterprise"}):\n`;
      activeCategories.forEach(cat => {
        const pct = user.meddicPercentages[cat.key];
        const status = pct >= 70 ? "STRONG" : pct >= 40 ? "NEEDS WORK" : "CRITICAL";
        report += `  ${cat.label}: ${pct}% [${status}]\n`;
      });
    });

    report += "\n\nDEAL RISK ALERTS\n";
    report += "-".repeat(30) + "\n";
    if (teamMeddicWeaknesses.length === 0) {
      report += "No critical weaknesses detected. Team is performing well across all MEDDIC categories.\n";
    } else {
      teamMeddicWeaknesses.forEach(weakness => {
        report += `WARNING: ${weakness.percentage}% of team failing ${weakness.category} in ${weakness.scenario}\n`;
      });
    }

    report += "\n\nCOACHING RECOMMENDATIONS\n";
    report += "-".repeat(30) + "\n";
    
    const criticalAreas = teamMeddicWeaknesses.filter(w => w.percentage >= 60);
    if (criticalAreas.length > 0) {
      report += "\nIMEDIATE FOCUS AREAS:\n";
      criticalAreas.forEach(area => {
        report += `- Schedule team workshop on ${area.category}\n`;
        report += `  Consider role-playing exercises focused on ${area.scenario}\n`;
      });
    }

    const needsImprovement = userStats.filter(u => u.averageScore < 50);
    if (needsImprovement.length > 0) {
      report += "\nINDIVIDUAL COACHING NEEDED:\n";
      needsImprovement.forEach(user => {
        const weakestCategory = activeCategories.reduce((min, cat) => 
          user.meddicPercentages[cat.key] < user.meddicPercentages[min.key] ? cat : min
        );
        report += `- ${user.name}: Focus 1-on-1 on ${weakestCategory.label} (currently ${user.meddicPercentages[weakestCategory.key]}%)\n`;
      });
    }

    report += "\n\nRECENT ACTIVITY\n";
    report += "-".repeat(30) + "\n";
    recentSessions.slice(0, 5).forEach(session => {
      const user = users.find(u => u.id === session.userId);
      const userName = user?.name || "Unknown";
      const date = session.createdAt ? format(new Date(session.createdAt), "MMM dd") : "N/A";
      report += `${date}: ${userName} practiced with ${session.persona || "Unknown"} - Score: ${session.score || 0}%\n`;
    });

    report += "\n\n" + "=".repeat(50) + "\n";
    report += "End of Report\n";

    const blob = new Blob([report], { type: "text/plain" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `coaching-report-${format(new Date(), "yyyy-MM-dd")}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="min-h-screen bg-background pt-20 px-6 pb-6 md:p-6">
      <div className="max-w-7xl mx-auto space-y-6">
        <div className="flex items-center justify-between gap-4 flex-wrap">
          <div className="flex items-center gap-4">
            <Link href="/dashboard">
              <Button variant="ghost" size="icon" data-testid="button-back">
                <ArrowLeft className="h-5 w-5" />
              </Button>
            </Link>
            <div>
              <h1 className="text-2xl font-bold" data-testid="text-manager-title">Manager Dashboard</h1>
              <p className="text-muted-foreground">
                {selectedTrackView === "k12" ? "K-12 Track (MEDDIC)" : "Enterprise Track (MEDDPIC)"} Performance
              </p>
            </div>
          </div>
          
          <div className="flex items-center gap-3">
            {/* Page-Level Track Toggle */}
            <div className="flex items-center gap-1 p-1 bg-muted rounded-lg" data-testid="track-toggle">
              <Button
                variant={selectedTrackView === "k12" ? "default" : "ghost"}
                size="sm"
                onClick={() => setSelectedTrackView("k12")}
                className="gap-2"
                data-testid="button-toggle-k12"
              >
                <GraduationCap className="h-4 w-4" />
                K-12
              </Button>
              <Button
                variant={selectedTrackView === "enterprise" ? "default" : "ghost"}
                size="sm"
                onClick={() => setSelectedTrackView("enterprise")}
                className="gap-2"
                data-testid="button-toggle-enterprise"
              >
                <Building2 className="h-4 w-4" />
                Enterprise
              </Button>
            </div>
            
            <Button onClick={generateCoachingReport} data-testid="button-export-report">
              <Download className="h-4 w-4 mr-2" />
              Download Report
            </Button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <Card>
            <CardContent className="pt-6">
              <div className="flex items-center gap-4">
                <div className="p-3 rounded-full bg-primary/10">
                  <Users className="h-6 w-6 text-primary" />
                </div>
                <div>
                  <p className="text-2xl font-bold" data-testid="text-total-users">{totalUsers}</p>
                  <p className="text-sm text-muted-foreground">Team Members</p>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="pt-6">
              <div className="flex items-center gap-4">
                <div className="p-3 rounded-full bg-green-500/10">
                  <Target className="h-6 w-6 text-green-600" />
                </div>
                <div>
                  <p className="text-2xl font-bold" data-testid="text-total-sessions">{totalSessions}</p>
                  <p className="text-sm text-muted-foreground">Total Sessions</p>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="pt-6">
              <div className="flex items-center gap-4">
                <div className="p-3 rounded-full bg-blue-500/10">
                  <Award className="h-6 w-6 text-blue-600" />
                </div>
                <div>
                  <p className="text-2xl font-bold" data-testid="text-avg-score">{avgScore}%</p>
                  <p className="text-sm text-muted-foreground">Avg {frameworkName} Score</p>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="pt-6">
              <div className="flex items-center gap-4">
                <div className="p-3 rounded-full bg-purple-500/10">
                  <TrendingUp className="h-6 w-6 text-purple-600" />
                </div>
                <div>
                  <p className="text-2xl font-bold" data-testid="text-diagnostics-completed">{completedDiagnostics}</p>
                  <p className="text-sm text-muted-foreground">Diagnostics Done</p>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        {trackLowestCategory && (
          <Card className="border-primary/30 bg-gradient-to-r from-primary/5 to-transparent">
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between gap-4 flex-wrap">
                <div className="flex items-center gap-2">
                  <div className={`p-2 rounded-lg ${selectedTrackView === "k12" ? "bg-blue-500/10" : "bg-purple-500/10"}`}>
                    <Sparkles className={`h-5 w-5 ${selectedTrackView === "k12" ? "text-blue-600" : "text-purple-600"}`} />
                  </div>
                  <div>
                    <CardTitle className="text-lg">AI Manager Insight ({frameworkName})</CardTitle>
                    <CardDescription>
                      Personalized coaching for {selectedTrackView === "k12" ? "K-12" : "Enterprise"} track performance
                    </CardDescription>
                  </div>
                </div>
                <Button 
                  variant="ghost" 
                  size="icon" 
                  onClick={fetchAIInsight}
                  disabled={isLoadingInsight}
                  data-testid="button-refresh-insight"
                >
                  <RefreshCw className={`h-4 w-4 ${isLoadingInsight ? "animate-spin" : ""}`} />
                </Button>
              </div>
            </CardHeader>
            <CardContent>
              <div className="space-y-4">
                <div className="flex items-center gap-3">
                  <Badge variant="destructive" className="text-sm">
                    Lowest: {trackLowestCategory.label}
                  </Badge>
                  <span className="text-sm text-muted-foreground">
                    Team average: {trackLowestCategory.percentage}%
                  </span>
                </div>
                
                {isLoadingInsight ? (
                  <div className="flex items-center gap-2 text-muted-foreground p-4 rounded-lg bg-muted/50">
                    <RefreshCw className="h-4 w-4 animate-spin" />
                    <span>Generating personalized coaching insight...</span>
                  </div>
                ) : aiInsight ? (
                  <div 
                    className="p-4 rounded-lg bg-primary/5 border border-primary/10"
                    data-testid="text-ai-insight"
                  >
                    <p className="text-sm leading-relaxed">{aiInsight.insight}</p>
                  </div>
                ) : (
                  <div className="p-4 rounded-lg bg-muted/50 text-muted-foreground">
                    <p className="text-sm">Click refresh to generate an AI coaching insight.</p>
                  </div>
                )}
              </div>
            </CardContent>
          </Card>
        )}

        {/* Track Performance Overview - Shows selected track */}
        <Card data-testid={`card-${selectedTrackView}-performance`}>
          <CardHeader className="pb-3">
            <div className="flex items-center gap-3">
              <div className={`p-2 rounded-lg ${selectedTrackView === "k12" ? "bg-blue-500/10" : "bg-purple-500/10"}`}>
                {selectedTrackView === "k12" ? (
                  <GraduationCap className="h-5 w-5 text-blue-600" />
                ) : (
                  <Building2 className="h-5 w-5 text-purple-600" />
                )}
              </div>
              <div>
                <CardTitle className="text-lg">{frameworkName} Criteria Performance</CardTitle>
                <CardDescription>
                  Team averages across all {frameworkName} criteria
                </CardDescription>
              </div>
            </div>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
              {(selectedTrackView === "k12" ? trackAverages.k12 : trackAverages.enterprise).map((cat) => (
                <div 
                  key={cat.key}
                  className="flex flex-col items-center p-4 rounded-lg bg-muted/50"
                  data-testid={`${selectedTrackView}-stat-${cat.key}`}
                >
                  <span className="text-xs text-muted-foreground mb-1 text-center">{cat.label}</span>
                  <span className={`text-2xl font-bold ${
                    cat.percentage >= 70 ? 'text-green-600' :
                    cat.percentage >= 40 ? 'text-yellow-600' : 'text-red-600'
                  }`}>
                    {cat.total > 0 ? `${cat.percentage}%` : '—'}
                  </span>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        {/* Team Skill Heatmap */}
        <Card className="cursor-pointer hover-elevate" onClick={() => setHeatmapExpanded(true)} data-testid="card-team-skill-heatmap">
          <CardHeader>
            <div className="flex items-center justify-between gap-3 flex-wrap">
              <div className="flex items-center gap-3">
                <div className={`p-2 rounded-lg ${selectedTrackView === "k12" ? "bg-blue-500/10" : "bg-purple-500/10"}`}>
                  {selectedTrackView === "k12" ? (
                    <GraduationCap className="h-5 w-5 text-blue-600" />
                  ) : (
                    <Building2 className="h-5 w-5 text-purple-600" />
                  )}
                </div>
                <div>
                  <CardTitle>Team Skill Heatmap</CardTitle>
                  <CardDescription>
                    {frameworkName} performance by rep (Red: below 40%, Yellow: 40-70%, Green: above 70%)
                  </CardDescription>
                </div>
              </div>
              <div className="flex items-center gap-2" onClick={(e) => e.stopPropagation()}>
                <Select value={heatmapSortBy} onValueChange={(v) => setHeatmapSortBy(v as HeatmapSortOption)}>
                  <SelectTrigger className="w-[160px]" data-testid="select-heatmap-sort">
                    <SelectValue placeholder="Sort by..." />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="alphabetical">Alphabetical</SelectItem>
                    <SelectItem value="performance">Performance</SelectItem>
                    <SelectItem value="sessions">Sessions</SelectItem>
                    <SelectItem value="average">Average Score</SelectItem>
                    <SelectItem value="metrics">Metrics</SelectItem>
                    <SelectItem value="economic_buyer">Economic Buyer</SelectItem>
                    <SelectItem value="decision_criteria">Decision Criteria</SelectItem>
                    <SelectItem value="decision_process">Decision Process</SelectItem>
                    {selectedTrackView === "enterprise" && (
                      <SelectItem value="paper_process">Paper Process</SelectItem>
                    )}
                    <SelectItem value="identify_pain">Identify Pain</SelectItem>
                    <SelectItem value="champion">Champion</SelectItem>
                  </SelectContent>
                </Select>
                <Button variant="ghost" size="icon" data-testid="button-expand-heatmap">
                  <Expand className="h-4 w-4" />
                </Button>
              </div>
            </div>
          </CardHeader>
          <CardContent>
            {sortedUserStats.length === 0 ? (
              <p className="text-muted-foreground text-center py-8">
                No team members yet. Have your team take the diagnostic test to get started.
              </p>
            ) : (
              <>
                <div className="overflow-x-auto max-h-[400px] overflow-y-auto">
                  {selectedTrackView === "k12" ? (
                    <table className="w-full" data-testid="table-skill-heatmap-k12">
                      <thead className="sticky top-0 bg-card z-10">
                        <tr className="border-b">
                          <th className="text-left p-3 font-medium">Rep</th>
                          {MEDDIC_CATEGORIES.map(cat => (
                            <th key={cat.key} className="text-center p-3 font-medium text-sm">
                              {cat.label}
                            </th>
                          ))}
                          <th className="text-center p-3 font-medium">Sessions</th>
                          <th className="text-center p-3 font-medium">Avg</th>
                        </tr>
                      </thead>
                      <tbody>
                        {sortedUserStats.filter(u => u.userTrack === "k12" || u.k12SessionCount > 0).length === 0 ? (
                          <tr>
                            <td colSpan={MEDDIC_CATEGORIES.length + 3} className="p-8 text-center text-muted-foreground">
                              No K-12 sessions recorded yet.
                            </td>
                          </tr>
                        ) : (
                          sortedUserStats
                            .filter(u => u.userTrack === "k12" || u.k12SessionCount > 0)
                            .slice(0, HEATMAP_DISPLAY_LIMIT)
                            .map((user) => (
                              <tr key={user.id} className="border-b" data-testid={`row-heatmap-k12-${user.id}`}>
                                <td className="p-3">
                                  <div>
                                    <p className="font-medium">{user.name}</p>
                                    <p className="text-xs text-muted-foreground">
                                      {user.baselineLevel}
                                    </p>
                                  </div>
                                </td>
                                {MEDDIC_CATEGORIES.map(cat => {
                                  const pct = user.meddicPercentages[cat.key] || 0;
                                  return (
                                    <td key={cat.key} className="p-2 text-center">
                                      <div 
                                        className={`inline-block px-3 py-1 rounded-md text-sm font-medium ${getHeatmapColor(pct)}`}
                                        data-testid={`cell-k12-${user.id}-${cat.key}`}
                                      >
                                        {pct}%
                                      </div>
                                    </td>
                                  );
                                })}
                                <td className="p-2 text-center">
                                  <Badge variant="secondary">{user.k12SessionCount}</Badge>
                                </td>
                                <td className="p-2 text-center">
                                  <Badge variant="outline">{user.averageScore}%</Badge>
                                </td>
                              </tr>
                            ))
                        )}
                      </tbody>
                    </table>
                  ) : (
                    <table className="w-full" data-testid="table-skill-heatmap-enterprise">
                      <thead className="sticky top-0 bg-card z-10">
                        <tr className="border-b">
                          <th className="text-left p-3 font-medium">Rep</th>
                          {MEDDPIC_CATEGORIES.map(cat => (
                            <th key={cat.key} className="text-center p-3 font-medium text-sm">
                              {cat.label}
                            </th>
                          ))}
                          <th className="text-center p-3 font-medium">Sessions</th>
                          <th className="text-center p-3 font-medium">Avg</th>
                        </tr>
                      </thead>
                      <tbody>
                        {sortedUserStats.filter(u => u.userTrack === "enterprise" || u.enterpriseSessionCount > 0).length === 0 ? (
                          <tr>
                            <td colSpan={MEDDPIC_CATEGORIES.length + 3} className="p-8 text-center text-muted-foreground">
                              No Enterprise sessions recorded yet.
                            </td>
                          </tr>
                        ) : (
                          sortedUserStats
                            .filter(u => u.userTrack === "enterprise" || u.enterpriseSessionCount > 0)
                            .slice(0, HEATMAP_DISPLAY_LIMIT)
                            .map((user) => (
                              <tr key={user.id} className="border-b" data-testid={`row-heatmap-enterprise-${user.id}`}>
                                <td className="p-3">
                                  <div>
                                    <p className="font-medium">{user.name}</p>
                                    <p className="text-xs text-muted-foreground">
                                      {user.baselineLevel}
                                    </p>
                                  </div>
                                </td>
                                {MEDDPIC_CATEGORIES.map(cat => {
                                  const pct = user.meddicPercentages[cat.key] || 0;
                                  return (
                                    <td key={cat.key} className="p-2 text-center">
                                      <div 
                                        className={`inline-block px-3 py-1 rounded-md text-sm font-medium ${getHeatmapColor(pct)}`}
                                        data-testid={`cell-enterprise-${user.id}-${cat.key}`}
                                      >
                                        {pct}%
                                      </div>
                                    </td>
                                  );
                                })}
                                <td className="p-2 text-center">
                                  <Badge variant="secondary">{user.enterpriseSessionCount}</Badge>
                                </td>
                                <td className="p-2 text-center">
                                  <Badge variant="outline">{user.averageScore}%</Badge>
                                </td>
                              </tr>
                            ))
                        )}
                      </tbody>
                    </table>
                  )}
                </div>
                {(() => {
                  const filteredCount = selectedTrackView === "k12" 
                    ? sortedUserStats.filter(u => u.userTrack === "k12" || u.k12SessionCount > 0).length
                    : sortedUserStats.filter(u => u.userTrack === "enterprise" || u.enterpriseSessionCount > 0).length;
                  return filteredCount > HEATMAP_DISPLAY_LIMIT && (
                    <div className="text-center pt-4 border-t mt-4">
                      <p className="text-sm text-muted-foreground">
                        Showing {HEATMAP_DISPLAY_LIMIT} of {filteredCount} team members. Click to view all.
                      </p>
                    </div>
                  );
                })()}
              </>
            )}
          </CardContent>
        </Card>

        {/* Expanded Heatmap Dialog */}
        <Dialog open={heatmapExpanded} onOpenChange={setHeatmapExpanded}>
          <DialogContent className="max-w-6xl max-h-[90vh] overflow-hidden flex flex-col">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <Users className="h-5 w-5" />
                Team Skill Heatmap - Full View
              </DialogTitle>
              <DialogDescription>
                {frameworkName} performance by rep (Red: below 40%, Yellow: 40-70%, Green: above 70%)
              </DialogDescription>
            </DialogHeader>
            <div className="flex items-center gap-2 pb-4">
              <Select value={heatmapSortBy} onValueChange={(v) => setHeatmapSortBy(v as HeatmapSortOption)}>
                <SelectTrigger className="w-[180px]" data-testid="select-heatmap-sort-dialog">
                  <SelectValue placeholder="Sort by..." />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="alphabetical">Alphabetical</SelectItem>
                  <SelectItem value="performance">Performance</SelectItem>
                  <SelectItem value="sessions">Sessions</SelectItem>
                  <SelectItem value="average">Average Score</SelectItem>
                  <SelectItem value="metrics">Metrics</SelectItem>
                  <SelectItem value="economic_buyer">Economic Buyer</SelectItem>
                  <SelectItem value="decision_criteria">Decision Criteria</SelectItem>
                  <SelectItem value="decision_process">Decision Process</SelectItem>
                  {selectedTrackView === "enterprise" && (
                    <SelectItem value="paper_process">Paper Process</SelectItem>
                  )}
                  <SelectItem value="identify_pain">Identify Pain</SelectItem>
                  <SelectItem value="champion">Champion</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="flex-1 overflow-auto">
              {selectedTrackView === "k12" ? (
                <table className="w-full" data-testid="table-skill-heatmap-k12-expanded">
                  <thead className="sticky top-0 bg-background z-10">
                    <tr className="border-b">
                      <th className="text-left p-3 font-medium">Rep</th>
                      {MEDDIC_CATEGORIES.map(cat => (
                        <th key={cat.key} className="text-center p-3 font-medium text-sm">
                          {cat.label}
                        </th>
                      ))}
                      <th className="text-center p-3 font-medium">Sessions</th>
                      <th className="text-center p-3 font-medium">Avg</th>
                    </tr>
                  </thead>
                  <tbody>
                    {sortedUserStats.filter(u => u.userTrack === "k12" || u.k12SessionCount > 0).length === 0 ? (
                      <tr>
                        <td colSpan={MEDDIC_CATEGORIES.length + 3} className="p-8 text-center text-muted-foreground">
                          No K-12 sessions recorded yet.
                        </td>
                      </tr>
                    ) : (
                      sortedUserStats
                        .filter(u => u.userTrack === "k12" || u.k12SessionCount > 0)
                        .map((user) => (
                          <tr key={user.id} className="border-b" data-testid={`row-heatmap-k12-expanded-${user.id}`}>
                            <td className="p-3">
                              <div>
                                <p className="font-medium">{user.name}</p>
                                <p className="text-xs text-muted-foreground">
                                  {user.baselineLevel}
                                </p>
                              </div>
                            </td>
                            {MEDDIC_CATEGORIES.map(cat => {
                              const pct = user.meddicPercentages[cat.key] || 0;
                              return (
                                <td key={cat.key} className="p-2 text-center">
                                  <div 
                                    className={`inline-block px-3 py-1 rounded-md text-sm font-medium ${getHeatmapColor(pct)}`}
                                  >
                                    {pct}%
                                  </div>
                                </td>
                              );
                            })}
                            <td className="p-2 text-center">
                              <Badge variant="secondary">{user.k12SessionCount}</Badge>
                            </td>
                            <td className="p-2 text-center">
                              <Badge variant="outline">{user.averageScore}%</Badge>
                            </td>
                          </tr>
                        ))
                    )}
                  </tbody>
                </table>
              ) : (
                <table className="w-full" data-testid="table-skill-heatmap-enterprise-expanded">
                  <thead className="sticky top-0 bg-background z-10">
                    <tr className="border-b">
                      <th className="text-left p-3 font-medium">Rep</th>
                      {MEDDPIC_CATEGORIES.map(cat => (
                        <th key={cat.key} className="text-center p-3 font-medium text-sm">
                          {cat.label}
                        </th>
                      ))}
                      <th className="text-center p-3 font-medium">Sessions</th>
                      <th className="text-center p-3 font-medium">Avg</th>
                    </tr>
                  </thead>
                  <tbody>
                    {sortedUserStats.filter(u => u.userTrack === "enterprise" || u.enterpriseSessionCount > 0).length === 0 ? (
                      <tr>
                        <td colSpan={MEDDPIC_CATEGORIES.length + 3} className="p-8 text-center text-muted-foreground">
                          No Enterprise sessions recorded yet.
                        </td>
                      </tr>
                    ) : (
                      sortedUserStats
                        .filter(u => u.userTrack === "enterprise" || u.enterpriseSessionCount > 0)
                        .map((user) => (
                          <tr key={user.id} className="border-b" data-testid={`row-heatmap-enterprise-expanded-${user.id}`}>
                            <td className="p-3">
                              <div>
                                <p className="font-medium">{user.name}</p>
                                <p className="text-xs text-muted-foreground">
                                  {user.baselineLevel}
                                </p>
                              </div>
                            </td>
                            {MEDDPIC_CATEGORIES.map(cat => {
                              const pct = user.meddicPercentages[cat.key] || 0;
                              return (
                                <td key={cat.key} className="p-2 text-center">
                                  <div 
                                    className={`inline-block px-3 py-1 rounded-md text-sm font-medium ${getHeatmapColor(pct)}`}
                                  >
                                    {pct}%
                                  </div>
                                </td>
                              );
                            })}
                            <td className="p-2 text-center">
                              <Badge variant="secondary">{user.enterpriseSessionCount}</Badge>
                            </td>
                            <td className="p-2 text-center">
                              <Badge variant="outline">{user.averageScore}%</Badge>
                            </td>
                          </tr>
                        ))
                    )}
                  </tbody>
                </table>
              )}
            </div>
          </DialogContent>
        </Dialog>

        {teamMeddicWeaknesses.length > 0 && (
          <Card className="border-yellow-500/50">
            <CardHeader className="pb-3">
              <div className="flex items-center gap-2">
                <AlertTriangle className="h-5 w-5 text-yellow-500" />
                <CardTitle className="text-lg">Deal Risk Alerts</CardTitle>
              </div>
              <CardDescription>Common weaknesses detected across your team</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="space-y-2">
                {teamMeddicWeaknesses.map((weakness, idx) => (
                  <div 
                    key={idx} 
                    className="flex items-start gap-3 p-3 rounded-md bg-yellow-500/10"
                    data-testid={`alert-weakness-${idx}`}
                  >
                    <AlertTriangle className="h-4 w-4 text-yellow-600 mt-0.5 flex-shrink-0" />
                    <p className="text-sm">
                      <span className="font-medium">Warning:</span> {weakness.percentage}% of your team is failing to address{" "}
                      <span className="font-semibold">{weakness.category}</span> in the {weakness.scenario}.
                    </p>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <Card>
            <CardHeader>
              <div className="flex items-center gap-2">
                <TrendingUp className="h-5 w-5 text-muted-foreground" />
                <CardTitle>Team Score Trend</CardTitle>
              </div>
              <CardDescription>Average team score over the last 30 days</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="h-64" data-testid="chart-score-trend">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={chartData}>
                    <CartesianGrid strokeDasharray="3 3" className="stroke-muted" />
                    <XAxis 
                      dataKey="date" 
                      tick={{ fontSize: 12 }}
                      tickLine={false}
                      axisLine={false}
                      interval="preserveStartEnd"
                    />
                    <YAxis 
                      domain={[0, 100]}
                      tick={{ fontSize: 12 }}
                      tickLine={false}
                      axisLine={false}
                    />
                    <Tooltip 
                      contentStyle={{ 
                        backgroundColor: "hsl(var(--card))",
                        border: "1px solid hsl(var(--border))",
                        borderRadius: "8px",
                      }}
                      formatter={(value: number) => [`${value}%`, "Score"]}
                    />
                    <Line 
                      type="monotone" 
                      dataKey="score" 
                      stroke="hsl(var(--primary))" 
                      strokeWidth={2}
                      dot={false}
                      activeDot={{ r: 4 }}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <div className="flex items-center gap-2">
                <Activity className="h-5 w-5 text-muted-foreground" />
                <CardTitle>Activity Feed</CardTitle>
              </div>
              <CardDescription>Recent practice sessions across your team</CardDescription>
            </CardHeader>
            <CardContent>
              {recentSessions.length === 0 ? (
                <p className="text-muted-foreground text-center py-8">
                  No sessions yet. Encourage your team to start practicing!
                </p>
              ) : (
                <div className="space-y-3 max-h-64 overflow-y-auto">
                  {recentSessions.map((session, idx) => {
                    const user = users.find(u => u.id === session.userId);
                    return (
                      <div 
                        key={session.id} 
                        className="flex items-center justify-between gap-4 p-3 rounded-md border"
                        data-testid={`activity-item-${session.id}`}
                      >
                        <div className="flex-1 min-w-0">
                          <p className="font-medium truncate">{user?.name || "Unknown Rep"}</p>
                          <p className="text-sm text-muted-foreground truncate">
                            {session.persona || "Unknown Persona"}
                          </p>
                        </div>
                        <div className="flex items-center gap-3 flex-shrink-0">
                          <Badge 
                            variant={(session.score || 0) >= 70 ? "default" : (session.score || 0) >= 40 ? "secondary" : "destructive"}
                          >
                            {session.score || 0}%
                          </Badge>
                          <span className="text-xs text-muted-foreground">
                            {session.createdAt ? format(new Date(session.createdAt), "MMM dd") : "N/A"}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
