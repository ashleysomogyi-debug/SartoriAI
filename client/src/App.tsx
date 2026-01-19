import { Switch, Route } from "wouter";
import { queryClient } from "./lib/queryClient";
import { QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import NotFound from "@/pages/not-found";
import Dashboard from "@/pages/dashboard";
import RoleplayPage from "@/pages/roleplay";
import DiagnosticPage from "@/pages/diagnostic";
import ManagerDashboard from "@/pages/manager-dashboard";
import PartnerDashboard from "@/pages/partner-dashboard";
import CostDashboard from "@/pages/cost-dashboard";
import LandingPage from "@/pages/landing";
import LessonsPage from "@/pages/lessons";

function Router() {
  return (
    <Switch>
      <Route path="/" component={LandingPage} />
      <Route path="/dashboard" component={Dashboard} />
      <Route path="/lessons" component={LessonsPage} />
      <Route path="/diagnostic" component={DiagnosticPage} />
      <Route path="/manager" component={ManagerDashboard} />
      <Route path="/partner/dashboard" component={PartnerDashboard} />
      <Route path="/cost/dashboard" component={CostDashboard} />
      <Route path="/roleplay/:id" component={RoleplayPage} />
      <Route component={NotFound} />
    </Switch>
  );
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <Toaster />
        <Router />
      </TooltipProvider>
    </QueryClientProvider>
  );
}

export default App;
