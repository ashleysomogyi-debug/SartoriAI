# B2B EdTech MEDDIC Sales Trainer - Design Guidelines

## Design Approach: Sana Labs-Inspired Minimalism
Drawing from Sana Labs' premium AI-first aesthetic - clean, spacious layouts with generous whitespace, soft gradients, and professional yet approachable interfaces. Modern B2B SaaS with enterprise polish and human warmth.

## Core Design Elements

### Typography
- **Primary Font**: Inter (400, 500, 600 weights) via Google Fonts
- **Headings**:
  - H1: text-5xl font-semibold tracking-tight (Hero, major pages)
  - H2: text-3xl font-semibold (Page sections)
  - H3: text-xl font-medium (Card headers, subsections)
- **Body**: text-base font-normal leading-relaxed (16px, generous line-height)
- **Labels**: text-sm font-medium (Form labels, badges)
- **Caption**: text-xs font-normal (Metadata, timestamps)

### Layout System
- **Spacing Units**: Tailwind 4, 6, 8, 12, 16, 24 - emphasize 12, 16, 24 for generous breathing room
- **Container**: max-w-7xl mx-auto with px-8 for edge padding
- **Sidebar**: 320px fixed width for comfortable reading
- **Vertical Rhythm**: py-16 to py-24 for section spacing
- **Card Spacing**: p-8 standard, p-12 for hero cards

### Component Library

**Navigation**
- Floating top bar (not full-width border): Rounded container with soft shadow, glassmorphic backdrop blur
- Sidebar: Clean white surface, minimal borders, generous padding (p-6), active states with soft indigo background fill
- Session list: Spacious items (py-4), subtle hover states, clear visual hierarchy

**Dashboard Cards**
- Soft shadows (shadow-lg with blur-xl opacity-5)
- Large border radius (rounded-2xl)
- White backgrounds with subtle gradient overlays where appropriate
- Headers with ample padding (pb-6 mb-6) and hairline dividers (border-gray-100)
- Content areas with minimum p-8 padding

**Chat Interface**
- Clean full-height layout with fixed input bar
- Message bubbles: Generous padding (p-6), large radius (rounded-3xl), max-width-3xl
- User messages: Soft indigo gradient backgrounds (from-indigo-50 to-blue-50)
- AI messages: Pure white with subtle shadow
- Avatars: w-10 h-10 with soft shadows
- Input area: Elevated white bar with shadow-xl, textarea with large padding (p-4), auto-expanding height

**MEDDIC Scorecard**
- 3-column grid (lg:grid-cols-3 gap-6) with spacious cards
- Large metric display (text-4xl font-semibold)
- Soft progress indicators: h-3 rounded-full with gradient fills (indigo to blue)
- Status indicators: Rounded badges (px-3 py-1 text-sm) with soft color treatments
- Expandable cards showing detailed feedback with generous padding (p-8)

**Progress Indicators**
- Soft gradient fills for progress bars (from-indigo-400 to-blue-500)
- Circular progress with stroke-width-[6] for visibility
- Smooth animations on value changes

**Data Visualization**
- Use Recharts with custom soft color palette
- Bar charts with rounded tops, generous spacing between bars
- Line charts with smooth curves, gradient area fills
- Soft grid lines (stroke-gray-100)

## Page Layouts

**Landing Page**
- **Hero Section** (h-[700px]): Full-width hero image showing polished dashboard interface. Center-aligned content with H1 (text-6xl), generous subheading spacing (mt-6 mb-8), primary CTA with soft shadow, secondary text-only CTA below (mt-4)
- **Feature Grid**: 3 columns (gap-8), each card p-10 with icon (w-12 h-12), heading, and paragraph. Soft white backgrounds with hover lift
- **How It Works**: 4-step horizontal timeline with large numbered circles (w-16 h-16), connecting lines, descriptions below. Spacious vertical padding (py-24)
- **Social Proof**: Customer logo grid (6 columns, gap-12), grayscale logos with opacity-60, contained in soft-bordered section
- **Demo CTA Section**: 2-column layout (form left, benefits list right), gradient background (from-indigo-50 to-blue-50), rounded-3xl container with p-12

**Dashboard Page**
- **Top Metrics**: 4 stat cards (grid-cols-4 gap-6) with large numbers (text-5xl), labels above, trend indicators below. Each card p-8 with gradient accent border-top
- **Main Grid**: 2-column (2fr 1fr gap-8)
  - Left: Sessions table with spacious rows (py-6), alternating subtle backgrounds, sortable headers
  - Right: MEDDIC overview card with centered donut chart, legend below
- **Analytics Row**: 2 side-by-side chart cards (grid-cols-2 gap-8) showing trends. Each chart card p-8 with titles and date range selectors

**Chat/Training Page**
- **Layout**: Sidebar (320px) + main chat (flex-1) with gap-6
- **Header**: Floating white bar with session title (text-2xl), overall score badge (large, gradient background), subtle shadow
- **Messages**: Generous vertical spacing (space-y-6), timestamps positioned subtly below bubbles
- **System Prompts**: Soft indigo background (bg-indigo-50) with icon, differentiated from regular messages
- **Input Bar**: Fixed bottom, elevated (shadow-2xl), rounded-2xl, p-6, contains expanding textarea and send button with icon

**MEDDIC Scorecard Page**
- **Page Header**: Centered overall score display (text-7xl font-bold) with completion ring, subtitle below (text-xl)
- **Metric Cards**: 3-column responsive grid (gap-8), each card p-10 with:
  - Metric name header
  - Large score number with gradient text
  - Progress bar with percentage
  - Expandable section (accordion pattern) showing definition, notes area, AI feedback with soft background, improvement tips
- **Action Bar**: Fixed bottom bar with Save, Export, New Session buttons, generous padding (p-6), backdrop blur

## Images

**Hero Image**: 
- High-quality screenshot of the complete dashboard interface with chat panel, MEDDIC scorecard, and analytics visible
- Soft gradient overlay (from-indigo-900/10 via-transparent to-transparent) for text readability
- Background treatment: bg-cover bg-center with subtle parallax effect
- Buttons on hero: Backdrop blur background (backdrop-blur-md bg-white/20 border border-white/30) for premium glassmorphic effect

**Feature Section Images**: 
- Refined UI screenshots or illustrations showing specific features (chat interaction, scorecard detail, analytics dashboard)
- Positioned within feature cards or as background elements with soft masks

**Icons**: 
- Heroicons via CDN exclusively for UI elements
- Custom MEDDIC component icons (32x32) with soft indigo gradient fills

## Visual Treatments

- **Shadows**: Soft, large blur radius (shadow-xl shadow-indigo-100/50) for elevation
- **Gradients**: Subtle background gradients (from-gray-50 to-white), accent gradients for CTAs (from-indigo-600 to-blue-600)
- **Borders**: Minimal use, hairline when needed (border-gray-100), prefer shadows for separation
- **Hover States**: Subtle lift (hover:-translate-y-1) with shadow increase, no color changes on primary surfaces
- **Focus States**: Soft indigo ring (ring-2 ring-indigo-400 ring-offset-2)
- **Transitions**: Smooth 200ms ease-in-out for all interactive elements