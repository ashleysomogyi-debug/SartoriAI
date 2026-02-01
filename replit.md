# SartoriAI - Sales Training Platform

## Overview
SartoriAI is an AI-powered sales training application designed to enhance sales professionals' qualification skills through realistic roleplay scenarios. It supports both K-12 (using MEDDIC) and Enterprise (using MEDDPIC) sales qualification frameworks. Users interact with AI personas representing decision-makers, receiving real-time feedback on their progress in uncovering key qualification criteria. The platform aims to provide a dynamic learning environment that simulates real-world sales challenges, incorporating current market stressors relevant to each track.

## User Preferences
Preferred communication style: Simple, everyday language.

## System Architecture

### Core Design
SartoriAI is built with a React 18 frontend (TypeScript, Wouter, TanStack React Query, shadcn/ui, Tailwind CSS, Framer Motion) and an Express.js backend (TypeScript, Zod for validation). It utilizes a shared `src/shared` directory for common models, schemas, and API routes. Data is stored in PostgreSQL using Drizzle ORM.

### AI and Roleplay Engine
The application integrates with the OpenAI API for generating dynamic, skeptical AI persona responses. The AI system tracks user progress against MEDDIC/MEDDPIC criteria. A comprehensive curriculum, defined in `shared/curriculum.json`, outlines 6 lessons for the K-12 track (MEDDIC) and 7 for the Enterprise track (MEDDPIC, including "Paper Process"). Each lesson includes theory, discovery questions, and a final exam scenario. Personas incorporate `stressors_2026` to simulate timely market pressures within roleplay conversations.

### Multi-Tenancy and Security
The platform supports multi-tenancy with a Partner Admin Dashboard for managing client organizations. Organizations can be cloned from a master template, including system prompts and lesson structures.

**Security features include:**
- **Row Level Security (RLS)**: PostgreSQL RLS enforces tenant isolation on all tables.
- **PII Sanitization**: Sensitive data is removed from chat messages, error logs, and other data before storage.
- **Rate Limiting**: Implemented across various API endpoints including organization assignment (5 attempts/hour per IP).
- **Organization Context Middleware**: Ensures requests are correctly scoped to the user's organization.
- **Hybrid Authentication**: Leverages Clerk for both standard email/password and Enterprise SSO (SAML) authentication.
- **Audit Logging**: An immutable audit trail tracks administrative actions for compliance.

**Organization Enrollment Model:**
- **Domain-Restricted Orgs**: If `emailDomain` is set, only users with matching corporate email can join.
- **Public Enrollment Orgs**: If `allowPublicEnrollment=true` (default) and no domain restriction, anyone with the invite link can join. Invite links contain org_id which is non-public (only shared by Partner Admin).
- **Closed Orgs**: If `allowPublicEnrollment=false` and no domain, the org is closed to new signups.
- Users cannot switch organizations once assigned (enforced server-side).

**User Roles Within Organizations:**
- **Learner Role**: Default role for all users. Can only see their own learning data and progress. Can take lessons, engage with AI personas, and complete diagnostics. Cannot upload content or modify platform settings.
- **Admin Role**: Can view organization-wide data and metrics. Sees an "Organization Overview" section on their dashboard with team statistics (total members, sessions, completions, average score).
- Users can have both roles simultaneously (stored in `orgRoles` JSONB array on users table).
- Partner Admins can toggle the Admin role for any user via the Learners tab in Partner Dashboard.
- API endpoints: `GET /api/my-roles` returns current user's roles, `PATCH /api/users/:id/roles` updates user roles (requires Partner Admin or Org Admin permissions).
- Org Admins can access `GET /api/org-analytics` to view organization-wide statistics.

**Demo Data Management:**
- Partner Admins can generate realistic test data via the Demo tab in the Partner Dashboard
- Demo data includes 5 FTSE 500-style organizations with 20-50 learners each and 100+ roleplay sessions
- All demo records are marked with `isDemo=true` flag for easy identification and cleanup
- Demo data generation/clearing is logged in the audit trail
- API endpoints (`/api/demo/*`) are restricted to Partner Admin (master org) users only
- **Reset Environment**: Complete environment reset that deletes ALL organizations, users, and roleplays except the Master org and Admin accounts - ideal for post-presentation cleanup

**Token Usage Tracking:**
- Independent token usage tracking per organization for AI API cost visibility
- Tracks usage across 6 features: roleplay, persona_generation, blueprint_extraction, custom_lesson_extraction, tts, coaching_insights
- Database table `token_usage` stores: organizationId, userId, model, promptTokens, completionTokens, totalTokens, feature, createdAt
- API endpoints (Partner Admin only):
  - `GET /api/organizations/:id/token-usage` - Get raw token usage records for an organization
  - `GET /api/organizations/:id/token-usage/summary` - Get aggregated summary with byFeature and byModel breakdowns
  - `GET /api/token-usage/all` - Get usage summary for all organizations
- Usage tab in Partner Dashboard displays:
  - Total tokens used across all organizations
  - Organizations tracked with active usage
  - Estimated cost (based on GPT-4o rate)
  - Per-organization breakdown with top feature badges
  - Feature-level usage aggregation

**Universal Lesson Factory:**
The platform supports creating custom lessons following a consistent scaffold: Theory → Quiz → Discovery → AI Scenario.

**CustomLesson Structure:**
- `subjectName`: High-level subject area (e.g., "Sales Training")
- `trackName`: Track identifier (e.g., "Enterprise", "K-12", or custom)
- `courseTitle`: Parent course name (e.g., "Enterprise Sales Fundamentals")
- `lessonTitle`: Specific lesson name
- `theory`: Core methodology, principles, and terminology
- `knowledgeCheck`: Array of MCQs with question, 4 options, correct answer
- `discoveryMastery`: Array of high-value discovery questions
- `scenarioContext`: AI roleplay scenario context with buyer persona details
- `videoUrl`: Optional training video URL

**Creation Methods:**
1. **AI-Powered Extraction**: Upload PDF/Word documents via `/api/upload-ip?useCustomFormat=true`
   - Uses `extractCustomLesson()` function with GPT-4o
   - Automatically extracts all CustomLesson fields from document
2. **Manual Lesson Builder**: In-app form in Partner Dashboard Content tab
   - Full control over all lesson fields
   - Support for multiple MCQs and discovery questions
   - API endpoint: `POST /api/organizations/:orgId/custom-lessons`

**Client IP Ingestion System (Legacy):**
- **File Ingestion**: Partner Admins can upload PDF/Word documents via `/api/upload-ip` endpoint using pdf-parse and mammoth libraries
- **AI Extraction**: LLM (GPT-4) extracts structured methodology including:
  - Executive Summary (Theory) - Core sales methodology and terminology
  - 3 Multiple Choice Questions (Knowledge Check) - Tests understanding with explanations
  - 3 High-Value Discovery Questions - With purpose and timing context
  - 3 Buyer Personas - With pain points, motivations, and objections
- **Database Integration**: Extracted JSON stored in `client_blueprints` table linked to organization_id
- **Lesson Deployment**: "Push Lessons" injects blueprint data into:
  - Theory section (Executive Summary)
  - Knowledge Check component (MCQs)
  - Scenario component (Buyer Personas)
  - Discovery questions list
- **Semantic Validation**: Roleplay AI tracks user questions and unlocks "Finish" only when at least 3 questions are semantically similar to the parsed Discovery Questions (using keyword overlap and phrase matching)
- Blueprints can be managed (view, delete, toggle active) per client organization in the Content tab
- Audit logging tracks blueprint creation and deletion events

**AI Persona Generator:**
- Generates 5 high-fidelity buyer personas per track using GPT-4
- Integrates uploaded IP, regional context, and industry vertical
- 5 distinct archetypes: The Skeptic, The Visionary, The Budget-Watchdog, The Time-Pressed Executive, The Risk-Averse Traditionalist
- Each persona includes:
  - Industry-specific pain points and hidden pain
  - Regional business etiquette and communication style
  - Decision-making process and key objections
  - Current 2026 industry challenges
  - Characteristic key phrases
- API endpoint: `POST /api/organizations/:orgId/blueprints/:blueprintId/generate-personas`
- Settings endpoint: `PATCH /api/organizations/:orgId/blueprints/:blueprintId/settings` (update region/vertical)
- Blueprints now include `region` and `vertical` fields for industry context
- Generated personas are saved to the blueprint's `extractedData.buyerPersonas` field
- Audit logging tracks persona generation events

**Custom Content UI Adaptation:**
- Organizations with active blueprints (hasCustomContent=true) see a framework-agnostic UI
- K-12/Enterprise track selectors, MEDDIC/MEDDPIC headings, weekly tips, and skills graphs are hidden
- Lessons page displays custom content in 4 sections:
  - **Theory**: Executive summary with text-to-speech
  - **Knowledge Check**: Interactive MCQs with correct/incorrect feedback
  - **Discovery Questions**: Questions with purpose and timing context
  - **Real-world Scenarios**: Buyer personas with pain points, motivations, and objections
- Users can start AI roleplay sessions with custom buyer personas
- Diagnostic page redirects custom content users to lessons page
- API endpoint `/api/my-blueprint` returns active blueprint for authenticated user's organization

**Lesson Video Feature:**
- Admins can upload video content for each lesson (appears as first card before Theory)
- Video storage: `lesson_videos` table linked to organization_id, lessonId, and track
- Supported formats: MP4, WebM, MOV, AVI, WMV (max 500MB)
- API endpoints:
  - `POST /api/lesson-videos` - Upload video (Admin only)
  - `GET /api/lesson-videos/:lessonId` - Get video metadata
  - `GET /api/lesson-videos/:id/stream` - Stream video with range request support
  - `DELETE /api/lesson-videos/:id` - Delete video (Admin only)
- Security: Organization scoping enforced on all video endpoints
- Learners see video card only if a video exists; Admins see upload UI when no video
- Custom content organizations can upload a single training video using lessonId "custom"
- Audit logging tracks video upload and deletion events

## External Dependencies

### AI Services
- **OpenAI API**: For AI persona responses and image generation (via Replit AI Integrations).

### Hybrid Avatar Bridge (D-ID + ElevenLabs)
The platform features a hybrid avatar system for immersive roleplay experiences:

**Master Organization (ID=1) - D-ID Streaming:**
- Real-time WebRTC video streaming with animated talking avatars
- D-ID Streaming API creates interactive video sessions with < 2s latency
- ElevenLabs voice integration for natural speech synthesis
- WebRTC peer connection for low-latency video delivery
- Session timeout handling with 30-second keepalive pings

**Client Organizations - 2D Avatar Fallback:**
- Static avatar images with ElevenLabs text-to-speech
- Regional voice mapping (UK, US, APAC, EU) with gender-appropriate voices
- Speaking indicator animation during TTS playback

**API Endpoints:**
- `GET /api/streaming/status` - Check D-ID configuration status
- `POST /api/streaming/session` - Create new D-ID streaming session
- `POST /api/streaming/session/:id/start` - Start stream with SDP answer
- `POST /api/streaming/session/:id/ice` - Send ICE candidates
- `POST /api/streaming/session/:id/speak` - Make avatar speak
- `POST /api/streaming/session/:id/close` - Close streaming session
- `POST /api/tts/speak` - Generate ElevenLabs TTS audio

**Components:**
- `server/services/did-streaming-manager.ts` - D-ID + ElevenLabs backend service
- `client/src/components/streaming-avatar.tsx` - React component with WebRTC

### Database
- **PostgreSQL**: Primary data store, accessed via Drizzle ORM.

### Authentication
- **Clerk**: For user authentication, authorization, and SSO capabilities.

### Email
- **Resend**: For sending transactional welcome emails to new learners with login instructions. Configured via Replit connector pattern for secure API key management. Supports customizable email subject and body per organization (via `welcomeEmailSubject` and `welcomeEmailBody` fields). Use `{{organizationName}}` placeholder in subject for dynamic organization name insertion.

### Key Libraries
- `drizzle-orm` / `drizzle-kit`: Database ORM and migration tools.
- `@tanstack/react-query`: Frontend data fetching and caching.
- `framer-motion`: UI animations.
- `wouter`: Lightweight client-side routing.
- `zod`: Schema validation.
- `openai`: OpenAI API client.