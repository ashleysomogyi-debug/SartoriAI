import { useState, useRef, useCallback, useEffect } from "react";
import { useLocation } from "wouter";
import Layout from "@/components/layout";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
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
  Loader2
} from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import curriculum from "@shared/curriculum.json";
import personas from "@shared/personas.json";
import reviewQuestionsData from "@shared/review-questions.json";
import { useCreateRoleplay } from "@/hooks/use-roleplays";
import ReviewQuestions, { type ReviewQuestion } from "@/components/review-questions";
import { useQuery } from "@tanstack/react-query";

interface MyOrganization {
  id: number;
  name: string;
  slug: string | null;
  logoUrl: string | null;
  brandColor: string | null;
  defaultTrack: string | null;
  hasCustomContent?: boolean;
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
  
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isLoadingSpeech, setIsLoadingSpeech] = useState(false);
  const speechSynthRef = useRef<SpeechSynthesisUtterance | null>(null);

  const handleListenToTheory = useCallback((text: string) => {
    if (!('speechSynthesis' in window)) {
      alert('Sorry, your browser does not support text-to-speech.');
      return;
    }

    if (isSpeaking) {
      window.speechSynthesis.cancel();
      setIsSpeaking(false);
      return;
    }

    setIsLoadingSpeech(true);
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.rate = 0.92;
    utterance.pitch = 1.0;
    
    const voices = window.speechSynthesis.getVoices();
    const englishVoices = voices.filter(v => v.lang.startsWith('en'));
    
    // Priority order for natural-sounding voices:
    // 1. Microsoft Neural voices (Natural, Neural, Online)
    // 2. Samantha (high-quality macOS voice)
    // 3. Google UK voices (more natural than US)
    // 4. Any premium/enhanced voice
    // 5. Fallback to any English voice
    const preferredVoice = 
      englishVoices.find(v => v.name.includes('Natural') || v.name.includes('Neural')) ||
      englishVoices.find(v => v.name.includes('Samantha')) ||
      englishVoices.find(v => v.name.includes('Jenny') || v.name.includes('Aria')) ||
      englishVoices.find(v => v.name.includes('Google UK')) ||
      englishVoices.find(v => v.name.includes('Premium') || v.name.includes('Enhanced')) ||
      englishVoices.find(v => v.name.includes('Google')) ||
      englishVoices[0];
    
    if (preferredVoice) {
      utterance.voice = preferredVoice;
    }

    utterance.onstart = () => {
      setIsLoadingSpeech(false);
      setIsSpeaking(true);
    };
    utterance.onend = () => {
      setIsSpeaking(false);
    };
    utterance.onerror = () => {
      setIsSpeaking(false);
      setIsLoadingSpeech(false);
    };

    speechSynthRef.current = utterance;
    window.speechSynthesis.speak(utterance);
  }, [isSpeaking]);
  
  const courses = getCoursesArray(selectedTrack);
  const allLessons = getAllLessons(selectedTrack);
  
  const currentLessons = selectedCourseIndex !== null ? courses[selectedCourseIndex].lessons : [];
  const totalLessons = selectedCourseIndex !== null ? courses[selectedCourseIndex].lessons.length : 0;
  
  const selectedLesson = selectedLessonIndex !== null ? currentLessons[selectedLessonIndex] : null;
  const selectedCourse = selectedCourseIndex !== null ? courses[selectedCourseIndex] : null;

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
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      setIsSpeaking(false);
    }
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
                  <div className="p-2 rounded-full bg-muted">
                    <User className="w-6 h-6 text-muted-foreground" />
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

  const renderContent = () => {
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
            {myOrg?.hasCustomContent 
              ? "Training Curriculum"
              : `${selectedTrack === "k12" ? "MEDDIC" : "MEDDPIC"} Curriculum`}
          </h1>
          <p className="text-lg text-muted-foreground max-w-2xl leading-relaxed">
            {myOrg?.hasCustomContent 
              ? `Master your organization's sales methodology with our comprehensive ${allLessons.length}-lesson curriculum.`
              : `Master the ${selectedTrack === "k12" ? "MEDDIC" : "MEDDPIC"} framework with our comprehensive ${allLessons.length}-lesson curriculum designed for ${selectedTrack === "k12" ? "K-12 EdTech" : "Enterprise B2B"} sales.`}
          </p>
        </div>

        {/* Track selector - hidden when organization has custom content */}
        {!myOrg?.hasCustomContent && (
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
