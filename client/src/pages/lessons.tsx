import { useState, useRef, useCallback, useEffect } from "react";
import { useLocation } from "wouter";
import Layout from "@/components/layout";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Label } from "@/components/ui/label";
import { 
  BookOpen, 
  GraduationCap, 
  Building2, 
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
  Users,
  Video,
  Upload,
  Trash2
} from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import curriculum from "@shared/curriculum.json";
import personas from "@shared/personas.json";
import reviewQuestionsData from "@shared/review-questions.json";
import { useCreateRoleplay } from "@/hooks/use-roleplays";
import ReviewQuestions, { type ReviewQuestion } from "@/components/review-questions";
import { useQuery, useMutation } from "@tanstack/react-query";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { Input } from "@/components/ui/input";
import { useToast } from "@/hooks/use-toast";

interface MyOrganization {
  id: number;
  name: string;
  slug: string | null;
  logoUrl: string | null;
  brandColor: string | null;
  defaultTrack: string | null;
  hasCustomContent?: boolean;
}

interface BlueprintKnowledgeCheck {
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

interface BlueprintDiscoveryQuestion {
  question: string;
  purpose?: string;
  timing?: string;
}

interface BlueprintBuyerPersona {
  title: string;
  description: string;
  painPoints: string[];
  motivations: string;
  objections: string[];
}

interface BlueprintExtractedData {
  executiveSummary?: string;
  knowledgeCheck?: BlueprintKnowledgeCheck[];
  discoveryQuestions?: (BlueprintDiscoveryQuestion | string)[];
  buyerPersonas?: BlueprintBuyerPersona[];
}

interface Blueprint {
  id: number;
  name: string;
  extractedData: BlueprintExtractedData | null;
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

type TrackKey = "k12" | "enterprise";

interface Lesson {
  id: string;
  letter: string;
  title: string;
  theory: string;
  discovery_questions: string[];
  final_exam: string;
}

interface Course {
  name: string;
  description: string;
  lessons: Lesson[];
}

interface Persona {
  id: string;
  name: string;
  title: string;
  track: string;
  meddic_focus: string[];
  difficulty_multiplier: number;
}

const findBestPersona = (letter: string, track: TrackKey, lessonId?: string, courseKey?: string): Persona | null => {
  const trackPersonas = (personas as Persona[]).filter(p => p.track === track);
  
  let meddicKey: string;
  
  if (letter === "D") {
    if (courseKey === "decision_process" || lessonId?.includes("decision-process") || lessonId?.includes("process")) {
      meddicKey = "decision_process";
    } else {
      meddicKey = "decision_criteria";
    }
  } else if (letter === "P") {
    meddicKey = "paper_process";
  } else {
    const letterMap: Record<string, string> = {
      "M": "metrics",
      "E": "economic_buyer",
      "I": "identify_pain",
      "C": "champion",
    };
    meddicKey = letterMap[letter] || "metrics";
  }
  
  const primaryMatch = trackPersonas.find(p => p.meddic_focus[0] === meddicKey);
  if (primaryMatch) return primaryMatch;
  
  const secondaryMatch = trackPersonas.find(p => p.meddic_focus.includes(meddicKey));
  return secondaryMatch || trackPersonas[0] || null;
};

const meddicColors: Record<string, { badge: string; accent: string; bg: string; icon: string }> = {
  "M": { 
    badge: "bg-teal-500 text-white", 
    accent: "border-l-teal-500",
    bg: "bg-gradient-to-r from-teal-50 to-transparent dark:from-teal-950/20",
    icon: "bg-teal-100 text-teal-600 dark:bg-teal-900/40 dark:text-teal-400"
  },
  "E": { 
    badge: "bg-emerald-500 text-white", 
    accent: "border-l-emerald-500",
    bg: "bg-gradient-to-r from-emerald-50 to-transparent dark:from-emerald-950/20",
    icon: "bg-emerald-100 text-emerald-600 dark:bg-emerald-900/40 dark:text-emerald-400"
  },
  "D": { 
    badge: "bg-violet-500 text-white", 
    accent: "border-l-violet-500",
    bg: "bg-gradient-to-r from-violet-50 to-transparent dark:from-violet-950/20",
    icon: "bg-violet-100 text-violet-600 dark:bg-violet-900/40 dark:text-violet-400"
  },
  "I": { 
    badge: "bg-amber-500 text-white", 
    accent: "border-l-amber-500",
    bg: "bg-gradient-to-r from-amber-50 to-transparent dark:from-amber-950/20",
    icon: "bg-amber-100 text-amber-600 dark:bg-amber-900/40 dark:text-amber-400"
  },
  "C": { 
    badge: "bg-rose-500 text-white", 
    accent: "border-l-rose-500",
    bg: "bg-gradient-to-r from-rose-50 to-transparent dark:from-rose-950/20",
    icon: "bg-rose-100 text-rose-600 dark:bg-rose-900/40 dark:text-rose-400"
  },
  "P": { 
    badge: "bg-indigo-500 text-white", 
    accent: "border-l-indigo-500",
    bg: "bg-gradient-to-r from-indigo-50 to-transparent dark:from-indigo-950/20",
    icon: "bg-indigo-100 text-indigo-600 dark:bg-indigo-900/40 dark:text-indigo-400"
  },
};

const defaultColors = { 
  badge: "bg-slate-500 text-white", 
  accent: "border-l-slate-500",
  bg: "bg-gradient-to-r from-slate-50 to-transparent dark:from-slate-950/20",
  icon: "bg-slate-100 text-slate-600 dark:bg-slate-900/40 dark:text-slate-400"
};

const courseOrderK12 = ["metrics", "economic_buyer", "decision_criteria", "decision_process", "identify_pain", "champion"];
const courseOrderEnterprise = ["metrics", "economic_buyer", "decision_criteria", "decision_process", "paper_process", "identify_pain", "champion"];

const getLetterColors = (letter: string) => {
  return meddicColors[letter] || defaultColors;
};

const getCoursesArray = (track: TrackKey): Course[] => {
  const trackData = curriculum[track] as { courses?: Record<string, Course> };
  if (!trackData.courses) return [];
  const courseOrder = track === "enterprise" ? courseOrderEnterprise : courseOrderK12;
  return courseOrder.map(key => trackData.courses![key]).filter(Boolean);
};

const getAllLessons = (track: TrackKey): Lesson[] => {
  const courses = getCoursesArray(track);
  return courses.flatMap(course => course.lessons);
};

export default function LessonsPage() {
  const [selectedTrack, setSelectedTrack] = useState<TrackKey>("k12");
  const [selectedCourseIndex, setSelectedCourseIndex] = useState<number | null>(null);
  const [selectedLessonIndex, setSelectedLessonIndex] = useState<number | null>(null);
  const [, setLocation] = useLocation();
  const createMutation = useCreateRoleplay();
  const { data: myOrg } = useQuery<MyOrganization | null>({ queryKey: ["/api/my-organization"] });
  const { data: blueprint } = useQuery<Blueprint | null>({ 
    queryKey: ["/api/my-blueprint"],
    enabled: !!myOrg?.hasCustomContent,
  });
  
  // Custom content state
  const [customSection, setCustomSection] = useState<"overview" | "knowledge" | "discovery" | "personas">("overview");
  const [selectedPersonaIndex, setSelectedPersonaIndex] = useState<number | null>(null);
  const [knowledgeAnswers, setKnowledgeAnswers] = useState<Record<number, number>>({});
  const [knowledgeSubmitted, setKnowledgeSubmitted] = useState<Record<number, boolean>>({});
  
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isLoadingSpeech, setIsLoadingSpeech] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  
  // Video upload state
  const [isUploadingVideo, setIsUploadingVideo] = useState(false);
  const videoInputRef = useRef<HTMLInputElement>(null);
  const { toast } = useToast();
  
  // Fetch user roles to check if admin
  const { data: userRoles } = useQuery<UserRoles>({ queryKey: ["/api/my-roles"] });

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
      const response = await apiRequest('/api/tts', {
        method: 'POST',
        body: JSON.stringify({
          text: text.substring(0, 4000),
          voice: 'nova'
        }),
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
        toast({
          title: "Audio playback error",
          description: "Failed to play the audio.",
          variant: "destructive"
        });
      };
      
      setIsLoadingSpeech(false);
      setIsSpeaking(true);
      audio.play();
    } catch (error) {
      console.error('TTS error:', error);
      setIsLoadingSpeech(false);
      toast({
        title: "Voice unavailable",
        description: "Unable to generate voice. Please try again.",
        variant: "destructive"
      });
    }
  }, [isSpeaking, toast]);
  
  const courses = getCoursesArray(selectedTrack);
  const allLessons = getAllLessons(selectedTrack);
  
  const currentLessons = selectedCourseIndex !== null ? courses[selectedCourseIndex].lessons : [];
  const totalLessons = selectedCourseIndex !== null ? courses[selectedCourseIndex].lessons.length : 0;
  
  const selectedLesson = selectedLessonIndex !== null ? currentLessons[selectedLessonIndex] : null;
  const selectedCourse = selectedCourseIndex !== null ? courses[selectedCourseIndex] : null;
  
  // Determine if user is admin (for video upload)
  const isAdmin = userRoles?.isOrgAdmin ?? false;
  
  // Fetch video for the currently selected lesson
  const { data: lessonVideo, isLoading: isLoadingVideo } = useQuery<LessonVideo | null>({
    queryKey: ["/api/lesson-videos", selectedLesson?.id, selectedTrack],
    queryFn: async () => {
      if (!selectedLesson?.id) return null;
      try {
        const response = await fetch(`/api/lesson-videos/${encodeURIComponent(selectedLesson.id)}?track=${selectedTrack}`, {
          credentials: 'include'
        });
        if (response.status === 404) return null;
        if (!response.ok) throw new Error('Failed to fetch video');
        return response.json();
      } catch {
        return null;
      }
    },
    enabled: !!selectedLesson?.id,
  });
  
  // Video upload handler
  const handleVideoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !selectedLesson) return;
    
    setIsUploadingVideo(true);
    try {
      const formData = new FormData();
      formData.append('video', file);
      formData.append('lessonId', selectedLesson.id);
      formData.append('track', selectedTrack);
      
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
        description: "The lesson video has been uploaded successfully.",
      });
      
      // Invalidate the video query to refetch
      queryClient.invalidateQueries({ queryKey: ["/api/lesson-videos", selectedLesson.id, selectedTrack] });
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
  
  // Video delete handler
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
        description: "The lesson video has been removed.",
      });
      
      // Invalidate the video query
      queryClient.invalidateQueries({ queryKey: ["/api/lesson-videos", selectedLesson?.id, selectedTrack] });
    } catch (error) {
      toast({
        title: "Delete failed",
        description: error instanceof Error ? error.message : "Failed to delete video",
        variant: "destructive",
      });
    }
  };

  const handleNextLesson = () => {
    if (selectedLessonIndex !== null && selectedLessonIndex < currentLessons.length - 1) {
      setSelectedLessonIndex(selectedLessonIndex + 1);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handlePrevLesson = () => {
    if (selectedLessonIndex !== null && selectedLessonIndex > 0) {
      setSelectedLessonIndex(selectedLessonIndex - 1);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const stopSpeech = useCallback(() => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current = null;
    }
    setIsSpeaking(false);
  }, []);

  useEffect(() => {
    stopSpeech();
  }, [selectedLessonIndex, stopSpeech]);

  const handleBackToList = () => {
    stopSpeech();
    if (selectedLessonIndex !== null) {
      setSelectedLessonIndex(null);
    } else if (selectedCourseIndex !== null) {
      setSelectedCourseIndex(null);
      setSelectedLessonIndex(null);
    }
  };

  const getCurrentCourseKey = (): string | undefined => {
    if (selectedCourseIndex === null) return undefined;
    const courseOrder = selectedTrack === "enterprise" ? courseOrderEnterprise : courseOrderK12;
    return courseOrder[selectedCourseIndex];
  };

  const handleStartPractice = async (lesson: Lesson) => {
    const courseKey = getCurrentCourseKey();
    const persona = findBestPersona(lesson.letter, selectedTrack, lesson.id, courseKey);
    if (!persona) return;
    
    try {
      const newRoleplay = await createMutation.mutateAsync({
        title: `Practice: ${lesson.title}`,
        persona: persona.name,
        track: selectedTrack
      });
      setLocation(`/roleplay/${newRoleplay.id}`);
    } catch (e) {
      console.error(e);
    }
  };

  const renderCourseList = () => (
    <motion.div
      key="course-list"
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -20 }}
      className="space-y-6"
    >
      <div className="bg-muted/50 rounded-lg p-4 mb-6">
        <p className="text-sm text-muted-foreground">
          The {selectedTrack === "k12" ? "K-12" : "Enterprise"} track contains {courses.length} comprehensive courses with {allLessons.length} total lessons. 
          Select a course to begin.
        </p>
      </div>
      <div className="grid gap-4">
        {courses.map((course, index) => {
          const letter = course.lessons[0]?.letter || "M";
          const colors = getLetterColors(letter);
          const courseOrder = selectedTrack === "enterprise" ? courseOrderEnterprise : courseOrderK12;
          return (
            <div
              key={courseOrder[index]}
              className={`hover-elevate transition-all rounded-xl border-l-4 ${colors.accent} ${colors.bg} bg-card border border-border/50 overflow-hidden`}
              data-testid={`card-course-${index}`}
            >
              <div className="p-6 cursor-pointer" onClick={() => setSelectedCourseIndex(index)}>
                <div className="flex items-center justify-between gap-8">
                  <div className="flex items-center gap-4">
                    <div className={`w-12 h-12 rounded-xl ${colors.icon} flex items-center justify-center`}>
                      <span className="text-xl font-bold">{letter}</span>
                    </div>
                    <div>
                      <h3 className="text-lg font-semibold heading-display">{course.name}</h3>
                      <p className="text-sm text-muted-foreground">
                        {course.lessons.length} lessons
                      </p>
                    </div>
                  </div>
                  <ChevronRight className="w-6 h-6 text-[#4900E7]" data-testid={`arrow-course-${index}`} />
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </motion.div>
  );

  const renderCourseLessons = () => {
    if (!selectedCourse) return null;
    const letter = selectedCourse.lessons[0]?.letter || "M";
    
    return (
      <motion.div
        key="course-lessons"
        initial={{ opacity: 0, x: 20 }}
        animate={{ opacity: 1, x: 0 }}
        exit={{ opacity: 0, x: -20 }}
        className="space-y-6"
      >
        <Button 
          variant="ghost" 
          onClick={() => {
            setSelectedCourseIndex(null);
            setSelectedLessonIndex(null);
          }}
          className="gap-2"
          data-testid="button-back-to-courses"
        >
          <ChevronLeft className="w-4 h-4" />
          Back to Courses
        </Button>

        <div className="flex items-center gap-4 flex-wrap">
          <div className={`w-14 h-14 rounded-xl ${getLetterColors(letter).icon} flex items-center justify-center`}>
            <span className="text-2xl font-bold">{letter}</span>
          </div>
          <div>
            <h2 className="text-2xl md:text-3xl heading-display">{selectedCourse.name}</h2>
            <p className="text-muted-foreground">{selectedCourse.description}</p>
          </div>
        </div>

        <div className="grid gap-4">
          {selectedCourse.lessons.map((lesson, index) => {
            const lessonColors = getLetterColors(letter);
            return (
              <div
                key={lesson.id}
                className={`cursor-pointer hover-elevate transition-all rounded-xl border-l-4 ${lessonColors.accent} bg-card border border-border/50 overflow-hidden`}
                onClick={() => setSelectedLessonIndex(index)}
                data-testid={`card-lesson-${index}`}
              >
                <div className="p-5">
                  <div className="flex items-center justify-between gap-4">
                    <div className="flex items-center gap-4">
                      <div className={`w-10 h-10 rounded-xl ${lessonColors.icon} flex items-center justify-center text-lg font-semibold`}>
                        {index + 1}
                      </div>
                      <div>
                        <h3 className="text-lg font-semibold heading-display">{lesson.title}</h3>
                        <p className="text-sm text-muted-foreground">
                          Lesson {index + 1} of {selectedCourse.lessons.length}
                        </p>
                      </div>
                    </div>
                    <ChevronRight className="w-5 h-5 text-muted-foreground" />
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </motion.div>
    );
  };

  const renderLessonDetail = () => {
    if (!selectedLesson) return null;
    
    return (
      <motion.div
        key="lesson-detail"
        initial={{ opacity: 0, x: 20 }}
        animate={{ opacity: 1, x: 0 }}
        exit={{ opacity: 0, x: -20 }}
        className="space-y-6"
      >
        <Button 
          variant="ghost" 
          onClick={handleBackToList}
          className="gap-2"
          data-testid="button-back-to-lessons"
        >
          <ChevronLeft className="w-4 h-4" />
          Back to Course
        </Button>

        <div className="flex items-center gap-4 flex-wrap">
          <div className={`w-14 h-14 rounded-xl ${getLetterColors(selectedLesson.letter).icon} flex items-center justify-center`}>
            <span className="text-2xl font-bold">{selectedLesson.letter}</span>
          </div>
          <div>
            <h2 className="text-2xl md:text-3xl heading-display">{selectedLesson.title}</h2>
            <p className="text-muted-foreground">
              Lesson {(selectedLessonIndex ?? 0) + 1} of {totalLessons}
              {selectedCourse && ` - ${selectedCourse.name}`}
            </p>
          </div>
        </div>

        {/* Video Card - Shows first if video exists, or admin upload UI */}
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
                  <p className="mt-2 text-sm text-muted-foreground">
                    {lessonVideo.fileName}
                  </p>
                </div>
              ) : isAdmin ? (
                <div className="border-2 border-dashed border-muted-foreground/25 rounded-lg p-8 text-center">
                  <Video className="w-12 h-12 mx-auto mb-4 text-muted-foreground/50" />
                  <p className="text-muted-foreground mb-4">
                    No video uploaded for this lesson yet.
                  </p>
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
                    {isUploadingVideo ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Upload className="w-4 h-4" />
                    )}
                    {isUploadingVideo ? "Uploading..." : "Upload Video"}
                  </Button>
                  <p className="text-xs text-muted-foreground mt-2">
                    Supported formats: MP4, WebM, MOV (max 500MB)
                  </p>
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
              <CardTitle>Theory</CardTitle>
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={() => handleListenToTheory(selectedLesson.theory)}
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
          </CardHeader>
          <CardContent>
            <div className="prose prose-slate dark:prose-invert max-w-none">
              {selectedLesson.theory.split('\n\n').map((paragraph, i) => (
                <p key={i} className="text-foreground leading-relaxed mb-4">
                  {paragraph}
                </p>
              ))}
            </div>
          </CardContent>
        </Card>

        {(() => {
          const questions = (reviewQuestionsData as Record<string, ReviewQuestion[]>)[selectedLesson.id];
          if (!questions || questions.length === 0) return null;
          const letterToMeddic: Record<string, string> = {
            'M': 'M',
            'E': 'E',
            'D (Criteria)': 'D1',
            'D (Process)': 'D2',
            'P': 'P',
            'I': 'I',
            'C': 'C'
          };
          const meddicLetter = letterToMeddic[selectedLesson.letter] || 'M';
          return <ReviewQuestions questions={questions} lessonId={selectedLesson.id} meddicLetter={meddicLetter} />;
        })()}

        <Card>
          <CardHeader className="flex flex-row items-center gap-3">
            <div className="p-2 rounded-lg bg-green-100 dark:bg-green-900/30">
              <HelpCircle className="w-5 h-5 text-green-600 dark:text-green-400" />
            </div>
            <CardTitle>Discovery Questions</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-muted-foreground mb-4">
              Practice asking these questions to uncover key information:
            </p>
            <div className="space-y-4">
              {selectedLesson.discovery_questions.map((question, i) => (
                <div key={i} className="flex gap-3 p-4 bg-muted/50 rounded-lg">
                  <div className="flex-shrink-0 w-6 h-6 rounded-full bg-primary/20 flex items-center justify-center text-sm font-medium text-primary">
                    {i + 1}
                  </div>
                  <p className="text-foreground">{question}</p>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center gap-3">
            <div className="p-2 rounded-lg bg-orange-100 dark:bg-orange-900/30">
              <ClipboardList className="w-5 h-5 text-orange-600 dark:text-orange-400" />
            </div>
            <CardTitle>Real-world Scenario</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-muted-foreground mb-4">
              Apply what you've learned to this scenario:
            </p>
            <div className="p-4 bg-muted/50 rounded-lg border-l-4 border-l-primary">
              <p className="text-foreground italic">{selectedLesson.final_exam}</p>
            </div>
          </CardContent>
        </Card>

        {(() => {
          const courseKey = getCurrentCourseKey();
          const persona = findBestPersona(selectedLesson.letter, selectedTrack, selectedLesson.id, courseKey);
          if (!persona) return null;
          return (
            <Card className="border-primary/20 bg-primary/5">
              <CardHeader className="flex flex-row items-center gap-3">
                <div className="p-2 rounded-lg bg-primary/20">
                  <MessageSquare className="w-5 h-5 text-primary" />
                </div>
                <CardTitle>Practice with AI</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <p className="text-muted-foreground">
                  Ready to apply what you've learned? Practice this {selectedLesson.letter} concept with an AI roleplay partner.
                </p>
                <div className="flex items-center gap-4 p-4 bg-background rounded-lg">
                  <div className="w-10 h-10 rounded-full bg-muted overflow-hidden flex items-center justify-center">
                    {(persona as any).avatar ? (
                      <img src={(persona as any).avatar} alt={persona.name} className="w-full h-full object-cover" />
                    ) : (
                      <User className="w-6 h-6 text-muted-foreground" />
                    )}
                  </div>
                  <div className="flex-1">
                    <p className="font-medium">{persona.name}</p>
                    <p className="text-sm text-muted-foreground">{persona.title}</p>
                  </div>
                  <Badge variant="secondary" className="text-xs">
                    {persona.meddic_focus.map(f => f.charAt(0).toUpperCase()).join(", ")}
                  </Badge>
                </div>
                <Button 
                  onClick={() => handleStartPractice(selectedLesson)}
                  disabled={createMutation.isPending}
                  className="w-full gap-2"
                  data-testid="button-start-practice"
                >
                  <MessageSquare className="w-4 h-4" />
                  {createMutation.isPending ? "Starting..." : "Start Practice Session"}
                </Button>
              </CardContent>
            </Card>
          );
        })()}

        <div className="flex items-center justify-between gap-4 pt-4 border-t">
          <Button
            variant="outline"
            onClick={handlePrevLesson}
            disabled={selectedLessonIndex === 0}
            className="gap-2"
            data-testid="button-prev-lesson"
          >
            <ChevronLeft className="w-4 h-4" />
            Previous Lesson
          </Button>
          <div className="flex items-center gap-2">
            {currentLessons.map((_, i) => (
              <button
                key={i}
                onClick={() => setSelectedLessonIndex(i)}
                className={`w-2.5 h-2.5 rounded-full transition-colors ${
                  i === selectedLessonIndex 
                    ? "bg-primary" 
                    : "bg-border hover:bg-muted-foreground/50"
                }`}
                data-testid={`dot-lesson-${i}`}
              />
            ))}
          </div>
          <Button
            variant="outline"
            onClick={handleNextLesson}
            disabled={selectedLessonIndex === currentLessons.length - 1}
            className="gap-2"
            data-testid="button-next-lesson"
          >
            Next Lesson
            <ChevronRight className="w-4 h-4" />
          </Button>
        </div>
      </motion.div>
    );
  };

  const handleStartCustomPractice = async (persona: BlueprintBuyerPersona) => {
    try {
      const newRoleplay = await createMutation.mutateAsync({
        title: `Practice: ${persona.title}`,
        persona: persona.title,
        track: (blueprint?.track as TrackKey) || "enterprise"
      });
      setLocation(`/roleplay/${newRoleplay.id}`);
    } catch (e) {
      console.error(e);
    }
  };

  // Fetch video for custom content (using 'custom' as lessonId)
  const { data: customVideo } = useQuery<LessonVideo | null>({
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
    enabled: !!myOrg?.hasCustomContent,
  });
  
  // Custom video upload handler
  const handleCustomVideoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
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
  
  // Custom video delete handler
  const handleCustomVideoDelete = async () => {
    if (!customVideo) return;
    
    try {
      const response = await fetch(`/api/lesson-videos/${customVideo.id}`, {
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

  const renderCustomContent = () => {
    const extractedData = blueprint?.extractedData;
    if (!extractedData) {
      return (
        <div className="text-center py-12">
          <p className="text-muted-foreground">Loading custom training content...</p>
        </div>
      );
    }

    const knowledgeChecks = extractedData.knowledgeCheck || [];
    const discoveryQuestions = extractedData.discoveryQuestions || [];
    const buyerPersonas = extractedData.buyerPersonas || [];

    return (
      <motion.div
        key="custom-content"
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: -20 }}
        className="space-y-6"
      >
        {/* Video Card for Custom Content - Shows first */}
        {(customVideo || isAdmin) && (
          <Card>
            <CardHeader className="flex flex-row items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="p-2 rounded-lg bg-violet-100 dark:bg-violet-900/30">
                  <Video className="w-5 h-5 text-violet-600 dark:text-violet-400" />
                </div>
                <CardTitle>Video</CardTitle>
              </div>
              {isAdmin && customVideo && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleCustomVideoDelete}
                  className="gap-2 text-destructive hover:text-destructive"
                  data-testid="button-delete-custom-video"
                >
                  <Trash2 className="w-4 h-4" />
                  Remove
                </Button>
              )}
            </CardHeader>
            <CardContent>
              {customVideo ? (
                <div className="relative w-full">
                  <video
                    className="w-full rounded-lg"
                    controls
                    preload="metadata"
                    data-testid="video-custom"
                  >
                    <source
                      src={`/api/lesson-videos/${customVideo.id}/stream`}
                      type={customVideo.mimeType || 'video/mp4'}
                    />
                    Your browser does not support the video tag.
                  </video>
                  <p className="mt-2 text-sm text-muted-foreground">
                    {customVideo.fileName}
                  </p>
                </div>
              ) : isAdmin ? (
                <div className="border-2 border-dashed border-muted-foreground/25 rounded-lg p-8 text-center">
                  <Video className="w-12 h-12 mx-auto mb-4 text-muted-foreground/50" />
                  <p className="text-muted-foreground mb-4">
                    No training video uploaded yet.
                  </p>
                  <input
                    type="file"
                    ref={videoInputRef}
                    accept="video/*"
                    onChange={handleCustomVideoUpload}
                    className="hidden"
                    data-testid="input-custom-video-upload"
                  />
                  <Button
                    variant="outline"
                    onClick={() => videoInputRef.current?.click()}
                    disabled={isUploadingVideo}
                    className="gap-2"
                    data-testid="button-upload-custom-video"
                  >
                    {isUploadingVideo ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Upload className="w-4 h-4" />
                    )}
                    {isUploadingVideo ? "Uploading..." : "Upload Video"}
                  </Button>
                  <p className="text-xs text-muted-foreground mt-2">
                    Supported formats: MP4, WebM, MOV (max 500MB)
                  </p>
                </div>
              ) : null}
            </CardContent>
          </Card>
        )}

        {/* Section Navigation */}
        <div className="flex flex-wrap gap-2">
          <Button
            variant={customSection === "overview" ? "default" : "outline"}
            onClick={() => setCustomSection("overview")}
            className="gap-2"
            data-testid="btn-section-overview"
          >
            <BookOpen className="w-4 h-4" />
            Theory
          </Button>
          <Button
            variant={customSection === "knowledge" ? "default" : "outline"}
            onClick={() => setCustomSection("knowledge")}
            className="gap-2"
            data-testid="btn-section-knowledge"
          >
            <ClipboardList className="w-4 h-4" />
            Knowledge Check ({knowledgeChecks.length})
          </Button>
          <Button
            variant={customSection === "discovery" ? "default" : "outline"}
            onClick={() => setCustomSection("discovery")}
            className="gap-2"
            data-testid="btn-section-discovery"
          >
            <HelpCircle className="w-4 h-4" />
            Discovery Questions ({discoveryQuestions.length})
          </Button>
          <Button
            variant={customSection === "personas" ? "default" : "outline"}
            onClick={() => setCustomSection("personas")}
            className="gap-2"
            data-testid="btn-section-personas"
          >
            <Users className="w-4 h-4" />
            Scenarios ({buyerPersonas.length})
          </Button>
        </div>

        {/* Theory Section */}
        {customSection === "overview" && (
          <Card>
            <CardHeader className="flex flex-row items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="p-2 rounded-lg bg-primary/10">
                  <BookOpen className="w-5 h-5 text-primary" />
                </div>
                <CardTitle>Sales Methodology Overview</CardTitle>
              </div>
              {extractedData.executiveSummary && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => handleListenToTheory(extractedData.executiveSummary!)}
                  className="gap-2"
                  data-testid="button-listen-custom-theory"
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
                {extractedData.executiveSummary ? (
                  extractedData.executiveSummary.split('\n\n').map((paragraph, i) => (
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
        )}

        {/* Knowledge Check Section */}
        {customSection === "knowledge" && (
          <div className="space-y-6">
            {knowledgeChecks.length === 0 ? (
              <Card>
                <CardContent className="py-8 text-center">
                  <p className="text-muted-foreground">No knowledge check questions available.</p>
                </CardContent>
              </Card>
            ) : (
              knowledgeChecks.map((kc, index) => {
                const isSubmitted = knowledgeSubmitted[index];
                const selectedAnswer = knowledgeAnswers[index];
                const isCorrect = selectedAnswer === kc.correctIndex;

                return (
                  <Card key={index}>
                    <CardHeader>
                      <CardTitle className="text-lg">Question {index + 1}</CardTitle>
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
                                ? optIndex === kc.correctIndex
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
                            />
                            <Label 
                              htmlFor={`q${index}-opt${optIndex}`}
                              className="flex-1 cursor-pointer"
                            >
                              {option}
                            </Label>
                            {isSubmitted && optIndex === kc.correctIndex && (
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
                          data-testid={`btn-submit-answer-${index}`}
                        >
                          Check Answer
                        </Button>
                      )}

                      {isSubmitted && (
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
              })
            )}
          </div>
        )}

        {/* Discovery Questions Section */}
        {customSection === "discovery" && (
          <Card>
            <CardHeader className="flex flex-row items-center gap-3">
              <div className="p-2 rounded-lg bg-green-100 dark:bg-green-900/30">
                <HelpCircle className="w-5 h-5 text-green-600 dark:text-green-400" />
              </div>
              <CardTitle>High-Value Discovery Questions</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-muted-foreground mb-4">
                Practice asking these questions to uncover key information:
              </p>
              {discoveryQuestions.length === 0 ? (
                <p className="text-muted-foreground italic">No discovery questions available.</p>
              ) : (
                <div className="space-y-4">
                  {discoveryQuestions.map((dq, i) => {
                    const isObject = typeof dq !== 'string';
                    const question = isObject ? (dq as BlueprintDiscoveryQuestion).question : dq;
                    const purpose = isObject ? (dq as BlueprintDiscoveryQuestion).purpose : undefined;
                    const timing = isObject ? (dq as BlueprintDiscoveryQuestion).timing : undefined;

                    return (
                      <div key={i} className="p-4 bg-muted/50 rounded-lg space-y-2">
                        <div className="flex gap-3">
                          <div className="flex-shrink-0 w-6 h-6 rounded-full bg-primary/20 flex items-center justify-center text-sm font-medium text-primary">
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
        )}

        {/* Buyer Personas / Scenarios Section */}
        {customSection === "personas" && (
          <div className="space-y-6">
            {buyerPersonas.length === 0 ? (
              <Card>
                <CardContent className="py-8 text-center">
                  <p className="text-muted-foreground">No buyer personas available.</p>
                </CardContent>
              </Card>
            ) : selectedPersonaIndex !== null ? (
              // Persona Detail View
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
                            Ready to apply what you've learned? Practice selling to {persona.title} with an AI roleplay partner.
                          </p>
                          <Button 
                            onClick={() => handleStartCustomPractice(persona)}
                            disabled={createMutation.isPending}
                            className="w-full gap-2"
                            data-testid="button-start-custom-practice"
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
              // Persona List View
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
          </div>
        )}
      </motion.div>
    );
  };

  const renderContent = () => {
    // When organization has custom content, show blueprint-based lessons
    if (myOrg?.hasCustomContent) {
      return renderCustomContent();
    }

    // When organization has custom track but no blueprint uploaded yet
    if (myOrg?.defaultTrack === "custom" && !myOrg?.hasCustomContent) {
      return (
        <motion.div
          key="awaiting-content"
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -20 }}
          className="space-y-6"
        >
          <Card className="border-dashed">
            <CardContent className="p-12 text-center space-y-4">
              <div className="mx-auto w-16 h-16 rounded-full bg-muted flex items-center justify-center">
                <BookOpen className="w-8 h-8 text-muted-foreground" />
              </div>
              <h3 className="text-xl font-semibold">Custom Training Content</h3>
              <p className="text-muted-foreground max-w-md mx-auto">
                Your organization uses a custom sales methodology. Your admin will upload the training content shortly.
              </p>
              <p className="text-sm text-muted-foreground">
                Please check back soon or contact your administrator for more information.
              </p>
            </CardContent>
          </Card>
        </motion.div>
      );
    }

    if (selectedLesson) {
      return renderLessonDetail();
    }
    
    if (selectedCourseIndex !== null) {
      return renderCourseLessons();
    }
    
    return renderCourseList();
  };

  return (
    <Layout>
      <div className="pt-20 px-6 pb-8 md:p-12 lg:p-16 space-y-8 max-w-5xl mx-auto">
        <div className="space-y-4">
          <h1 className="text-4xl md:text-5xl font-semibold tracking-tight">
            {myOrg?.hasCustomContent || myOrg?.defaultTrack === "custom"
              ? "Training Curriculum"
              : `${selectedTrack === "k12" ? "MEDDIC" : "MEDDPIC"} Curriculum`}
          </h1>
          <p className="text-lg text-muted-foreground max-w-2xl leading-relaxed">
            {myOrg?.hasCustomContent 
              ? `Master your organization's sales methodology with our comprehensive training curriculum.`
              : myOrg?.defaultTrack === "custom"
                ? "Your organization's custom training content is being prepared."
                : `Master the ${selectedTrack === "k12" ? "MEDDIC" : "MEDDPIC"} framework with our comprehensive ${allLessons.length}-lesson curriculum designed for ${selectedTrack === "k12" ? "K-12 EdTech" : "Enterprise B2B"} sales.`}
          </p>
        </div>

        {/* Track selector - hidden when organization has custom content or custom track */}
        {!myOrg?.hasCustomContent && myOrg?.defaultTrack !== "custom" && (
          <Tabs value={selectedTrack} onValueChange={(v) => {
            setSelectedTrack(v as TrackKey);
            setSelectedLessonIndex(null);
            setSelectedCourseIndex(null);
          }}>
            <TabsList className="grid w-full max-w-md grid-cols-2">
              <TabsTrigger value="k12" className="gap-2" data-testid="tab-k12">
                <GraduationCap className="w-4 h-4" />
                K-12 Track
              </TabsTrigger>
              <TabsTrigger value="enterprise" className="gap-2" data-testid="tab-enterprise">
                <Building2 className="w-4 h-4" />
                Enterprise Track
              </TabsTrigger>
            </TabsList>

            <TabsContent value="k12" className="mt-6">
              <p className="text-muted-foreground mb-6">{curriculum.k12.description}</p>
            </TabsContent>
            <TabsContent value="enterprise" className="mt-6">
              <p className="text-muted-foreground mb-6">{curriculum.enterprise.description}</p>
            </TabsContent>
          </Tabs>
        )}

        <AnimatePresence mode="wait">
          {renderContent()}
        </AnimatePresence>
      </div>
    </Layout>
  );
}
