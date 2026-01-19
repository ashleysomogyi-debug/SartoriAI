CREATE TABLE "audit_logs" (
	"id" serial PRIMARY KEY NOT NULL,
	"timestamp" timestamp DEFAULT now() NOT NULL,
	"user_id" text,
	"user_name" text,
	"user_email" text,
	"organization_id" integer,
	"action" text NOT NULL,
	"resource_type" text NOT NULL,
	"resource_id" text,
	"details" jsonb,
	"ip_address" text,
	"user_agent" text
);
--> statement-breakpoint
CREATE TABLE "lessons" (
	"id" serial PRIMARY KEY NOT NULL,
	"lesson_id" text NOT NULL,
	"organization_id" integer NOT NULL,
	"track" text NOT NULL,
	"letter" text NOT NULL,
	"title" text NOT NULL,
	"theory" text NOT NULL,
	"discovery_questions" jsonb DEFAULT '[]'::jsonb,
	"final_exam" text,
	"course_key" text NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE "organizations" (
	"id" serial PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"slug" text,
	"brand_color" text DEFAULT '#4900E7',
	"logo_url" text,
	"is_master" boolean DEFAULT false NOT NULL,
	"is_template" boolean DEFAULT false NOT NULL,
	"is_demo" boolean DEFAULT false NOT NULL,
	"invite_code" text NOT NULL,
	"email_domain" text,
	"allow_public_enrollment" boolean DEFAULT true NOT NULL,
	"clerk_org_id" text,
	"system_prompts" jsonb,
	"lesson_structures" jsonb,
	"require_2fa" boolean DEFAULT false NOT NULL,
	"session_timeout_minutes" integer DEFAULT 30 NOT NULL,
	"created_at" timestamp DEFAULT now(),
	CONSTRAINT "organizations_invite_code_unique" UNIQUE("invite_code")
);
--> statement-breakpoint
CREATE TABLE "review_question_attempts" (
	"id" serial PRIMARY KEY NOT NULL,
	"lesson_id" text NOT NULL,
	"question_index" integer NOT NULL,
	"meddic_letter" text NOT NULL,
	"was_correct" boolean NOT NULL,
	"attempt_number" integer DEFAULT 1 NOT NULL,
	"responded_at" timestamp DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE "roleplays" (
	"id" serial PRIMARY KEY NOT NULL,
	"title" text DEFAULT 'New Roleplay' NOT NULL,
	"persona" text DEFAULT 'K-12 Superintendent' NOT NULL,
	"meddic_status" jsonb DEFAULT '{"metrics":false,"economic_buyer":false,"decision_criteria":false,"decision_process":false,"identify_pain":false,"champion":false}'::jsonb NOT NULL,
	"messages" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"feedback" text,
	"score" integer,
	"created_at" timestamp DEFAULT now(),
	"track" text DEFAULT 'k12' NOT NULL,
	"user_baseline" text DEFAULT 'intermediate' NOT NULL,
	"user_id" integer,
	"organization_id" integer,
	"is_demo" boolean DEFAULT false NOT NULL,
	"total_input_tokens" integer DEFAULT 0 NOT NULL,
	"total_output_tokens" integer DEFAULT 0 NOT NULL,
	"estimated_cost" real DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" serial PRIMARY KEY NOT NULL,
	"name" text DEFAULT 'Sales Rep' NOT NULL,
	"email" text,
	"organization_id" integer,
	"clerk_user_id" text,
	"is_demo" boolean DEFAULT false NOT NULL,
	"is_guest" boolean DEFAULT false NOT NULL,
	"baseline_level" text DEFAULT 'novice' NOT NULL,
	"preferred_track" text DEFAULT 'k12' NOT NULL,
	"diagnostic_score" integer DEFAULT 0,
	"diagnostic_completed" boolean DEFAULT false NOT NULL,
	"diagnostic_category_scores" jsonb,
	"created_at" timestamp DEFAULT now()
);
