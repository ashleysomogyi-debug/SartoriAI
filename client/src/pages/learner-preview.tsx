import { useEffect, useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useParams } from "wouter";
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Loader2, Building2, Play, BookOpen, Target, MessageSquare, ArrowLeft, User } from "lucide-react";
import { Link } from "wouter";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import type { Organization } from "@shared/schema";

interface LearnerPreviewData {
  organization: Organization;
  demoUser: {
    id: number;
    name: string;
    email: string;
    track: string;
    baselineLevel: string;
  };
  lessons: Array<{
    id: number;
    lessonId: string;
    title: string;
    track: string;
  }>;
  personas: Array<{
    id: string;
    name: string;
    title: string;
    track: string;
  }>;
}

export default function LearnerPreviewPage() {
  const params = useParams<{ orgId: string; token: string }>();
  const orgId = params.orgId ? parseInt(params.orgId) : null;
  const { toast } = useToast();
  const [selectedTrack, setSelectedTrack] = useState<"k12" | "enterprise">("k12");

  const { data: previewData, isLoading, error } = useQuery<LearnerPreviewData>({
    queryKey: ["/api/learner-preview", orgId],
    queryFn: async () => {
      const res = await fetch(`/api/learner-preview/${orgId}`);
      if (!res.ok) {
        const errorData = await res.json();
        throw new Error(errorData.message || "Failed to load preview");
      }
      return res.json();
    },
    enabled: orgId !== null,
  });

  const startRoleplayMutation = useMutation({
    mutationFn: async (data: { personaId: string; track: string }) => {
      const res = await apiRequest("POST", "/api/learner-preview/start-roleplay", {
        orgId,
        personaId: data.personaId,
        track: data.track,
      });
      if (!res.ok) throw new Error("Failed to start roleplay");
      return res.json();
    },
    onSuccess: (data) => {
      window.location.href = `/roleplay/${data.roleplayId}`;
    },
    onError: (error: Error) => {
      toast({
        title: "Error",
        description: error.message || "Failed to start roleplay",
        variant: "destructive",
      });
    },
  });

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (error || !previewData) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background p-4">
        <Card className="max-w-md w-full">
          <CardContent className="pt-6 text-center">
            <div className="text-destructive text-lg font-medium mb-2">Preview Not Available</div>
            <p className="text-muted-foreground mb-4">
              {error instanceof Error ? error.message : "Unable to load learner preview"}
            </p>
            <Link href="/partner-admin">
              <Button variant="outline">
                <ArrowLeft className="h-4 w-4 mr-2" />
                Back to Partner Dashboard
              </Button>
            </Link>
          </CardContent>
        </Card>
      </div>
    );
  }

  const { organization, demoUser, lessons, personas } = previewData;
  const brandColor = organization.brandColor || "#4900E7";
  const filteredLessons = lessons.filter(l => l.track === selectedTrack);
  const filteredPersonas = personas.filter(p => p.track === selectedTrack);

  return (
    <div 
      className="min-h-screen bg-background"
      style={{ 
        "--org-brand-color": brandColor,
      } as React.CSSProperties}
    >
      <div 
        className="h-2 w-full"
        style={{ backgroundColor: brandColor }}
      />
      
      <div className="max-w-6xl mx-auto p-6 space-y-6">
        <div className="flex items-center justify-between">
          <Link href="/partner-admin">
            <Button variant="ghost" size="sm">
              <ArrowLeft className="h-4 w-4 mr-2" />
              Exit Preview
            </Button>
          </Link>
          <Badge variant="secondary" className="text-xs">
            Learner Preview Mode
          </Badge>
        </div>

        <div className="flex items-center gap-4 p-6 rounded-lg border" style={{ borderColor: brandColor }}>
          {organization.logoUrl ? (
            <img
              src={organization.logoUrl}
              alt={`${organization.name} logo`}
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
          <div>
            <h1 className="text-2xl font-bold">{organization.name}</h1>
            <p className="text-muted-foreground">Sales Training Platform</p>
          </div>
        </div>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <User className="h-5 w-5" />
              Preview Account
            </CardTitle>
            <CardDescription>
              You are viewing as a demo learner for this organization
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              <div>
                <p className="text-sm text-muted-foreground">Name</p>
                <p className="font-medium">{demoUser.name}</p>
              </div>
              <div>
                <p className="text-sm text-muted-foreground">Email</p>
                <p className="font-medium text-sm">{demoUser.email}</p>
              </div>
              <div>
                <p className="text-sm text-muted-foreground">Track</p>
                <Badge variant="outline">{demoUser.track === "k12" ? "K-12 (MEDDIC)" : demoUser.track === "custom" ? "Custom" : "Enterprise (MEDDPIC)"}</Badge>
              </div>
              <div>
                <p className="text-sm text-muted-foreground">Level</p>
                <Badge variant="secondary">{demoUser.baselineLevel}</Badge>
              </div>
            </div>
          </CardContent>
        </Card>

        <div className="flex gap-2">
          <Button
            variant={selectedTrack === "k12" ? "default" : "outline"}
            onClick={() => setSelectedTrack("k12")}
            data-testid="button-track-k12"
          >
            K-12 Track (MEDDIC)
          </Button>
          <Button
            variant={selectedTrack === "enterprise" ? "default" : "outline"}
            onClick={() => setSelectedTrack("enterprise")}
            data-testid="button-track-enterprise"
          >
            Enterprise Track (MEDDPIC)
          </Button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <BookOpen className="h-5 w-5" />
                Available Lessons
              </CardTitle>
              <CardDescription>
                {filteredLessons.length} lessons in {selectedTrack === "k12" ? "K-12" : "Enterprise"} track
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-2">
              {filteredLessons.length === 0 ? (
                <p className="text-muted-foreground text-center py-4">No lessons available</p>
              ) : (
                filteredLessons.slice(0, 5).map((lesson, index) => (
                  <div
                    key={lesson.id}
                    className="flex items-center justify-between p-3 rounded-lg border hover-elevate"
                  >
                    <div className="flex items-center gap-3">
                      <div 
                        className="h-8 w-8 rounded-full flex items-center justify-center text-white text-sm font-medium"
                        style={{ backgroundColor: brandColor }}
                      >
                        {index + 1}
                      </div>
                      <span className="font-medium">{lesson.title}</span>
                    </div>
                    <Badge variant="outline">{lesson.track}</Badge>
                  </div>
                ))
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Target className="h-5 w-5" />
                AI Personas
              </CardTitle>
              <CardDescription>
                Practice with realistic decision-makers
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-2">
              {filteredPersonas.length === 0 ? (
                <p className="text-muted-foreground text-center py-4">No personas available</p>
              ) : (
                filteredPersonas.slice(0, 4).map((persona) => (
                  <div
                    key={persona.id}
                    className="flex items-center justify-between p-3 rounded-lg border hover-elevate"
                  >
                    <div>
                      <p className="font-medium">{persona.name}</p>
                      <p className="text-sm text-muted-foreground">{persona.title}</p>
                    </div>
                    <Button
                      size="sm"
                      onClick={() => startRoleplayMutation.mutate({ 
                        personaId: persona.id, 
                        track: selectedTrack 
                      })}
                      disabled={startRoleplayMutation.isPending}
                      data-testid={`button-start-roleplay-${persona.id}`}
                    >
                      {startRoleplayMutation.isPending ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <>
                          <Play className="h-4 w-4 mr-1" />
                          Start
                        </>
                      )}
                    </Button>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </div>

        <Card className="border-dashed">
          <CardContent className="pt-6">
            <div className="flex items-center gap-4">
              <MessageSquare className="h-8 w-8 text-muted-foreground" />
              <div>
                <p className="font-medium">This is a preview of the learner experience</p>
                <p className="text-sm text-muted-foreground">
                  Learners will see this interface with your organization's branding when they sign up.
                </p>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
