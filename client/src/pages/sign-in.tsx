import { SignIn, SignUp, useSignIn } from "@clerk/clerk-react";
import { useState, useEffect } from "react";
import { useLocation } from "wouter";
import { useMutation } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Checkbox } from "@/components/ui/checkbox";
import { UserCircle, Loader2 } from "lucide-react";

const CLERK_PUBLISHABLE_KEY = import.meta.env.VITE_CLERK_PUBLISHABLE_KEY;

function EnterpriseSSO() {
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

export default function SignInPage() {
  const [, setLocation] = useLocation();
  const [rememberMe, setRememberMe] = useState(() => {
    return localStorage.getItem("sartori_remember_me") === "true";
  });

  useEffect(() => {
    localStorage.setItem("sartori_remember_me", rememberMe.toString());
  }, [rememberMe]);
  
  const guestLoginMutation = useMutation({
    mutationFn: async () => {
      console.log("[GuestLogin] Starting guest login from sign-in...");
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
      setLocation("/dashboard");
    },
    onError: (error) => {
      console.error("[GuestLogin] Mutation error:", error);
    },
  });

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

  return (
    <div className="min-h-screen flex items-center justify-center bg-background p-4">
      <Card className="w-full max-w-md">
        <CardHeader className="text-center">
          <CardTitle className="text-2xl">Welcome to SartoriAI</CardTitle>
          <CardDescription>
            Sign in to access your sales training dashboard
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Tabs defaultValue="standard" className="w-full">
            <TabsList className="grid w-full grid-cols-2">
              <TabsTrigger value="standard" data-testid="tab-standard-signin">Standard</TabsTrigger>
              <TabsTrigger value="enterprise" data-testid="tab-enterprise-sso">Enterprise SSO</TabsTrigger>
            </TabsList>
            <TabsContent value="standard" className="mt-4 space-y-4">
              <SignIn 
                appearance={{
                  elements: {
                    rootBox: "w-full",
                    card: "shadow-none border-0 p-0",
                    headerTitle: "hidden",
                    headerSubtitle: "hidden",
                    socialButtonsBlockButton: "w-full",
                    formButtonPrimary: "w-full bg-primary hover:bg-primary/90",
                    footerActionLink: "text-primary hover:text-primary/80",
                  }
                }}
                routing="hash"
                fallbackRedirectUrl="/dashboard"
              />
              <div className="text-center">
                <a 
                  href="#/sign-in/forgot-password" 
                  className="text-sm text-primary hover:text-primary/80 hover:underline"
                  data-testid="link-forgot-password"
                >
                  Forgot Password?
                </a>
              </div>
              <div className="flex items-center space-x-2">
                <Checkbox 
                  id="remember-me" 
                  checked={rememberMe}
                  onCheckedChange={(checked) => setRememberMe(checked === true)}
                  data-testid="checkbox-remember-me"
                />
                <label
                  htmlFor="remember-me"
                  className="text-sm text-muted-foreground cursor-pointer select-none"
                >
                  Keep me signed in for 30 days
                </label>
              </div>
            </TabsContent>
            <TabsContent value="enterprise" className="mt-4 space-y-4">
              <EnterpriseSSO />
              <div className="flex items-center space-x-2">
                <Checkbox 
                  id="remember-me-sso" 
                  checked={rememberMe}
                  onCheckedChange={(checked) => setRememberMe(checked === true)}
                  data-testid="checkbox-remember-me-sso"
                />
                <label
                  htmlFor="remember-me-sso"
                  className="text-sm text-muted-foreground cursor-pointer select-none"
                >
                  Keep me signed in for 30 days
                </label>
              </div>
            </TabsContent>
          </Tabs>
          
          <div className="mt-6 pt-4 border-t">
            <p className="text-center text-sm text-muted-foreground mb-3">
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
            <p className="text-xs text-muted-foreground text-center mt-2">
              No account needed - explore the platform instantly
            </p>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
