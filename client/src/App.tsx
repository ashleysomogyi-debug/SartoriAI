import { Switch, Route } from "wouter";
import { queryClient } from "./lib/queryClient";
import { QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { OptionalAuthProvider } from "@/components/auth/clerk-provider";
import { AdminProtectedRoute } from "@/components/auth/admin-protected-route";
import { ThemeProvider } from "@/hooks/use-theme";
import NotFound from "@/pages/not-found";
import Dashboard from "@/pages/dashboard";
import RoleplayPage from "@/pages/roleplay";
import DiagnosticPage from "@/pages/diagnostic";
import ManagerDashboard from "@/pages/manager-dashboard";
import PartnerDashboard from "@/pages/partner-dashboard";
import CostDashboard from "@/pages/cost-dashboard";
import LandingPage from "@/pages/landing";
import LessonsPage from "@/pages/lessons";
import SignInPage from "@/pages/sign-in";
import SignupPage from "@/pages/signup";
import LearnerPreviewPage from "@/pages/learner-preview";
import InvitePage from "@/pages/invite";
import PracticeLabPage from "@/pages/practice-lab";

function ProtectedPartnerDashboard() {
  return (
    <AdminProtectedRoute>
      <PartnerDashboard />
    </AdminProtectedRoute>
  );
}

function Router() {
  return (
    <Switch>
      <Route path="/" component={LandingPage} />
      <Route path="/sign-in" component={SignInPage} />
      <Route path="/signup" component={SignupPage} />
      <Route path="/dashboard" component={Dashboard} />
      <Route path="/lessons" component={LessonsPage} />
      <Route path="/diagnostic" component={DiagnosticPage} />
      <Route path="/manager" component={ManagerDashboard} />
      <Route path="/partner-admin" component={ProtectedPartnerDashboard} />
      <Route path="/cost/dashboard" component={CostDashboard} />
      <Route path="/roleplay/:id" component={RoleplayPage} />
      <Route path="/learner-preview/:orgId" component={LearnerPreviewPage} />
      <Route path="/invite/:code" component={InvitePage} />
      <Route path="/practice-lab" component={PracticeLabPage} />
      <Route component={NotFound} />
    </Switch>
  );
}

function App() {
  return (
    <ThemeProvider defaultTheme="light" storageKey="sartori-ui-theme">
      <QueryClientProvider client={queryClient}>
        <TooltipProvider>
          <OptionalAuthProvider>
            <Toaster />
            <Router />
          </OptionalAuthProvider>
        </TooltipProvider>
      </QueryClientProvider>
    </ThemeProvider>
  );
}

export default App;
