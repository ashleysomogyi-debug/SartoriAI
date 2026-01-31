import { useQuery, useMutation } from "@tanstack/react-query";
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Link } from "wouter";
import { 
  ArrowLeft, 
  Building2, 
  Plus, 
  Users, 
  Link as LinkIcon, 
  Copy, 
  Check,
  Loader2,
  ExternalLink,
  Trash2,
  Shield,
  Clock,
  Eye,
  Activity,
  KeyRound,
  Timer,
  BarChart3,
  TrendingUp,
  MessageSquare,
  ChevronRight,
  BookOpen,
  RefreshCw,
  CheckCircle2,
  XCircle,
  Settings,
  Palette,
  Upload,
  FileText,
  Mail,
  AlertTriangle,
  UserPlus,
  Pencil,
  Sparkles,
  Layers,
  Zap
} from "lucide-react";
import { useState, useEffect } from "react";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { Organization, AuditLog, User } from "@shared/schema";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Cell } from "recharts";

interface AuditLogsResponse {
  logs: AuditLog[];
  total: number;
  limit: number;
  offset: number;
}

interface AnalyticsSummary {
  totalOrganizations: number;
  totalLearners: number;
  totalSessions: number;
  monthlyTokens: { input: number; output: number; total: number };
  monthlyCost: number;
}

interface OrgWithStats {
  id: number;
  name: string;
  slug: string | null;
  brandColor: string | null;
  logoUrl: string | null;
  createdAt: string | null;
  userCount: number;
  sessionCount: number;
  isActive: boolean;
  monthlyTokens: number;
  monthlyCost: number;
}

interface LearnerStats {
  id: number;
  name: string;
  email: string | null;
  track: string;
  baselineLevel: string;
  diagnosticCompleted: boolean;
  diagnosticScore: number | null;
  totalSessions: number;
  completedSessions: number;
  averageScore: number;
  lastActivity: string | null;
}

interface OrgDetailResponse {
  organization: {
    id: number;
    name: string;
    slug: string | null;
    brandColor: string | null;
    logoUrl: string | null;
    createdAt: string | null;
  };
  totalUsers: number;
  totalSessions: number;
  learners: LearnerStats[];
}

interface DemoStatus {
  hasDemo: boolean;
  organizations: number;
  users: number;
  roleplays: number;
}

interface TokenUsageByOrg {
  organizationId: number;
  organizationName: string;
  totalTokens: number;
  promptTokens: number;
  completionTokens: number;
  byFeature: Record<string, number>;
  byModel: Record<string, number>;
}

function formatAction(action: string): string {
  return action
    .replace(/_/g, " ")
    .replace(/\b\w/g, (l) => l.toUpperCase());
}

function getActionBadgeVariant(action: string): "default" | "secondary" | "destructive" | "outline" {
  if (action.includes("deleted")) return "destructive";
  if (action.includes("created")) return "default";
  if (action.includes("updated")) return "secondary";
  return "outline";
}

export default function PartnerDashboard() {
  const { toast } = useToast();
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [isSuccessOpen, setIsSuccessOpen] = useState(false);
  const [createdOrg, setCreatedOrg] = useState<Organization | null>(null);
  const [newClientName, setNewClientName] = useState("");
  const [newClientSlug, setNewClientSlug] = useState("");
  const [newClientBrandColor, setNewClientBrandColor] = useState("#4900E7");
  const [newClientLogo, setNewClientLogo] = useState("");
  const [newClientTrack, setNewClientTrack] = useState<"k12" | "enterprise" | "custom">("k12");
  const [cloneFromMaster, setCloneFromMaster] = useState(true);
  const [copiedId, setCopiedId] = useState<number | null>(null);
  const [copiedInviteLink, setCopiedInviteLink] = useState(false);
  const [activeTab, setActiveTab] = useState("analytics");
  
  // Security settings state
  const [require2FA, setRequire2FA] = useState(false);
  const [sessionTimeout, setSessionTimeout] = useState(30);

  // Push lessons state
  const [selectedPushTargets, setSelectedPushTargets] = useState<number[]>([]);
  const [overwriteLessons, setOverwriteLessons] = useState(false);
  const [pushResults, setPushResults] = useState<{
    success: boolean;
    results: { orgId: number; orgName: string; lessonsUpdated: number; status: string }[];
    summary: { total: number; successful: number; failed: number; skipped: number };
  } | null>(null);

  // Edit client state
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [editingOrg, setEditingOrg] = useState<Organization | null>(null);
  const [editName, setEditName] = useState("");
  const [editLogoUrl, setEditLogoUrl] = useState("");
  const [editBrandColor, setEditBrandColor] = useState("#4900E7");
  const [editDefaultTrack, setEditDefaultTrack] = useState<"k12" | "enterprise" | "custom">("k12");
  const [editEmailDomain, setEditEmailDomain] = useState("");
  const [editWelcomeEmailSubject, setEditWelcomeEmailSubject] = useState("");
  const [editWelcomeEmailBody, setEditWelcomeEmailBody] = useState("");
  const [isUploadingLogo, setIsUploadingLogo] = useState(false);
  const [logoLoadError, setLogoLoadError] = useState(false);

  // Content customization state
  const [contentSelectedOrg, setContentSelectedOrg] = useState<Organization | null>(null);
  const [contentK12Prompt, setContentK12Prompt] = useState("");
  const [contentEnterprisePrompt, setContentEnterprisePrompt] = useState("");

  // Blueprint upload state
  const [blueprintName, setBlueprintName] = useState("");
  const [blueprintTrack, setBlueprintTrack] = useState<"k12" | "enterprise" | "custom">("k12");
  const [blueprintFile, setBlueprintFile] = useState<File | null>(null);
  const [isUploadingBlueprint, setIsUploadingBlueprint] = useState(false);
  
  // Persona generation state
  const [isGeneratingPersonas, setIsGeneratingPersonas] = useState<number | null>(null);
  const [personaSettingsBlueprint, setPersonaSettingsBlueprint] = useState<any | null>(null);
  const [personaRegion, setPersonaRegion] = useState("");
  const [personaVertical, setPersonaVertical] = useState("");

  // Batch upload state
  const [batchFiles, setBatchFiles] = useState<File[]>([]);
  const [batchRegion, setBatchRegion] = useState("");
  const [batchVertical, setBatchVertical] = useState("");
  const [batchAutoPersonas, setBatchAutoPersonas] = useState(true);
  const [batchParsingInstructions, setBatchParsingInstructions] = useState("");
  const [isBatchProcessing, setIsBatchProcessing] = useState(false);
  
  // Multi-select delete state
  const [selectedBlueprints, setSelectedBlueprints] = useState<Set<number>>(new Set());
  const [isDeletingSelected, setIsDeletingSelected] = useState(false);

  // Lesson Builder state
  const [showLessonBuilder, setShowLessonBuilder] = useState(false);
  const [lessonBuilderData, setLessonBuilderData] = useState({
    name: "",
    subjectName: "Sales Training",
    trackName: "Enterprise",
    courseTitle: "",
    lessonTitle: "",
    videoUrl: "",
    theory: "",
    knowledgeCheck: [{ question: "", options: ["", "", "", ""], answer: "" }],
    discoveryMastery: ["", "", ""],
    scenarioContext: "",
    track: "k12" as "k12" | "enterprise" | "custom",
  });
  const [isCreatingLesson, setIsCreatingLesson] = useState(false);
  const [isUploadingVideo, setIsUploadingVideo] = useState(false);

  // Blueprint edit state
  const [editingBlueprint, setEditingBlueprint] = useState<any | null>(null);
  const [editBlueprintData, setEditBlueprintData] = useState({
    name: "",
    subjectName: "",
    trackName: "",
    courseTitle: "",
    lessonTitle: "",
    videoUrl: "",
    region: "",
    vertical: "",
    theory: "",
    knowledgeCheck: [{ question: "", options: ["", "", "", ""], answer: "" }],
    discoveryMastery: ["", "", ""],
    scenarioContext: "",
  });
  const [isUpdatingBlueprint, setIsUpdatingBlueprint] = useState(false);

  // Learner upload state
  const [learnerSelectedOrg, setLearnerSelectedOrg] = useState<Organization | null>(null);
  const [learnerFirstName, setLearnerFirstName] = useState("");
  const [learnerLastName, setLearnerLastName] = useState("");
  const [learnerEmail, setLearnerEmail] = useState("");
  const [csvLearners, setCsvLearners] = useState<Array<{ firstName: string; lastName: string; email: string }>>([]);
  const [isUploadingLearners, setIsUploadingLearners] = useState(false);
  const [csvFile, setCsvFile] = useState<File | null>(null);
  const [uploadMode, setUploadMode] = useState<"manual" | "csv">("manual");
  const [sendWelcomeEmails, setSendWelcomeEmails] = useState(true);
  const [expandedOrgId, setExpandedOrgId] = useState<number | null>(null);
  
  // Learner edit/delete state
  const [editingLearner, setEditingLearner] = useState<{ id: number; name: string; email: string } | null>(null);
  const [editLearnerName, setEditLearnerName] = useState("");
  const [editLearnerEmail, setEditLearnerEmail] = useState("");
  const [isEditingLearner, setIsEditingLearner] = useState(false);
  const [isDeletingLearner, setIsDeletingLearner] = useState(false);
  const [learnerToDelete, setLearnerToDelete] = useState<{ id: number; name: string } | null>(null);

  const { data: organizations = [], isLoading: organizationsLoading } = useQuery<Organization[]>({
    queryKey: ["/api/organizations"],
  });

  const { data: masterOrg } = useQuery<Organization | null>({
    queryKey: ["/api/organizations/master"],
  });

  // Query for learners in expanded organization
  const { data: orgLearners = [], isLoading: isLoadingOrgLearners } = useQuery<Array<{ id: number; name: string; email: string; createdAt: string; orgRoles?: string[] }>>({
    queryKey: ["/api/users", expandedOrgId],
    queryFn: async () => {
      if (!expandedOrgId) return [];
      const res = await fetch(`/api/users?organizationId=${expandedOrgId}`, { credentials: "include" });
      if (!res.ok) throw new Error("Failed to fetch learners");
      return res.json();
    },
    enabled: !!expandedOrgId,
  });
  
  // Mutation for updating user roles
  const updateUserRolesMutation = useMutation({
    mutationFn: async ({ userId, roles }: { userId: number; roles: string[] }) => {
      const res = await fetch(`/api/users/${userId}/roles`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ roles }),
      });
      if (!res.ok) {
        const errorData = await res.json();
        throw new Error(errorData.message || "Failed to update roles");
      }
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/users", expandedOrgId] });
      toast({
        title: "Role Updated",
        description: "User role has been updated successfully.",
      });
    },
    onError: (error: Error) => {
      toast({
        title: "Error",
        description: error.message,
        variant: "destructive",
      });
    },
  });
  
  const { data: auditLogsData, isLoading: isLoadingAuditLogs } = useQuery<AuditLogsResponse>({
    queryKey: ["/api/audit-logs"],
    queryFn: async () => {
      const res = await fetch("/api/audit-logs?limit=50");
      if (!res.ok) throw new Error("Failed to fetch audit logs");
      return res.json();
    },
  });

  // Analytics queries
  const { data: analyticsSummary, isLoading: isLoadingAnalytics } = useQuery<AnalyticsSummary>({
    queryKey: ["/api/analytics/summary"],
    queryFn: async () => {
      const res = await fetch("/api/analytics/summary");
      if (!res.ok) throw new Error("Failed to fetch analytics");
      return res.json();
    },
  });

  const { data: orgsWithStats = [], isLoading: isLoadingOrgStats } = useQuery<OrgWithStats[]>({
    queryKey: ["/api/analytics/organizations"],
    queryFn: async () => {
      const res = await fetch("/api/analytics/organizations");
      if (!res.ok) throw new Error("Failed to fetch organization analytics");
      return res.json();
    },
  });

  // State for viewing org details
  const [selectedOrgId, setSelectedOrgId] = useState<number | null>(null);

  const { data: orgDetails, isLoading: isLoadingOrgDetails } = useQuery<OrgDetailResponse>({
    queryKey: ["/api/analytics/organizations", selectedOrgId],
    queryFn: async () => {
      const res = await fetch(`/api/analytics/organizations/${selectedOrgId}`);
      if (!res.ok) throw new Error("Failed to fetch organization details");
      return res.json();
    },
    enabled: selectedOrgId !== null,
  });

  // Demo data queries and mutations
  const { data: demoStatus, isLoading: isLoadingDemoStatus, refetch: refetchDemoStatus } = useQuery<DemoStatus>({
    queryKey: ["/api/demo/status"],
    queryFn: async () => {
      const res = await fetch("/api/demo/status");
      if (!res.ok) throw new Error("Failed to fetch demo status");
      return res.json();
    },
  });

  // Token usage query
  const { data: tokenUsageData, isLoading: isLoadingTokenUsage } = useQuery<{ usageByOrg: TokenUsageByOrg[] }>({
    queryKey: ["/api/token-usage/all"],
    queryFn: async () => {
      const res = await fetch("/api/token-usage/all");
      if (!res.ok) throw new Error("Failed to fetch token usage");
      return res.json();
    },
  });

  const generateDemoMutation = useMutation({
    mutationFn: async () => {
      const res = await apiRequest("POST", "/api/demo/generate", {});
      if (!res.ok) throw new Error("Failed to generate demo data");
      return res.json();
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ["/api/demo/status"] });
      queryClient.invalidateQueries({ queryKey: ["/api/organizations"] });
      queryClient.invalidateQueries({ queryKey: ["/api/analytics/summary"] });
      queryClient.invalidateQueries({ queryKey: ["/api/analytics/organizations"] });
      queryClient.invalidateQueries({ queryKey: ["/api/audit-logs"] });
      toast({
        title: "Demo Data Generated",
        description: `Created ${data.organizations} organizations, ${data.users} users, and ${data.roleplays} roleplay sessions.`,
      });
    },
    onError: (error: Error) => {
      toast({
        title: "Error",
        description: error.message || "Failed to generate demo data.",
        variant: "destructive",
      });
    },
  });

  const clearDemoMutation = useMutation({
    mutationFn: async () => {
      const res = await apiRequest("DELETE", "/api/demo/clear", {});
      if (!res.ok) throw new Error("Failed to clear demo data");
      return res.json();
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ["/api/demo/status"] });
      queryClient.invalidateQueries({ queryKey: ["/api/organizations"] });
      queryClient.invalidateQueries({ queryKey: ["/api/analytics/summary"] });
      queryClient.invalidateQueries({ queryKey: ["/api/analytics/organizations"] });
      queryClient.invalidateQueries({ queryKey: ["/api/audit-logs"] });
      toast({
        title: "Demo Data Cleared",
        description: `Removed ${data.organizations} organizations, ${data.users} users, and ${data.roleplays} roleplay sessions.`,
      });
    },
    onError: (error: Error) => {
      toast({
        title: "Error",
        description: error.message || "Failed to clear demo data.",
        variant: "destructive",
      });
    },
  });

  const resetEnvironmentMutation = useMutation({
    mutationFn: async () => {
      const res = await apiRequest("DELETE", "/api/demo/reset-environment", {});
      if (!res.ok) throw new Error("Failed to reset environment");
      return res.json();
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ["/api/demo/status"] });
      queryClient.invalidateQueries({ queryKey: ["/api/organizations"] });
      queryClient.invalidateQueries({ queryKey: ["/api/analytics/summary"] });
      queryClient.invalidateQueries({ queryKey: ["/api/analytics/organizations"] });
      queryClient.invalidateQueries({ queryKey: ["/api/audit-logs"] });
      toast({
        title: "Environment Reset",
        description: `Removed ${data.organizations} organizations, ${data.users} users, and ${data.roleplays} roleplay sessions. Master org preserved.`,
      });
    },
    onError: (error: Error) => {
      toast({
        title: "Error",
        description: error.message || "Failed to reset environment.",
        variant: "destructive",
      });
    },
  });

  // Sales team accounts state
  const [newSalesTeamName, setNewSalesTeamName] = useState("");
  const [newSalesTeamEmail, setNewSalesTeamEmail] = useState("");

  // Sales team accounts query
  const { data: salesTeamAccounts, isLoading: isLoadingSalesTeam, refetch: refetchSalesTeam } = useQuery<User[]>({
    queryKey: ["/api/sales-team"],
    queryFn: async () => {
      const res = await fetch("/api/sales-team");
      if (!res.ok) throw new Error("Failed to fetch sales team accounts");
      return res.json();
    },
  });

  const createSalesTeamMutation = useMutation({
    mutationFn: async (data: { name: string; email: string }) => {
      const res = await apiRequest("POST", "/api/sales-team", data);
      if (!res.ok) {
        const error = await res.json();
        throw new Error(error.message || "Failed to create account");
      }
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/sales-team"] });
      setNewSalesTeamName("");
      setNewSalesTeamEmail("");
      toast({
        title: "Account Created",
        description: "Sales team member can now sign up and access the platform.",
      });
    },
    onError: (error: Error) => {
      toast({
        title: "Error",
        description: error.message || "Failed to create sales team account.",
        variant: "destructive",
      });
    },
  });

  const deleteSalesTeamMutation = useMutation({
    mutationFn: async (userId: number) => {
      const res = await apiRequest("DELETE", `/api/sales-team/${userId}`, {});
      if (!res.ok) throw new Error("Failed to delete account");
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/sales-team"] });
      toast({
        title: "Account Deleted",
        description: "Sales team member account has been removed.",
      });
    },
    onError: (error: Error) => {
      toast({
        title: "Error",
        description: error.message || "Failed to delete account.",
        variant: "destructive",
      });
    },
  });
  
  // Sync security settings when master org loads
  const updateSecurityMutation = useMutation({
    mutationFn: async (data: { require2FA?: boolean; sessionTimeoutMinutes?: number }) => {
      if (!masterOrg) throw new Error("No master organization");
      const res = await apiRequest("PATCH", `/api/organizations/${masterOrg.id}`, data);
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/organizations"] });
      queryClient.invalidateQueries({ queryKey: ["/api/audit-logs"] });
      toast({
        title: "Security Settings Updated",
        description: "Your security settings have been saved.",
      });
    },
    onError: (error: Error) => {
      toast({
        title: "Error",
        description: error.message || "Failed to update security settings.",
        variant: "destructive",
      });
    },
  });

  const createMutation = useMutation({
    mutationFn: async (data: { name: string; slug: string; brandColor: string; logoUrl: string; defaultTrack: "k12" | "enterprise" | "custom"; cloneFromMaster: boolean }) => {
      const res = await apiRequest("POST", "/api/organizations", data);
      if (!res.ok) {
        const errorData = await res.json();
        throw new Error(errorData.message || "Failed to create organization");
      }
      return res.json();
    },
    onSuccess: (org: Organization) => {
      queryClient.invalidateQueries({ queryKey: ["/api/organizations"] });
      setIsCreateOpen(false);
      setCreatedOrg(org);
      setIsSuccessOpen(true);
      setNewClientName("");
      setNewClientSlug("");
      setNewClientBrandColor("#4900E7");
      setNewClientLogo("");
      setCloneFromMaster(true);
      setSlugManuallyEdited(false);
    },
    onError: (error: Error) => {
      toast({
        title: "Error",
        description: error.message || "Failed to create client organization.",
        variant: "destructive",
      });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: number) => {
      const res = await apiRequest("DELETE", `/api/organizations/${id}`);
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/organizations"] });
      toast({
        title: "Client Deleted",
        description: "Client organization has been deleted.",
      });
    },
    onError: (error: Error) => {
      toast({
        title: "Error",
        description: error.message || "Failed to delete client organization.",
        variant: "destructive",
      });
    },
  });

  // Update client mutation
  const updateClientMutation = useMutation({
    mutationFn: async (data: { id: number; name?: string; logoUrl?: string | null; brandColor?: string | null; defaultTrack?: "k12" | "enterprise" | "custom"; emailDomain?: string | null; welcomeEmailSubject?: string | null; welcomeEmailBody?: string | null }) => {
      const { id, ...updateData } = data;
      const res = await apiRequest("PATCH", `/api/organizations/${id}`, updateData);
      if (!res.ok) {
        const errorData = await res.json();
        throw new Error(errorData.message || "Failed to update organization");
      }
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/organizations"] });
      queryClient.invalidateQueries({ queryKey: ["/api/analytics/organizations"] });
      setIsEditOpen(false);
      setEditingOrg(null);
      toast({
        title: "Client Updated",
        description: "Client organization has been updated successfully.",
      });
    },
    onError: (error: Error) => {
      toast({
        title: "Error",
        description: error.message || "Failed to update client organization.",
        variant: "destructive",
      });
    },
  });

  // Open edit dialog with org data
  const openEditDialog = (org: Organization) => {
    setEditingOrg(org);
    setEditName(org.name);
    setEditLogoUrl(org.logoUrl || "");
    setLogoLoadError(false);
    setEditBrandColor(org.brandColor || "#4900E7");
    setEditDefaultTrack((org.defaultTrack as "k12" | "enterprise" | "custom") || "k12");
    setEditEmailDomain(org.emailDomain || "");
    setEditWelcomeEmailSubject(org.welcomeEmailSubject || "");
    setEditWelcomeEmailBody(org.welcomeEmailBody || "");
    setIsEditOpen(true);
  };

  // Content customization - fetch lessons for selected org
  const { data: contentOrgLessons, isLoading: isLoadingContentLessons } = useQuery({
    queryKey: ["/api/organizations", contentSelectedOrg?.id, "lessons"],
    queryFn: async () => {
      if (!contentSelectedOrg) return [];
      const res = await apiRequest("GET", `/api/organizations/${contentSelectedOrg.id}/lessons`);
      if (!res.ok) return [];
      return res.json();
    },
    enabled: !!contentSelectedOrg,
  });

  // Fetch blueprints for selected org
  const { data: orgBlueprints = [], isLoading: isLoadingBlueprints, refetch: refetchBlueprints } = useQuery({
    queryKey: ["/api/organizations", contentSelectedOrg?.id, "blueprints"],
    queryFn: async () => {
      if (!contentSelectedOrg) return [];
      const res = await apiRequest("GET", `/api/organizations/${contentSelectedOrg.id}/blueprints`);
      if (!res.ok) return [];
      return res.json();
    },
    enabled: !!contentSelectedOrg,
  });

  // Handle blueprint file upload
  const handleBlueprintUpload = async () => {
    if (!contentSelectedOrg || !blueprintFile || !blueprintName.trim()) {
      toast({
        title: "Error",
        description: "Please provide a name and select a file.",
        variant: "destructive",
      });
      return;
    }

    setIsUploadingBlueprint(true);
    try {
      const formData = new FormData();
      formData.append('document', blueprintFile);
      formData.append('name', blueprintName.trim());
      formData.append('track', blueprintTrack);

      const res = await fetch(`/api/organizations/${contentSelectedOrg.id}/blueprints/upload`, {
        method: 'POST',
        body: formData,
        credentials: 'include',
      });

      if (!res.ok) {
        const errorData = await res.json();
        throw new Error(errorData.message || 'Failed to upload blueprint');
      }

      const data = await res.json();
      
      // Reset form
      setBlueprintName("");
      setBlueprintFile(null);
      setBlueprintTrack("k12");
      
      // Refetch blueprints
      refetchBlueprints();
      queryClient.invalidateQueries({ queryKey: ["/api/audit-logs"] });

      toast({
        title: "Blueprint Created",
        description: data.message || "Sales methodology extracted successfully.",
      });
    } catch (error: any) {
      toast({
        title: "Error",
        description: error.message || "Failed to process document.",
        variant: "destructive",
      });
    } finally {
      setIsUploadingBlueprint(false);
    }
  };

  // Delete blueprint
  const handleDeleteBlueprint = async (blueprintId: number) => {
    if (!contentSelectedOrg) return;
    
    try {
      const res = await apiRequest("DELETE", `/api/organizations/${contentSelectedOrg.id}/blueprints/${blueprintId}`);
      if (!res.ok) throw new Error("Failed to delete blueprint");
      
      refetchBlueprints();
      queryClient.invalidateQueries({ queryKey: ["/api/audit-logs"] });
      
      toast({
        title: "Blueprint Deleted",
        description: "The blueprint has been removed.",
      });
    } catch (error: any) {
      toast({
        title: "Error",
        description: error.message || "Failed to delete blueprint.",
        variant: "destructive",
      });
    }
  };

  // Delete multiple selected blueprints
  const handleDeleteSelectedBlueprints = async () => {
    if (!contentSelectedOrg || selectedBlueprints.size === 0) return;
    
    setIsDeletingSelected(true);
    const ids = Array.from(selectedBlueprints);
    let successCount = 0;
    let failCount = 0;
    
    for (const blueprintId of ids) {
      try {
        const res = await apiRequest("DELETE", `/api/organizations/${contentSelectedOrg.id}/blueprints/${blueprintId}`);
        if (res.ok) {
          successCount++;
        } else {
          failCount++;
        }
      } catch {
        failCount++;
      }
    }
    
    setSelectedBlueprints(new Set());
    refetchBlueprints();
    queryClient.invalidateQueries({ queryKey: ["/api/audit-logs"] });
    setIsDeletingSelected(false);
    
    if (failCount === 0) {
      toast({
        title: "Blueprints Deleted",
        description: `Successfully deleted ${successCount} blueprint${successCount !== 1 ? 's' : ''}.`,
      });
    } else {
      toast({
        title: "Partial Success",
        description: `Deleted ${successCount}, failed to delete ${failCount} blueprint${failCount !== 1 ? 's' : ''}.`,
        variant: "destructive",
      });
    }
  };

  // Toggle blueprint selection
  const toggleBlueprintSelection = (blueprintId: number) => {
    setSelectedBlueprints(prev => {
      const next = new Set(prev);
      if (next.has(blueprintId)) {
        next.delete(blueprintId);
      } else {
        next.add(blueprintId);
      }
      return next;
    });
  };

  // Select/deselect all blueprints
  const toggleSelectAllBlueprints = () => {
    if (selectedBlueprints.size === orgBlueprints.length) {
      setSelectedBlueprints(new Set());
    } else {
      setSelectedBlueprints(new Set(orgBlueprints.map((bp: any) => bp.id)));
    }
  };

  // Open blueprint edit modal
  const openEditBlueprint = (blueprint: any) => {
    setEditingBlueprint(blueprint);
    const ed = blueprint.extractedData || {};
    setEditBlueprintData({
      name: blueprint.name || "",
      subjectName: blueprint.subjectName || ed.subjectName || "",
      trackName: blueprint.trackName || ed.trackName || "",
      courseTitle: blueprint.courseTitle || ed.courseTitle || "",
      lessonTitle: blueprint.lessonTitle || ed.lessonTitle || "",
      videoUrl: blueprint.videoUrl || "",
      region: blueprint.region || "",
      vertical: blueprint.vertical || "",
      theory: ed.theory || ed.executiveSummary || "",
      knowledgeCheck: ed.knowledgeCheck?.length > 0 
        ? ed.knowledgeCheck.map((q: any) => ({
            question: q.question || "",
            options: q.options?.length === 4 ? q.options : ["", "", "", ""],
            answer: q.answer || "",
          }))
        : [{ question: "", options: ["", "", "", ""], answer: "" }],
      discoveryMastery: ed.discoveryMastery?.length > 0
        ? ed.discoveryMastery
        : ed.discoveryQuestions?.map((dq: any) => typeof dq === 'string' ? dq : dq.question) || ["", "", ""],
      scenarioContext: ed.scenarioContext || "",
    });
  };

  // Save edited blueprint
  const handleSaveBlueprint = async () => {
    if (!contentSelectedOrg || !editingBlueprint) return;
    
    setIsUpdatingBlueprint(true);
    try {
      const extractedData = {
        theory: editBlueprintData.theory,
        knowledgeCheck: editBlueprintData.knowledgeCheck.filter(q => q.question.trim()),
        discoveryMastery: editBlueprintData.discoveryMastery.filter(q => q.trim()),
        scenarioContext: editBlueprintData.scenarioContext,
      };

      const res = await apiRequest("PATCH", `/api/organizations/${contentSelectedOrg.id}/blueprints/${editingBlueprint.id}`, {
        name: editBlueprintData.name,
        subjectName: editBlueprintData.subjectName,
        trackName: editBlueprintData.trackName,
        courseTitle: editBlueprintData.courseTitle,
        lessonTitle: editBlueprintData.lessonTitle,
        videoUrl: editBlueprintData.videoUrl,
        region: editBlueprintData.region,
        vertical: editBlueprintData.vertical,
        extractedData,
      });

      if (!res.ok) {
        const errorData = await res.json();
        throw new Error(errorData.message || "Failed to update blueprint");
      }

      refetchBlueprints();
      queryClient.invalidateQueries({ queryKey: ["/api/audit-logs"] });
      setEditingBlueprint(null);
      
      toast({
        title: "Blueprint Updated",
        description: "Your changes have been saved successfully.",
      });
    } catch (error: any) {
      toast({
        title: "Error",
        description: error.message || "Failed to update blueprint.",
        variant: "destructive",
      });
    } finally {
      setIsUpdatingBlueprint(false);
    }
  };

  // Add knowledge check question in edit modal
  const addEditKnowledgeCheck = () => {
    setEditBlueprintData(prev => ({
      ...prev,
      knowledgeCheck: [...prev.knowledgeCheck, { question: "", options: ["", "", "", ""], answer: "" }]
    }));
  };

  // Remove knowledge check question in edit modal
  const removeEditKnowledgeCheck = (index: number) => {
    setEditBlueprintData(prev => ({
      ...prev,
      knowledgeCheck: prev.knowledgeCheck.filter((_, i) => i !== index)
    }));
  };

  // Add discovery question in edit modal
  const addEditDiscoveryQuestion = () => {
    setEditBlueprintData(prev => ({
      ...prev,
      discoveryMastery: [...prev.discoveryMastery, ""]
    }));
  };

  // Remove discovery question in edit modal
  const removeEditDiscoveryQuestion = (index: number) => {
    setEditBlueprintData(prev => ({
      ...prev,
      discoveryMastery: prev.discoveryMastery.filter((_, i) => i !== index)
    }));
  };

  // Handle batch upload with framework alignment and auto-persona generation
  const handleBatchUpload = async () => {
    if (!contentSelectedOrg || batchFiles.length === 0) {
      toast({
        title: "Error",
        description: "Please select at least one file to process.",
        variant: "destructive",
      });
      return;
    }

    if (batchFiles.length > 10) {
      toast({
        title: "Error",
        description: "Maximum 10 files allowed per batch.",
        variant: "destructive",
      });
      return;
    }

    setIsBatchProcessing(true);
    try {
      const formData = new FormData();
      for (const file of batchFiles) {
        formData.append('documents', file);
      }
      if (batchRegion.trim()) {
        formData.append('region', batchRegion.trim());
      }
      if (batchVertical.trim()) {
        formData.append('vertical', batchVertical.trim());
      }
      if (batchParsingInstructions.trim()) {
        formData.append('parsingInstructions', batchParsingInstructions.trim());
      }
      formData.append('autoGeneratePersonas', String(batchAutoPersonas));

      const res = await fetch(`/api/organizations/${contentSelectedOrg.id}/blueprints/batch-upload`, {
        method: 'POST',
        body: formData,
        credentials: 'include',
      });

      if (!res.ok) {
        const errorData = await res.json();
        throw new Error(errorData.message || 'Failed to process batch upload');
      }

      const data = await res.json();
      
      // Reset form
      setBatchFiles([]);
      setBatchRegion("");
      setBatchVertical("");
      setBatchParsingInstructions("");
      
      // Refetch blueprints
      refetchBlueprints();
      queryClient.invalidateQueries({ queryKey: ["/api/audit-logs"] });

      toast({
        title: "Batch Processing Complete",
        description: `Processed ${data.processed} of ${batchFiles.length} files. ${batchAutoPersonas ? 'Personas auto-generated.' : ''}`,
      });
    } catch (error: any) {
      toast({
        title: "Error",
        description: error.message || "Failed to process batch upload.",
        variant: "destructive",
      });
    } finally {
      setIsBatchProcessing(false);
    }
  };

  // Generate AI personas for a blueprint
  const handleGeneratePersonas = async (blueprint: any) => {
    if (!contentSelectedOrg) return;
    
    setIsGeneratingPersonas(blueprint.id);
    try {
      const res = await apiRequest("POST", `/api/organizations/${contentSelectedOrg.id}/blueprints/${blueprint.id}/generate-personas`, {
        region: personaRegion || blueprint.region || undefined,
        vertical: personaVertical || blueprint.vertical || undefined,
        trackName: blueprint.trackName || blueprint.track
      });

      if (!res.ok) {
        const errorData = await res.json();
        throw new Error(errorData.message || 'Failed to generate personas');
      }

      const result = await res.json();
      
      refetchBlueprints();
      queryClient.invalidateQueries({ queryKey: ["/api/audit-logs"] });
      setPersonaSettingsBlueprint(null);
      setPersonaRegion("");
      setPersonaVertical("");
      
      toast({
        title: "Personas Generated",
        description: `Successfully generated ${result.personas?.length || 5} buyer personas.`,
      });
    } catch (error: any) {
      toast({
        title: "Error",
        description: error.message || "Failed to generate personas.",
        variant: "destructive",
      });
    } finally {
      setIsGeneratingPersonas(null);
    }
  };

  // Open persona settings dialog
  const openPersonaSettings = (blueprint: any) => {
    setPersonaSettingsBlueprint(blueprint);
    setPersonaRegion(blueprint.region || "");
    setPersonaVertical(blueprint.vertical || "");
  };

  // Create custom lesson manually
  const handleCreateLesson = async () => {
    if (!contentSelectedOrg) return;
    
    if (!lessonBuilderData.name.trim() || !lessonBuilderData.lessonTitle.trim()) {
      toast({
        title: "Error",
        description: "Please provide a lesson name and title.",
        variant: "destructive",
      });
      return;
    }

    setIsCreatingLesson(true);
    try {
      const res = await apiRequest("POST", `/api/organizations/${contentSelectedOrg.id}/custom-lessons`, {
        ...lessonBuilderData,
        knowledgeCheck: lessonBuilderData.knowledgeCheck.filter(q => q.question.trim()),
        discoveryMastery: lessonBuilderData.discoveryMastery.filter(q => q.trim()),
      });

      if (!res.ok) {
        const errorData = await res.json();
        throw new Error(errorData.message || 'Failed to create lesson');
      }

      // Reset form
      setLessonBuilderData({
        name: "",
        subjectName: "Sales Training",
        trackName: "Enterprise",
        courseTitle: "",
        lessonTitle: "",
        videoUrl: "",
        theory: "",
        knowledgeCheck: [{ question: "", options: ["", "", "", ""], answer: "" }],
        discoveryMastery: ["", "", ""],
        scenarioContext: "",
        track: "k12",
      });
      setShowLessonBuilder(false);
      
      // Refetch blueprints
      refetchBlueprints();
      queryClient.invalidateQueries({ queryKey: ["/api/audit-logs"] });

      toast({
        title: "Lesson Created",
        description: "Custom lesson has been created successfully.",
      });
    } catch (error: any) {
      toast({
        title: "Error",
        description: error.message || "Failed to create lesson.",
        variant: "destructive",
      });
    } finally {
      setIsCreatingLesson(false);
    }
  };

  // Add knowledge check question
  const addKnowledgeCheckQuestion = () => {
    setLessonBuilderData(prev => ({
      ...prev,
      knowledgeCheck: [...prev.knowledgeCheck, { question: "", options: ["", "", "", ""], answer: "" }],
    }));
  };

  // Update knowledge check question
  const updateKnowledgeCheck = (index: number, field: string, value: string | string[]) => {
    setLessonBuilderData(prev => ({
      ...prev,
      knowledgeCheck: prev.knowledgeCheck.map((q, i) => 
        i === index ? { ...q, [field]: value } : q
      ),
    }));
  };

  // Add discovery question
  const addDiscoveryQuestion = () => {
    setLessonBuilderData(prev => ({
      ...prev,
      discoveryMastery: [...prev.discoveryMastery, ""],
    }));
  };

  // Update discovery question
  const updateDiscoveryQuestion = (index: number, value: string) => {
    setLessonBuilderData(prev => ({
      ...prev,
      discoveryMastery: prev.discoveryMastery.map((q, i) => i === index ? value : q),
    }));
  };

  // Handle video upload for lesson builder
  const handleLessonVideoUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file || !selectedOrgId) return;

    const allowedTypes = ['video/mp4', 'video/webm', 'video/quicktime', 'video/x-msvideo', 'video/x-ms-wmv'];
    if (!allowedTypes.includes(file.type)) {
      toast({
        title: "Invalid file type",
        description: "Please upload a video file (MP4, WebM, MOV, AVI, or WMV)",
        variant: "destructive",
      });
      return;
    }

    if (file.size > 500 * 1024 * 1024) {
      toast({
        title: "File too large",
        description: "Video must be under 500MB",
        variant: "destructive",
      });
      return;
    }

    setIsUploadingVideo(true);
    try {
      const formData = new FormData();
      formData.append('video', file);
      formData.append('lessonId', 'lesson-builder-temp');
      formData.append('track', lessonBuilderData.track);

      const response = await fetch('/api/lesson-videos', {
        method: 'POST',
        body: formData,
        credentials: 'include',
      });

      if (!response.ok) {
        throw new Error('Failed to upload video');
      }

      const result = await response.json();
      setLessonBuilderData(prev => ({ ...prev, videoUrl: result.streamUrl || result.url }));
      toast({
        title: "Video uploaded",
        description: "Video has been uploaded successfully",
      });
    } catch (error) {
      toast({
        title: "Upload failed",
        description: error instanceof Error ? error.message : "Failed to upload video",
        variant: "destructive",
      });
    } finally {
      setIsUploadingVideo(false);
      event.target.value = '';
    }
  };

  // Update content (system prompts) mutation
  const updateContentMutation = useMutation({
    mutationFn: async (data: { id: number; systemPrompts: { k12?: string; enterprise?: string } }) => {
      const { id, ...updateData } = data;
      const res = await apiRequest("PATCH", `/api/organizations/${id}`, updateData);
      if (!res.ok) {
        const errorData = await res.json();
        throw new Error(errorData.message || "Failed to update content");
      }
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/organizations"] });
      queryClient.invalidateQueries({ queryKey: ["/api/audit-logs"] });
      toast({
        title: "Content Updated",
        description: "AI settings have been saved successfully.",
      });
    },
    onError: (error: Error) => {
      toast({
        title: "Error",
        description: error.message || "Failed to update content.",
        variant: "destructive",
      });
    },
  });

  // Push lessons mutation
  const pushLessonsMutation = useMutation({
    mutationFn: async () => {
      const res = await apiRequest("POST", "/api/organizations/push-lessons", {
        targetOrganizationIds: selectedPushTargets,
        overwrite: overwriteLessons,
      });
      if (!res.ok) {
        const errorData = await res.json();
        throw new Error(errorData.message || "Failed to push lessons");
      }
      return res.json();
    },
    onSuccess: (data) => {
      setPushResults(data);
      setSelectedPushTargets([]);
      queryClient.invalidateQueries({ queryKey: ["/api/audit-logs"] });
      toast({
        title: "Lessons Pushed",
        description: `Successfully updated ${data.summary.successful} client${data.summary.successful !== 1 ? 's' : ''}.`,
      });
    },
    onError: (error: Error) => {
      toast({
        title: "Error",
        description: error.message || "Failed to push lessons.",
        variant: "destructive",
      });
    },
  });

  // Delete lesson mutation
  const deleteLessonMutation = useMutation({
    mutationFn: async ({ orgId, lessonId }: { orgId: number; lessonId: number }) => {
      const res = await apiRequest("DELETE", `/api/organizations/${orgId}/lessons/${lessonId}`);
      if (!res.ok) {
        const errorData = await res.json();
        throw new Error(errorData.message || "Failed to delete lesson");
      }
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/organizations", contentSelectedOrg?.id, "lessons"] });
      queryClient.invalidateQueries({ queryKey: ["/api/audit-logs"] });
      toast({
        title: "Lesson Deleted",
        description: "The lesson has been removed successfully.",
      });
    },
    onError: (error: Error) => {
      toast({
        title: "Error",
        description: error.message || "Failed to delete lesson.",
        variant: "destructive",
      });
    },
  });

  // Toggle selection for push targets
  const togglePushTarget = (orgId: number) => {
    setSelectedPushTargets(prev => 
      prev.includes(orgId) 
        ? prev.filter(id => id !== orgId)
        : [...prev, orgId]
    );
    setPushResults(null); // Clear previous results when selection changes
  };

  // Auto-generate slug from company name
  const generateSlugFromName = (name: string) => {
    return name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .substring(0, 50);
  };

  const [slugManuallyEdited, setSlugManuallyEdited] = useState(false);

  const handleNameChange = (name: string) => {
    setNewClientName(name);
    // Auto-generate slug only if user hasn't manually edited it
    if (!slugManuallyEdited) {
      setNewClientSlug(generateSlugFromName(name));
    }
  };

  const handleSlugChange = (slug: string) => {
    setSlugManuallyEdited(true);
    setNewClientSlug(slug.toLowerCase().replace(/[^a-z0-9-]/g, ''));
  };

  const handleCreateClient = () => {
    if (!newClientName.trim()) {
      toast({
        title: "Error",
        description: "Please enter a company name.",
        variant: "destructive",
      });
      return;
    }
    if (!newClientSlug.trim()) {
      toast({
        title: "Error",
        description: "Please enter a subdomain/slug.",
        variant: "destructive",
      });
      return;
    }
    if (!/^[a-z0-9-]+$/.test(newClientSlug)) {
      toast({
        title: "Error",
        description: "Subdomain must be lowercase letters, numbers, and hyphens only.",
        variant: "destructive",
      });
      return;
    }
    createMutation.mutate({
      name: newClientName.trim(),
      slug: newClientSlug.trim(),
      brandColor: newClientBrandColor,
      logoUrl: newClientLogo.trim(),
      defaultTrack: newClientTrack,
      cloneFromMaster,
    });
  };

  const getInviteLink = (org: Organization) => {
    // Use the org_id-based signup link as the primary format for new clients
    return `${window.location.origin}/signup?org_id=${org.id}`;
  };

  const copyCreatedInviteLink = async () => {
    if (!createdOrg) return;
    const inviteUrl = getInviteLink(createdOrg);
    await navigator.clipboard.writeText(inviteUrl);
    setCopiedInviteLink(true);
    setTimeout(() => setCopiedInviteLink(false), 2000);
    toast({
      title: "Link Copied",
      description: "Invitation link has been copied to clipboard.",
    });
  };

  const copyInviteLink = async (org: Organization) => {
    // Use the org_id-based format for consistency
    const inviteUrl = `${window.location.origin}/signup?org_id=${org.id}`;
    await navigator.clipboard.writeText(inviteUrl);
    setCopiedId(org.id);
    setTimeout(() => setCopiedId(null), 2000);
    toast({
      title: "Link Copied",
      description: "Invite link has been copied to clipboard.",
    });
  };

  const clientOrgs = organizations.filter(org => !org.isMaster && !org.isTemplate);
  
  // Sync security settings when master org loads
  useEffect(() => {
    if (masterOrg) {
      setRequire2FA(masterOrg.require2FA ?? false);
      setSessionTimeout(masterOrg.sessionTimeoutMinutes ?? 30);
    }
  }, [masterOrg]);
  
  const handleSaveSecuritySettings = () => {
    if (!masterOrg) {
      toast({
        title: "Error",
        description: "No master organization available to update.",
        variant: "destructive",
      });
      return;
    }
    
    // Validate session timeout
    const validatedTimeout = Math.max(5, Math.min(480, sessionTimeout || 30));
    if (validatedTimeout !== sessionTimeout) {
      setSessionTimeout(validatedTimeout);
    }
    
    updateSecurityMutation.mutate({
      require2FA,
      sessionTimeoutMinutes: validatedTimeout,
    });
  };

  return (
    <div className="min-h-screen bg-background">
      <div className="max-w-7xl mx-auto p-6 space-y-8">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-4">
            <Link href="/manager">
              <Button variant="ghost" size="icon" data-testid="button-back">
                <ArrowLeft className="h-5 w-5" />
              </Button>
            </Link>
            <div>
              <h1 className="text-3xl font-bold tracking-tight">Partner Admin</h1>
              <p className="text-muted-foreground">Manage client organizations and invite links</p>
            </div>
          </div>

          <Dialog open={isCreateOpen} onOpenChange={setIsCreateOpen}>
            <DialogTrigger asChild>
              <Button data-testid="button-create-client">
                <Plus className="h-4 w-4 mr-2" />
                Create New Client
              </Button>
            </DialogTrigger>
            <DialogContent className="sm:max-w-lg">
              <DialogHeader>
                <DialogTitle>Create New Client</DialogTitle>
                <DialogDescription>
                  Add a new client organization to your partner network.
                </DialogDescription>
              </DialogHeader>
              <div className="space-y-4 py-4">
                <div className="space-y-2">
                  <Label htmlFor="client-name">Company Name</Label>
                  <Input
                    id="client-name"
                    placeholder="e.g., Acme Corporation"
                    value={newClientName}
                    onChange={(e) => handleNameChange(e.target.value)}
                    data-testid="input-client-name"
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="client-slug">Subdomain / Slug</Label>
                  <div className="flex items-center gap-2">
                    <Input
                      id="client-slug"
                      placeholder="e.g., acme-corp"
                      value={newClientSlug}
                      onChange={(e) => handleSlugChange(e.target.value)}
                      className="font-mono"
                      data-testid="input-client-slug"
                    />
                  </div>
                  <p className="text-xs text-muted-foreground">
                    This will be used in signup links: yourapp.com/signup?org=<span className="font-mono">{newClientSlug || 'slug'}</span>
                  </p>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="client-brand-color">Primary Brand Color</Label>
                  <div className="flex items-center gap-3">
                    <input
                      type="color"
                      id="client-brand-color"
                      value={newClientBrandColor}
                      onChange={(e) => setNewClientBrandColor(e.target.value)}
                      className="h-10 w-14 rounded-md border cursor-pointer"
                      data-testid="input-brand-color"
                    />
                    <Input
                      value={newClientBrandColor}
                      onChange={(e) => setNewClientBrandColor(e.target.value)}
                      placeholder="#4900E7"
                      className="font-mono w-28"
                      maxLength={7}
                      data-testid="input-brand-color-hex"
                    />
                    <div 
                      className="h-10 flex-1 rounded-md border flex items-center justify-center text-white text-sm font-medium"
                      style={{ backgroundColor: newClientBrandColor }}
                    >
                      Preview
                    </div>
                  </div>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="logo-url">Logo URL (optional)</Label>
                  <Input
                    id="logo-url"
                    placeholder="https://example.com/logo.png"
                    value={newClientLogo}
                    onChange={(e) => setNewClientLogo(e.target.value)}
                    data-testid="input-logo-url"
                  />
                </div>
                <div className="space-y-2">
                  <Label>Training Track</Label>
                  <div className="flex gap-2">
                    <Button
                      type="button"
                      variant={newClientTrack === "k12" ? "default" : "outline"}
                      onClick={() => setNewClientTrack("k12")}
                      className="flex-1"
                      data-testid="button-track-k12"
                    >
                      K-12 (MEDDIC)
                    </Button>
                    <Button
                      type="button"
                      variant={newClientTrack === "enterprise" ? "default" : "outline"}
                      onClick={() => setNewClientTrack("enterprise")}
                      className="flex-1"
                      data-testid="button-track-enterprise"
                    >
                      Enterprise (MEDDPIC)
                    </Button>
                    <Button
                      type="button"
                      variant={newClientTrack === "custom" ? "default" : "outline"}
                      onClick={() => setNewClientTrack("custom")}
                      className="flex-1"
                      data-testid="button-track-custom"
                    >
                      Custom
                    </Button>
                  </div>
                  {newClientTrack === "custom" && (
                    <p className="text-xs text-muted-foreground">
                      Custom track requires uploading client IP content after creation.
                    </p>
                  )}
                </div>
                <div className="flex items-center justify-between rounded-lg border p-4">
                  <div className="space-y-0.5">
                    <Label htmlFor="clone-master" className="text-base">Clone From Master</Label>
                    <p className="text-sm text-muted-foreground">
                      Copy lessons and system prompts from the master organization
                    </p>
                  </div>
                  <Switch
                    id="clone-master"
                    checked={cloneFromMaster}
                    onCheckedChange={setCloneFromMaster}
                    data-testid="switch-clone-master"
                  />
                </div>
                {cloneFromMaster && masterOrg && (
                  <div className="rounded-lg bg-muted p-3">
                    <p className="text-sm text-muted-foreground">
                      Cloning from: <span className="font-medium text-foreground">{masterOrg.name}</span>
                    </p>
                  </div>
                )}
                {cloneFromMaster && !masterOrg && (
                  <div className="rounded-lg bg-amber-500/10 border border-amber-500/20 p-3">
                    <p className="text-sm text-amber-600 dark:text-amber-400">
                      No master organization found. Default curriculum will be used.
                    </p>
                  </div>
                )}
              </div>
              <DialogFooter>
                <Button variant="outline" onClick={() => setIsCreateOpen(false)}>
                  Cancel
                </Button>
                <Button 
                  onClick={handleCreateClient} 
                  disabled={createMutation.isPending}
                  data-testid="button-confirm-create"
                >
                  {createMutation.isPending && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
                  Create Client
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>

          <Dialog open={isSuccessOpen} onOpenChange={setIsSuccessOpen}>
            <DialogContent className="sm:max-w-md">
              <DialogHeader>
                <div className="mx-auto mb-4 h-12 w-12 rounded-full bg-green-100 dark:bg-green-900/30 flex items-center justify-center">
                  <Check className="h-6 w-6 text-green-600 dark:text-green-400" />
                </div>
                <DialogTitle className="text-center">Client Created Successfully</DialogTitle>
                <DialogDescription className="text-center">
                  {createdOrg?.name} has been created with lessons and system prompts cloned from master.
                </DialogDescription>
              </DialogHeader>
              <div className="space-y-4 py-4">
                <div className="space-y-2">
                  <Label>Signup Link (Recommended)</Label>
                  <div className="flex items-center gap-2">
                    <Input
                      readOnly
                      value={createdOrg ? getInviteLink(createdOrg) : ''}
                      className="font-mono text-sm"
                      data-testid="input-created-invite-link"
                    />
                    <Button
                      variant="outline"
                      size="icon"
                      onClick={copyCreatedInviteLink}
                      data-testid="button-copy-created-link"
                    >
                      {copiedInviteLink ? (
                        <Check className="h-4 w-4 text-green-500" />
                      ) : (
                        <Copy className="h-4 w-4" />
                      )}
                    </Button>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Share this link with your client to invite users to their organization.
                  </p>
                </div>
                {createdOrg && (
                  <div className="rounded-lg border p-4 space-y-2">
                    <div className="flex items-center gap-2">
                      <div 
                        className="h-4 w-4 rounded-full border"
                        style={{ backgroundColor: createdOrg.brandColor || '#4900E7' }}
                      />
                      <span className="font-medium">{createdOrg.name}</span>
                    </div>
                    <div className="text-sm text-muted-foreground">
                      Subdomain: <span className="font-mono">{createdOrg.slug}</span>
                    </div>
                  </div>
                )}
              </div>
              <DialogFooter>
                <Button 
                  onClick={() => {
                    setIsSuccessOpen(false);
                    setCreatedOrg(null);
                  }}
                  className="w-full"
                  data-testid="button-close-success"
                >
                  Done
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </div>

        <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-6">
          <TabsList className="grid w-full max-w-5xl grid-cols-7">
            <TabsTrigger value="analytics" className="flex items-center gap-2" data-testid="tab-analytics">
              <BarChart3 className="h-4 w-4" />
              Analytics
            </TabsTrigger>
            <TabsTrigger value="clients" className="flex items-center gap-2" data-testid="tab-clients">
              <Building2 className="h-4 w-4" />
              Clients
            </TabsTrigger>
            <TabsTrigger value="learners" className="flex items-center gap-2" data-testid="tab-learners">
              <Users className="h-4 w-4" />
              Learners
            </TabsTrigger>
            <TabsTrigger value="content" className="flex items-center gap-2" data-testid="tab-content">
              <Palette className="h-4 w-4" />
              Content
            </TabsTrigger>
            <TabsTrigger value="lessons" className="flex items-center gap-2" data-testid="tab-lessons">
              <BookOpen className="h-4 w-4" />
              Lessons
            </TabsTrigger>
            <TabsTrigger value="security" className="flex items-center gap-2" data-testid="tab-security">
              <Shield className="h-4 w-4" />
              Security
            </TabsTrigger>
            <TabsTrigger value="demo" className="flex items-center gap-2" data-testid="tab-demo">
              <Activity className="h-4 w-4" />
              Demo
            </TabsTrigger>
            <TabsTrigger value="usage" className="flex items-center gap-2" data-testid="tab-usage">
              <Zap className="h-4 w-4" />
              Usage
            </TabsTrigger>
          </TabsList>

          {/* Analytics Tab */}
          <TabsContent value="analytics" className="space-y-6">
            {selectedOrgId && orgDetails ? (
              /* Organization Detail View */
              <div className="space-y-6">
                <Button 
                  variant="ghost" 
                  onClick={() => setSelectedOrgId(null)}
                  className="mb-4"
                  data-testid="button-back-to-analytics"
                >
                  <ArrowLeft className="h-4 w-4 mr-2" />
                  Back to Analytics
                </Button>

                <div className="flex items-center gap-4 mb-6">
                  {orgDetails.organization.logoUrl ? (
                    <img
                      src={orgDetails.organization.logoUrl}
                      alt={`${orgDetails.organization.name} logo`}
                      className="h-16 w-16 rounded-lg object-cover"
                    />
                  ) : (
                    <div 
                      className="h-16 w-16 rounded-lg flex items-center justify-center"
                      style={{ backgroundColor: orgDetails.organization.brandColor || '#4900E7' }}
                    >
                      <Building2 className="h-8 w-8 text-white" />
                    </div>
                  )}
                  <div>
                    <h2 className="text-2xl font-bold">{orgDetails.organization.name}</h2>
                    <p className="text-muted-foreground">
                      {orgDetails.totalUsers} learners | {orgDetails.totalSessions} sessions
                    </p>
                  </div>
                </div>

                <Card>
                  <CardHeader>
                    <CardTitle>Learner Progress</CardTitle>
                    <CardDescription>Track individual learner progress and performance</CardDescription>
                  </CardHeader>
                  <CardContent>
                    {isLoadingOrgDetails ? (
                      <div className="flex items-center justify-center py-8">
                        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
                      </div>
                    ) : orgDetails.learners.length === 0 ? (
                      <div className="text-center py-8 text-muted-foreground">
                        No learners have joined this organization yet.
                      </div>
                    ) : (
                      <Table>
                        <TableHeader>
                          <TableRow>
                            <TableHead>Name</TableHead>
                            <TableHead>Track</TableHead>
                            <TableHead>Level</TableHead>
                            <TableHead>Sessions</TableHead>
                            <TableHead>Avg Score</TableHead>
                            <TableHead>Last Active</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {orgDetails.learners.map((learner) => (
                            <TableRow key={learner.id} data-testid={`row-learner-${learner.id}`}>
                              <TableCell>
                                <div>
                                  <div className="font-medium">{learner.name}</div>
                                  <div className="text-sm text-muted-foreground">{learner.email || 'No email'}</div>
                                </div>
                              </TableCell>
                              <TableCell>
                                <Badge variant="outline">
                                  {learner.track === 'k12' ? 'K-12' : learner.track === 'custom' ? 'Custom' : 'Enterprise'}
                                </Badge>
                              </TableCell>
                              <TableCell className="capitalize">{learner.baselineLevel}</TableCell>
                              <TableCell>{learner.totalSessions}</TableCell>
                              <TableCell>
                                {learner.completedSessions > 0 ? `${learner.averageScore}%` : '-'}
                              </TableCell>
                              <TableCell>
                                {learner.lastActivity 
                                  ? new Date(learner.lastActivity).toLocaleDateString() 
                                  : 'Never'}
                              </TableCell>
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
                    )}
                  </CardContent>
                </Card>
              </div>
            ) : (
              /* Main Analytics View */
              <div className="space-y-6">
                {/* Key Metrics Cards */}
                <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
                  <Card>
                    <CardHeader className="flex flex-row items-center justify-between gap-4 space-y-0 pb-2">
                      <CardTitle className="text-sm font-medium">Active Organizations</CardTitle>
                      <Building2 className="h-4 w-4 text-muted-foreground" />
                    </CardHeader>
                    <CardContent>
                      <div className="text-2xl font-bold" data-testid="text-active-orgs">
                        {isLoadingAnalytics ? '-' : analyticsSummary?.totalOrganizations || 0}
                      </div>
                      <p className="text-xs text-muted-foreground">Client organizations</p>
                    </CardContent>
                  </Card>

                  <Card>
                    <CardHeader className="flex flex-row items-center justify-between gap-4 space-y-0 pb-2">
                      <CardTitle className="text-sm font-medium">Total Learners</CardTitle>
                      <Users className="h-4 w-4 text-muted-foreground" />
                    </CardHeader>
                    <CardContent>
                      <div className="text-2xl font-bold" data-testid="text-total-learners">
                        {isLoadingAnalytics ? '-' : analyticsSummary?.totalLearners || 0}
                      </div>
                      <p className="text-xs text-muted-foreground">Across all organizations</p>
                    </CardContent>
                  </Card>

                  <Card>
                    <CardHeader className="flex flex-row items-center justify-between gap-4 space-y-0 pb-2">
                      <CardTitle className="text-sm font-medium">AI Roleplay Sessions</CardTitle>
                      <MessageSquare className="h-4 w-4 text-muted-foreground" />
                    </CardHeader>
                    <CardContent>
                      <div className="text-2xl font-bold" data-testid="text-total-sessions">
                        {isLoadingAnalytics ? '-' : analyticsSummary?.totalSessions || 0}
                      </div>
                      <p className="text-xs text-muted-foreground">Total completed</p>
                    </CardContent>
                  </Card>

                  <Card>
                    <CardHeader className="flex flex-row items-center justify-between gap-4 space-y-0 pb-2">
                      <CardTitle className="text-sm font-medium">Monthly AI Cost</CardTitle>
                      <TrendingUp className="h-4 w-4 text-muted-foreground" />
                    </CardHeader>
                    <CardContent>
                      <div className="text-2xl font-bold" data-testid="text-monthly-cost">
                        ${isLoadingAnalytics ? '-' : (analyticsSummary?.monthlyCost || 0).toFixed(2)}
                      </div>
                      <p className="text-xs text-muted-foreground">
                        {((analyticsSummary?.monthlyTokens.total || 0) / 1000).toFixed(1)}K tokens
                      </p>
                    </CardContent>
                  </Card>
                </div>

                {/* Token Usage Bar Chart */}
                <Card>
                  <CardHeader>
                    <CardTitle>AI Token Usage by Organization</CardTitle>
                    <CardDescription>Monthly token usage for cost monitoring</CardDescription>
                  </CardHeader>
                  <CardContent>
                    {isLoadingOrgStats ? (
                      <div className="flex items-center justify-center py-8">
                        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
                      </div>
                    ) : orgsWithStats.length === 0 ? (
                      <div className="text-center py-8 text-muted-foreground">
                        No organizations with usage data yet.
                      </div>
                    ) : (
                      <div className="h-[300px]">
                        <ResponsiveContainer width="100%" height="100%">
                          <BarChart data={orgsWithStats.slice(0, 10)} layout="vertical" margin={{ left: 100 }}>
                            <CartesianGrid strokeDasharray="3 3" className="stroke-muted" />
                            <XAxis type="number" tickFormatter={(v) => `${(v / 1000).toFixed(0)}K`} />
                            <YAxis dataKey="name" type="category" width={90} tick={{ fontSize: 12 }} />
                            <Tooltip 
                              formatter={(value: number) => [`${value.toLocaleString()} tokens`, 'Usage']}
                              labelFormatter={(label) => `${label}`}
                            />
                            <Bar dataKey="monthlyTokens" radius={[0, 4, 4, 0]}>
                              {orgsWithStats.slice(0, 10).map((entry, index) => (
                                <Cell 
                                  key={`cell-${index}`} 
                                  fill={entry.brandColor || '#4900E7'} 
                                  className="opacity-80 hover:opacity-100"
                                />
                              ))}
                            </Bar>
                          </BarChart>
                        </ResponsiveContainer>
                      </div>
                    )}
                  </CardContent>
                </Card>

                {/* Client List Table */}
                <Card>
                  <CardHeader>
                    <CardTitle>Client Organizations</CardTitle>
                    <CardDescription>Click on a client to view detailed learner progress</CardDescription>
                  </CardHeader>
                  <CardContent>
                    {isLoadingOrgStats ? (
                      <div className="flex items-center justify-center py-8">
                        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
                      </div>
                    ) : orgsWithStats.length === 0 ? (
                      <div className="text-center py-8 text-muted-foreground">
                        No client organizations yet. Create your first client to get started.
                      </div>
                    ) : (
                      <Table>
                        <TableHeader>
                          <TableRow>
                            <TableHead>Organization</TableHead>
                            <TableHead>Date Created</TableHead>
                            <TableHead>Users</TableHead>
                            <TableHead>Sessions</TableHead>
                            <TableHead>Status</TableHead>
                            <TableHead></TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {orgsWithStats.map((org) => (
                            <TableRow 
                              key={org.id} 
                              className="cursor-pointer hover-elevate"
                              onClick={() => setSelectedOrgId(org.id)}
                              data-testid={`row-org-${org.id}`}
                            >
                              <TableCell>
                                <div className="flex items-center gap-3">
                                  <div 
                                    className="h-8 w-8 rounded-md flex items-center justify-center"
                                    style={{ backgroundColor: org.brandColor || '#4900E7' }}
                                  >
                                    <Building2 className="h-4 w-4 text-white" />
                                  </div>
                                  <div>
                                    <div className="font-medium">{org.name}</div>
                                    {org.slug && (
                                      <div className="text-xs text-muted-foreground font-mono">{org.slug}</div>
                                    )}
                                  </div>
                                </div>
                              </TableCell>
                              <TableCell>
                                {org.createdAt ? new Date(org.createdAt).toLocaleDateString() : '-'}
                              </TableCell>
                              <TableCell>{org.userCount}</TableCell>
                              <TableCell>{org.sessionCount}</TableCell>
                              <TableCell>
                                <Badge variant={org.isActive ? "default" : "secondary"}>
                                  {org.isActive ? 'Active' : 'Inactive'}
                                </Badge>
                              </TableCell>
                              <TableCell>
                                <ChevronRight className="h-4 w-4 text-muted-foreground" />
                              </TableCell>
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
                    )}
                  </CardContent>
                </Card>
              </div>
            )}
          </TabsContent>

          <TabsContent value="clients" className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between gap-4 space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Total Clients</CardTitle>
              <Building2 className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold" data-testid="text-total-clients">{clientOrgs.length}</div>
              <p className="text-xs text-muted-foreground">Active organizations</p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between gap-4 space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Master Organization</CardTitle>
              <Users className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold" data-testid="text-master-org">
                {masterOrg?.name || "Not Set"}
              </div>
              <p className="text-xs text-muted-foreground">Template source</p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between gap-4 space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Invite Links</CardTitle>
              <LinkIcon className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold" data-testid="text-invite-links">{clientOrgs.length}</div>
              <p className="text-xs text-muted-foreground">Active invite links</p>
            </CardContent>
          </Card>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>Client Organizations</CardTitle>
            <CardDescription>Manage your partner network clients and their invite links</CardDescription>
          </CardHeader>
          <CardContent>
            {organizationsLoading ? (
              <div className="flex items-center justify-center py-8">
                <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
              </div>
            ) : clientOrgs.length === 0 ? (
              <div className="text-center py-12">
                <Building2 className="h-12 w-12 mx-auto text-muted-foreground mb-4" />
                <h3 className="text-lg font-medium mb-2">No clients yet</h3>
                <p className="text-muted-foreground mb-4">
                  Create your first client organization to get started.
                </p>
                <Button onClick={() => setIsCreateOpen(true)} data-testid="button-create-first-client">
                  <Plus className="h-4 w-4 mr-2" />
                  Create New Client
                </Button>
              </div>
            ) : (
              <div className="space-y-4">
                {clientOrgs.map((org) => (
                  <div
                    key={org.id}
                    className="flex items-center justify-between p-4 rounded-lg border hover-elevate"
                    data-testid={`card-client-${org.id}`}
                  >
                    <div className="flex items-center gap-4">
                      {org.logoUrl ? (
                        <img
                          src={org.logoUrl}
                          alt={`${org.name} logo`}
                          className="h-10 w-10 rounded-md object-cover"
                        />
                      ) : (
                        <div className="h-10 w-10 rounded-md bg-primary/10 flex items-center justify-center">
                          <Building2 className="h-5 w-5 text-primary" />
                        </div>
                      )}
                      <div>
                        <h4 className="font-medium" data-testid={`text-client-name-${org.id}`}>{org.name}</h4>
                        <p className="text-sm text-muted-foreground">
                          Created {org.createdAt ? new Date(org.createdAt).toLocaleDateString() : "Recently"}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <Badge variant="outline" className="font-mono text-xs">
                        {org.inviteCode}
                      </Badge>
                      <Button
                        variant="outline"
                        size="icon"
                        onClick={() => copyInviteLink(org)}
                        data-testid={`button-copy-link-${org.id}`}
                      >
                        {copiedId === org.id ? (
                          <Check className="h-4 w-4 text-green-500" />
                        ) : (
                          <Copy className="h-4 w-4" />
                        )}
                      </Button>
                      <Button
                        variant="outline"
                        size="icon"
                        onClick={() => window.open(`/invite/${org.inviteCode}`, '_blank')}
                        data-testid={`button-open-link-${org.id}`}
                      >
                        <ExternalLink className="h-4 w-4" />
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => window.open(`/learner-preview/${org.id}`, '_blank')}
                        data-testid={`button-view-as-learner-${org.id}`}
                      >
                        <Eye className="h-4 w-4 mr-1" />
                        View as Learner
                      </Button>
                      <Button
                        variant="outline"
                        size="icon"
                        onClick={() => openEditDialog(org)}
                        data-testid={`button-edit-${org.id}`}
                      >
                        <Settings className="h-4 w-4" />
                      </Button>
                      <AlertDialog>
                        <AlertDialogTrigger asChild>
                          <Button
                            variant="outline"
                            size="icon"
                            className="text-destructive hover:text-destructive"
                            data-testid={`button-delete-${org.id}`}
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </AlertDialogTrigger>
                        <AlertDialogContent>
                          <AlertDialogHeader>
                            <AlertDialogTitle>Delete Client</AlertDialogTitle>
                            <AlertDialogDescription>
                              Are you sure you want to delete {org.name}? This action cannot be undone.
                            </AlertDialogDescription>
                          </AlertDialogHeader>
                          <AlertDialogFooter>
                            <AlertDialogCancel>Cancel</AlertDialogCancel>
                            <AlertDialogAction
                              onClick={() => deleteMutation.mutate(org.id)}
                              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                            >
                              Delete
                            </AlertDialogAction>
                          </AlertDialogFooter>
                        </AlertDialogContent>
                      </AlertDialog>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
          </TabsContent>

          {/* Learners Tab - Add learners to organizations */}
          <TabsContent value="learners" className="space-y-6">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <UserPlus className="h-5 w-5" />
                  Add Learners
                </CardTitle>
                <CardDescription>
                  Add individual learners or upload a CSV file to bulk import users to a client organization.
                </CardDescription>
                <div className="flex items-center gap-2 mt-3">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={async () => {
                      const testEmail = prompt("Enter an email address to send a test email to:");
                      if (!testEmail) return;
                      try {
                        const response = await fetch("/api/test-email", {
                          method: "POST",
                          headers: { "Content-Type": "application/json" },
                          credentials: "include",
                          body: JSON.stringify({ email: testEmail }),
                        });
                        const data = await response.json();
                        if (response.ok) {
                          toast({ title: "Test email sent", description: `Email sent to ${testEmail}. Check your inbox (and spam folder).` });
                        } else {
                          toast({ title: "Email failed", description: data.error || "Failed to send test email", variant: "destructive" });
                        }
                      } catch (error: any) {
                        toast({ title: "Email failed", description: error.message || "Failed to send test email", variant: "destructive" });
                      }
                    }}
                    data-testid="button-test-email"
                  >
                    <Mail className="h-4 w-4 mr-2" />
                    Test Email
                  </Button>
                </div>
              </CardHeader>
              <CardContent className="space-y-6">
                {/* Organization Selector */}
                <div className="space-y-2">
                  <Label className="text-base">Select Organization</Label>
                  <div className="grid gap-2 max-h-96 overflow-y-auto">
                    {clientOrgs.map((org) => (
                      <div key={org.id} className="space-y-1">
                        <div
                          className={`flex items-center gap-3 p-3 rounded-lg border cursor-pointer transition-colors ${
                            learnerSelectedOrg?.id === org.id
                              ? 'border-primary bg-primary/5'
                              : 'hover:bg-muted/50'
                          }`}
                          data-testid={`learner-org-${org.id}`}
                        >
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              setExpandedOrgId(expandedOrgId === org.id ? null : org.id);
                            }}
                            className="p-1 hover:bg-muted rounded transition-transform"
                            data-testid={`toggle-learners-${org.id}`}
                          >
                            <ChevronRight 
                              className={`h-4 w-4 transition-transform ${expandedOrgId === org.id ? 'rotate-90' : ''}`} 
                            />
                          </button>
                          <div 
                            className="flex items-center gap-3 flex-1"
                            onClick={() => {
                              setLearnerSelectedOrg(org);
                              setEditWelcomeEmailSubject(org.welcomeEmailSubject || "");
                              setEditWelcomeEmailBody(org.welcomeEmailBody || "");
                            }}
                          >
                            {org.logoUrl ? (
                              <img
                                src={org.logoUrl}
                                alt={`${org.name} logo`}
                                className="h-8 w-8 rounded object-cover"
                              />
                            ) : (
                              <div 
                                className="h-8 w-8 rounded flex items-center justify-center"
                                style={{ backgroundColor: org.brandColor || '#4900E7' }}
                              >
                                <Building2 className="h-4 w-4 text-white" />
                              </div>
                            )}
                            <span className="font-medium">{org.name}</span>
                          </div>
                          <Badge variant="secondary" className="text-xs">
                            {orgsWithStats.find(s => s.id === org.id)?.userCount || 0} learners
                          </Badge>
                        </div>
                        
                        {/* Learner dropdown */}
                        {expandedOrgId === org.id && (
                          <div className="ml-8 pl-4 border-l-2 border-muted space-y-1">
                            {isLoadingOrgLearners ? (
                              <div className="flex items-center gap-2 p-2 text-sm text-muted-foreground">
                                <Loader2 className="h-3 w-3 animate-spin" />
                                Loading learners...
                              </div>
                            ) : orgLearners.length === 0 ? (
                              <div className="p-2 text-sm text-muted-foreground">
                                No learners in this organization yet
                              </div>
                            ) : (
                              orgLearners.map((learner) => {
                                const roles = learner.orgRoles || ["learner"];
                                const isOrgAdmin = roles.includes("admin");
                                const isLearner = roles.includes("learner");
                                
                                return (
                                <div 
                                  key={learner.id}
                                  className="flex items-center gap-2 p-2 rounded hover:bg-muted/50 text-sm group"
                                  data-testid={`learner-row-${learner.id}`}
                                >
                                  <Users className="h-3 w-3 text-muted-foreground" />
                                  <span className="font-medium">{learner.name || 'Unnamed'}</span>
                                  <span className="text-muted-foreground">({learner.email})</span>
                                  
                                  {/* Role badges */}
                                  <div className="flex gap-1 flex-1">
                                    {isLearner && (
                                      <Badge variant="secondary" className="text-[10px] px-1.5 py-0">
                                        Learner
                                      </Badge>
                                    )}
                                    {isOrgAdmin && (
                                      <Badge variant="default" className="text-[10px] px-1.5 py-0 bg-primary">
                                        Admin
                                      </Badge>
                                    )}
                                  </div>
                                  
                                  {/* Role toggle for Admin */}
                                  <div className="flex items-center gap-1 mr-2" title={isOrgAdmin ? "Remove Admin role" : "Make Admin"}>
                                    <span className="text-[10px] text-muted-foreground">Admin:</span>
                                    <Switch
                                      checked={isOrgAdmin}
                                      onCheckedChange={(checked) => {
                                        const newRoles = checked 
                                          ? [...roles.filter(r => r !== "admin"), "admin"]
                                          : roles.filter(r => r !== "admin");
                                        // Ensure at least learner role
                                        if (newRoles.length === 0) newRoles.push("learner");
                                        if (!newRoles.includes("learner")) newRoles.push("learner");
                                        updateUserRolesMutation.mutate({ userId: learner.id, roles: newRoles });
                                      }}
                                      disabled={updateUserRolesMutation.isPending}
                                      className="scale-75"
                                      data-testid={`switch-admin-${learner.id}`}
                                    />
                                  </div>
                                  
                                  <div className="invisible group-hover:visible flex gap-1">
                                    <Button
                                      size="icon"
                                      variant="ghost"
                                      className="h-6 w-6"
                                      onClick={() => {
                                        setEditingLearner({ id: learner.id, name: learner.name || '', email: learner.email });
                                        setEditLearnerName(learner.name || '');
                                        setEditLearnerEmail(learner.email);
                                      }}
                                      data-testid={`button-edit-learner-${learner.id}`}
                                    >
                                      <Pencil className="h-3 w-3" />
                                    </Button>
                                    <Button
                                      size="icon"
                                      variant="ghost"
                                      className="h-6 w-6 text-destructive hover:text-destructive"
                                      onClick={() => setLearnerToDelete({ id: learner.id, name: learner.name || 'this learner' })}
                                      data-testid={`button-delete-learner-${learner.id}`}
                                    >
                                      <Trash2 className="h-3 w-3" />
                                    </Button>
                                  </div>
                                </div>
                              );
                              })
                            )}
                          </div>
                        )}
                      </div>
                    ))}
                    {clientOrgs.length === 0 && (
                      <div className="text-center py-8 text-muted-foreground">
                        <Building2 className="h-8 w-8 mx-auto mb-2 opacity-50" />
                        <p>No client organizations yet</p>
                        <p className="text-sm">Create a client in the Clients tab first</p>
                      </div>
                    )}
                  </div>
                </div>

                {learnerSelectedOrg && (
                  <>
                    {/* Upload Mode Toggle */}
                    <div className="flex items-center gap-4 border-b pb-4">
                      <Button
                        variant={uploadMode === "manual" ? "default" : "outline"}
                        onClick={() => setUploadMode("manual")}
                        data-testid="button-manual-mode"
                      >
                        <UserPlus className="h-4 w-4 mr-2" />
                        Manual Entry
                      </Button>
                      <Button
                        variant={uploadMode === "csv" ? "default" : "outline"}
                        onClick={() => setUploadMode("csv")}
                        data-testid="button-csv-mode"
                      >
                        <Upload className="h-4 w-4 mr-2" />
                        CSV Upload
                      </Button>
                    </div>

                    {uploadMode === "manual" ? (
                      /* Manual Entry Form */
                      <div className="space-y-4">
                        <div className="grid grid-cols-2 gap-4">
                          <div className="space-y-2">
                            <Label>First Name</Label>
                            <Input
                              value={learnerFirstName}
                              onChange={(e) => setLearnerFirstName(e.target.value)}
                              placeholder="John"
                              data-testid="input-learner-firstname"
                            />
                          </div>
                          <div className="space-y-2">
                            <Label>Last Name</Label>
                            <Input
                              value={learnerLastName}
                              onChange={(e) => setLearnerLastName(e.target.value)}
                              placeholder="Doe"
                              data-testid="input-learner-lastname"
                            />
                          </div>
                        </div>
                        <div className="space-y-2">
                          <Label>Email Address</Label>
                          <Input
                            type="email"
                            value={learnerEmail}
                            onChange={(e) => setLearnerEmail(e.target.value)}
                            placeholder="john.doe@company.com"
                            data-testid="input-learner-email"
                          />
                        </div>
                        <div className="flex items-center justify-between p-3 rounded-lg border bg-muted/30">
                          <div className="flex items-center gap-3">
                            <Mail className="h-4 w-4 text-muted-foreground" />
                            <div>
                              <Label className="text-sm font-medium">Send Welcome Email</Label>
                              <p className="text-xs text-muted-foreground">Send login instructions to the learner</p>
                            </div>
                          </div>
                          <Switch
                            checked={sendWelcomeEmails}
                            onCheckedChange={setSendWelcomeEmails}
                            data-testid="switch-send-welcome-email"
                          />
                        </div>
                        <Button
                          onClick={async () => {
                            if (!learnerFirstName || !learnerLastName || !learnerEmail) {
                              toast({
                                title: "Missing Information",
                                description: "Please fill in all fields",
                                variant: "destructive",
                              });
                              return;
                            }
                            setIsUploadingLearners(true);
                            try {
                              const response = await fetch("/api/learners/bulk", {
                                method: "POST",
                                headers: { "Content-Type": "application/json" },
                                credentials: "include",
                                body: JSON.stringify({
                                  organizationId: learnerSelectedOrg.id,
                                  learners: [{
                                    firstName: learnerFirstName,
                                    lastName: learnerLastName,
                                    email: learnerEmail,
                                  }],
                                  sendWelcomeEmails,
                                }),
                              });
                              const data = await response.json();
                              if (!response.ok) {
                                throw new Error(data.error || "Failed to add learner");
                              }
                              const emailMsg = sendWelcomeEmails && data.emailsSent > 0 
                                ? " Welcome email sent!" 
                                : "";
                              toast({
                                title: "Learner Added",
                                description: `${learnerFirstName} ${learnerLastName} has been added to ${learnerSelectedOrg.name}.${emailMsg}`,
                              });
                              setLearnerFirstName("");
                              setLearnerLastName("");
                              setLearnerEmail("");
                              queryClient.invalidateQueries({ queryKey: ["/api/analytics/organizations"] });
                              queryClient.invalidateQueries({ queryKey: ["/api/users", learnerSelectedOrg.id] });
                            } catch (error: any) {
                              toast({
                                title: "Error",
                                description: error.message,
                                variant: "destructive",
                              });
                            } finally {
                              setIsUploadingLearners(false);
                            }
                          }}
                          disabled={isUploadingLearners}
                          data-testid="button-add-learner"
                        >
                          {isUploadingLearners ? (
                            <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                          ) : (
                            <Plus className="h-4 w-4 mr-2" />
                          )}
                          Add Learner
                        </Button>
                      </div>
                    ) : (
                      /* CSV Upload Mode */
                      <div className="space-y-4">
                        <div className="border-2 border-dashed rounded-lg p-6 text-center">
                          <Input
                            type="file"
                            accept=".csv"
                            className="hidden"
                            id="csv-upload"
                            onChange={(e) => {
                              const file = e.target.files?.[0];
                              if (file) {
                                setCsvFile(file);
                                const reader = new FileReader();
                                reader.onload = (event) => {
                                  const text = event.target?.result as string;
                                  const lines = text.split("\n").filter(line => line.trim());
                                  const hasHeader = lines[0]?.toLowerCase().includes("first") || 
                                                   lines[0]?.toLowerCase().includes("email");
                                  const dataLines = hasHeader ? lines.slice(1) : lines;
                                  
                                  const parsed = dataLines.map(line => {
                                    const parts = line.split(",").map(p => p.trim().replace(/^["']|["']$/g, ""));
                                    return {
                                      firstName: parts[0] || "",
                                      lastName: parts[1] || "",
                                      email: parts[2] || "",
                                    };
                                  }).filter(l => l.email && l.email.includes("@"));
                                  
                                  setCsvLearners(parsed);
                                };
                                reader.readAsText(file);
                              }
                            }}
                            data-testid="input-csv-upload"
                          />
                          <Label htmlFor="csv-upload" className="cursor-pointer">
                            <Upload className="h-10 w-10 mx-auto mb-3 text-muted-foreground" />
                            <p className="font-medium">
                              {csvFile ? csvFile.name : "Click to upload CSV file"}
                            </p>
                            <p className="text-sm text-muted-foreground mt-1">
                              Format: First Name, Last Name, Email
                            </p>
                          </Label>
                        </div>

                        {csvLearners.length > 0 && (
                          <div className="space-y-4">
                            <div className="flex items-center justify-between">
                              <p className="font-medium">
                                Preview ({csvLearners.length} learners)
                              </p>
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() => {
                                  setCsvFile(null);
                                  setCsvLearners([]);
                                }}
                                data-testid="button-clear-csv"
                              >
                                Clear
                              </Button>
                            </div>
                            <div className="border rounded-lg max-h-60 overflow-y-auto">
                              <Table>
                                <TableHeader>
                                  <TableRow>
                                    <TableHead>First Name</TableHead>
                                    <TableHead>Last Name</TableHead>
                                    <TableHead>Email</TableHead>
                                  </TableRow>
                                </TableHeader>
                                <TableBody>
                                  {csvLearners.slice(0, 10).map((learner, idx) => (
                                    <TableRow key={idx}>
                                      <TableCell>{learner.firstName}</TableCell>
                                      <TableCell>{learner.lastName}</TableCell>
                                      <TableCell>{learner.email}</TableCell>
                                    </TableRow>
                                  ))}
                                  {csvLearners.length > 10 && (
                                    <TableRow>
                                      <TableCell colSpan={3} className="text-center text-muted-foreground">
                                        ... and {csvLearners.length - 10} more
                                      </TableCell>
                                    </TableRow>
                                  )}
                                </TableBody>
                              </Table>
                            </div>
                            <div className="flex items-center justify-between p-3 rounded-lg border bg-muted/30">
                              <div className="flex items-center gap-3">
                                <Mail className="h-4 w-4 text-muted-foreground" />
                                <div>
                                  <Label className="text-sm font-medium">Send Welcome Emails</Label>
                                  <p className="text-xs text-muted-foreground">Send login instructions to all learners</p>
                                </div>
                              </div>
                              <Switch
                                checked={sendWelcomeEmails}
                                onCheckedChange={setSendWelcomeEmails}
                                data-testid="switch-send-welcome-emails-csv"
                              />
                            </div>
                            <Button
                              onClick={async () => {
                                setIsUploadingLearners(true);
                                try {
                                  const response = await fetch("/api/learners/bulk", {
                                    method: "POST",
                                    headers: { "Content-Type": "application/json" },
                                    credentials: "include",
                                    body: JSON.stringify({
                                      organizationId: learnerSelectedOrg.id,
                                      learners: csvLearners,
                                      sendWelcomeEmails,
                                    }),
                                  });
                                  const data = await response.json();
                                  if (!response.ok) {
                                    throw new Error(data.error || "Failed to import learners");
                                  }
                                  const emailMsg = sendWelcomeEmails && data.emailsSent > 0 
                                    ? `. ${data.emailsSent} welcome emails sent${data.emailsFailed > 0 ? ` (${data.emailsFailed} failed)` : ''}`
                                    : '';
                                  toast({
                                    title: "Learners Imported",
                                    description: `${data.created} learners added to ${learnerSelectedOrg.name}${data.skipped > 0 ? ` (${data.skipped} duplicates skipped)` : ""}${emailMsg}`,
                                  });
                                  setCsvFile(null);
                                  setCsvLearners([]);
                                  queryClient.invalidateQueries({ queryKey: ["/api/analytics/organizations"] });
                                  queryClient.invalidateQueries({ queryKey: ["/api/users", learnerSelectedOrg.id] });
                                } catch (error: any) {
                                  toast({
                                    title: "Error",
                                    description: error.message,
                                    variant: "destructive",
                                  });
                                } finally {
                                  setIsUploadingLearners(false);
                                }
                              }}
                              disabled={isUploadingLearners}
                              className="w-full"
                              data-testid="button-import-csv"
                            >
                              {isUploadingLearners ? (
                                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                              ) : (
                                <Upload className="h-4 w-4 mr-2" />
                              )}
                              Import {csvLearners.length} Learners
                            </Button>
                          </div>
                        )}
                      </div>
                    )}

                    {/* Email Status Notice */}
                    <div className="flex items-start gap-3 p-4 bg-green-50 dark:bg-green-950/20 border border-green-200 dark:border-green-800 rounded-lg">
                      <CheckCircle2 className="h-5 w-5 text-green-600 dark:text-green-400 mt-0.5 flex-shrink-0" />
                      <div className="text-sm">
                        <p className="font-medium text-green-800 dark:text-green-200">Email Integration Active</p>
                        <p className="text-green-700 dark:text-green-300 mt-1">
                          Welcome emails with login instructions will be sent to new learners when enabled.
                        </p>
                      </div>
                    </div>
                  </>
                )}
              </CardContent>
            </Card>

            {/* Welcome Email Customization Card */}
            {learnerSelectedOrg && (
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <Mail className="h-5 w-5" />
                    Welcome Email Customization
                  </CardTitle>
                  <CardDescription>
                    Customize the welcome email sent to new learners in {learnerSelectedOrg.name}.
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="space-y-2">
                    <Label htmlFor="welcome-subject">Email Subject</Label>
                    <Input
                      id="welcome-subject"
                      value={editWelcomeEmailSubject}
                      onChange={(e) => setEditWelcomeEmailSubject(e.target.value)}
                      placeholder="Welcome to SartoriAI - You've been invited to {{organizationName}}"
                      data-testid="input-welcome-subject"
                    />
                    <p className="text-xs text-muted-foreground">
                      Use {'{{organizationName}}'} to insert the organization name. Leave empty to use the default.
                    </p>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="welcome-body">Email Message</Label>
                    <Textarea
                      id="welcome-body"
                      value={editWelcomeEmailBody}
                      onChange={(e) => setEditWelcomeEmailBody(e.target.value)}
                      placeholder="You've been invited to join our AI-powered sales training platform. Complete roleplay scenarios to sharpen your skills..."
                      className="min-h-[120px]"
                      data-testid="input-welcome-body"
                    />
                    <p className="text-xs text-muted-foreground">
                      This message appears in the welcome email body. Leave empty to use the default message.
                    </p>
                  </div>
                  <Button
                    onClick={async () => {
                      try {
                        const response = await fetch(`/api/organizations/${learnerSelectedOrg.id}`, {
                          method: "PATCH",
                          headers: { "Content-Type": "application/json" },
                          credentials: "include",
                          body: JSON.stringify({
                            welcomeEmailSubject: editWelcomeEmailSubject.trim() || null,
                            welcomeEmailBody: editWelcomeEmailBody.trim() || null,
                          }),
                        });
                        if (!response.ok) {
                          throw new Error("Failed to update welcome email settings");
                        }
                        toast({
                          title: "Welcome Email Updated",
                          description: "Your welcome email customizations have been saved.",
                        });
                        queryClient.invalidateQueries({ queryKey: ["/api/organizations"] });
                      } catch (error: any) {
                        toast({
                          title: "Error",
                          description: error.message,
                          variant: "destructive",
                        });
                      }
                    }}
                    data-testid="button-save-welcome-email"
                  >
                    Save Welcome Email Settings
                  </Button>
                </CardContent>
              </Card>
            )}

            {/* Edit Learner Dialog */}
            <Dialog open={!!editingLearner} onOpenChange={(open) => !open && setEditingLearner(null)}>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>Edit Learner</DialogTitle>
                  <DialogDescription>
                    Update the learner's name and email address.
                  </DialogDescription>
                </DialogHeader>
                <div className="space-y-4 py-4">
                  <div className="space-y-2">
                    <Label htmlFor="edit-learner-name">Name</Label>
                    <Input
                      id="edit-learner-name"
                      value={editLearnerName}
                      onChange={(e) => setEditLearnerName(e.target.value)}
                      placeholder="Enter learner name"
                      data-testid="input-edit-learner-name"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="edit-learner-email">Email</Label>
                    <Input
                      id="edit-learner-email"
                      type="email"
                      value={editLearnerEmail}
                      onChange={(e) => setEditLearnerEmail(e.target.value)}
                      placeholder="Enter learner email"
                      data-testid="input-edit-learner-email"
                    />
                  </div>
                </div>
                <DialogFooter>
                  <Button variant="outline" onClick={() => setEditingLearner(null)}>
                    Cancel
                  </Button>
                  <Button
                    onClick={async () => {
                      if (!editingLearner) return;
                      setIsEditingLearner(true);
                      try {
                        const response = await fetch(`/api/users/${editingLearner.id}`, {
                          method: "PATCH",
                          headers: { "Content-Type": "application/json" },
                          credentials: "include",
                          body: JSON.stringify({
                            name: editLearnerName,
                            email: editLearnerEmail,
                          }),
                        });
                        if (!response.ok) {
                          const data = await response.json();
                          throw new Error(data.message || "Failed to update learner");
                        }
                        toast({
                          title: "Learner Updated",
                          description: `${editLearnerName} has been updated successfully.`,
                        });
                        setEditingLearner(null);
                        queryClient.invalidateQueries({ queryKey: ["/api/users", expandedOrgId] });
                      } catch (error: any) {
                        toast({
                          title: "Error",
                          description: error.message,
                          variant: "destructive",
                        });
                      } finally {
                        setIsEditingLearner(false);
                      }
                    }}
                    disabled={isEditingLearner || !editLearnerName || !editLearnerEmail}
                    data-testid="button-save-learner"
                  >
                    {isEditingLearner ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : null}
                    Save Changes
                  </Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>

            {/* Delete Learner Confirmation Dialog */}
            <AlertDialog open={!!learnerToDelete} onOpenChange={(open) => !open && setLearnerToDelete(null)}>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>Delete Learner</AlertDialogTitle>
                  <AlertDialogDescription>
                    Are you sure you want to delete {learnerToDelete?.name}? This action cannot be undone.
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel data-testid="button-cancel-delete-learner">Cancel</AlertDialogCancel>
                  <AlertDialogAction
                    onClick={async () => {
                      if (!learnerToDelete) return;
                      setIsDeletingLearner(true);
                      try {
                        const response = await fetch(`/api/users/${learnerToDelete.id}`, {
                          method: "DELETE",
                          credentials: "include",
                        });
                        if (!response.ok) {
                          const data = await response.json();
                          throw new Error(data.message || "Failed to delete learner");
                        }
                        toast({
                          title: "Learner Deleted",
                          description: `${learnerToDelete.name} has been removed.`,
                        });
                        setLearnerToDelete(null);
                        queryClient.invalidateQueries({ queryKey: ["/api/users", expandedOrgId] });
                        queryClient.invalidateQueries({ queryKey: ["/api/analytics/organizations"] });
                      } catch (error: any) {
                        toast({
                          title: "Error",
                          description: error.message,
                          variant: "destructive",
                        });
                      } finally {
                        setIsDeletingLearner(false);
                      }
                    }}
                    disabled={isDeletingLearner}
                    className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                    data-testid="button-confirm-delete-learner"
                  >
                    {isDeletingLearner ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : null}
                    Delete
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          </TabsContent>

          {/* Content Tab - AI Vibe, Lessons, and Persona Customization */}
          <TabsContent value="content" className="space-y-6">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Palette className="h-5 w-5" />
                  Content Customization
                </CardTitle>
                <CardDescription>
                  Customize AI behavior, lesson content, and personas for each client organization.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-6">
                {/* Client Selector */}
                <div className="space-y-2">
                  <Label className="text-base">Select Client to Customize</Label>
                  <div className="grid gap-2 max-h-60 overflow-y-auto">
                    {clientOrgs.map((org) => (
                      <div
                        key={org.id}
                        className={`flex items-center gap-3 p-3 rounded-lg border cursor-pointer transition-colors ${
                          contentSelectedOrg?.id === org.id
                            ? 'border-primary bg-primary/5'
                            : 'hover:bg-muted/50'
                        }`}
                        onClick={() => {
                          setContentSelectedOrg(org);
                          setContentK12Prompt(org.systemPrompts?.k12 || '');
                          setContentEnterprisePrompt(org.systemPrompts?.enterprise || '');
                        }}
                        data-testid={`content-org-${org.id}`}
                      >
                        {org.logoUrl ? (
                          <img
                            src={org.logoUrl}
                            alt={org.name}
                            className="h-8 w-8 rounded-md object-cover"
                          />
                        ) : (
                          <div
                            className="h-8 w-8 rounded-md flex items-center justify-center text-white font-medium"
                            style={{ backgroundColor: org.brandColor || '#4900E7' }}
                          >
                            {org.name.charAt(0)}
                          </div>
                        )}
                        <div className="flex-1">
                          <div className="font-medium">{org.name}</div>
                          <div className="text-xs text-muted-foreground">
                            {org.defaultTrack === 'enterprise' ? 'Enterprise (MEDDPIC)' : org.defaultTrack === 'custom' ? 'Custom' : 'K-12 (MEDDIC)'}
                          </div>
                        </div>
                        {contentSelectedOrg?.id === org.id && (
                          <Check className="h-5 w-5 text-primary" />
                        )}
                      </div>
                    ))}
                  </div>
                </div>

                {contentSelectedOrg ? (
                  <div className="space-y-6 pt-4 border-t">
                    {/* AI Vibe / System Prompts */}
                    <div className="space-y-4">
                      <div className="flex items-center gap-2">
                        <MessageSquare className="h-5 w-5 text-primary" />
                        <h3 className="font-semibold">AI Persona "Vibe" Settings</h3>
                      </div>
                      <p className="text-sm text-muted-foreground">
                        Customize how AI personas respond during roleplay sessions. These prompts influence 
                        the personality, tone, and behavior of AI buyers.
                      </p>
                      
                      <div className="grid gap-4">
                        <div className="space-y-2">
                          <Label htmlFor="k12-prompt">K-12 Track System Prompt</Label>
                          <Textarea
                            id="k12-prompt"
                            className="min-h-[120px] resize-y"
                            placeholder="Example: Act as a skeptical school district administrator focused on student outcomes and budget constraints. Be professional but challenge ROI claims..."
                            value={contentK12Prompt}
                            onChange={(e) => setContentK12Prompt(e.target.value)}
                            data-testid="textarea-k12-prompt"
                          />
                        </div>
                        
                        <div className="space-y-2">
                          <Label htmlFor="enterprise-prompt">Enterprise Track System Prompt</Label>
                          <Textarea
                            id="enterprise-prompt"
                            className="min-h-[120px] resize-y"
                            placeholder="Example: Act as a demanding enterprise procurement executive. Focus on compliance, security, and measurable business impact..."
                            value={contentEnterprisePrompt}
                            onChange={(e) => setContentEnterprisePrompt(e.target.value)}
                            data-testid="textarea-enterprise-prompt"
                          />
                        </div>
                      </div>
                      
                      <Button
                        onClick={() => {
                          if (contentSelectedOrg) {
                            updateContentMutation.mutate({
                              id: contentSelectedOrg.id,
                              systemPrompts: {
                                k12: contentK12Prompt || undefined,
                                enterprise: contentEnterprisePrompt || undefined,
                              },
                            });
                          }
                        }}
                        disabled={updateContentMutation.isPending}
                        data-testid="button-save-prompts"
                      >
                        {updateContentMutation.isPending ? (
                          <>
                            <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                            Saving...
                          </>
                        ) : (
                          'Save AI Settings'
                        )}
                      </Button>
                    </div>

                    {/* Client Lessons */}
                    <div className="space-y-4 pt-4 border-t">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <BookOpen className="h-5 w-5 text-primary" />
                          <h3 className="font-semibold">Client Lessons</h3>
                        </div>
                        <Badge variant="outline">
                          {contentOrgLessons?.length || 0} lessons
                        </Badge>
                      </div>
                      <p className="text-sm text-muted-foreground">
                        View and manage lessons assigned to this client. Lessons are copied from the 
                        Master template and can be customized per client.
                      </p>
                      
                      {isLoadingContentLessons ? (
                        <div className="flex items-center justify-center py-8">
                          <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
                        </div>
                      ) : contentOrgLessons && contentOrgLessons.length > 0 ? (
                        <div className="space-y-2 max-h-80 overflow-y-auto">
                          {contentOrgLessons.map((lesson: any) => (
                            <div
                              key={lesson.id}
                              className="flex items-center justify-between p-3 rounded-lg border"
                            >
                              <div className="flex items-center gap-3">
                                <Badge variant="secondary" className="font-mono">
                                  {lesson.letter}
                                </Badge>
                                <div>
                                  <div className="font-medium text-sm">{lesson.title}</div>
                                  <div className="text-xs text-muted-foreground">
                                    {lesson.track === 'enterprise' ? 'Enterprise' : lesson.track === 'custom' ? 'Custom' : 'K-12'} | {lesson.courseKey}
                                  </div>
                                </div>
                              </div>
                              <div className="flex items-center gap-2">
                                <Badge variant={lesson.isActive ? "default" : "secondary"}>
                                  {lesson.isActive ? 'Active' : 'Inactive'}
                                </Badge>
                                <AlertDialog>
                                  <AlertDialogTrigger asChild>
                                    <Button 
                                      variant="ghost" 
                                      size="icon"
                                      className="h-8 w-8 text-muted-foreground hover:text-destructive"
                                      data-testid={`button-delete-lesson-${lesson.id}`}
                                    >
                                      <Trash2 className="h-4 w-4" />
                                    </Button>
                                  </AlertDialogTrigger>
                                  <AlertDialogContent>
                                    <AlertDialogHeader>
                                      <AlertDialogTitle>Delete Lesson</AlertDialogTitle>
                                      <AlertDialogDescription>
                                        Are you sure you want to delete "{lesson.title}"? This action cannot be undone.
                                      </AlertDialogDescription>
                                    </AlertDialogHeader>
                                    <AlertDialogFooter>
                                      <AlertDialogCancel>Cancel</AlertDialogCancel>
                                      <AlertDialogAction
                                        onClick={() => {
                                          if (contentSelectedOrg) {
                                            deleteLessonMutation.mutate({
                                              orgId: contentSelectedOrg.id,
                                              lessonId: lesson.id,
                                            });
                                          }
                                        }}
                                        className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                                        data-testid={`button-confirm-delete-lesson-${lesson.id}`}
                                      >
                                        Delete
                                      </AlertDialogAction>
                                    </AlertDialogFooter>
                                  </AlertDialogContent>
                                </AlertDialog>
                              </div>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <div className="text-center py-8 text-muted-foreground">
                          No lessons found. Use "Push Lessons" in the Lessons tab to copy lessons from Master.
                        </div>
                      )}
                    </div>

                    {/* Persona Avatar URLs */}
                    <div className="space-y-4 pt-4 border-t">
                      <div className="flex items-center gap-2">
                        <Users className="h-5 w-5 text-primary" />
                        <h3 className="font-semibold">Custom Persona Avatars</h3>
                      </div>
                      <p className="text-sm text-muted-foreground">
                        Customize avatar images for AI personas. Enter URLs to images that will 
                        represent each persona during roleplay sessions.
                      </p>
                      <div className="rounded-lg border p-4 bg-muted/50">
                        <p className="text-sm">
                          Avatar customization is managed through the organization's branding settings.
                          Use the Edit button on each client in the Clients tab to update the organization logo,
                          which appears as the main brand avatar across the platform.
                        </p>
                      </div>
                    </div>

                    {/* Client IP Upload - Sales Methodology Extraction */}
                    <div className="space-y-4 pt-4 border-t">
                      <div className="flex items-center gap-2">
                        <Upload className="h-5 w-5 text-primary" />
                        <h3 className="font-semibold">Client IP Upload</h3>
                      </div>
                      <p className="text-sm text-muted-foreground">
                        Upload sales playbooks, methodology documents, or training materials (PDF/Word). 
                        The system will extract the core sales framework and apply it to this client's training.
                      </p>
                      
                      {/* Upload Form */}
                      <div className="rounded-lg border p-4 space-y-4">
                        <div className="grid gap-4 sm:grid-cols-2">
                          <div className="space-y-2">
                            <Label htmlFor="blueprint-name">Blueprint Name</Label>
                            <Input
                              id="blueprint-name"
                              placeholder="e.g., Q1 2026 Sales Playbook"
                              value={blueprintName}
                              onChange={(e) => setBlueprintName(e.target.value)}
                              data-testid="input-blueprint-name"
                            />
                          </div>
                          <div className="space-y-2">
                            <Label htmlFor="blueprint-track">Track</Label>
                            <select
                              id="blueprint-track"
                              className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-sm transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                              value={blueprintTrack}
                              onChange={(e) => setBlueprintTrack(e.target.value as "k12" | "enterprise" | "custom")}
                              data-testid="select-blueprint-track"
                            >
                              <option value="k12">K-12 (MEDDIC)</option>
                              <option value="enterprise">Enterprise (MEDDPIC)</option>
                              <option value="custom">Custom</option>
                            </select>
                          </div>
                        </div>
                        
                        <div className="space-y-2">
                          <Label htmlFor="blueprint-file">Upload Document</Label>
                          <div className="flex items-center gap-4">
                            <Input
                              id="blueprint-file"
                              type="file"
                              accept=".pdf,.doc,.docx,.ppt,.pptx"
                              onChange={(e) => setBlueprintFile(e.target.files?.[0] || null)}
                              className="flex-1"
                              data-testid="input-blueprint-file"
                            />
                            <Button
                              onClick={handleBlueprintUpload}
                              disabled={isUploadingBlueprint || !blueprintFile || !blueprintName.trim()}
                              data-testid="button-upload-blueprint"
                            >
                              {isUploadingBlueprint ? (
                                <>
                                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                                  Processing...
                                </>
                              ) : (
                                <>
                                  <Upload className="h-4 w-4 mr-2" />
                                  Extract Methodology
                                </>
                              )}
                            </Button>
                          </div>
                          <p className="text-xs text-muted-foreground">
                            Accepted formats: PDF, DOC, DOCX, PPT, PPTX (max 20MB)
                          </p>
                        </div>
                      </div>

                      {/* Batch Content Processing */}
                      <div className="rounded-lg border p-4 space-y-4 bg-gradient-to-r from-primary/5 to-primary/10">
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            <Layers className="h-5 w-5 text-primary" />
                            <div>
                              <h4 className="font-medium">Batch Content Processing</h4>
                              <p className="text-sm text-muted-foreground">
                                Upload multiple documents at once. AI will extract, align to the Sartori framework, and auto-generate personas.
                              </p>
                            </div>
                          </div>
                        </div>
                        <div className="grid gap-4 sm:grid-cols-2">
                          <div className="space-y-2">
                            <Label>Region Context</Label>
                            <Input
                              placeholder="e.g., North America, EMEA, APAC"
                              value={batchRegion}
                              onChange={(e) => setBatchRegion(e.target.value)}
                              data-testid="input-batch-region"
                            />
                          </div>
                          <div className="space-y-2">
                            <Label>Industry Vertical</Label>
                            <Input
                              placeholder="e.g., Healthcare, FinTech, EdTech"
                              value={batchVertical}
                              onChange={(e) => setBatchVertical(e.target.value)}
                              data-testid="input-batch-vertical"
                            />
                          </div>
                        </div>
                        <div className="space-y-2">
                          <Label>Parsing Instructions (Optional)</Label>
                          <textarea
                            placeholder="Provide specific instructions for parsing and categorizing content. For example:&#10;- 'Treat each section header as a separate lesson'&#10;- 'Extract case studies as scenario contexts'&#10;- 'Focus on objection handling techniques'"
                            value={batchParsingInstructions}
                            onChange={(e) => setBatchParsingInstructions(e.target.value)}
                            className="w-full min-h-[100px] px-3 py-2 text-sm rounded-md border border-input bg-background resize-y"
                            maxLength={2000}
                            data-testid="textarea-parsing-instructions"
                          />
                          <p className="text-xs text-muted-foreground">
                            {batchParsingInstructions.length}/2000 characters. These instructions guide the AI in how to parse and structure your documents into lessons.
                          </p>
                        </div>
                        <div className="space-y-2">
                          <Label htmlFor="batch-files">Upload Documents (up to 10)</Label>
                          <div className="flex items-center gap-4">
                            <Input
                              id="batch-files"
                              type="file"
                              multiple
                              accept=".pdf,.doc,.docx,.ppt,.pptx"
                              onChange={(e) => setBatchFiles(Array.from(e.target.files || []))}
                              className="flex-1"
                              data-testid="input-batch-files"
                            />
                            <Button
                              onClick={handleBatchUpload}
                              disabled={isBatchProcessing || batchFiles.length === 0}
                              data-testid="button-batch-upload"
                            >
                              {isBatchProcessing ? (
                                <>
                                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                                  Processing {batchFiles.length} files...
                                </>
                              ) : (
                                <>
                                  <Layers className="h-4 w-4 mr-2" />
                                  Batch Process ({batchFiles.length})
                                </>
                              )}
                            </Button>
                          </div>
                          <div className="flex items-center gap-2 mt-2">
                            <input
                              type="checkbox"
                              id="auto-personas"
                              checked={batchAutoPersonas}
                              onChange={(e) => setBatchAutoPersonas(e.target.checked)}
                              className="rounded border-input"
                              data-testid="checkbox-auto-personas"
                            />
                            <Label htmlFor="auto-personas" className="text-sm font-normal cursor-pointer">
                              Auto-generate 5 AI personas per document
                            </Label>
                          </div>
                          <p className="text-xs text-muted-foreground">
                            Each document will be: parsed → aligned to Custom Flow → enriched with industry context → personas generated
                          </p>
                        </div>
                      </div>

                      {/* Manual Lesson Builder */}
                      <div className="rounded-lg border p-4 space-y-4 bg-muted/30">
                        <div className="flex items-center justify-between">
                          <div>
                            <h4 className="font-medium">Create Lesson Manually</h4>
                            <p className="text-sm text-muted-foreground">
                              Build a custom lesson with theory, quiz, discovery questions, and AI scenario context.
                            </p>
                          </div>
                          <Dialog open={showLessonBuilder} onOpenChange={setShowLessonBuilder}>
                            <DialogTrigger asChild>
                              <Button variant="outline" data-testid="button-open-lesson-builder">
                                <Plus className="h-4 w-4 mr-2" />
                                Build Lesson
                              </Button>
                            </DialogTrigger>
                            <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
                              <DialogHeader>
                                <DialogTitle>Lesson Builder</DialogTitle>
                                <DialogDescription>
                                  Create a custom lesson following the scaffold: Theory → Quiz → Discovery → AI Scenario
                                </DialogDescription>
                              </DialogHeader>
                              
                              <div className="space-y-6 py-4">
                                {/* Basic Info */}
                                <div className="grid gap-4 sm:grid-cols-2">
                                  <div className="space-y-2">
                                    <Label>Lesson Name *</Label>
                                    <Input
                                      placeholder="e.g., MEDDPIC Mastery"
                                      value={lessonBuilderData.name}
                                      onChange={(e) => setLessonBuilderData(prev => ({ ...prev, name: e.target.value }))}
                                      data-testid="input-lesson-name"
                                    />
                                  </div>
                                  <div className="space-y-2">
                                    <Label>Lesson Title *</Label>
                                    <Input
                                      placeholder="e.g., Advanced Qualification Techniques"
                                      value={lessonBuilderData.lessonTitle}
                                      onChange={(e) => setLessonBuilderData(prev => ({ ...prev, lessonTitle: e.target.value }))}
                                      data-testid="input-lesson-title"
                                    />
                                  </div>
                                  <div className="space-y-2">
                                    <Label>Subject Name</Label>
                                    <Input
                                      placeholder="e.g., Sales Training"
                                      value={lessonBuilderData.subjectName}
                                      onChange={(e) => setLessonBuilderData(prev => ({ ...prev, subjectName: e.target.value }))}
                                    />
                                  </div>
                                  <div className="space-y-2">
                                    <Label>Course Title</Label>
                                    <Input
                                      placeholder="e.g., Enterprise Sales Fundamentals"
                                      value={lessonBuilderData.courseTitle}
                                      onChange={(e) => setLessonBuilderData(prev => ({ ...prev, courseTitle: e.target.value }))}
                                    />
                                  </div>
                                  <div className="space-y-2">
                                    <Label>Track</Label>
                                    <select
                                      className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm"
                                      value={lessonBuilderData.track}
                                      onChange={(e) => setLessonBuilderData(prev => ({ ...prev, track: e.target.value as any }))}
                                      data-testid="select-lesson-track"
                                    >
                                      <option value="k12">K-12 (MEDDIC)</option>
                                      <option value="enterprise">Enterprise (MEDDPIC)</option>
                                      <option value="custom">Custom</option>
                                    </select>
                                  </div>
                                  <div className="space-y-2">
                                    <Label>Training Video (optional)</Label>
                                    <div className="flex gap-2">
                                      <Input
                                        placeholder="Enter URL or upload a file..."
                                        value={lessonBuilderData.videoUrl}
                                        onChange={(e) => setLessonBuilderData(prev => ({ ...prev, videoUrl: e.target.value }))}
                                        className="flex-1"
                                      />
                                      <input
                                        type="file"
                                        id="lesson-video-upload"
                                        accept="video/mp4,video/webm,video/quicktime,video/x-msvideo,video/x-ms-wmv"
                                        onChange={handleLessonVideoUpload}
                                        className="hidden"
                                      />
                                      <Button
                                        type="button"
                                        variant="outline"
                                        onClick={() => document.getElementById('lesson-video-upload')?.click()}
                                        disabled={isUploadingVideo}
                                        data-testid="button-upload-lesson-video"
                                      >
                                        {isUploadingVideo ? (
                                          <Loader2 className="h-4 w-4 animate-spin" />
                                        ) : (
                                          <Upload className="h-4 w-4" />
                                        )}
                                      </Button>
                                    </div>
                                    <p className="text-xs text-muted-foreground">Enter a URL or upload a video file (MP4, WebM, MOV - max 500MB)</p>
                                  </div>
                                </div>

                                {/* Theory Section */}
                                <div className="space-y-2">
                                  <Label className="text-base font-semibold">Theory</Label>
                                  <p className="text-sm text-muted-foreground">
                                    The core methodology, principles, and terminology for this lesson.
                                  </p>
                                  <Textarea
                                    placeholder="Enter the theory content..."
                                    value={lessonBuilderData.theory}
                                    onChange={(e) => setLessonBuilderData(prev => ({ ...prev, theory: e.target.value }))}
                                    className="min-h-[150px]"
                                    data-testid="textarea-lesson-theory"
                                  />
                                </div>

                                {/* Knowledge Check Section */}
                                <div className="space-y-4">
                                  <div className="flex items-center justify-between">
                                    <div>
                                      <Label className="text-base font-semibold">Knowledge Check</Label>
                                      <p className="text-sm text-muted-foreground">Multiple choice questions to test understanding.</p>
                                    </div>
                                    <Button type="button" variant="outline" size="sm" onClick={addKnowledgeCheckQuestion} data-testid="button-add-quiz-question">
                                      <Plus className="h-4 w-4 mr-1" />
                                      Add Question
                                    </Button>
                                  </div>
                                  {lessonBuilderData.knowledgeCheck.map((q, idx) => (
                                    <div key={idx} className="rounded-lg border p-4 space-y-3">
                                      <div className="flex items-center justify-between">
                                        <Label>Question {idx + 1}</Label>
                                        {idx > 0 && (
                                          <Button
                                            type="button"
                                            variant="ghost"
                                            size="sm"
                                            onClick={() => setLessonBuilderData(prev => ({
                                              ...prev,
                                              knowledgeCheck: prev.knowledgeCheck.filter((_, i) => i !== idx)
                                            }))}
                                          >
                                            <Trash2 className="h-4 w-4 text-destructive" />
                                          </Button>
                                        )}
                                      </div>
                                      <Input
                                        placeholder="Enter question..."
                                        value={q.question}
                                        onChange={(e) => updateKnowledgeCheck(idx, 'question', e.target.value)}
                                      />
                                      <div className="grid gap-2 sm:grid-cols-2">
                                        {q.options.map((opt, optIdx) => (
                                          <Input
                                            key={optIdx}
                                            placeholder={`Option ${String.fromCharCode(65 + optIdx)}`}
                                            value={opt}
                                            onChange={(e) => {
                                              const newOptions = [...q.options];
                                              newOptions[optIdx] = e.target.value;
                                              updateKnowledgeCheck(idx, 'options', newOptions);
                                            }}
                                          />
                                        ))}
                                      </div>
                                      <div className="space-y-2">
                                        <Label>Correct Answer</Label>
                                        <select
                                          className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm"
                                          value={q.answer}
                                          onChange={(e) => updateKnowledgeCheck(idx, 'answer', e.target.value)}
                                        >
                                          <option value="">Select correct answer...</option>
                                          {q.options.filter(o => o.trim()).map((opt, i) => (
                                            <option key={i} value={opt}>{opt}</option>
                                          ))}
                                        </select>
                                      </div>
                                    </div>
                                  ))}
                                </div>

                                {/* Discovery Mastery Section */}
                                <div className="space-y-4">
                                  <div className="flex items-center justify-between">
                                    <div>
                                      <Label className="text-base font-semibold">Discovery Mastery</Label>
                                      <p className="text-sm text-muted-foreground">High-value discovery questions to master.</p>
                                    </div>
                                    <Button type="button" variant="outline" size="sm" onClick={addDiscoveryQuestion} data-testid="button-add-discovery-question">
                                      <Plus className="h-4 w-4 mr-1" />
                                      Add Question
                                    </Button>
                                  </div>
                                  {lessonBuilderData.discoveryMastery.map((q, idx) => (
                                    <div key={idx} className="flex gap-2">
                                      <Input
                                        placeholder={`Discovery question ${idx + 1}...`}
                                        value={q}
                                        onChange={(e) => updateDiscoveryQuestion(idx, e.target.value)}
                                        className="flex-1"
                                      />
                                      {idx > 2 && (
                                        <Button
                                          type="button"
                                          variant="ghost"
                                          size="icon"
                                          onClick={() => setLessonBuilderData(prev => ({
                                            ...prev,
                                            discoveryMastery: prev.discoveryMastery.filter((_, i) => i !== idx)
                                          }))}
                                        >
                                          <Trash2 className="h-4 w-4 text-destructive" />
                                        </Button>
                                      )}
                                    </div>
                                  ))}
                                </div>

                                {/* AI Scenario Context */}
                                <div className="space-y-2">
                                  <Label className="text-base font-semibold">AI Scenario Context</Label>
                                  <p className="text-sm text-muted-foreground">
                                    Context for AI roleplay scenarios. Describe a realistic sales situation.
                                  </p>
                                  <Textarea
                                    placeholder="Describe the buyer's role, industry, current challenges, and what success looks like..."
                                    value={lessonBuilderData.scenarioContext}
                                    onChange={(e) => setLessonBuilderData(prev => ({ ...prev, scenarioContext: e.target.value }))}
                                    className="min-h-[100px]"
                                    data-testid="textarea-scenario-context"
                                  />
                                </div>
                              </div>

                              <DialogFooter>
                                <Button variant="outline" onClick={() => setShowLessonBuilder(false)}>
                                  Cancel
                                </Button>
                                <Button 
                                  onClick={handleCreateLesson} 
                                  disabled={isCreatingLesson}
                                  data-testid="button-create-lesson"
                                >
                                  {isCreatingLesson ? (
                                    <>
                                      <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                                      Creating...
                                    </>
                                  ) : (
                                    <>
                                      <Plus className="h-4 w-4 mr-2" />
                                      Create Lesson
                                    </>
                                  )}
                                </Button>
                              </DialogFooter>
                            </DialogContent>
                          </Dialog>
                        </div>
                      </div>

                      {/* Existing Blueprints List */}
                      <div className="space-y-2">
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-3">
                            <Label className="text-sm font-medium">Existing Blueprints</Label>
                            <Badge variant="outline">
                              {orgBlueprints.length} blueprint{orgBlueprints.length !== 1 ? 's' : ''}
                            </Badge>
                          </div>
                          {orgBlueprints.length > 0 && (
                            <div className="flex items-center gap-2">
                              {selectedBlueprints.size > 0 && (
                                <Button
                                  size="sm"
                                  variant="destructive"
                                  onClick={handleDeleteSelectedBlueprints}
                                  disabled={isDeletingSelected}
                                  data-testid="button-delete-selected-blueprints"
                                >
                                  {isDeletingSelected ? (
                                    <Loader2 className="h-4 w-4 animate-spin mr-1" />
                                  ) : (
                                    <Trash2 className="h-4 w-4 mr-1" />
                                  )}
                                  Delete {selectedBlueprints.size} Selected
                                </Button>
                              )}
                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={toggleSelectAllBlueprints}
                                data-testid="button-select-all-blueprints"
                              >
                                {selectedBlueprints.size === orgBlueprints.length ? 'Deselect All' : 'Select All'}
                              </Button>
                            </div>
                          )}
                        </div>
                        
                        {isLoadingBlueprints ? (
                          <div className="flex items-center justify-center py-4">
                            <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
                          </div>
                        ) : orgBlueprints.length > 0 ? (
                          <div className="space-y-2 max-h-60 overflow-y-auto">
                            {orgBlueprints.map((bp: any) => (
                              <div
                                key={bp.id}
                                className={`p-3 rounded-lg border space-y-3 ${selectedBlueprints.has(bp.id) ? 'border-primary bg-primary/5' : ''}`}
                              >
                                <div className="flex items-center justify-between">
                                  <div className="flex items-center gap-3">
                                    <Checkbox
                                      checked={selectedBlueprints.has(bp.id)}
                                      onCheckedChange={() => toggleBlueprintSelection(bp.id)}
                                      data-testid={`checkbox-blueprint-${bp.id}`}
                                    />
                                    <FileText className="h-5 w-5 text-muted-foreground" />
                                    <div>
                                      <div className="font-medium text-sm">{bp.name}</div>
                                      <div className="text-xs text-muted-foreground">
                                        {bp.track === 'enterprise' ? 'Enterprise' : bp.track === 'custom' ? 'Custom' : 'K-12'} | 
                                        {bp.sourceFileName && ` From: ${bp.sourceFileName}`}
                                        {bp.region && ` | ${bp.region}`}
                                        {bp.vertical && ` | ${bp.vertical}`}
                                      </div>
                                    </div>
                                  </div>
                                  <div className="flex items-center gap-2">
                                    <Badge variant={bp.isActive ? "default" : "secondary"}>
                                      {bp.isActive ? 'Active' : 'Inactive'}
                                    </Badge>
                                    <Button
                                      size="icon"
                                      variant="ghost"
                                      onClick={() => openEditBlueprint(bp)}
                                      data-testid={`button-edit-blueprint-${bp.id}`}
                                    >
                                      <Pencil className="h-4 w-4" />
                                    </Button>
                                    <Button
                                      size="icon"
                                      variant="ghost"
                                      onClick={() => handleDeleteBlueprint(bp.id)}
                                      data-testid={`button-delete-blueprint-${bp.id}`}
                                    >
                                      <Trash2 className="h-4 w-4 text-destructive" />
                                    </Button>
                                  </div>
                                </div>
                                
                                <div className="flex items-center gap-2 pt-2 border-t">
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    onClick={() => openPersonaSettings(bp)}
                                    disabled={isGeneratingPersonas === bp.id}
                                    className="gap-2"
                                    data-testid={`button-generate-personas-${bp.id}`}
                                  >
                                    {isGeneratingPersonas === bp.id ? (
                                      <>
                                        <Loader2 className="h-4 w-4 animate-spin" />
                                        Generating...
                                      </>
                                    ) : (
                                      <>
                                        <Sparkles className="h-4 w-4" />
                                        Generate AI Personas
                                      </>
                                    )}
                                  </Button>
                                  {bp.extractedData?.buyerPersonas?.length > 0 && (
                                    <Badge variant="secondary" className="gap-1">
                                      <Users className="h-3 w-3" />
                                      {bp.extractedData.buyerPersonas.length} personas
                                    </Badge>
                                  )}
                                </div>
                              </div>
                            ))}
                          </div>
                        ) : (
                          <div className="text-center py-4 text-muted-foreground text-sm">
                            No blueprints uploaded yet. Upload a document above to get started.
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="text-center py-12 text-muted-foreground">
                    <Palette className="h-12 w-12 mx-auto mb-4 opacity-50" />
                    <p>Select a client organization above to customize their content.</p>
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          {/* Lessons Tab - Push to Clients functionality */}
          <TabsContent value="lessons" className="space-y-6">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <RefreshCw className="h-5 w-5" />
                  Push Lessons to Clients
                </CardTitle>
                <CardDescription>
                  Sync lesson updates from the Master template to client organizations. 
                  Select which clients should receive the updated lessons.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-6">
                <div className="rounded-lg border p-4 bg-muted/50">
                  <div className="flex items-center gap-2 mb-2">
                    <BookOpen className="h-5 w-5 text-primary" />
                    <span className="font-medium">Master Template Lessons</span>
                  </div>
                  <p className="text-sm text-muted-foreground">
                    Updates made to lessons in the Master organization can be pushed to client organizations. 
                    Choose to overwrite existing lessons or only add new ones.
                  </p>
                </div>

                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <Label className="text-base">Select Clients to Update</Label>
                    <div className="flex items-center gap-2">
                      <Switch
                        id="overwrite-lessons"
                        checked={overwriteLessons}
                        onCheckedChange={setOverwriteLessons}
                        data-testid="switch-overwrite-lessons"
                      />
                      <Label htmlFor="overwrite-lessons" className="text-sm text-muted-foreground">
                        Overwrite existing lessons
                      </Label>
                    </div>
                  </div>

                  {organizationsLoading ? (
                    <div className="flex items-center justify-center py-8">
                      <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
                    </div>
                  ) : organizations && organizations.filter((o: Organization) => !o.isMaster && !o.isTemplate).length === 0 ? (
                    <div className="text-center py-8 text-muted-foreground">
                      No client organizations available.
                    </div>
                  ) : (
                    <div className="space-y-2 max-h-80 overflow-y-auto">
                      {organizations?.filter((o: Organization) => !o.isMaster && !o.isTemplate).map((org: Organization) => (
                        <div 
                          key={org.id}
                          className={`flex items-center justify-between p-3 rounded-lg border cursor-pointer transition-colors ${
                            selectedPushTargets.includes(org.id) 
                              ? 'border-primary bg-primary/5' 
                              : 'hover:bg-muted/50'
                          }`}
                          onClick={() => togglePushTarget(org.id)}
                          data-testid={`push-target-${org.id}`}
                        >
                          <div className="flex items-center gap-3">
                            <div 
                              className="h-8 w-8 rounded-full flex items-center justify-center text-white text-sm font-medium"
                              style={{ backgroundColor: org.brandColor || '#4900E7' }}
                            >
                              {org.name.charAt(0).toUpperCase()}
                            </div>
                            <span className="font-medium">{org.name}</span>
                          </div>
                          <div className={`h-5 w-5 rounded-full border-2 flex items-center justify-center ${
                            selectedPushTargets.includes(org.id) 
                              ? 'border-primary bg-primary' 
                              : 'border-muted-foreground'
                          }`}>
                            {selectedPushTargets.includes(org.id) && (
                              <Check className="h-3 w-3 text-white" />
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {selectedPushTargets.length > 0 && (
                    <div className="pt-4 border-t">
                      <div className="flex items-center justify-between mb-4">
                        <span className="text-sm text-muted-foreground">
                          {selectedPushTargets.length} client{selectedPushTargets.length !== 1 ? 's' : ''} selected
                        </span>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => setSelectedPushTargets([])}
                          data-testid="button-clear-selection"
                        >
                          Clear Selection
                        </Button>
                      </div>
                      <Button
                        onClick={() => pushLessonsMutation.mutate()}
                        disabled={pushLessonsMutation.isPending}
                        className="w-full"
                        data-testid="button-push-lessons"
                      >
                        {pushLessonsMutation.isPending ? (
                          <>
                            <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                            Pushing Lessons...
                          </>
                        ) : (
                          <>
                            <RefreshCw className="h-4 w-4 mr-2" />
                            Push Lessons to {selectedPushTargets.length} Client{selectedPushTargets.length !== 1 ? 's' : ''}
                          </>
                        )}
                      </Button>
                    </div>
                  )}

                  {pushResults && (
                    <div className="pt-4 border-t space-y-3">
                      <div className="flex items-center gap-2">
                        <CheckCircle2 className="h-5 w-5 text-green-500" />
                        <span className="font-medium">Push Complete</span>
                      </div>
                      <div className="text-sm text-muted-foreground">
                        Successfully updated: {pushResults.summary.successful} | 
                        Failed: {pushResults.summary.failed} | 
                        Skipped: {pushResults.summary.skipped}
                      </div>
                      <div className="space-y-2">
                        {pushResults.results.map((result: { orgId: number; orgName: string; lessonsUpdated: number; status: string }) => (
                          <div 
                            key={result.orgId}
                            className={`flex items-center justify-between p-2 rounded text-sm ${
                              result.status === 'success' ? 'bg-green-500/10' : 
                              result.status === 'error' ? 'bg-destructive/10' : 'bg-muted'
                            }`}
                          >
                            <span>{result.orgName}</span>
                            <div className="flex items-center gap-2">
                              <span className="text-muted-foreground">
                                {result.lessonsUpdated} lesson{result.lessonsUpdated !== 1 ? 's' : ''}
                              </span>
                              {result.status === 'success' ? (
                                <CheckCircle2 className="h-4 w-4 text-green-500" />
                              ) : result.status === 'error' ? (
                                <XCircle className="h-4 w-4 text-destructive" />
                              ) : (
                                <span className="text-xs text-muted-foreground">skipped</span>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="security" className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <KeyRound className="h-5 w-5" />
                    Two-Factor Authentication
                  </CardTitle>
                  <CardDescription>
                    Require all users to enable 2FA for enhanced account security
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="flex items-center justify-between rounded-lg border p-4">
                    <div className="space-y-0.5">
                      <Label htmlFor="require-2fa" className="text-base">Require 2FA for all users</Label>
                      <p className="text-sm text-muted-foreground">
                        When enabled, all users must set up two-factor authentication
                      </p>
                    </div>
                    <Switch
                      id="require-2fa"
                      checked={require2FA}
                      onCheckedChange={setRequire2FA}
                      data-testid="switch-require-2fa"
                    />
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <Timer className="h-5 w-5" />
                    Session Timeout
                  </CardTitle>
                  <CardDescription>
                    Automatically log out users after a period of inactivity
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="space-y-4">
                    <div className="space-y-2">
                      <Label htmlFor="session-timeout">Timeout Duration (minutes)</Label>
                      <Input
                        id="session-timeout"
                        type="number"
                        min={5}
                        max={480}
                        value={sessionTimeout}
                        onChange={(e) => setSessionTimeout(Number(e.target.value))}
                        data-testid="input-session-timeout"
                      />
                      <p className="text-sm text-muted-foreground">
                        Users will be logged out after {sessionTimeout} minutes of inactivity (5-480 min)
                      </p>
                    </div>
                  </div>
                </CardContent>
              </Card>
            </div>

            <div className="flex justify-end">
              <Button 
                onClick={handleSaveSecuritySettings}
                disabled={updateSecurityMutation.isPending || !masterOrg}
                data-testid="button-save-security"
              >
                {updateSecurityMutation.isPending && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
                Save Security Settings
              </Button>
            </div>

            <Card data-testid="card-audit-logs">
              <CardHeader className="flex flex-row items-center justify-between gap-2">
                <div>
                  <CardTitle className="flex items-center gap-2">
                    <Shield className="h-5 w-5" />
                    Audit Logs
                  </CardTitle>
                  <CardDescription>
                    Complete audit trail for your organization - tracks all admin actions
                  </CardDescription>
                </div>
                <Badge variant="outline" className="flex items-center gap-1">
                  <Activity className="h-3 w-3" />
                  {auditLogsData?.total || 0} entries
                </Badge>
              </CardHeader>
              <CardContent>
                {isLoadingAuditLogs ? (
                  <div className="flex items-center justify-center py-8">
                    <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
                  </div>
                ) : !auditLogsData?.logs?.length ? (
                  <div className="text-center py-12">
                    <Shield className="h-12 w-12 mx-auto text-muted-foreground mb-4" />
                    <h3 className="text-lg font-medium mb-2">No audit logs yet</h3>
                    <p className="text-muted-foreground">
                      Admin actions will be recorded here automatically.
                    </p>
                  </div>
                ) : (
                  <div className="rounded-md border overflow-hidden">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead className="w-[180px]">Timestamp</TableHead>
                          <TableHead>Action</TableHead>
                          <TableHead>Resource</TableHead>
                          <TableHead>Details</TableHead>
                          <TableHead className="w-[140px]">IP Address</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {auditLogsData.logs.map((log) => (
                          <TableRow key={log.id} data-testid={`row-audit-${log.id}`}>
                            <TableCell className="font-mono text-xs">
                              <div className="flex items-center gap-1">
                                <Clock className="h-3 w-3 text-muted-foreground" />
                                {log.timestamp 
                                  ? new Date(log.timestamp).toLocaleString() 
                                  : "Unknown"}
                              </div>
                            </TableCell>
                            <TableCell>
                              <Badge variant={getActionBadgeVariant(log.action)}>
                                {formatAction(log.action)}
                              </Badge>
                            </TableCell>
                            <TableCell>
                              <span className="text-sm">
                                {log.resourceType}
                                {log.resourceId && (
                                  <span className="text-muted-foreground ml-1">
                                    #{log.resourceId}
                                  </span>
                                )}
                              </span>
                            </TableCell>
                            <TableCell className="max-w-[200px]">
                              <span className="text-sm text-muted-foreground truncate block">
                                {(log.details as any)?.description || "-"}
                              </span>
                            </TableCell>
                            <TableCell className="font-mono text-xs text-muted-foreground">
                              {log.ipAddress || "Unknown"}
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          {/* Demo Data Tab */}
          <TabsContent value="demo" className="space-y-6">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Activity className="h-5 w-5" />
                  Demo Data Management
                </CardTitle>
                <CardDescription>
                  Generate realistic demo data for testing and presentations. Demo data is marked with a special flag and can be cleared at any time.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-6">
                {isLoadingDemoStatus ? (
                  <div className="flex items-center justify-center py-8">
                    <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
                  </div>
                ) : (
                  <>
                    {/* Status Overview */}
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      <Card>
                        <CardContent className="pt-6">
                          <div className="flex items-center justify-between">
                            <div>
                              <p className="text-sm text-muted-foreground">Demo Organizations</p>
                              <p className="text-2xl font-bold">{demoStatus?.organizations || 0}</p>
                            </div>
                            <Building2 className="h-8 w-8 text-muted-foreground" />
                          </div>
                        </CardContent>
                      </Card>
                      <Card>
                        <CardContent className="pt-6">
                          <div className="flex items-center justify-between">
                            <div>
                              <p className="text-sm text-muted-foreground">Demo Users</p>
                              <p className="text-2xl font-bold">{demoStatus?.users || 0}</p>
                            </div>
                            <Users className="h-8 w-8 text-muted-foreground" />
                          </div>
                        </CardContent>
                      </Card>
                      <Card>
                        <CardContent className="pt-6">
                          <div className="flex items-center justify-between">
                            <div>
                              <p className="text-sm text-muted-foreground">Demo Roleplays</p>
                              <p className="text-2xl font-bold">{demoStatus?.roleplays || 0}</p>
                            </div>
                            <MessageSquare className="h-8 w-8 text-muted-foreground" />
                          </div>
                        </CardContent>
                      </Card>
                    </div>

                    {/* Actions */}
                    <div className="flex flex-col sm:flex-row gap-4">
                      <Button
                        onClick={() => generateDemoMutation.mutate()}
                        disabled={generateDemoMutation.isPending || clearDemoMutation.isPending}
                        className="flex-1"
                        data-testid="button-generate-demo"
                      >
                        {generateDemoMutation.isPending ? (
                          <>
                            <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                            Generating...
                          </>
                        ) : (
                          <>
                            <Plus className="h-4 w-4 mr-2" />
                            Generate Demo Data
                          </>
                        )}
                      </Button>

                      <AlertDialog>
                        <AlertDialogTrigger asChild>
                          <Button
                            variant="destructive"
                            disabled={!demoStatus?.hasDemo || generateDemoMutation.isPending || clearDemoMutation.isPending}
                            className="flex-1"
                            data-testid="button-clear-demo"
                          >
                            {clearDemoMutation.isPending ? (
                              <>
                                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                                Clearing...
                              </>
                            ) : (
                              <>
                                <Trash2 className="h-4 w-4 mr-2" />
                                Clear Demo Data
                              </>
                            )}
                          </Button>
                        </AlertDialogTrigger>
                        <AlertDialogContent>
                          <AlertDialogHeader>
                            <AlertDialogTitle>Clear Demo Data?</AlertDialogTitle>
                            <AlertDialogDescription>
                              This will permanently delete all demo organizations, users, and roleplay sessions. This action cannot be undone.
                            </AlertDialogDescription>
                          </AlertDialogHeader>
                          <AlertDialogFooter>
                            <AlertDialogCancel data-testid="button-cancel-clear-demo">Cancel</AlertDialogCancel>
                            <AlertDialogAction
                              onClick={() => clearDemoMutation.mutate()}
                              data-testid="button-confirm-clear-demo"
                            >
                              Clear All Demo Data
                            </AlertDialogAction>
                          </AlertDialogFooter>
                        </AlertDialogContent>
                      </AlertDialog>
                    </div>

                    {/* Info */}
                    <div className="rounded-lg border p-4 bg-muted/50">
                      <h4 className="font-medium mb-2">What gets generated?</h4>
                      <ul className="text-sm text-muted-foreground space-y-1">
                        <li>5 FTSE 500-style organizations with unique branding</li>
                        <li>20-50 learners per organization with realistic profiles</li>
                        <li>100+ roleplay sessions with MEDDIC/MEDDPIC progress</li>
                        <li>Diagnostic scores and category breakdowns</li>
                        <li>Token usage and cost data for analytics testing</li>
                      </ul>
                    </div>

                    {/* Reset Environment Section */}
                    <Card className="border-destructive/50">
                      <CardHeader className="pb-3">
                        <CardTitle className="text-lg flex items-center gap-2">
                          <RefreshCw className="h-5 w-5 text-destructive" />
                          Reset Environment
                        </CardTitle>
                        <CardDescription>
                          Complete environment reset for post-presentation cleanup. Deletes ALL organizations, users, and roleplays except your Master Template and Admin account.
                        </CardDescription>
                      </CardHeader>
                      <CardContent>
                        <AlertDialog>
                          <AlertDialogTrigger asChild>
                            <Button
                              variant="destructive"
                              disabled={generateDemoMutation.isPending || clearDemoMutation.isPending || resetEnvironmentMutation.isPending}
                              className="w-full"
                              data-testid="button-reset-environment"
                            >
                              {resetEnvironmentMutation.isPending ? (
                                <>
                                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                                  Resetting Environment...
                                </>
                              ) : (
                                <>
                                  <RefreshCw className="h-4 w-4 mr-2" />
                                  Reset Environment
                                </>
                              )}
                            </Button>
                          </AlertDialogTrigger>
                          <AlertDialogContent>
                            <AlertDialogHeader>
                              <AlertDialogTitle>Reset Entire Environment?</AlertDialogTitle>
                              <AlertDialogDescription>
                                This will permanently delete ALL organizations, users, and roleplay sessions except your Master Template organization and Admin account. This is useful for cleaning up after a demo presentation. This action cannot be undone.
                              </AlertDialogDescription>
                            </AlertDialogHeader>
                            <AlertDialogFooter>
                              <AlertDialogCancel data-testid="button-cancel-reset">Cancel</AlertDialogCancel>
                              <AlertDialogAction
                                onClick={() => resetEnvironmentMutation.mutate()}
                                data-testid="button-confirm-reset"
                              >
                                Reset Environment
                              </AlertDialogAction>
                            </AlertDialogFooter>
                          </AlertDialogContent>
                        </AlertDialog>
                      </CardContent>
                    </Card>
                  </>
                )}
              </CardContent>
            </Card>

            {/* Sales Team Accounts Section */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <UserPlus className="h-5 w-5" />
                  Sales Team Accounts
                </CardTitle>
                <CardDescription>
                  Create accounts for your sales team to demo the product to potential buyers. These accounts have full access to all features.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-6">
                {/* Add New Account Form */}
                <div className="flex flex-col gap-4 p-4 rounded-lg border bg-muted/50">
                  <h4 className="font-medium">Add New Sales Team Member</h4>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label htmlFor="sales-team-name">Name</Label>
                      <Input
                        id="sales-team-name"
                        placeholder="John Smith"
                        value={newSalesTeamName}
                        onChange={(e) => setNewSalesTeamName(e.target.value)}
                        data-testid="input-sales-team-name"
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="sales-team-email">Email Address</Label>
                      <Input
                        id="sales-team-email"
                        type="email"
                        placeholder="john@company.com"
                        value={newSalesTeamEmail}
                        onChange={(e) => setNewSalesTeamEmail(e.target.value)}
                        data-testid="input-sales-team-email"
                      />
                    </div>
                  </div>
                  <Button
                    onClick={() => createSalesTeamMutation.mutate({ 
                      name: newSalesTeamName, 
                      email: newSalesTeamEmail 
                    })}
                    disabled={!newSalesTeamEmail || createSalesTeamMutation.isPending}
                    className="w-full md:w-auto"
                    data-testid="button-add-sales-team"
                  >
                    {createSalesTeamMutation.isPending ? (
                      <>
                        <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                        Creating...
                      </>
                    ) : (
                      <>
                        <UserPlus className="h-4 w-4 mr-2" />
                        Add Team Member
                      </>
                    )}
                  </Button>
                </div>

                {/* Existing Accounts List */}
                <div className="space-y-3">
                  <h4 className="font-medium">Current Sales Team ({salesTeamAccounts?.length || 0})</h4>
                  {isLoadingSalesTeam ? (
                    <div className="flex items-center justify-center py-8">
                      <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
                    </div>
                  ) : salesTeamAccounts && salesTeamAccounts.length > 0 ? (
                    <div className="rounded-lg border">
                      <Table>
                        <TableHeader>
                          <TableRow>
                            <TableHead>Name</TableHead>
                            <TableHead>Email</TableHead>
                            <TableHead>Status</TableHead>
                            <TableHead className="text-right">Actions</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {salesTeamAccounts.map((account) => (
                            <TableRow key={account.id} data-testid={`row-sales-team-${account.id}`}>
                              <TableCell className="font-medium">{account.name}</TableCell>
                              <TableCell>{account.email}</TableCell>
                              <TableCell>
                                {account.clerkUserId ? (
                                  <Badge variant="default" className="bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400">
                                    <CheckCircle2 className="h-3 w-3 mr-1" />
                                    Active
                                  </Badge>
                                ) : (
                                  <Badge variant="secondary">
                                    <Clock className="h-3 w-3 mr-1" />
                                    Pending Signup
                                  </Badge>
                                )}
                              </TableCell>
                              <TableCell className="text-right">
                                <AlertDialog>
                                  <AlertDialogTrigger asChild>
                                    <Button
                                      variant="ghost"
                                      size="sm"
                                      className="text-destructive hover:text-destructive"
                                      data-testid={`button-delete-sales-team-${account.id}`}
                                    >
                                      <Trash2 className="h-4 w-4" />
                                    </Button>
                                  </AlertDialogTrigger>
                                  <AlertDialogContent>
                                    <AlertDialogHeader>
                                      <AlertDialogTitle>Remove Team Member?</AlertDialogTitle>
                                      <AlertDialogDescription>
                                        This will remove {account.name} ({account.email}) from the sales team. They will no longer have access to demo the product.
                                      </AlertDialogDescription>
                                    </AlertDialogHeader>
                                    <AlertDialogFooter>
                                      <AlertDialogCancel>Cancel</AlertDialogCancel>
                                      <AlertDialogAction
                                        onClick={() => deleteSalesTeamMutation.mutate(account.id)}
                                      >
                                        Remove
                                      </AlertDialogAction>
                                    </AlertDialogFooter>
                                  </AlertDialogContent>
                                </AlertDialog>
                              </TableCell>
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
                    </div>
                  ) : (
                    <div className="text-center py-8 text-muted-foreground">
                      <Users className="h-12 w-12 mx-auto mb-3 opacity-50" />
                      <p>No sales team members yet.</p>
                      <p className="text-sm">Add team members above to give them demo access.</p>
                    </div>
                  )}
                </div>

                {/* How It Works */}
                <div className="rounded-lg border p-4 bg-muted/50">
                  <h4 className="font-medium mb-2">How It Works</h4>
                  <ol className="text-sm text-muted-foreground space-y-1 list-decimal list-inside">
                    <li>Add your sales team member's name and email above</li>
                    <li>They will receive a "Pending Signup" status</li>
                    <li>Share the platform login URL with them</li>
                    <li>When they sign up with that email, they'll get full demo access</li>
                    <li>Status changes to "Active" once they've signed up</li>
                  </ol>
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          {/* Usage Tab */}
          <TabsContent value="usage" className="space-y-6">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Zap className="h-5 w-5" />
                  AI Token Usage by Organization
                </CardTitle>
                <CardDescription>
                  Track AI token consumption across all client organizations. Usage is tracked by feature and model for cost visibility.
                </CardDescription>
              </CardHeader>
              <CardContent>
                {isLoadingTokenUsage ? (
                  <div className="flex items-center justify-center py-8">
                    <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
                  </div>
                ) : tokenUsageData?.usageByOrg && tokenUsageData.usageByOrg.length > 0 ? (
                  <div className="space-y-6">
                    {/* Summary Cards */}
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      <Card>
                        <CardContent className="pt-6">
                          <div className="flex items-center justify-between">
                            <div>
                              <p className="text-sm text-muted-foreground">Total Tokens Used</p>
                              <p className="text-2xl font-bold">
                                {tokenUsageData.usageByOrg.reduce((sum, org) => sum + org.totalTokens, 0).toLocaleString()}
                              </p>
                            </div>
                            <Zap className="h-8 w-8 text-muted-foreground" />
                          </div>
                        </CardContent>
                      </Card>
                      <Card>
                        <CardContent className="pt-6">
                          <div className="flex items-center justify-between">
                            <div>
                              <p className="text-sm text-muted-foreground">Organizations Tracked</p>
                              <p className="text-2xl font-bold">
                                {tokenUsageData.usageByOrg.filter(org => org.totalTokens > 0).length}
                              </p>
                            </div>
                            <Building2 className="h-8 w-8 text-muted-foreground" />
                          </div>
                        </CardContent>
                      </Card>
                      <Card>
                        <CardContent className="pt-6">
                          <div className="flex items-center justify-between">
                            <div>
                              <p className="text-sm text-muted-foreground">Est. Cost (GPT-4o rate)</p>
                              <p className="text-2xl font-bold">
                                ${(tokenUsageData.usageByOrg.reduce((sum, org) => sum + org.totalTokens, 0) * 0.000005).toFixed(2)}
                              </p>
                            </div>
                            <BarChart3 className="h-8 w-8 text-muted-foreground" />
                          </div>
                        </CardContent>
                      </Card>
                    </div>

                    {/* Usage by Organization Table */}
                    <div className="rounded-md border">
                      <Table>
                        <TableHeader>
                          <TableRow>
                            <TableHead>Organization</TableHead>
                            <TableHead className="text-right">Total Tokens</TableHead>
                            <TableHead className="text-right">Prompt</TableHead>
                            <TableHead className="text-right">Completion</TableHead>
                            <TableHead>Top Feature</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {tokenUsageData.usageByOrg
                            .filter(org => org.totalTokens > 0)
                            .sort((a, b) => b.totalTokens - a.totalTokens)
                            .map((org) => {
                              const topFeature = Object.entries(org.byFeature || {})
                                .sort(([,a], [,b]) => b - a)[0];
                              return (
                                <TableRow key={org.organizationId} data-testid={`row-usage-${org.organizationId}`}>
                                  <TableCell className="font-medium">{org.organizationName}</TableCell>
                                  <TableCell className="text-right font-mono">
                                    {org.totalTokens.toLocaleString()}
                                  </TableCell>
                                  <TableCell className="text-right font-mono text-muted-foreground">
                                    {org.promptTokens.toLocaleString()}
                                  </TableCell>
                                  <TableCell className="text-right font-mono text-muted-foreground">
                                    {org.completionTokens.toLocaleString()}
                                  </TableCell>
                                  <TableCell>
                                    {topFeature ? (
                                      <Badge variant="outline">
                                        {topFeature[0].replace(/_/g, ' ')}
                                      </Badge>
                                    ) : (
                                      <span className="text-muted-foreground">—</span>
                                    )}
                                  </TableCell>
                                </TableRow>
                              );
                            })}
                        </TableBody>
                      </Table>
                    </div>

                    {/* Feature Breakdown */}
                    <Card>
                      <CardHeader className="pb-3">
                        <CardTitle className="text-lg">Usage by Feature</CardTitle>
                      </CardHeader>
                      <CardContent>
                        <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
                          {(() => {
                            const featureTotals: Record<string, number> = {};
                            tokenUsageData.usageByOrg.forEach(org => {
                              Object.entries(org.byFeature || {}).forEach(([feature, tokens]) => {
                                featureTotals[feature] = (featureTotals[feature] || 0) + tokens;
                              });
                            });
                            return Object.entries(featureTotals)
                              .sort(([,a], [,b]) => b - a)
                              .map(([feature, tokens]) => (
                                <div key={feature} className="p-3 rounded-lg border bg-muted/50">
                                  <p className="text-sm text-muted-foreground capitalize">
                                    {feature.replace(/_/g, ' ')}
                                  </p>
                                  <p className="text-lg font-semibold">{tokens.toLocaleString()}</p>
                                </div>
                              ));
                          })()}
                        </div>
                      </CardContent>
                    </Card>
                  </div>
                ) : (
                  <div className="text-center py-8 text-muted-foreground">
                    <Zap className="h-12 w-12 mx-auto mb-4 opacity-50" />
                    <p>No token usage data yet.</p>
                    <p className="text-sm">Usage will appear here as users interact with AI features.</p>
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </div>

      {/* Edit Client Dialog */}
      <Dialog open={isEditOpen} onOpenChange={setIsEditOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Settings className="h-5 w-5" />
              Edit Client
            </DialogTitle>
            <DialogDescription>
              Customize {editingOrg?.name}'s branding and settings.
            </DialogDescription>
          </DialogHeader>
          
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label htmlFor="edit-name">Company Name</Label>
              <Input
                id="edit-name"
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                placeholder="Company name"
                data-testid="input-edit-name"
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="edit-logo">Logo</Label>
              <div className="flex gap-2">
                <Input
                  id="edit-logo"
                  value={editLogoUrl}
                  onChange={(e) => {
                    setEditLogoUrl(e.target.value);
                    setLogoLoadError(false);
                  }}
                  placeholder="https://example.com/logo.png"
                  className="flex-1"
                  data-testid="input-edit-logo"
                />
                <Button
                  type="button"
                  variant="outline"
                  size="default"
                  disabled={isUploadingLogo || !editingOrg}
                  onClick={() => {
                    const input = document.createElement('input');
                    input.type = 'file';
                    input.accept = 'image/png,image/jpeg,image/gif,image/webp';
                    input.onchange = async (e) => {
                      const file = (e.target as HTMLInputElement).files?.[0];
                      if (!file || !editingOrg) return;
                      
                      setIsUploadingLogo(true);
                      try {
                        const formData = new FormData();
                        formData.append('logo', file);
                        
                        const response = await fetch(`/api/organizations/${editingOrg.id}/logo`, {
                          method: 'POST',
                          body: formData,
                          credentials: 'include',
                        });
                        
                        if (!response.ok) {
                          const error = await response.json();
                          throw new Error(error.message || 'Upload failed');
                        }
                        
                        const result = await response.json();
                        setEditLogoUrl(result.logoUrl);
                        queryClient.invalidateQueries({ queryKey: ["/api/organizations"] });
                        toast({
                          title: "Logo uploaded",
                          description: "The logo has been uploaded successfully.",
                        });
                      } catch (error) {
                        toast({
                          title: "Upload failed",
                          description: error instanceof Error ? error.message : "Failed to upload logo",
                          variant: "destructive",
                        });
                      } finally {
                        setIsUploadingLogo(false);
                      }
                    };
                    input.click();
                  }}
                  data-testid="button-upload-logo"
                >
                  {isUploadingLogo ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Upload className="h-4 w-4" />
                  )}
                </Button>
              </div>
              <p className="text-xs text-muted-foreground">
                Enter a URL or upload an image file (PNG, JPG, GIF, WEBP)
              </p>
              {editLogoUrl && (
                <div className="mt-2 flex items-center gap-3">
                  {logoLoadError ? (
                    <div className="h-12 w-12 rounded-md border bg-muted flex items-center justify-center">
                      <XCircle className="h-5 w-5 text-muted-foreground" />
                    </div>
                  ) : (
                    <img 
                      src={editLogoUrl} 
                      alt="Logo preview" 
                      className="h-12 w-12 rounded-md object-cover border"
                      onError={() => setLogoLoadError(true)}
                      onLoad={() => setLogoLoadError(false)}
                    />
                  )}
                  <span className="text-sm text-muted-foreground">
                    {logoLoadError 
                      ? "Could not load image. Try uploading directly instead." 
                      : "Preview"}
                  </span>
                </div>
              )}
            </div>

            <div className="space-y-2">
              <Label htmlFor="edit-brand-color">Brand Color</Label>
              <div className="flex items-center gap-3">
                <input
                  type="color"
                  id="edit-brand-color"
                  value={editBrandColor}
                  onChange={(e) => setEditBrandColor(e.target.value)}
                  className="h-9 w-14 rounded-md border cursor-pointer"
                  data-testid="input-edit-brand-color"
                />
                <Input
                  value={editBrandColor}
                  onChange={(e) => setEditBrandColor(e.target.value)}
                  placeholder="#4900E7"
                  className="flex-1"
                  data-testid="input-edit-brand-color-text"
                />
              </div>
              <div 
                className="h-8 rounded-md mt-2 flex items-center justify-center text-white text-sm font-medium"
                style={{ backgroundColor: editBrandColor }}
              >
                Brand Preview
              </div>
            </div>

            <div className="space-y-2">
              <Label>Default Track</Label>
              <div className="flex gap-2">
                <Button
                  type="button"
                  variant={editDefaultTrack === "k12" ? "default" : "outline"}
                  onClick={() => setEditDefaultTrack("k12")}
                  className="flex-1"
                  data-testid="button-edit-track-k12"
                >
                  K-12 (MEDDIC)
                </Button>
                <Button
                  type="button"
                  variant={editDefaultTrack === "enterprise" ? "default" : "outline"}
                  onClick={() => setEditDefaultTrack("enterprise")}
                  className="flex-1"
                  data-testid="button-edit-track-enterprise"
                >
                  Enterprise (MEDDPIC)
                </Button>
                <Button
                  type="button"
                  variant={editDefaultTrack === "custom" ? "default" : "outline"}
                  onClick={() => setEditDefaultTrack("custom")}
                  className="flex-1"
                  data-testid="button-edit-track-custom"
                >
                  Custom
                </Button>
              </div>
              {editDefaultTrack === "custom" && (
                <p className="text-xs text-muted-foreground">
                  Custom track requires uploading client IP content in the Content tab.
                </p>
              )}
            </div>

            <div className="space-y-2">
              <Label htmlFor="edit-email-domain">Email Domain (Optional)</Label>
              <Input
                id="edit-email-domain"
                value={editEmailDomain}
                onChange={(e) => setEditEmailDomain(e.target.value.toLowerCase().replace(/\s/g, ''))}
                placeholder="alignorg.com"
                data-testid="input-edit-email-domain"
              />
              <p className="text-xs text-muted-foreground">
                If set, only users with this email domain can join this organization. 
                Leave empty to allow any email domain.
              </p>
            </div>

          </div>

          <DialogFooter>
            <Button 
              variant="outline" 
              onClick={() => setIsEditOpen(false)}
              data-testid="button-cancel-edit"
            >
              Cancel
            </Button>
            <Button
              onClick={() => {
                if (editingOrg) {
                  updateClientMutation.mutate({
                    id: editingOrg.id,
                    name: editName,
                    logoUrl: editLogoUrl || null,
                    brandColor: editBrandColor || null,
                    defaultTrack: editDefaultTrack,
                    emailDomain: editEmailDomain.trim() || null,
                  });
                }
              }}
              disabled={updateClientMutation.isPending || !editName.trim()}
              data-testid="button-save-edit"
            >
              {updateClientMutation.isPending ? (
                <>
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                  Saving...
                </>
              ) : (
                "Save Changes"
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Persona Generation Settings Dialog */}
      <Dialog open={!!personaSettingsBlueprint} onOpenChange={(open) => !open && setPersonaSettingsBlueprint(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Sparkles className="h-5 w-5" />
              Generate AI Personas
            </DialogTitle>
            <DialogDescription>
              Configure industry context for generating 5 realistic buyer personas.
            </DialogDescription>
          </DialogHeader>
          
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label htmlFor="persona-region">Region</Label>
              <Input
                id="persona-region"
                value={personaRegion}
                onChange={(e) => setPersonaRegion(e.target.value)}
                placeholder="e.g., UK, US, APAC, EMEA"
                data-testid="input-persona-region"
              />
              <p className="text-xs text-muted-foreground">
                Regional context for business etiquette and communication style
              </p>
            </div>

            <div className="space-y-2">
              <Label htmlFor="persona-vertical">Industry Vertical</Label>
              <Input
                id="persona-vertical"
                value={personaVertical}
                onChange={(e) => setPersonaVertical(e.target.value)}
                placeholder="e.g., EdTech, FinTech, Healthcare, SaaS"
                data-testid="input-persona-vertical"
              />
              <p className="text-xs text-muted-foreground">
                Industry-specific pain points, terminology, and challenges
              </p>
            </div>

            <div className="rounded-lg bg-muted/50 p-3 text-sm">
              <div className="font-medium mb-1">5 Personas will be generated:</div>
              <ul className="text-muted-foreground text-xs space-y-1">
                <li>• The Skeptic</li>
                <li>• The Visionary</li>
                <li>• The Budget-Watchdog</li>
                <li>• The Time-Pressed Executive</li>
                <li>• The Risk-Averse Traditionalist</li>
              </ul>
            </div>
          </div>

          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setPersonaSettingsBlueprint(null)}
              data-testid="button-cancel-personas"
            >
              Cancel
            </Button>
            <Button
              onClick={() => personaSettingsBlueprint && handleGeneratePersonas(personaSettingsBlueprint)}
              disabled={isGeneratingPersonas !== null}
              className="gap-2"
              data-testid="button-confirm-generate-personas"
            >
              {isGeneratingPersonas !== null ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Generating...
                </>
              ) : (
                <>
                  <Sparkles className="h-4 w-4" />
                  Generate Personas
                </>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Blueprint Edit Modal */}
      <Dialog open={!!editingBlueprint} onOpenChange={(open) => !open && setEditingBlueprint(null)}>
        <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Edit Blueprint</DialogTitle>
            <DialogDescription>
              Modify the lesson content, metadata, and AI scenario details.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-6 py-4">
            {/* Basic Info */}
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label>Lesson Name *</Label>
                <Input
                  value={editBlueprintData.name}
                  onChange={(e) => setEditBlueprintData(prev => ({ ...prev, name: e.target.value }))}
                  placeholder="e.g., MEDDIC Fundamentals"
                  data-testid="input-edit-blueprint-name"
                />
              </div>
              <div className="space-y-2">
                <Label>Subject Name</Label>
                <Input
                  value={editBlueprintData.subjectName}
                  onChange={(e) => setEditBlueprintData(prev => ({ ...prev, subjectName: e.target.value }))}
                  placeholder="e.g., Sales Training"
                  data-testid="input-edit-blueprint-subject"
                />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label>Course Title</Label>
                <Input
                  value={editBlueprintData.courseTitle}
                  onChange={(e) => setEditBlueprintData(prev => ({ ...prev, courseTitle: e.target.value }))}
                  placeholder="e.g., Enterprise Sales Mastery"
                  data-testid="input-edit-blueprint-course"
                />
              </div>
              <div className="space-y-2">
                <Label>Lesson Title</Label>
                <Input
                  value={editBlueprintData.lessonTitle}
                  onChange={(e) => setEditBlueprintData(prev => ({ ...prev, lessonTitle: e.target.value }))}
                  placeholder="e.g., Qualification Basics"
                  data-testid="input-edit-blueprint-lesson"
                />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label>Region</Label>
                <Input
                  value={editBlueprintData.region}
                  onChange={(e) => setEditBlueprintData(prev => ({ ...prev, region: e.target.value }))}
                  placeholder="e.g., North America, EMEA"
                  data-testid="input-edit-blueprint-region"
                />
              </div>
              <div className="space-y-2">
                <Label>Industry Vertical</Label>
                <Input
                  value={editBlueprintData.vertical}
                  onChange={(e) => setEditBlueprintData(prev => ({ ...prev, vertical: e.target.value }))}
                  placeholder="e.g., Healthcare, FinTech"
                  data-testid="input-edit-blueprint-vertical"
                />
              </div>
            </div>

            {/* Theory Section */}
            <div className="space-y-2">
              <Label>Theory / Methodology</Label>
              <Textarea
                value={editBlueprintData.theory}
                onChange={(e) => setEditBlueprintData(prev => ({ ...prev, theory: e.target.value }))}
                placeholder="Enter the core methodology, principles, and key terminology..."
                className="min-h-[150px]"
                data-testid="textarea-edit-blueprint-theory"
              />
            </div>

            {/* Knowledge Check Section */}
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <Label>Knowledge Check Questions</Label>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={addEditKnowledgeCheck}
                  data-testid="button-add-knowledge-check"
                >
                  <Plus className="h-4 w-4 mr-1" />
                  Add Question
                </Button>
              </div>
              {editBlueprintData.knowledgeCheck.map((kc, idx) => (
                <div key={idx} className="p-4 border rounded-lg space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-medium">Question {idx + 1}</span>
                    {editBlueprintData.knowledgeCheck.length > 1 && (
                      <Button
                        size="icon"
                        variant="ghost"
                        onClick={() => removeEditKnowledgeCheck(idx)}
                      >
                        <Trash2 className="h-4 w-4 text-destructive" />
                      </Button>
                    )}
                  </div>
                  <Input
                    value={kc.question}
                    onChange={(e) => {
                      const updated = [...editBlueprintData.knowledgeCheck];
                      updated[idx] = { ...updated[idx], question: e.target.value };
                      setEditBlueprintData(prev => ({ ...prev, knowledgeCheck: updated }));
                    }}
                    placeholder="Enter question..."
                    data-testid={`input-kc-question-${idx}`}
                  />
                  <div className="grid gap-2 sm:grid-cols-2">
                    {kc.options.map((opt, optIdx) => (
                      <Input
                        key={optIdx}
                        value={opt}
                        onChange={(e) => {
                          const updated = [...editBlueprintData.knowledgeCheck];
                          const newOptions = [...updated[idx].options];
                          newOptions[optIdx] = e.target.value;
                          updated[idx] = { ...updated[idx], options: newOptions };
                          setEditBlueprintData(prev => ({ ...prev, knowledgeCheck: updated }));
                        }}
                        placeholder={`Option ${optIdx + 1}`}
                        data-testid={`input-kc-option-${idx}-${optIdx}`}
                      />
                    ))}
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">Correct Answer</Label>
                    <Input
                      value={kc.answer}
                      onChange={(e) => {
                        const updated = [...editBlueprintData.knowledgeCheck];
                        updated[idx] = { ...updated[idx], answer: e.target.value };
                        setEditBlueprintData(prev => ({ ...prev, knowledgeCheck: updated }));
                      }}
                      placeholder="Enter the correct answer (must match one of the options)"
                      data-testid={`input-kc-answer-${idx}`}
                    />
                  </div>
                </div>
              ))}
            </div>

            {/* Discovery Questions Section */}
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <Label>Discovery Questions</Label>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={addEditDiscoveryQuestion}
                  data-testid="button-add-discovery"
                >
                  <Plus className="h-4 w-4 mr-1" />
                  Add Question
                </Button>
              </div>
              {editBlueprintData.discoveryMastery.map((dq, idx) => (
                <div key={idx} className="flex items-center gap-2">
                  <Input
                    value={dq}
                    onChange={(e) => {
                      const updated = [...editBlueprintData.discoveryMastery];
                      updated[idx] = e.target.value;
                      setEditBlueprintData(prev => ({ ...prev, discoveryMastery: updated }));
                    }}
                    placeholder={`Discovery question ${idx + 1}...`}
                    data-testid={`input-discovery-${idx}`}
                  />
                  {editBlueprintData.discoveryMastery.length > 1 && (
                    <Button
                      size="icon"
                      variant="ghost"
                      onClick={() => removeEditDiscoveryQuestion(idx)}
                    >
                      <Trash2 className="h-4 w-4 text-destructive" />
                    </Button>
                  )}
                </div>
              ))}
            </div>

            {/* Scenario Context Section */}
            <div className="space-y-2">
              <Label>AI Roleplay Scenario Context</Label>
              <Textarea
                value={editBlueprintData.scenarioContext}
                onChange={(e) => setEditBlueprintData(prev => ({ ...prev, scenarioContext: e.target.value }))}
                placeholder="Describe the buyer persona, industry context, challenges, and success criteria for the AI roleplay scenario..."
                className="min-h-[120px]"
                data-testid="textarea-edit-scenario"
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditingBlueprint(null)}>
              Cancel
            </Button>
            <Button
              onClick={handleSaveBlueprint}
              disabled={isUpdatingBlueprint || !editBlueprintData.name.trim()}
              data-testid="button-save-blueprint"
            >
              {isUpdatingBlueprint ? (
                <>
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                  Saving...
                </>
              ) : (
                "Save Changes"
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
