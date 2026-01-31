import { pgTable, text, serial, integer, boolean, timestamp, jsonb, real } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";

// Users table for tracking baseline and progress
// Organization role type - users can have multiple roles
export type OrgRole = "learner" | "admin";

export const users = pgTable("users", {
  id: serial("id").primaryKey(),
  name: text("name").notNull().default("Sales Rep"),
  email: text("email"),
  organizationId: integer("organization_id"), // Links user to their organization
  clerkUserId: text("clerk_user_id"), // Clerk user ID for auth mapping
  isDemo: boolean("is_demo").notNull().default(false), // Demo data for testing
  isGuest: boolean("is_guest").notNull().default(false), // Guest login users
  isSalesTeam: boolean("is_sales_team").notNull().default(false), // Sales team demo accounts
  // Organization roles - users can be learner, admin, or both
  // Learner: Can only see own learning data, take lessons, engage with AI
  // Admin: Can see org-wide data and metrics for their organization
  orgRoles: jsonb("org_roles").$type<OrgRole[]>().notNull().default(["learner"]),
  baselineLevel: text("baseline_level").notNull().default("novice"), // novice, intermediate, advanced
  preferredTrack: text("preferred_track").notNull().default("k12"), // k12 or enterprise
  diagnosticScore: integer("diagnostic_score").default(0),
  diagnosticCompleted: boolean("diagnostic_completed").notNull().default(false),
  diagnosticCategoryScores: jsonb("diagnostic_category_scores").$type<{
    metrics: number;
    economic_buyer: number;
    decision_criteria: number;
    decision_process: number;
    paper_process?: number; // Only for Enterprise MEDDPIC
    identify_pain: number;
    champion: number;
  }>(),
  createdAt: timestamp("created_at").defaultNow(),
});

export const insertUserSchema = createInsertSchema(users).omit({ 
  id: true, 
  createdAt: true,
  diagnosticCompleted: true,
  diagnosticScore: true,
});

export type User = typeof users.$inferSelect;
export type InsertUser = z.infer<typeof insertUserSchema>;

export const roleplays = pgTable("roleplays", {
  id: serial("id").primaryKey(),
  // For this MVP we might skip strict user auth if not fully set up, but let's assume a default user or simple ID
  // We'll store a session identifier or just let anyone create one
  title: text("title").notNull().default("New Roleplay"),
  persona: text("persona").notNull().default("K-12 Superintendent"),
  
  // MEDDIC/MEDDPIC status tracking
  // paper_process is only used for Enterprise/B2B track (MEDDPIC)
  meddicStatus: jsonb("meddic_status").$type<{
    metrics: boolean;
    economic_buyer: boolean;
    decision_criteria: boolean;
    decision_process: boolean;
    paper_process?: boolean; // Only for Enterprise MEDDPIC
    identify_pain: boolean;
    champion: boolean;
  }>().notNull().default({
    metrics: false,
    economic_buyer: false,
    decision_criteria: false,
    decision_process: false,
    identify_pain: false,
    champion: false,
  }),
  
  // Chat history
  messages: jsonb("messages").$type<Array<{
    role: "user" | "assistant" | "system";
    content: string;
  }>>().notNull().default([]),

  // Final feedback
  feedback: text("feedback"),
  score: integer("score"),
  
  createdAt: timestamp("created_at").defaultNow(),
  track: text("track").notNull().default("k12"),
  userBaseline: text("user_baseline").notNull().default("intermediate"),
  userId: integer("user_id"),
  
  // AI Cost tracking
  organizationId: integer("organization_id"),
  isDemo: boolean("is_demo").notNull().default(false), // Demo data for testing
  totalInputTokens: integer("total_input_tokens").notNull().default(0),
  totalOutputTokens: integer("total_output_tokens").notNull().default(0),
  estimatedCost: real("estimated_cost").notNull().default(0),
  
  // Discovery question tracking for semantic validation
  matchedDiscoveryQuestions: jsonb("matched_discovery_questions").$type<string[]>().default([]),
  
  // Custom lesson context for AI roleplay
  blueprintId: integer("blueprint_id"),
  scenarioContext: text("scenario_context"),
  discoveryQuestions: jsonb("discovery_questions").$type<string[]>().default([]),
});

export const insertRoleplaySchema = createInsertSchema(roleplays).omit({ 
  id: true, 
  createdAt: true,
  meddicStatus: true,
  messages: true,
  feedback: true,
  score: true,
  track: true,
  userBaseline: true,
  totalInputTokens: true,
  totalOutputTokens: true,
  estimatedCost: true,
});

export type Roleplay = typeof roleplays.$inferSelect;
export type InsertRoleplay = z.infer<typeof insertRoleplaySchema>;

// Review question attempts tracking
export const reviewQuestionAttempts = pgTable("review_question_attempts", {
  id: serial("id").primaryKey(),
  lessonId: text("lesson_id").notNull(),
  questionIndex: integer("question_index").notNull(),
  meddicLetter: text("meddic_letter").notNull(), // M, E, D, D, I, C
  wasCorrect: boolean("was_correct").notNull(),
  attemptNumber: integer("attempt_number").notNull().default(1),
  respondedAt: timestamp("responded_at").defaultNow(),
});

export const insertReviewQuestionAttemptSchema = createInsertSchema(reviewQuestionAttempts).omit({
  id: true,
  respondedAt: true,
});

export type ReviewQuestionAttempt = typeof reviewQuestionAttempts.$inferSelect;
export type InsertReviewQuestionAttempt = z.infer<typeof insertReviewQuestionAttemptSchema>;

// Aggregated review progress by MEDDIC/MEDDPIC letter
export type ReviewProgress = {
  metrics: { correct: number; total: number };
  economic_buyer: { correct: number; total: number };
  decision_criteria: { correct: number; total: number };
  decision_process: { correct: number; total: number };
  paper_process?: { correct: number; total: number }; // Only for Enterprise MEDDPIC
  identify_pain: { correct: number; total: number };
  champion: { correct: number; total: number };
};

// Organizations table for multi-tenant Partner Admin functionality
export const organizations = pgTable("organizations", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  slug: text("slug"), // URL-friendly identifier (e.g., 'acme-corp') - nullable for backward compatibility
  brandColor: text("brand_color").default("#4900E7"), // Primary brand color for theming
  logoUrl: text("logo_url"),
  defaultTrack: text("default_track").default("k12"), // Default training track: "k12" (MEDDIC), "enterprise" (MEDDPIC), or "custom"
  isMaster: boolean("is_master").notNull().default(false),
  isTemplate: boolean("is_template").notNull().default(false), // Template orgs cannot be deleted and serve as lesson sources
  isDemo: boolean("is_demo").notNull().default(false), // Demo data for testing - can be cleared
  inviteCode: text("invite_code").notNull().unique(),
  emailDomain: text("email_domain"), // If set, restricts signup to this email domain
  allowPublicEnrollment: boolean("allow_public_enrollment").notNull().default(true), // If true, anyone with invite link can join
  clerkOrgId: text("clerk_org_id"),
  systemPrompts: jsonb("system_prompts").$type<{
    k12?: string;
    enterprise?: string;
  }>(),
  lessonStructures: jsonb("lesson_structures").$type<{
    k12?: object[];
    enterprise?: object[];
  }>(),
  require2FA: boolean("require_2fa").notNull().default(false),
  sessionTimeoutMinutes: integer("session_timeout_minutes").notNull().default(30),
  welcomeEmailSubject: text("welcome_email_subject"), // Custom email subject line
  welcomeEmailBody: text("welcome_email_body"), // Custom email body/message
  createdAt: timestamp("created_at").defaultNow(),
});

// Lessons table for storing organization-specific lessons (cloned from master)
export const lessons = pgTable("lessons", {
  id: serial("id").primaryKey(),
  lessonId: text("lesson_id").notNull(), // Original lesson ID from curriculum (e.g., 'k12-metrics-1')
  organizationId: integer("organization_id").notNull(),
  track: text("track").notNull(), // 'k12' or 'enterprise'
  letter: text("letter").notNull(), // MEDDIC/MEDDPIC letter (M, E, D, D, I, C, P)
  title: text("title").notNull(),
  theory: text("theory").notNull(),
  discoveryQuestions: jsonb("discovery_questions").$type<string[]>().default([]),
  finalExam: text("final_exam"),
  courseKey: text("course_key").notNull(), // e.g., 'metrics', 'economic_buyer'
  sortOrder: integer("sort_order").notNull().default(0),
  isActive: boolean("is_active").notNull().default(true),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

export const insertLessonSchema = createInsertSchema(lessons).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export type Lesson = typeof lessons.$inferSelect;
export type InsertLesson = z.infer<typeof insertLessonSchema>;

export const insertOrganizationSchema = createInsertSchema(organizations).omit({
  id: true,
  createdAt: true,
});

export type Organization = typeof organizations.$inferSelect;
export type InsertOrganization = z.infer<typeof insertOrganizationSchema>;

// Audit Logs table for enterprise compliance
export const auditLogs = pgTable("audit_logs", {
  id: serial("id").primaryKey(),
  timestamp: timestamp("timestamp").defaultNow().notNull(),
  userId: text("user_id"), // Clerk user ID or internal user ID
  userName: text("user_name"),
  userEmail: text("user_email"),
  organizationId: integer("organization_id"),
  action: text("action").notNull(), // e.g., "lesson_updated", "user_deleted", "ai_vibe_changed"
  resourceType: text("resource_type").notNull(), // e.g., "lesson", "user", "organization"
  resourceId: text("resource_id"),
  details: jsonb("details").$type<{
    before?: Record<string, unknown>;
    after?: Record<string, unknown>;
    description?: string;
  }>(),
  ipAddress: text("ip_address"),
  userAgent: text("user_agent"),
});

export const insertAuditLogSchema = createInsertSchema(auditLogs).omit({
  id: true,
  timestamp: true,
});

export type AuditLog = typeof auditLogs.$inferSelect;
export type InsertAuditLog = z.infer<typeof insertAuditLogSchema>;

// Client Blueprints table for storing extracted sales methodology from uploaded documents
// Follows the Universal Lesson Factory structure: Theory -> Quiz -> Discovery -> AI Scenario
export const clientBlueprints = pgTable("client_blueprints", {
  id: serial("id").primaryKey(),
  organizationId: integer("organization_id").notNull(),
  name: text("name").notNull(), // e.g., "Q1 2026 Sales Playbook"
  sourceFileName: text("source_file_name"), // Original uploaded file name
  // Industry context for persona generation
  region: text("region"), // e.g., "UK", "US", "APAC" - for regional business etiquette
  vertical: text("vertical"), // e.g., "EdTech", "FinTech", "Healthcare" - industry vertical
  // New CustomLesson structure fields
  subjectName: text("subject_name"), // e.g., "Sales Training"
  trackName: text("track_name"), // e.g., "Enterprise"
  courseTitle: text("course_title"), // e.g., "Advanced Qualification"
  lessonTitle: text("lesson_title"), // e.g., "MEDDPIC Mastery"
  videoUrl: text("video_url"), // Optional lesson video URL
  extractedData: jsonb("extracted_data").$type<{
    // New CustomLesson format
    theory?: string; // Core methodology summary
    knowledgeCheck?: Array<{
      question: string;
      options: string[];
      answer: string; // The correct answer text
    }>;
    discoveryMastery?: string[]; // List of discovery questions
    scenarioContext?: string; // Context for AI roleplay scenario
    // Legacy fields for backward compatibility
    executiveSummary?: string;
    buyerPersonas?: Array<{
      title: string;
      description: string;
      painPoints: string[];
      motivations: string;
      objections: string[];
    }>;
    customerPainPoints?: string[];
    successMetrics?: string[];
  }>().notNull(),
  track: text("track").notNull().default("k12"), // Which track this applies to
  isActive: boolean("is_active").notNull().default(true),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

export const insertClientBlueprintSchema = createInsertSchema(clientBlueprints).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export type ClientBlueprint = typeof clientBlueprints.$inferSelect;
export type InsertClientBlueprint = z.infer<typeof insertClientBlueprintSchema>;

// Lesson Videos table for storing video content per organization/lesson
export const lessonVideos = pgTable("lesson_videos", {
  id: serial("id").primaryKey(),
  organizationId: integer("organization_id").notNull(),
  lessonId: text("lesson_id").notNull(), // e.g., 'k12-metrics-1' or 'custom' for custom track
  track: text("track").notNull(), // 'k12', 'enterprise', or 'custom'
  videoUrl: text("video_url").notNull(), // Stored video file path
  fileName: text("file_name").notNull(), // Original file name
  fileSize: integer("file_size"), // File size in bytes
  mimeType: text("mime_type"), // e.g., 'video/mp4'
  uploadedBy: integer("uploaded_by"), // User ID who uploaded
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

export const insertLessonVideoSchema = createInsertSchema(lessonVideos).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export type LessonVideo = typeof lessonVideos.$inferSelect;
export type InsertLessonVideo = z.infer<typeof insertLessonVideoSchema>;

// Token Usage tracking for organizations
export const tokenUsage = pgTable("token_usage", {
  id: serial("id").primaryKey(),
  organizationId: integer("organization_id").notNull(),
  userId: integer("user_id"), // Optional - can track per user if needed
  model: text("model").notNull(), // e.g., "gpt-4o", "gpt-4o-mini"
  promptTokens: integer("prompt_tokens").notNull().default(0),
  completionTokens: integer("completion_tokens").notNull().default(0),
  totalTokens: integer("total_tokens").notNull().default(0),
  feature: text("feature").notNull(), // e.g., "roleplay", "persona_generation", "blueprint_extraction"
  createdAt: timestamp("created_at").defaultNow(),
});

export const insertTokenUsageSchema = createInsertSchema(tokenUsage).omit({
  id: true,
  createdAt: true,
});

export type TokenUsage = typeof tokenUsage.$inferSelect;
export type InsertTokenUsage = z.infer<typeof insertTokenUsageSchema>;

// API Types
export type ChatMessage = { role: "user" | "assistant" | "system"; content: string };

export type ChatRequest = {
  message: string;
};

export type DiscoveryProgress = {
  matched: number;
  required: number;
  total: number;
  canFinish: boolean;
  matchedQuestions: string[];
};

export type ChatResponse = {
  roleplay: Roleplay;
  message: ChatMessage;
  discoveryProgress?: DiscoveryProgress;
  finishBlocked?: boolean;
  finishBlockedReason?: string;
};
