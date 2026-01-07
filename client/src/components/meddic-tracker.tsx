import { Check, Circle, Lock } from "lucide-react";
import { motion } from "framer-motion";

type MeddicKey = 
  | "metrics"
  | "economic_buyer"
  | "decision_criteria"
  | "decision_process"
  | "paper_process"
  | "identify_pain"
  | "champion";

interface MeddicTrackerProps {
  status: Record<string, boolean>;
  track?: "k12" | "enterprise";
}

const MEDDIC_LABELS: Record<MeddicKey, { label: string; desc: string }> = {
  metrics: { 
    label: "Metrics", 
    desc: "Quantifiable impact of the solution" 
  },
  economic_buyer: { 
    label: "Economic Buyer", 
    desc: "Who has the budget authority?" 
  },
  decision_criteria: { 
    label: "Decision Criteria", 
    desc: "Technical/Vendor requirements" 
  },
  decision_process: { 
    label: "Decision Process", 
    desc: "Steps to get the deal signed" 
  },
  paper_process: {
    label: "Paper Process",
    desc: "Contract, legal, and procurement steps"
  },
  identify_pain: { 
    label: "Identify Pain", 
    desc: "Problem causing financial loss" 
  },
  champion: { 
    label: "Champion", 
    desc: "Internal seller/advocate" 
  }
};

// K-12 uses MEDDIC (6 elements), Enterprise uses MEDDPIC (7 elements with Paper Process)
const MEDDIC_KEYS: MeddicKey[] = ["metrics", "economic_buyer", "decision_criteria", "decision_process", "identify_pain", "champion"];
const MEDDPIC_KEYS: MeddicKey[] = ["metrics", "economic_buyer", "decision_criteria", "decision_process", "paper_process", "identify_pain", "champion"];

export function MeddicTracker({ status, track = "k12" }: MeddicTrackerProps) {
  const keys = track === "enterprise" ? MEDDPIC_KEYS : MEDDIC_KEYS;
  const frameworkName = track === "enterprise" ? "MEDDPIC" : "MEDDIC";
  const completedCount = keys.filter(key => status[key]).length;
  const totalCount = keys.length;
  const progress = (completedCount / totalCount) * 100;

  return (
    <div className="bg-card rounded-2xl shadow-sm border border-border/50 h-full flex flex-col overflow-hidden">
      <div className="p-6 border-b border-border/50 bg-muted/20">
        <div className="flex items-center justify-between mb-2">
          <h3 className="font-display font-bold text-lg">{frameworkName} Score</h3>
          <span className="text-sm font-mono font-medium bg-primary/10 text-primary px-2 py-1 rounded-md">
            {completedCount}/{totalCount}
          </span>
        </div>
        <div className="h-2 w-full bg-muted rounded-full overflow-hidden">
          <motion.div 
            className="h-full bg-primary"
            initial={{ width: 0 }}
            animate={{ width: `${progress}%` }}
            transition={{ duration: 0.5, ease: "easeOut" }}
          />
        </div>
      </div>
      
      <div className="flex-1 overflow-y-auto p-4 space-y-3 custom-scrollbar">
        {keys.map((key) => {
          const isDone = status[key] || false;
          const info = MEDDIC_LABELS[key];
          
          return (
            <motion.div
              key={key}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              className={`
                group p-4 rounded-xl border transition-all duration-300
                ${isDone 
                  ? "bg-green-50/50 border-green-200 shadow-sm" 
                  : "bg-background border-border/50 hover:border-border hover:shadow-md"}
              `}
            >
              <div className="flex items-start gap-3">
                <div className={`
                  mt-0.5 rounded-full p-1 transition-colors duration-300
                  ${isDone ? "bg-green-500 text-white" : "bg-muted text-muted-foreground"}
                `}>
                  {isDone ? <Check className="w-3.5 h-3.5 stroke-[3]" /> : <Circle className="w-3.5 h-3.5" />}
                </div>
                <div>
                  <h4 className={`
                    text-sm font-bold font-display
                    ${isDone ? "text-green-900" : "text-foreground"}
                  `}>
                    {info.label}
                  </h4>
                  <p className="text-xs text-muted-foreground mt-1 leading-relaxed">
                    {info.desc}
                  </p>
                </div>
              </div>
            </motion.div>
          );
        })}
      </div>
    </div>
  );
}
