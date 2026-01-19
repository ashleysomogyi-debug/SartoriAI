import { useQuery } from "@tanstack/react-query";
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Link } from "wouter";
import { 
  ArrowLeft, 
  DollarSign, 
  Building2, 
  Loader2,
  TrendingUp,
  MessageSquare,
  Zap
} from "lucide-react";

interface OrganizationCost {
  organizationId: number | null;
  organizationName: string;
  isMaster: boolean;
  totalInputTokens: number;
  totalOutputTokens: number;
  totalCost: number;
  sessionCount: number;
}

interface CostData {
  organizations: OrganizationCost[];
  totals: {
    totalInputTokens: number;
    totalOutputTokens: number;
    totalCost: number;
    totalSessions: number;
  };
}

export default function CostDashboard() {
  const { data: costData, isLoading } = useQuery<CostData>({
    queryKey: ["/api/costs/by-organization"],
  });

  const formatCost = (cost: number) => {
    return `$${cost.toFixed(4)}`;
  };

  const formatTokens = (tokens: number) => {
    if (tokens >= 1000000) {
      return `${(tokens / 1000000).toFixed(2)}M`;
    }
    if (tokens >= 1000) {
      return `${(tokens / 1000).toFixed(1)}K`;
    }
    return tokens.toString();
  };

  return (
    <div className="min-h-screen bg-background">
      <div className="container mx-auto px-4 py-8 max-w-6xl">
        <div className="flex items-center gap-4 mb-8">
          <Link href="/" className="hover-elevate rounded-md p-2">
            <ArrowLeft className="h-5 w-5" data-testid="icon-back" />
          </Link>
          <div>
            <h1 className="text-3xl font-bold tracking-tight" data-testid="text-page-title">
              AI Cost Dashboard
            </h1>
            <p className="text-muted-foreground">
              Monitor AI usage and costs across all client organizations
            </p>
          </div>
        </div>

        {isLoading ? (
          <div className="flex items-center justify-center h-64">
            <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
          </div>
        ) : costData ? (
          <>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
              <Card>
                <CardHeader className="flex flex-row items-center justify-between gap-2 pb-2">
                  <CardTitle className="text-sm font-medium text-muted-foreground">
                    Total AI Cost
                  </CardTitle>
                  <DollarSign className="h-4 w-4 text-muted-foreground" />
                </CardHeader>
                <CardContent>
                  <div className="text-2xl font-bold" data-testid="text-total-cost">
                    {formatCost(costData.totals.totalCost)}
                  </div>
                  <p className="text-xs text-muted-foreground mt-1">
                    GPT-4o pricing model
                  </p>
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="flex flex-row items-center justify-between gap-2 pb-2">
                  <CardTitle className="text-sm font-medium text-muted-foreground">
                    Total Sessions
                  </CardTitle>
                  <MessageSquare className="h-4 w-4 text-muted-foreground" />
                </CardHeader>
                <CardContent>
                  <div className="text-2xl font-bold" data-testid="text-total-sessions">
                    {costData.totals.totalSessions}
                  </div>
                  <p className="text-xs text-muted-foreground mt-1">
                    Roleplay conversations
                  </p>
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="flex flex-row items-center justify-between gap-2 pb-2">
                  <CardTitle className="text-sm font-medium text-muted-foreground">
                    Input Tokens
                  </CardTitle>
                  <Zap className="h-4 w-4 text-muted-foreground" />
                </CardHeader>
                <CardContent>
                  <div className="text-2xl font-bold" data-testid="text-input-tokens">
                    {formatTokens(costData.totals.totalInputTokens)}
                  </div>
                  <p className="text-xs text-muted-foreground mt-1">
                    $2.50 per 1M tokens
                  </p>
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="flex flex-row items-center justify-between gap-2 pb-2">
                  <CardTitle className="text-sm font-medium text-muted-foreground">
                    Output Tokens
                  </CardTitle>
                  <TrendingUp className="h-4 w-4 text-muted-foreground" />
                </CardHeader>
                <CardContent>
                  <div className="text-2xl font-bold" data-testid="text-output-tokens">
                    {formatTokens(costData.totals.totalOutputTokens)}
                  </div>
                  <p className="text-xs text-muted-foreground mt-1">
                    $10.00 per 1M tokens
                  </p>
                </CardContent>
              </Card>
            </div>

            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Building2 className="h-5 w-5" />
                  Cost by Organization
                </CardTitle>
                <CardDescription>
                  Breakdown of AI usage and costs per client organization
                </CardDescription>
              </CardHeader>
              <CardContent>
                {costData.organizations.length === 0 ? (
                  <div className="text-center py-12 text-muted-foreground">
                    <Building2 className="h-12 w-12 mx-auto mb-4 opacity-50" />
                    <p>No usage data yet</p>
                    <p className="text-sm">Cost data will appear here as users complete roleplay sessions</p>
                  </div>
                ) : (
                  <div className="space-y-4">
                    {costData.organizations.map((org) => (
                      <div 
                        key={org.organizationId || 'unassigned'} 
                        className="flex items-center justify-between p-4 rounded-lg bg-muted/50"
                        data-testid={`row-org-${org.organizationId || 'unassigned'}`}
                      >
                        <div className="flex items-center gap-3">
                          <div className="h-10 w-10 rounded-full bg-primary/10 flex items-center justify-center">
                            <Building2 className="h-5 w-5 text-primary" />
                          </div>
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="font-medium" data-testid={`text-org-name-${org.organizationId || 'unassigned'}`}>
                                {org.organizationName}
                              </span>
                              {org.isMaster && (
                                <Badge variant="secondary" className="text-xs">
                                  Master
                                </Badge>
                              )}
                            </div>
                            <div className="text-sm text-muted-foreground">
                              {org.sessionCount} session{org.sessionCount !== 1 ? 's' : ''}
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-6">
                          <div className="text-right">
                            <div className="text-sm text-muted-foreground">Input</div>
                            <div className="font-medium">{formatTokens(org.totalInputTokens)}</div>
                          </div>
                          <div className="text-right">
                            <div className="text-sm text-muted-foreground">Output</div>
                            <div className="font-medium">{formatTokens(org.totalOutputTokens)}</div>
                          </div>
                          <div className="text-right min-w-[80px]">
                            <div className="text-sm text-muted-foreground">Cost</div>
                            <div className="font-bold text-primary" data-testid={`text-org-cost-${org.organizationId || 'unassigned'}`}>
                              {formatCost(org.totalCost)}
                            </div>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>

            <Card className="mt-6">
              <CardHeader>
                <CardTitle>Pricing Model Reference</CardTitle>
                <CardDescription>
                  Current GPT-4o pricing used for cost calculations
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="p-4 rounded-lg bg-muted/50">
                    <div className="text-sm text-muted-foreground mb-1">Input Token Rate</div>
                    <div className="text-xl font-bold">$2.50 / 1M tokens</div>
                    <p className="text-xs text-muted-foreground mt-2">
                      Includes system prompts, user messages, and conversation history
                    </p>
                  </div>
                  <div className="p-4 rounded-lg bg-muted/50">
                    <div className="text-sm text-muted-foreground mb-1">Output Token Rate</div>
                    <div className="text-xl font-bold">$10.00 / 1M tokens</div>
                    <p className="text-xs text-muted-foreground mt-2">
                      AI persona responses and MEDDIC/MEDDPIC analysis
                    </p>
                  </div>
                </div>
              </CardContent>
            </Card>
          </>
        ) : (
          <div className="text-center py-12 text-muted-foreground">
            <p>Failed to load cost data</p>
          </div>
        )}
      </div>
    </div>
  );
}
