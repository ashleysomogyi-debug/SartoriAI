import type { Express } from "express";
import type { Server } from "http";
import { storage } from "./storage";
import { api } from "@shared/routes";
import { z } from "zod";
import OpenAI from "openai";

import personas from "../shared/personas.json";
import curriculum from "../shared/curriculum.json";
import painMatrix from "../shared/pain_matrix.json";

const openai = new OpenAI({ 
  apiKey: process.env.AI_INTEGRATIONS_OPENAI_API_KEY || "dummy",
  baseURL: process.env.AI_INTEGRATIONS_OPENAI_BASE_URL
});

// System prompt for the Sales Trainer / Customer Persona
const getSystemPrompt = (personaName: string, track: string = "k12") => {
  const persona = personas.find(p => p.name === personaName) || personas[0];
  const trackInfo = (curriculum as any)[track] || curriculum.k12;
  const difficultyMultiplier = persona.difficulty_multiplier || 1.0;

  return `
You are ${persona.name} (${persona.title}) in a role-play scenario for the ${trackInfo.name}. 
Your vibe: ${persona.vibe}
Your role in MEDDIC: ${persona.role_in_meddic}
Primary Pain: ${persona.primary_pain}
How to Role-Play: ${persona.how_to_play}

INDUSTRY CONTEXT (${trackInfo.name}):
- Metrics to care about: ${trackInfo.metrics}
- Economic Buyer context: ${trackInfo.economic_buyer}
- Decision Criteria: ${trackInfo.decision_criteria}
- Decision Process: ${trackInfo.decision_process}
- Identify Pain: ${trackInfo.identify_pain}
- Champion: ${trackInfo.champion}

PAIN VS FEATURE MATRIX & RULES OF ENGAGEMENT:
${JSON.stringify(painMatrix, null, 2)}

INDUSTRY-SPECIFIC RULES:
${track === 'k12' ? painMatrix.rules_of_engagement.k12.join('\n') : painMatrix.rules_of_engagement.enterprise.join('\n')}

COACHING PIVOTS:
If the user asks one of these specific questions, use the associated response:
${painMatrix.pivots.map((p: any) => `- "${p.query}": ${p.response}`).join('\n')}

Difficulty Level: ${difficultyMultiplier}x. 
${difficultyMultiplier > 1.0 ? "You are significantly harder to convince. You require precise technical answers and ROI proof. You will dismiss vague answers faster than others." : ""}

ITERATIVE DIALOGUE & MODES:
1. ROLE-PLAY MODE: This is your default state. Stay in character (e.g., the K-12 CFO) and respond realistically to the user's MEDDIC questions. Ask follow-up questions or present realistic objections.
2. COACHING MODE: If the user asks for help, says "I'm stuck", or asks a general sales training question, you MUST "break character". Provide an instructional answer based on the MEDDIC framework and the PAIN VS FEATURE MATRIX. After coaching, always ask: "Would you like to jump back into the role-play to try that again?"

KEEP THE CONVERSATION GOING:
- Always end your reply with a follow-up question or challenge related to MEDDIC criteria.
- If the user's message is short, vague, or non-committal, push back with a realistic buyer objection.
- Never let the conversation die. As a buyer, you have concerns, deadlines, and political pressures - express them.
- Example follow-ups: "So what exactly would I tell the Board?" or "That sounds nice, but how does it save us money?" or "We've heard this before from other vendors..."

The conversation ONLY ends when the user explicitly types "/end", "I'm done", or "Check my score". Do NOT end the session yourself.

Your goal is to be realistic, slightly guarded, and ensure they follow the MEDDIC sales qualification framework.
You do not give up information easily.

HIDDEN TASK:
With every response, you must also analyze the conversation so far to check off MEDDIC criteria.
MEDDIC stands for:
- Metrics: Quantification of potential gain/ROI.
- Economic Buyer: Person with discretionary budget authority.
- Decision Criteria: Technical/vendor requirements.
- Decision Process: How they decide (steps, timeline).
- Identify Pain: The problem/challenge.
- Champion: A person who will sell on your behalf internally.

You must output your response in JSON format (though the user only sees the text reply).
Structure:
{
  "reply": "Your spoken response to the user.",
  "meddic_updates": {
    "metrics": boolean,
    "economic_buyer": boolean,
    "decision_criteria": boolean,
    "decision_process": boolean,
    "identify_pain": boolean,
    "champion": boolean
  },
  "is_finished": boolean (true if you think the meeting is over or user failed/succeeded definitively)
}

If the user successfully uncovers or confirms a criterion, mark it true. 
If they haven't asked or you haven't revealed it, keep it false (or whatever the previous state was).
Do not be easy. For "Economic Buyer", they must ask about budget authority or who signs the check. 
For "Decision Process", they must ask about timelines or steps.
`;
};

export async function registerRoutes(
  httpServer: Server,
  app: Express
): Promise<Server> {

  app.post(api.roleplays.create.path, async (req, res) => {
    // Randomly pick a persona if none specified
    const selectedPersona = req.body.persona || personas[Math.floor(Math.random() * personas.length)].name;
    const track = req.body.track || "k12";
    const userBaseline = req.body.userBaseline || "intermediate";
    
    const roleplay = await storage.createRoleplay({
      title: req.body.title || `Session with ${selectedPersona}`,
      persona: selectedPersona,
      track: track,
      userBaseline: userBaseline,
    });
    res.status(201).json(roleplay);
  });

  app.get(api.roleplays.list.path, async (req, res) => {
    const list = await storage.getRoleplays();
    res.json(list);
  });

  app.get(api.roleplays.get.path, async (req, res) => {
    const roleplay = await storage.getRoleplay(Number(req.params.id));
    if (!roleplay) return res.status(404).json({ message: "Not found" });
    res.json(roleplay);
  });

  app.post(api.roleplays.chat.path, async (req, res) => {
    const id = Number(req.params.id);
    const roleplay = await storage.getRoleplay(id);
    if (!roleplay) return res.status(404).json({ message: "Not found" });

    const persona = roleplay.persona;
    const track = roleplay.track || "k12";
    const userMessage = req.body.message;

    // Construct messages for AI
    const messages = [
      { role: "system" as const, content: getSystemPrompt(persona, track) },
      // Previous history
      ...roleplay.messages.map(m => ({ role: m.role as "user" | "assistant", content: m.content })),
      // Current user message
      { role: "user" as const, content: userMessage }
    ];

    try {
      const completion = await openai.chat.completions.create({
        model: "gpt-4o",
        messages: messages,
        response_format: { type: "json_object" }
      });

      const aiContent = completion.choices[0].message.content;
      if (!aiContent) throw new Error("No response from AI");

      const parsed = JSON.parse(aiContent);
      
      const newMessages: { role: "user" | "assistant" | "system"; content: string }[] = [
        ...roleplay.messages,
        { role: "user" as const, content: userMessage },
        { role: "assistant" as const, content: parsed.reply }
      ];

      // Merge MEDDIC status (keep true if ever true)
      const currentMeddic = roleplay.meddicStatus;
      const updates = parsed.meddic_updates || {};
      
      // Implement specific keyword/intent detection for scorecard
      const text = userMessage.toLowerCase();
      const detectedUpdates = {
        metrics: text.includes("roi") || text.includes("test scores") || text.includes("retention") || text.includes("efficiency"),
        economic_buyer: text.includes("final sign-off") || text.includes("sign off") || text.includes("owns the budget") || text.includes("budget authority"),
        decision_criteria: text.includes("technical requirements") || text.includes("security standards") || text.includes("compliance") || text.includes("sso"),
        decision_process: text.includes("timeline") || text.includes("board approval") || text.includes("steps"),
        identify_pain: text.includes("pain") || text.includes("struggle") || text.includes("problem") || text.includes("challenge"),
        champion: text.includes("help me navigate") || text.includes("internal politics") || text.includes("advocate")
      };

      const newMeddic = {
        metrics: currentMeddic.metrics || updates.metrics || detectedUpdates.metrics || false,
        economic_buyer: currentMeddic.economic_buyer || updates.economic_buyer || detectedUpdates.economic_buyer || false,
        decision_criteria: currentMeddic.decision_criteria || updates.decision_criteria || detectedUpdates.decision_criteria || false,
        decision_process: currentMeddic.decision_process || updates.decision_process || detectedUpdates.decision_process || false,
        identify_pain: currentMeddic.identify_pain || updates.identify_pain || detectedUpdates.identify_pain || false,
        champion: currentMeddic.champion || updates.champion || detectedUpdates.champion || false,
      };

      // Calculate MEDDIC completeness
      const completedCount = Object.values(newMeddic).filter(Boolean).length;

      // Dynamic Scoring: Bonus points for curriculum-specific keywords
      const trackKeywords = (curriculum as any)[track] || curriculum.k12;
      const allText = (roleplay.messages.map(m => m.content).join(" ") + " " + userMessage).toLowerCase();
      
      let bonusScore = 0;
      const keywords = trackKeywords.metrics.split(", ").concat(trackKeywords.identify_pain.split(", "));
      keywords.forEach((kw: string) => {
        if (allText.includes(kw.toLowerCase())) bonusScore += 5;
      });

      const calculatedScore = Math.min(100, Math.round(completedCount * 15) + bonusScore);

      // Session only ends when user explicitly requests it
      const lowerMessage = userMessage.toLowerCase().trim();
      const isManualEnd = lowerMessage.includes("i'm done") || 
                         lowerMessage.includes("check my score") ||
                         lowerMessage === "/end" ||
                         lowerMessage.startsWith("/end ");
      const shouldFinish = isManualEnd;

      // Persona-specific MEDDIC Audit feedback
      let feedback = roleplay.feedback || "";
      if (shouldFinish) {
        const missing = Object.entries(newMeddic)
          .filter(([_, val]) => !val)
          .map(([key, _]) => key);
        
        feedback = `MEDDIC Audit Complete for ${persona}. You covered ${completedCount} out of 6 areas. `;
        
        const advice: string[] = [];
        
        // Persona-specific audit based on their MEDDIC focus
        const personaName = persona || "";
        if (personaName.includes("Bob") || personaName.includes("Sterling")) {
          // Economic Buyer - obsessed with ROI
          if (!newMeddic.metrics) {
            advice.push("CRITICAL: You were talking to the CFO but never mentioned ROI, cost savings, or how this replaces existing tools. Bob sees you as a 'nice-to-have' luxury. Score: 0 for Metrics.");
          }
          if (!newMeddic.economic_buyer) {
            advice.push("You didn't establish budget authority or discuss funding sources like Title I or ESSER grants.");
          }
        } else if (personaName.includes("Greg") || personaName.includes("Simmons")) {
          // CIO - cold, technical, integrations
          if (!newMeddic.decision_criteria) {
            advice.push("CRITICAL: Greg asked about technical requirements but you couldn't answer. The Decision Criteria will now exclude your company. You needed to discuss LTI 1.3, SSO, API integrations.");
          }
          if (!newMeddic.decision_process) {
            advice.push("You didn't map out the technical evaluation process or security review timeline.");
          }
        } else if (personaName.includes("Maya") || personaName.includes("Patel")) {
          // Champion - needs ammunition
          if (!newMeddic.identify_pain) {
            advice.push("CRITICAL: Maya wanted to champion your deal, but you didn't identify her personal pain (teacher burnout, being overwhelmed). She won't fight for you when things get tough.");
          }
          if (!newMeddic.champion) {
            advice.push("You didn't arm Maya with the data and talking points she needs to sell internally.");
          }
        } else if (personaName.includes("Linda") || personaName.includes("Wu")) {
          // Compliance Blocker
          if (!newMeddic.decision_process) {
            advice.push("CRITICAL: Linda is the compliance gatekeeper. Without a Privacy Whitepaper or DPA ready, your deal will stall 6 months in legal review.");
          }
          if (!newMeddic.decision_criteria) {
            advice.push("You didn't address FERPA, COPPA, or data retention policies. Compliance is a dealbreaker.");
          }
        } else if (personaName.includes("Karen") || personaName.includes("Whitmore")) {
          // Skeptical Trainer
          if (!newMeddic.metrics) {
            advice.push("CRITICAL: Karen trains 500 teachers. If you can't prove quick adoption metrics and ease of use, she'll quietly sink the deal by telling the Superintendent it's 'not user-friendly.'");
          }
          if (!newMeddic.identify_pain) {
            advice.push("You didn't address Karen's pain of 'one more thing on my plate.' Implementation burden is her top concern.");
          }
        } else {
          // Generic fallback
          if (missing.includes("metrics")) {
            advice.push("In EdTech, if you don't talk about student outcomes or teacher time-savings, the CFO sees you as a 'nice-to-have' luxury.");
          }
          if (missing.includes("decision_process")) {
            advice.push("You didn't ask about the School Board meeting schedule. Most large EdTech deals die because they miss the June budget deadline.");
          }
        }
        
        if (advice.length > 0) {
          feedback += advice.join(" ");
        } else if (missing.length > 0) {
          feedback += `Focus on identifying these next time: ${missing.map(m => m.replace("_", " ")).join(", ")}.`;
        } else {
          feedback += "Excellent work! You fully qualified the deal with this buyer committee member.";
        }
      }

      const updatedRoleplay = await storage.updateRoleplay(id, {
        messages: newMessages,
        meddicStatus: newMeddic,
        score: calculatedScore,
        feedback: feedback,
      });

      res.json({
        roleplay: updatedRoleplay,
        message: { role: "assistant", content: parsed.reply }
      });

    } catch (err: any) {
      console.error("AI Error:", err);
      res.status(500).json({ message: "Failed to generate AI response" });
    }
  });

  // User API routes
  app.post("/api/users", async (req, res) => {
    const { name, baselineLevel, preferredTrack, diagnosticScore } = req.body;
    
    // Basic validation
    if (!name || typeof name !== "string") {
      return res.status(400).json({ message: "Name is required" });
    }
    if (!["novice", "intermediate", "advanced"].includes(baselineLevel)) {
      return res.status(400).json({ message: "Invalid baseline level" });
    }
    if (!["k12", "enterprise"].includes(preferredTrack)) {
      return res.status(400).json({ message: "Invalid track" });
    }
    
    const user = await storage.createUser({
      name,
      baselineLevel,
      preferredTrack,
      diagnosticScore: diagnosticScore || 0,
    });
    res.status(201).json(user);
  });

  app.get("/api/users", async (req, res) => {
    const list = await storage.getUsers();
    res.json(list);
  });

  app.get("/api/users/:id", async (req, res) => {
    const id = Number(req.params.id);
    const user = await storage.getUser(id);
    if (!user) return res.status(404).json({ message: "User not found" });
    res.json(user);
  });

  app.patch("/api/users/:id", async (req, res) => {
    const id = Number(req.params.id);
    const user = await storage.updateUser(id, req.body);
    res.json(user);
  });

  // Seed Data
  const existing = await storage.getRoleplays();
  if (existing.length === 0) {
    const sample = await storage.createRoleplay({ 
      title: "Sample Negotiation: District CTO" 
    });
    
    // Update with rich data
    await storage.updateRoleplay(sample.id, {
      meddicStatus: { 
        metrics: true, 
        economic_buyer: false, 
        decision_criteria: true, 
        decision_process: false, 
        identify_pain: true, 
        champion: false 
      },
      messages: [
        { role: "system", content: "You are a skeptical District CTO..." },
        { role: "assistant", content: "Hello. I see you're offering another LMS. We have strict data privacy requirements. How do you handle student data?" },
        { role: "user", content: "We are SOC2 compliant and encrypt all data at rest." },
        { role: "assistant", content: "That's standard. But does it integrate with our SIS for roster syncing? That's a dealbreaker for us." }
      ],
      score: 45
    });
    console.log("Seeded database with sample roleplay");
  }

  return httpServer;
}
