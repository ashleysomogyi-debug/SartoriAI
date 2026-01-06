import { useState } from "react";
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
  User
} from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import curriculum from "@shared/curriculum.json";
import personas from "@shared/personas.json";
import reviewQuestionsData from "@shared/review-questions.json";
import { useCreateRoleplay } from "@/hooks/use-roleplays";
import ReviewQuestions, { type ReviewQuestion } from "@/components/review-questions";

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

const meddicColors: Record<string, string> = {
  "M": "bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400",
  "E": "bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400",
  "D": "bg-purple-100 text-purple-700 dark:bg-purple-900/30 dark:text-purple-400",
  "I": "bg-orange-100 text-orange-700 dark:bg-orange-900/30 dark:text-orange-400",
  "C": "bg-pink-100 text-pink-700 dark:bg-pink-900/30 dark:text-pink-400",
};

const courseOrder = ["metrics", "economic_buyer", "decision_criteria", "decision_process", "identify_pain", "champion"];

const getLetterColor = (letter: string) => {
  return meddicColors[letter] || "bg-slate-100 text-slate-700 dark:bg-slate-900/30 dark:text-slate-400";
};

const getEnterpriseCoursesArray = (): Course[] => {
  const enterpriseData = curriculum.enterprise as { courses?: Record<string, Course> };
  if (!enterpriseData.courses) return [];
  return courseOrder.map(key => enterpriseData.courses![key]).filter(Boolean);
};

const getEnterpriseLessons = (): Lesson[] => {
  const courses = getEnterpriseCoursesArray();
  return courses.flatMap(course => course.lessons);
};

export default function LessonsPage() {
  const [selectedTrack, setSelectedTrack] = useState<TrackKey>("k12");
  const [selectedCourseIndex, setSelectedCourseIndex] = useState<number | null>(null);
  const [selectedLessonIndex, setSelectedLessonIndex] = useState<number | null>(null);
  const [, setLocation] = useLocation();
  const createMutation = useCreateRoleplay();
  
  const isK12 = selectedTrack === "k12";
  const k12Lessons = curriculum.k12.lessons as Lesson[];
  const enterpriseCourses = getEnterpriseCoursesArray();
  const enterpriseLessons = getEnterpriseLessons();
  
  const currentLessons = isK12 ? k12Lessons : (
    selectedCourseIndex !== null ? enterpriseCourses[selectedCourseIndex].lessons : []
  );
  const totalLessons = isK12 ? k12Lessons.length : (
    selectedCourseIndex !== null ? enterpriseCourses[selectedCourseIndex].lessons.length : 0
  );
  
  const selectedLesson = selectedLessonIndex !== null ? currentLessons[selectedLessonIndex] : null;
  const selectedCourse = selectedCourseIndex !== null ? enterpriseCourses[selectedCourseIndex] : null;

  const handleNextLesson = () => {
    if (selectedLessonIndex !== null && selectedLessonIndex < currentLessons.length - 1) {
      setSelectedLessonIndex(selectedLessonIndex + 1);
    }
  };

  const handlePrevLesson = () => {
    if (selectedLessonIndex !== null && selectedLessonIndex > 0) {
      setSelectedLessonIndex(selectedLessonIndex - 1);
    }
  };

  const handleBackToList = () => {
    if (!isK12 && selectedLessonIndex !== null) {
      setSelectedLessonIndex(null);
    } else if (!isK12 && selectedCourseIndex !== null) {
      setSelectedCourseIndex(null);
      setSelectedLessonIndex(null);
    } else {
      setSelectedLessonIndex(null);
    }
  };

  const getCurrentCourseKey = (): string | undefined => {
    if (isK12 || selectedCourseIndex === null) return undefined;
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

  const renderK12LessonList = () => (
    <motion.div
      key="k12-lesson-list"
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -20 }}
      className="grid gap-4"
    >
      {k12Lessons.map((lesson, index) => (
        <Card 
          key={lesson.id}
          className="cursor-pointer hover-elevate transition-all"
          onClick={() => setSelectedLessonIndex(index)}
          data-testid={`card-lesson-${index}`}
        >
          <CardContent className="p-6">
            <div className="flex items-center justify-between gap-4">
              <div className="flex items-center gap-4">
                <Badge className={`${getLetterColor(lesson.letter)} text-lg font-bold px-3 py-1`}>
                  {lesson.letter}
                </Badge>
                <div>
                  <h3 className="text-lg font-semibold">{lesson.title}</h3>
                  <p className="text-sm text-muted-foreground">
                    Lesson {index + 1} of {k12Lessons.length}
                  </p>
                </div>
              </div>
              <ChevronRight className="w-5 h-5 text-muted-foreground" />
            </div>
          </CardContent>
        </Card>
      ))}
    </motion.div>
  );

  const renderEnterpriseCourseList = () => (
    <motion.div
      key="enterprise-course-list"
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -20 }}
      className="space-y-6"
    >
      <div className="bg-muted/50 rounded-lg p-4 mb-6">
        <p className="text-sm text-muted-foreground">
          The Enterprise track contains 6 comprehensive courses with {enterpriseLessons.length} total lessons. 
          Select a course to begin.
        </p>
      </div>
      <div className="grid gap-4">
        {enterpriseCourses.map((course, index) => {
          const letter = course.lessons[0]?.letter || "M";
          return (
            <Card 
              key={courseOrder[index]}
              className="cursor-pointer hover-elevate transition-all"
              onClick={() => setSelectedCourseIndex(index)}
              data-testid={`card-course-${index}`}
            >
              <CardContent className="p-6">
                <div className="flex items-center justify-between gap-4">
                  <div className="flex items-center gap-4">
                    <Badge className={`${getLetterColor(letter)} text-lg font-bold px-3 py-1`}>
                      {letter}
                    </Badge>
                    <div>
                      <h3 className="text-lg font-semibold">{course.name}</h3>
                      <p className="text-sm text-muted-foreground">
                        {course.lessons.length} lessons - {course.description}
                      </p>
                    </div>
                  </div>
                  <ChevronRight className="w-5 h-5 text-muted-foreground" />
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>
    </motion.div>
  );

  const renderEnterpriseCourseLessons = () => {
    if (!selectedCourse) return null;
    const letter = selectedCourse.lessons[0]?.letter || "M";
    
    return (
      <motion.div
        key="enterprise-course-lessons"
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
          <Badge className={`${getLetterColor(letter)} text-xl font-bold px-4 py-2`}>
            {letter}
          </Badge>
          <div>
            <h2 className="text-2xl md:text-3xl font-semibold">{selectedCourse.name}</h2>
            <p className="text-muted-foreground">{selectedCourse.description}</p>
          </div>
        </div>

        <div className="grid gap-4">
          {selectedCourse.lessons.map((lesson, index) => (
            <Card 
              key={lesson.id}
              className="cursor-pointer hover-elevate transition-all"
              onClick={() => setSelectedLessonIndex(index)}
              data-testid={`card-lesson-${index}`}
            >
              <CardContent className="p-6">
                <div className="flex items-center justify-between gap-4">
                  <div className="flex items-center gap-4">
                    <div className="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center text-lg font-semibold text-primary">
                      {index + 1}
                    </div>
                    <div>
                      <h3 className="text-lg font-semibold">{lesson.title}</h3>
                      <p className="text-sm text-muted-foreground">
                        Lesson {index + 1} of {selectedCourse.lessons.length}
                      </p>
                    </div>
                  </div>
                  <ChevronRight className="w-5 h-5 text-muted-foreground" />
                </div>
              </CardContent>
            </Card>
          ))}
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
          {isK12 ? "Back to Lessons" : "Back to Course"}
        </Button>

        <div className="flex items-center gap-4 flex-wrap">
          <Badge className={`${getLetterColor(selectedLesson.letter)} text-xl font-bold px-4 py-2`}>
            {selectedLesson.letter}
          </Badge>
          <div>
            <h2 className="text-2xl md:text-3xl font-semibold">{selectedLesson.title}</h2>
            <p className="text-muted-foreground">
              Lesson {(selectedLessonIndex ?? 0) + 1} of {totalLessons}
              {!isK12 && selectedCourse && ` - ${selectedCourse.name}`}
            </p>
          </div>
        </div>

        <Card>
          <CardHeader className="flex flex-row items-center gap-3">
            <div className="p-2 rounded-lg bg-primary/10">
              <BookOpen className="w-5 h-5 text-primary" />
            </div>
            <CardTitle>Theory</CardTitle>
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
          return <ReviewQuestions questions={questions} />;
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
            <CardTitle>Final Exam</CardTitle>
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
    
    if (isK12) {
      return renderK12LessonList();
    }
    
    if (selectedCourseIndex !== null) {
      return renderEnterpriseCourseLessons();
    }
    
    return renderEnterpriseCourseList();
  };

  return (
    <Layout>
      <div className="pt-20 px-6 pb-8 md:p-12 lg:p-16 space-y-8 max-w-5xl mx-auto">
        <div className="space-y-4">
          <h1 className="text-4xl md:text-5xl font-semibold tracking-tight">
            MEDDIC Curriculum
          </h1>
          <p className="text-lg text-muted-foreground max-w-2xl leading-relaxed">
            {isK12 
              ? "Master the MEDDIC framework with our comprehensive 6-lesson curriculum designed for K-12 EdTech sales."
              : "Master the MEDDIC framework with our comprehensive 36-lesson curriculum designed for Enterprise B2B sales."
            }
          </p>
        </div>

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

        <AnimatePresence mode="wait">
          {renderContent()}
        </AnimatePresence>
      </div>
    </Layout>
  );
}
