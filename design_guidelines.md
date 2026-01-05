# B2B EdTech MEDDIC Sales Trainer - Design Guidelines

## Design Approach: Material Design System
Leveraging Material Design for its robust component library, clear visual hierarchy, and professional SaaS aesthetic. Drawing inspiration from Linear, Notion, and modern B2B dashboards for the execution.

## Core Design Elements

### Typography
- **Primary Font**: Inter via Google Fonts
- **Headings**: 
  - H1: text-4xl font-semibold (Dashboard titles)
  - H2: text-2xl font-semibold (Section headers)
  - H3: text-xl font-medium (Card titles)
- **Body**: text-base font-normal (Chat messages, descriptions)
- **Labels**: text-sm font-medium (Form labels, metrics)
- **Caption**: text-xs font-normal (Timestamps, metadata)

### Layout System
- **Spacing Units**: Tailwind 2, 4, 6, 8, 12, 16 for consistency
- **Container**: max-w-7xl mx-auto for main content areas
- **Sidebar**: Fixed 280px width (w-[280px])
- **Content Grid**: 12-column grid for dashboard layouts
- **Card Padding**: p-6 for standard cards, p-8 for hero cards

### Component Library

**Navigation**
- Top bar: Fixed header with logo, search, user avatar (h-16, border-b)
- Left sidebar: Persistent navigation with icons + labels, active state with subtle background fill
- Session list in sidebar: Compact items with timestamp, truncated title

**Dashboard Cards**
- Elevated cards with subtle shadow (shadow-sm)
- Rounded corners (rounded-lg)
- Header with title + action button
- Divider between header and content (border-b)
- Chart/metric areas with generous padding

**Chat Interface**
- Full-height container with fixed input at bottom
- Message bubbles: User messages aligned right, AI/system aligned left
- Bubble styling: rounded-2xl, max-width prose, padding p-4
- Avatar circles (w-8 h-8) for AI messages
- Timestamp below each message (text-xs)
- Input area: Fixed bottom bar with textarea, send button, height-auto expansion

**MEDDIC Scorecard**
- 6 metric cards in 2-column grid (md:grid-cols-2 lg:grid-cols-3)
- Each card shows: Metric name, score (large number), progress bar, status indicator
- Progress bars: h-2 rounded-full with fill based on score
- Status dots: Green (complete), amber (in-progress), gray (not-started)

**Progress Indicators**
- Linear progress bars for completion metrics
- Circular progress for overall scores
- Badge-style indicators for session status

**Data Visualization**
- Bar charts for session performance comparison
- Line charts for progress over time
- Donut charts for MEDDIC component breakdown
- Use chart library like Recharts or Chart.js

## Page Layouts

**Landing/Hero Page**
- Full-width hero section (h-[600px]) with professional product screenshot image showing the dashboard in action
- Centered content: H1 headline, subheading, primary CTA, secondary CTA
- 3-column feature grid below hero: Icon, title, description for each MEDDIC component
- How It Works section: 4-step process with numbered cards
- Social proof section: Customer logos in 6-column grid
- Final CTA section with demo booking form (2-column: form + benefits list)

**Dashboard Page**
- Top metrics row: 4 stat cards showing total sessions, avg score, completion rate, active sessions (grid-cols-4)
- Main content: 2-column layout (8/4 split)
  - Left: Recent sessions table with sortable columns
  - Right: MEDDIC score overview card with donut chart
- Bottom row: 2 charts side-by-side showing progress trends

**Chat/Training Page**
- 2-column layout: Sidebar (session history) + main chat area
- Chat header: Session title, score badge, menu button
- Message thread: Scrollable area with auto-scroll to bottom
- System prompts differentiated with icon and subtle background
- Fixed input bar: Textarea that expands, attachment button, send button with icon

**MEDDIC Scorecard Page**
- Page header with overall score (large display) and completion percentage
- 6 detailed metric cards in responsive grid
- Each card expands to show: Definition, user's notes, AI feedback, improvement tips
- Action buttons: Save progress, Export report, Start new session

## Images

**Hero Image**: 
- Professional dashboard screenshot showcasing the complete interface with chat, scorecard, and metrics visible
- Subtle gradient overlay to ensure text readability
- Positioned as background with object-cover
- Buttons on hero: Backdrop blur (backdrop-blur-sm bg-white/10 for glass effect)

**Feature Icons**: 
- Use Heroicons via CDN for all UI icons
- MEDDIC component icons in feature cards (24x24)

## Animations
- Card hover: Subtle lift (translate-y-1) with shadow increase
- Button interactions: Scale on press (active:scale-95)
- Progress bars: Smooth fill animations on load
- Page transitions: Fade in content (100ms delay)