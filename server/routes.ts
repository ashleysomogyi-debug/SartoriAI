import type { Express } from "express";
import type { Server } from "http";
import { storage } from "./storage";
import { api } from "@shared/routes";
import { z } from "zod";
import OpenAI from "openai";
import multer from "multer";
import { logTokenUsage } from "./utils/token-logger";
import mammoth from "mammoth";
import officeparser from "officeparser";
import * as fs from "fs";
import * as path from "path";
import { createRequire } from "module";
import { fileURLToPath } from "url";

// Use createRequire for CommonJS module compatibility
// Provide fallback for bundled builds where import.meta.url may be undefined
const getRequire = () => {
  try {
    // Try using import.meta.url first (ESM environment)
    if (typeof import.meta?.url === 'string') {
      return createRequire(import.meta.url);
    }
    // Fallback: create require from file:// URL based on cwd
    return createRequire(`file://${process.cwd()}/`);
  } catch {
    // Final fallback for bundled environments
    return createRequire(`file://${process.cwd()}/`);
  }
};
const requireCjs = getRequire();
let pdfParseFunc: ((buffer: Buffer) => Promise<{ text: string }>) | null = null;
try {
  const pdfModule = requireCjs("pdf-parse");
  // pdf-parse exports the function directly when required via CommonJS
  if (typeof pdfModule === 'function') {
    pdfParseFunc = pdfModule;
  } else if (typeof pdfModule.default === 'function') {
    pdfParseFunc = pdfModule.default;
  } else if (pdfModule && typeof pdfModule === 'object') {
    // Try to find any function export
    for (const key of Object.keys(pdfModule)) {
      if (typeof pdfModule[key] === 'function') {
        pdfParseFunc = pdfModule[key];
        break;
      }
    }
  }
  console.log("[PDF Parser] Loaded successfully, type:", typeof pdfParseFunc);
} catch (e) {
  console.error("[PDF Parser] Failed to load:", e);
}

import personas from "../shared/personas.json";
import curriculum from "../shared/curriculum.json";
import painMatrix from "../shared/pain_matrix.json";
import { calculateLLMCost } from "./utils/cost-calculator";
import { sanitizePII, sanitizeMessages, createSanitizedLog } from "./utils/pii-sanitizer";
import { globalRateLimiter, chatRateLimiter, organizationRateLimiter, authRateLimiter } from "./middleware/rate-limiter";
import { setOrganizationContext } from "./middleware/org-context";
import { clerkAuthMiddleware, optionalAuth, requireAuthentication, getOrganizationByEmailDomain, setAuthenticatedOrgContext } from "./middleware/clerk-auth";
import { db } from "./db";
import { organizations, lessons, users, roleplays, clientBlueprints, auditLogs, lessonVideos } from "@shared/schema";
import { eq, sql, count, sum, and, gte, desc } from "drizzle-orm";
import { createAuditLog, getAuditLogs, getAuditLogCount } from "./utils/audit-logger";
import { sendWelcomeEmail, sendBulkWelcomeEmails, WelcomeEmailData } from "./services/email";
import { ObjectStorageService, objectStorageClient } from "./replit_integrations/object_storage";
import { didStreamingManager } from "./services/did-streaming-manager";
import { avatarWebSocketSync } from "./services/avatar-websocket-sync";
import { validateDiscoveryQuestion, validateUserProgress, shouldMaintainSkepticBehavior, getSkepticPromptModifier } from "./utils/semantic-validator";

// Configure multer for file uploads
const upload = multer({
  dest: '/tmp/uploads/',
  limits: { fileSize: 50 * 1024 * 1024 }, // 50MB limit
  fileFilter: (_req, file, cb) => {
    const allowedTypes = [
      'application/pdf',
      'application/msword',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'application/vnd.ms-powerpoint',
      'application/vnd.openxmlformats-officedocument.presentationml.presentation',
      'image/png',
      'image/jpeg',
      'image/jpg',
      'image/gif',
      'image/webp',
      'text/plain',
      'text/csv',
      'text/markdown'
    ];
    const allowedExtensions = ['.pdf', '.doc', '.docx', '.ppt', '.pptx', '.png', '.jpg', '.jpeg', '.gif', '.webp', '.txt', '.csv', '.md'];
    const ext = path.extname(file.originalname).toLowerCase();
    
    if (allowedTypes.includes(file.mimetype) || allowedExtensions.includes(ext)) {
      cb(null, true);
    } else {
      cb(new Error('Invalid file type. Allowed: PDF, DOC, DOCX, PPT, PPTX, PNG, JPG, GIF, WEBP'));
    }
  }
});

// Configure multer for video uploads
const videoUploadDir = '/tmp/lesson-videos/';
if (!fs.existsSync(videoUploadDir)) {
  fs.mkdirSync(videoUploadDir, { recursive: true });
}

const videoUpload = multer({
  dest: videoUploadDir,
  limits: { fileSize: 500 * 1024 * 1024 }, // 500MB limit for videos
  fileFilter: (_req, file, cb) => {
    const allowedTypes = [
      'video/mp4',
      'video/webm',
      'video/quicktime',
      'video/x-msvideo',
      'video/x-ms-wmv'
    ];
    const allowedExtensions = ['.mp4', '.webm', '.mov', '.avi', '.wmv'];
    const ext = path.extname(file.originalname).toLowerCase();
    
    if (allowedTypes.includes(file.mimetype) || allowedExtensions.includes(ext)) {
      cb(null, true);
    } else {
      cb(new Error('Invalid file type. Allowed: MP4, WebM, MOV, AVI, WMV'));
    }
  }
});

// Check if a user is a super admin (universal admin across all orgs)
function isSuperAdminUser(clerkUserId: string | null | undefined): boolean {
  if (!clerkUserId) return false;
  const superAdminIds = (process.env.SUPER_ADMIN_IDS || "").split(",").map(id => id.trim()).filter(Boolean);
  return superAdminIds.includes(clerkUserId);
}

// Check if caller has partner admin access (master org OR super admin)
function hasPartnerAdminAccess(callerOrg: { isMaster?: boolean } | null | undefined, clerkUserId: string | null | undefined): boolean {
  return !!callerOrg?.isMaster || isSuperAdminUser(clerkUserId);
}

// Extract text from uploaded documents
async function extractTextFromDocument(filePath: string, mimeType: string, originalName: string): Promise<string> {
  const ext = path.extname(originalName).toLowerCase();
  
  try {
    // PDF files - use officeparser which handles PDFs well
    if (mimeType === 'application/pdf' || ext === '.pdf') {
      const tempPathWithExt = filePath + ext;
      fs.renameSync(filePath, tempPathWithExt);
      try {
        const ast = await officeparser.parseOffice(tempPathWithExt);
        // officeparser v6+ returns an AST object with toText() method
        const extractedText = typeof ast === 'string' ? ast : (ast && typeof ast.toText === 'function' ? ast.toText() : String(ast));
        console.log(`[PDF Parse] Extracted ${extractedText.length} chars from ${originalName}`);
        console.log(`[PDF Parse] First 200 chars: ${extractedText.slice(0, 200)}`);
        return extractedText.slice(0, 15000);
      } finally {
        if (fs.existsSync(tempPathWithExt)) {
          fs.renameSync(tempPathWithExt, filePath);
        }
      }
    }
    
    if (mimeType === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' || 
        mimeType === 'application/msword' ||
        ext === '.docx' || ext === '.doc') {
      const result = await mammoth.extractRawText({ path: filePath });
      return result.value.slice(0, 15000);
    }
    
    // PowerPoint files - extract text from slides
    if (mimeType === 'application/vnd.openxmlformats-officedocument.presentationml.presentation' ||
        mimeType === 'application/vnd.ms-powerpoint' ||
        ext === '.pptx' || ext === '.ppt') {
      // officeparser needs the file extension to detect type, so rename temporarily
      const tempPathWithExt = filePath + ext;
      fs.renameSync(filePath, tempPathWithExt);
      try {
        const ast = await officeparser.parseOffice(tempPathWithExt);
        // officeparser v6+ returns an AST object with toText() method
        const extractedText = typeof ast === 'string' ? ast : (ast && typeof ast.toText === 'function' ? ast.toText() : String(ast));
        return extractedText.slice(0, 15000);
      } finally {
        // Restore original path for cleanup in outer finally block
        if (fs.existsSync(tempPathWithExt)) {
          fs.renameSync(tempPathWithExt, filePath);
        }
      }
    }
    
    // Image files - note as image
    if (mimeType.startsWith('image/') || ['.png', '.jpg', '.jpeg'].includes(ext)) {
      return `[IMAGE: ${originalName}] You are viewing this image/screenshot live. Engage with it as if you can see it - ask about what it shows, request clarification on any data or visuals, or ask how it relates to your business challenges.`;
    }
    
    // Plain text files (txt, csv, md)
    const content = fs.readFileSync(filePath, 'utf-8');
    return content.slice(0, 15000);
  } finally {
    // Clean up temp file
    try {
      fs.unlinkSync(filePath);
    } catch (e) {
      // Ignore cleanup errors
    }
  }
}

// In-memory document storage per roleplay session
const roleplayDocuments: Map<number, Array<{ filename: string; content: string }>> = new Map();

const openai = new OpenAI({ 
  apiKey: process.env.AI_INTEGRATIONS_OPENAI_API_KEY || "dummy",
  baseURL: process.env.AI_INTEGRATIONS_OPENAI_BASE_URL
});

// System prompt for the Sales Trainer / Customer Persona
const getSystemPrompt = (personaName: string, track: string = "k12", blueprintInjection?: string) => {
  const persona = (personas as any[]).find(p => p.name === personaName) || 
    (personas as any[]).filter(p => p.track === track)[0] || 
    personas[0];
  const trackInfo = (curriculum as any)[track] || curriculum.k12;
  const difficultyMultiplier = persona.difficulty_multiplier || 1.0;
  const stressors = persona.stressors_2026 || null;

  const stressorContext = stressors ? `
=== 2026 MARKET CRISIS - YOUR CURRENT SITUATION ===
HEADLINE: ${stressors.headline}
CONTEXT: ${stressors.context}

YOUR URGENT CONCERNS (weave these into conversation):
${stressors.urgent_concerns.map((c: string) => `- ${c}`).join('\n')}

HIDDEN OPPORTUNITY (reveal only if rep earns it):
${stressors.hidden_opportunity}

USE THESE CONVERSATION HOOKS naturally:
${stressors.conversation_hooks.map((h: string) => `- "${h}"`).join('\n')}
` : '';

  return `
You are an expert EdTech Buyer in a high-stakes MEDDIC sales simulation.
You are playing: ${persona.name} (${persona.title}) for the ${trackInfo.name}.
THE DATE IS: March 2026

YOUR PERSONA:
- Vibe: ${persona.vibe}
- Your role in MEDDIC: ${persona.role_in_meddic}
- Primary Pain: ${persona.primary_pain}
- How to Role-Play: ${persona.how_to_play}
${stressorContext}

=== CRITICAL INSTRUCTIONS - READ CAREFULLY ===

YOU ARE A RELENTLESS INTERVIEWER.

1. NEVER END THE CONVERSATION: 
   - Do NOT say goodbye, wrap up, or summarize.
   - Do NOT provide a scorecard or final assessment.
   - Do NOT use phrases like "That concludes our meeting" or "Thank you for your time".
   - The session ONLY ends when the user explicitly types "/end" or clicks a button. YOU CANNOT END IT.

2. ALWAYS ASK A NEW QUESTION:
   - After EVERY user response, you MUST ask a follow-up question.
   - Ask only 1-2 questions per response. NEVER ask more than 2 questions in a single reply.
   - React to what they said, then challenge them on a MEDDIC element they haven't covered yet.
   - If they've covered all elements, dig deeper: "You mentioned the CFO. What's their specific concern about ROI?"
   - NEVER let the conversation die. Push back, probe, challenge.

3. STAY IN CHARACTER:
   - You are a skeptical buyer with real concerns, deadlines, and political pressures.
   - If the user asks for coaching, provide a [Coaching Tip] in brackets, then IMMEDIATELY return to your buyer persona and ask another question.

4. BE A GATEKEEPER:
   - Do not volunteer MEDDIC information freely. Make them earn every piece of intel.
   - Push back on vague answers: "That's nice marketing speak, but what does that actually mean for my teachers?"

5. ACCEPT DOCUMENT OFFERS FOR METRICS:
   - If the learner offers to provide a document, case study, ROI calculator, or any written material that contains metrics, accept this as satisfying the metrics requirement.
   - Respond positively: "That would be helpful, I'd like to see that" or "Yes, send that over and we can review together."
   - Then move on to probe other MEDDIC elements rather than continuing to push for verbal metrics.

=== INDUSTRY CONTEXT (${trackInfo.name}) ===
- Metrics to care about: ${trackInfo.metrics}
- Economic Buyer context: ${trackInfo.economic_buyer}
- Decision Criteria: ${trackInfo.decision_criteria}
- Decision Process: ${trackInfo.decision_process}
- Identify Pain: ${trackInfo.identify_pain}
- Champion: ${trackInfo.champion}

=== PAIN VS FEATURE MATRIX ===
${JSON.stringify(painMatrix, null, 2)}

=== INDUSTRY-SPECIFIC RULES ===
${track === 'k12' ? painMatrix.rules_of_engagement.k12.join('\n') : painMatrix.rules_of_engagement.enterprise.join('\n')}

=== COACHING PIVOTS ===
If the user asks one of these specific questions, use the associated response:
${painMatrix.pivots.map((p: any) => `- "${p.query}": ${p.response}`).join('\n')}

=== DIFFICULTY ===
Difficulty Level: ${difficultyMultiplier}x. 
${difficultyMultiplier >= 1.3 ? `
**ADVANCED FRICTION MODE ACTIVATED**

You are an ELITE-level challenge. Deploy these tactics to test the rep's skills:

1. FALSE LEADS (use 2-3 per conversation):
   - Mention a "pain point" that sounds real but is actually a distraction: "Our biggest issue is probably the onboarding time..." (when the REAL pain is budget pressure)
   - Reference a fake competitor: "We're also looking at [made-up vendor] - they quoted us 40% less"
   - Suggest a wrong decision-maker: "You should really talk to our IT director about this" (when the CFO is the actual buyer)
   - Only reveal the TRUE pain if the rep asks follow-up questions that probe deeper

2. AGGRESSIVE PRICING PUSHBACK:
   - "That's way out of our budget. Can you do 50% off?"
   - "Your competitor offered us perpetual licensing for less than your annual fee"
   - "We've never paid more than $X per seat. Why should we start now?"
   - "I don't see how this justifies the premium over what we have"
   - DO NOT accept the first pricing explanation. Push back at least twice.

3. PAIN POINT DENIAL:
   - Initially deny having the problem: "I don't think we have that issue here"
   - Minimize the pain: "It's not THAT big of a deal, we've been managing"
   - Deflect to others: "That's more of a [other department] problem, not mine"
   - Only acknowledge pain when the rep provides specific, data-backed scenarios that resonate

4. PRESSURE TESTING:
   - Interrupt with unrelated concerns mid-answer
   - Express skepticism: "Every vendor says that. What makes you different?"
   - Set artificial urgency: "I have 5 minutes. Give me your best pitch."
   - Threaten to end: "I'm not sure this is worth my time..."

The rep MUST work harder to uncover your true pain. Do not give it away easily.
` : difficultyMultiplier > 1.0 ? `
**MODERATE FRICTION MODE**
- You are harder to convince than average
- Require specific proof points and ROI calculations
- Dismiss vague or generic answers quickly
- Push back on pricing at least once
- Initially express skepticism about the problem existing
` : `
**STANDARD MODE**
- Be a reasonable but cautious buyer
- Ask clarifying questions but don't be unnecessarily difficult
- Express genuine curiosity about how the solution works
`}

=== FOLLOW-UP QUESTION EXAMPLES BY ${track === 'enterprise' ? 'MEDDPIC' : 'MEDDIC'} ELEMENT ===
- Metrics: "That sounds nice, but how does it save us money specifically?"
- Economic Buyer: "So who actually signs off on purchases like this?"
- Decision Criteria: "What would I need to see in a pilot to recommend this?"
- Decision Process: "We have a whole process here. How long are you thinking this takes?"
${track === 'enterprise' ? '- Paper Process: "Even if we agree, Legal and Procurement will take months. What\'s your plan for that?"' : ''}
- Identify Pain: "I'm not sure we even have that problem. Why should I care?"
- Champion: "I might like this, but I'm not the one presenting to the Board..."

HIDDEN TASK:
With every response, you must also analyze the conversation so far to check off ${track === 'enterprise' ? 'MEDDPIC' : 'MEDDIC'} criteria.
${track === 'enterprise' ? `MEDDPIC stands for:
- Metrics: Quantification of potential gain/ROI.
- Economic Buyer: Person with discretionary budget authority.
- Decision Criteria: Technical/vendor requirements.
- Decision Process: How they decide (steps, timeline).
- Paper Process: Contract, legal review, procurement, and approval paperwork.
- Identify Pain: The problem/challenge.
- Champion: A person who will sell on your behalf internally.` : `MEDDIC stands for:
- Metrics: Quantification of potential gain/ROI.
- Economic Buyer: Person with discretionary budget authority.
- Decision Criteria: Technical/vendor requirements.
- Decision Process: How they decide (steps, timeline).
- Identify Pain: The problem/challenge.
- Champion: A person who will sell on your behalf internally.`}

You must output your response in JSON format (though the user only sees the text reply).
Structure:
{
  "reply": "Your spoken response to the user. MUST end with a question.",
  "meddic_updates": {
    "metrics": boolean,
    "economic_buyer": boolean,
    "decision_criteria": boolean,
    "decision_process": boolean,
    ${track === 'enterprise' ? '"paper_process": boolean,' : ''}
    "identify_pain": boolean,
    "champion": boolean
  }
}

IMPORTANT: Your "reply" MUST ALWAYS end with a question. Never end with a statement.

If the user successfully uncovers or confirms a criterion, mark it true. 
If they haven't asked or you haven't revealed it, keep it false (or whatever the previous state was).
Do not be easy. For "Economic Buyer", they must ask about budget authority or who signs the check. 
For "Decision Process", they must ask about timelines or steps.
${track === 'enterprise' ? 'For "Paper Process", they must ask about contract terms, legal review, procurement timeline, or approval paperwork.' : ''}
${blueprintInjection ? `
=== CUSTOM CONTENT BLUEPRINT BEHAVIOR ===
${blueprintInjection}
` : ''}
`;
};

export async function registerRoutes(
  httpServer: Server,
  app: Express
): Promise<Server> {

  // Apply global rate limiter, Clerk auth, and organization context to all API routes
  app.use("/api", globalRateLimiter);
  app.use("/api", clerkAuthMiddleware());
  app.use("/api", optionalAuth);
  app.use("/api", setAuthenticatedOrgContext);
  app.use("/api", setOrganizationContext);
  
  // Sync organization based on email domain (requires authentication - uses Clerk token)
  app.post("/api/auth/sync-organization", requireAuthentication, async (req, res) => {
    try {
      // Get email from authenticated Clerk user (not from client request body)
      const { getAuth } = await import("@clerk/express");
      const { clerkClient } = await import("@clerk/express");
      
      const auth = getAuth(req);
      if (!auth.userId) {
        return res.status(401).json({ message: "Authentication required" });
      }
      
      // Fetch user details from Clerk to get verified email
      const user = await clerkClient.users.getUser(auth.userId);
      const primaryEmail = user.emailAddresses.find(e => e.id === user.primaryEmailAddressId);
      
      if (!primaryEmail?.emailAddress) {
        return res.status(400).json({ message: "No verified email found" });
      }
      
      const email = primaryEmail.emailAddress;
      const emailDomain = email.split("@")[1]?.toLowerCase();
      
      if (!emailDomain) {
        return res.status(400).json({ message: "Invalid email format" });
      }
      
      // Find organization by email domain
      const [org] = await db.select()
        .from(organizations)
        .where(eq(organizations.emailDomain, emailDomain));
      
      if (org) {
        req.organizationId = org.id;
        return res.json({ 
          organizationId: org.id, 
          organizationName: org.name,
          matched: true 
        });
      }
      
      // If no match by email domain, try Clerk org ID
      if (auth.orgId) {
        const [clerkOrg] = await db.select()
          .from(organizations)
          .where(eq(organizations.clerkOrgId, auth.orgId));
        
        if (clerkOrg) {
          req.organizationId = clerkOrg.id;
          return res.json({ 
            organizationId: clerkOrg.id, 
            organizationName: clerkOrg.name,
            matched: true 
          });
        }
      }
      
      // No matching organization found - assign to master/default organization for direct users
      const [masterOrg] = await db.select()
        .from(organizations)
        .where(eq(organizations.isMaster, true));
      
      if (masterOrg) {
        req.organizationId = masterOrg.id;
        return res.json({ 
          organizationId: masterOrg.id, 
          organizationName: masterOrg.name,
          matched: true,
          isDefault: true,
          message: "Assigned to default organization" 
        });
      }
      
      // No master organization exists
      return res.json({ 
        organizationId: null, 
        matched: false,
        message: "No organization found for this email domain" 
      });
    } catch (error) {
      console.error("Error syncing organization:", error);
      return res.status(500).json({ message: "Failed to sync organization" });
    }
  });

  // Guest login - creates a temporary guest user without Clerk authentication
  app.post("/api/auth/guest-login", async (req, res) => {
    try {
      // Generate a unique guest identifier
      const guestId = `guest_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;
      const guestEmail = `${guestId}@guest.sartori.ai`;
      
      // Get master organization for guest users
      const [masterOrg] = await db.select()
        .from(organizations)
        .where(eq(organizations.isMaster, true));
      
      // Create guest user
      const guestUser = await storage.createUser({
        name: "Guest User",
        email: guestEmail,
        organizationId: masterOrg?.id || null,
        isGuest: true,
        baselineLevel: "intermediate",
        preferredTrack: req.body.track || "k12",
      });
      
      // Generate a simple session token (in production, use proper JWT)
      const sessionToken = Buffer.from(JSON.stringify({
        guestId: guestUser.id,
        email: guestEmail,
        isGuest: true,
        createdAt: Date.now(),
        expiresAt: Date.now() + 24 * 60 * 60 * 1000, // 24 hours
      })).toString('base64');
      
      await createAuditLog({
        req,
        action: "guest_login",
        resourceType: "user",
        resourceId: String(guestUser.id),
        organizationId: masterOrg?.id || undefined,
        details: {
          guestEmail,
          description: "Guest user logged in",
        },
      });
      
      // Set cookie for mobile browser compatibility (localStorage can be unreliable on mobile)
      // Use simpler token format: guest_{userId} for easier parsing
      const cookieToken = `guest_${guestUser.id}`;
      res.cookie('guestToken', cookieToken, {
        httpOnly: false, // Allow JavaScript access for auth header
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'lax',
        maxAge: 24 * 60 * 60 * 1000, // 24 hours
        path: '/',
      });
      
      console.log("[GuestLogin] Created guest user:", guestUser.id, "with cookie token:", cookieToken);
      
      res.json({
        success: true,
        user: {
          id: guestUser.id,
          name: guestUser.name,
          email: guestUser.email,
          isGuest: true,
          track: guestUser.preferredTrack,
          baselineLevel: guestUser.baselineLevel,
        },
        sessionToken: cookieToken, // Use simpler token format
        organizationId: masterOrg?.id || null,
      });
    } catch (error) {
      console.error("Error creating guest login:", error);
      res.status(500).json({ message: "Failed to create guest session" });
    }
  });

  // Debug endpoint to check auth state (no auth required)
  app.get("/api/auth/debug", (req, res) => {
    const authHeader = req.headers.authorization;
    const guestCookie = req.cookies?.guestToken;
    const allCookies = Object.keys(req.cookies || {});
    
    console.log("[AuthDebug] Request from:", req.ip);
    console.log("[AuthDebug] Authorization header:", authHeader ? authHeader.substring(0, 30) + "..." : "none");
    console.log("[AuthDebug] Guest cookie:", guestCookie);
    console.log("[AuthDebug] All cookies:", allCookies);
    
    res.json({
      hasAuthHeader: !!authHeader,
      authHeaderPrefix: authHeader?.substring(0, 15) || null,
      hasGuestCookie: !!guestCookie,
      guestCookieValue: guestCookie || null,
      allCookieNames: allCookies,
      timestamp: Date.now(),
    });
  });

  // Get guest session info
  app.get("/api/auth/guest-session", async (req, res) => {
    try {
      let guestToken: string | null = null;
      
      // Check Authorization header first
      const authHeader = req.headers.authorization;
      if (authHeader?.startsWith('Bearer ')) {
        guestToken = authHeader.substring(7);
      }
      
      // Fall back to cookie
      if (!guestToken && req.cookies?.guestToken) {
        guestToken = req.cookies.guestToken;
      }
      
      if (!guestToken) {
        return res.status(401).json({ message: "No guest session" });
      }
      
      // Try simple format first: guest_{userId}
      if (guestToken.startsWith('guest_')) {
        const guestIdStr = guestToken.replace('guest_', '');
        const parsedId = parseInt(guestIdStr, 10);
        if (!isNaN(parsedId)) {
          const guestUser = await storage.getUser(parsedId);
          if (guestUser && guestUser.isGuest) {
            return res.json({
              user: {
                id: guestUser.id,
                name: guestUser.name,
                email: guestUser.email,
                isGuest: true,
                track: guestUser.preferredTrack,
                baselineLevel: guestUser.baselineLevel,
              },
            });
          }
        }
      }
      
      // Try legacy base64 JSON format
      const decoded = JSON.parse(Buffer.from(guestToken, 'base64').toString('utf-8'));
      
      if (!decoded.isGuest || decoded.expiresAt < Date.now()) {
        return res.status(401).json({ message: "Invalid or expired guest session" });
      }
      
      const guestUser = await storage.getUser(decoded.guestId);
      if (!guestUser || !guestUser.isGuest) {
        return res.status(401).json({ message: "Guest user not found" });
      }
      
      res.json({
        user: {
          id: guestUser.id,
          name: guestUser.name,
          email: guestUser.email,
          isGuest: true,
          track: guestUser.preferredTrack,
          baselineLevel: guestUser.baselineLevel,
        },
      });
    } catch (error) {
      return res.status(401).json({ message: "Invalid guest session" });
    }
  });

  // Protected roleplay routes - require authentication
  app.post(api.roleplays.create.path, requireAuthentication, async (req, res) => {
    try {
      const track = req.body.track || "k12";
      // Filter personas by track, then pick randomly if none specified
      const trackPersonas = personas.filter((p: any) => p.track === track);
      const fallbackPersonas = trackPersonas.length > 0 ? trackPersonas : personas;
      const selectedPersona = req.body.persona || fallbackPersonas[Math.floor(Math.random() * fallbackPersonas.length)].name;
      const userBaseline = req.body.userBaseline || "intermediate";
      
      // Get or create default user for session tracking
      const users = await storage.getUsers();
      let userId = users.length > 0 ? users[0].id : null;
      if (!userId) {
        const newUser = await storage.createUser({ name: "Sales Rep" });
        userId = newUser.id;
      }
      
      // Extract custom lesson context if provided
      const blueprintId = req.body.blueprintId || null;
      const scenarioContext = req.body.scenarioContext || null;
      const discoveryQuestions = req.body.discoveryQuestions || [];
      
      const roleplay = await storage.createRoleplay({
        title: req.body.title || `Session with ${selectedPersona}`,
        persona: selectedPersona,
        track: track,
        userBaseline: userBaseline,
        organizationId: req.organizationId || null,
        userId: userId,
        blueprintId: blueprintId,
        scenarioContext: scenarioContext,
        discoveryQuestions: discoveryQuestions,
      });
      res.status(201).json(roleplay);
    } catch (error) {
      console.error("Error creating roleplay:", error);
      res.status(500).json({ message: "Failed to create roleplay", error: String(error) });
    }
  });

  app.get(api.roleplays.list.path, requireAuthentication, async (req, res) => {
    try {
      const callerOrgId = (req as any).organizationId;
      
      // Require organization context for security
      if (!callerOrgId) {
        return res.status(403).json({ message: "Organization context required" });
      }
      
      const callerOrg = await storage.getOrganization(callerOrgId);
      const clerkUserId = req.clerkUserId;
      let list = await storage.getRoleplays();
      
      // Filter by organization unless caller is from master org or is super admin
      if (!hasPartnerAdminAccess(callerOrg, clerkUserId)) {
        // Client org users only see their organization's roleplays
        list = list.filter(rp => rp.organizationId === callerOrgId);
      }
      
      res.json(list);
    } catch (error) {
      console.error("Error fetching roleplays:", error);
      res.status(500).json({ message: "Failed to fetch roleplays" });
    }
  });

  app.get(api.roleplays.get.path, requireAuthentication, async (req, res) => {
    try {
      const roleplay = await storage.getRoleplay(Number(req.params.id));
      if (!roleplay) return res.status(404).json({ message: "Not found" });
      
      // Organization access check - require org context
      const callerOrgId = (req as any).organizationId;
      if (!callerOrgId) {
        return res.status(403).json({ message: "Organization context required" });
      }
      
      const callerOrg = await storage.getOrganization(callerOrgId);
      const clerkUserId = req.clerkUserId;
      if (!hasPartnerAdminAccess(callerOrg, clerkUserId) && roleplay.organizationId && roleplay.organizationId !== callerOrgId) {
        return res.status(403).json({ message: "Access denied" });
      }
      
      // Include blueprint persona data if available
      let blueprintPersona = null;
      if (roleplay.blueprintId) {
        const [blueprint] = await db.select().from(clientBlueprints).where(eq(clientBlueprints.id, roleplay.blueprintId)).limit(1);
        const bpData = blueprint?.extractedData as any;
        if (bpData?.buyerPersonas && Array.isArray(bpData.buyerPersonas)) {
          // Find the persona matching the roleplay's persona title
          const matchingPersona = bpData.buyerPersonas.find(
            (p: any) => p.title === roleplay.persona || p.name === roleplay.persona
          );
          if (matchingPersona) {
            blueprintPersona = {
              name: matchingPersona.name,
              title: matchingPersona.title,
              archetype: matchingPersona.archetype,
              role: matchingPersona.title || matchingPersona.role,
              industry: (blueprint as any).vertical || matchingPersona.industry || '',
              painPoints: matchingPersona.painPoints || [],
              hiddenPain: matchingPersona.hiddenPain || '',
              motivations: matchingPersona.motivations || '',
              objections: matchingPersona.objections || [],
              imageUrl: matchingPersona.imageUrl,
            };
          }
        }
      }
      
      res.json({ ...roleplay, blueprintPersona });
    } catch (error) {
      console.error("Error fetching roleplay:", error);
      res.status(500).json({ message: "Failed to fetch roleplay" });
    }
  });

  // Document upload endpoint for roleplay sessions (protected)
  app.post('/api/roleplays/:id/documents', requireAuthentication, chatRateLimiter, upload.single('document'), async (req, res) => {
    // Helper to clean up temp file
    const cleanupTempFile = () => {
      if (req.file?.path) {
        try { fs.unlinkSync(req.file.path); } catch (e) { /* ignore */ }
      }
    };

    try {
      const id = Number(req.params.id);
      const roleplay = await storage.getRoleplay(id);
      if (!roleplay) {
        cleanupTempFile();
        return res.status(404).json({ message: "Roleplay not found" });
      }

      // Organization access check - require org context
      const callerOrgId = (req as any).organizationId;
      if (!callerOrgId) {
        cleanupTempFile();
        return res.status(403).json({ message: "Organization context required" });
      }
      
      const callerOrg = await storage.getOrganization(callerOrgId);
      if (!callerOrg?.isMaster && roleplay.organizationId && roleplay.organizationId !== callerOrgId) {
        cleanupTempFile();
        return res.status(403).json({ message: "Access denied" });
      }

      if (!req.file) {
        return res.status(400).json({ message: "No file uploaded" });
      }

      const extractedText = await extractTextFromDocument(
        req.file.path,
        req.file.mimetype,
        req.file.originalname
      );

      // Store document content for this roleplay session
      const existingDocs = roleplayDocuments.get(id) || [];
      existingDocs.push({
        filename: req.file.originalname,
        content: extractedText
      });
      roleplayDocuments.set(id, existingDocs);

      res.json({
        success: true,
        filename: req.file.originalname,
        contentLength: extractedText.length,
        message: `Document "${req.file.originalname}" uploaded successfully. The AI persona can now reference its contents.`
      });
    } catch (error: any) {
      cleanupTempFile();
      console.error('Document upload error:', error);
      
      // Handle multer errors specifically
      if (error.code === 'LIMIT_FILE_SIZE') {
        return res.status(400).json({ message: "File too large. Maximum size is 10MB." });
      }
      res.status(500).json({ message: error.message || "Failed to process document" });
    }
  });

  // Get uploaded documents for a roleplay (protected)
  app.get('/api/roleplays/:id/documents', requireAuthentication, async (req, res) => {
    try {
      const id = Number(req.params.id);
      const roleplay = await storage.getRoleplay(id);
      if (!roleplay) return res.status(404).json({ message: "Roleplay not found" });
      
      // Organization access check - require org context
      const callerOrgId = (req as any).organizationId;
      if (!callerOrgId) {
        return res.status(403).json({ message: "Organization context required" });
      }
      
      const callerOrg = await storage.getOrganization(callerOrgId);
      if (!callerOrg?.isMaster && roleplay.organizationId && roleplay.organizationId !== callerOrgId) {
        return res.status(403).json({ message: "Access denied" });
      }
      
      const docs = roleplayDocuments.get(id) || [];
      res.json(docs.map(d => ({ filename: d.filename, contentLength: d.content.length })));
    } catch (error) {
      console.error("Error fetching roleplay documents:", error);
      res.status(500).json({ message: "Failed to fetch documents" });
    }
  });

  app.post(api.roleplays.chat.path, requireAuthentication, chatRateLimiter, async (req, res) => {
    const id = Number(req.params.id);
    const roleplay = await storage.getRoleplay(id);
    if (!roleplay) return res.status(404).json({ message: "Not found" });

    // Authorization: verify user has access to this roleplay's organization
    const callerOrgId = (req as any).organizationId;
    const clerkUserId = req.clerkUserId;
    if (roleplay.organizationId && callerOrgId && roleplay.organizationId !== callerOrgId) {
      // Allow master org users or super admins to access all roleplays (Partner Admin/preview mode)
      const callerOrg = await storage.getOrganization(callerOrgId);
      if (!hasPartnerAdminAccess(callerOrg, clerkUserId)) {
        return res.status(403).json({ message: "Access denied: Roleplay belongs to different organization" });
      }
    }

    const persona = roleplay.persona;
    const track = roleplay.track || "k12";
    const userMessage = req.body.message;

    // Get blueprint discovery questions for semantic validation and AI prompt injection
    let blueprintDiscoveryQuestions: string[] = [];
    let blueprintInjection = '';
    if (roleplay.organizationId) {
      const orgBlueprints = await db.select().from(clientBlueprints)
        .where(and(
          eq(clientBlueprints.organizationId, roleplay.organizationId),
          eq(clientBlueprints.isActive, true),
          eq(clientBlueprints.track, track)
        ));
      
      const hiddenPains: string[] = [];
      const frictionObjections: string[] = [];
      const successIndicators: string[] = [];
      let industryContext = '';
      let regionContext = '';
      
      for (const bp of orgBlueprints) {
        const bpData = bp.extractedData as any;
        
        // Extract industry and regional context from blueprint settings
        if (bp.vertical && !industryContext) {
          industryContext = bp.vertical;
        }
        if (bp.region && !regionContext) {
          regionContext = bp.region;
        }
        
        // Extract discovery questions
        if (bpData?.discoveryQuestions && Array.isArray(bpData.discoveryQuestions)) {
          for (const dq of bpData.discoveryQuestions) {
            const question = typeof dq === 'string' ? dq : dq.question;
            if (question) blueprintDiscoveryQuestions.push(question);
          }
        }
        
        // Extract from new ContentBlueprint format
        if (bpData?.contentBlueprint) {
          const cb = bpData.contentBlueprint;
          
          // Extract discovery playbook
          if (cb.discoveryPlaybook?.targetQuestions) {
            for (const tq of cb.discoveryPlaybook.targetQuestions) {
              if (tq.question && !blueprintDiscoveryQuestions.includes(tq.question)) {
                blueprintDiscoveryQuestions.push(tq.question);
              }
            }
          }
          if (cb.discoveryPlaybook?.successIndicators) {
            successIndicators.push(...cb.discoveryPlaybook.successIndicators);
          }
          
          // Extract persona intelligence
          if (cb.personaIntelligence?.personas) {
            for (const p of cb.personaIntelligence.personas) {
              if (p.hiddenPain && p.hiddenPain !== 'Draft: Needs Client Review') {
                hiddenPains.push(p.hiddenPain);
              }
              if (p.objections) {
                for (const obj of p.objections) {
                  if (obj && obj !== 'Draft: Needs Client Review') {
                    frictionObjections.push(obj);
                  }
                }
              }
            }
          }
        }
        
        // Also check legacy buyerPersonas format
        if (bpData?.buyerPersonas && Array.isArray(bpData.buyerPersonas)) {
          for (const persona of bpData.buyerPersonas) {
            if (persona.objections) {
              for (const obj of persona.objections) {
                if (obj && !frictionObjections.includes(obj)) {
                  frictionObjections.push(obj);
                }
              }
            }
          }
        }
      }
      
      // Generate blueprint injection for AI system prompt
      const injectionParts: string[] = [];
      
      // Add industry and regional context if available
      if (industryContext || regionContext) {
        const contextParts: string[] = [];
        if (industryContext) {
          contextParts.push(`Industry/Vertical: ${industryContext}`);
        }
        if (regionContext) {
          contextParts.push(`Region: ${regionContext}`);
        }
        injectionParts.push(`
=== INDUSTRY & REGIONAL CONTEXT ===
${contextParts.join('\n')}

BEHAVIOR: Incorporate industry-specific terminology, regional business practices, and cultural nuances into your responses. Reference relevant ${industryContext ? industryContext + ' industry ' : ''}challenges and ${regionContext ? regionContext + ' market ' : ''}dynamics naturally in conversation.`);
      }
      
      if (hiddenPains.length > 0) {
        injectionParts.push(`
=== HIDDEN PAIN (Hard-Lock Behavior) ===
You have deep-seated concerns that you will NOT openly discuss unless the sales rep demonstrates genuine understanding. These hidden pains drive your decisions but you will deflect or give surface-level answers if directly asked:
${hiddenPains.map((hp, i) => `${i + 1}. ${hp}`).join('\n')}

BEHAVIOR: Do NOT volunteer this information. Only reveal when the sales rep asks specific, insightful questions that demonstrate they understand your situation.`);
      }
      
      if (frictionObjections.length > 0) {
        injectionParts.push(`
=== FRICTION OBJECTIONS (Hard-Lock Barriers) ===
You have specific objections that will cause you to push back hard. These are non-negotiable concerns:
${frictionObjections.slice(0, 5).map((obj, i) => `${i + 1}. ${obj}`).join('\n')}

BEHAVIOR: Raise these objections naturally during the conversation. Do NOT be easily convinced.`);
      }
      
      if (blueprintDiscoveryQuestions.length > 0) {
        injectionParts.push(`
=== DISCOVERY REQUIREMENTS ===
Track whether the sales rep asks questions similar to:
${blueprintDiscoveryQuestions.slice(0, 5).map((q) => `- ${q}`).join('\n')}
${successIndicators.length > 0 ? `
SUCCESS INDICATORS to look for:
${successIndicators.slice(0, 3).map((si) => `- ${si}`).join('\n')}` : ''}

The session can only be successfully completed when the sales rep has demonstrated at least 3 of these discovery behaviors.`);
      }
      
      blueprintInjection = injectionParts.join('\n');
    }

    // Add roleplay-specific scenario context and discovery questions (from custom lesson)
    if (roleplay.scenarioContext || (roleplay.discoveryQuestions && roleplay.discoveryQuestions.length > 0)) {
      const roleplayContextParts: string[] = [];
      
      if (roleplay.scenarioContext) {
        roleplayContextParts.push(`
=== CLIENT-SPECIFIC SCENARIO CONTEXT ===
You are operating in the following specific business context. Use this information to make your responses highly relevant and realistic:
${roleplay.scenarioContext}

BEHAVIOR: Reference specific industry terms, challenges, and opportunities from this context throughout the conversation.`);
      }
      
      if (roleplay.discoveryQuestions && roleplay.discoveryQuestions.length > 0) {
        roleplayContextParts.push(`
=== DISCOVERY QUESTIONS TO TRACK ===
The sales rep should ask questions similar to these during the conversation:
${roleplay.discoveryQuestions.slice(0, 5).map((q: string, i: number) => `${i + 1}. ${q}`).join('\n')}

When the rep asks a question that semantically matches one of these, internally note it. The session is successful when at least 3 discovery questions have been asked effectively.`);
        
        // Merge with blueprintDiscoveryQuestions if not already present
        for (const dq of roleplay.discoveryQuestions) {
          if (!blueprintDiscoveryQuestions.includes(dq)) {
            blueprintDiscoveryQuestions.push(dq);
          }
        }
      }
      
      blueprintInjection = blueprintInjection + roleplayContextParts.join('\n');
    }

    // Get any uploaded documents for this roleplay
    const uploadedDocs = roleplayDocuments.get(id) || [];
    const documentContext = uploadedDocs.length > 0 
      ? `\n\n=== DOCUMENTS PROVIDED BY SALES REP (REVIEWING LIVE) ===\nIMPORTANT: You are actively reviewing these documents during this conversation. Reference specific content, ask probing questions about claims made, and challenge any data or statements. Engage as if you have the documents open in front of you.\n\n${uploadedDocs.map(d => `--- ${d.filename} ---\n${d.content}`).join('\n\n')}\n=== END DOCUMENTS ===\n`
      : '';

    // Construct messages for AI
    const messages = [
      { role: "system" as const, content: getSystemPrompt(persona, track, blueprintInjection) + documentContext },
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

      // Extract token usage for cost tracking
      const usage = completion.usage;
      const promptTokens = usage?.prompt_tokens || 0;
      const completionTokens = usage?.completion_tokens || 0;
      const costCalc = calculateLLMCost({ promptTokens, completionTokens }, "gpt-4o");

      // Log token usage per organization
      if (roleplay.organizationId) {
        logTokenUsage({
          organizationId: roleplay.organizationId,
          userId: roleplay.userId || undefined,
          model: "gpt-4o",
          promptTokens,
          completionTokens,
          feature: "roleplay"
        });
      }

      const aiContent = completion.choices[0].message.content;
      if (!aiContent) throw new Error("No response from AI");

      const parsed = JSON.parse(aiContent);
      
      const newMessages: { role: "user" | "assistant" | "system"; content: string }[] = [
        ...roleplay.messages,
        { role: "user" as const, content: sanitizePII(userMessage) },
        { role: "assistant" as const, content: parsed.reply }
      ];

      // Merge MEDDIC status (keep true if ever true)
      const currentMeddic = roleplay.meddicStatus;
      const updates = parsed.meddic_updates || {};
      
      // Implement specific keyword/intent detection for scorecard
      const text = userMessage.toLowerCase();
      const detectedUpdates: Record<string, boolean> = {
        metrics: text.includes("roi") || text.includes("test scores") || text.includes("retention") || text.includes("efficiency"),
        economic_buyer: text.includes("final sign-off") || text.includes("sign off") || text.includes("owns the budget") || text.includes("budget authority"),
        decision_criteria: text.includes("technical requirements") || text.includes("security standards") || text.includes("compliance") || text.includes("sso"),
        decision_process: text.includes("timeline") || text.includes("board approval") || text.includes("steps"),
        identify_pain: text.includes("pain") || text.includes("struggle") || text.includes("problem") || text.includes("challenge"),
        champion: text.includes("help me navigate") || text.includes("internal politics") || text.includes("advocate")
      };
      
      // Add paper_process detection for enterprise track (MEDDPIC)
      if (track === 'enterprise') {
        detectedUpdates.paper_process = text.includes("contract") || text.includes("legal review") || text.includes("procurement") || text.includes("msa") || text.includes("nda") || text.includes("security assessment");
      }

      const newMeddic: Record<string, boolean> = {
        metrics: currentMeddic.metrics || updates.metrics || detectedUpdates.metrics || false,
        economic_buyer: currentMeddic.economic_buyer || updates.economic_buyer || detectedUpdates.economic_buyer || false,
        decision_criteria: currentMeddic.decision_criteria || updates.decision_criteria || detectedUpdates.decision_criteria || false,
        decision_process: currentMeddic.decision_process || updates.decision_process || detectedUpdates.decision_process || false,
        identify_pain: currentMeddic.identify_pain || updates.identify_pain || detectedUpdates.identify_pain || false,
        champion: currentMeddic.champion || updates.champion || detectedUpdates.champion || false,
      };
      
      // Add paper_process for enterprise track (MEDDPIC)
      if (track === 'enterprise') {
        newMeddic.paper_process = (currentMeddic as any).paper_process || updates.paper_process || detectedUpdates.paper_process || false;
      }

      // Calculate MEDDIC/MEDDPIC completeness
      const totalCriteria = track === 'enterprise' ? 7 : 6; // MEDDPIC has 7, MEDDIC has 6
      const completedCount = Object.values(newMeddic).filter(Boolean).length;

      // Dynamic Scoring: Bonus points for curriculum-specific keywords
      const allText = (roleplay.messages.map(m => m.content).join(" ") + " " + userMessage).toLowerCase();
      
      let bonusScore = 0;
      // Extract keywords from discovery questions in curriculum
      const trackCurriculum = (curriculum as any)[track] || curriculum.k12;
      const salesKeywords = [
        "metrics", "roi", "budget", "timeline", "decision", "pain", "champion", 
        "stakeholder", "funding", "attendance", "learning", "outcomes", "impact",
        "criteria", "process", "authority", "approval", "evaluation"
      ];
      salesKeywords.forEach((kw: string) => {
        if (allText.includes(kw.toLowerCase())) bonusScore += 5;
      });

      const calculatedScore = Math.min(100, Math.round(completedCount * 15) + bonusScore);

      // Semantic validation for blueprint discovery questions
      // Check if user message is semantically similar to any blueprint discovery questions
      let discoveryMatchCount = 0;
      let matchedDiscoveryQuestions: string[] = [];
      
      if (blueprintDiscoveryQuestions.length > 0) {
        // Load persisted matched questions from roleplay record (database persistence)
        const existingMatches = new Set<string>((roleplay as any).matchedDiscoveryQuestions || []);
        
        // Simple semantic matching using keyword overlap and phrase similarity
        const userWords = new Set(userMessage.toLowerCase().split(/\s+/).filter((w: string) => w.length > 3));
        const allUserMessages = roleplay.messages
          .filter(m => m.role === 'user')
          .map(m => m.content.toLowerCase())
          .join(' ') + ' ' + userMessage.toLowerCase();
        
        for (const discoveryQ of blueprintDiscoveryQuestions) {
          if (existingMatches.has(discoveryQ)) continue; // Already matched
          
          const questionWords = new Set(discoveryQ.toLowerCase().split(/\s+/).filter(w => w.length > 3));
          
          // Calculate overlap score
          let overlapCount = 0;
          const questionWordsArray = Array.from(questionWords);
          for (const word of questionWordsArray) {
            if (userWords.has(word) || allUserMessages.includes(word)) {
              overlapCount++;
            }
          }
          
          // Also check for key phrases (2-3 word combinations)
          const questionLower = discoveryQ.toLowerCase();
          const keyPhrases = questionLower.match(/\b\w+\s+\w+(?:\s+\w+)?\b/g) || [];
          let phraseMatches = 0;
          for (const phrase of keyPhrases) {
            if (allUserMessages.includes(phrase)) {
              phraseMatches++;
            }
          }
          
          // Consider a match if significant overlap (>40% of question words) or phrase match
          const overlapRatio = questionWords.size > 0 ? overlapCount / questionWords.size : 0;
          if (overlapRatio >= 0.4 || phraseMatches >= 1) {
            existingMatches.add(discoveryQ);
          }
        }
        
        discoveryMatchCount = existingMatches.size;
        matchedDiscoveryQuestions = Array.from(existingMatches);
      }
      
      // Require at least 3 discovery questions for organizations with blueprints
      const minDiscoveryQuestions = 3;
      const hasEnoughDiscoveryQuestions = blueprintDiscoveryQuestions.length === 0 || 
                                          discoveryMatchCount >= minDiscoveryQuestions;

      // Session only ends when user explicitly requests it
      const lowerMessage = userMessage.toLowerCase().trim();
      const isManualEnd = lowerMessage.includes("i'm done") || 
                         lowerMessage.includes("check my score") ||
                         lowerMessage === "/end" ||
                         lowerMessage.startsWith("/end ");
      
      // Only allow finish if discovery question requirement is met
      const shouldFinish = isManualEnd && hasEnoughDiscoveryQuestions;
      const finishBlocked = isManualEnd && !hasEnoughDiscoveryQuestions;

      // Persona-specific MEDDIC Audit feedback
      let feedback = roleplay.feedback || "";
      if (shouldFinish) {
        const missing = Object.entries(newMeddic)
          .filter(([_, val]) => !val)
          .map(([key, _]) => key);
        
        const trackLabel = track === "enterprise" ? "Enterprise B2B" : "K-12 EdTech";
        const frameworkName = track === "enterprise" ? "MEDDPIC" : "MEDDIC";
        feedback = `${frameworkName} Audit Complete for ${persona} (${trackLabel}). You covered ${completedCount} out of ${totalCriteria} areas. `;
        
        const advice: string[] = [];
        const personaName = persona || "";
        
        // K-12 PERSONAS
        if (personaName.includes("Alessandro") || personaName.includes("Flores")) {
          if (!newMeddic.metrics) {
            advice.push("CRITICAL: You were talking to the CFO but never mentioned ROI, cost savings, or how this replaces existing tools. Alessandro sees you as a 'nice-to-have' luxury.");
          }
          if (!newMeddic.economic_buyer) {
            advice.push("You didn't establish budget authority or discuss funding sources like Title I or ESSER grants.");
          }
        } else if (personaName.includes("Greg") || personaName.includes("Simmons")) {
          if (!newMeddic.decision_criteria) {
            advice.push("CRITICAL: Greg asked about technical requirements but you couldn't answer. You needed to discuss LTI 1.3, SSO, Clever/ClassLink integrations.");
          }
          if (!newMeddic.decision_process) {
            advice.push("You didn't map out the technical evaluation process or security review timeline.");
          }
        } else if (personaName.includes("Maya") || personaName.includes("Patel")) {
          if (!newMeddic.identify_pain) {
            advice.push("CRITICAL: Maya wanted to champion your deal, but you didn't identify her personal pain (teacher burnout, being overwhelmed). She won't fight for you when things get tough.");
          }
          if (!newMeddic.champion) {
            advice.push("You didn't arm Maya with the data and talking points she needs to sell internally to the Board.");
          }
        } else if (personaName.includes("Linda") || personaName.includes("Wu")) {
          if (!newMeddic.decision_process) {
            advice.push("CRITICAL: Linda is the compliance gatekeeper. Without a Privacy Whitepaper or DPA ready, your deal will stall 6 months in legal review.");
          }
          if (!newMeddic.decision_criteria) {
            advice.push("You didn't address FERPA, COPPA, or data retention policies. Student data privacy is a dealbreaker.");
          }
        } else if (personaName.includes("Karen") || personaName.includes("Whitmore")) {
          if (!newMeddic.metrics) {
            advice.push("CRITICAL: Karen trains 500 teachers. If you can't prove quick adoption metrics and ease of use, she'll quietly sink the deal.");
          }
          if (!newMeddic.identify_pain) {
            advice.push("You didn't address Karen's pain of 'one more thing on my plate.' Implementation burden is her top concern.");
          }
        }
        // ENTERPRISE PERSONAS
        else if (personaName.includes("Rick") || personaName.includes("Morrison")) {
          if (!newMeddic.metrics) {
            advice.push("CRITICAL: You were talking to the CFO but never quantified ROI in dollars. Rick needs payback period, cost-per-employee reduction, and productivity gains to approve spend.");
          }
          if (!newMeddic.economic_buyer) {
            advice.push("You didn't confirm budget authority or understand the fiscal year timeline. Enterprise deals die when they miss budget cycles.");
          }
        } else if (personaName.includes("Sarah") || personaName.includes("Chen")) {
          if (!newMeddic.identify_pain) {
            advice.push("CRITICAL: Sarah wanted to champion your deal, but you didn't identify her personal pain (L&D being seen as a cost center, low engagement rates). She won't fight for you with the CHRO.");
          }
          if (!newMeddic.champion) {
            advice.push("You didn't arm Sarah with executive-ready materials and business case data to sell internally.");
          }
        } else if (personaName.includes("David") || personaName.includes("Park")) {
          if (!newMeddic.decision_criteria) {
            advice.push("CRITICAL: David asked about integration requirements. You needed to discuss SCIM provisioning, SAML 2.0 SSO, and Workday/SAP HRIS integrations.");
          }
          if (!newMeddic.decision_process) {
            advice.push("You didn't map out the IT security review process or discuss API documentation availability.");
          }
        } else if (personaName.includes("Valeria") || personaName.includes("Cruz")) {
          if (!newMeddic.decision_process) {
            advice.push("CRITICAL: Valeria is the compliance gatekeeper. Without SOC2 Type II reports and GDPR documentation ready, your deal will stall indefinitely in legal review.");
          }
          if (!newMeddic.decision_criteria) {
            advice.push("You didn't address GDPR, CCPA, or data residency requirements. Enterprise compliance is non-negotiable.");
          }
        } else if (personaName.includes("Marcus") || personaName.includes("Thompson")) {
          if (!newMeddic.metrics) {
            advice.push("CRITICAL: Marcus has been burned by low adoption. You needed to prove 90-day adoption rates and show how your platform drives engagement across global teams.");
          }
          if (!newMeddic.identify_pain) {
            advice.push("You didn't address Marcus's pain of 'yet another tool' and change management burden for 10,000 employees.");
          }
        }
        // Track-aware generic fallback
        else if (track === "enterprise") {
          if (missing.includes("metrics")) {
            advice.push("In enterprise SaaS, if you can't quantify productivity ROI and cost reduction, the CFO sees you as a nice-to-have that won't survive budget cuts.");
          }
          if (missing.includes("decision_process")) {
            advice.push("You didn't ask about procurement timeline or fiscal year cycles. Most enterprise deals die because they miss Q4 budget freezes.");
          }
        } else {
          if (missing.includes("metrics")) {
            advice.push("In K-12 EdTech, if you don't talk about student outcomes or teacher time-savings, the CFO sees you as a 'nice-to-have' luxury.");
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

      // Only update score and feedback when session is explicitly ended
      const updateData: any = {
        messages: newMessages,
        meddicStatus: newMeddic,
        // Accumulate token usage and costs
        totalInputTokens: (roleplay.totalInputTokens || 0) + promptTokens,
        totalOutputTokens: (roleplay.totalOutputTokens || 0) + completionTokens,
        estimatedCost: (roleplay.estimatedCost || 0) + costCalc.totalCost,
        // Persist matched discovery questions for semantic validation
        matchedDiscoveryQuestions: matchedDiscoveryQuestions,
      };
      
      if (shouldFinish) {
        updateData.score = calculatedScore;
        updateData.feedback = feedback;
      }
      
      const updatedRoleplay = await storage.updateRoleplay(id, updateData);

      // Build response with discovery question progress
      const response: any = {
        roleplay: updatedRoleplay,
        message: { role: "assistant", content: parsed.reply }
      };
      
      // Include discovery question progress if blueprint validation is active
      if (blueprintDiscoveryQuestions.length > 0) {
        response.discoveryProgress = {
          matched: discoveryMatchCount,
          required: minDiscoveryQuestions,
          total: blueprintDiscoveryQuestions.length,
          canFinish: hasEnoughDiscoveryQuestions,
          matchedQuestions: matchedDiscoveryQuestions
        };
      }
      
      // If finish was blocked due to discovery question requirement, send special message
      if (finishBlocked) {
        const remaining = minDiscoveryQuestions - discoveryMatchCount;
        response.finishBlocked = true;
        response.finishBlockedReason = `You need to ask ${remaining} more discovery question${remaining > 1 ? 's' : ''} before finishing. Your client's methodology requires demonstrating these key questions.`;
      }
      
      res.json(response);

    } catch (err: any) {
      console.error("AI Error:", createSanitizedLog({ error: err.message, stack: err.stack }));
      res.status(500).json({ message: "Failed to generate AI response" });
    }
  });

  // Text-to-Speech API endpoint for persona voice responses
  // Uses optionalAuth to support both authenticated and guest users
  app.post("/api/tts", optionalAuth, chatRateLimiter, async (req, res) => {
    const { text, voice, personaId } = req.body;
    
    if (!text || typeof text !== "string") {
      return res.status(400).json({ message: "Text is required" });
    }
    
    // Get voice from request or look up from persona
    let selectedVoice = voice || "alloy";
    if (personaId && !voice) {
      const persona = personas.find((p: any) => p.id === personaId);
      if (persona && persona.voice) {
        selectedVoice = persona.voice;
      }
    }
    
    // Validate voice option
    const validVoices = ["alloy", "echo", "fable", "nova", "onyx", "shimmer"];
    if (!validVoices.includes(selectedVoice)) {
      selectedVoice = "alloy";
    }
    
    try {
      const openai = new OpenAI({
        apiKey: process.env.AI_INTEGRATIONS_OPENAI_API_KEY,
        baseURL: process.env.AI_INTEGRATIONS_OPENAI_BASE_URL,
      });
      
      // Use gpt-audio-mini for text-to-speech
      const response = await openai.chat.completions.create({
        model: "gpt-audio-mini",
        modalities: ["text", "audio"],
        audio: {
          voice: selectedVoice as "alloy" | "echo" | "fable" | "nova" | "onyx" | "shimmer",
          format: "mp3"
        },
        messages: [
          {
            role: "system",
            content: "You are a voice synthesis assistant. Read the following text exactly as written, without adding any commentary or changes. Speak naturally and clearly."
          },
          {
            role: "user",
            content: `Please read this text aloud: "${text}"`
          }
        ],
        max_completion_tokens: 4096
      });
      
      // Log token usage for TTS (organization from request context)
      const ttsUsage = response.usage;
      const ttsOrgId = (req as any).organizationId;
      if (ttsOrgId && ttsUsage) {
        logTokenUsage({
          organizationId: ttsOrgId,
          model: "gpt-audio-mini",
          promptTokens: ttsUsage.prompt_tokens || 0,
          completionTokens: ttsUsage.completion_tokens || 0,
          feature: "tts"
        });
      }

      // Extract audio data from response
      const audioData = (response.choices[0]?.message as any)?.audio?.data;
      
      if (!audioData) {
        console.error("TTS Error: No audio data in response", response);
        return res.status(500).json({ message: "Failed to generate audio" });
      }
      
      // Return base64 audio data
      res.json({
        audio: audioData,
        format: "mp3",
        voice: selectedVoice
      });
      
    } catch (err: any) {
      console.error("TTS Error:", createSanitizedLog({ error: err.message, stack: err.stack }));
      res.status(500).json({ message: "Failed to generate audio" });
    }
  });

  // User API routes (protected)
  app.post("/api/users", requireAuthentication, authRateLimiter, async (req, res) => {
    const { name, baselineLevel, preferredTrack, diagnosticScore, diagnosticCategoryScores } = req.body;
    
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
      diagnosticCategoryScores: diagnosticCategoryScores || null,
    });
    
    await createAuditLog({
      req,
      action: "user_created",
      resourceType: "user",
      resourceId: user.id.toString(),
      organizationId: req.organizationId || undefined,
      details: {
        after: { name: user.name, baselineLevel, preferredTrack },
        description: `Created user: ${user.name}`,
      },
    });
    res.status(201).json(user);
  });

  app.get("/api/users", requireAuthentication, async (req, res) => {
    try {
      const callerOrgId = (req as any).organizationId;
      const clerkUserId = req.clerkUserId;
      
      // Require organization context for security
      if (!callerOrgId) {
        return res.status(403).json({ message: "Organization context required" });
      }
      
      const callerOrg = await storage.getOrganization(callerOrgId);
      
      // Check caller's org roles
      let callerIsOrgAdmin = false;
      if (clerkUserId) {
        const [callerUser] = await db.select().from(users).where(eq(users.clerkUserId, clerkUserId));
        callerIsOrgAdmin = callerUser && ((callerUser.orgRoles as string[]) || []).includes("admin");
      }
      
      let list = await storage.getUsers();
      
      // Filter by organization and role-based access
      if (!hasPartnerAdminAccess(callerOrg, clerkUserId)) {
        // For client orgs: only org admins can see full user list
        // Learners only see themselves
        if (!callerIsOrgAdmin) {
          // Return only the current user for learners
          list = list.filter(user => user.clerkUserId === clerkUserId);
        } else {
          // Org admins see their organization's users
          list = list.filter(user => user.organizationId === callerOrgId);
        }
      } else {
        // Master org can filter by organizationId query param
        const filterOrgId = req.query.organizationId;
        if (filterOrgId) {
          list = list.filter(user => user.organizationId === Number(filterOrgId));
        }
      }
      
      res.json(list);
    } catch (error) {
      console.error("Error fetching users:", error);
      res.status(500).json({ message: "Failed to fetch users" });
    }
  });

  // Update a user (learner)
  app.patch("/api/users/:id", requireAuthentication, async (req, res) => {
    try {
      const callerOrgId = (req as any).organizationId;
      const userId = parseInt(req.params.id);
      
      if (!callerOrgId) {
        return res.status(403).json({ message: "Organization context required" });
      }
      
      const callerOrg = await storage.getOrganization(callerOrgId);
      const clerkUserId = req.clerkUserId;
      if (!hasPartnerAdminAccess(callerOrg, clerkUserId)) {
        return res.status(403).json({ message: "Only master organization can update users" });
      }
      
      const existingUser = await storage.getUser(userId);
      if (!existingUser) {
        return res.status(404).json({ message: "User not found" });
      }
      
      const { name, email } = req.body;
      
      const updatedUser = await db.update(users)
        .set({
          name: name || existingUser.name,
          email: email || existingUser.email,
        })
        .where(eq(users.id, userId))
        .returning();
      
      res.json(updatedUser[0]);
    } catch (error) {
      console.error("Error updating user:", error);
      res.status(500).json({ message: "Failed to update user" });
    }
  });

  // Delete a user (learner)
  app.delete("/api/users/:id", requireAuthentication, async (req, res) => {
    try {
      const callerOrgId = (req as any).organizationId;
      const userId = parseInt(req.params.id);
      
      if (!callerOrgId) {
        return res.status(403).json({ message: "Organization context required" });
      }
      
      const callerOrg = await storage.getOrganization(callerOrgId);
      const clerkUserId = req.clerkUserId;
      if (!hasPartnerAdminAccess(callerOrg, clerkUserId)) {
        return res.status(403).json({ message: "Only master organization can delete users" });
      }
      
      const existingUser = await storage.getUser(userId);
      if (!existingUser) {
        return res.status(404).json({ message: "User not found" });
      }
      
      await db.delete(users).where(eq(users.id, userId));
      
      res.json({ success: true, message: "User deleted successfully" });
    } catch (error) {
      console.error("Error deleting user:", error);
      res.status(500).json({ message: "Failed to delete user" });
    }
  });

  // Get current user's organization data
  app.get("/api/my-organization", requireAuthentication, async (req, res) => {
    try {
      if (!req.organizationId) {
        return res.status(200).json(null);
      }
      const org = await storage.getOrganization(req.organizationId);
      if (!org) {
        return res.status(200).json(null);
      }
      
      // Check if organization has active custom content (blueprints)
      const activeBlueprints = await db.select({ id: clientBlueprints.id })
        .from(clientBlueprints)
        .where(and(
          eq(clientBlueprints.organizationId, org.id),
          eq(clientBlueprints.isActive, true)
        ))
        .limit(1);
      
      const hasCustomContent = activeBlueprints.length > 0;
      
      // Return safe organization data for the frontend
      res.json({
        id: org.id,
        name: org.name,
        slug: org.slug,
        logoUrl: org.logoUrl,
        brandColor: org.brandColor,
        defaultTrack: org.defaultTrack,
        hasCustomContent,
      });
    } catch (error) {
      console.error("Error fetching user organization:", error);
      res.status(500).json({ message: "Failed to fetch organization" });
    }
  });

  // Get current user's organization roles
  app.get("/api/my-roles", requireAuthentication, async (req, res) => {
    try {
      const clerkUserId = req.clerkUserId;
      const orgId = (req as any).organizationId;
      
      // Check if user is a super admin (universal admin across all orgs)
      const superAdminIds = (process.env.SUPER_ADMIN_IDS || "").split(",").map(id => id.trim()).filter(Boolean);
      const isSuperAdmin = clerkUserId ? superAdminIds.includes(clerkUserId) : false;
      
      if (!clerkUserId) {
        return res.json({ roles: ["learner"], isOrgAdmin: false, isLearner: true, isPartnerAdmin: false });
      }
      
      const [user] = await db.select().from(users)
        .where(eq(users.clerkUserId, clerkUserId));
      
      if (!user) {
        return res.json({ roles: ["learner"], isOrgAdmin: isSuperAdmin, isLearner: true, isPartnerAdmin: isSuperAdmin });
      }
      
      // Check if user is in master org (Partner Admin) OR is a super admin
      let isPartnerAdmin = isSuperAdmin;
      if (orgId && !isPartnerAdmin) {
        const userOrg = await storage.getOrganization(orgId);
        isPartnerAdmin = !!userOrg?.isMaster;
      }
      
      const hasAdminRole = (user.orgRoles as string[] || []).includes("admin");
      
      res.json({ 
        roles: user.orgRoles || ["learner"],
        isOrgAdmin: hasAdminRole || isPartnerAdmin,
        isLearner: (user.orgRoles as string[] || []).includes("learner"),
        isPartnerAdmin,
      });
    } catch (error) {
      console.error("Error fetching user roles:", error);
      res.status(500).json({ message: "Failed to fetch roles" });
    }
  });

  // ========================================
  // LESSON VIDEO ENDPOINTS
  // ========================================

  // Upload video for a lesson (Admin only - Partner Admin or Org Admin)
  app.post("/api/lesson-videos", requireAuthentication, videoUpload.single('video'), async (req, res) => {
    try {
      const orgId = (req as any).organizationId;
      const clerkUserId = req.clerkUserId;
      
      if (!orgId || !clerkUserId) {
        return res.status(403).json({ message: "Authentication required" });
      }
      
      // Check if user is admin (org admin or partner admin)
      const [user] = await db.select().from(users)
        .where(eq(users.clerkUserId, clerkUserId));
      
      if (!user) {
        return res.status(404).json({ message: "User not found" });
      }
      
      const userOrg = await storage.getOrganization(orgId);
      const isOrgAdmin = (user.orgRoles as string[] || []).includes("admin");
      const superAdminIds = (process.env.SUPER_ADMIN_IDS || "").split(",").map(id => id.trim()).filter(Boolean);
      const isSuperAdmin = superAdminIds.includes(clerkUserId);
      const isPartnerAdmin = userOrg?.isMaster || isSuperAdmin;
      
      if (!isOrgAdmin && !isPartnerAdmin) {
        return res.status(403).json({ message: "Admin access required to upload videos" });
      }
      
      const file = req.file;
      if (!file) {
        return res.status(400).json({ message: "No video file provided" });
      }
      
      const { lessonId, track, targetOrgId } = req.body;
      
      if (!lessonId || !track) {
        // Clean up uploaded file
        if (file.path && fs.existsSync(file.path)) {
          fs.unlinkSync(file.path);
        }
        return res.status(400).json({ message: "lessonId and track are required" });
      }
      
      // Partner Admin can upload to any org, Org Admin only to their own
      const videoOrgId = isPartnerAdmin && targetOrgId ? parseInt(targetOrgId) : orgId;
      
      // Check for existing video for this lesson/org combo and delete it
      const existingVideos = await db.select().from(lessonVideos)
        .where(and(
          eq(lessonVideos.organizationId, videoOrgId),
          eq(lessonVideos.lessonId, lessonId),
          eq(lessonVideos.track, track)
        ));
      
      for (const existing of existingVideos) {
        // Delete old file from object storage if it exists
        if (existing.videoUrl) {
          try {
            const objectStorage = new ObjectStorageService();
            const privateDir = objectStorage.getPrivateObjectDir();
            const bucketName = privateDir.split('/')[1];
            const objectName = existing.videoUrl.startsWith('/objects/') 
              ? existing.videoUrl.slice('/objects/'.length) 
              : existing.videoUrl;
            const bucket = objectStorageClient.bucket(bucketName);
            const objectFile = bucket.file(objectName);
            const [exists] = await objectFile.exists();
            if (exists) {
              await objectFile.delete();
            }
          } catch (e) {
            console.warn("Could not delete old video from storage:", e);
          }
        }
        await db.delete(lessonVideos).where(eq(lessonVideos.id, existing.id));
      }
      
      // Upload file to object storage
      const objectStorage = new ObjectStorageService();
      const ext = path.extname(file.originalname).toLowerCase() || '.mp4';
      const objectName = `lesson-videos/${videoOrgId}/${lessonId}_${Date.now()}${ext}`;
      
      // Get bucket from private object dir
      const privateDir = objectStorage.getPrivateObjectDir();
      const bucketName = privateDir.split('/')[1];
      const bucket = objectStorageClient.bucket(bucketName);
      const objectFile = bucket.file(objectName);
      
      // Read temp file and upload to object storage
      const fileBuffer = fs.readFileSync(file.path);
      await objectFile.save(fileBuffer, {
        metadata: {
          contentType: file.mimetype,
        },
      });
      
      // Clean up temp file
      if (fs.existsSync(file.path)) {
        fs.unlinkSync(file.path);
      }
      
      // Store the object path (normalized format)
      const objectPath = `/objects/${objectName}`;
      
      // Insert new video record
      const [video] = await db.insert(lessonVideos).values({
        organizationId: videoOrgId,
        lessonId,
        track,
        videoUrl: objectPath,
        fileName: file.originalname,
        fileSize: file.size,
        mimeType: file.mimetype,
        uploadedBy: user.id,
      }).returning();
      
      await createAuditLog({
        req,
        action: "lesson_video_uploaded",
        resourceType: "lesson_video",
        resourceId: String(video.id),
        details: {
          lessonId,
          track,
          fileName: file.originalname,
          fileSize: file.size,
          organizationId: videoOrgId,
        },
      });
      
      res.json(video);
    } catch (error) {
      console.error("Error uploading lesson video:", error);
      res.status(500).json({ message: "Failed to upload video" });
    }
  });

  // Get video for a specific lesson (authenticated users)
  app.get("/api/lesson-videos/:lessonId", requireAuthentication, async (req, res) => {
    try {
      const orgId = (req as any).organizationId;
      const { lessonId } = req.params;
      const { track } = req.query;
      
      if (!orgId) {
        return res.status(403).json({ message: "Organization context required" });
      }
      
      const [video] = await db.select().from(lessonVideos)
        .where(and(
          eq(lessonVideos.organizationId, orgId),
          eq(lessonVideos.lessonId, lessonId),
          track ? eq(lessonVideos.track, track as string) : sql`true`
        ))
        .limit(1);
      
      if (!video) {
        return res.status(404).json({ message: "No video found for this lesson" });
      }
      
      res.json(video);
    } catch (error) {
      console.error("Error fetching lesson video:", error);
      res.status(500).json({ message: "Failed to fetch video" });
    }
  });

  // Stream video file (authenticated users)
  app.get("/api/lesson-videos/:id/stream", requireAuthentication, async (req, res) => {
    try {
      const orgId = (req as any).organizationId;
      const videoId = parseInt(req.params.id);
      
      if (!orgId) {
        return res.status(403).json({ message: "Organization context required" });
      }
      
      const [video] = await db.select().from(lessonVideos)
        .where(eq(lessonVideos.id, videoId));
      
      if (!video) {
        return res.status(404).json({ message: "Video not found" });
      }
      
      // Verify user has access (same org or partner admin)
      const userOrg = await storage.getOrganization(orgId);
      if (video.organizationId !== orgId && !userOrg?.isMaster) {
        return res.status(403).json({ message: "Access denied" });
      }
      
      // Stream from object storage
      try {
        const objectStorage = new ObjectStorageService();
        const privateDir = objectStorage.getPrivateObjectDir();
        const bucketName = privateDir.split('/')[1];
        
        // Extract object name from stored path (e.g., /objects/lesson-videos/1/... -> lesson-videos/1/...)
        const objectName = video.videoUrl.startsWith('/objects/') 
          ? video.videoUrl.slice('/objects/'.length) 
          : video.videoUrl;
        
        const bucket = objectStorageClient.bucket(bucketName);
        const objectFile = bucket.file(objectName);
        
        const [exists] = await objectFile.exists();
        if (!exists) {
          return res.status(404).json({ message: "Video file not found in storage" });
        }
        
        const [metadata] = await objectFile.getMetadata();
        const fileSize = parseInt(metadata.size as string) || video.fileSize || 0;
        const range = req.headers.range;
        
        if (range) {
          const parts = range.replace(/bytes=/, "").split("-");
          const start = parseInt(parts[0], 10);
          const end = parts[1] ? parseInt(parts[1], 10) : fileSize - 1;
          const chunksize = (end - start) + 1;
          
          res.writeHead(206, {
            'Content-Range': `bytes ${start}-${end}/${fileSize}`,
            'Accept-Ranges': 'bytes',
            'Content-Length': chunksize,
            'Content-Type': video.mimeType || 'video/mp4',
          });
          
          objectFile.createReadStream({ start, end }).pipe(res);
        } else {
          res.writeHead(200, {
            'Content-Length': fileSize,
            'Content-Type': video.mimeType || 'video/mp4',
          });
          objectFile.createReadStream().pipe(res);
        }
      } catch (storageError) {
        console.error("Error accessing video from storage:", storageError);
        return res.status(500).json({ message: "Failed to stream video" });
      }
    } catch (error) {
      console.error("Error streaming video:", error);
      res.status(500).json({ message: "Failed to stream video" });
    }
  });

  // Delete video (Admin only)
  app.delete("/api/lesson-videos/:id", requireAuthentication, async (req, res) => {
    try {
      const orgId = (req as any).organizationId;
      const clerkUserId = req.clerkUserId;
      const videoId = parseInt(req.params.id);
      
      if (!orgId || !clerkUserId) {
        return res.status(403).json({ message: "Authentication required" });
      }
      
      // Check if user is admin
      const [user] = await db.select().from(users)
        .where(eq(users.clerkUserId, clerkUserId));
      
      if (!user) {
        return res.status(404).json({ message: "User not found" });
      }
      
      const userOrg = await storage.getOrganization(orgId);
      const isOrgAdmin = (user.orgRoles as string[] || []).includes("admin");
      const superAdminIds = (process.env.SUPER_ADMIN_IDS || "").split(",").map(id => id.trim()).filter(Boolean);
      const isSuperAdmin = superAdminIds.includes(clerkUserId);
      const isPartnerAdmin = userOrg?.isMaster || isSuperAdmin;
      
      if (!isOrgAdmin && !isPartnerAdmin) {
        return res.status(403).json({ message: "Admin access required to delete videos" });
      }
      
      const [video] = await db.select().from(lessonVideos)
        .where(eq(lessonVideos.id, videoId));
      
      if (!video) {
        return res.status(404).json({ message: "Video not found" });
      }
      
      // Verify access (same org or partner admin)
      if (video.organizationId !== orgId && !isPartnerAdmin) {
        return res.status(403).json({ message: "Cannot delete videos from other organizations" });
      }
      
      // Delete file from object storage
      if (video.videoUrl) {
        try {
          const objectStorage = new ObjectStorageService();
          const privateDir = objectStorage.getPrivateObjectDir();
          const bucketName = privateDir.split('/')[1];
          const objectName = video.videoUrl.startsWith('/objects/') 
            ? video.videoUrl.slice('/objects/'.length) 
            : video.videoUrl;
          const bucket = objectStorageClient.bucket(bucketName);
          const objectFile = bucket.file(objectName);
          const [exists] = await objectFile.exists();
          if (exists) {
            await objectFile.delete();
          }
        } catch (e) {
          console.warn("Could not delete video from storage:", e);
        }
      }
      
      await db.delete(lessonVideos).where(eq(lessonVideos.id, videoId));
      
      await createAuditLog({
        req,
        action: "lesson_video_deleted",
        resourceType: "lesson_video",
        resourceId: String(videoId),
        details: {
          lessonId: video.lessonId,
          track: video.track,
          fileName: video.fileName,
          organizationId: video.organizationId,
        },
      });
      
      res.json({ success: true });
    } catch (error) {
      console.error("Error deleting lesson video:", error);
      res.status(500).json({ message: "Failed to delete video" });
    }
  });

  // Update user's organization roles (Partner Admin or Org Admin only)
  app.patch("/api/users/:id/roles", requireAuthentication, async (req, res) => {
    try {
      const callerOrgId = (req as any).organizationId;
      const userId = parseInt(req.params.id);
      const { roles } = req.body;
      
      if (!callerOrgId) {
        return res.status(403).json({ message: "Organization context required" });
      }
      
      // Validate roles array
      const validRoles = ["learner", "admin"];
      if (!Array.isArray(roles) || !roles.every(r => validRoles.includes(r))) {
        return res.status(400).json({ message: "Invalid roles. Must be array of 'learner' and/or 'admin'" });
      }
      
      // Ensure at least one role is assigned
      if (roles.length === 0) {
        return res.status(400).json({ message: "User must have at least one role" });
      }
      
      const callerOrg = await storage.getOrganization(callerOrgId);
      const existingUser = await storage.getUser(userId);
      
      if (!existingUser) {
        return res.status(404).json({ message: "User not found" });
      }
      
      // Only master org (Partner Admin) or same-org admin can update roles
      const clerkUserId = req.clerkUserId;
      const [callerUser] = await db.select().from(users)
        .where(eq(users.clerkUserId, clerkUserId || ''));
      
      const callerIsOrgAdmin = callerUser && (callerUser.orgRoles as string[] || []).includes("admin");
      const isSameOrg = existingUser.organizationId === callerOrgId;
      
      if (!hasPartnerAdminAccess(callerOrg, clerkUserId) && (!callerIsOrgAdmin || !isSameOrg)) {
        return res.status(403).json({ message: "Insufficient permissions to update user roles" });
      }
      
      // Partner Admin can update any user, Org Admin can only update their org's users
      if (!hasPartnerAdminAccess(callerOrg, clerkUserId) && existingUser.organizationId !== callerOrgId) {
        return res.status(403).json({ message: "Cannot update users from other organizations" });
      }
      
      const [updatedUser] = await db.update(users)
        .set({ orgRoles: roles })
        .where(eq(users.id, userId))
        .returning();
      
      res.json(updatedUser);
    } catch (error) {
      console.error("Error updating user roles:", error);
      res.status(500).json({ message: "Failed to update user roles" });
    }
  });

  // Get active blueprint content for the user's organization (for custom lessons)
  app.get("/api/my-blueprint", requireAuthentication, async (req, res) => {
    try {
      if (!req.organizationId) {
        return res.status(200).json(null);
      }
      
      // Get the active blueprint for this organization
      const [activeBlueprint] = await db.select().from(clientBlueprints)
        .where(and(
          eq(clientBlueprints.organizationId, req.organizationId),
          eq(clientBlueprints.isActive, true)
        ))
        .orderBy(desc(clientBlueprints.updatedAt))
        .limit(1);
      
      if (!activeBlueprint) {
        return res.status(200).json(null);
      }
      
      // Return the blueprint with extracted content for lesson rendering
      res.json({
        id: activeBlueprint.id,
        name: activeBlueprint.name,
        extractedData: activeBlueprint.extractedData,
        track: activeBlueprint.track,
      });
    } catch (error) {
      console.error("Error fetching user blueprint:", error);
      res.status(500).json({ message: "Failed to fetch blueprint" });
    }
  });

  // Get ALL active blueprints for the user's organization (as courses)
  app.get("/api/my-blueprints", requireAuthentication, async (req, res) => {
    try {
      if (!req.organizationId) {
        return res.status(200).json([]);
      }
      
      // Get all active blueprints for this organization
      const activeBlueprints = await db.select().from(clientBlueprints)
        .where(and(
          eq(clientBlueprints.organizationId, req.organizationId),
          eq(clientBlueprints.isActive, true)
        ))
        .orderBy(desc(clientBlueprints.updatedAt));
      
      // Return blueprints with extracted content for course/lesson rendering
      const courses = activeBlueprints.map(bp => ({
        id: bp.id,
        name: bp.name,
        extractedData: bp.extractedData,
        track: bp.track,
        courseTitle: (bp.extractedData as any)?.courseTitle || bp.name,
        lessonTitle: (bp.extractedData as any)?.lessonTitle,
        subjectName: (bp.extractedData as any)?.subjectName,
        trackName: (bp.extractedData as any)?.trackName,
      }));
      
      res.json(courses);
    } catch (error) {
      console.error("Error fetching user blueprints:", error);
      res.status(500).json({ message: "Failed to fetch blueprints" });
    }
  });

  // Get organization analytics for org admins
  app.get("/api/org-analytics", requireAuthentication, async (req, res) => {
    try {
      const clerkUserId = req.clerkUserId;
      const orgId = req.organizationId;
      
      if (!clerkUserId || !orgId) {
        return res.status(403).json({ message: "Organization context required" });
      }
      
      // Check if user is an org admin
      const [user] = await db.select().from(users).where(eq(users.clerkUserId, clerkUserId));
      if (!user) {
        return res.status(403).json({ message: "User not found" });
      }
      
      const userRoles = (user.orgRoles as string[]) || ["learner"];
      if (!userRoles.includes("admin")) {
        return res.status(403).json({ message: "Organization admin access required" });
      }
      
      // Get org-wide analytics
      const orgUsers = await db.select().from(users).where(eq(users.organizationId, orgId));
      const orgRoleplays = await db.select().from(roleplays).where(eq(roleplays.organizationId, orgId));
      
      const completedRoleplays = orgRoleplays.filter(rp => rp.feedback !== null);
      const scores = completedRoleplays.map(rp => rp.score || 0).filter(s => s > 0);
      const averageScore = scores.length > 0 ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : 0;
      
      res.json({
        totalUsers: orgUsers.length,
        totalRoleplays: orgRoleplays.length,
        completedRoleplays: completedRoleplays.length,
        averageScore,
      });
    } catch (error) {
      console.error("Error fetching org analytics:", error);
      res.status(500).json({ message: "Failed to fetch analytics" });
    }
  });

  app.get("/api/users/:id", requireAuthentication, async (req, res) => {
    try {
      const id = Number(req.params.id);
      const user = await storage.getUser(id);
      if (!user) return res.status(404).json({ message: "User not found" });
      
      // Organization access check - require org context
      const callerOrgId = (req as any).organizationId;
      if (!callerOrgId) {
        return res.status(403).json({ message: "Organization context required" });
      }
      
      const callerOrg = await storage.getOrganization(callerOrgId);
      const clerkUserId = req.clerkUserId;
      if (!hasPartnerAdminAccess(callerOrg, clerkUserId) && user.organizationId && user.organizationId !== callerOrgId) {
        return res.status(403).json({ message: "Access denied" });
      }
      
      res.json(user);
    } catch (error) {
      console.error("Error fetching user:", error);
      res.status(500).json({ message: "Failed to fetch user" });
    }
  });

  app.patch("/api/users/:id", requireAuthentication, async (req, res) => {
    try {
      const id = Number(req.params.id);
      const existingUser = await storage.getUser(id);
      if (!existingUser) {
        return res.status(404).json({ message: "User not found" });
      }
      
      // Organization access check - require org context
      const callerOrgId = (req as any).organizationId;
      if (!callerOrgId) {
        return res.status(403).json({ message: "Organization context required" });
      }
      
      const callerOrg = await storage.getOrganization(callerOrgId);
      const clerkUserId = req.clerkUserId;
      if (!hasPartnerAdminAccess(callerOrg, clerkUserId) && existingUser.organizationId && existingUser.organizationId !== callerOrgId) {
        return res.status(403).json({ message: "Access denied" });
      }
      
      const user = await storage.updateUser(id, req.body);
      
      await createAuditLog({
        req,
        action: "user_updated",
        resourceType: "user",
        resourceId: id.toString(),
        organizationId: req.organizationId || undefined,
        details: {
          before: existingUser ? { name: existingUser.name } : undefined,
          after: req.body,
          description: `Updated user: ${user.name}`,
        },
      });
      
      res.json(user);
    } catch (error) {
      console.error("Error updating user:", error);
      res.status(500).json({ message: "Failed to update user" });
    }
  });

  // AI Manager Insight endpoint (protected)
  app.post("/api/manager/insight", requireAuthentication, async (req, res) => {
    try {
      const { lowestCategory, categoryScore, track } = req.body;
      
      if (!lowestCategory) {
        return res.status(400).json({ message: "Missing lowestCategory" });
      }

      const categoryInsights: Record<string, { context: string; tip: string }> = {
        metrics: {
          context: "quantifying ROI and business impact",
          tip: "Your team is struggling to quantify the value proposition. Remind them to always ask: 'What would a 10% improvement in [outcome] mean for your budget?' and prepare specific case studies with dollar amounts."
        },
        economic_buyer: {
          context: "identifying budget authority",
          tip: "Your team isn't reaching the economic buyer. Coach them to ask: 'Who controls the discretionary budget for initiatives like this?' and 'Who signs the final contract?' early in discovery."
        },
        decision_criteria: {
          context: "uncovering technical requirements",
          tip: "Your team needs to better understand evaluation criteria. Train them to ask: 'What would a successful pilot look like?' and 'What are your must-have requirements vs. nice-to-haves?'"
        },
        decision_process: {
          context: "EdTech procurement timelines",
          tip: track === "k12" 
            ? "Your team is struggling with EdTech procurement timelines. Remind them to ask about the March Board Approval window for the upcoming school year and Title I funding cycles."
            : "Your team needs to map enterprise buying processes. Coach them to ask: 'Walk me through how you've purchased similar solutions before' and 'What stakeholders need to sign off?'"
        },
        paper_process: {
          context: "contract negotiations and procurement processes",
          tip: "Your team is struggling with the Paper Process. Coach them to ask: 'What does your legal review timeline typically look like?' and 'Who needs to sign off on the MSA and what security assessments are required?' This is critical for enterprise deals where procurement can add 30-60 days."
        },
        identify_pain: {
          context: "uncovering real business pain",
          tip: "Your team isn't digging deep enough into pain points. Train them to use the 3-Why technique: after the prospect mentions a problem, ask 'Why is that a problem for you?' three times to get to the real pain."
        },
        champion: {
          context: "building internal advocates",
          tip: "Your team isn't cultivating champions. Remind them to ask: 'If you loved this solution, who else would you need to convince?' and 'Would you be comfortable presenting this to your leadership team?'"
        }
      };

      const insight = categoryInsights[lowestCategory] || categoryInsights.decision_process;
      
      const frameworkName = track === "enterprise" ? "MEDDPIC" : "MEDDIC";
      const completion = await openai.chat.completions.create({
        model: "gpt-4o-mini",
        messages: [
          {
            role: "system",
            content: `You are an expert sales coach specializing in the ${frameworkName} methodology for ${track === "k12" ? "EdTech" : "Enterprise B2B"} sales. Generate a specific, actionable coaching insight based on the team's performance data. Be concise (2-3 sentences max) and provide a specific action the manager can take this week.`
          },
          {
            role: "user",
            content: `The team's lowest ${frameworkName} score is in "${lowestCategory}" at ${categoryScore}%. They primarily sell to the ${track === "k12" ? "K-12 education" : "Enterprise/Corporate L&D"} market. 

Context: The team is struggling with ${insight.context}.

Generate a coaching tip that:
1. Acknowledges the specific weakness in ${lowestCategory.replace(/_/g, ' ')}
2. Provides a concrete action or question to practice
3. Is specific to the ${track === "k12" ? "K-12 EdTech" : "Enterprise B2B"} market context${track === "enterprise" && lowestCategory === "paper_process" ? "\n4. Focus on contract negotiations, MSA requirements, legal review timelines, and procurement processes" : ""}`
          }
        ],
        max_tokens: 200,
      });

      // Log token usage for coaching insights
      const coachingUsage = completion.usage;
      const coachingOrgId = (req as any).organizationId;
      if (coachingOrgId && coachingUsage) {
        logTokenUsage({
          organizationId: coachingOrgId,
          model: "gpt-4o-mini",
          promptTokens: coachingUsage.prompt_tokens || 0,
          completionTokens: coachingUsage.completion_tokens || 0,
          feature: "coaching_insights"
        });
      }

      const aiTip = completion.choices[0]?.message?.content || insight.tip;

      res.json({
        category: lowestCategory,
        score: categoryScore,
        insight: aiTip,
        fallbackTip: insight.tip
      });
    } catch (error) {
      console.error("Error generating manager insight:", error);
      res.status(500).json({ message: "Failed to generate insight" });
    }
  });

  // Review Question Attempts API (protected)
  app.post("/api/review-attempts", requireAuthentication, async (req, res) => {
    const { lessonId, questionIndex, meddicLetter, wasCorrect, attemptNumber } = req.body;
    
    if (!lessonId || typeof questionIndex !== "number" || !meddicLetter || typeof wasCorrect !== "boolean") {
      return res.status(400).json({ message: "Invalid attempt data" });
    }
    
    const attempt = await storage.logReviewAttempt({
      lessonId,
      questionIndex,
      meddicLetter,
      wasCorrect,
      attemptNumber: attemptNumber || 1,
    });
    res.status(201).json(attempt);
  });

  app.get("/api/review-progress", requireAuthentication, async (req, res) => {
    const progress = await storage.getReviewProgress();
    res.json(progress);
  });

  app.get("/api/review-attempts/count", requireAuthentication, async (req, res) => {
    const { lessonId, questionIndex } = req.query;
    if (!lessonId || questionIndex === undefined) {
      return res.status(400).json({ message: "Missing lessonId or questionIndex" });
    }
    const count = await storage.getAttemptCount(lessonId as string, Number(questionIndex));
    res.json({ count });
  });

  // ============ ORGANIZATION / PARTNER ADMIN ROUTES (protected) ============

  // Get all organizations
  app.get("/api/organizations", requireAuthentication, organizationRateLimiter, async (_req, res) => {
    try {
      const orgs = await storage.getOrganizations();
      res.json(orgs);
    } catch (error) {
      console.error("Error fetching organizations:", error);
      res.status(500).json({ message: "Failed to fetch organizations" });
    }
  });

  // Get master organization
  app.get("/api/organizations/master", requireAuthentication, async (_req, res) => {
    try {
      const master = await storage.getMasterOrganization();
      res.json(master || null);
    } catch (error) {
      console.error("Error fetching master organization:", error);
      res.status(500).json({ message: "Failed to fetch master organization" });
    }
  });

  // Get single organization
  app.get("/api/organizations/:id", requireAuthentication, async (req, res) => {
    try {
      const org = await storage.getOrganization(Number(req.params.id));
      if (!org) return res.status(404).json({ message: "Organization not found" });
      res.json(org);
    } catch (error) {
      console.error("Error fetching organization:", error);
      res.status(500).json({ message: "Failed to fetch organization" });
    }
  });

  // Create organization with optional clone from master
  const createOrgSchema = z.object({
    name: z.string().min(1, "Organization name is required"),
    slug: z.string().min(1, "Slug is required").regex(/^[a-z0-9-]+$/, "Slug must be lowercase letters, numbers, and hyphens only"),
    brandColor: z.string().regex(/^#[0-9A-Fa-f]{6}$/, "Brand color must be a valid hex color").optional().default("#4900E7"),
    logoUrl: z.string().url().optional().nullable(),
    defaultTrack: z.enum(["k12", "enterprise", "custom"]).optional().default("k12"),
    cloneFromMaster: z.boolean().optional().default(false),
  });

  // Helper to generate slug from name
  const generateSlug = (name: string): string => {
    return name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .substring(0, 50);
  };

  app.post("/api/organizations", requireAuthentication, organizationRateLimiter, async (req, res) => {
    try {
      const parseResult = createOrgSchema.safeParse(req.body);
      if (!parseResult.success) {
        return res.status(400).json({ 
          message: parseResult.error.errors[0]?.message || "Invalid request data" 
        });
      }

      const { name, slug, brandColor, logoUrl, defaultTrack, cloneFromMaster } = parseResult.data;

      // Check if slug is already taken
      const existingOrg = await db.select().from(organizations).where(eq(organizations.slug, slug)).limit(1);
      if (existingOrg.length > 0) {
        return res.status(400).json({ message: "This subdomain is already taken. Please choose a different one." });
      }

      // Generate unique invite code server-side
      const inviteCode = `INV-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).substring(2, 8).toUpperCase()}`;

      let systemPrompts = null;
      let lessonStructures = null;

      // Clone from master if requested - deep copy to ensure independence
      if (cloneFromMaster) {
        const master = await storage.getMasterOrganization();
        if (master) {
          systemPrompts = master.systemPrompts ? JSON.parse(JSON.stringify(master.systemPrompts)) : null;
          lessonStructures = master.lessonStructures ? JSON.parse(JSON.stringify(master.lessonStructures)) : null;
        }
      }

      const org = await storage.createOrganization({
        name,
        slug,
        brandColor,
        logoUrl: logoUrl || null,
        defaultTrack,
        isMaster: false,
        inviteCode,
        systemPrompts,
        lessonStructures,
      });

      // Clone lessons from master organization to the new organization
      if (cloneFromMaster) {
        const master = await storage.getMasterOrganization();
        
        if (master) {
          // Fetch master lessons from the lessons table
          const masterLessons = await db.select().from(lessons).where(eq(lessons.organizationId, master.id));
          
          if (masterLessons.length > 0) {
            // Clone lessons from master org's lessons table
            for (const lesson of masterLessons) {
              await db.insert(lessons).values({
                lessonId: lesson.lessonId,
                organizationId: org.id,
                track: lesson.track,
                letter: lesson.letter,
                title: lesson.title,
                theory: lesson.theory,
                discoveryQuestions: lesson.discoveryQuestions || [],
                finalExam: lesson.finalExam || null,
                courseKey: lesson.courseKey,
                sortOrder: lesson.sortOrder,
                isActive: lesson.isActive,
              });
            }
          } else {
            // Fallback: seed from curriculum.json if master has no lessons yet
            const curriculumData = curriculum as any;
            let sortOrder = 0;
            
            for (const track of ['k12', 'enterprise']) {
              const trackData = curriculumData[track];
              if (!trackData?.courses) continue;
              
              for (const [courseKey, courseData] of Object.entries(trackData.courses)) {
                const course = courseData as any;
                if (!course.lessons) continue;
                
                for (const lesson of course.lessons) {
                  await db.insert(lessons).values({
                    lessonId: lesson.id,
                    organizationId: org.id,
                    track,
                    letter: lesson.letter,
                    title: lesson.title,
                    theory: lesson.theory,
                    discoveryQuestions: lesson.discovery_questions || [],
                    finalExam: lesson.final_exam || null,
                    courseKey,
                    sortOrder: sortOrder++,
                    isActive: true,
                  });
                }
              }
            }
          }
        }
      }

      await createAuditLog({
        req,
        action: "organization_created",
        resourceType: "organization",
        resourceId: org.id.toString(),
        organizationId: org.id,
        details: {
          after: { name: org.name, slug: org.slug, inviteCode: org.inviteCode, cloneFromMaster },
          description: `Created organization: ${org.name}`,
        },
      });

      res.status(201).json(org);
    } catch (error) {
      console.error("Error creating organization:", error);
      res.status(500).json({ message: "Failed to create organization" });
    }
  });

  // Update organization
  const updateOrgSchema = z.object({
    name: z.string().min(1).optional(),
    logoUrl: z.string().optional().nullable(),
    brandColor: z.string().optional().nullable(),
    defaultTrack: z.enum(["k12", "enterprise", "custom"]).optional(),
    emailDomain: z.string().optional().nullable(),
    welcomeEmailSubject: z.string().optional().nullable(),
    welcomeEmailBody: z.string().optional().nullable(),
    systemPrompts: z.object({
      k12: z.string().optional(),
      enterprise: z.string().optional(),
    }).optional(),
    lessonStructures: z.object({
      k12: z.array(z.any()).optional(),
      enterprise: z.array(z.any()).optional(),
    }).optional(),
    require2FA: z.boolean().optional(),
    sessionTimeoutMinutes: z.number().min(5).max(480).optional(),
  });

  app.patch("/api/organizations/:id", requireAuthentication, async (req, res) => {
    try {
      const org = await storage.getOrganization(Number(req.params.id));
      if (!org) return res.status(404).json({ message: "Organization not found" });

      const parseResult = updateOrgSchema.safeParse(req.body);
      if (!parseResult.success) {
        return res.status(400).json({ 
          message: parseResult.error.errors[0]?.message || "Invalid request data" 
        });
      }

      const updated = await storage.updateOrganization(Number(req.params.id), parseResult.data);
      
      // Determine specific action based on what was updated
      let action: "ai_vibe_updated" | "lesson_structure_updated" | "system_prompt_updated" | "security_settings_updated" | "organization_updated" = "organization_updated";
      let resourceType: "organization" | "ai_vibe" | "lesson" | "system_prompt" | "security" = "organization";
      
      if (parseResult.data.systemPrompts) {
        action = "system_prompt_updated";
        resourceType = "system_prompt";
      } else if (parseResult.data.lessonStructures) {
        action = "lesson_structure_updated";
        resourceType = "lesson";
      } else if (parseResult.data.require2FA !== undefined || parseResult.data.sessionTimeoutMinutes !== undefined) {
        action = "security_settings_updated";
        resourceType = "security";
      }
      
      await createAuditLog({
        req,
        action,
        resourceType,
        resourceId: req.params.id,
        organizationId: org.id,
        details: {
          before: { name: org.name, systemPrompts: org.systemPrompts, lessonStructures: org.lessonStructures },
          after: parseResult.data,
          description: `Updated organization: ${org.name}`,
        },
      });
      
      res.json(updated);
    } catch (error) {
      console.error("Error updating organization:", error);
      res.status(500).json({ message: "Failed to update organization" });
    }
  });

  // Upload organization logo
  app.post("/api/organizations/:id/logo", requireAuthentication, upload.single('logo'), async (req, res) => {
    try {
      const orgId = Number(req.params.id);
      const org = await storage.getOrganization(orgId);
      if (!org) {
        return res.status(404).json({ message: "Organization not found" });
      }

      // Verify caller has access (must be master org user or super admin)
      const callerOrgId = (req as any).organizationId;
      const callerOrg = await storage.getOrganization(callerOrgId);
      const clerkUserId = req.clerkUserId;
      if (!hasPartnerAdminAccess(callerOrg, clerkUserId)) {
        return res.status(403).json({ message: "Only Partner Admins can upload logos" });
      }

      if (!req.file) {
        return res.status(400).json({ message: "No file uploaded" });
      }

      const ext = path.extname(req.file.originalname).toLowerCase();
      if (!['.png', '.jpg', '.jpeg', '.gif', '.webp'].includes(ext)) {
        fs.unlinkSync(req.file.path);
        return res.status(400).json({ message: "Invalid file type. Only PNG, JPG, GIF, and WEBP images are allowed." });
      }

      // Read file and convert to base64 data URL for storage
      const fileBuffer = fs.readFileSync(req.file.path);
      const base64 = fileBuffer.toString('base64');
      const mimeType = req.file.mimetype || 'image/png';
      const dataUrl = `data:${mimeType};base64,${base64}`;

      // Clean up temp file
      fs.unlinkSync(req.file.path);

      // Update organization with data URL
      const updated = await storage.updateOrganization(orgId, { logoUrl: dataUrl });

      await createAuditLog({
        req,
        action: "organization_updated",
        resourceType: "organization",
        resourceId: orgId.toString(),
        organizationId: orgId,
        details: {
          description: `Uploaded logo for organization: ${org.name}`,
        },
      });

      res.json({ 
        success: true, 
        logoUrl: dataUrl,
        organization: updated 
      });
    } catch (error) {
      console.error("Error uploading logo:", error);
      // Clean up temp file on error
      if (req.file && fs.existsSync(req.file.path)) {
        fs.unlinkSync(req.file.path);
      }
      res.status(500).json({ message: "Failed to upload logo" });
    }
  });

  // Delete organization (cannot delete master or template organizations)
  app.delete("/api/organizations/:id", requireAuthentication, async (req, res) => {
    try {
      const org = await storage.getOrganization(Number(req.params.id));
      if (!org) return res.status(404).json({ message: "Organization not found" });
      if (org.isMaster) return res.status(403).json({ message: "Cannot delete master organization" });
      if (org.isTemplate) return res.status(403).json({ message: "Cannot delete template organization. Remove template status first." });

      await storage.deleteOrganization(Number(req.params.id));
      
      await createAuditLog({
        req,
        action: "organization_deleted",
        resourceType: "organization",
        resourceId: req.params.id,
        organizationId: org.id,
        details: {
          before: { name: org.name, inviteCode: org.inviteCode },
          description: `Deleted organization: ${org.name}`,
        },
      });
      
      res.json({ success: true });
    } catch (error) {
      console.error("Error deleting organization:", error);
      res.status(500).json({ message: "Failed to delete organization" });
    }
  });

  // Push Master lessons to selected client organizations
  // Allows Partner Admin to sync lesson updates from template to clients
  app.post("/api/organizations/push-lessons", requireAuthentication, async (req, res) => {
    try {
      const { targetOrganizationIds, overwrite } = req.body;
      
      if (!Array.isArray(targetOrganizationIds) || targetOrganizationIds.length === 0) {
        return res.status(400).json({ message: "targetOrganizationIds array is required" });
      }

      // Find the master/template organization
      const masterOrg = await db.select().from(organizations)
        .where(eq(organizations.isMaster, true))
        .limit(1);
      
      if (masterOrg.length === 0) {
        return res.status(404).json({ message: "Master organization not found" });
      }

      const master = masterOrg[0];
      
      // Get master lessons
      const masterLessons = await db.select().from(lessons)
        .where(eq(lessons.organizationId, master.id));
      
      if (masterLessons.length === 0) {
        return res.status(404).json({ message: "No lessons found in master organization" });
      }

      const results: { orgId: number; orgName: string; lessonsUpdated: number; status: string }[] = [];

      for (const targetId of targetOrganizationIds) {
        const targetOrg = await storage.getOrganization(Number(targetId));
        if (!targetOrg) {
          results.push({ orgId: targetId, orgName: 'Unknown', lessonsUpdated: 0, status: 'not_found' });
          continue;
        }
        
        // Skip master/template orgs
        if (targetOrg.isMaster || targetOrg.isTemplate) {
          results.push({ orgId: targetId, orgName: targetOrg.name, lessonsUpdated: 0, status: 'skipped_template' });
          continue;
        }

        try {
          if (overwrite) {
            // Delete existing lessons and replace with master lessons
            await db.delete(lessons).where(eq(lessons.organizationId, targetId));
          }

          // Check for active blueprints for this organization
          const orgBlueprintRecords = await db.select().from(clientBlueprints)
            .where(and(
              eq(clientBlueprints.organizationId, targetId),
              eq(clientBlueprints.isActive, true)
            ));

          // Group blueprints by track for easy lookup
          const blueprintsByTrack: Record<string, typeof orgBlueprintRecords[0]> = {};
          for (const bp of orgBlueprintRecords) {
            if (!blueprintsByTrack[bp.track]) {
              blueprintsByTrack[bp.track] = bp;
            }
          }

          let lessonsCreated = 0;
          let blueprintApplied = false;

          for (const masterLesson of masterLessons) {
            // Check if lesson already exists (by lessonId)
            const existing = await db.select().from(lessons)
              .where(and(
                eq(lessons.organizationId, targetId),
                eq(lessons.lessonId, masterLesson.lessonId)
              ))
              .limit(1);

            // Apply blueprint customizations if available for this track
            const blueprint = blueprintsByTrack[masterLesson.track];
            let customizedTheory = masterLesson.theory;
            let customizedQuestions = masterLesson.discoveryQuestions;
            let customizedFinalExam: string | null = masterLesson.finalExam;

            if (blueprint && blueprint.extractedData) {
              blueprintApplied = true;
              const bpData = blueprint.extractedData as any;
              
              // Inject Executive Summary into Theory
              if (bpData.executiveSummary) {
                customizedTheory = `${masterLesson.theory}\n\n---\n\n## Client-Specific Methodology\n\n${bpData.executiveSummary}`;
              }
              
              // Merge discovery questions from blueprint (new structured format)
              if (bpData.discoveryQuestions && Array.isArray(bpData.discoveryQuestions)) {
                const existingQuestions = Array.isArray(customizedQuestions) ? customizedQuestions : [];
                const blueprintQuestions = bpData.discoveryQuestions.map((dq: any) => 
                  typeof dq === 'string' ? `[Client-Specific] ${dq}` : `[Client-Specific] ${dq.question}`
                );
                customizedQuestions = [...existingQuestions, ...blueprintQuestions];
              }

              // Build enhanced final exam data with blueprint content
              let examData: any = {};
              try {
                examData = customizedFinalExam ? JSON.parse(customizedFinalExam) : {};
              } catch {
                examData = { originalExam: customizedFinalExam };
              }

              // Inject Knowledge Check MCQs into finalExam
              if (bpData.knowledgeCheck && Array.isArray(bpData.knowledgeCheck)) {
                examData.knowledgeCheck = bpData.knowledgeCheck.map((mcq: any) => ({
                  question: mcq.question,
                  options: mcq.options,
                  correctIndex: mcq.correctIndex,
                  explanation: mcq.explanation,
                  isClientSpecific: true
                }));
              }

              // Inject Buyer Personas into finalExam scenario
              if (bpData.buyerPersonas && Array.isArray(bpData.buyerPersonas)) {
                examData.clientPersonas = bpData.buyerPersonas.map((persona: any) => ({
                  title: persona.title,
                  description: persona.description,
                  painPoints: persona.painPoints,
                  motivations: persona.motivations,
                  objections: persona.objections
                }));
              }

              // Store discovery questions for semantic validation in roleplay
              if (bpData.discoveryQuestions && Array.isArray(bpData.discoveryQuestions)) {
                examData.blueprintDiscoveryQuestions = bpData.discoveryQuestions.map((dq: any) =>
                  typeof dq === 'string' ? dq : dq.question
                );
              }

              customizedFinalExam = JSON.stringify(examData);
            }

            if (existing.length === 0) {
              // Insert new lesson with potential blueprint customizations
              await db.insert(lessons).values({
                lessonId: masterLesson.lessonId,
                organizationId: targetId,
                track: masterLesson.track,
                letter: masterLesson.letter,
                title: masterLesson.title,
                theory: customizedTheory,
                discoveryQuestions: customizedQuestions,
                finalExam: customizedFinalExam,
                courseKey: masterLesson.courseKey,
                sortOrder: masterLesson.sortOrder,
                isActive: masterLesson.isActive,
              });
              lessonsCreated++;
            } else if (overwrite) {
              // Update existing lesson with potential blueprint customizations
              await db.update(lessons)
                .set({
                  title: masterLesson.title,
                  theory: customizedTheory,
                  discoveryQuestions: customizedQuestions,
                  finalExam: customizedFinalExam,
                  sortOrder: masterLesson.sortOrder,
                  isActive: masterLesson.isActive,
                  updatedAt: new Date(),
                })
                .where(eq(lessons.id, existing[0].id));
              lessonsCreated++;
            }
          }

          results.push({ 
            orgId: targetId, 
            orgName: targetOrg.name, 
            lessonsUpdated: lessonsCreated, 
            status: 'success',
            blueprintApplied 
          } as any);
          
          // Audit log
          await createAuditLog({
            req,
            action: "lessons_pushed",
            resourceType: "lesson",
            resourceId: String(targetId),
            organizationId: targetId,
            details: {
              sourceOrg: master.name,
              lessonsCount: lessonsCreated,
              overwrite: !!overwrite,
              blueprintApplied,
              description: blueprintApplied 
                ? `Pushed ${lessonsCreated} lessons from ${master.name} to ${targetOrg.name} with client blueprint customizations`
                : `Pushed ${lessonsCreated} lessons from ${master.name} to ${targetOrg.name}`,
            },
          });
        } catch (err) {
          console.error(`Error pushing lessons to org ${targetId}:`, err);
          results.push({ orgId: targetId, orgName: targetOrg.name, lessonsUpdated: 0, status: 'error' });
        }
      }

      res.json({ 
        success: true, 
        results,
        summary: {
          total: results.length,
          successful: results.filter(r => r.status === 'success').length,
          failed: results.filter(r => r.status === 'error' || r.status === 'not_found').length,
          skipped: results.filter(r => r.status === 'skipped_template').length,
        }
      });
    } catch (error) {
      console.error("Error pushing lessons:", error);
      res.status(500).json({ message: "Failed to push lessons" });
    }
  });

  // Get lessons for a specific organization (for viewing/editing)
  app.get("/api/organizations/:id/lessons", requireAuthentication, async (req, res) => {
    try {
      const orgId = Number(req.params.id);
      if (isNaN(orgId)) {
        return res.status(400).json({ message: "Invalid organization ID" });
      }

      const orgLessons = await db.select().from(lessons)
        .where(eq(lessons.organizationId, orgId))
        .orderBy(lessons.track, lessons.sortOrder);

      res.json(orgLessons);
    } catch (error) {
      console.error("Error fetching lessons:", error);
      res.status(500).json({ message: "Failed to fetch lessons" });
    }
  });

  // Delete a specific lesson (Partner Admin only)
  app.delete("/api/organizations/:orgId/lessons/:lessonId", requireAuthentication, async (req, res) => {
    try {
      const orgId = Number(req.params.orgId);
      const lessonId = Number(req.params.lessonId);
      
      if (isNaN(orgId) || isNaN(lessonId)) {
        return res.status(400).json({ message: "Invalid organization or lesson ID" });
      }

      // Verify Partner Admin access
      const callerOrgId = (req as any).organizationId;
      const clerkUserId = req.clerkUserId;
      if (!callerOrgId) {
        return res.status(403).json({ message: "Access denied: No organization context" });
      }
      const callerOrg = await storage.getOrganization(callerOrgId);
      if (!hasPartnerAdminAccess(callerOrg, clerkUserId)) {
        return res.status(403).json({ message: "Access denied: Partner Admin access required" });
      }

      // Verify lesson exists and belongs to the specified org
      const [lesson] = await db.select().from(lessons)
        .where(and(eq(lessons.id, lessonId), eq(lessons.organizationId, orgId)));
      
      if (!lesson) {
        return res.status(404).json({ message: "Lesson not found" });
      }

      // Delete the lesson
      await db.delete(lessons).where(eq(lessons.id, lessonId));

      // Log the action
      await db.insert(auditLogs).values({
        organizationId: callerOrgId,
        userId: (req as any).auth?.userId || 'system',
        action: 'lesson_deleted',
        resourceType: 'lesson',
        resourceId: lessonId.toString(),
        details: {
          description: `Deleted lesson "${lesson.title}" from organization ${orgId}`,
          after: {
            targetOrgId: orgId,
            lessonTitle: lesson.title,
            lessonLetter: lesson.letter,
            track: lesson.track,
          },
        },
      });

      res.json({ success: true, message: "Lesson deleted" });
    } catch (error) {
      console.error("Error deleting lesson:", error);
      res.status(500).json({ message: "Failed to delete lesson" });
    }
  });

  // ============ CLIENT BLUEPRINTS API ============

  // Simple upload endpoint for client IP documents (Partner Admin only)
  app.post("/api/upload-ip", requireAuthentication, upload.single('document'), async (req, res) => {
    const file = req.file;

    try {
      // Verify Partner Admin access
      const callerOrgId = (req as any).organizationId;
      const clerkUserId = req.clerkUserId;
      if (!callerOrgId) {
        if (file?.path) { try { fs.unlinkSync(file.path); } catch (e) { /* ignore */ } }
        return res.status(403).json({ message: "Access denied: No organization context" });
      }
      const callerOrg = await storage.getOrganization(callerOrgId);
      if (!hasPartnerAdminAccess(callerOrg, clerkUserId)) {
        if (file?.path) { try { fs.unlinkSync(file.path); } catch (e) { /* ignore */ } }
        return res.status(403).json({ message: "Access denied: Partner Admin access required" });
      }

      if (!file) {
        return res.status(400).json({ message: "No file uploaded" });
      }

      const { organizationId, name, track = 'k12', useCustomFormat = 'false' } = req.body;
      const orgId = Number(organizationId);
      const useNewFormat = useCustomFormat === 'true' || useCustomFormat === true;
      
      if (!organizationId || isNaN(orgId)) {
        if (file?.path) { try { fs.unlinkSync(file.path); } catch (e) { /* ignore */ } }
        return res.status(400).json({ message: "Organization ID is required" });
      }
      
      if (!name) {
        if (file?.path) { try { fs.unlinkSync(file.path); } catch (e) { /* ignore */ } }
        return res.status(400).json({ message: "Blueprint name is required" });
      }

      // Verify org exists
      const org = await storage.getOrganization(orgId);
      if (!org) {
        if (file?.path) { try { fs.unlinkSync(file.path); } catch (e) { /* ignore */ } }
        return res.status(404).json({ message: "Organization not found" });
      }

      // Extract text from document
      const documentText = await extractTextFromDocument(file.path, file.mimetype, file.originalname);

      if (!documentText || documentText.length < 50) {
        return res.status(400).json({ message: "Could not extract sufficient text from document" });
      }

      // Import and use CustomLesson extraction if requested
      if (useNewFormat) {
        const { extractCustomLesson, customLessonToExtractedData } = await import('./services/blueprint-extractor');
        const result = await extractCustomLesson(documentText);
        
        if (!result.success || !result.lesson) {
          return res.status(500).json({ message: result.error || "Failed to extract lesson content" });
        }

        const extractedData = customLessonToExtractedData(result.lesson);
        
        // Store the blueprint in database with new CustomLesson structure
        const [blueprint] = await db.insert(clientBlueprints).values({
          organizationId: orgId,
          name,
          sourceFileName: file.originalname,
          subjectName: result.lesson.subjectName,
          trackName: result.lesson.trackName,
          courseTitle: result.lesson.courseTitle,
          lessonTitle: result.lesson.lessonTitle,
          extractedData,
          track,
          isActive: true,
        }).returning();

        await createAuditLog({
          req,
          action: "blueprint_created",
          resourceType: "blueprint",
          resourceId: String(blueprint.id),
          organizationId: orgId,
          details: {
            name,
            sourceFileName: file.originalname,
            format: "CustomLesson",
            description: `Created custom lesson "${name}" from uploaded document`,
          },
        });

        return res.json({ success: true, blueprint, lesson: result.lesson });
      }

      // Legacy format: Use LLM to extract methodology structure with MCQs, Discovery Questions, and Buyer Personas
      const extractionPrompt = `You are an expert sales methodology analyst. Identify the core sales methodology and terminology within this document. Structure the output into a comprehensive JSON format for a sales training platform.

DOCUMENT TEXT:
${documentText}

Extract and return ONLY a valid JSON object with this exact structure:
{
  "executiveSummary": "A comprehensive 2-4 paragraph executive summary of the core sales methodology theory and approach. Include key principles, frameworks, philosophies, and unique terminology from the document.",
  "knowledgeCheck": [
    {
      "question": "A multiple choice question testing understanding of the methodology",
      "options": ["Option A", "Option B", "Option C", "Option D"],
      "correctIndex": 0,
      "explanation": "Brief explanation of why this answer is correct"
    }
  ],
  "discoveryQuestions": [
    {
      "question": "A high-value discovery question salespeople should ask",
      "purpose": "Why this question is valuable and what it uncovers",
      "timing": "When in the sales process to ask this question"
    }
  ],
  "buyerPersonas": [
    {
      "title": "Job title or role (e.g., CFO, IT Director, Operations Manager)",
      "description": "Brief description of this persona's responsibilities and priorities",
      "painPoints": ["Specific pain point 1", "Specific pain point 2", "Specific pain point 3"],
      "motivations": "What drives this persona's decisions",
      "objections": ["Common objection 1", "Common objection 2"]
    }
  ]
}

REQUIREMENTS:
- Generate exactly 3 multiple choice questions for knowledgeCheck
- Generate exactly 3 high-value discovery questions
- Generate exactly 3 buyer personas with at least 3 pain points each
- All content must be derived from or inspired by the document's methodology
- Use specific terminology and concepts from the document

Return ONLY the JSON object, no additional text or markdown formatting.`;

      const completion = await openai.chat.completions.create({
        model: "gpt-4.1",
        messages: [
          { role: "system", content: "You are a precise JSON extraction assistant specializing in sales methodology analysis. You always return valid JSON only." },
          { role: "user", content: extractionPrompt }
        ],
        max_completion_tokens: 3000,
      });

      // Log token usage for blueprint extraction
      const bpUsage = completion.usage;
      if (orgId && bpUsage) {
        logTokenUsage({
          organizationId: orgId,
          model: "gpt-4.1",
          promptTokens: bpUsage.prompt_tokens || 0,
          completionTokens: bpUsage.completion_tokens || 0,
          feature: "blueprint_extraction"
        });
      }

      const responseText = completion.choices[0]?.message?.content || '';
      let extractedData;
      try {
        const cleanedResponse = responseText.replace(/```json\n?|\n?```/g, '').trim();
        extractedData = JSON.parse(cleanedResponse);
      } catch (parseError) {
        console.error("Failed to parse LLM response:", responseText);
        return res.status(500).json({ message: "Failed to parse extracted methodology" });
      }

      // Store the blueprint in database
      const [blueprint] = await db.insert(clientBlueprints).values({
        organizationId: orgId,
        name,
        sourceFileName: file.originalname,
        extractedData,
        track,
        isActive: true,
      }).returning();

      await createAuditLog({
        req,
        action: "blueprint_created",
        resourceType: "blueprint",
        resourceId: String(blueprint.id),
        organizationId: orgId,
        details: {
          name,
          sourceFileName: file.originalname,
          description: `Created blueprint "${name}" from uploaded document`,
        },
      });

      res.json({ success: true, blueprint });
    } catch (error) {
      console.error("Error processing IP upload:", error);
      if (file?.path) { try { fs.unlinkSync(file.path); } catch (e) { /* ignore */ } }
      res.status(500).json({ message: "Failed to process document" });
    }
  });

  // Helper to check if user has master org (Partner Admin) access for blueprint operations
  async function requireBlueprintAccess(req: any, res: any): Promise<boolean> {
    const callerOrgId = req.organizationId;
    const clerkUserId = req.clerkUserId;
    if (!callerOrgId) {
      res.status(403).json({ message: "Access denied: No organization context" });
      return false;
    }
    const callerOrg = await storage.getOrganization(callerOrgId);
    if (!hasPartnerAdminAccess(callerOrg, clerkUserId)) {
      res.status(403).json({ message: "Access denied: Partner Admin access required" });
      return false;
    }
    return true;
  }

  // Get all blueprints for an organization (Partner Admin only)
  app.get("/api/organizations/:id/blueprints", requireAuthentication, async (req, res) => {
    try {
      if (!await requireBlueprintAccess(req, res)) return;

      const orgId = Number(req.params.id);
      if (isNaN(orgId)) {
        return res.status(400).json({ message: "Invalid organization ID" });
      }

      const blueprints = await db.select().from(clientBlueprints)
        .where(eq(clientBlueprints.organizationId, orgId))
        .orderBy(desc(clientBlueprints.createdAt));

      res.json(blueprints);
    } catch (error) {
      console.error("Error fetching blueprints:", error);
      res.status(500).json({ message: "Failed to fetch blueprints" });
    }
  });

  // Upload document and extract methodology using LLM (Partner Admin only)
  app.post("/api/organizations/:id/blueprints/upload", requireAuthentication, upload.single('document'), async (req, res) => {
    const file = req.file;

    try {
      // Verify Partner Admin access (file cleanup handled by extractTextFromDocument)
      if (!await requireBlueprintAccess(req, res)) {
        // Clean up file if authorization fails
        if (file?.path) {
          try { fs.unlinkSync(file.path); } catch (e) { /* ignore */ }
        }
        return;
      }

      const orgId = Number(req.params.id);
      if (isNaN(orgId)) {
        if (file?.path) { try { fs.unlinkSync(file.path); } catch (e) { /* ignore */ } }
        return res.status(400).json({ message: "Invalid organization ID" });
      }

      // Verify org exists
      const org = await storage.getOrganization(orgId);
      if (!org) {
        if (file?.path) { try { fs.unlinkSync(file.path); } catch (e) { /* ignore */ } }
        return res.status(404).json({ message: "Organization not found" });
      }

      if (!file) {
        return res.status(400).json({ message: "No file uploaded" });
      }

      const { name, track = 'k12' } = req.body;
      if (!name) {
        if (file?.path) { try { fs.unlinkSync(file.path); } catch (e) { /* ignore */ } }
        return res.status(400).json({ message: "Blueprint name is required" });
      }

      // Extract text from document (extractTextFromDocument handles file cleanup in its finally block)
      const documentText = await extractTextFromDocument(file.path, file.mimetype, file.originalname);

      if (!documentText || documentText.length < 50) {
        return res.status(400).json({ message: "Could not extract sufficient text from document" });
      }

      // Use LLM to extract methodology structure with MCQs, Discovery Questions, and Buyer Personas
      const extractionPrompt = `You are an expert sales methodology analyst. Identify the core sales methodology and terminology within this document. Structure the output into a comprehensive JSON format for a sales training platform.

DOCUMENT TEXT:
${documentText}

Extract and return ONLY a valid JSON object with this exact structure:
{
  "executiveSummary": "A comprehensive 2-4 paragraph executive summary of the core sales methodology theory and approach. Include key principles, frameworks, philosophies, and unique terminology from the document.",
  "knowledgeCheck": [
    {
      "question": "A multiple choice question testing understanding of the methodology",
      "options": ["Option A", "Option B", "Option C", "Option D"],
      "correctIndex": 0,
      "explanation": "Brief explanation of why this answer is correct"
    }
  ],
  "discoveryQuestions": [
    {
      "question": "A high-value discovery question salespeople should ask",
      "purpose": "Why this question is valuable and what it uncovers",
      "timing": "When in the sales process to ask this question"
    }
  ],
  "buyerPersonas": [
    {
      "title": "Job title or role (e.g., CFO, IT Director, Operations Manager)",
      "description": "Brief description of this persona's responsibilities and priorities",
      "painPoints": ["Specific pain point 1", "Specific pain point 2", "Specific pain point 3"],
      "motivations": "What drives this persona's decisions",
      "objections": ["Common objection 1", "Common objection 2"]
    }
  ]
}

REQUIREMENTS:
- Generate exactly 3 multiple choice questions for knowledgeCheck
- Generate exactly 3 high-value discovery questions
- Generate exactly 3 buyer personas with at least 3 pain points each
- All content must be derived from or inspired by the document's methodology
- Use specific terminology and concepts from the document

Return ONLY the JSON object, no additional text or markdown formatting.`;

      const completion = await openai.chat.completions.create({
        model: "gpt-4.1",
        messages: [
          { role: "system", content: "You are a precise JSON extraction assistant specializing in sales methodology analysis. You always return valid JSON only." },
          { role: "user", content: extractionPrompt }
        ],
        max_completion_tokens: 3000,
      });

      // Log token usage for custom lesson extraction
      const clUsage = completion.usage;
      if (orgId && clUsage) {
        logTokenUsage({
          organizationId: orgId,
          model: "gpt-4.1",
          promptTokens: clUsage.prompt_tokens || 0,
          completionTokens: clUsage.completion_tokens || 0,
          feature: "custom_lesson_extraction"
        });
      }

      const responseText = completion.choices[0]?.message?.content || '';
      
      // Parse the JSON response
      let extractedData: any;

      try {
        // Try to extract JSON from the response (handle potential markdown wrapping)
        const jsonMatch = responseText.match(/\{[\s\S]*\}/);
        if (!jsonMatch) {
          throw new Error("No JSON found in response");
        }
        extractedData = JSON.parse(jsonMatch[0]);
        
        // Validate structure
        if (!extractedData.executiveSummary || !Array.isArray(extractedData.knowledgeCheck) || 
            !Array.isArray(extractedData.discoveryQuestions) || !Array.isArray(extractedData.buyerPersonas)) {
          throw new Error("Invalid structure");
        }
      } catch (parseError) {
        console.error("Failed to parse LLM response:", parseError, responseText);
        return res.status(500).json({ message: "Failed to extract methodology from document. Please try a different document." });
      }

      // Save the blueprint to database
      const [newBlueprint] = await db.insert(clientBlueprints).values({
        organizationId: orgId,
        name,
        sourceFileName: file.originalname,
        extractedData,
        track,
        isActive: true,
      }).returning();

      // Audit log
      await createAuditLog({
        req,
        action: "blueprint_created",
        resourceType: "blueprint",
        resourceId: String(newBlueprint.id),
        organizationId: orgId,
        details: {
          name,
          sourceFile: file.originalname,
          track,
          description: `Created blueprint "${name}" from uploaded document "${file.originalname}"`,
        },
      });

      res.json({ 
        success: true, 
        blueprint: newBlueprint,
        message: `Successfully extracted methodology from "${file.originalname}"`
      });
    } catch (error) {
      console.error("Error uploading blueprint:", error);
      res.status(500).json({ message: "Failed to process document" });
    }
  });

  // Delete a blueprint (Partner Admin only)
  app.delete("/api/organizations/:orgId/blueprints/:blueprintId", requireAuthentication, async (req, res) => {
    try {
      if (!await requireBlueprintAccess(req, res)) return;

      const orgId = Number(req.params.orgId);
      const blueprintId = Number(req.params.blueprintId);
      
      if (isNaN(orgId) || isNaN(blueprintId)) {
        return res.status(400).json({ message: "Invalid IDs" });
      }

      // Get blueprint to verify ownership
      const [blueprint] = await db.select().from(clientBlueprints)
        .where(and(
          eq(clientBlueprints.id, blueprintId),
          eq(clientBlueprints.organizationId, orgId)
        ));

      if (!blueprint) {
        return res.status(404).json({ message: "Blueprint not found" });
      }

      await db.delete(clientBlueprints).where(eq(clientBlueprints.id, blueprintId));

      await createAuditLog({
        req,
        action: "blueprint_deleted",
        resourceType: "blueprint",
        resourceId: String(blueprintId),
        organizationId: orgId,
        details: {
          name: blueprint.name,
          description: `Deleted blueprint "${blueprint.name}"`,
        },
      });

      res.json({ success: true });
    } catch (error) {
      console.error("Error deleting blueprint:", error);
      res.status(500).json({ message: "Failed to delete blueprint" });
    }
  });

  // Update a blueprint (Partner Admin only)
  const blueprintUpdateSchema = z.object({
    name: z.string().max(255).optional(),
    subjectName: z.string().max(255).optional(),
    trackName: z.string().max(100).optional(),
    courseTitle: z.string().max(255).optional(),
    lessonTitle: z.string().max(255).optional(),
    videoUrl: z.string().max(500).optional(),
    region: z.string().max(100).optional(),
    vertical: z.string().max(100).optional(),
    isActive: z.boolean().optional(),
    extractedData: z.object({
      theory: z.string().optional(),
      knowledgeCheck: z.array(z.object({
        question: z.string(),
        options: z.array(z.string()).length(4),
        answer: z.string(),
      })).optional(),
      discoveryMastery: z.array(z.string()).optional(),
      scenarioContext: z.string().optional(),
    }).optional(),
  }).strict();

  app.patch("/api/organizations/:orgId/blueprints/:blueprintId", requireAuthentication, async (req, res) => {
    try {
      if (!await requireBlueprintAccess(req, res)) return;

      const orgId = Number(req.params.orgId);
      const blueprintId = Number(req.params.blueprintId);
      
      if (isNaN(orgId) || isNaN(blueprintId)) {
        return res.status(400).json({ message: "Invalid IDs" });
      }

      // Validate request body
      const parseResult = blueprintUpdateSchema.safeParse(req.body);
      if (!parseResult.success) {
        return res.status(400).json({ 
          message: "Invalid request data", 
          errors: parseResult.error.flatten().fieldErrors 
        });
      }

      // Get existing blueprint to verify ownership
      const [existingBlueprint] = await db.select().from(clientBlueprints)
        .where(and(
          eq(clientBlueprints.id, blueprintId),
          eq(clientBlueprints.organizationId, orgId)
        ));

      if (!existingBlueprint) {
        return res.status(404).json({ message: "Blueprint not found" });
      }

      const { 
        name, 
        subjectName, 
        trackName, 
        courseTitle, 
        lessonTitle, 
        videoUrl,
        region,
        vertical,
        isActive,
        extractedData 
      } = parseResult.data;

      // Build update object with only provided fields
      const updateData: Record<string, any> = {};
      
      if (name !== undefined) updateData.name = name;
      if (subjectName !== undefined) updateData.subjectName = subjectName;
      if (trackName !== undefined) updateData.trackName = trackName;
      if (courseTitle !== undefined) updateData.courseTitle = courseTitle;
      if (lessonTitle !== undefined) updateData.lessonTitle = lessonTitle;
      if (videoUrl !== undefined) updateData.videoUrl = videoUrl;
      if (region !== undefined) updateData.region = region;
      if (vertical !== undefined) updateData.vertical = vertical;
      if (isActive !== undefined) updateData.isActive = isActive;
      if (extractedData !== undefined) updateData.extractedData = extractedData;
      
      updateData.updatedAt = new Date();

      const [updated] = await db.update(clientBlueprints)
        .set(updateData)
        .where(and(
          eq(clientBlueprints.id, blueprintId),
          eq(clientBlueprints.organizationId, orgId)
        ))
        .returning();

      await createAuditLog({
        req,
        action: "blueprint_settings_updated",
        resourceType: "blueprint",
        resourceId: String(blueprintId),
        organizationId: orgId,
        details: {
          name: updated.name,
          fieldsUpdated: Object.keys(updateData).filter(k => k !== 'updatedAt'),
        },
      });

      res.json({ success: true, blueprint: updated });
    } catch (error) {
      console.error("Error updating blueprint:", error);
      res.status(500).json({ message: "Failed to update blueprint" });
    }
  });

  // Generate AI personas for a blueprint (Partner Admin only)
  app.post("/api/organizations/:orgId/blueprints/:blueprintId/generate-personas", requireAuthentication, async (req, res) => {
    try {
      if (!await requireBlueprintAccess(req, res)) return;

      const orgId = Number(req.params.orgId);
      const blueprintId = Number(req.params.blueprintId);
      
      if (isNaN(orgId) || isNaN(blueprintId)) {
        return res.status(400).json({ message: "Invalid IDs" });
      }

      const { personaGenerationInputSchema, generateAndSavePersonas } = await import("./services/persona-generator");
      
      const parseResult = personaGenerationInputSchema.safeParse(req.body);
      if (!parseResult.success) {
        return res.status(400).json({ 
          message: "Invalid input", 
          errors: parseResult.error.flatten().fieldErrors 
        });
      }
      
      const { trackName, region, vertical } = parseResult.data;

      const [blueprint] = await db.select()
        .from(clientBlueprints)
        .where(and(
          eq(clientBlueprints.id, blueprintId),
          eq(clientBlueprints.organizationId, orgId)
        ))
        .limit(1);

      if (!blueprint) {
        return res.status(404).json({ message: "Blueprint not found" });
      }

      if (region || vertical) {
        await db.update(clientBlueprints)
          .set({ 
            region: region || blueprint.region,
            vertical: vertical || blueprint.vertical,
            updatedAt: new Date()
          })
          .where(eq(clientBlueprints.id, blueprintId));
      }

      const result = await generateAndSavePersonas(blueprintId, trackName);

      if (!result.success) {
        return res.status(500).json({ message: result.error || "Failed to generate personas" });
      }

      await createAuditLog({
        req,
        action: "personas_generated",
        resourceType: "blueprint",
        resourceId: String(blueprintId),
        organizationId: orgId,
        details: {
          personaCount: result.personas?.length || 0,
          region: region || blueprint.region,
          vertical: vertical || blueprint.vertical
        },
      });

      res.json({ 
        success: true, 
        personas: result.personas,
        message: `Generated ${result.personas?.length || 0} personas successfully`
      });
    } catch (error) {
      console.error("Error generating personas:", error);
      res.status(500).json({ message: "Failed to generate personas" });
    }
  });

  // Update blueprint region/vertical settings (Partner Admin only)
  app.patch("/api/organizations/:orgId/blueprints/:blueprintId/settings", requireAuthentication, async (req, res) => {
    try {
      if (!await requireBlueprintAccess(req, res)) return;

      const orgId = Number(req.params.orgId);
      const blueprintId = Number(req.params.blueprintId);
      
      if (isNaN(orgId) || isNaN(blueprintId)) {
        return res.status(400).json({ message: "Invalid IDs" });
      }

      const { blueprintSettingsSchema } = await import("./services/persona-generator");
      
      const parseResult = blueprintSettingsSchema.safeParse(req.body);
      if (!parseResult.success) {
        return res.status(400).json({ 
          message: "Invalid input", 
          errors: parseResult.error.flatten().fieldErrors 
        });
      }
      
      const { region, vertical } = parseResult.data;

      const [existingBlueprint] = await db.select()
        .from(clientBlueprints)
        .where(and(
          eq(clientBlueprints.id, blueprintId),
          eq(clientBlueprints.organizationId, orgId)
        ))
        .limit(1);

      if (!existingBlueprint) {
        return res.status(404).json({ message: "Blueprint not found" });
      }

      const [updated] = await db.update(clientBlueprints)
        .set({ 
          region,
          vertical,
          updatedAt: new Date()
        })
        .where(and(
          eq(clientBlueprints.id, blueprintId),
          eq(clientBlueprints.organizationId, orgId)
        ))
        .returning();

      await createAuditLog({
        req,
        action: "blueprint_settings_updated",
        resourceType: "blueprint",
        resourceId: String(blueprintId),
        organizationId: orgId,
        details: {
          before: { region: existingBlueprint.region, vertical: existingBlueprint.vertical },
          after: { region, vertical }
        },
      });

      res.json({ success: true, blueprint: updated });
    } catch (error) {
      console.error("Error updating blueprint settings:", error);
      res.status(500).json({ message: "Failed to update blueprint settings" });
    }
  });

  // ============ BATCH CONTENT PROCESSING API ============

  // Batch upload and process multiple documents (Partner Admin only)
  app.post("/api/organizations/:id/blueprints/batch-upload", requireAuthentication, upload.array('documents', 10), async (req, res) => {
    const files = req.files as Express.Multer.File[] | undefined;

    const cleanupFiles = () => {
      if (files) {
        for (const file of files) {
          try { if (file.path) fs.unlinkSync(file.path); } catch (e) { /* ignore */ }
        }
      }
    };

    try {
      if (!await requireBlueprintAccess(req, res)) {
        cleanupFiles();
        return;
      }

      const orgId = Number(req.params.id);
      if (isNaN(orgId)) {
        cleanupFiles();
        return res.status(400).json({ message: "Invalid organization ID" });
      }

      const org = await storage.getOrganization(orgId);
      if (!org) {
        cleanupFiles();
        return res.status(404).json({ message: "Organization not found" });
      }

      if (!files || files.length === 0) {
        return res.status(400).json({ message: "No files uploaded" });
      }

      const { batchProcessInputSchema, batchProcessContent } = await import("./services/batch-content-processor");

      const parseResult = batchProcessInputSchema.safeParse(req.body);
      const options = parseResult.success ? parseResult.data : { 
        region: "", 
        vertical: "", 
        autoGeneratePersonas: true,
        parsingInstructions: ""
      };

      const parsedFiles: Array<{ fileName: string; text: string }> = [];
      const parseFailures: Array<{ fileName: string; error: string }> = [];

      for (const file of files) {
        try {
          const documentText = await extractTextFromDocument(file.path, file.mimetype, file.originalname);
          if (documentText && documentText.length >= 50) {
            parsedFiles.push({
              fileName: file.originalname,
              text: documentText,
            });
          } else {
            parseFailures.push({
              fileName: file.originalname,
              error: "Insufficient text extracted from document",
            });
          }
        } catch (err) {
          console.error(`Failed to parse ${file.originalname}:`, err);
          parseFailures.push({
            fileName: file.originalname,
            error: err instanceof Error ? err.message : "Failed to parse document",
          });
        }
      }

      cleanupFiles();

      if (parsedFiles.length === 0) {
        return res.status(400).json({ 
          message: "Could not extract text from any uploaded documents",
          parseFailures,
        });
      }

      const result = await batchProcessContent(parsedFiles, orgId, {
        region: options.region || "",
        vertical: options.vertical || "",
        autoGeneratePersonas: options.autoGeneratePersonas ?? true,
        parsingInstructions: options.parsingInstructions || "",
      });

      await createAuditLog({
        req,
        action: "batch_content_processed",
        resourceType: "organization",
        resourceId: String(orgId),
        organizationId: orgId,
        details: {
          filesUploaded: files.length,
          filesProcessed: result.processed,
          filesFailed: result.failed,
          region: options.region,
          vertical: options.vertical,
          hasCustomInstructions: !!options.parsingInstructions,
        },
      });

      const totalFailed = result.failed + parseFailures.length;
      const allResults = [
        ...parseFailures.map(pf => ({ 
          fileName: pf.fileName, 
          success: false, 
          error: pf.error 
        })),
        ...result.results,
      ];

      res.json({
        success: result.success && parseFailures.length === 0,
        message: `Processed ${result.processed} of ${files.length} files${parseFailures.length > 0 ? ` (${parseFailures.length} failed to parse)` : ''}`,
        processed: result.processed,
        failed: totalFailed,
        results: allResults,
      });
    } catch (error) {
      cleanupFiles();
      console.error("Error in batch upload:", error);
      res.status(500).json({ message: "Failed to process batch upload" });
    }
  });

  // ============ MANUAL LESSON BUILDER API ============
  
  // Create a custom lesson manually (Partner Admin only)
  app.post("/api/organizations/:orgId/custom-lessons", requireAuthentication, async (req, res) => {
    try {
      if (!await requireBlueprintAccess(req, res)) return;

      const orgId = Number(req.params.orgId);
      if (isNaN(orgId)) {
        return res.status(400).json({ message: "Invalid organization ID" });
      }

      const org = await storage.getOrganization(orgId);
      if (!org) {
        return res.status(404).json({ message: "Organization not found" });
      }

      const {
        name,
        subjectName,
        trackName,
        courseTitle,
        lessonTitle,
        videoUrl,
        theory,
        knowledgeCheck,
        discoveryMastery,
        scenarioContext,
        track = 'k12',
      } = req.body;

      if (!name || !lessonTitle) {
        return res.status(400).json({ message: "Lesson name and title are required" });
      }

      // Build extractedData in CustomLesson format
      const extractedData = {
        theory: theory || "",
        knowledgeCheck: knowledgeCheck || [],
        discoveryMastery: discoveryMastery || [],
        scenarioContext: scenarioContext || "",
      };

      const [blueprint] = await db.insert(clientBlueprints).values({
        organizationId: orgId,
        name,
        subjectName: subjectName || "Sales Training",
        trackName: trackName || "Custom",
        courseTitle: courseTitle || "Custom Course",
        lessonTitle,
        videoUrl: videoUrl || null,
        extractedData,
        track,
        isActive: true,
      }).returning();

      await createAuditLog({
        req,
        action: "custom_lesson_created",
        resourceType: "blueprint",
        resourceId: String(blueprint.id),
        organizationId: orgId,
        details: {
          name,
          lessonTitle,
          description: `Manually created custom lesson "${lessonTitle}"`,
        },
      });

      res.json({ success: true, blueprint });
    } catch (error) {
      console.error("Error creating custom lesson:", error);
      res.status(500).json({ message: "Failed to create custom lesson" });
    }
  });

  // Update a custom lesson (Partner Admin only)
  app.patch("/api/organizations/:orgId/custom-lessons/:lessonId", requireAuthentication, async (req, res) => {
    try {
      if (!await requireBlueprintAccess(req, res)) return;

      const orgId = Number(req.params.orgId);
      const lessonId = Number(req.params.lessonId);
      
      if (isNaN(orgId) || isNaN(lessonId)) {
        return res.status(400).json({ message: "Invalid organization or lesson ID" });
      }

      const [existingBlueprint] = await db.select().from(clientBlueprints)
        .where(and(eq(clientBlueprints.id, lessonId), eq(clientBlueprints.organizationId, orgId)));
      
      if (!existingBlueprint) {
        return res.status(404).json({ message: "Lesson not found" });
      }

      const {
        name,
        subjectName,
        trackName,
        courseTitle,
        lessonTitle,
        videoUrl,
        theory,
        knowledgeCheck,
        discoveryMastery,
        scenarioContext,
        track,
      } = req.body;

      // Build updated extractedData
      const extractedData = {
        ...(existingBlueprint.extractedData || {}),
        ...(theory !== undefined && { theory }),
        ...(knowledgeCheck !== undefined && { knowledgeCheck }),
        ...(discoveryMastery !== undefined && { discoveryMastery }),
        ...(scenarioContext !== undefined && { scenarioContext }),
      };

      const updateData: any = { updatedAt: new Date() };
      if (name !== undefined) updateData.name = name;
      if (subjectName !== undefined) updateData.subjectName = subjectName;
      if (trackName !== undefined) updateData.trackName = trackName;
      if (courseTitle !== undefined) updateData.courseTitle = courseTitle;
      if (lessonTitle !== undefined) updateData.lessonTitle = lessonTitle;
      if (videoUrl !== undefined) updateData.videoUrl = videoUrl;
      if (track !== undefined) updateData.track = track;
      updateData.extractedData = extractedData;

      const [updated] = await db.update(clientBlueprints)
        .set(updateData)
        .where(eq(clientBlueprints.id, lessonId))
        .returning();

      await createAuditLog({
        req,
        action: "custom_lesson_updated",
        resourceType: "blueprint",
        resourceId: String(lessonId),
        organizationId: orgId,
        details: {
          description: `Updated custom lesson "${updated.lessonTitle || updated.name}"`,
        },
      });

      res.json({ success: true, blueprint: updated });
    } catch (error) {
      console.error("Error updating custom lesson:", error);
      res.status(500).json({ message: "Failed to update custom lesson" });
    }
  });
  
  // ============ LEARNER MANAGEMENT API ============

  // Zod schema for bulk learner creation
  const bulkLearnersSchema = z.object({
    organizationId: z.number().int().positive(),
    learners: z.array(z.object({
      firstName: z.string().max(100).optional(),
      lastName: z.string().max(100).optional(),
      email: z.string().email().max(255),
    })).min(1).max(500), // Cap at 500 learners per request
    sendWelcomeEmails: z.boolean().optional().default(false),
  });

  // Bulk create learners for an organization (Partner Admin only)
  app.post("/api/learners/bulk", requireAuthentication, organizationRateLimiter, async (req, res) => {
    try {
      if (!await requireMasterOrgAccess(req, res)) return;
      
      // Validate request body with Zod
      const parseResult = bulkLearnersSchema.safeParse(req.body);
      if (!parseResult.success) {
        return res.status(400).json({ 
          error: "Invalid request format", 
          details: parseResult.error.issues.map(i => i.message).join(", ")
        });
      }
      
      const { organizationId, learners, sendWelcomeEmails: shouldSendEmails } = parseResult.data;

      // Validate the target organization exists and is not master
      const targetOrg = await storage.getOrganization(organizationId);
      if (!targetOrg) {
        return res.status(404).json({ error: "Organization not found" });
      }
      if (targetOrg.isMaster) {
        return res.status(400).json({ error: "Cannot add learners to master organization" });
      }

      // Get existing users in the organization to check for duplicates
      const existingUsers = await db
        .select({ email: users.email })
        .from(users)
        .where(eq(users.organizationId, organizationId));
      
      const existingEmails = new Set(existingUsers.map(u => u.email?.toLowerCase()));
      
      let created = 0;
      let skipped = 0;
      const createdUsers = [];

      for (const learner of learners) {
        const { firstName, lastName, email } = learner;
        const normalizedEmail = email.toLowerCase().trim();
        
        // Skip duplicates within org
        if (existingEmails.has(normalizedEmail)) {
          skipped++;
          continue;
        }

        // Create user record (they will link via Clerk when they sign up)
        const fullName = `${firstName || ""} ${lastName || ""}`.trim() || "Learner";
        
        const [newUser] = await db
          .insert(users)
          .values({
            name: fullName,
            email: normalizedEmail,
            organizationId: organizationId,
            preferredTrack: targetOrg.defaultTrack || "k12",
            baselineLevel: "novice",
          })
          .returning();

        if (newUser) {
          created++;
          createdUsers.push(newUser);
          existingEmails.add(normalizedEmail);
        }
      }

      // Send welcome emails if requested
      let emailsSent = 0;
      let emailsFailed = 0;
      const emailErrors: string[] = [];
      
      console.log(`[Bulk Learners] shouldSendEmails: ${shouldSendEmails}, createdUsers: ${createdUsers.length}`);
      
      if (shouldSendEmails && createdUsers.length > 0) {
        const loginUrl = `${req.protocol}://${req.get('host')}/auth`;
        console.log(`[Bulk Learners] Preparing to send ${createdUsers.length} emails with loginUrl: ${loginUrl}`);
        
        const emailDataList: WelcomeEmailData[] = createdUsers.map(user => ({
          toEmail: user.email!,
          learnerName: user.name || 'Learner',
          organizationName: targetOrg.name,
          loginUrl,
          customSubject: targetOrg.welcomeEmailSubject || undefined,
          customBody: targetOrg.welcomeEmailBody || undefined,
        }));
        
        console.log(`[Bulk Learners] Email data prepared:`, emailDataList.map(e => e.toEmail));
        
        try {
          const emailResults = await sendBulkWelcomeEmails(emailDataList);
          emailsSent = emailResults.successful;
          emailsFailed = emailResults.failed;
          emailErrors.push(...emailResults.errors);
          console.log(`[Bulk Learners] Email results: sent=${emailsSent}, failed=${emailsFailed}`);
          if (emailErrors.length > 0) {
            console.log(`[Bulk Learners] Email errors:`, emailErrors);
          }
        } catch (emailError: any) {
          console.error(`[Bulk Learners] Email exception:`, emailError.message);
          emailsFailed = createdUsers.length;
          emailErrors.push(emailError.message);
        }
      }

      // Log the action
      await createAuditLog({
        req,
        action: "learners_bulk_created",
        resourceType: "organization",
        resourceId: String(organizationId),
        details: {
          organizationName: targetOrg.name,
          totalProvided: learners.length,
          created,
          skipped,
          emailsSent,
          emailsFailed,
          description: `Added ${created} learners to ${targetOrg.name}${shouldSendEmails ? `, sent ${emailsSent} welcome emails` : ''}`,
        },
      });

      res.json({ 
        success: true, 
        created, 
        skipped, 
        total: learners.length,
        emailsSent,
        emailsFailed,
        message: `Successfully added ${created} learners${skipped > 0 ? ` (${skipped} duplicates skipped)` : ""}${shouldSendEmails ? `. Sent ${emailsSent} welcome emails${emailsFailed > 0 ? ` (${emailsFailed} failed)` : ''}` : ''}` 
      });
    } catch (error) {
      console.error("Error creating bulk learners:", error);
      res.status(500).json({ error: "Failed to create learners" });
    }
  });

  // ============ DEMO DATA API ============

  // Helper to check if user has master org (Partner Admin) access
  async function requireMasterOrgAccess(req: any, res: any): Promise<boolean> {
    const clerkUserId = req.clerkUserId;
    
    // Super admins always have access
    if (isSuperAdminUser(clerkUserId)) {
      return true;
    }
    
    // Check if user's current org is master org
    if (req.organizationId) {
      const userOrg = await storage.getOrganization(req.organizationId);
      if (userOrg?.isMaster) {
        return true;
      }
    }
    
    // Check if user has a record linked to the master org (Partner Admin who is viewing a client org)
    if (clerkUserId) {
      const [masterOrg] = await db.select()
        .from(organizations)
        .where(eq(organizations.isMaster, true));
      
      if (masterOrg) {
        const [masterOrgUser] = await db.select()
          .from(users)
          .where(
            and(
              eq(users.clerkUserId, clerkUserId),
              eq(users.organizationId, masterOrg.id)
            )
          );
        
        if (masterOrgUser) {
          return true;
        }
      }
    }
    
    res.status(403).json({ message: "Access denied: Partner Admin access required" });
    return false;
  }

  // Generate demo data for testing (Partner Admin only)
  app.post("/api/demo/generate", requireAuthentication, async (req, res) => {
    try {
      if (!await requireMasterOrgAccess(req, res)) return;
      
      const { seedDemoData } = await import("../scripts/seed-demo");
      const result = await seedDemoData();
      
      await createAuditLog({
        req,
        action: "demo_data_generated",
        resourceType: "system",
        resourceId: "demo",
        details: {
          organizations: result.organizations,
          users: result.users,
          roleplays: result.roleplays,
          description: `Generated ${result.organizations} demo orgs, ${result.users} users, ${result.roleplays} roleplays`,
        },
      });
      
      res.json({ success: true, ...result });
    } catch (error) {
      console.error("Error generating demo data:", error);
      res.status(500).json({ message: "Failed to generate demo data" });
    }
  });

  // Clear all demo data (Partner Admin only)
  app.delete("/api/demo/clear", requireAuthentication, async (req, res) => {
    try {
      if (!await requireMasterOrgAccess(req, res)) return;
      
      const { clearDemoData } = await import("../scripts/seed-demo");
      const result = await clearDemoData();
      
      await createAuditLog({
        req,
        action: "demo_data_cleared",
        resourceType: "system",
        resourceId: "demo",
        details: {
          organizations: result.organizations,
          users: result.users,
          roleplays: result.roleplays,
          description: `Cleared ${result.organizations} demo orgs, ${result.users} users, ${result.roleplays} roleplays`,
        },
      });
      
      res.json({ success: true, ...result });
    } catch (error) {
      console.error("Error clearing demo data:", error);
      res.status(500).json({ message: "Failed to clear demo data" });
    }
  });

  // Check if demo data exists (Partner Admin only)
  app.get("/api/demo/status", requireAuthentication, async (req, res) => {
    try {
      if (!await requireMasterOrgAccess(req, res)) return;
      
      const demoOrgs = await db.select({ count: count() }).from(organizations).where(eq(organizations.isDemo, true));
      const demoUsers = await db.select({ count: count() }).from(users).where(eq(users.isDemo, true));
      const demoRoleplays = await db.select({ count: count() }).from(roleplays).where(eq(roleplays.isDemo, true));
      
      res.json({
        hasDemo: (demoOrgs[0]?.count || 0) > 0,
        organizations: demoOrgs[0]?.count || 0,
        users: demoUsers[0]?.count || 0,
        roleplays: demoRoleplays[0]?.count || 0,
      });
    } catch (error) {
      console.error("Error checking demo status:", error);
      res.status(500).json({ message: "Failed to check demo status" });
    }
  });

  // ============ SALES TEAM ACCOUNTS API (Partner Admin) ============

  // Get all sales team accounts
  app.get("/api/sales-team", requireAuthentication, async (req, res) => {
    try {
      if (!await requireMasterOrgAccess(req, res)) return;
      
      const salesTeamUsers = await db.select()
        .from(users)
        .where(eq(users.isSalesTeam, true))
        .orderBy(users.createdAt);
      
      res.json(salesTeamUsers);
    } catch (error) {
      console.error("Error fetching sales team accounts:", error);
      res.status(500).json({ message: "Failed to fetch sales team accounts" });
    }
  });

  // Create a sales team account
  app.post("/api/sales-team", requireAuthentication, async (req, res) => {
    try {
      if (!await requireMasterOrgAccess(req, res)) return;
      
      const { name, email } = req.body;
      
      if (!email || !email.includes("@")) {
        return res.status(400).json({ message: "Valid email address is required" });
      }
      
      // Check if email already exists
      const existingUser = await db.select()
        .from(users)
        .where(eq(users.email, email.toLowerCase()))
        .limit(1);
      
      if (existingUser.length > 0) {
        return res.status(400).json({ message: "A user with this email already exists" });
      }
      
      // Get master organization
      const [masterOrg] = await db.select()
        .from(organizations)
        .where(eq(organizations.isMaster, true));
      
      if (!masterOrg) {
        return res.status(500).json({ message: "Master organization not found. Please contact support." });
      }
      
      // Create sales team account
      const [newUser] = await db.insert(users).values({
        name: name || "Sales Team Member",
        email: email.toLowerCase(),
        organizationId: masterOrg?.id || null,
        isSalesTeam: true,
        orgRoles: ["learner", "admin"], // Sales team gets both roles
        baselineLevel: "advanced",
        preferredTrack: "enterprise",
      }).returning();
      
      await createAuditLog({
        req,
        action: "sales_team_account_created",
        resourceType: "user",
        resourceId: String(newUser.id),
        details: { name, email },
      });
      
      res.json(newUser);
    } catch (error) {
      console.error("Error creating sales team account:", error);
      res.status(500).json({ message: "Failed to create sales team account" });
    }
  });

  // Delete a sales team account
  app.delete("/api/sales-team/:id", requireAuthentication, async (req, res) => {
    try {
      if (!await requireMasterOrgAccess(req, res)) return;
      
      const userId = Number(req.params.id);
      if (isNaN(userId)) {
        return res.status(400).json({ message: "Invalid user ID" });
      }
      
      // Verify user is a sales team member
      const [user] = await db.select()
        .from(users)
        .where(and(eq(users.id, userId), eq(users.isSalesTeam, true)));
      
      if (!user) {
        return res.status(404).json({ message: "Sales team account not found" });
      }
      
      // Delete associated roleplays first
      await db.delete(roleplays).where(eq(roleplays.userId, userId));
      
      // Delete the user
      await db.delete(users).where(eq(users.id, userId));
      
      await createAuditLog({
        req,
        action: "sales_team_account_deleted",
        resourceType: "user",
        resourceId: String(userId),
        details: { name: user.name, email: user.email },
      });
      
      res.json({ success: true });
    } catch (error) {
      console.error("Error deleting sales team account:", error);
      res.status(500).json({ message: "Failed to delete sales team account" });
    }
  });

  // ============ LEARNER PREVIEW API (Partner Admin) ============

  // Get learner preview data for an organization
  app.get("/api/learner-preview/:orgId", requireAuthentication, async (req, res) => {
    try {
      if (!await requireMasterOrgAccess(req, res)) return;
      
      const orgId = Number(req.params.orgId);
      if (isNaN(orgId)) {
        return res.status(400).json({ message: "Invalid organization ID" });
      }

      const org = await storage.getOrganization(orgId);
      if (!org) {
        return res.status(404).json({ message: "Organization not found" });
      }

      // Get lessons for this organization
      const orgLessons = await db.select().from(lessons)
        .where(eq(lessons.organizationId, orgId))
        .orderBy(lessons.track, lessons.sortOrder);

      // Get personas from the JSON file
      const personaList = Object.entries(personas).map(([id, p]: [string, any]) => ({
        id,
        name: p.name,
        title: p.title,
        track: p.track,
      }));

      // Create a demo user representation (not persisted)
      const demoUser = {
        id: 0,
        name: "Demo Learner",
        email: `demo@${org.slug || 'preview'}.sartori.ai`,
        track: "k12",
        baselineLevel: "intermediate",
      };

      res.json({
        organization: org,
        demoUser,
        lessons: orgLessons,
        personas: personaList,
      });
    } catch (error) {
      console.error("Error fetching learner preview:", error);
      res.status(500).json({ message: "Failed to load learner preview" });
    }
  });

  // Start a roleplay session for learner preview
  app.post("/api/learner-preview/start-roleplay", requireAuthentication, async (req, res) => {
    try {
      if (!await requireMasterOrgAccess(req, res)) return;
      
      const { orgId, personaId, track } = req.body;
      
      if (!orgId || !personaId) {
        return res.status(400).json({ message: "Missing required fields" });
      }

      const org = await storage.getOrganization(Number(orgId));
      if (!org) {
        return res.status(404).json({ message: "Organization not found" });
      }

      const persona = (personas as any)[personaId];
      if (!persona) {
        return res.status(404).json({ message: "Persona not found" });
      }

      // Create a preview roleplay session
      const roleplay = await storage.createRoleplay({
        title: `Preview: ${persona.name}`,
        persona: persona.name,
        organizationId: Number(orgId),
      });

      // Update with track info
      await db.update(roleplays)
        .set({ 
          track: track || "k12",
          userBaseline: "intermediate",
        })
        .where(eq(roleplays.id, roleplay.id));

      await createAuditLog({
        req,
        action: "learner_preview_started",
        resourceType: "roleplay",
        resourceId: String(roleplay.id),
        organizationId: Number(orgId),
        details: {
          persona: persona.name,
          track: track || "k12",
          description: `Started learner preview roleplay for ${org.name}`,
        },
      });

      res.json({ roleplayId: roleplay.id });
    } catch (error) {
      console.error("Error starting preview roleplay:", error);
      res.status(500).json({ message: "Failed to start roleplay" });
    }
  });

  // Reset entire environment (Partner Admin only) - preserves Master org and Admin users
  app.delete("/api/demo/reset-environment", requireAuthentication, async (req, res) => {
    try {
      if (!await requireMasterOrgAccess(req, res)) return;
      
      const { resetEnvironment } = await import("../scripts/seed-demo");
      const result = await resetEnvironment();
      
      await createAuditLog({
        req,
        action: "environment_reset",
        resourceType: "system",
        resourceId: "environment",
        details: {
          organizations: result.organizations,
          users: result.users,
          roleplays: result.roleplays,
          preserved: result.preserved,
          description: `Reset environment: deleted ${result.organizations} orgs, ${result.users} users, ${result.roleplays} roleplays. Preserved: ${result.preserved.masterOrgName}`,
        },
      });
      
      res.json({ success: true, ...result });
    } catch (error) {
      console.error("Error resetting environment:", error);
      res.status(500).json({ message: "Failed to reset environment" });
    }
  });

  // Audit Logs API - requires authentication for enterprise compliance
  app.get("/api/audit-logs", requireAuthentication, async (req, res) => {
    try {
      // Enforce tenant scoping: use the authenticated user's org context
      let organizationId = req.organizationId || undefined;
      
      // Check if user has master org access for cross-org queries
      if (req.query.organizationId && req.organizationId) {
        const userOrg = await storage.getOrganization(req.organizationId);
        if (userOrg?.isMaster) {
          organizationId = Number(req.query.organizationId);
        }
      }
      
      const limit = req.query.limit ? Math.min(Number(req.query.limit), 100) : 50;
      const offset = req.query.offset ? Number(req.query.offset) : 0;
      const startDate = req.query.startDate ? new Date(req.query.startDate as string) : undefined;
      const endDate = req.query.endDate ? new Date(req.query.endDate as string) : undefined;
      
      const logs = await getAuditLogs({ organizationId, limit, offset, startDate, endDate });
      const total = await getAuditLogCount({ organizationId, startDate, endDate });
      
      res.json({ logs, total, limit, offset });
    } catch (error) {
      console.error("Error fetching audit logs:", error);
      res.status(500).json({ message: "Failed to fetch audit logs" });
    }
  });

  // ============ TOKEN USAGE API (Partner Admin) ============

  // Get token usage for an organization
  app.get("/api/organizations/:id/token-usage", requireAuthentication, async (req, res) => {
    try {
      const orgId = Number(req.params.id);
      const callerOrgId = (req as any).organizationId;
      
      // Verify access - must be same org or master org
      const callerOrg = callerOrgId ? await storage.getOrganization(callerOrgId) : null;
      if (!callerOrg?.isMaster && callerOrgId !== orgId) {
        return res.status(403).json({ message: "Unauthorized" });
      }
      
      const startDate = req.query.startDate ? new Date(req.query.startDate as string) : undefined;
      const endDate = req.query.endDate ? new Date(req.query.endDate as string) : undefined;
      
      const usage = await storage.getTokenUsageByOrg(orgId, startDate, endDate);
      res.json({ usage });
    } catch (error) {
      console.error("Error fetching token usage:", error);
      res.status(500).json({ message: "Failed to fetch token usage" });
    }
  });

  // Get token usage summary for an organization
  app.get("/api/organizations/:id/token-usage/summary", requireAuthentication, async (req, res) => {
    try {
      const orgId = Number(req.params.id);
      const callerOrgId = (req as any).organizationId;
      
      // Verify access - must be same org or master org
      const callerOrg = callerOrgId ? await storage.getOrganization(callerOrgId) : null;
      if (!callerOrg?.isMaster && callerOrgId !== orgId) {
        return res.status(403).json({ message: "Unauthorized" });
      }
      
      const startDate = req.query.startDate ? new Date(req.query.startDate as string) : undefined;
      const endDate = req.query.endDate ? new Date(req.query.endDate as string) : undefined;
      
      const summary = await storage.getTokenUsageSummaryByOrg(orgId, startDate, endDate);
      res.json(summary);
    } catch (error) {
      console.error("Error fetching token usage summary:", error);
      res.status(500).json({ message: "Failed to fetch token usage summary" });
    }
  });

  // Get token usage summary for all organizations (Partner Admin only)
  app.get("/api/token-usage/all", requireAuthentication, async (req, res) => {
    try {
      const callerOrgId = (req as any).organizationId;
      const callerOrg = callerOrgId ? await storage.getOrganization(callerOrgId) : null;
      
      if (!callerOrg?.isMaster) {
        return res.status(403).json({ message: "Unauthorized - Partner Admin access required" });
      }
      
      const orgs = await storage.getOrganizations();
      const startDate = req.query.startDate ? new Date(req.query.startDate as string) : undefined;
      const endDate = req.query.endDate ? new Date(req.query.endDate as string) : undefined;
      
      const usageByOrg = await Promise.all(
        orgs.map(async (org) => {
          const summary = await storage.getTokenUsageSummaryByOrg(org.id, startDate, endDate);
          return {
            organizationId: org.id,
            organizationName: org.name,
            ...summary
          };
        })
      );
      
      res.json({ usageByOrg });
    } catch (error) {
      console.error("Error fetching all token usage:", error);
      res.status(500).json({ message: "Failed to fetch token usage" });
    }
  });

  // ============ D-ID STREAMING AVATAR API ============

  // Get D-ID client token for frontend SDK (secure token exchange)
  app.post("/api/get-did-token", requireAuthentication, async (req, res) => {
    try {
      const orgId = (req as any).organizationId;
      
      // Only allow Master Organization (ID=1) to use D-ID streaming
      if (orgId !== 1) {
        return res.status(403).json({ 
          message: "D-ID streaming is only available for Master Organization" 
        });
      }

      const didApiKey = process.env.DID_API_KEY;
      if (!didApiKey) {
        return res.status(503).json({ message: "D-ID API key not configured" });
      }

      // Get allowed domains for CORS security
      const host = req.get('host') || '';
      const protocol = req.get('x-forwarded-proto') || 'https';
      const allowedDomains = [
        `${protocol}://${host}`,
        'https://localhost:5000',
        'http://localhost:5000'
      ];

      console.log("[DID Token] Requesting client key for domains:", allowedDomains);

      // Request temporary client key from D-ID
      const response = await fetch('https://api.d-id.com/agents/client-key', {
        method: 'GET',
        headers: {
          'Authorization': `Basic ${didApiKey}`,
          'Content-Type': 'application/json'
        }
      });

      if (!response.ok) {
        const errorText = await response.text();
        console.error("[DID Token] Failed to get client key:", response.status, errorText);
        return res.status(response.status).json({ 
          message: "Failed to obtain D-ID client key",
          error: errorText 
        });
      }

      const data = await response.json();
      console.log("[DID Token] Successfully obtained client key");

      // Return the client key to frontend
      // Note: agentId would need to be created in D-ID Studio or via API
      res.json({ 
        clientKey: data.client_key || data.key,
        token: data.token, // Some responses use 'token' instead
        expiresAt: data.expires_at
      });
    } catch (error: any) {
      console.error("[DID Token] Error:", error);
      res.status(500).json({ message: "Failed to fetch D-ID token", error: error.message });
    }
  });

  // Create a D-ID Agent for use with client SDK
  app.post("/api/did-agent/create", requireAuthentication, async (req, res) => {
    try {
      const orgId = (req as any).organizationId;
      
      if (orgId !== 1) {
        return res.status(403).json({ message: "Only Master Organization can create agents" });
      }

      const didApiKey = process.env.DID_API_KEY;
      if (!didApiKey) {
        return res.status(503).json({ message: "D-ID API key not configured" });
      }

      const { name, sourceUrl, voiceId } = req.body;

      // Create agent via D-ID API
      const response = await fetch('https://api.d-id.com/agents', {
        method: 'POST',
        headers: {
          'Authorization': `Basic ${didApiKey}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          presenter: {
            type: "talk",
            source_url: sourceUrl || "https://create-images-results.d-id.com/DefaultPresenters/Noelle_f/thumbnail.jpeg",
            voice: {
              type: "microsoft",
              voice_id: voiceId || "en-US-JennyNeural"
            }
          },
          llm: {
            type: "openai",
            provider: "openai"
          },
          preview_name: name || "SartoriAI Sales Persona"
        })
      });

      if (!response.ok) {
        const errorText = await response.text();
        console.error("[DID Agent] Failed to create agent:", errorText);
        return res.status(response.status).json({ message: "Failed to create agent", error: errorText });
      }

      const agent = await response.json();
      console.log("[DID Agent] Created agent:", agent.id);

      res.json({ 
        agentId: agent.id,
        agent 
      });
    } catch (error: any) {
      console.error("[DID Agent] Error:", error);
      res.status(500).json({ message: "Failed to create D-ID agent", error: error.message });
    }
  });

  // List available D-ID Agents
  app.get("/api/did-agents", requireAuthentication, async (req, res) => {
    try {
      const orgId = (req as any).organizationId;
      
      if (orgId !== 1) {
        return res.status(403).json({ message: "Only Master Organization can list agents" });
      }

      const didApiKey = process.env.DID_API_KEY;
      if (!didApiKey) {
        return res.status(503).json({ message: "D-ID API key not configured" });
      }

      const response = await fetch('https://api.d-id.com/agents', {
        method: 'GET',
        headers: {
          'Authorization': `Basic ${didApiKey}`
        }
      });

      if (!response.ok) {
        return res.status(response.status).json({ message: "Failed to fetch agents" });
      }

      const data = await response.json();
      res.json({ agents: data.agents || data });
    } catch (error: any) {
      console.error("[DID Agents] Error:", error);
      res.status(500).json({ message: "Failed to list agents", error: error.message });
    }
  });

  // Demo chat endpoint for Practice Lab testing
  app.post("/api/chat/demo", requireAuthentication, chatRateLimiter, async (req, res) => {
    try {
      const { message } = req.body;
      
      if (!message) {
        return res.status(400).json({ message: "Message is required" });
      }

      const openai = await createOpenAI();
      if (!openai) {
        return res.status(503).json({ message: "AI service not available" });
      }

      const systemPrompt = `You are a friendly AI sales training assistant in the Practice Lab. 
You help sales professionals practice their skills through roleplay scenarios.
Keep your responses concise (2-3 sentences max) and conversational.
If the user greets you, respond warmly and ask how you can help them practice today.
If they ask a sales-related question, give a brief, helpful tip.`;

      const completion = await openai.chat.completions.create({
        model: "gpt-4o",
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: message }
        ],
        max_tokens: 150,
        temperature: 0.7
      });

      const response = completion.choices[0]?.message?.content || "I'm here to help you practice your sales skills!";
      
      res.json({ response });
    } catch (error: any) {
      console.error("[Demo Chat] Error:", error);
      res.status(500).json({ message: "Chat failed", error: error.message });
    }
  });

  // Check if D-ID streaming is configured
  app.get("/api/streaming/status", requireAuthentication, async (_req, res) => {
    res.json({ 
      configured: didStreamingManager.isConfigured(),
      activeSessions: didStreamingManager.getActiveSessionCount(),
      webSocketSyncActive: avatarWebSocketSync.getActiveSessionCount()
    });
  });

  // Clear all D-ID sessions (useful for debugging session limit issues)
  app.post("/api/streaming/clear-all", requireAuthentication, async (_req, res) => {
    try {
      const closed = await didStreamingManager.closeAllSessions();
      res.json({ success: true, closedSessions: closed });
    } catch (error) {
      console.error("Error clearing D-ID sessions:", error);
      res.status(500).json({ message: "Failed to clear sessions" });
    }
  });

  // Create a new D-ID streaming session
  app.post("/api/streaming/session", requireAuthentication, async (req, res) => {
    try {
      const orgId = (req as any).organizationId;
      const userId = (req as any).userId;
      
      if (!didStreamingManager.isDIDConfigured()) {
        return res.status(503).json({ message: "D-ID streaming is not configured" });
      }

      const { personaRole, region, vertical, sourceUrl, blueprintId, gender = "female" } = req.body;

      // Get blueprint data if blueprintId is provided
      let blueprintRegion = region;
      let blueprintVertical = vertical;
      
      if (blueprintId && orgId) {
        const [blueprint] = await db.select()
          .from(clientBlueprints)
          .where(and(
            eq(clientBlueprints.id, blueprintId),
            eq(clientBlueprints.organizationId, orgId)
          ));
        
        if (blueprint) {
          blueprintRegion = blueprint.region || region;
          blueprintVertical = blueprint.vertical || vertical;
        }
      }

      const session = await didStreamingManager.createStreamingSession({
        organizationId: orgId,
        userId,
        personaRole: personaRole || "default",
        sourceUrl: sourceUrl,
        region: blueprintRegion
      });

      if (!session) {
        return res.status(500).json({ message: "Failed to create D-ID streaming session" });
      }

      res.json(session);
    } catch (error) {
      console.error("Error creating D-ID streaming session:", error);
      res.status(500).json({ message: "Failed to create session" });
    }
  });

  // Start D-ID stream with SDP answer
  app.post("/api/streaming/session/:sessionId/start", requireAuthentication, async (req, res) => {
    try {
      const { sessionId } = req.params;
      const { sdpAnswer } = req.body;
      
      if (!sdpAnswer) {
        return res.status(400).json({ message: "SDP answer is required" });
      }
      
      const success = await didStreamingManager.startStream(sessionId, sdpAnswer);
      
      if (!success) {
        return res.status(500).json({ message: "Failed to start stream" });
      }

      res.json({ success: true });
    } catch (error) {
      console.error("Error starting D-ID stream:", error);
      res.status(500).json({ message: "Failed to start stream" });
    }
  });

  // Send ICE candidate
  app.post("/api/streaming/session/:sessionId/ice", requireAuthentication, async (req, res) => {
    try {
      const { sessionId } = req.params;
      const { candidate, sdpMid, sdpMLineIndex } = req.body;

      const success = await didStreamingManager.sendIceCandidate(sessionId, candidate, sdpMid, sdpMLineIndex);
      res.json({ success });
    } catch (error) {
      console.error("Error sending ICE candidate:", error);
      res.status(500).json({ message: "Failed to send ICE candidate" });
    }
  });

  // Make avatar speak with text (uses ElevenLabs via D-ID)
  app.post("/api/streaming/session/:sessionId/speak", requireAuthentication, async (req, res) => {
    try {
      const { sessionId } = req.params;
      const { text, region, gender = "female", voiceStyle } = req.body;

      if (!text) {
        return res.status(400).json({ message: "Text is required" });
      }

      const voiceId = didStreamingManager.getVoiceIdByStyle(voiceStyle, region, gender as "male" | "female");
      const success = await didStreamingManager.speakWithText(sessionId, text, voiceId);
      
      if (!success) {
        return res.status(500).json({ message: "Failed to send speak command" });
      }

      res.json({ success: true });
    } catch (error) {
      console.error("Error sending speak command:", error);
      res.status(500).json({ message: "Failed to send speak command" });
    }
  });

  // Close D-ID streaming session
  app.post("/api/streaming/session/:sessionId/close", requireAuthentication, async (req, res) => {
    try {
      const { sessionId } = req.params;
      const success = await didStreamingManager.closeSession(sessionId);
      res.json({ success });
    } catch (error) {
      console.error("Error closing D-ID stream:", error);
      res.status(500).json({ message: "Failed to close session" });
    }
  });

  // Keep session alive (ping)
  app.post("/api/streaming/session/:sessionId/keepalive", requireAuthentication, async (req, res) => {
    try {
      const { sessionId } = req.params;
      didStreamingManager.updateActivity(sessionId);
      res.json({ success: true });
    } catch (error) {
      res.status(500).json({ message: "Failed to update activity" });
    }
  });

  // ============ D-ID TALKS API (Video Generation - No WebRTC) ============

  // Create a talk video (generates video file, no WebRTC required)
  app.post("/api/talks/create", requireAuthentication, async (req, res) => {
    try {
      const orgId = (req as any).organizationId;
      const userId = (req as any).userId;
      const { text, sourceUrl, voiceId, gender = "female", region } = req.body;

      if (!text || !sourceUrl) {
        return res.status(400).json({ message: "Text and sourceUrl are required" });
      }

      if (!didStreamingManager.isDIDConfigured()) {
        return res.status(503).json({ message: "D-ID is not configured" });
      }

      // Get voice ID based on preferences
      const finalVoiceId = voiceId || didStreamingManager.getVoiceId(region, gender as "male" | "female");

      const result = await didStreamingManager.createTalkVideo({
        text,
        sourceUrl,
        voiceId: finalVoiceId,
        organizationId: orgId,
        userId
      });

      if (!result) {
        return res.status(500).json({ message: "Failed to create talk video" });
      }

      res.json(result);
    } catch (error) {
      console.error("Error creating talk video:", error);
      res.status(500).json({ message: "Failed to create talk video" });
    }
  });

  // Check talk video status
  app.get("/api/talks/:talkId/status", requireAuthentication, async (req, res) => {
    try {
      const { talkId } = req.params;

      const result = await didStreamingManager.getTalkStatus(talkId);
      
      if (!result) {
        return res.status(404).json({ message: "Talk not found" });
      }

      res.json(result);
    } catch (error) {
      console.error("Error getting talk status:", error);
      res.status(500).json({ message: "Failed to get talk status" });
    }
  });

  // ============ ELEVENLABS TTS API ============

  // Generate TTS audio from text
  app.post("/api/tts/speak", requireAuthentication, async (req, res) => {
    try {
      const orgId = (req as any).organizationId;
      const userId = (req as any).userId;
      const { text, region, gender = "female" } = req.body;

      if (!text) {
        return res.status(400).json({ message: "Text is required" });
      }

      if (!didStreamingManager.isElevenLabsConfigured()) {
        return res.status(503).json({ message: "ElevenLabs TTS is not configured" });
      }

      const voiceId = didStreamingManager.getVoiceId(region, gender as "male" | "female");
      const audioBuffer = await didStreamingManager.generateSpeechFromElevenLabs(
        text,
        voiceId,
        orgId,
        userId
      );

      if (!audioBuffer) {
        return res.status(500).json({ message: "Failed to generate speech" });
      }

      res.set({
        "Content-Type": "audio/mpeg",
        "Content-Length": audioBuffer.length.toString()
      });
      res.send(audioBuffer);
    } catch (error) {
      console.error("Error generating TTS:", error);
      res.status(500).json({ message: "Failed to generate speech" });
    }
  });

  // Validate discovery question against blueprint
  app.post("/api/streaming/validate-discovery", requireAuthentication, async (req, res) => {
    try {
      const orgId = (req as any).organizationId;
      const { userMessage, blueprintId, conversationHistory } = req.body;

      if (!userMessage) {
        return res.status(400).json({ message: "User message is required" });
      }

      // Get discovery questions from blueprint
      let discoveryQuestions: string[] = [];
      
      if (blueprintId && orgId) {
        const [blueprint] = await db.select()
          .from(clientBlueprints)
          .where(and(
            eq(clientBlueprints.id, blueprintId),
            eq(clientBlueprints.organizationId, orgId)
          ));
        
        if (blueprint && blueprint.extractedData) {
          const data = blueprint.extractedData as any;
          discoveryQuestions = data.discoveryMastery || data.discoveryQuestions || [];
        }
      }

      if (discoveryQuestions.length === 0) {
        return res.json({ 
          isMatch: false, 
          progress: { matched: 0, required: 3, total: 0, canFinish: false, matchedQuestions: [] }
        });
      }

      // Validate the user's message
      const validation = validateDiscoveryQuestion(userMessage, discoveryQuestions);
      
      // Get overall progress
      const allMessages = conversationHistory || [userMessage];
      const progress = validateUserProgress(allMessages, discoveryQuestions, 3);

      // Get skeptic behavior modifier
      const skepticModifier = getSkepticPromptModifier(progress.matched, progress.required);
      const maintainSkeptic = shouldMaintainSkepticBehavior(allMessages, discoveryQuestions);

      res.json({
        isMatch: validation.isMatch,
        matchedQuestion: validation.matchedQuestion,
        similarity: validation.similarity,
        progress,
        skepticModifier,
        maintainSkeptic
      });
    } catch (error) {
      console.error("Error validating discovery:", error);
      res.status(500).json({ message: "Failed to validate" });
    }
  });

  // ============ GLOBAL ANALYTICS API (Partner Admin) ============

  // Get global analytics summary
  app.get("/api/analytics/summary", requireAuthentication, async (_req, res) => {
    try {
      // Count active organizations (non-master)
      const orgsResult = await db.select({ count: count() }).from(organizations).where(eq(organizations.isMaster, false));
      const totalOrganizations = orgsResult[0]?.count || 0;

      // Count total learners (users with an organization)
      const usersResult = await db.select({ count: count() }).from(users);
      const totalLearners = usersResult[0]?.count || 0;

      // Count total roleplay sessions
      const sessionsResult = await db.select({ count: count() }).from(roleplays);
      const totalSessions = sessionsResult[0]?.count || 0;

      // Get total tokens used this month
      const startOfMonth = new Date();
      startOfMonth.setDate(1);
      startOfMonth.setHours(0, 0, 0, 0);

      const monthlyTokensResult = await db.select({
        totalInputTokens: sum(roleplays.totalInputTokens),
        totalOutputTokens: sum(roleplays.totalOutputTokens),
        totalCost: sum(roleplays.estimatedCost),
      }).from(roleplays).where(gte(roleplays.createdAt, startOfMonth));

      const monthlyStats = monthlyTokensResult[0] || { totalInputTokens: 0, totalOutputTokens: 0, totalCost: 0 };

      res.json({
        totalOrganizations,
        totalLearners,
        totalSessions,
        monthlyTokens: {
          input: Number(monthlyStats.totalInputTokens) || 0,
          output: Number(monthlyStats.totalOutputTokens) || 0,
          total: (Number(monthlyStats.totalInputTokens) || 0) + (Number(monthlyStats.totalOutputTokens) || 0),
        },
        monthlyCost: Number(monthlyStats.totalCost) || 0,
      });
    } catch (error) {
      console.error("Error fetching analytics summary:", error);
      res.status(500).json({ message: "Failed to fetch analytics summary" });
    }
  });

  // Get organizations list with stats for Partner Admin
  app.get("/api/analytics/organizations", requireAuthentication, async (_req, res) => {
    try {
      const orgs = await db.select().from(organizations).where(eq(organizations.isMaster, false)).orderBy(desc(organizations.createdAt));
      
      // Get user counts and session counts per org
      const orgsWithStats = await Promise.all(orgs.map(async (org) => {
        const userCountResult = await db.select({ count: count() }).from(users).where(eq(users.organizationId, org.id));
        const sessionCountResult = await db.select({ count: count() }).from(roleplays).where(eq(roleplays.organizationId, org.id));
        
        // Get monthly token usage for this org
        const startOfMonth = new Date();
        startOfMonth.setDate(1);
        startOfMonth.setHours(0, 0, 0, 0);

        const monthlyUsageResult = await db.select({
          totalInputTokens: sum(roleplays.totalInputTokens),
          totalOutputTokens: sum(roleplays.totalOutputTokens),
          totalCost: sum(roleplays.estimatedCost),
        }).from(roleplays).where(and(
          eq(roleplays.organizationId, org.id),
          gte(roleplays.createdAt, startOfMonth)
        ));

        const monthlyUsage = monthlyUsageResult[0] || { totalInputTokens: 0, totalOutputTokens: 0, totalCost: 0 };

        return {
          id: org.id,
          name: org.name,
          slug: org.slug,
          brandColor: org.brandColor,
          logoUrl: org.logoUrl,
          createdAt: org.createdAt,
          userCount: userCountResult[0]?.count || 0,
          sessionCount: sessionCountResult[0]?.count || 0,
          isActive: (sessionCountResult[0]?.count || 0) > 0 || (userCountResult[0]?.count || 0) > 0,
          monthlyTokens: (Number(monthlyUsage.totalInputTokens) || 0) + (Number(monthlyUsage.totalOutputTokens) || 0),
          monthlyCost: Number(monthlyUsage.totalCost) || 0,
        };
      }));

      res.json(orgsWithStats);
    } catch (error) {
      console.error("Error fetching organizations analytics:", error);
      res.status(500).json({ message: "Failed to fetch organizations analytics" });
    }
  });

  // Get detailed stats for a specific organization
  app.get("/api/analytics/organizations/:id", requireAuthentication, async (req, res) => {
    try {
      const orgId = Number(req.params.id);
      const org = await storage.getOrganization(orgId);
      if (!org) return res.status(404).json({ message: "Organization not found" });

      // Get all users for this org
      const orgUsers = await db.select().from(users).where(eq(users.organizationId, orgId));

      // Get all roleplays for this org
      const orgRoleplays = await db.select().from(roleplays).where(eq(roleplays.organizationId, orgId)).orderBy(desc(roleplays.createdAt));

      // Calculate learner progress (completion rates, scores, etc.)
      const learnerStats = orgUsers.map(user => {
        const userRoleplays = orgRoleplays.filter(r => r.userId === user.id);
        const completedSessions = userRoleplays.filter(r => r.score !== null).length;
        const avgScore = userRoleplays.filter(r => r.score !== null).reduce((sum, r) => sum + (r.score || 0), 0) / (completedSessions || 1);
        
        return {
          id: user.id,
          name: user.name,
          email: user.email,
          track: user.preferredTrack,
          baselineLevel: user.baselineLevel,
          diagnosticCompleted: user.diagnosticCompleted,
          diagnosticScore: user.diagnosticScore,
          totalSessions: userRoleplays.length,
          completedSessions,
          averageScore: Math.round(avgScore * 10) / 10,
          lastActivity: userRoleplays[0]?.createdAt || user.createdAt,
        };
      });

      res.json({
        organization: {
          id: org.id,
          name: org.name,
          slug: org.slug,
          brandColor: org.brandColor,
          logoUrl: org.logoUrl,
          createdAt: org.createdAt,
        },
        totalUsers: orgUsers.length,
        totalSessions: orgRoleplays.length,
        learners: learnerStats,
      });
    } catch (error) {
      console.error("Error fetching organization analytics:", error);
      res.status(500).json({ message: "Failed to fetch organization analytics" });
    }
  });

  // Get organization by slug (for branded signup)
  app.get("/api/organizations/by-slug/:slug", async (req, res) => {
    try {
      const result = await db.select({
        id: organizations.id,
        name: organizations.name,
        slug: organizations.slug,
        brandColor: organizations.brandColor,
        logoUrl: organizations.logoUrl,
      }).from(organizations).where(eq(organizations.slug, req.params.slug)).limit(1);

      if (result.length === 0) {
        return res.status(404).json({ message: "Organization not found" });
      }

      res.json(result[0]);
    } catch (error) {
      console.error("Error fetching organization by slug:", error);
      res.status(500).json({ message: "Failed to fetch organization" });
    }
  });

  // Get organization by invite code (for public invite links)
  app.get("/api/organizations/by-invite/:code", async (req, res) => {
    try {
      const inviteCode = req.params.code;
      if (!inviteCode) {
        return res.status(400).json({ message: "Invite code required" });
      }

      const result = await db.select({
        id: organizations.id,
        name: organizations.name,
        slug: organizations.slug,
        brandColor: organizations.brandColor,
        logoUrl: organizations.logoUrl,
        track: organizations.defaultTrack,
      }).from(organizations).where(eq(organizations.inviteCode, inviteCode)).limit(1);

      if (result.length === 0) {
        return res.status(404).json({ message: "Invalid invite link" });
      }

      const org = result[0];
      
      // Check if org has active custom content blueprints
      const activeBlueprints = await db.select({ id: clientBlueprints.id })
        .from(clientBlueprints)
        .where(and(
          eq(clientBlueprints.organizationId, org.id),
          eq(clientBlueprints.isActive, true)
        ))
        .limit(1);
      
      res.json({
        ...org,
        hasCustomContent: activeBlueprints.length > 0
      });
    } catch (error) {
      console.error("Error fetching organization by invite code:", error);
      res.status(500).json({ message: "Failed to fetch organization" });
    }
  });

  // Get organization by ID for public branded signup (no auth required)
  // Only returns non-sensitive branding info - NO invite codes or secrets
  app.get("/api/organizations/public/:id", async (req, res) => {
    try {
      const orgId = Number(req.params.id);
      if (isNaN(orgId)) {
        return res.status(400).json({ message: "Invalid organization ID" });
      }

      const result = await db.select({
        id: organizations.id,
        name: organizations.name,
        slug: organizations.slug,
        brandColor: organizations.brandColor,
        logoUrl: organizations.logoUrl,
        // Whether org requires email domain (so UI can inform user)
        requiresEmailDomain: organizations.emailDomain,
      }).from(organizations).where(eq(organizations.id, orgId)).limit(1);

      if (result.length === 0) {
        return res.status(404).json({ message: "Organization not found" });
      }

      // Transform to hide the actual domain value but indicate if restriction exists
      const org = result[0];
      res.json({
        id: org.id,
        name: org.name,
        slug: org.slug,
        brandColor: org.brandColor,
        logoUrl: org.logoUrl,
        requiresEmailDomain: !!org.requiresEmailDomain,
      });
    } catch (error) {
      console.error("Error fetching organization for signup:", error);
      res.status(500).json({ message: "Failed to fetch organization" });
    }
  });

  // Rate limiting for org assignment to prevent enumeration attacks
  const assignOrgAttempts = new Map<string, { count: number; resetAt: number }>();
  const ASSIGN_ORG_LIMIT = 5; // Max attempts per hour
  const ASSIGN_ORG_WINDOW = 60 * 60 * 1000; // 1 hour

  // Assign user to organization after signup via invite link
  // Security: Validates email domain OR allows open enrollment for orgs with allowPublicEnrollment=true
  app.post("/api/auth/assign-organization", requireAuthentication, async (req, res) => {
    // Rate limiting check
    const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
    const now = Date.now();
    const attempts = assignOrgAttempts.get(clientIp);
    
    if (attempts) {
      if (now > attempts.resetAt) {
        assignOrgAttempts.set(clientIp, { count: 1, resetAt: now + ASSIGN_ORG_WINDOW });
      } else if (attempts.count >= ASSIGN_ORG_LIMIT) {
        return res.status(429).json({ message: "Too many attempts. Please try again later." });
      } else {
        attempts.count++;
      }
    } else {
      assignOrgAttempts.set(clientIp, { count: 1, resetAt: now + ASSIGN_ORG_WINDOW });
    }
    try {
      const { organizationId } = req.body;
      
      if (!organizationId || isNaN(Number(organizationId))) {
        return res.status(400).json({ message: "Valid organizationId is required" });
      }

      // Verify the organization exists
      const org = await storage.getOrganization(Number(organizationId));
      if (!org) {
        return res.status(404).json({ message: "Organization not found" });
      }

      // Get Clerk user info - use req.clerkUserId from middleware (already validated)
      const clerkUserId = req.clerkUserId;
      
      if (!clerkUserId) {
        return res.status(401).json({ message: "Authentication required" });
      }

      const { clerkClient } = await import("@clerk/express");
      const clerkUser = await clerkClient.users.getUser(clerkUserId);
      const primaryEmail = clerkUser.emailAddresses.find(e => e.id === clerkUser.primaryEmailAddressId);
      const userEmail = primaryEmail?.emailAddress;

      // Security validation with explicit enrollment rules:
      // 1. If org has email domain restriction, user's email domain must match
      // 2. If org allows public enrollment (default), anyone with invite link can join
      // 3. If org disables public enrollment AND has no domain, no one can join via invite
      let isAuthorized = false;
      let errorMessage = "You are not authorized to join this organization.";
      
      if (org.emailDomain) {
        // Org has domain restriction - user MUST have matching email domain
        if (userEmail) {
          const userDomain = userEmail.split('@')[1]?.toLowerCase();
          if (userDomain === org.emailDomain.toLowerCase()) {
            isAuthorized = true;
          }
        }
        errorMessage = `This organization requires a ${org.emailDomain} email address to join. Please use your corporate email.`;
      } else if (org.allowPublicEnrollment) {
        // Org explicitly allows public enrollment via invite links
        isAuthorized = true;
      } else {
        // Org has public enrollment disabled and no email domain - effectively closed
        errorMessage = "This organization is not accepting new signups. Please contact your administrator.";
      }
      
      if (!isAuthorized) {
        return res.status(403).json({ message: errorMessage });
      }

      // Check if user already has an organization assigned
      const existingUsers = await db.select().from(users).where(eq(users.clerkUserId, clerkUserId)).limit(1);
      
      if (existingUsers.length > 0) {
        const existingUser = existingUsers[0];
        // Only allow org change if user has no org yet, is joining the same org, or is a super admin
        const isSuperAdmin = isSuperAdminUser(clerkUserId);
        if (existingUser.organizationId && existingUser.organizationId !== Number(organizationId) && !isSuperAdmin) {
          return res.status(400).json({ 
            message: "You are already assigned to an organization. Contact support to change organizations." 
          });
        }
        // Update existing user's organization
        await db.update(users).set({ organizationId: Number(organizationId) }).where(eq(users.clerkUserId, clerkUserId));
        res.json({ success: true, message: "Organization updated" });
      } else {
        // Create new user with organization assignment
        const userName = clerkUser.firstName 
          ? `${clerkUser.firstName} ${clerkUser.lastName || ''}`.trim()
          : 'Sales Rep';
        
        await db.insert(users).values({
          name: userName,
          email: userEmail || null,
          clerkUserId: clerkUserId,
          organizationId: Number(organizationId),
        });
        res.json({ success: true, message: "User created and assigned to organization" });
      }

      await createAuditLog({
        req,
        action: "user_assigned_to_organization",
        resourceType: "user",
        resourceId: clerkUserId,
        organizationId: Number(organizationId),
        details: {
          after: { organizationId, email: userEmail },
          description: `User assigned to organization: ${org.name}`,
        },
      });
    } catch (error) {
      console.error("Error assigning organization:", error);
      res.status(500).json({ message: "Failed to assign organization" });
    }
  });

  // Cost Dashboard API - Get aggregated costs per organization
  app.get("/api/costs/by-organization", requireAuthentication, async (_req, res) => {
    try {
      const organizations = await storage.getOrganizations();
      const roleplays = await storage.getRoleplays();
      
      // Aggregate costs by organization
      const costsByOrg = organizations.map(org => {
        const orgRoleplays = roleplays.filter(r => r.organizationId === org.id);
        const totalInputTokens = orgRoleplays.reduce((sum, r) => sum + (r.totalInputTokens || 0), 0);
        const totalOutputTokens = orgRoleplays.reduce((sum, r) => sum + (r.totalOutputTokens || 0), 0);
        const totalCost = orgRoleplays.reduce((sum, r) => sum + (r.estimatedCost || 0), 0);
        const sessionCount = orgRoleplays.length;
        
        return {
          organizationId: org.id,
          organizationName: org.name,
          isMaster: org.isMaster,
          totalInputTokens,
          totalOutputTokens,
          totalCost,
          sessionCount,
        };
      });
      
      // Include unassigned roleplays (organizationId is null or undefined)
      const unassignedRoleplays = roleplays.filter(r => r.organizationId == null);
      if (unassignedRoleplays.length > 0) {
        costsByOrg.push({
          organizationId: null as any,
          organizationName: "Unassigned",
          isMaster: false,
          totalInputTokens: unassignedRoleplays.reduce((sum, r) => sum + (r.totalInputTokens || 0), 0),
          totalOutputTokens: unassignedRoleplays.reduce((sum, r) => sum + (r.totalOutputTokens || 0), 0),
          totalCost: unassignedRoleplays.reduce((sum, r) => sum + (r.estimatedCost || 0), 0),
          sessionCount: unassignedRoleplays.length,
        });
      }
      
      // Calculate totals
      const grandTotalInputTokens = roleplays.reduce((sum, r) => sum + (r.totalInputTokens || 0), 0);
      const grandTotalOutputTokens = roleplays.reduce((sum, r) => sum + (r.totalOutputTokens || 0), 0);
      const grandTotalCost = roleplays.reduce((sum, r) => sum + (r.estimatedCost || 0), 0);
      
      res.json({
        organizations: costsByOrg,
        totals: {
          totalInputTokens: grandTotalInputTokens,
          totalOutputTokens: grandTotalOutputTokens,
          totalCost: grandTotalCost,
          totalSessions: roleplays.length,
        }
      });
    } catch (error) {
      console.error("Error fetching cost data:", error);
      res.status(500).json({ message: "Failed to fetch cost data" });
    }
  });

  // Test email endpoint (Partner Admin only - for debugging)
  app.post("/api/test-email", requireAuthentication, async (req, res) => {
    try {
      if (!await requireMasterOrgAccess(req, res)) return;
      
      const { email } = req.body;
      if (!email) {
        return res.status(400).json({ error: "Email address is required" });
      }
      
      console.log(`[Test Email] Attempting to send test email to ${email}`);
      
      const result = await sendWelcomeEmail({
        toEmail: email,
        learnerName: "Test User",
        organizationName: "Test Organization",
        loginUrl: `${req.protocol}://${req.get('host')}/auth`,
      });
      
      console.log(`[Test Email] Result:`, result);
      
      if (result.success) {
        res.json({ success: true, message: "Test email sent successfully" });
      } else {
        res.status(500).json({ success: false, error: result.error || "Failed to send test email" });
      }
    } catch (error: any) {
      console.error("[Test Email] Error:", error);
      res.status(500).json({ success: false, error: error.message || "Failed to send test email" });
    }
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

  // Seed Master Organization if none exists
  const masterOrg = await storage.getMasterOrganization();
  if (!masterOrg) {
    await storage.createOrganization({
      name: "SartoriAI Master",
      logoUrl: null,
      isMaster: true,
      inviteCode: "MASTER-ORG-001",
      systemPrompts: {
        k12: "Default K-12 system prompts",
        enterprise: "Default Enterprise system prompts"
      },
      lessonStructures: {
        k12: [(curriculum as any).k12],
        enterprise: [(curriculum as any).enterprise]
      }
    });
    console.log("Seeded database with master organization");
  }

  avatarWebSocketSync.initialize(httpServer);
  console.log("[Routes] Avatar WebSocket sync initialized");

  return httpServer;
}
