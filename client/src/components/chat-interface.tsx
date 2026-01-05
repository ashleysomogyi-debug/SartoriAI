import { useState, useRef, useEffect } from "react";
import { Send, Bot, User, Loader2, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import { motion, AnimatePresence } from "framer-motion";
import { type ChatMessage } from "@shared/schema";

interface ChatInterfaceProps {
  messages: ChatMessage[];
  onSendMessage: (msg: string) => void;
  isLoading: boolean;
}

export function ChatInterface({ messages, onSendMessage, isLoading }: ChatInterfaceProps) {
  const [input, setInput] = useState("");
  const scrollRef = useRef<HTMLDivElement>(null);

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

  return (
    <div className="flex flex-col h-[calc(100vh-2rem)] md:h-[calc(100vh-3rem)] bg-white rounded-2xl shadow-xl border border-border/50 overflow-hidden relative">
      {/* Header */}
      <div className="p-4 md:p-6 border-b border-border/50 bg-white/80 backdrop-blur-sm z-10 flex justify-between items-center">
        <div>
          <h2 className="text-xl font-display font-bold text-slate-800 flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-green-500 animate-pulse"></span>
            District CTO Roleplay
          </h2>
          <p className="text-sm text-slate-500">Persuade the skeptic. Qualify the deal.</p>
        </div>
        <div className="hidden sm:flex items-center gap-2 text-xs font-medium text-slate-400 bg-slate-50 px-3 py-1.5 rounded-full border border-slate-100">
          <Sparkles className="w-3.5 h-3.5 text-accent" />
          <span>AI Persona Active</span>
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
          {messages.map((msg, idx) => (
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
                  {msg.content}
                </div>
              </div>
            </motion.div>
          ))}
        </AnimatePresence>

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
            placeholder="Type your response..."
            className="
              pr-14 py-6 rounded-xl border-slate-200 bg-slate-50 
              focus:bg-white focus:ring-4 focus:ring-primary/10 transition-all shadow-inner
              text-base
            "
            disabled={isLoading}
          />
          <Button 
            type="submit" 
            size="icon"
            disabled={!input.trim() || isLoading}
            className="
              absolute right-2 top-1/2 -translate-y-1/2
              h-10 w-10 rounded-lg shadow-lg shadow-primary/20
              hover:scale-105 active:scale-95 transition-all duration-200
            "
          >
            {isLoading ? <Loader2 className="w-5 h-5 animate-spin" /> : <Send className="w-5 h-5" />}
          </Button>
        </form>
        <p className="text-center text-xs text-muted-foreground mt-3 font-medium">
          Practice identifying the <span className="text-primary">Economic Buyer</span> and uncover <span className="text-primary">Pain Points</span>.
        </p>
      </div>
    </div>
  );
}
