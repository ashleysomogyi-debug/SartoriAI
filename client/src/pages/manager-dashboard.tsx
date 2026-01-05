import { useQuery } from "@tanstack/react-query";
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Button } from "@/components/ui/button";
import { Link } from "wouter";
import { ArrowLeft, Users, TrendingUp, Target, Award } from "lucide-react";
import type { User, Roleplay } from "@shared/schema";

export default function ManagerDashboard() {
  const { data: users = [], isLoading: usersLoading } = useQuery<User[]>({
    queryKey: ["/api/users"],
  });

  const { data: roleplays = [], isLoading: roleplaysLoading } = useQuery<Roleplay[]>({
    queryKey: ["/api/roleplays"],
  });

  if (usersLoading || roleplaysLoading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <p className="text-muted-foreground">Loading team data...</p>
      </div>
    );
  }

  // Calculate team stats
  const totalUsers = users.length;
  const completedDiagnostics = users.filter((u) => u.diagnosticCompleted).length;
  const totalSessions = roleplays.length;
  
  // Calculate average scores
  const sessionsWithScores = roleplays.filter((r) => r.score !== null && r.score > 0);
  const avgScore = sessionsWithScores.length > 0
    ? Math.round(sessionsWithScores.reduce((sum, r) => sum + (r.score || 0), 0) / sessionsWithScores.length)
    : 0;

  // Calculate skill lift per user
  const userStats = users.map((user) => {
    const userRoleplays = roleplays.filter((r) => r.userId === user.id);
    const scores = userRoleplays.filter((r) => r.score !== null).map((r) => r.score || 0);
    
    const firstScore = scores[0] || 0;
    const lastScore = scores[scores.length - 1] || 0;
    const skillLift = scores.length > 1 ? lastScore - firstScore : 0;
    
    return {
      ...user,
      sessionsCompleted: userRoleplays.length,
      averageScore: scores.length > 0 ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : 0,
      skillLift,
      firstScore,
      lastScore,
    };
  });

  const baselineLevelColor = (level: string) => {
    switch (level) {
      case "advanced": return "bg-green-500/20 text-green-700 dark:text-green-400";
      case "intermediate": return "bg-yellow-500/20 text-yellow-700 dark:text-yellow-400";
      default: return "bg-red-500/20 text-red-700 dark:text-red-400";
    }
  };

  return (
    <div className="min-h-screen bg-background p-6">
      <div className="max-w-6xl mx-auto space-y-6">
        <div className="flex items-center gap-4">
          <Link href="/">
            <Button variant="ghost" size="icon" data-testid="button-back">
              <ArrowLeft className="h-5 w-5" />
            </Button>
          </Link>
          <div>
            <h1 className="text-2xl font-bold" data-testid="text-manager-title">Manager Dashboard</h1>
            <p className="text-muted-foreground">Team Performance Overview</p>
          </div>
        </div>

        {/* Summary Cards */}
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
                  <p className="text-sm text-muted-foreground">Avg MEDDIC Score</p>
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

        {/* Team Members Table */}
        <Card>
          <CardHeader>
            <CardTitle>Team Skill Lift Report</CardTitle>
            <CardDescription>
              Track individual progress from baseline to current performance
            </CardDescription>
          </CardHeader>
          <CardContent>
            {userStats.length === 0 ? (
              <p className="text-muted-foreground text-center py-8">
                No team members yet. Have your team take the diagnostic test to get started.
              </p>
            ) : (
              <div className="space-y-4">
                {userStats.map((user) => (
                  <div
                    key={user.id}
                    className="flex items-center justify-between p-4 rounded-md border"
                    data-testid={`row-user-${user.id}`}
                  >
                    <div className="flex items-center gap-4">
                      <div>
                        <p className="font-medium" data-testid={`text-user-name-${user.id}`}>
                          {user.name}
                        </p>
                        <div className="flex items-center gap-2 mt-1">
                          <Badge 
                            variant="secondary" 
                            className={baselineLevelColor(user.baselineLevel)}
                          >
                            {user.baselineLevel}
                          </Badge>
                          <span className="text-sm text-muted-foreground">
                            {user.preferredTrack === "k12" ? "K-12 Track" : "Enterprise Track"}
                          </span>
                        </div>
                      </div>
                    </div>
                    
                    <div className="flex items-center gap-8">
                      <div className="text-center">
                        <p className="text-sm text-muted-foreground">Sessions</p>
                        <p className="font-medium">{user.sessionsCompleted}</p>
                      </div>
                      
                      <div className="text-center">
                        <p className="text-sm text-muted-foreground">First Score</p>
                        <p className="font-medium">{user.firstScore}%</p>
                      </div>
                      
                      <div className="text-center">
                        <p className="text-sm text-muted-foreground">Latest Score</p>
                        <p className="font-medium">{user.lastScore}%</p>
                      </div>
                      
                      <div className="text-center min-w-[80px]">
                        <p className="text-sm text-muted-foreground">Skill Lift</p>
                        <p className={`font-bold ${user.skillLift > 0 ? "text-green-600" : user.skillLift < 0 ? "text-red-600" : ""}`}>
                          {user.skillLift > 0 ? "+" : ""}{user.skillLift}%
                        </p>
                      </div>
                      
                      <div className="w-32">
                        <Progress value={user.averageScore} className="h-2" />
                        <p className="text-xs text-muted-foreground mt-1 text-center">
                          Avg: {user.averageScore}%
                        </p>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
