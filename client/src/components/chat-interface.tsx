import { useState, useRef, useEffect, useCallback } from "react";
import { Send, Bot, User, Loader2, Sparkles, Trophy, Lightbulb, Check, Lock, Flag, Mic, MicOff, Play, Target, AlertTriangle, X, Zap } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { motion, AnimatePresence } from "framer-motion";
import { type ChatMessage } from "@shared/schema";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Radar, RadarChart, PolarGrid, PolarAngleAxis, PolarRadiusAxis, ResponsiveContainer } from "recharts";
import { useToast } from "@/hooks/use-toast";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

interface Stressors2026 {
  headline: string;
  context: string;
  urgent_concerns: string[];
  hidden_opportunity: string;
  conversation_hooks: string[];
}

interface Persona {
  id: string;
  name: string;
  title: string;
  track: string;
  role_in_meddic: string;
  vibe: string;
  primary_pain: string;
  how_to_play: string;
  meddic_focus: string[];
  key_questions: string[];
  fail_criteria: string;
  difficulty_multiplier: number;
  stressors_2026?: Stressors2026;
}

interface ChatInterfaceProps {
  messages: ChatMessage[];
  onSendMessage: (msg: string) => void;
  isLoading: boolean;
  meddicStatus?: any;
  roleplay?: any;
  persona?: Persona | null;
}

const MINIMUM_MESSAGES_FOR_SCORING = 8;

const MEDDIC_LETTERS = [
  { letter: 'M', key: 'metrics', label: 'Metrics' },
  { letter: 'E', key: 'economic_buyer', label: 'Economic Buyer' },
  { letter: 'D', key: 'decision_criteria', label: 'Decision Criteria' },
  { letter: 'D', key: 'decision_process', label: 'Decision Process' },
  { letter: 'I', key: 'identify_pain', label: 'Identify Pain' },
  { letter: 'C', key: 'champion', label: 'Champion' },
];

function DifficultyRating({ multiplier }: { multiplier: number }) {
  const rating = Math.round(multiplier * 3);
  return (
    <div className="flex items-center gap-1">
      {[1, 2, 3, 4, 5].map((pip) => (
        <div
          key={pip}
          className={`difficulty-pip ${pip <= rating ? 'difficulty-pip-active' : 'difficulty-pip-inactive'}`}
        />
      ))}
    </div>
  );
}

function MeddicStatusBar({ status, showInfoBubble, onDismissInfoBubble }: { 
  status: Record<string, boolean>; 
  showInfoBubble?: boolean;
  onDismissInfoBubble?: () => void;
}) {
  return (
    <div className="relative flex items-center justify-center gap-1 md:gap-3 px-4 py-3 bg-card/50 border-b border-border/30">
      {MEDDIC_LETTERS.map((item, idx) => (
        <Tooltip key={`${item.key}-${idx}`}>
          <TooltipTrigger asChild>
            <motion.div
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: idx * 0.1 }}
              className={`
                text-2xl md:text-3xl font-bold cursor-default select-none transition-all duration-300
                ${status[item.key] ? 'meddic-letter-active' : 'meddic-letter-inactive'}
              `}
              data-testid={`meddic-letter-${item.key}`}
            >
              {item.letter}
            </motion.div>
          </TooltipTrigger>
          <TooltipContent side="bottom" className="bg-card border-border">
            <p className="text-sm font-medium">{item.label}</p>
            <p className="text-xs text-muted-foreground">
              {status[item.key] ? 'Addressed' : 'Not yet covered'}
            </p>
          </TooltipContent>
        </Tooltip>
      ))}
      
      <AnimatePresence>
        {showInfoBubble && (
          <motion.div
            initial={{ opacity: 0, y: -10, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -10, scale: 0.95 }}
            className="absolute top-full left-1/2 -translate-x-1/2 mt-2 z-50"
          >
            <div className="relative bg-primary text-primary-foreground px-4 py-3 rounded-lg shadow-lg max-w-xs">
              <div className="absolute -top-2 left-1/2 -translate-x-1/2 w-0 h-0 border-l-8 border-r-8 border-b-8 border-transparent border-b-primary" />
              <button
                onClick={onDismissInfoBubble}
                className="absolute top-1 right-1 p-1 hover:bg-primary-foreground/20 rounded transition-colors"
                data-testid="button-dismiss-meddic-info"
              >
                <X className="w-3.5 h-3.5" />
              </button>
              <p className="text-sm font-medium pr-4">
                As you successfully uncover each MEDDIC element during the conversation, the letters above will glow to show your progress!
              </p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function PersonaDossier({ 
  persona, 
  onStartChat 
}: { 
  persona: Persona; 
  onStartChat: () => void;
}) {
  const painSummary = persona.primary_pain.split('.')[0];
  
  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.95 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.95 }}
      transition={{ duration: 0.4, ease: "easeOut" }}
      className="h-full flex items-center justify-center p-4 md:p-8"
    >
      <Card className="dossier-card max-w-lg w-full p-6 md:p-8 border-border/50 shadow-2xl">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.2 }}
          className="space-y-6"
        >
          <div className="flex items-start justify-between gap-4">
            <div className="space-y-1">
              <p className="text-xs uppercase tracking-widest text-muted-foreground font-medium">
                {persona.track === 'enterprise' ? 'Enterprise' : 'K-12'} Persona
              </p>
              <h2 className="text-2xl md:text-3xl font-bold text-foreground">
                {persona.name}
              </h2>
              <p className="text-sm text-muted-foreground">{persona.title}</p>
            </div>
            <div className="flex flex-col items-end gap-2">
              <Badge variant="outline" className="text-xs border-border/50">
                {persona.role_in_meddic.split(' - ')[0]}
              </Badge>
              <div className="flex flex-col items-end gap-1">
                <span className="text-[10px] uppercase tracking-wider text-muted-foreground">Difficulty</span>
                <DifficultyRating multiplier={persona.difficulty_multiplier} />
              </div>
            </div>
          </div>

          <div className="space-y-4 py-4 border-y border-border/30">
            {persona.stressors_2026 && (
              <div className="bg-destructive/10 border border-destructive/30 rounded-md p-3">
                <h4 className="text-xs uppercase tracking-widest text-destructive font-semibold mb-1.5 flex items-center gap-2">
                  <Zap className="w-3 h-3" />
                  2026 Market Crisis
                </h4>
                <p className="text-sm font-medium text-foreground">
                  {persona.stressors_2026.headline}
                </p>
                <p className="text-xs text-muted-foreground mt-1 leading-relaxed">
                  {persona.stressors_2026.context.split('.').slice(0, 2).join('.')}.
                </p>
              </div>
            )}

            <div>
              <h4 className="text-xs uppercase tracking-widest text-primary font-semibold mb-2 flex items-center gap-2">
                <AlertTriangle className="w-3 h-3" />
                Primary Pain Point
              </h4>
              <p className="text-sm text-foreground leading-relaxed">
                {painSummary}
              </p>
            </div>

            <div>
              <h4 className="text-xs uppercase tracking-widest text-amber-400 font-semibold mb-2 flex items-center gap-2">
                <Check className="w-3 h-3" />
                How to Succeed
              </h4>
              <p className="text-sm text-muted-foreground leading-relaxed">
                {persona.how_to_play.split('.').slice(0, 2).join('.')}...
              </p>
            </div>

            <div className="flex flex-wrap gap-2">
              {persona.meddic_focus.map((focus) => (
                <Badge 
                  key={focus} 
                  variant="secondary" 
                  className="text-xs capitalize bg-primary/10 text-primary border-primary/20"
                >
                  {focus.replace('_', ' ')}
                </Badge>
              ))}
            </div>
          </div>

          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.5 }}
          >
            <Button
              onClick={onStartChat}
              size="lg"
              className="w-full py-6 text-base font-semibold gap-2"
              data-testid="button-start-roleplay"
            >
              <Play className="w-5 h-5" />
              Begin Roleplay Session
            </Button>
            <p className="text-center text-xs text-muted-foreground mt-3">
              You'll start the conversation. Complete 8+ exchanges to unlock scoring.
            </p>
          </motion.div>
        </motion.div>
      </Card>
    </motion.div>
  );
}

export function ChatInterface({ messages, onSendMessage, isLoading, meddicStatus, roleplay, persona }: ChatInterfaceProps) {
  const [input, setInput] = useState("");
  const [isFinished, setIsFinished] = useState(false);
  const [showDossier, setShowDossier] = useState(true);
  const [isListening, setIsListening] = useState(false);
  const [showCoachingTip, setShowCoachingTip] = useState(false);
  const [showStarterSuggestion, setShowStarterSuggestion] = useState(false);
  const [showMeddicInfo, setShowMeddicInfo] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const recognitionRef = useRef<any>(null);
  const inactivityTimerRef = useRef<NodeJS.Timeout | null>(null);
  const starterTimerRef = useRef<NodeJS.Timeout | null>(null);
  const { toast } = useToast();

  useEffect(() => {
    const hasSeenMeddicInfo = localStorage.getItem('sartori_meddic_info_seen');
    if (!hasSeenMeddicInfo && !showDossier) {
      setShowMeddicInfo(true);
    }
  }, [showDossier]);

  const handleDismissMeddicInfo = () => {
    setShowMeddicInfo(false);
    localStorage.setItem('sartori_meddic_info_seen', 'true');
  };

  const getStarterSuggestion = (p: Persona | null | undefined): string => {
    if (!p) return "Hi, I'd like to learn more about your current challenges and see if there's a way we can help.";
    
    const focusArea = p.meddic_focus[0] || 'identify_pain';
    const starters: Record<string, string[]> = {
      'metrics': [
        `Hi ${p.name.split(' ')[0]}, I've been researching ${p.title.toLowerCase()} roles and would love to understand what metrics you're currently tracking to measure success.`,
        `Hello! I understand you're focused on measurable outcomes. What key performance indicators are most important to you right now?`,
      ],
      'economic_buyer': [
        `Hi ${p.name.split(' ')[0]}, thanks for taking the time to speak with me. I'd like to understand your budget planning process for initiatives like this.`,
        `Hello! I know your time is valuable. Can you walk me through how investment decisions like this typically get approved at your organization?`,
      ],
      'decision_criteria': [
        `Hi ${p.name.split(' ')[0]}, I appreciate you meeting with me. What requirements are most critical when you're evaluating solutions like ours?`,
        `Hello! Before we dive in, I'd love to understand what criteria you'll be using to evaluate potential partners.`,
      ],
      'decision_process': [
        `Hi ${p.name.split(' ')[0]}, thanks for connecting. Can you help me understand how your organization typically evaluates and approves new vendor relationships?`,
        `Hello! I want to make sure I understand your timeline and process. Who else would be involved in making a decision like this?`,
      ],
      'identify_pain': [
        `Hi ${p.name.split(' ')[0]}, I've been learning about the challenges facing ${p.title.toLowerCase()}s. What's the biggest obstacle you're facing right now?`,
        `Hello! I'd love to understand what's driving your interest in exploring solutions. What challenges are you trying to solve?`,
      ],
      'champion': [
        `Hi ${p.name.split(' ')[0]}, I understand you're looking to drive change in your organization. What would success look like for you personally?`,
        `Hello! I'd love to understand your vision. What outcomes would make this initiative a win for you and your team?`,
      ],
    };
    
    const options = starters[focusArea] || starters['identify_pain'];
    return options[Math.floor(Math.random() * options.length)];
  };

  const userMessageCount = messages.filter(m => m.role === 'user').length;
  const canFinish = userMessageCount >= MINIMUM_MESSAGES_FOR_SCORING;

  const speechSupported = typeof window !== 'undefined' && 
    ('SpeechRecognition' in window || 'webkitSpeechRecognition' in window);

  useEffect(() => {
    if (!speechSupported) return;
    
    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    const recognition = new SpeechRecognition();
    
    recognition.continuous = false;
    recognition.interimResults = true;
    recognition.lang = 'en-US';
    
    recognition.onresult = (event: any) => {
      let finalTranscript = '';
      let interimTranscript = '';
      
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const transcript = event.results[i][0].transcript;
        if (event.results[i].isFinal) {
          finalTranscript += transcript;
        } else {
          interimTranscript += transcript;
        }
      }
      
      if (finalTranscript) {
        setInput(prev => prev + finalTranscript);
      } else if (interimTranscript) {
        setInput(prev => {
          const baseText = prev.replace(/\s*\[.*\]$/, '');
          return baseText + (baseText ? ' ' : '') + interimTranscript;
        });
      }
    };
    
    recognition.onerror = (event: any) => {
      console.error('Speech recognition error:', event.error);
      setIsListening(false);
      
      if (event.error === 'not-allowed') {
        toast({
          title: "Microphone access denied",
          description: "Please allow microphone access in your browser settings.",
          variant: "destructive"
        });
      } else if (event.error !== 'aborted') {
        toast({
          title: "Voice recognition error",
          description: `Error: ${event.error}`,
          variant: "destructive"
        });
      }
    };
    
    recognition.onend = () => {
      setIsListening(false);
    };
    
    recognitionRef.current = recognition;
    
    return () => {
      if (recognitionRef.current) {
        recognitionRef.current.abort();
      }
    };
  }, [speechSupported, toast]);

  const toggleListening = useCallback(() => {
    if (!recognitionRef.current) return;
    
    if (isListening) {
      recognitionRef.current.stop();
      setIsListening(false);
    } else {
      try {
        recognitionRef.current.start();
        setIsListening(true);
      } catch (e) {
        console.error('Failed to start speech recognition:', e);
      }
    }
  }, [isListening]);

  useEffect(() => {
    if (roleplay?.score !== null && roleplay?.score > 0 && roleplay?.feedback && roleplay.feedback.length > 10) {
      setIsFinished(true);
    }
  }, [roleplay?.score, roleplay?.feedback]);

  useEffect(() => {
    if (messages.length > 0) {
      setShowDossier(false);
    }
  }, [messages.length]);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, isLoading]);

  useEffect(() => {
    if (messages.length > 0 && !isFinished && !isLoading) {
      if (inactivityTimerRef.current) {
        clearTimeout(inactivityTimerRef.current);
      }
      
      inactivityTimerRef.current = setTimeout(() => {
        setShowCoachingTip(true);
        setTimeout(() => setShowCoachingTip(false), 5000);
      }, 30000);
    }
    
    return () => {
      if (inactivityTimerRef.current) {
        clearTimeout(inactivityTimerRef.current);
      }
    };
  }, [messages, isFinished, isLoading]);

  useEffect(() => {
    if (!showDossier && messages.length === 0 && !isFinished && !isLoading) {
      if (starterTimerRef.current) {
        clearTimeout(starterTimerRef.current);
      }
      
      starterTimerRef.current = setTimeout(() => {
        setShowStarterSuggestion(true);
      }, 15000);
    } else {
      setShowStarterSuggestion(false);
      if (starterTimerRef.current) {
        clearTimeout(starterTimerRef.current);
      }
    }
    
    return () => {
      if (starterTimerRef.current) {
        clearTimeout(starterTimerRef.current);
      }
    };
  }, [showDossier, messages.length, isFinished, isLoading]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (input.trim() && !isLoading) {
      setShowCoachingTip(false);
      setShowStarterSuggestion(false);
      onSendMessage(input);
      setInput("");
    }
  };

  const handleUseStarterSuggestion = () => {
    const suggestion = getStarterSuggestion(persona);
    setInput(suggestion);
    setShowStarterSuggestion(false);
  };

  const handleStartChat = () => {
    setShowDossier(false);
  };

  const currentMeddic = roleplay?.meddicStatus || meddicStatus || {
    metrics: false,
    economic_buyer: false,
    decision_criteria: false,
    decision_process: false,
    identify_pain: false,
    champion: false,
  };

  const chartData = [
    { subject: 'Metrics', A: currentMeddic.metrics ? 100 : 0, fullMark: 100 },
    { subject: 'Economic Buyer', A: currentMeddic.economic_buyer ? 100 : 0, fullMark: 100 },
    { subject: 'Decision Criteria', A: currentMeddic.decision_criteria ? 100 : 0, fullMark: 100 },
    { subject: 'Decision Process', A: currentMeddic.decision_process ? 100 : 0, fullMark: 100 },
    { subject: 'Identify Pain', A: currentMeddic.identify_pain ? 100 : 0, fullMark: 100 },
    { subject: 'Champion', A: currentMeddic.champion ? 100 : 0, fullMark: 100 },
  ];

  const chartKey = Object.values(currentMeddic).map(v => v ? '1' : '0').join('');

  const coachingTips = [
    "Try asking about their budget timeline to uncover the Economic Buyer.",
    "Quantify the impact - ask about specific metrics they track.",
    "Explore who else needs to approve this decision.",
    "Dig deeper into what's causing them the most pain right now.",
  ];

  const currentTip = coachingTips[messages.length % coachingTips.length];

  if (showDossier && persona) {
    return (
      <div className="flex flex-col h-[calc(100vh-2rem)] md:h-[calc(100vh-3rem)] bg-background rounded-lg shadow-2xl border border-border/30 overflow-hidden">
        <PersonaDossier persona={persona} onStartChat={handleStartChat} />
      </div>
    );
  }

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.3 }}
      className="flex flex-col h-[calc(100vh-2rem)] md:h-[calc(100vh-3rem)] bg-background rounded-lg shadow-2xl border border-border/30 overflow-hidden"
    >
      <MeddicStatusBar 
        status={currentMeddic} 
        showInfoBubble={showMeddicInfo}
        onDismissInfoBubble={handleDismissMeddicInfo}
      />

      <div className="p-3 md:p-4 border-b border-border/30 bg-card/30 flex justify-between items-center gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-full bg-primary/20 flex items-center justify-center text-primary border border-primary/30">
            <User className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-semibold text-foreground flex items-center gap-2">
              <span className={`w-2 h-2 rounded-full ${isFinished ? "bg-muted" : "bg-primary animate-pulse"}`} />
              {persona?.name || roleplay?.persona || "Roleplay Session"}
            </h2>
            <p className="text-xs text-muted-foreground">
              {persona?.title || "Decision Maker"}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <div className="text-right hidden sm:block">
            <p className="text-xs text-muted-foreground">Messages</p>
            <p className="text-sm font-semibold text-foreground">{userMessageCount} / {MINIMUM_MESSAGES_FOR_SCORING}</p>
          </div>
          <Badge 
            variant={isFinished ? "secondary" : "outline"} 
            className="text-xs border-border/50"
          >
            <Sparkles className="w-3 h-3 mr-1" />
            {isFinished ? "Complete" : "Active"}
          </Badge>
        </div>
      </div>

      <div 
        ref={scrollRef}
        className="flex-1 overflow-y-auto p-4 md:p-6 space-y-6 bg-background/50 scroll-smooth custom-scrollbar"
      >
        <AnimatePresence initial={false}>
          {messages.filter(m => m.role !== 'system').map((msg, idx) => {
            let content = msg.content;
            try {
              if (msg.role === 'assistant') {
                const parsed = JSON.parse(msg.content);
                content = parsed.reply;
              }
            } catch (e) {}

            return (
              <motion.div
                key={idx}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.3 }}
                className={`flex ${msg.role === "user" ? "justify-end" : "justify-start"}`}
              >
                <div className={`
                  max-w-[85%] md:max-w-[75%] rounded-lg p-4 shadow-sm relative
                  ${msg.role === "user" 
                    ? "bg-primary text-primary-foreground" 
                    : "bg-card text-foreground border border-border/50"}
                `}>
                  <div className={`
                    absolute -bottom-5 w-7 h-7 rounded-full flex items-center justify-center text-xs border-2 border-background
                    ${msg.role === "user" 
                      ? "right-0 bg-primary text-primary-foreground" 
                      : "left-0 bg-card text-foreground border-border"}
                  `}>
                    {msg.role === "user" ? <User className="w-3.5 h-3.5" /> : <Bot className="w-3.5 h-3.5" />}
                  </div>

                  <div className="text-sm leading-relaxed whitespace-pre-wrap">
                    {content}
                  </div>
                </div>
              </motion.div>
            );
          })}
        </AnimatePresence>

        {isFinished && (
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className="space-y-4"
          >
            <Card className="p-6 md:p-8 bg-card border-border/50 shadow-2xl overflow-hidden relative">
              <Sparkles className="absolute top-[-20px] right-[-20px] w-24 h-24 text-primary/5 rotate-12" />
              <div className="relative z-10 space-y-6">
                <div className="flex items-center justify-between gap-4 flex-wrap">
                  <h3 className="text-xl font-bold flex items-center gap-3 text-foreground">
                    <Trophy className="text-amber-400 w-6 h-6" />
                    MEDDIC Audit Complete
                  </h3>
                  <div className="text-right">
                    <p className="text-xs text-muted-foreground uppercase tracking-widest">Score</p>
                    <p className="text-3xl font-black text-primary">{roleplay?.score}%</p>
                  </div>
                </div>
                
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div className="h-[250px] w-full bg-background/50 rounded-lg p-4 border border-border/30">
                    <ResponsiveContainer key={chartKey} width="100%" height="100%">
                      <RadarChart cx="50%" cy="50%" outerRadius="75%" data={chartData}>
                        <PolarGrid stroke="hsl(215 28% 25%)" />
                        <PolarAngleAxis dataKey="subject" tick={{ fill: 'hsl(215 20% 65%)', fontSize: 9 }} />
                        <PolarRadiusAxis angle={30} domain={[0, 100]} tick={false} axisLine={false} />
                        <Radar
                          name="MEDDIC"
                          dataKey="A"
                          stroke="hsl(158 64% 52%)"
                          fill="hsl(158 64% 52%)"
                          fillOpacity={0.5}
                        />
                      </RadarChart>
                    </ResponsiveContainer>
                  </div>

                  <div className="space-y-4">
                    <div className="grid grid-cols-2 gap-2">
                      {Object.entries(currentMeddic).map(([key, done]: [string, any]) => (
                        <div key={key} className={`p-3 rounded-lg border ${done ? 'bg-primary/10 border-primary/30' : 'bg-card border-border/30'}`}>
                          <p className="text-[10px] uppercase tracking-wider text-muted-foreground mb-0.5">{key.replace('_', ' ')}</p>
                          <div className="flex items-center justify-between">
                            <span className="font-semibold text-xs text-foreground">{done ? 'Qualified' : 'Missing'}</span>
                            {done ? <Check className="w-3.5 h-3.5 text-primary" /> : <Lock className="w-3.5 h-3.5 text-muted-foreground" />}
                          </div>
                        </div>
                      ))}
                    </div>

                    <div className="bg-background/50 p-4 rounded-lg border border-border/30">
                      <p className="font-semibold text-xs text-primary mb-2 flex items-center gap-2">
                        <Lightbulb className="w-3.5 h-3.5" />
                        Strategic Advice
                      </p>
                      <p className="text-sm text-muted-foreground leading-relaxed italic">
                        "{roleplay?.feedback}"
                      </p>
                    </div>
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row gap-3">
                  <Button 
                    onClick={() => setIsFinished(false)}
                    className="flex-1 py-5"
                    data-testid="button-resume-conversation"
                  >
                    Resume Conversation
                  </Button>
                  <Button 
                    onClick={() => window.location.href = '/'}
                    variant="outline"
                    className="flex-1 py-5"
                  >
                    Return to Dashboard
                  </Button>
                </div>
              </div>
            </Card>
          </motion.div>
        )}

        {isLoading && (
          <motion.div 
            initial={{ opacity: 0 }} 
            animate={{ opacity: 1 }}
            className="flex justify-start"
          >
            <div className="bg-card border border-border/50 rounded-lg p-4 shadow-sm flex items-center gap-2">
              <span className="w-2 h-2 bg-muted-foreground rounded-full animate-bounce [animation-delay:-0.3s]" />
              <span className="w-2 h-2 bg-muted-foreground rounded-full animate-bounce [animation-delay:-0.15s]" />
              <span className="w-2 h-2 bg-muted-foreground rounded-full animate-bounce" />
            </div>
          </motion.div>
        )}
        
        <div className="h-4" />
      </div>

      <div className="p-4 bg-card/50 border-t border-border/30 relative">
        <AnimatePresence>
          {showCoachingTip && (
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 10 }}
              className="absolute bottom-full left-4 right-4 mb-2 bg-amber-500/90 text-amber-950 px-4 py-3 rounded-lg text-sm font-medium shadow-lg"
            >
              <div className="flex items-start gap-2">
                <Lightbulb className="w-4 h-4 mt-0.5 flex-shrink-0" />
                <p>{currentTip}</p>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        <form 
          onSubmit={handleSubmit}
          className="relative flex items-center gap-3 max-w-4xl mx-auto"
        >
          <Input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={isFinished ? "Session complete" : isListening ? "Listening..." : "Type your response..."}
            className={`
              pr-28 py-6 rounded-lg bg-background border-border/50
              focus:ring-2 focus:ring-primary/30 transition-all
              text-sm text-foreground placeholder:text-muted-foreground
              ${isListening ? 'ring-2 ring-destructive/50 bg-destructive/5' : ''}
            `}
            disabled={isLoading || isFinished}
            data-testid="input-chat-message"
          />
          <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-1">
            {speechSupported && (
              <Button 
                type="button"
                size="icon"
                variant={isListening ? "destructive" : "ghost"}
                onClick={toggleListening}
                disabled={isLoading || isFinished}
                className={`h-9 w-9 ${isListening ? 'animate-pulse' : ''}`}
                data-testid="button-voice-input"
              >
                {isListening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
              </Button>
            )}
            <Button 
              type="submit" 
              size="icon"
              disabled={!input.trim() || isLoading || isFinished}
              className="h-9 w-9"
              data-testid="button-send-message"
            >
              {isLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
            </Button>
          </div>
        </form>

        {!isFinished && messages.length > 0 && (
          <div className="flex items-center justify-center gap-3 mt-3 flex-wrap">
            <Tooltip>
              <TooltipTrigger asChild>
                <div>
                  <Button
                    variant="destructive"
                    size="sm"
                    onClick={() => onSendMessage("/end")}
                    disabled={isLoading || !canFinish}
                    className="gap-1.5 text-xs"
                    data-testid="button-complete-simulation"
                  >
                    <Flag className="w-3.5 h-3.5" />
                    Finish & Get Score
                    {!canFinish && (
                      <Badge variant="secondary" className="ml-1 text-[10px] px-1.5 py-0">
                        {MINIMUM_MESSAGES_FOR_SCORING - userMessageCount} more
                      </Badge>
                    )}
                  </Button>
                </div>
              </TooltipTrigger>
              {!canFinish && (
                <TooltipContent side="top">
                  <p className="text-xs">Send {MINIMUM_MESSAGES_FOR_SCORING - userMessageCount} more messages to unlock scoring</p>
                </TooltipContent>
              )}
            </Tooltip>
          </div>
        )}

        {!isFinished && messages.length === 0 && !showDossier && (
          <AnimatePresence mode="wait">
            {showStarterSuggestion ? (
              <motion.div
                key="starter-suggestion"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                className="mt-3 p-3 bg-primary/5 border border-primary/20 rounded-lg max-w-2xl mx-auto relative"
              >
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() => setShowStarterSuggestion(false)}
                  className="absolute top-1 right-1 h-6 w-6 text-muted-foreground hover:text-foreground"
                  data-testid="button-close-starter-suggestion"
                >
                  <X className="w-3.5 h-3.5" />
                </Button>
                <div className="flex items-start gap-3 pr-6">
                  <div className="p-1.5 rounded-md bg-primary/10">
                    <Lightbulb className="w-4 h-4 text-primary" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-xs font-medium text-primary mb-1">Need help starting?</p>
                    <p className="text-sm text-foreground leading-relaxed">
                      Try opening with a question relevant to {persona?.name?.split(' ')[0] || 'this persona'}'s role:
                    </p>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={handleUseStarterSuggestion}
                      className="mt-2 text-left h-auto py-2 px-3 text-xs italic text-muted-foreground hover:text-foreground whitespace-normal"
                      data-testid="button-use-starter-suggestion"
                    >
                      "{getStarterSuggestion(persona)}"
                    </Button>
                  </div>
                </div>
              </motion.div>
            ) : (
              <motion.p
                key="greeting-hint"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="text-center text-xs text-muted-foreground mt-3"
              >
                Start with a greeting to begin your MEDDIC practice session
              </motion.p>
            )}
          </AnimatePresence>
        )}
      </div>
    </motion.div>
  );
}
