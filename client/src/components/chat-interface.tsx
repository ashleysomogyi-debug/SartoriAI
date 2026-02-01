import { useState, useRef, useEffect, useCallback, useMemo } from "react";
import { Send, Bot, User, Loader2, Sparkles, Trophy, Lightbulb, Check, Lock, Flag, Mic, MicOff, Play, Pause, Volume2, VolumeX, Target, AlertTriangle, X, Zap, Eye, EyeOff, FileWarning, Shield, Paperclip, FileText, CheckCircle2, Video } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Input } from "@/components/ui/input";
import { motion, AnimatePresence } from "framer-motion";
import { type ChatMessage } from "@shared/schema";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Radar, RadarChart, PolarGrid, PolarAngleAxis, PolarRadiusAxis, ResponsiveContainer } from "recharts";
import { useToast } from "@/hooks/use-toast";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { apiRequest } from "@/lib/queryClient";
import { StreamingAvatar } from "./streaming-avatar";
import { getStaticAvatarForPersona, inferGenderFromName } from "@/lib/avatar-utils";

interface Stressors2026 {
  headline: string;
  context: string;
  urgent_concerns: string[];
  hidden_opportunity: string;
  conversation_hooks: string[];
}

interface BlueprintPersona {
  name?: string;
  title?: string;
  archetype?: string;
  role: string;
  industry: string;
  painPoints: string[];
  hiddenPain: string;
  motivations: string;
  objections: string[];
  imageUrl?: string;
  gender?: "male" | "female";
}

interface Persona {
  id: string;
  name: string;
  title: string;
  track: string;
  avatar?: string;
  voice?: string;
  gender?: "male" | "female";
  role_in_meddic: string;
  vibe: string;
  primary_pain: string;
  how_to_play: string;
  meddic_focus: string[];
  key_questions: string[];
  fail_criteria: string;
  difficulty_multiplier: number;
  stressors_2026?: Stressors2026;
  blueprintPersona?: BlueprintPersona;
}

interface DiscoveryProgress {
  matched: number;
  required: number;
  total: number;
  canFinish: boolean;
  matchedQuestions: string[];
}

interface ChatInterfaceProps {
  messages: ChatMessage[];
  onSendMessage: (msg: string) => void;
  isLoading: boolean;
  meddicStatus?: any;
  roleplay?: any;
  persona?: Persona | null;
  discoveryProgress?: DiscoveryProgress | null;
}

const MINIMUM_MESSAGES_FOR_SCORING = 8;

// K-12 uses MEDDIC (6 elements), Enterprise uses MEDDPIC (7 elements)
const MEDDIC_LETTERS = [
  { letter: 'M', key: 'metrics', label: 'Metrics' },
  { letter: 'E', key: 'economic_buyer', label: 'Economic Buyer' },
  { letter: 'D', key: 'decision_criteria', label: 'Decision Criteria' },
  { letter: 'D', key: 'decision_process', label: 'Decision Process' },
  { letter: 'I', key: 'identify_pain', label: 'Identify Pain' },
  { letter: 'C', key: 'champion', label: 'Champion' },
];

const MEDDPIC_LETTERS = [
  { letter: 'M', key: 'metrics', label: 'Metrics' },
  { letter: 'E', key: 'economic_buyer', label: 'Economic Buyer' },
  { letter: 'D', key: 'decision_criteria', label: 'Decision Criteria' },
  { letter: 'D', key: 'decision_process', label: 'Decision Process' },
  { letter: 'P', key: 'paper_process', label: 'Paper Process' },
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

interface CustomPillar {
  key: string;
  letter: string;
  label: string;
}

function EnsoHUD({ 
  status, 
  track = "k12",
  customPillars 
}: { 
  status: Record<string, boolean>; 
  track?: string;
  customPillars?: CustomPillar[];
}) {
  const letters = customPillars && customPillars.length > 0 
    ? customPillars 
    : (track === "enterprise" ? MEDDPIC_LETTERS : MEDDIC_LETTERS);
  const segmentAngle = 360 / letters.length;
  const segments = letters.map((item, idx) => {
    const startAngle = (idx * segmentAngle) - 90;
    const endAngle = ((idx + 1) * segmentAngle) - 90;
    const isActive = status[item.key];
    
    const startRad = (startAngle * Math.PI) / 180;
    const endRad = (endAngle * Math.PI) / 180;
    const radius = 40;
    const cx = 50;
    const cy = 50;
    
    const x1 = cx + radius * Math.cos(startRad);
    const y1 = cy + radius * Math.sin(startRad);
    const x2 = cx + radius * Math.cos(endRad);
    const y2 = cy + radius * Math.sin(endRad);
    
    const pathD = `M ${cx} ${cy} L ${x1} ${y1} A ${radius} ${radius} 0 0 1 ${x2} ${y2} Z`;
    
    return { ...item, pathD, isActive, idx };
  });

  // Count only the relevant criteria for this track
  const completedCount = letters.filter(item => status[item.key]).length;

  return (
    <div className="relative w-20 h-20 md:w-24 md:h-24">
      <svg viewBox="0 0 100 100" className="w-full h-full drop-shadow-lg">
        <defs>
          <filter id="glow" x="-50%" y="-50%" width="200%" height="200%">
            <feGaussianBlur stdDeviation="2" result="coloredBlur"/>
            <feMerge>
              <feMergeNode in="coloredBlur"/>
              <feMergeNode in="SourceGraphic"/>
            </feMerge>
          </filter>
        </defs>
        <circle cx="50" cy="50" r="44" fill="none" stroke="hsl(var(--border))" strokeWidth="1" opacity="0.3" />
        {segments.map((seg) => (
          <motion.path
            key={seg.key}
            d={seg.pathD}
            initial={{ opacity: 0.15, scale: 0.95 }}
            animate={{ 
              opacity: seg.isActive ? 1 : 0.15,
              scale: seg.isActive ? 1 : 0.95,
            }}
            transition={{ duration: 0.5, ease: "easeOut" }}
            fill={seg.isActive ? "hsl(142 76% 36%)" : "hsl(var(--muted))"}
            stroke={seg.isActive ? "hsl(142 76% 46%)" : "hsl(var(--border))"}
            strokeWidth="1"
            filter={seg.isActive ? "url(#glow)" : "none"}
            style={{ transformOrigin: "50px 50px" }}
          />
        ))}
        <circle cx="50" cy="50" r="18" fill="hsl(var(--background))" stroke="hsl(var(--border))" strokeWidth="1" />
        <text x="50" y="54" textAnchor="middle" fontSize="12" fontWeight="bold" fill="hsl(var(--foreground))">
          {completedCount}/{letters.length}
        </text>
      </svg>
      <div className="absolute -bottom-6 left-1/2 -translate-x-1/2 flex gap-0.5">
        {letters.map((item, idx) => (
          <Tooltip key={`enso-label-${item.key}-${idx}`}>
            <TooltipTrigger asChild>
              <motion.span
                initial={{ opacity: 0.4 }}
                animate={{ opacity: status[item.key] ? 1 : 0.4 }}
                className={`text-[10px] font-bold ${status[item.key] ? 'text-green-500' : 'text-muted-foreground'}`}
              >
                {item.letter}
              </motion.span>
            </TooltipTrigger>
            <TooltipContent side="bottom" className="bg-card border-border">
              <p className="text-xs font-medium">{item.label}</p>
              <p className="text-[10px] text-muted-foreground">{status[item.key] ? 'Qualified' : 'Pending'}</p>
            </TooltipContent>
          </Tooltip>
        ))}
      </div>
    </div>
  );
}

function SentimentGauges({ sentiment, closeProbability }: { sentiment: number; closeProbability: number }) {
  return (
    <div className="hidden lg:flex flex-col gap-4 p-3 bg-card/50 border-r border-border/30 w-16">
      <div className="flex flex-col items-center gap-1.5 flex-1">
        <span className="text-[9px] uppercase tracking-wider text-muted-foreground font-medium text-center leading-tight">
          Buyer Mood
        </span>
        <div className="relative flex-1 w-3 bg-muted rounded-full overflow-hidden">
          <motion.div
            className="absolute bottom-0 left-0 right-0 rounded-full"
            initial={{ height: "50%" }}
            animate={{ height: `${sentiment}%` }}
            transition={{ duration: 0.5, ease: "easeOut" }}
            style={{
              background: sentiment > 60 ? "hsl(142 76% 36%)" : sentiment > 30 ? "hsl(48 96% 53%)" : "hsl(0 84% 60%)"
            }}
          />
        </div>
        <span className="text-xs font-semibold" style={{ color: sentiment > 60 ? "hsl(142 76% 36%)" : sentiment > 30 ? "hsl(48 96% 53%)" : "hsl(0 84% 60%)" }}>
          {sentiment}%
        </span>
      </div>
      
      <div className="flex flex-col items-center gap-1.5 flex-1">
        <span className="text-[9px] uppercase tracking-wider text-muted-foreground font-medium text-center leading-tight">
          Close Prob
        </span>
        <div className="relative flex-1 w-3 bg-muted rounded-full overflow-hidden">
          <motion.div
            className="absolute bottom-0 left-0 right-0 rounded-full bg-primary"
            initial={{ height: "10%" }}
            animate={{ height: `${closeProbability}%` }}
            transition={{ duration: 0.5, ease: "easeOut" }}
          />
        </div>
        <span className="text-xs font-semibold text-primary">{closeProbability}%</span>
      </div>
    </div>
  );
}

function MeddicStatusBar({ status, showInfoBubble, onDismissInfoBubble, track = "k12" }: { 
  status: Record<string, boolean>; 
  showInfoBubble?: boolean;
  onDismissInfoBubble?: () => void;
  track?: string;
}) {
  const letters = track === "enterprise" ? MEDDPIC_LETTERS : MEDDIC_LETTERS;
  return (
    <div className="relative flex items-center justify-center gap-1 md:gap-3 px-4 py-3 bg-card/50 border-b border-border/30">
      {letters.map((item, idx) => (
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
  const bp = persona.blueprintPersona;
  const painSummary = bp?.painPoints?.[0] || persona.primary_pain.split('.')[0];
  const hiddenOpportunity = bp?.hiddenPain || persona.stressors_2026?.hidden_opportunity || "Discover through active questioning";
  const frictionObjections = bp?.objections || [];
  const motivations = bp?.motivations || "";
  const industry = bp?.industry || "";
  
  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.95 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.95 }}
      transition={{ duration: 0.4, ease: "easeOut" }}
      className="h-full flex items-center justify-center p-4 md:p-8 overflow-y-auto"
    >
      <Card className="dossier-card max-w-lg w-full border-border/50 shadow-2xl relative overflow-hidden">
        <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-destructive via-amber-500 to-destructive" />
        
        <div className="p-4 bg-muted/30 border-b border-border/30 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <Shield className="w-4 h-4 text-destructive" />
            <span className="text-xs font-bold uppercase tracking-widest text-destructive">Confidential Intelligence Brief</span>
          </div>
          <Badge variant="destructive" className="text-[10px] uppercase tracking-wider">
            Classified
          </Badge>
        </div>
        
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.2 }}
          className="p-6 md:p-8 space-y-5"
        >
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-start gap-4">
              {bp?.imageUrl ? (
                <Avatar className="w-14 h-14 border-2 border-border">
                  <AvatarImage src={bp.imageUrl} alt={bp.name || persona.name} />
                  <AvatarFallback className="bg-muted">
                    <User className="w-6 h-6" />
                  </AvatarFallback>
                </Avatar>
              ) : persona.avatar ? (
                <Avatar className="w-14 h-14 border-2 border-border">
                  <AvatarImage src={persona.avatar} alt={persona.name} />
                  <AvatarFallback className="bg-muted">
                    <User className="w-6 h-6" />
                  </AvatarFallback>
                </Avatar>
              ) : null}
              <div className="space-y-1">
                <p className="text-[10px] uppercase tracking-widest text-muted-foreground font-medium">
                  Subject: {persona.track === 'enterprise' ? 'Enterprise Target' : persona.track === 'custom' ? 'Custom Target' : 'K-12 District Target'}
                </p>
                <h2 className="text-xl md:text-2xl font-bold text-foreground font-mono">
                  {bp?.name || persona.name}
                </h2>
                <p className="text-sm text-muted-foreground">{bp?.title || persona.title}</p>
                {bp?.archetype && (
                  <Badge variant="outline" className="text-[10px]">{bp.archetype}</Badge>
                )}
              </div>
            </div>
            <div className="flex flex-col items-end gap-2">
              <Badge variant="outline" className="text-[10px] border-amber-500/50 text-amber-500 font-mono">
                {persona.role_in_meddic.split(' - ')[0]}
              </Badge>
              <div className="flex flex-col items-end gap-1">
                <span className="text-[10px] uppercase tracking-wider text-muted-foreground">Threat Level</span>
                <DifficultyRating multiplier={persona.difficulty_multiplier} />
              </div>
            </div>
          </div>

          <div className="space-y-4 py-4 border-y border-dashed border-border/50">
            {persona.stressors_2026 && (
              <div className="bg-destructive/5 border border-destructive/20 rounded-md p-3">
                <h4 className="text-[10px] uppercase tracking-widest text-destructive font-bold mb-1.5 flex items-center gap-2">
                  <Zap className="w-3 h-3" />
                  Active Crisis Intel
                </h4>
                <p className="text-sm font-semibold text-foreground font-mono">
                  {persona.stressors_2026.headline}
                </p>
                <p className="text-xs text-muted-foreground mt-1 leading-relaxed">
                  {persona.stressors_2026.context.split('.').slice(0, 2).join('.')}.
                </p>
              </div>
            )}

            <div>
              <h4 className="text-[10px] uppercase tracking-widest text-amber-500 font-bold mb-2 flex items-center gap-2">
                <AlertTriangle className="w-3 h-3" />
                Known Pain Point
              </h4>
              <p className="text-sm text-foreground leading-relaxed">
                {painSummary}
              </p>
            </div>

            <div className="bg-muted/50 rounded-md p-3 border border-border/30">
              <h4 className="text-[10px] uppercase tracking-widest text-muted-foreground font-bold mb-2 flex items-center gap-2">
                <Lock className="w-3 h-3" />
                Hidden Opportunity
                <Badge variant="secondary" className="text-[9px] ml-auto">REDACTED</Badge>
              </h4>
              <p className="text-sm text-transparent bg-muted rounded select-none blur-[6px] leading-relaxed">
                {hiddenOpportunity}
              </p>
              <p className="text-[10px] text-muted-foreground mt-2 italic">
                Unlock through active discovery during roleplay
              </p>
            </div>

            <div>
              <h4 className="text-[10px] uppercase tracking-widest text-green-500 font-bold mb-2 flex items-center gap-2">
                <Target className="w-3 h-3" />
                Tactical Approach
              </h4>
              <p className="text-sm text-muted-foreground leading-relaxed">
                {persona.how_to_play.split('.').slice(0, 2).join('.')}...
              </p>
            </div>

            {bp && bp.painPoints && bp.painPoints.length > 1 && (
              <div>
                <h4 className="text-[10px] uppercase tracking-widest text-orange-500 font-bold mb-2 flex items-center gap-2">
                  <AlertTriangle className="w-3 h-3" />
                  Pain Points
                </h4>
                <ul className="space-y-1">
                  {bp.painPoints.slice(0, 3).map((pain, idx) => (
                    <li key={idx} className="text-sm text-muted-foreground leading-relaxed flex items-start gap-2">
                      <span className="text-orange-500/70 mt-1">-</span>
                      {pain}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {frictionObjections.length > 0 && (
              <div className="bg-destructive/5 border border-destructive/20 rounded-md p-3">
                <h4 className="text-[10px] uppercase tracking-widest text-destructive font-bold mb-2 flex items-center gap-2">
                  <Shield className="w-3 h-3" />
                  Friction Objections
                  <Badge variant="destructive" className="text-[9px] ml-auto">HARD LOCK</Badge>
                </h4>
                <ul className="space-y-1">
                  {frictionObjections.slice(0, 3).map((objection, idx) => (
                    <li key={idx} className="text-xs text-foreground leading-relaxed flex items-start gap-2">
                      <span className="text-destructive mt-0.5">!</span>
                      {objection}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {industry && (
              <div className="flex items-center gap-2">
                <span className="text-[10px] uppercase tracking-wider text-muted-foreground">Industry:</span>
                <Badge variant="secondary" className="text-[10px] font-mono">
                  {industry}
                </Badge>
              </div>
            )}

            <div className="flex flex-wrap gap-2">
              <span className="text-[10px] uppercase tracking-wider text-muted-foreground mr-1">Focus:</span>
              {persona.meddic_focus.map((focus) => (
                <Badge 
                  key={focus} 
                  variant="outline" 
                  className="text-[10px] capitalize border-primary/30 text-primary font-mono"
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
              Begin High-Stakes Simulation
            </Button>
            <p className="text-center text-[10px] text-muted-foreground mt-3 uppercase tracking-wider">
              8+ exchanges required for scoring - Hidden intel unlocks during conversation
            </p>
          </motion.div>
        </motion.div>
      </Card>
    </motion.div>
  );
}

export function ChatInterface({ messages, onSendMessage, isLoading, meddicStatus, roleplay, persona, discoveryProgress }: ChatInterfaceProps) {
  const [input, setInput] = useState("");
  const [isFinished, setIsFinished] = useState(false);
  const [showDossier, setShowDossier] = useState(true);
  const [isListening, setIsListening] = useState(false);
  const [showCoachingTip, setShowCoachingTip] = useState(false);
  const [showStarterSuggestion, setShowStarterSuggestion] = useState(false);
  const [showMeddicInfo, setShowMeddicInfo] = useState(false);
  const [frictionShake, setFrictionShake] = useState(false);
  const [frictionTooltip, setFrictionTooltip] = useState<string | null>(null);
  const [uploadedDocs, setUploadedDocs] = useState<Array<{ filename: string; contentLength: number }>>([]);
  const [isUploading, setIsUploading] = useState(false);
  const [playingMessageIndex, setPlayingMessageIndex] = useState<number | null>(null);
  const [loadingTTSIndex, setLoadingTTSIndex] = useState<number | null>(null);
  const [streamingSessionId, setStreamingSessionId] = useState<string | null>(null);
  const [latestAiResponse, setLatestAiResponse] = useState<string | null>(null);
  const [showSuccessAnimation, setShowSuccessAnimation] = useState(false);
  const [useVideoAvatar, setUseVideoAvatar] = useState(true);
  const [autoTTS, setAutoTTS] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const lastProcessedMessageIndexRef = useRef<number>(-1);
  const scrollRef = useRef<HTMLDivElement>(null);
  const recognitionRef = useRef<any>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const inactivityTimerRef = useRef<NodeJS.Timeout | null>(null);
  const starterTimerRef = useRef<NodeJS.Timeout | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const baseInputBeforeListening = useRef<string>("");
  const { toast } = useToast();

  // Handle document upload
  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !roleplay?.id) return;

    setIsUploading(true);
    try {
      const formData = new FormData();
      formData.append('document', file);

      const response = await fetch(`/api/roleplays/${roleplay.id}/documents`, {
        method: 'POST',
        body: formData,
      });

      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.message || 'Upload failed');
      }

      const result = await response.json();
      setUploadedDocs(prev => [...prev, { filename: result.filename, contentLength: result.contentLength }]);
      toast({
        title: "Document uploaded",
        description: `"${result.filename}" is now available to the AI persona.`,
      });
    } catch (error: any) {
      toast({
        title: "Upload failed",
        description: error.message || "Could not upload document",
        variant: "destructive",
      });
    } finally {
      setIsUploading(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const sentiment = useMemo(() => {
    if (messages.length === 0) return 50;
    
    const aiMessages = messages.filter(m => m.role === 'assistant');
    if (aiMessages.length === 0) return 50;
    
    let score = 50;
    const lastFewMessages = aiMessages.slice(-3);
    
    lastFewMessages.forEach(msg => {
      const content = msg.content.toLowerCase();
      const skepticalPhrases = ['not sure', 'don\'t see', 'skeptical', 'doubt', 'waste of time', 'not interested', 'too expensive', 'convince me', 'prove it'];
      const positivePhrases = ['interesting', 'tell me more', 'that makes sense', 'good point', 'i see', 'helpful', 'understand'];
      
      skepticalPhrases.forEach(phrase => {
        if (content.includes(phrase)) score -= 8;
      });
      positivePhrases.forEach(phrase => {
        if (content.includes(phrase)) score += 5;
      });
    });
    
    return Math.max(10, Math.min(90, score));
  }, [messages]);

  const closeProbability = useMemo(() => {
    const currentMeddic = roleplay?.meddicStatus || meddicStatus || {};
    const completedCount = Object.values(currentMeddic).filter(Boolean).length;
    const baseProb = (completedCount / 6) * 70;
    const engagementBonus = Math.min(messages.length * 2, 20);
    const sentimentBonus = (sentiment - 50) * 0.2;
    return Math.max(5, Math.min(95, Math.round(baseProb + engagementBonus + sentimentBonus)));
  }, [roleplay?.meddicStatus, meddicStatus, messages.length, sentiment]);

  const handleFrictionCheck = useCallback(() => {
    const currentMeddic = roleplay?.meddicStatus || meddicStatus || {};
    const gaps: string[] = [];
    
    if (!currentMeddic.economic_buyer) gaps.push('Economic Buyer');
    if (!currentMeddic.identify_pain) gaps.push('Identify Pain');
    
    if (gaps.length > 0) {
      setFrictionShake(true);
      setFrictionTooltip(`Critical Gap: ${gaps[0]} not identified`);
      setTimeout(() => {
        setFrictionShake(false);
        setFrictionTooltip(null);
      }, 2000);
      return false;
    }
    return true;
  }, [roleplay?.meddicStatus, meddicStatus]);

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

  useEffect(() => {
    if (messages.length > 0) {
      const lastMessage = messages[messages.length - 1];
      if (lastMessage.role === 'assistant') {
        try {
          const parsed = JSON.parse(lastMessage.content);
          if (parsed.reply && streamingSessionId) {
            setLatestAiResponse(parsed.reply);
          }
        } catch (e) {
          if (streamingSessionId) {
            setLatestAiResponse(lastMessage.content);
          }
        }
      }
    }
  }, [messages, streamingSessionId]);

  useEffect(() => {
    if (discoveryProgress && discoveryProgress.matched > 0) {
      const prevMatched = (window as any).__prevDiscoveryMatched || 0;
      if (discoveryProgress.matched > prevMatched) {
        setShowSuccessAnimation(true);
        setTimeout(() => setShowSuccessAnimation(false), 2000);
      }
      (window as any).__prevDiscoveryMatched = discoveryProgress.matched;
    }
  }, [discoveryProgress?.matched]);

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
      
      for (let i = 0; i < event.results.length; i++) {
        const transcript = event.results[i][0].transcript;
        if (event.results[i].isFinal) {
          finalTranscript += transcript;
        } else {
          interimTranscript += transcript;
        }
      }
      
      const baseText = baseInputBeforeListening.current;
      const separator = baseText && baseText.trim() ? ' ' : '';
      
      if (finalTranscript) {
        setInput(baseText + separator + finalTranscript.trim());
        baseInputBeforeListening.current = baseText + separator + finalTranscript.trim();
      } else if (interimTranscript) {
        setInput(baseText + separator + interimTranscript.trim());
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
        baseInputBeforeListening.current = input;
        recognitionRef.current.start();
        setIsListening(true);
      } catch (e) {
        console.error('Failed to start speech recognition:', e);
      }
    }
  }, [isListening, input]);

  const playTTS = useCallback(async (text: string, messageIndex: number) => {
    if (playingMessageIndex === messageIndex) {
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current = null;
      }
      setPlayingMessageIndex(null);
      return;
    }

    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current = null;
    }
    setPlayingMessageIndex(null);

    setLoadingTTSIndex(messageIndex);
    
    try {
      const response = await apiRequest('POST', '/api/tts', {
        text: text.substring(0, 4000),
        voice: persona?.voice || 'alloy',
        personaId: persona?.id
      });
      
      if (!response.ok) {
        setLoadingTTSIndex(null);
        toast({
          title: "Voice unavailable",
          description: "Unable to generate voice response. Please try again.",
          variant: "destructive"
        });
        return;
      }
      
      const data = await response.json();
      
      if (!data.audio) {
        setLoadingTTSIndex(null);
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
        setPlayingMessageIndex(null);
        setIsSpeaking(false);
        URL.revokeObjectURL(audioUrl);
      };
      
      audio.onerror = () => {
        setPlayingMessageIndex(null);
        setIsSpeaking(false);
        URL.revokeObjectURL(audioUrl);
        toast({
          title: "Audio playback error",
          description: "Failed to play the audio response.",
          variant: "destructive"
        });
      };
      
      setLoadingTTSIndex(null);
      setPlayingMessageIndex(messageIndex);
      setIsSpeaking(true);
      audio.play();
    } catch (error) {
      console.error('TTS error:', error);
      setLoadingTTSIndex(null);
      setIsSpeaking(false);
      toast({
        title: "Voice unavailable",
        description: "Unable to generate voice response. Please try again.",
        variant: "destructive"
      });
    }
  }, [playingMessageIndex, persona?.voice, persona?.id, toast]);

  useEffect(() => {
    // Skip auto-TTS only when HeyGen video is actively connected (it handles its own speech)
    // When useVideoAvatar is true but no session, we use 2D fallback with TTS
    if (!autoTTS || isLoading || streamingSessionId) return;
    
    let lastAssistantIndex = -1;
    for (let i = messages.length - 1; i >= 0; i--) {
      if (messages[i].role === 'assistant') {
        lastAssistantIndex = i;
        break;
      }
    }
    
    if (lastAssistantIndex === -1) return;
    if (lastAssistantIndex <= lastProcessedMessageIndexRef.current) return;
    
    const lastMessage = messages[lastAssistantIndex];
    let content = lastMessage.content;
    try {
      const parsed = JSON.parse(lastMessage.content);
      content = parsed.reply;
    } catch (e) {}
    
    if (content && content.trim()) {
      lastProcessedMessageIndexRef.current = lastAssistantIndex;
      
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current = null;
        setPlayingMessageIndex(null);
        setIsSpeaking(false);
      }
      
      setTimeout(() => {
        playTTS(content, lastAssistantIndex);
      }, 300);
    }
  }, [messages, autoTTS, isLoading, streamingSessionId, playTTS]);

  useEffect(() => {
    return () => {
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current = null;
      }
    };
  }, []);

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

  // Derive track from roleplay first, then persona, then default to k12
  const roleplayTrack = roleplay?.track || persona?.track || "k12";
  const isEnterprise = roleplayTrack === "enterprise";
  
  // Default MEDDIC/MEDDPIC status based on track
  const defaultMeddic = isEnterprise ? {
    metrics: false,
    economic_buyer: false,
    decision_criteria: false,
    decision_process: false,
    paper_process: false,
    identify_pain: false,
    champion: false,
  } : {
    metrics: false,
    economic_buyer: false,
    decision_criteria: false,
    decision_process: false,
    identify_pain: false,
    champion: false,
  };
  
  const currentMeddic = roleplay?.meddicStatus || meddicStatus || defaultMeddic;
  
  // Use track-specific letters for chart data
  const trackLetters = isEnterprise ? MEDDPIC_LETTERS : MEDDIC_LETTERS;
  const chartData = trackLetters.map(item => ({
    subject: item.label,
    A: currentMeddic[item.key] ? 100 : 0,
    fullMark: 100,
  }));

  const chartKey = trackLetters.map(item => currentMeddic[item.key] ? '1' : '0').join('');

  // Generate coaching tips based on persona's subject matter
  const getCoachingTips = (): string[] => {
    const bp = persona?.blueprintPersona;
    
    // If we have custom persona data, generate relevant tips
    if (bp) {
      const tips: string[] = [];
      
      // Tips based on pain points
      if (bp.painPoints && bp.painPoints.length > 0) {
        const painPoint = bp.painPoints[0];
        tips.push(`Explore their concern about "${painPoint}" - ask how it impacts their daily operations.`);
        if (bp.painPoints.length > 1) {
          tips.push(`Dig deeper into their challenges. Ask: "How does ${bp.painPoints[1]} affect your team?"`);
        }
      }
      
      // Tips based on hidden pain
      if (bp.hiddenPain) {
        tips.push(`Look for the underlying issue: "${bp.hiddenPain}" - probe gently to uncover this.`);
      }
      
      // Tips based on objections
      if (bp.objections && bp.objections.length > 0) {
        tips.push(`Be ready to address their concern about: "${bp.objections[0]}"`);
        if (bp.objections.length > 1) {
          tips.push(`They may also worry about "${bp.objections[1]}" - have your response ready.`);
        }
      }
      
      // Tips based on motivations
      if (bp.motivations) {
        tips.push(`Connect your solution to what drives them: "${bp.motivations}"`);
      }
      
      // Tips based on industry
      if (bp.industry) {
        tips.push(`Consider ${bp.industry}-specific challenges they might be facing.`);
      }
      
      // Tips based on role
      if (bp.role) {
        tips.push(`As a ${bp.role}, they likely care about team performance and efficiency.`);
      }
      
      // Add some general discovery tips
      tips.push("Ask open-ended questions to understand their decision-making process.");
      tips.push("Quantify the impact - ask about specific metrics they track.");
      
      return tips.length > 0 ? tips : [
        "Ask open-ended questions to uncover their real needs.",
        "Listen carefully and build on what they share.",
        "Focus on understanding before proposing solutions.",
      ];
    }
    
    // Default track-specific coaching tips
    const baseCoachingTips = [
      "Try asking about their budget timeline to uncover the Economic Buyer.",
      "Quantify the impact - ask about specific metrics they track.",
      "Explore who else needs to approve this decision.",
      "Dig deeper into what's causing them the most pain right now.",
    ];
    
    // Add enterprise-specific tip for Paper Process
    return isEnterprise 
      ? [...baseCoachingTips, "Ask about their contract review process and procurement timeline."]
      : baseCoachingTips;
  };

  const coachingTips = getCoachingTips();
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
      className="flex h-[calc(100vh-2rem)] md:h-[calc(100vh-3rem)] bg-background rounded-lg shadow-2xl border border-border/30 overflow-hidden"
    >
      <SentimentGauges sentiment={sentiment} closeProbability={closeProbability} />
      
      <div className="flex flex-col flex-1 min-w-0">
        <div className="p-3 md:p-4 border-b border-border/30 bg-card/30 flex justify-between items-center gap-4">
          <div className="flex items-center gap-3 md:gap-4">
            <EnsoHUD status={currentMeddic} track={roleplay?.track} />
            {!useVideoAvatar && (
              <Avatar className="w-10 h-10 flex-shrink-0 ml-2" data-testid="avatar-persona-chat">
                <AvatarImage 
                  src={getStaticAvatarForPersona(persona?.blueprintPersona || persona)} 
                  alt={persona?.name || persona?.title || 'Persona'} 
                />
                <AvatarFallback>
                  <Bot className="w-5 h-5 text-muted-foreground" />
                </AvatarFallback>
              </Avatar>
            )}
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

            const isPlaying = playingMessageIndex === idx;
            const isLoadingTTS = loadingTTSIndex === idx;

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
                    absolute -bottom-5 w-7 h-7 rounded-full flex items-center justify-center text-xs border-2 border-background overflow-hidden
                    ${msg.role === "user" 
                      ? "right-0 bg-primary text-primary-foreground" 
                      : "left-0 bg-card text-foreground border-border"}
                  `}>
                    {msg.role === "user" ? (
                      <User className="w-3.5 h-3.5" />
                    ) : (
                      <img src={getStaticAvatarForPersona(persona?.blueprintPersona || persona)} alt={persona?.name || "AI"} className="w-full h-full object-cover rounded-full" />
                    )}
                  </div>

                  <div className="text-sm leading-relaxed whitespace-pre-wrap">
                    {content}
                  </div>
                  
                  {msg.role === "assistant" && content && (
                    <div className="mt-3 pt-2 border-t border-border/30 flex items-center justify-end">
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-7 w-7"
                            onClick={() => playTTS(content, idx)}
                            disabled={isLoadingTTS}
                            data-testid={`button-play-tts-${idx}`}
                          >
                            {isLoadingTTS ? (
                              <Loader2 className="w-4 h-4 animate-spin" />
                            ) : isPlaying ? (
                              <Pause className="w-4 h-4" />
                            ) : (
                              <Volume2 className="w-4 h-4" />
                            )}
                          </Button>
                        </TooltipTrigger>
                        <TooltipContent>
                          {isPlaying ? "Stop playback" : "Listen to response"}
                        </TooltipContent>
                      </Tooltip>
                    </div>
                  )}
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
                    onClick={() => window.location.href = '/dashboard'}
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
          <input
            type="file"
            ref={fileInputRef}
            onChange={handleFileUpload}
            accept=".pdf,.doc,.docx,.ppt,.pptx,.png,.jpg,.jpeg"
            className="hidden"
            data-testid="input-file-upload"
          />
          <Button 
            type="button"
            size="icon"
            variant="outline"
            onClick={() => fileInputRef.current?.click()}
            disabled={isLoading || isFinished || isUploading}
            className="flex-shrink-0"
            data-testid="button-upload-document"
            title="Upload a file (PDF, DOC, PPT, PNG, JPG)"
          >
            {isUploading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Paperclip className="w-4 h-4" />}
          </Button>
          <div className="relative flex-1">
            <Input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={isFinished ? "Session complete" : isListening ? "Listening..." : "Type your response..."}
              className={`
                pr-24 py-6 rounded-lg bg-background border-border/50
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
          </div>
        </form>

        {uploadedDocs.length > 0 && (
          <div className="flex flex-wrap gap-2 mt-2 max-w-4xl mx-auto">
            {uploadedDocs.map((doc, idx) => (
              <Badge key={idx} variant="secondary" className="text-xs gap-1">
                <FileText className="w-3 h-3" />
                {doc.filename}
              </Badge>
            ))}
          </div>
        )}

        {!isFinished && messages.length > 0 && (
          <div className="flex flex-col items-center justify-center gap-2 mt-3">
            {discoveryProgress && discoveryProgress.total > 0 && (
              <div className="flex items-center gap-2 px-3 py-1.5 bg-muted/50 rounded-full text-xs">
                <Target className="w-3.5 h-3.5 text-primary" />
                <span className="text-muted-foreground">Discovery:</span>
                <span className={`font-medium ${discoveryProgress.canFinish ? 'text-green-600 dark:text-green-400' : 'text-amber-600 dark:text-amber-400'}`}>
                  {discoveryProgress.matched}/{discoveryProgress.required}
                </span>
                {discoveryProgress.canFinish && (
                  <CheckCircle2 className="w-3.5 h-3.5 text-green-500" />
                )}
              </div>
            )}
            <div className="relative">
              <AnimatePresence>
                {frictionTooltip && (
                  <motion.div
                    initial={{ opacity: 0, y: 5 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: 5 }}
                    className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 px-3 py-2 bg-destructive text-destructive-foreground text-xs font-medium rounded-md shadow-lg whitespace-nowrap z-10"
                  >
                    <div className="absolute top-full left-1/2 -translate-x-1/2 w-0 h-0 border-l-4 border-r-4 border-t-4 border-transparent border-t-destructive" />
                    {frictionTooltip}
                  </motion.div>
                )}
              </AnimatePresence>
              <motion.div
                animate={frictionShake ? { x: [0, -8, 8, -8, 8, 0], transition: { duration: 0.5 } } : {}}
              >
                <Button
                  variant="destructive"
                  size="sm"
                  onClick={() => {
                    if (!canFinish) return;
                    if (handleFrictionCheck()) {
                      onSendMessage("/end");
                    }
                  }}
                  disabled={isLoading}
                  className={`gap-1.5 text-xs ${!canFinish ? 'opacity-60' : ''}`}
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
              </motion.div>
            </div>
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
      </div>

      {useVideoAvatar && (
        <div className="hidden lg:flex flex-col w-80 xl:w-96 border-l border-border/30 bg-card/30">
          <div className="p-4 border-b border-border/30">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-semibold text-foreground flex items-center gap-2">
                <Video className="w-4 h-4 text-primary" />
                Video Avatar
              </h3>
              <div className="flex items-center gap-1">
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button
                      variant={autoTTS ? "default" : "ghost"}
                      size="sm"
                      onClick={() => {
                        setAutoTTS(!autoTTS);
                        if (autoTTS && audioRef.current) {
                          audioRef.current.pause();
                          audioRef.current = null;
                          setPlayingMessageIndex(null);
                          setIsSpeaking(false);
                        }
                      }}
                      className="h-7 px-2"
                      data-testid="button-toggle-auto-tts"
                    >
                      {autoTTS ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent>
                    {autoTTS ? "Auto-voice enabled" : "Auto-voice disabled"}
                  </TooltipContent>
                </Tooltip>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setUseVideoAvatar(false)}
                  className="h-7 text-xs"
                  data-testid="button-disable-video"
                >
                  <X className="w-3 h-3 mr-1" />
                  Hide
                </Button>
              </div>
            </div>
            <StreamingAvatar
              personaRole={persona?.blueprintPersona?.archetype || persona?.role_in_meddic || "default"}
              personaName={persona?.name}
              blueprintId={roleplay?.blueprintId}
              region={roleplay?.region}
              vertical={roleplay?.vertical}
              gender={(persona?.blueprintPersona?.gender || persona?.gender || "female") as "male" | "female"}
              aiResponse={latestAiResponse || undefined}
              onSessionStart={(sessionId) => setStreamingSessionId(sessionId)}
              onSessionEnd={() => setStreamingSessionId(null)}
              discoveryProgress={discoveryProgress ? {
                matched: discoveryProgress.matched,
                required: discoveryProgress.required,
                canFinish: discoveryProgress.canFinish
              } : undefined}
              showSuccessAnimation={showSuccessAnimation}
              fallbackAvatar={getStaticAvatarForPersona(persona?.blueprintPersona || persona)}
              isSpeaking={isSpeaking}
              isMasterOrg={roleplay?.organizationId === 1}
              autoStartOnEngage={true}
              hasUserEngaged={messages.some(m => m.role === "user")}
            />
          </div>
          
          <div className="p-4 flex-1 overflow-y-auto">
            <div className="space-y-4">
              <div className="relative">
                <div className="flex justify-center">
                  <EnsoHUD status={currentMeddic} track={roleplay?.track} />
                </div>
              </div>
              
              <div className="space-y-2">
                <h4 className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Session Info</h4>
                <div className="space-y-1.5">
                  <div className="flex justify-between text-sm">
                    <span className="text-muted-foreground">Persona</span>
                    <span className="font-medium text-foreground">{persona?.name || "Unknown"}</span>
                  </div>
                  <div className="flex justify-between text-sm">
                    <span className="text-muted-foreground">Track</span>
                    <Badge variant="outline" className="text-xs">
                      {roleplay?.track === "enterprise" ? "MEDDPIC" : roleplay?.track === "custom" ? "Custom" : "MEDDIC"}
                    </Badge>
                  </div>
                  <div className="flex justify-between text-sm">
                    <span className="text-muted-foreground">Messages</span>
                    <span className="font-medium text-foreground">{messages.length}</span>
                  </div>
                  {discoveryProgress && (
                    <div className="flex justify-between text-sm">
                      <span className="text-muted-foreground">Discovery</span>
                      <span className={`font-medium ${discoveryProgress.canFinish ? "text-green-500" : "text-amber-500"}`}>
                        {discoveryProgress.matched}/{discoveryProgress.required}
                      </span>
                    </div>
                  )}
                </div>
              </div>

              {persona?.blueprintPersona?.archetype && (
                <div className="p-3 bg-muted/50 rounded-lg border border-border/30">
                  <p className="text-xs font-medium text-muted-foreground uppercase mb-1">Persona Type</p>
                  <p className="text-sm font-semibold text-foreground">{persona.blueprintPersona.archetype}</p>
                </div>
              )}

              {currentTip && (
                <div className="p-3 bg-primary/5 rounded-lg border border-primary/20">
                  <div className="flex items-start gap-2">
                    <Lightbulb className="w-4 h-4 text-primary flex-shrink-0 mt-0.5" />
                    <p className="text-xs text-foreground leading-relaxed">{currentTip}</p>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </motion.div>
  );
}
