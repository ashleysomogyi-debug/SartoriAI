import { useState, useRef, useCallback, useEffect } from "react";
import { useLocation } from "wouter";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Label } from "@/components/ui/label";
import { 
  BookOpen, 
  ChevronRight, 
  ChevronLeft,
  HelpCircle,
  ClipboardList,
  MessageSquare,
  User,
  Volume2,
  VolumeX,
  Loader2,
  CheckCircle,
  XCircle,
  Target,
  Clock,
  Lock,
  Unlock,
  Video,
  Upload,
  Trash2,
  Sparkles
} from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { useCreateRoleplay } from "@/hooks/use-roleplays";
import { useQuery } from "@tanstack/react-query";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";

interface KnowledgeCheckQuestion {
  question: string;
  options: string[];
  correctIndex?: number;
  answer?: string;
  explanation?: string;
}

interface DiscoveryQuestion {
  question: string;
  purpose?: string;
  timing?: string;
}

interface BuyerPersona {
  title: string;
  description: string;
  painPoints: string[];
  motivations: string;
  objections: string[];
}

interface CustomLessonData {
  id: number;
  name: string;
  subjectName?: string;
  trackName?: string;
  courseTitle?: string;
  lessonTitle?: string;
  videoUrl?: string;
  extractedData: {
    executiveSummary?: string;
    theory?: string;
    knowledgeCheck?: KnowledgeCheckQuestion[];
    discoveryQuestions?: (DiscoveryQuestion | string)[];
    discoveryMastery?: string[];
    buyerPersonas?: BuyerPersona[];
    scenarioContext?: string;
  } | null;
  track: string | null;
}

interface LessonVideo {
  id: number;
  organizationId: number;
  lessonId: string;
  track: string;
  videoUrl: string;
  fileName: string;
  fileSize: number | null;
  mimeType: string | null;
}

interface UserRoles {
  roles: string[];
  isOrgAdmin: boolean;
  isLearner: boolean;
}

type LessonSection = "theory" | "knowledge" | "discovery" | "scenario";

const SECTION_ORDER: LessonSection[] = ["theory", "knowledge", "discovery", "scenario"];
const REQUIRED_CORRECT_ANSWERS = 3;

interface CustomLessonRendererProps {
  blueprint: CustomLessonData;
  onBack?: () => void;
}

export default function CustomLessonRenderer({ blueprint, onBack }: CustomLessonRendererProps) {
  const [, setLocation] = useLocation();
  const createMutation = useCreateRoleplay();
  const { toast } = useToast();
  
  const [currentSection, setCurrentSection] = useState<LessonSection>("theory");
  const [knowledgeAnswers, setKnowledgeAnswers] = useState<Record<number, number>>({});
  const [knowledgeSubmitted, setKnowledgeSubmitted] = useState<Record<number, boolean>>({});
  const [correctAnswersCount, setCorrectAnswersCount] = useState(0);
  const [selectedPersonaIndex, setSelectedPersonaIndex] = useState<number | null>(null);
  
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isLoadingSpeech, setIsLoadingSpeech] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  
  const [isUploadingVideo, setIsUploadingVideo] = useState(false);
  const videoInputRef = useRef<HTMLInputElement>(null);
  
  const { data: userRoles } = useQuery<UserRoles>({ queryKey: ["/api/my-roles"] });
  const isAdmin = userRoles?.isOrgAdmin ?? false;
  
  const { data: lessonVideo } = useQuery<LessonVideo | null>({
    queryKey: ["/api/lesson-videos", "custom", "custom"],
    queryFn: async () => {
      try {
        const response = await fetch(`/api/lesson-videos/custom?track=custom`, {
          credentials: 'include'
        });
        if (response.status === 404) return null;
        if (!response.ok) throw new Error('Failed to fetch video');
        return response.json();
      } catch {
        return null;
      }
    },
  });

  const extractedData = blueprint.extractedData;
  const theory = extractedData?.theory || extractedData?.executiveSummary || "";
  const knowledgeChecks = extractedData?.knowledgeCheck || [];
  const discoveryQuestions = extractedData?.discoveryMastery?.map(q => ({ question: q })) || 
    extractedData?.discoveryQuestions || [];
  const buyerPersonas = extractedData?.buyerPersonas || [];
  const scenarioContext = extractedData?.scenarioContext || "";
  
  const isKnowledgeUnlocked = true;
  const isDiscoveryUnlocked = correctAnswersCount >= REQUIRED_CORRECT_ANSWERS || knowledgeChecks.length < REQUIRED_CORRECT_ANSWERS;
  const isScenarioUnlocked = isDiscoveryUnlocked;
  
  const getSectionUnlocked = (section: LessonSection): boolean => {
    switch (section) {
      case "theory": return true;
      case "knowledge": return isKnowledgeUnlocked;
      case "discovery": return isDiscoveryUnlocked;
      case "scenario": return isScenarioUnlocked;
      default: return false;
    }
  };
  
  useEffect(() => {
    let count = 0;
    knowledgeChecks.forEach((kc, idx) => {
      if (knowledgeSubmitted[idx]) {
        const correctIdx = kc.correctIndex ?? kc.options.findIndex(o => o === kc.answer);
        if (knowledgeAnswers[idx] === correctIdx) {
          count++;
        }
      }
    });
    setCorrectAnswersCount(count);
  }, [knowledgeAnswers, knowledgeSubmitted, knowledgeChecks]);

  const handleListenToTheory = useCallback(async (text: string) => {
    if (isSpeaking) {
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current = null;
      }
      setIsSpeaking(false);
      return;
    }

    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current = null;
    }

    setIsLoadingSpeech(true);
    
    try {
      const response = await apiRequest('POST', '/api/tts', {
        text: text.substring(0, 4000),
        voice: 'nova'
      });
      
      if (!response.ok) {
        setIsLoadingSpeech(false);
        toast({
          title: "Voice unavailable",
          description: "Unable to generate voice. Please try again.",
          variant: "destructive"
        });
        return;
      }
      
      const data = await response.json();
      
      if (!data.audio) {
        setIsLoadingSpeech(false);
        toast({
          title: "Voice unavailable",
          description: "No audio data received. Please try again.",
          variant: "destructive"
        });
        return;
      }
      
      const audioBlob = new Blob(
        [Uint8Array.from(atob(data.audio), c => c.charCodeAt(0))],
        { type: 'audio/mp3' }
      );
      const audioUrl = URL.createObjectURL(audioBlob);
      
      const audio = new Audio(audioUrl);
      audioRef.current = audio;
      
      audio.onended = () => {
        setIsSpeaking(false);
        URL.revokeObjectURL(audioUrl);
      };
      
      audio.onerror = () => {
        setIsSpeaking(false);
        URL.revokeObjectURL(audioUrl);
      };
      
      setIsLoadingSpeech(false);
      setIsSpeaking(true);
      audio.play();
    } catch (error) {
      console.error('TTS error:', error);
      setIsLoadingSpeech(false);
    }
  }, [isSpeaking, toast]);

  const handleVideoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    
    setIsUploadingVideo(true);
    try {
      const formData = new FormData();
      formData.append('video', file);
      formData.append('lessonId', 'custom');
      formData.append('track', 'custom');
      
      const response = await fetch('/api/lesson-videos', {
        method: 'POST',
        body: formData,
        credentials: 'include',
      });
      
      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.message || 'Failed to upload video');
      }
      
      toast({
        title: "Video uploaded",
        description: "The training video has been uploaded successfully.",
      });
      
      queryClient.invalidateQueries({ queryKey: ["/api/lesson-videos", "custom", "custom"] });
    } catch (error) {
      toast({
        title: "Upload failed",
        description: error instanceof Error ? error.message : "Failed to upload video",
        variant: "destructive",
      });
    } finally {
      setIsUploadingVideo(false);
      if (videoInputRef.current) {
        videoInputRef.current.value = '';
      }
    }
  };
  
  const handleVideoDelete = async () => {
    if (!lessonVideo) return;
    
    try {
      const response = await fetch(`/api/lesson-videos/${lessonVideo.id}`, {
        method: 'DELETE',
        credentials: 'include',
      });
      
      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.message || 'Failed to delete video');
      }
      
      toast({
        title: "Video deleted",
        description: "The training video has been removed.",
      });
      
      queryClient.invalidateQueries({ queryKey: ["/api/lesson-videos", "custom", "custom"] });
    } catch (error) {
      toast({
        title: "Delete failed",
        description: error instanceof Error ? error.message : "Failed to delete video",
        variant: "destructive",
      });
    }
  };

  const handleStartPractice = async (persona: BuyerPersona) => {
    try {
      const newRoleplay = await createMutation.mutateAsync({
        title: `Practice: ${persona.title}`,
        persona: persona.title,
        track: blueprint.track || "custom",
        blueprintId: blueprint.id,
        scenarioContext: scenarioContext,
        discoveryQuestions: discoveryQuestions.map(dq => 
          typeof dq === 'string' ? dq : dq.question
        )
      });
      setLocation(`/roleplay/${newRoleplay.id}`);
    } catch (e) {
      console.error(e);
      toast({
        title: "Failed to start practice",
        description: "Please try again.",
        variant: "destructive"
      });
    }
  };

  const navigateSection = (direction: 'prev' | 'next') => {
    const currentIdx = SECTION_ORDER.indexOf(currentSection);
    const newIdx = direction === 'next' ? currentIdx + 1 : currentIdx - 1;
    if (newIdx >= 0 && newIdx < SECTION_ORDER.length) {
      const newSection = SECTION_ORDER[newIdx];
      if (getSectionUnlocked(newSection)) {
        setCurrentSection(newSection);
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    }
  };

  const renderSectionNav = () => (
    <div className="flex items-center gap-2 p-4 bg-muted/30 rounded-lg">
      {SECTION_ORDER.map((section, idx) => {
        const isUnlocked = getSectionUnlocked(section);
        const isCurrent = section === currentSection;
        const isCompleted = SECTION_ORDER.indexOf(currentSection) > idx;
        
        const sectionLabels: Record<LessonSection, string> = {
          theory: "Theory",
          knowledge: "Knowledge Check",
          discovery: "Discovery Lab",
          scenario: "Scenario"
        };
        
        const sectionIcons: Record<LessonSection, React.ReactNode> = {
          theory: <BookOpen className="w-4 h-4" />,
          knowledge: <ClipboardList className="w-4 h-4" />,
          discovery: <HelpCircle className="w-4 h-4" />,
          scenario: <MessageSquare className="w-4 h-4" />
        };
        
        return (
          <div key={section} className="flex items-center gap-2 flex-1">
            <button
              onClick={() => isUnlocked && setCurrentSection(section)}
              disabled={!isUnlocked}
              className={`flex items-center gap-2 px-3 py-2 rounded-lg transition-all flex-1 ${
                isCurrent 
                  ? "bg-primary text-primary-foreground" 
                  : isCompleted
                  ? "bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-400"
                  : isUnlocked
                  ? "bg-background hover:bg-muted"
                  : "bg-muted/50 text-muted-foreground cursor-not-allowed"
              }`}
              data-testid={`nav-section-${section}`}
            >
              {isUnlocked ? (
                isCompleted ? <CheckCircle className="w-4 h-4" /> : sectionIcons[section]
              ) : (
                <Lock className="w-4 h-4" />
              )}
              <span className="text-sm font-medium hidden md:inline">{sectionLabels[section]}</span>
            </button>
            {idx < SECTION_ORDER.length - 1 && (
              <ChevronRight className="w-4 h-4 text-muted-foreground flex-shrink-0" />
            )}
          </div>
        );
      })}
    </div>
  );

  const renderTheorySection = () => (
    <motion.div
      key="theory"
      initial={{ opacity: 0, x: 20 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: -20 }}
      className="space-y-6"
    >
      {(lessonVideo || isAdmin) && (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="p-2 rounded-lg bg-violet-100 dark:bg-violet-900/30">
                <Video className="w-5 h-5 text-violet-600 dark:text-violet-400" />
              </div>
              <CardTitle>Video</CardTitle>
            </div>
            {isAdmin && lessonVideo && (
              <Button
                variant="outline"
                size="sm"
                onClick={handleVideoDelete}
                className="gap-2 text-destructive hover:text-destructive"
                data-testid="button-delete-video"
              >
                <Trash2 className="w-4 h-4" />
                Remove
              </Button>
            )}
          </CardHeader>
          <CardContent>
            {lessonVideo ? (
              <div className="relative w-full">
                <video
                  className="w-full rounded-lg"
                  controls
                  preload="metadata"
                  data-testid="video-lesson"
                >
                  <source
                    src={`/api/lesson-videos/${lessonVideo.id}/stream`}
                    type={lessonVideo.mimeType || 'video/mp4'}
                  />
                  Your browser does not support the video tag.
                </video>
              </div>
            ) : isAdmin ? (
              <div className="border-2 border-dashed border-muted-foreground/25 rounded-lg p-8 text-center">
                <Video className="w-12 h-12 mx-auto mb-4 text-muted-foreground/50" />
                <p className="text-muted-foreground mb-4">No training video uploaded yet.</p>
                <input
                  type="file"
                  ref={videoInputRef}
                  accept="video/*"
                  onChange={handleVideoUpload}
                  className="hidden"
                  data-testid="input-video-upload"
                />
                <Button
                  variant="outline"
                  onClick={() => videoInputRef.current?.click()}
                  disabled={isUploadingVideo}
                  className="gap-2"
                  data-testid="button-upload-video"
                >
                  {isUploadingVideo ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
                  {isUploadingVideo ? "Uploading..." : "Upload Video"}
                </Button>
              </div>
            ) : null}
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-lg bg-primary/10">
              <BookOpen className="w-5 h-5 text-primary" />
            </div>
            <div>
              <CardTitle>{blueprint.lessonTitle || "Theory"}</CardTitle>
              {blueprint.courseTitle && (
                <p className="text-sm text-muted-foreground">{blueprint.courseTitle}</p>
              )}
            </div>
          </div>
          {theory && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => handleListenToTheory(theory)}
              className="gap-2"
              data-testid="button-listen-theory"
            >
              {isLoadingSpeech ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : isSpeaking ? (
                <VolumeX className="w-4 h-4" />
              ) : (
                <Volume2 className="w-4 h-4" />
              )}
              {isSpeaking ? "Stop" : "Listen"}
            </Button>
          )}
        </CardHeader>
        <CardContent>
          <div className="prose prose-slate dark:prose-invert max-w-none">
            {theory ? (
              theory.split('\n\n').map((paragraph, i) => (
                <p key={i} className="text-foreground leading-relaxed mb-4">
                  {paragraph}
                </p>
              ))
            ) : (
              <p className="text-muted-foreground italic">No theory content available.</p>
            )}
          </div>
        </CardContent>
      </Card>

      <div className="flex justify-end">
        <Button onClick={() => navigateSection('next')} className="gap-2" data-testid="button-continue-to-knowledge">
          Continue to Knowledge Check
          <ChevronRight className="w-4 h-4" />
        </Button>
      </div>
    </motion.div>
  );

  const renderKnowledgeSection = () => {
    const totalQuestions = knowledgeChecks.length;
    const answeredCount = Object.keys(knowledgeSubmitted).filter(k => knowledgeSubmitted[parseInt(k)]).length;
    const progressPercent = totalQuestions > 0 ? (correctAnswersCount / Math.max(REQUIRED_CORRECT_ANSWERS, totalQuestions)) * 100 : 0;
    
    return (
      <motion.div
        key="knowledge"
        initial={{ opacity: 0, x: 20 }}
        animate={{ opacity: 1, x: 0 }}
        exit={{ opacity: 0, x: -20 }}
        className="space-y-6"
      >
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="p-2 rounded-lg bg-amber-100 dark:bg-amber-900/30">
                  <ClipboardList className="w-5 h-5 text-amber-600 dark:text-amber-400" />
                </div>
                <div>
                  <CardTitle>Knowledge Check</CardTitle>
                  <p className="text-sm text-muted-foreground">
                    Answer at least {REQUIRED_CORRECT_ANSWERS} questions correctly to unlock Discovery Lab
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                {isDiscoveryUnlocked ? (
                  <Badge className="bg-green-500 text-white gap-1">
                    <Unlock className="w-3 h-3" />
                    Unlocked
                  </Badge>
                ) : (
                  <Badge variant="secondary" className="gap-1">
                    <Lock className="w-3 h-3" />
                    {correctAnswersCount}/{REQUIRED_CORRECT_ANSWERS}
                  </Badge>
                )}
              </div>
            </div>
          </CardHeader>
          <CardContent>
            <div className="space-y-2">
              <div className="flex justify-between text-sm">
                <span className="text-muted-foreground">Progress</span>
                <span className="font-medium">{correctAnswersCount} correct of {totalQuestions}</span>
              </div>
              <Progress value={progressPercent} className="h-2" />
            </div>
          </CardContent>
        </Card>

        {knowledgeChecks.length === 0 ? (
          <Card>
            <CardContent className="py-8 text-center">
              <p className="text-muted-foreground">No knowledge check questions available.</p>
            </CardContent>
          </Card>
        ) : (
          <div className="space-y-4">
            {knowledgeChecks.map((kc, index) => {
              const isSubmitted = knowledgeSubmitted[index];
              const selectedAnswer = knowledgeAnswers[index];
              const correctIdx = kc.correctIndex ?? kc.options.findIndex(o => o === kc.answer);
              const isCorrect = selectedAnswer === correctIdx;

              return (
                <Card key={index} className={isSubmitted && isCorrect ? "border-green-500/50" : ""}>
                  <CardHeader>
                    <CardTitle className="text-lg flex items-center gap-2">
                      Question {index + 1}
                      {isSubmitted && (
                        isCorrect ? (
                          <CheckCircle className="w-5 h-5 text-green-500" />
                        ) : (
                          <XCircle className="w-5 h-5 text-red-500" />
                        )
                      )}
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <p className="font-medium">{kc.question}</p>
                    <RadioGroup
                      value={selectedAnswer?.toString() || ""}
                      onValueChange={(v) => {
                        if (!isSubmitted) {
                          setKnowledgeAnswers(prev => ({ ...prev, [index]: parseInt(v) }));
                        }
                      }}
                      className="space-y-2"
                    >
                      {kc.options.map((option, optIndex) => (
                        <div
                          key={optIndex}
                          className={`flex items-center space-x-3 p-3 rounded-md border transition-colors ${
                            isSubmitted
                              ? optIndex === correctIdx
                                ? "border-green-500 bg-green-50 dark:bg-green-900/20"
                                : optIndex === selectedAnswer && !isCorrect
                                ? "border-red-500 bg-red-50 dark:bg-red-900/20"
                                : ""
                              : selectedAnswer === optIndex
                              ? "border-primary"
                              : "hover:bg-muted/50"
                          }`}
                        >
                          <RadioGroupItem 
                            value={optIndex.toString()} 
                            id={`q${index}-opt${optIndex}`}
                            disabled={isSubmitted}
                            data-testid={`radio-q${index}-opt${optIndex}`}
                          />
                          <Label 
                            htmlFor={`q${index}-opt${optIndex}`}
                            className="flex-1 cursor-pointer"
                          >
                            {option}
                          </Label>
                          {isSubmitted && optIndex === correctIdx && (
                            <CheckCircle className="w-5 h-5 text-green-500" />
                          )}
                          {isSubmitted && optIndex === selectedAnswer && !isCorrect && (
                            <XCircle className="w-5 h-5 text-red-500" />
                          )}
                        </div>
                      ))}
                    </RadioGroup>
                    
                    {!isSubmitted && selectedAnswer !== undefined && (
                      <Button
                        onClick={() => setKnowledgeSubmitted(prev => ({ ...prev, [index]: true }))}
                        data-testid={`button-submit-answer-${index}`}
                      >
                        Check Answer
                      </Button>
                    )}

                    {isSubmitted && kc.explanation && (
                      <div className={`p-4 rounded-lg ${isCorrect ? "bg-green-50 dark:bg-green-900/20" : "bg-amber-50 dark:bg-amber-900/20"}`}>
                        <p className={`font-medium mb-2 ${isCorrect ? "text-green-700 dark:text-green-400" : "text-amber-700 dark:text-amber-400"}`}>
                          {isCorrect ? "Correct!" : "Not quite right"}
                        </p>
                        <p className="text-sm text-muted-foreground">{kc.explanation}</p>
                      </div>
                    )}
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )}

        <div className="flex justify-between">
          <Button variant="outline" onClick={() => navigateSection('prev')} className="gap-2">
            <ChevronLeft className="w-4 h-4" />
            Back to Theory
          </Button>
          <Button 
            onClick={() => navigateSection('next')} 
            disabled={!isDiscoveryUnlocked}
            className="gap-2"
            data-testid="button-continue-to-discovery"
          >
            {isDiscoveryUnlocked ? (
              <>
                Continue to Discovery Lab
                <ChevronRight className="w-4 h-4" />
              </>
            ) : (
              <>
                <Lock className="w-4 h-4" />
                Answer {REQUIRED_CORRECT_ANSWERS - correctAnswersCount} more correctly
              </>
            )}
          </Button>
        </div>
      </motion.div>
    );
  };

  const renderDiscoverySection = () => (
    <motion.div
      key="discovery"
      initial={{ opacity: 0, x: 20 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: -20 }}
      className="space-y-6"
    >
      <Card>
        <CardHeader className="flex flex-row items-center gap-3">
          <div className="p-2 rounded-lg bg-green-100 dark:bg-green-900/30">
            <HelpCircle className="w-5 h-5 text-green-600 dark:text-green-400" />
          </div>
          <div>
            <CardTitle>Discovery Lab</CardTitle>
            <p className="text-sm text-muted-foreground">
              Master these questions to unlock powerful sales conversations
            </p>
          </div>
        </CardHeader>
        <CardContent>
          <p className="text-muted-foreground mb-4">
            Practice asking these high-value discovery questions. In the AI practice session, 
            the system will track if you ask these questions semantically.
          </p>
          {discoveryQuestions.length === 0 ? (
            <p className="text-muted-foreground italic">No discovery questions available.</p>
          ) : (
            <div className="space-y-4">
              {discoveryQuestions.map((dq, i) => {
                const isObject = typeof dq !== 'string';
                const question = isObject ? (dq as DiscoveryQuestion).question : dq;
                const purpose = isObject ? (dq as DiscoveryQuestion).purpose : undefined;
                const timing = isObject ? (dq as DiscoveryQuestion).timing : undefined;

                return (
                  <div key={i} className="p-4 bg-muted/50 rounded-lg space-y-2 border-l-4 border-l-green-500">
                    <div className="flex gap-3">
                      <div className="flex-shrink-0 w-6 h-6 rounded-full bg-green-500/20 flex items-center justify-center text-sm font-medium text-green-600 dark:text-green-400">
                        {i + 1}
                      </div>
                      <p className="text-foreground font-medium">{question}</p>
                    </div>
                    {(purpose || timing) && (
                      <div className="ml-9 space-y-1 text-sm text-muted-foreground">
                        {purpose && (
                          <div className="flex items-center gap-2">
                            <Target className="w-4 h-4" />
                            <span><strong>Purpose:</strong> {purpose}</span>
                          </div>
                        )}
                        {timing && (
                          <div className="flex items-center gap-2">
                            <Clock className="w-4 h-4" />
                            <span><strong>When to ask:</strong> {timing}</span>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      <div className="flex justify-between">
        <Button variant="outline" onClick={() => navigateSection('prev')} className="gap-2">
          <ChevronLeft className="w-4 h-4" />
          Back to Knowledge Check
        </Button>
        <Button onClick={() => navigateSection('next')} className="gap-2" data-testid="button-continue-to-scenario">
          Continue to Scenario
          <ChevronRight className="w-4 h-4" />
        </Button>
      </div>
    </motion.div>
  );

  const renderScenarioSection = () => (
    <motion.div
      key="scenario"
      initial={{ opacity: 0, x: 20 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: -20 }}
      className="space-y-6"
    >
      {scenarioContext && (
        <Card>
          <CardHeader className="flex flex-row items-center gap-3">
            <div className="p-2 rounded-lg bg-orange-100 dark:bg-orange-900/30">
              <Sparkles className="w-5 h-5 text-orange-600 dark:text-orange-400" />
            </div>
            <CardTitle>Scenario Context</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="p-4 bg-muted/50 rounded-lg border-l-4 border-l-primary">
              <p className="text-foreground">{scenarioContext}</p>
            </div>
          </CardContent>
        </Card>
      )}

      {buyerPersonas.length === 0 ? (
        <Card>
          <CardContent className="py-8 text-center">
            <p className="text-muted-foreground">No buyer personas available.</p>
          </CardContent>
        </Card>
      ) : selectedPersonaIndex !== null ? (
        <motion.div
          initial={{ opacity: 0, x: 20 }}
          animate={{ opacity: 1, x: 0 }}
          className="space-y-6"
        >
          <Button 
            variant="ghost" 
            onClick={() => setSelectedPersonaIndex(null)}
            className="gap-2"
            data-testid="button-back-to-personas"
          >
            <ChevronLeft className="w-4 h-4" />
            Back to Scenarios
          </Button>

          {(() => {
            const persona = buyerPersonas[selectedPersonaIndex];
            return (
              <>
                <Card>
                  <CardHeader className="flex flex-row items-center gap-3">
                    <div className="p-2 rounded-full bg-muted">
                      <User className="w-6 h-6 text-muted-foreground" />
                    </div>
                    <div>
                      <CardTitle>{persona.title}</CardTitle>
                      <p className="text-sm text-muted-foreground">{persona.description}</p>
                    </div>
                  </CardHeader>
                  <CardContent className="space-y-6">
                    <div>
                      <h4 className="font-medium mb-2 flex items-center gap-2">
                        <Target className="w-4 h-4 text-red-500" />
                        Pain Points
                      </h4>
                      <ul className="list-disc list-inside space-y-1 text-muted-foreground">
                        {persona.painPoints.map((point, i) => (
                          <li key={i}>{point}</li>
                        ))}
                      </ul>
                    </div>

                    <div>
                      <h4 className="font-medium mb-2 flex items-center gap-2">
                        <CheckCircle className="w-4 h-4 text-green-500" />
                        Motivations
                      </h4>
                      <p className="text-muted-foreground">{persona.motivations}</p>
                    </div>

                    <div>
                      <h4 className="font-medium mb-2 flex items-center gap-2">
                        <XCircle className="w-4 h-4 text-amber-500" />
                        Common Objections
                      </h4>
                      <ul className="list-disc list-inside space-y-1 text-muted-foreground">
                        {persona.objections.map((obj, i) => (
                          <li key={i}>{obj}</li>
                        ))}
                      </ul>
                    </div>
                  </CardContent>
                </Card>

                <Card className="border-primary/20 bg-primary/5">
                  <CardHeader className="flex flex-row items-center gap-3">
                    <div className="p-2 rounded-lg bg-primary/20">
                      <MessageSquare className="w-5 h-5 text-primary" />
                    </div>
                    <CardTitle>Practice with AI</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <p className="text-muted-foreground">
                      Ready to apply what you've learned? Practice your discovery questions with {persona.title}.
                    </p>
                    <Button 
                      onClick={() => handleStartPractice(persona)}
                      disabled={createMutation.isPending}
                      className="w-full gap-2"
                      data-testid="button-start-practice"
                    >
                      <MessageSquare className="w-4 h-4" />
                      {createMutation.isPending ? "Starting..." : "Start Practice Session"}
                    </Button>
                  </CardContent>
                </Card>
              </>
            );
          })()}
        </motion.div>
      ) : (
        <div className="grid gap-4">
          {buyerPersonas.map((persona, index) => (
            <Card
              key={index}
              className="hover-elevate cursor-pointer"
              onClick={() => setSelectedPersonaIndex(index)}
              data-testid={`card-persona-${index}`}
            >
              <CardContent className="p-6">
                <div className="flex items-center justify-between gap-4">
                  <div className="flex items-center gap-4">
                    <div className="p-2 rounded-full bg-muted">
                      <User className="w-6 h-6 text-muted-foreground" />
                    </div>
                    <div>
                      <h3 className="font-semibold">{persona.title}</h3>
                      <p className="text-sm text-muted-foreground line-clamp-1">{persona.description}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge variant="secondary">{persona.painPoints.length} pain points</Badge>
                    <ChevronRight className="w-5 h-5 text-muted-foreground" />
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {selectedPersonaIndex === null && (
        <div className="flex justify-start">
          <Button variant="outline" onClick={() => navigateSection('prev')} className="gap-2">
            <ChevronLeft className="w-4 h-4" />
            Back to Discovery Lab
          </Button>
        </div>
      )}
    </motion.div>
  );

  return (
    <div className="space-y-6">
      {onBack && (
        <Button variant="ghost" onClick={onBack} className="gap-2" data-testid="button-back">
          <ChevronLeft className="w-4 h-4" />
          Back
        </Button>
      )}

      <div className="space-y-2">
        <h1 className="text-3xl font-bold">
          {blueprint.lessonTitle || blueprint.name || "Custom Lesson"}
        </h1>
        {(blueprint.subjectName || blueprint.trackName) && (
          <div className="flex items-center gap-2">
            {blueprint.subjectName && (
              <Badge variant="outline">{blueprint.subjectName}</Badge>
            )}
            {blueprint.trackName && (
              <Badge variant="secondary">{blueprint.trackName}</Badge>
            )}
          </div>
        )}
      </div>

      {renderSectionNav()}

      <AnimatePresence mode="wait">
        {currentSection === "theory" && renderTheorySection()}
        {currentSection === "knowledge" && renderKnowledgeSection()}
        {currentSection === "discovery" && renderDiscoverySection()}
        {currentSection === "scenario" && renderScenarioSection()}
      </AnimatePresence>
    </div>
  );
}
