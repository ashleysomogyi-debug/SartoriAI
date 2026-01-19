# SartoriAI - Sales Training Platform

## Overview

SartoriAI is an AI-powered sales training application that helps users practice sales qualification frameworks through realistic roleplay scenarios. Users engage in conversations with AI personas representing different decision-makers (K-12 Superintendents, University Provosts, Charter School Principals for K-12 track; VP of L&D, CHRO, Digital Transformation leaders for Enterprise track), while the system tracks their progress in uncovering key qualification criteria.

### Framework Support by Track
- **K-12 Track**: Uses MEDDIC (6 criteria) - Metrics, Economic Buyer, Decision Criteria, Decision Process, Identify Pain, Champion
- **Enterprise Track**: Uses MEDDPIC (7 criteria) - Metrics, Economic Buyer, Decision Criteria, Decision Process, **Paper Process**, Identify Pain, Champion

The **Paper Process** criterion (unique to Enterprise MEDDPIC) covers contract negotiations, legal review timelines, MSA requirements, procurement processes, and security assessments. This reflects the more complex buying cycle typical of B2B enterprise sales.

The application provides real-time feedback on framework criteria completion and helps sales professionals improve their discovery and qualification skills.

## User Preferences

Preferred communication style: Simple, everyday language.

## System Architecture

### Frontend Architecture
- **Framework**: React 18 with TypeScript
- **Routing**: Wouter for lightweight client-side routing
- **State Management**: TanStack React Query for server state and caching
- **UI Components**: shadcn/ui component library built on Radix UI primitives
- **Styling**: Tailwind CSS with custom design tokens and CSS variables for theming
- **Animations**: Framer Motion for smooth UI transitions
- **Build Tool**: Vite with React plugin

The frontend follows a pages-based structure with reusable components. Custom hooks (`use-roleplays.ts`, `use-toast.ts`) encapsulate data fetching and UI state logic.

### Backend Architecture
- **Framework**: Express.js with TypeScript
- **API Design**: RESTful endpoints defined in `shared/routes.ts` with Zod schemas for validation
- **AI Integration**: OpenAI API (via Replit AI Integrations) for generating persona responses
- **Hot Reloading**: Vite middleware in development mode

The server handles roleplay session management, chat interactions with AI personas, and MEDDIC progress tracking. The AI system prompt instructs the model to respond as a skeptical buyer persona while secretly tracking which MEDDIC criteria the user has successfully uncovered.

### Data Storage
- **ORM**: Drizzle ORM with PostgreSQL dialect
- **Schema Location**: `shared/schema.ts` contains table definitions
- **Main Table**: `roleplays` stores session data including:
  - Persona selection
  - MEDDIC status tracking (JSON field)
  - Chat message history (JSON array)
  - Final feedback and scoring

### Shared Code Architecture
The `shared/` directory contains code used by both frontend and backend:
- `schema.ts`: Database table definitions and Zod insert schemas
- `routes.ts`: API endpoint definitions with request/response schemas
- `models/chat.ts`: Additional conversation/message models for the chat integration
- `curriculum.json`: Comprehensive curriculum with 6 courses for K-12 (MEDDIC) and 7 courses for Enterprise (MEDDPIC with Paper Process), each course containing 6 lessons

### MEDDIC Curriculum Structure
Located in `shared/curriculum.json`, the curriculum contains two complete learning paths:

**K-12 Track (B2C)** - Focused on selling EdTech to school districts:
- Examples use district funding, Title I, FERPA compliance, school boards
- Personas include Superintendents, Curriculum Directors, Tech Directors
- 2026 Stressors: ESSER fiscal cliff, state AI literacy mandates, teacher exodus crisis

**Enterprise Track (B2B)** - Focused on selling learning software to corporations:
- Examples use ROI, CHRO relationships, procurement processes
- Personas include VP of L&D, CHRO, Digital Transformation leaders
- 2026 Stressors: AI productivity mandates, EU AI Act compliance, shadow AI epidemic, workforce AI anxiety

### 2026 Market Stressors
Each persona includes `stressors_2026` data that simulates timely market pressures:

**K-12 Stressors:**
- ESSER Fiscal Cliff Crisis: Federal COVID relief funds expired, districts facing 15%+ budget cuts
- State AI Literacy Mandates: New laws requiring AI integration by Fall 2027
- Teacher Exodus: 25%+ turnover rates, burnout at all-time highs
- AI Security Incidents: Neighboring district data breaches, vendor consolidation mandates
- New FTC AI Rules: Enhanced children's data protection requirements

**Enterprise Stressors:**
- Board AI Productivity Mandates: 15% productivity improvement required through AI
- EU AI Act Enforcement: Compliance deadline August 2026
- Shadow AI Epidemic: 40+ unauthorized AI tools discovered in audits
- L&D Existential Crisis: Departments threatened with outsourcing
- Workforce AI Anxiety: 67% of employees fear job replacement

These stressors are woven into AI persona conversations and displayed in the PersonaDossier card before roleplay sessions.

**K-12 Track** has 6 lessons (one per MEDDIC letter):
1. **M - Metrics**: Quantifying impact with relevant KPIs
2. **E - Economic Buyer**: Identifying budget authority
3. **D - Decision Criteria**: Understanding requirements
4. **D - Decision Process**: Navigating buying cycles
5. **I - Identify Pain**: Uncovering challenges at all levels
6. **C - Champion**: Building internal advocates

**Enterprise Track** has 7 lessons (one per MEDDPIC letter):
1. **M - Metrics**: Quantifying impact with business KPIs
2. **E - Economic Buyer**: Identifying budget authority
3. **D - Decision Criteria**: Understanding requirements
4. **D - Decision Process**: Navigating buying cycles
5. **P - Paper Process**: Contract terms, legal review, procurement timeline
6. **I - Identify Pain**: Uncovering challenges at all levels
7. **C - Champion**: Building internal advocates

Each lesson contains:
- ~300-word Theory section with market-specific examples
- 3 Discovery Questions for reps to practice
- Final Exam scenario for assessment

### Build System
- Development: `tsx` for TypeScript execution with Vite dev server
- Production: Custom build script using esbuild for server bundling and Vite for client
- Database migrations: Drizzle Kit with `db:push` command

## External Dependencies

### AI Services
- **OpenAI API**: Used through Replit AI Integrations for generating roleplay responses and image generation
- Environment variables: `AI_INTEGRATIONS_OPENAI_API_KEY`, `AI_INTEGRATIONS_OPENAI_BASE_URL`

### Database
- **PostgreSQL**: Primary database via `DATABASE_URL` environment variable
- **Connection**: Uses `pg` Pool for connection management

### Replit Integrations
Pre-built integration modules in `server/replit_integrations/`:
- `batch/`: Utilities for batch processing with rate limiting and retries
- `chat/`: Ready-made chat conversation routes and storage
- `image/`: Image generation endpoints using `gpt-image-1` model

### Key NPM Packages
- `drizzle-orm` / `drizzle-kit`: Database ORM and migrations
- `@tanstack/react-query`: Data fetching and caching
- `framer-motion`: Animation library
- `wouter`: Lightweight routing
- `zod`: Schema validation
- `openai`: AI API client

## Partner Admin Dashboard

### Multi-Tenant Organization Management
Located at `/partner/dashboard`, the Partner Admin dashboard allows primary client administrators to manage client organizations:

**Features:**
- **Create New Client**: Add new client organizations with name and optional logo URL
- **Clone From Master**: Automatically copy system prompts and lesson structures from the Master Organization
- **Invite Links**: Auto-generated unique invite codes for each client (format: `INV-{timestamp}-{random}`)
- **Client Management**: View, copy invite links, and delete client organizations

**Database Schema - Organizations Table:**
- `id`: Primary key
- `name`: Organization name (required)
- `logoUrl`: Optional logo URL
- `isMaster`: Boolean flag for master organization
- `inviteCode`: Unique invite code for onboarding
- `systemPrompts`: JSON object with k12/enterprise system prompts
- `lessonStructures`: JSON object with k12/enterprise lesson data
- `createdAt`: Timestamp

**API Endpoints:**
- `GET /api/organizations` - List all organizations
- `GET /api/organizations/master` - Get master organization
- `GET /api/organizations/:id` - Get single organization
- `POST /api/organizations` - Create new organization (with Zod validation)
- `PATCH /api/organizations/:id` - Update organization
- `DELETE /api/organizations/:id` - Delete organization (cannot delete master)

**Clone From Master Logic:**
When creating a new client with `cloneFromMaster: true`, the API performs a deep copy of the master organization's `systemPrompts` and `lessonStructures` to ensure the new client has independent copies that can be customized later.

## Enterprise Security Infrastructure

### Row Level Security (RLS)
PostgreSQL Row Level Security is enabled on all tables to enforce tenant isolation:
- **organizations**: Policies allow access when org matches or is master
- **roleplays**: Policies check organization_id against app.current_organization_id session variable
- **users, review_question_attempts**: Permissive policies (no org_id column - requires future migration)

**Note**: Full tenant isolation requires authenticated organization context. Current implementation supports gradual rollout via `x-organization-id` header.

### PII Sanitization
Located in `server/utils/pii-sanitizer.ts`:
- **Chat Messages**: User messages and AI responses sanitized before database storage
- **Error Logs**: Sensitive data removed from AI error logs
- **Patterns Covered**: Email, phone, SSN, credit cards, IP addresses, IBAN, ZIP codes, dates, common names

### Rate Limiting
Located in `server/middleware/rate-limiter.ts`:
- **Global**: 100 requests per 15 minutes on all /api routes
- **Chat**: 20 requests per minute on chat and file upload endpoints
- **Auth**: 10 requests per 15 minutes on user creation
- **Organizations**: 30 requests per minute on organization endpoints

### Organization Context Middleware
Located in `server/middleware/org-context.ts`:
- Sets `req.organizationId` from `x-organization-id` request header
- Executes `SET app.current_organization_id` on database connection for RLS
- Provides `requireOrganization` middleware for protected routes
- New roleplays automatically assigned organization_id from request context

### Clerk Authentication Integration
Located in `server/middleware/clerk-auth.ts` and `client/src/components/auth/clerk-provider.tsx`:
- **ClerkProvider**: Wraps the React app with Clerk authentication context
- **OrganizationSync**: Automatically syncs users to organizations based on email domain
- **clerkAuthMiddleware**: Express middleware for verifying Clerk tokens
- **optionalAuth / requireAuthentication**: Middleware for protected routes

**Email Domain Mapping**:
- Organizations can have an `emailDomain` field (e.g., "company.com")
- When users sign in, their email domain is matched to an organization
- Matched users are automatically assigned to that organization's tenant

**Environment Variables Required**:
- `CLERK_SECRET_KEY`: Backend secret key from Clerk Dashboard
- `VITE_CLERK_PUBLISHABLE_KEY`: Frontend publishable key from Clerk Dashboard

### SAML SSO Configuration
For enterprise clients requiring corporate login portals:

**Supported Identity Providers**:
- Microsoft Entra ID (Azure AD)
- Google Workspace
- Okta Workforce
- Custom SAML providers

**Setup Steps for Each Client**:
1. Navigate to Clerk Dashboard → SSO Connections → Add Connection
2. Select "For specific domains or organizations"
3. Choose the Identity Provider
4. Enter the client's email domain (e.g., "acme.com")
5. Exchange metadata URLs with the client's IT team:
   - Provide Clerk's **ACS URL** and **Entity ID** to the client
   - Receive the client's **IdP Metadata URL** or manual SAML details
6. Configure attribute mapping (email, firstName, lastName)
7. Enable the connection and test with a test user

**Per-Organization SSO**:
Each client organization can have its own SAML connection configured in Clerk.
When users authenticate via SSO, they are automatically assigned to the correct tenant based on:
1. Their email domain (matched against `organizations.emailDomain`)
2. Their Clerk Organization ID (matched against `organizations.clerkOrgId`)

**Database Fields for SSO**:
- `organizations.emailDomain`: Email domain for automatic user assignment
- `organizations.clerkOrgId`: Clerk Organization ID for SSO-based assignment

### Audit Logging
Located in `server/utils/audit-logger.ts`:
- **Immutable Audit Trail**: All administrative actions logged for FTSE 500/SOC2 compliance
- **Table Schema**: `audit_logs` with timestamp, userId, userName, userEmail, organizationId, action, resourceType, resourceId, details (JSON), ipAddress, userAgent

**Actions Logged**:
- `organization_created` - New client organization created
- `organization_updated` - Organization settings modified (also logs system_prompt_updated, lesson_structure_updated)
- `organization_deleted` - Organization removed
- `user_created` - New user account created
- `user_updated` - User profile modified

**API Endpoint**:
- `GET /api/audit-logs` - Requires authentication, tenant-scoped
  - Query params: `organizationId`, `limit`, `offset`, `startDate`, `endDate`
  - Master organization users can query cross-tenant logs
  - Returns paginated results with total count

**Partner Dashboard Integration**:
Audit logs displayed in Partner Admin Dashboard with filterable table showing timestamp, action, resource, user, and IP address for compliance review.