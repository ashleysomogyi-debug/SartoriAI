import { useEffect, useRef } from "react";
import { useRoute } from "wouter";
import { useRoleplay, useChat } from "@/hooks/use-roleplays";
import Layout from "@/components/layout";
import { ChatInterface } from "@/components/chat-interface";
import { MeddicTracker } from "@/components/meddic-tracker";
import { Loader2, AlertCircle, Trophy } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { type ChatMessage } from "@shared/schema";
import { motion } from "framer-motion";

export default function RoleplayPage() {
  const [, params] = useRoute("/roleplay/:id");
  const id = params?.id ? parseInt(params.id) : null;
  
  const { data: roleplay, isLoading, error } = useRoleplay(id);
  const chatMutation = useChat();
  const { toast } = useToast();

  const handleSendMessage = (content: string) => {
    if (!id) return;
    chatMutation.mutate({ id, message: content });
  };

  if (isLoading) {
    return (
      <Layout>
        <div className="h-screen flex items-center justify-center bg-slate-50">
          <div className="text-center space-y-4">
            <Loader2 className="w-12 h-12 text-primary animate-spin mx-auto" />
            <p className="text-slate-500 font-medium">Loading session...</p>
          </div>
        </div>
      </Layout>
    );
  }

  if (error || !roleplay) {
    return (
      <Layout>
        <div className="h-screen flex items-center justify-center p-6">
          <div className="bg-destructive/5 border border-destructive/20 p-8 rounded-2xl max-w-md text-center">
            <AlertCircle className="w-12 h-12 text-destructive mx-auto mb-4" />
            <h2 className="text-xl font-bold text-destructive mb-2">Failed to load session</h2>
            <p className="text-muted-foreground">The roleplay session could not be found or there was a server error.</p>
          </div>
        </div>
      </Layout>
    );
  }

  // Cast messages to correct type safely
  const messages = (roleplay.messages || []) as ChatMessage[];
  
  // Ensure MEDDIC status is in the correct shape
  const meddicStatus = roleplay.meddicStatus || {
    metrics: false,
    economic_buyer: false,
    decision_criteria: false,
    decision_process: false,
    identify_pain: false,
    champion: false,
  };

  // Track-specific tips
  const isEnterprise = roleplay.track === "enterprise";
  const trackTips = {
    metricsTip: isEnterprise
      ? `In enterprise sales, "Metrics" mean hard ROI. Ask: "What's your current cost per employee for training, and what productivity gains would justify this investment?"`
      : `In school districts, "Metrics" aren't just about dollars. Ask: "How would a 5% increase in literacy scores impact your Title I funding next year?"`,
    coachTip: isEnterprise
      ? `"Enterprise deals often stall in procurement. Finding the Economic Buyer and understanding their fiscal year timeline is critical to closing before budget freeze."`
      : `"Don't forget to ask about the budget cycle early. Finding the Economic Buyer is key to closing before Q4."`,
  };

  return (
    <Layout>
      <div className="h-[calc(100vh-1rem)] md:h-screen p-2 md:p-6 lg:p-8 overflow-hidden">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 h-full">
          
          {/* Main Chat Area */}
          <div className="lg:col-span-8 h-full flex flex-col">
            <ChatInterface 
              messages={messages} 
              onSendMessage={handleSendMessage}
              isLoading={chatMutation.isPending}
              meddicStatus={meddicStatus}
              roleplay={roleplay}
            />
          </div>

          {/* Right Sidebar - MEDDIC Tracker */}
          <div className="hidden lg:flex lg:col-span-4 h-full flex-col">
            <MeddicTracker status={meddicStatus} />
            
            {/* Context Card */}
            <div className="mt-6 space-y-4">
              {meddicStatus.champion && (
                <motion.div 
                  initial={{ opacity: 0, scale: 0.9 }}
                  animate={{ opacity: 1, scale: 1 }}
                  className="bg-amber-50 border border-amber-200 p-4 rounded-2xl flex items-center gap-3"
                >
                  <div className="bg-amber-100 p-2 rounded-xl">
                    <Trophy className="w-5 h-5 text-amber-600" />
                  </div>
                  <div>
                    <h4 className="font-bold text-amber-900 text-sm">Champion Identified!</h4>
                    <p className="text-amber-700 text-xs">You've earned the "Trust Builder" badge.</p>
                  </div>
                </motion.div>
              )}

              {!meddicStatus.metrics && messages.length > 5 && (
                <motion.div 
                  initial={{ opacity: 0, x: 20 }}
                  animate={{ opacity: 1, x: 0 }}
                  className="bg-blue-50 dark:bg-blue-950/50 border border-blue-200 dark:border-blue-800 p-4 rounded-2xl"
                >
                  <h4 className="font-bold text-blue-900 dark:text-blue-100 text-sm flex items-center gap-2 mb-1">
                    <AlertCircle className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                    {isEnterprise ? "Enterprise ROI Tip" : "K-12 ROI Tip"}
                  </h4>
                  <p className="text-blue-700 dark:text-blue-300 text-xs leading-relaxed">
                    {trackTips.metricsTip}
                  </p>
                </motion.div>
              )}

              <div className="bg-slate-900 text-white p-6 rounded-2xl shadow-xl bg-[url('https://images.unsplash.com/photo-1557683316-973673baf926?auto=format&fit=crop&w=400&q=80')] bg-cover bg-center relative overflow-hidden group">
                <div className="absolute inset-0 bg-slate-900/90 group-hover:bg-slate-900/80 transition-all duration-500" />
                
                <div className="relative z-10">
                  <h3 className="font-display font-bold text-lg mb-2 text-white">Coach's Tip</h3>
                  <p className="text-slate-300 text-sm leading-relaxed">
                    {trackTips.coachTip}
                  </p>
                </div>
              </div>
            </div>
          </div>

        </div>
      </div>
    </Layout>
  );
}
