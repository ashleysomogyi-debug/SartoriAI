import { useState, useRef, useEffect, useCallback } from "react";
import { Send, Bot, User, Loader2, Sparkles, Trophy, Lightbulb, Check, Lock, Flag, RefreshCw, Mic, MicOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import { motion, AnimatePresence } from "framer-motion";
import { type ChatMessage } from "@shared/schema";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Radar, RadarChart, PolarGrid, PolarAngleAxis, PolarRadiusAxis, ResponsiveContainer } from "recharts";
import { useToast } from "@/hooks/use-toast";

interface ChatInterfaceProps {
  messages: ChatMessage[];
  onSendMessage: (msg: string) => void;
  isLoading: boolean;
  meddicStatus?: any;
  roleplay?: any;
}

export function ChatInterface({ messages, onSendMessage, isLoading, meddicStatus, roleplay }: ChatInterfaceProps) {
  const [input, setInput] = useState("");
  const [isFinished, setIsFinished] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const recognitionRef = useRef<any>(null);
  const { toast } = useToast();

  // Check for browser speech recognition support
  const speechSupported = typeof window !== 'undefined' && 
    ('SpeechRecognition' in window || 'webkitSpeechRecognition' in window);

  // Initialize speech recognition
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
      
      // Update input with final or interim transcript
      if (finalTranscript) {
        setInput(prev => prev + finalTranscript);
      } else if (interimTranscript) {
        // Show interim results in a temporary way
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

  // Update isFinished when roleplay state indicates session was manually ended
  useEffect(() => {
    if (roleplay?.score !== null && roleplay?.score > 0 && roleplay?.feedback && roleplay.feedback.length > 10) {
      setIsFinished(true);
    }
  }, [roleplay?.score, roleplay?.feedback]);

  // Auto-scroll to bottom
  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, isLoading]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (input.trim() && !isLoading) {
      onSendMessage(input);
      setInput("");
    }
  };

  // Get the current MEDDIC status from roleplay prop to ensure fresh data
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

  // Create a unique key for the chart based on MEDDIC status to force re-render
  const chartKey = Object.values(currentMeddic).map(v => v ? '1' : '0').join('');

  return (
    <div className="flex flex-col h-[calc(100vh-2rem)] md:h-[calc(100vh-3rem)] bg-white rounded-2xl shadow-xl border border-border/50 overflow-hidden relative">
      {/* Header */}
      <div className="p-4 md:p-6 border-b border-border/50 bg-white/80 backdrop-blur-sm z-10 flex justify-between items-center">
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 rounded-full bg-indigo-100 flex items-center justify-center text-indigo-600 border border-indigo-200">
            <User className="w-6 h-6" />
          </div>
          <div>
            <h2 className="text-xl font-display font-bold text-slate-800 flex items-center gap-2">
              <span className={`w-2 h-2 rounded-full animate-pulse ${isFinished ? "bg-slate-300" : "bg-green-500"}`}></span>
              {roleplay?.persona || "Roleplay Session"}
            </h2>
            <p className="text-sm text-slate-500 font-medium">B2B EdTech Decision Maker</p>
          </div>
        </div>
        <div className="hidden sm:flex items-center gap-2 text-xs font-medium text-slate-400 bg-slate-50 px-3 py-1.5 rounded-full border border-slate-100">
          <Sparkles className="w-3.5 h-3.5 text-indigo-500" />
          <span>{isFinished ? "Audit Complete" : "AI Simulation Active"}</span>
        </div>
      </div>

      {/* Messages Area */}
      <div 
        ref={scrollRef}
        className="flex-1 overflow-y-auto p-4 md:p-6 space-y-6 bg-slate-50/50 scroll-smooth custom-scrollbar"
      >
        {messages.length === 0 && (
          <div className="h-full flex flex-col items-center justify-center text-center p-8 opacity-50">
            <Bot className="w-16 h-16 text-slate-300 mb-4" />
            <p className="text-lg font-medium text-slate-600">Start the conversation</p>
            <p className="text-sm text-slate-400 max-w-xs">
              "Hello, thanks for taking the time to meet. I understand you're looking into new curriculum solutions?"
            </p>
          </div>
        )}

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
                initial={{ opacity: 0, y: 20, scale: 0.95 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                transition={{ duration: 0.3 }}
                className={`flex ${msg.role === "user" ? "justify-end" : "justify-start"}`}
              >
                <div className={`
                  max-w-[85%] md:max-w-[75%] rounded-2xl p-4 md:p-5 shadow-sm relative group
                  ${msg.role === "user" 
                    ? "bg-primary text-primary-foreground rounded-br-none" 
                    : "bg-white text-slate-800 border border-slate-100 rounded-bl-none"}
                `}>
                  {/* Avatar Icon */}
                  <div className={`
                    absolute -bottom-6 w-8 h-8 rounded-full flex items-center justify-center border-2 border-white shadow-sm text-xs
                    ${msg.role === "user" 
                      ? "right-0 bg-slate-800 text-white" 
                      : "left-0 bg-indigo-100 text-indigo-600"}
                  `}>
                    {msg.role === "user" ? <User className="w-4 h-4" /> : <Bot className="w-4 h-4" />}
                  </div>

                  <div className="text-sm md:text-base leading-relaxed whitespace-pre-wrap font-sans">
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
            <Card className="p-8 bg-gradient-to-br from-slate-900 to-indigo-950 text-white border-none shadow-2xl rounded-3xl overflow-hidden relative">
              <Sparkles className="absolute top-[-20px] right-[-20px] w-32 h-32 text-white/5 rotate-12" />
              <div className="relative z-10 space-y-6">
                <div className="flex items-center justify-between">
                  <h3 className="text-2xl font-display font-bold flex items-center gap-3">
                    <Trophy className="text-amber-400 w-8 h-8" />
                    MEDDIC Audit
                  </h3>
                  <div className="text-right">
                    <p className="text-sm font-medium text-slate-400 uppercase tracking-widest">Total Score</p>
                    <p className="text-4xl font-black text-primary-foreground">{roleplay?.score}%</p>
                  </div>
                </div>
                
                <div className="grid grid-cols-1 md:grid-cols-2 gap-8 items-center">
                  <div className="h-[300px] w-full bg-white/5 rounded-3xl p-4 border border-white/10">
                    <ResponsiveContainer key={chartKey} width="100%" height="100%">
                      <RadarChart cx="50%" cy="50%" outerRadius="80%" data={chartData}>
                        <PolarGrid stroke="#ffffff20" />
                        <PolarAngleAxis dataKey="subject" tick={{ fill: '#94a3b8', fontSize: 10 }} />
                        <PolarRadiusAxis angle={30} domain={[0, 100]} tick={false} axisLine={false} />
                        <Radar
                          name="MEDDIC"
                          dataKey="A"
                          stroke="#6366f1"
                          fill="#6366f1"
                          fillOpacity={0.6}
                        />
                      </RadarChart>
                    </ResponsiveContainer>
                  </div>

                  <div className="space-y-4">
                    <div className="grid grid-cols-2 gap-3">
                      {Object.entries(currentMeddic).map(([key, done]: [string, any]) => (
                        <div key={key} className={`p-4 rounded-2xl border ${done ? 'bg-green-500/20 border-green-500/50' : 'bg-white/5 border-white/10'}`}>
                          <p className="text-[10px] uppercase tracking-wider text-slate-400 mb-1">{key.replace('_', ' ')}</p>
                          <div className="flex items-center justify-between">
                            <span className="font-bold text-sm">{done ? 'Qualified' : 'Missing'}</span>
                            {done ? <Check className="w-4 h-4 text-green-400" /> : <Lock className="w-4 h-4 text-slate-500" />}
                          </div>
                        </div>
                      ))}
                    </div>

                    <div className="bg-white/10 p-6 rounded-2xl border border-white/10">
                      <p className="font-bold text-sm text-indigo-300 mb-2 flex items-center gap-2">
                        <Lightbulb className="w-4 h-4" />
                        Strategic Advice
                      </p>
                      <p className="text-sm text-slate-200 leading-relaxed italic">
                        "{roleplay?.feedback}"
                      </p>
                    </div>
                  </div>
                </div>

                <div className="flex flex-col gap-3">
                  <Button 
                    onClick={() => setIsFinished(false)}
                    className="w-full py-6 rounded-xl bg-primary text-primary-foreground font-bold"
                    data-testid="button-resume-conversation"
                  >
                    <RefreshCw className="w-5 h-5 mr-2" />
                    Resume Conversation
                  </Button>
                  <Button 
                    onClick={() => window.location.href = '/'}
                    variant="outline"
                    className="w-full py-6 rounded-xl font-bold"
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
            <div className="bg-white border border-slate-100 rounded-2xl rounded-bl-none p-4 shadow-sm flex items-center gap-2 ml-2">
              <span className="w-2 h-2 bg-slate-400 rounded-full animate-bounce [animation-delay:-0.3s]"></span>
              <span className="w-2 h-2 bg-slate-400 rounded-full animate-bounce [animation-delay:-0.15s]"></span>
              <span className="w-2 h-2 bg-slate-400 rounded-full animate-bounce"></span>
            </div>
          </motion.div>
        )}
        
        {/* Spacer for bottom input */}
        <div className="h-4" />
      </div>

      {/* Input Area */}
      <div className="p-4 md:p-6 bg-white border-t border-border/50 z-10">
        <form 
          onSubmit={handleSubmit}
          className="relative flex items-center gap-3 max-w-4xl mx-auto"
        >
          <Input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={isFinished ? "Session finished" : isListening ? "Listening..." : "Type or use voice..."}
            className={`
              pr-28 py-6 rounded-xl border-slate-200 bg-slate-50 
              focus:bg-white focus:ring-4 focus:ring-primary/10 transition-all shadow-inner
              text-base
              ${isListening ? 'ring-2 ring-red-400 bg-red-50/50' : ''}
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
                className={`
                  h-10 w-10 rounded-lg transition-all duration-200
                  ${isListening ? 'animate-pulse' : ''}
                `}
                data-testid="button-voice-input"
              >
                {isListening ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
              </Button>
            )}
            <Button 
              type="submit" 
              size="icon"
              disabled={!input.trim() || isLoading || isFinished}
              className="
                h-10 w-10 rounded-lg shadow-lg shadow-primary/20
                hover:scale-105 active:scale-95 transition-all duration-200
              "
              data-testid="button-send-message"
            >
              {isLoading ? <Loader2 className="w-5 h-5 animate-spin" /> : <Send className="w-5 h-5" />}
            </Button>
          </div>
        </form>
        {!isFinished && messages.length > 0 && (
          <div className="flex items-center justify-center gap-3 mt-3 flex-wrap">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => onSendMessage("Continue the conversation. Ask me another MEDDIC question.")}
              disabled={isLoading}
              className="gap-1.5 text-xs"
              data-testid="button-continue-dialogue"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Continue Dialogue
            </Button>
            <Button
              variant="destructive"
              size="sm"
              onClick={() => onSendMessage("/end")}
              disabled={isLoading}
              className="gap-1.5 text-xs"
              data-testid="button-complete-simulation"
            >
              <Flag className="w-3.5 h-3.5" />
              Complete Simulation
            </Button>
          </div>
        )}
        {!isFinished && messages.length === 0 && (
          <p className="text-center text-xs text-muted-foreground mt-3 font-medium">
            Practice identifying the <span className="text-primary">Economic Buyer</span> and uncover <span className="text-primary">Pain Points</span>.
          </p>
        )}
      </div>
    </div>
  );
}
