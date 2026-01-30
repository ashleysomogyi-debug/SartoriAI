import { useEffect, useState } from "react";
import { useRoute } from "wouter";
import { useRoleplay, useChat } from "@/hooks/use-roleplays";
import Layout from "@/components/layout";
import { ChatInterface } from "@/components/chat-interface";
import { Loader2, AlertCircle, Trophy, Lightbulb, Target } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { type ChatMessage, type DiscoveryProgress } from "@shared/schema";
import { motion } from "framer-motion";
import { Card } from "@/components/ui/card";
import personas from "@shared/personas.json";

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
}

interface Persona {
  id: string;
  name: string;
  title: string;
  track: string;
  avatar?: string;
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

export default function RoleplayPage() {
  const [, params] = useRoute("/roleplay/:id");
  const id = params?.id ? parseInt(params.id) : null;
  
  const { data: roleplay, isLoading, error } = useRoleplay(id);
  const chatMutation = useChat();
  const { toast } = useToast();
  const [currentPersona, setCurrentPersona] = useState<Persona | null>(null);
  const [discoveryProgress, setDiscoveryProgress] = useState<DiscoveryProgress | null>(null);

  useEffect(() => {
    if (roleplay?.persona) {
      const found = (personas as Persona[]).find(p => p.name === roleplay.persona);
      if (found) {
        // Attach blueprintPersona from roleplay response if available
        const personaWithBlueprint = {
          ...found,
          blueprintPersona: (roleplay as any).blueprintPersona || undefined,
        };
        setCurrentPersona(personaWithBlueprint);
      } else if ((roleplay as any).blueprintPersona) {
        // For custom tracks without personas.json match, create persona from blueprint data
        const bp = (roleplay as any).blueprintPersona;
        const customPersona: Persona = {
          id: `custom-${roleplay.blueprintId}`,
          name: bp.name || roleplay.persona,
          title: bp.title || roleplay.persona,
          track: 'custom',
          avatar: bp.imageUrl,
          role_in_meddic: 'Custom Target',
          vibe: 'professional',
          primary_pain: bp.painPoints?.[0] || '',
          how_to_play: 'Engage with empathy and discover their needs',
          meddic_focus: [],
          key_questions: [],
          fail_criteria: '',
          difficulty_multiplier: 1,
          blueprintPersona: bp,
        };
        setCurrentPersona(customPersona);
      }
    }
  }, [roleplay?.persona, (roleplay as any)?.blueprintPersona]);

  const handleSendMessage = (content: string) => {
    if (!id) return;
    chatMutation.mutate({ id, message: content }, {
      onSuccess: (data) => {
        if (data.discoveryProgress) {
          setDiscoveryProgress(data.discoveryProgress);
        }
      },
    });
  };

  if (isLoading) {
    return (
      <Layout>
        <div className="h-screen flex items-center justify-center">
          <motion.div 
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            className="text-center space-y-4"
          >
            <div className="relative">
              <Loader2 className="w-12 h-12 text-primary animate-spin mx-auto" />
              <div className="absolute inset-0 w-12 h-12 mx-auto rounded-full bg-primary/20 blur-xl" />
            </div>
            <p className="text-muted-foreground font-medium">Loading session...</p>
          </motion.div>
        </div>
      </Layout>
    );
  }

  if (error || !roleplay) {
    return (
      <Layout>
        <div className="h-screen flex items-center justify-center p-6">
          <motion.div 
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="bg-destructive/10 border border-destructive/30 p-8 rounded-lg max-w-md text-center"
          >
            <AlertCircle className="w-12 h-12 text-destructive mx-auto mb-4" />
            <h2 className="text-xl font-bold text-destructive mb-2">Failed to load session</h2>
            <p className="text-muted-foreground">The roleplay session could not be found or there was a server error.</p>
          </motion.div>
        </div>
      </Layout>
    );
  }

  const messages = (roleplay.messages || []) as ChatMessage[];
  
  const meddicStatus = roleplay.meddicStatus || {
    metrics: false,
    economic_buyer: false,
    decision_criteria: false,
    decision_process: false,
    identify_pain: false,
    champion: false,
  };

  const isEnterprise = roleplay.track === "enterprise";
  const isCustom = roleplay.track === "custom";
  
  // Generate tips based on persona's subject matter
  const getTrackTips = () => {
    // For custom tracks with persona data, use persona-relevant tips
    if (isCustom && currentPersona) {
      const personaPain = currentPersona.primary_pain || "their core challenges";
      return {
        metricsTip: `Focus on understanding their specific challenges. Ask: "How does ${personaPain} impact your team's performance or bottom line?"`,
        coachTip: `Listen actively to uncover their real priorities. The key is connecting your solution to what matters most to them.`,
      };
    }
    
    // Default track-specific tips
    return {
      metricsTip: isEnterprise
        ? `In enterprise sales, "Metrics" mean hard ROI. Ask: "What's your current cost per employee for training, and what productivity gains would justify this investment?"`
        : `In school districts, "Metrics" aren't just about dollars. Ask: "How would a 5% increase in literacy scores impact your Title I funding next year?"`,
      coachTip: isEnterprise
        ? `"Enterprise deals often stall in procurement. Finding the Economic Buyer and understanding their fiscal year timeline is critical to closing before budget freeze."`
        : `"Don't forget to ask about the budget cycle early. Finding the Economic Buyer is key to closing before Q4."`,
    };
  };
  
  const trackTips = getTrackTips();

  return (
    <Layout>
      <div className="h-[calc(100vh-1rem)] md:h-screen p-2 md:p-6 lg:p-8 overflow-hidden">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 lg:gap-6 h-full">
          
          <div className="lg:col-span-8 xl:col-span-9 h-full flex flex-col">
            <ChatInterface 
              messages={messages} 
              onSendMessage={handleSendMessage}
              isLoading={chatMutation.isPending}
              meddicStatus={meddicStatus}
              roleplay={roleplay}
              persona={currentPersona}
              discoveryProgress={discoveryProgress}
            />
          </div>

          <div className="hidden lg:flex lg:col-span-4 xl:col-span-3 h-full flex-col gap-4">
            {currentPersona && (
              <motion.div
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: 0.2 }}
              >
                <Card className="p-4 bg-card border-border/50">
                  <h4 className="text-xs uppercase tracking-widest text-muted-foreground font-medium mb-3">
                    Persona Intel
                  </h4>
                  <div className="space-y-3">
                    <div>
                      <p className="text-xs text-primary font-medium flex items-center gap-1.5 mb-1">
                        <Target className="w-3 h-3" />
                        Key Questions to Ask
                      </p>
                      <ul className="text-xs text-muted-foreground space-y-1">
                        {currentPersona.key_questions.slice(0, 3).map((q, i) => (
                          <li key={i} className="flex items-start gap-2">
                            <span className="text-primary/50">•</span>
                            <span>{q}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>
                </Card>
              </motion.div>
            )}
            
            {meddicStatus.champion && (
              <motion.div 
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
              >
                <Card className="p-4 bg-amber-500/10 border-amber-500/30">
                  <div className="flex items-center gap-3">
                    <div className="bg-amber-500/20 p-2 rounded-lg">
                      <Trophy className="w-5 h-5 text-amber-400" />
                    </div>
                    <div>
                      <h4 className="font-bold text-amber-400 text-sm">Champion Identified!</h4>
                      <p className="text-amber-300/70 text-xs">Trust Builder badge earned</p>
                    </div>
                  </div>
                </Card>
              </motion.div>
            )}

            {!meddicStatus.metrics && messages.length > 5 && (
              <motion.div 
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
              >
                <Card className="p-4 bg-primary/5 border-primary/20">
                  <h4 className="font-bold text-primary text-sm flex items-center gap-2 mb-2">
                    <AlertCircle className="w-4 h-4" />
                    {isEnterprise ? "Enterprise ROI Tip" : "K-12 ROI Tip"}
                  </h4>
                  <p className="text-muted-foreground text-xs leading-relaxed">
                    {trackTips.metricsTip}
                  </p>
                </Card>
              </motion.div>
            )}

            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.3 }}
            >
              <Card className="p-5 bg-gradient-to-br from-card to-secondary/50 border-border/50">
                <h3 className="font-bold text-sm mb-2 text-foreground flex items-center gap-2">
                  <Lightbulb className="w-4 h-4 text-amber-400" />
                  Coach's Tip
                </h3>
                <p className="text-muted-foreground text-xs leading-relaxed">
                  {trackTips.coachTip}
                </p>
              </Card>
            </motion.div>
          </div>

        </div>
      </div>
    </Layout>
  );
}
