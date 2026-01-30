import { useEffect, useState } from "react";
import { useParams, useLocation } from "wouter";
import { useQuery } from "@tanstack/react-query";
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Loader2, Building2, ArrowRight, CheckCircle2 } from "lucide-react";

interface InviteOrgData {
  id: number;
  name: string;
  slug: string;
  logoUrl: string | null;
  brandColor: string | null;
  track: string;
  hasCustomContent: boolean;
}

export default function InvitePage() {
  const params = useParams<{ code: string }>();
  const [, setLocation] = useLocation();
  const inviteCode = params.code;

  const { data: orgData, isLoading, error } = useQuery<InviteOrgData>({
    queryKey: ["/api/organizations/by-invite", inviteCode],
    queryFn: async () => {
      const res = await fetch(`/api/organizations/by-invite/${inviteCode}`);
      if (!res.ok) {
        const errorData = await res.json();
        throw new Error(errorData.message || "Invalid invite link");
      }
      return res.json();
    },
    enabled: !!inviteCode,
  });

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (error || !orgData) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background p-4">
        <Card className="max-w-md w-full">
          <CardContent className="pt-6 text-center">
            <div className="text-destructive text-lg font-medium mb-2">Invalid Invite Link</div>
            <p className="text-muted-foreground mb-4">
              {error instanceof Error ? error.message : "This invite link is not valid or has expired."}
            </p>
            <Button variant="outline" onClick={() => setLocation("/")}>
              Go to Homepage
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  const brandColor = orgData.brandColor || "#4900E7";

  return (
    <div className="min-h-screen flex items-center justify-center bg-background p-4">
      <Card className="max-w-md w-full">
        <div 
          className="h-2 w-full rounded-t-lg"
          style={{ backgroundColor: brandColor }}
        />
        <CardHeader className="text-center pt-6">
          <div className="flex justify-center mb-4">
            {orgData.logoUrl ? (
              <img
                src={orgData.logoUrl}
                alt={`${orgData.name} logo`}
                className="h-16 w-16 rounded-lg object-cover"
              />
            ) : (
              <div 
                className="h-16 w-16 rounded-lg flex items-center justify-center"
                style={{ backgroundColor: brandColor }}
              >
                <Building2 className="h-8 w-8 text-white" />
              </div>
            )}
          </div>
          <CardTitle className="text-2xl">{orgData.name}</CardTitle>
          <CardDescription>
            You've been invited to join the sales training platform
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2 text-sm">
            <div className="flex items-center gap-2 text-muted-foreground">
              <CheckCircle2 className="h-4 w-4 text-green-500" />
              AI-powered roleplay simulations
            </div>
            <div className="flex items-center gap-2 text-muted-foreground">
              <CheckCircle2 className="h-4 w-4 text-green-500" />
              {orgData.hasCustomContent 
                ? "Organizational design framework" 
                : `${orgData.track === "enterprise" ? "MEDDPIC" : "MEDDIC"} qualification framework`}
            </div>
            <div className="flex items-center gap-2 text-muted-foreground">
              <CheckCircle2 className="h-4 w-4 text-green-500" />
              Real-time feedback on your progress
            </div>
          </div>
          
          <div className="pt-4 space-y-3">
            <Button
              className="w-full gap-2"
              onClick={() => setLocation(`/signup?org_id=${orgData.id}&invite=${inviteCode}`)}
              data-testid="button-join-org"
            >
              Join {orgData.name}
              <ArrowRight className="h-4 w-4" />
            </Button>
            <p className="text-xs text-muted-foreground text-center">
              Already have an account?{" "}
              <a href="/sign-in" className="text-primary hover:underline">
                Sign in
              </a>
            </p>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
