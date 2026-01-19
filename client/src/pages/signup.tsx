import { SignUp, useAuth } from "@clerk/clerk-react";
import { useState, useEffect } from "react";
import { useLocation, useSearch } from "wouter";
import { useQuery, useMutation } from "@tanstack/react-query";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Loader2, Building2, AlertCircle, CheckCircle2 } from "lucide-react";
import { apiRequest } from "@/lib/queryClient";

const CLERK_PUBLISHABLE_KEY = import.meta.env.VITE_CLERK_PUBLISHABLE_KEY;

interface OrgBranding {
  id: number;
  name: string;
  slug: string | null;
  brandColor: string | null;
  logoUrl: string | null;
  requiresEmailDomain: boolean;
}

export default function SignupPage() {
  const search = useSearch();
  const [, navigate] = useLocation();
  const { isSignedIn, isLoaded: isAuthLoaded } = useAuth();
  
  const params = new URLSearchParams(search);
  const orgId = params.get("org_id");
  
  const [hasAssignedOrg, setHasAssignedOrg] = useState(false);
  const [assignmentError, setAssignmentError] = useState<string | null>(null);

  const { data: orgBranding, isLoading: isLoadingOrg, error: orgError } = useQuery<OrgBranding>({
    queryKey: ["/api/organizations/public", orgId],
    queryFn: async () => {
      const res = await fetch(`/api/organizations/public/${orgId}`);
      if (!res.ok) throw new Error("Organization not found");
      return res.json();
    },
    enabled: !!orgId,
  });

  const assignOrgMutation = useMutation({
    mutationFn: async () => {
      const res = await apiRequest("POST", "/api/auth/assign-organization", { 
        organizationId: Number(orgId)
      });
      if (!res.ok) {
        const errorData = await res.json();
        throw new Error(errorData.message || "Failed to assign organization");
      }
      return res.json();
    },
    onSuccess: () => {
      setHasAssignedOrg(true);
      setAssignmentError(null);
    },
    onError: (error: Error) => {
      setAssignmentError(error.message);
    },
  });

  useEffect(() => {
    if (isAuthLoaded && isSignedIn && orgId && orgBranding && !hasAssignedOrg && !assignmentError) {
      assignOrgMutation.mutate();
    }
  }, [isAuthLoaded, isSignedIn, orgId, orgBranding, hasAssignedOrg, assignmentError]);

  if (!CLERK_PUBLISHABLE_KEY) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <Card className="w-full max-w-md">
          <CardHeader>
            <CardTitle>Authentication Not Configured</CardTitle>
            <CardDescription>
              Clerk authentication keys are not set. Please configure VITE_CLERK_PUBLISHABLE_KEY environment variable.
            </CardDescription>
          </CardHeader>
        </Card>
      </div>
    );
  }

  if (!orgId) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background p-4">
        <Card className="w-full max-w-md">
          <CardHeader className="text-center">
            <CardTitle>Invalid Invite Link</CardTitle>
            <CardDescription>
              This signup link is invalid or expired. Please contact your organization administrator for a new invite.
            </CardDescription>
          </CardHeader>
          <CardContent className="text-center">
            <Button onClick={() => navigate("/sign-in")} data-testid="button-goto-signin">
              Go to Sign In
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (isLoadingOrg) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (orgError || !orgBranding) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background p-4">
        <Card className="w-full max-w-md">
          <CardHeader className="text-center">
            <CardTitle>Organization Not Found</CardTitle>
            <CardDescription>
              The organization linked to this invite could not be found. Please contact your administrator.
            </CardDescription>
          </CardHeader>
          <CardContent className="text-center">
            <Button onClick={() => navigate("/sign-in")} data-testid="button-goto-signin">
              Go to Sign In
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  const brandColor = orgBranding.brandColor || "#4900E7";

  return (
    <div 
      className="min-h-screen flex items-center justify-center p-4"
      style={{ 
        background: `linear-gradient(135deg, ${brandColor}15 0%, transparent 50%)` 
      }}
    >
      <Card className="w-full max-w-md">
        <CardHeader className="text-center">
          <div className="flex justify-center mb-4">
            {orgBranding.logoUrl ? (
              <img 
                src={orgBranding.logoUrl} 
                alt={`${orgBranding.name} logo`}
                className="h-16 w-auto object-contain"
                data-testid="img-org-logo"
              />
            ) : (
              <div 
                className="h-16 w-16 rounded-xl flex items-center justify-center"
                style={{ backgroundColor: brandColor }}
                data-testid="div-org-logo-placeholder"
              >
                <Building2 className="h-8 w-8 text-white" />
              </div>
            )}
          </div>
          <CardTitle className="text-2xl" data-testid="text-org-name">
            Join {orgBranding.name}
          </CardTitle>
          <CardDescription>
            Create your account to access sales training
            {orgBranding.requiresEmailDomain && (
              <span className="block mt-1 text-amber-600 dark:text-amber-400">
                Note: Use your corporate email to join this organization
              </span>
            )}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {hasAssignedOrg ? (
            <div className="flex flex-col items-center justify-center py-8">
              <CheckCircle2 className="h-12 w-12 text-green-500 mb-4" />
              <p className="text-lg font-medium mb-2">Welcome to {orgBranding.name}!</p>
              <p className="text-muted-foreground text-center mb-4">
                Your account has been set up successfully.
              </p>
              <Button 
                onClick={() => navigate("/dashboard")} 
                style={{ backgroundColor: brandColor }}
                data-testid="button-go-to-dashboard"
              >
                Go to Dashboard
              </Button>
            </div>
          ) : assignmentError ? (
            <div className="flex flex-col items-center justify-center py-8">
              <AlertCircle className="h-12 w-12 text-destructive mb-4" />
              <p className="text-lg font-medium mb-2">Unable to Join Organization</p>
              <p className="text-muted-foreground text-center mb-4">
                {assignmentError}
              </p>
              <div className="flex gap-2">
                <Button 
                  variant="outline" 
                  onClick={() => {
                    setAssignmentError(null);
                    assignOrgMutation.mutate();
                  }}
                  data-testid="button-retry-assignment"
                >
                  Try Again
                </Button>
                <Button 
                  onClick={() => navigate("/sign-in")}
                  data-testid="button-goto-signin-error"
                >
                  Go to Sign In
                </Button>
              </div>
            </div>
          ) : assignOrgMutation.isPending ? (
            <div className="flex flex-col items-center justify-center py-8">
              <Loader2 className="h-8 w-8 animate-spin text-muted-foreground mb-4" />
              <p className="text-muted-foreground">Setting up your account...</p>
            </div>
          ) : (
            <SignUp 
              appearance={{
                elements: {
                  rootBox: "w-full",
                  card: "shadow-none border-0 p-0",
                  headerTitle: "hidden",
                  headerSubtitle: "hidden",
                  socialButtonsBlockButton: "w-full",
                  formButtonPrimary: `w-full`,
                },
                variables: {
                  colorPrimary: brandColor,
                }
              }}
              routing="hash"
              afterSignUpUrl={`/signup?org_id=${orgId}`}
              signInUrl="/sign-in"
            />
          )}
        </CardContent>
      </Card>
    </div>
  );
}
