import { faker } from '@faker-js/faker';
import { db } from '../server/db';
import { organizations, users, roleplays } from '../shared/schema';
import { eq, ne, and } from 'drizzle-orm';
import { fileURLToPath } from 'url';

const FTSE_500_NAMES = [
  'Global Dynamics Corp',
  'Apex Solutions Ltd',
  'Meridian Technologies',
  'Pinnacle Industries',
  'Vanguard Systems',
  'Sterling Partners',
  'Horizon Enterprises',
  'Catalyst Group',
  'Nexus International',
  'Summit Holdings'
];

const BRAND_COLORS = [
  '#1E40AF', '#047857', '#B91C1C', '#7C3AED', '#EA580C',
  '#0891B2', '#4F46E5', '#059669', '#DC2626', '#9333EA'
];

function generateInviteCode(): string {
  return faker.string.alphanumeric(8).toUpperCase();
}

function generateSlug(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
}

function randomTrack(): 'k12' | 'enterprise' {
  return faker.helpers.arrayElement(['k12', 'enterprise']);
}

function randomBaselineLevel(): 'novice' | 'intermediate' | 'advanced' {
  return faker.helpers.arrayElement(['novice', 'intermediate', 'advanced']);
}

function generateMeddicStatus(track: string) {
  const base = {
    metrics: faker.datatype.boolean(),
    economic_buyer: faker.datatype.boolean(),
    decision_criteria: faker.datatype.boolean(),
    decision_process: faker.datatype.boolean(),
    identify_pain: faker.datatype.boolean(),
    champion: faker.datatype.boolean(),
  };
  
  if (track === 'enterprise') {
    return { ...base, paper_process: faker.datatype.boolean() };
  }
  return base;
}

function generateMessages() {
  const messageCount = faker.number.int({ min: 4, max: 12 });
  const messages: Array<{ role: 'user' | 'assistant' | 'system'; content: string }> = [];
  
  messages.push({
    role: 'system',
    content: 'You are a skeptical decision maker being approached by a sales representative.'
  });
  
  for (let i = 0; i < messageCount; i++) {
    const role = i % 2 === 0 ? 'user' : 'assistant';
    messages.push({
      role,
      content: faker.lorem.sentences({ min: 1, max: 3 })
    });
  }
  
  return messages;
}

export async function seedDemoData() {
  console.log('Starting demo data generation...');
  
  const createdOrgs: number[] = [];
  const createdUsers: number[] = [];
  
  for (let i = 0; i < 5; i++) {
    const orgName = FTSE_500_NAMES[i];
    const brandColor = BRAND_COLORS[i];
    
    const [org] = await db.insert(organizations).values({
      name: orgName,
      slug: generateSlug(orgName),
      brandColor,
      inviteCode: generateInviteCode(),
      isDemo: true,
      isMaster: false,
      isTemplate: false,
    }).returning();
    
    createdOrgs.push(org.id);
    console.log(`Created demo organization: ${orgName} (ID: ${org.id})`);
    
    const userCount = faker.number.int({ min: 20, max: 50 });
    
    for (let j = 0; j < userCount; j++) {
      const firstName = faker.person.firstName();
      const lastName = faker.person.lastName();
      const track = randomTrack();
      const diagnosticCompleted = faker.datatype.boolean();
      const diagnosticScore = diagnosticCompleted ? faker.number.int({ min: 40, max: 100 }) : 0;
      
      const [user] = await db.insert(users).values({
        name: `${firstName} ${lastName}`,
        email: faker.internet.email({ firstName, lastName, provider: 'demo.sartori.ai' }),
        organizationId: org.id,
        isDemo: true,
        baselineLevel: randomBaselineLevel(),
        preferredTrack: track,
        diagnosticCompleted,
        diagnosticScore,
        diagnosticCategoryScores: diagnosticCompleted ? {
          metrics: faker.number.int({ min: 0, max: 100 }),
          economic_buyer: faker.number.int({ min: 0, max: 100 }),
          decision_criteria: faker.number.int({ min: 0, max: 100 }),
          decision_process: faker.number.int({ min: 0, max: 100 }),
          identify_pain: faker.number.int({ min: 0, max: 100 }),
          champion: faker.number.int({ min: 0, max: 100 }),
          ...(track === 'enterprise' ? { paper_process: faker.number.int({ min: 0, max: 100 }) } : {}),
        } : null,
      }).returning();
      
      createdUsers.push(user.id);
    }
    
    console.log(`Created ${userCount} demo users for ${orgName}`);
  }
  
  console.log('Generating roleplay sessions...');
  
  const roleplayCount = faker.number.int({ min: 100, max: 150 });
  
  for (let i = 0; i < roleplayCount; i++) {
    const orgId = faker.helpers.arrayElement(createdOrgs);
    const orgUsers = await db.select().from(users).where(eq(users.organizationId, orgId));
    
    if (orgUsers.length === 0) continue;
    
    const user = faker.helpers.arrayElement(orgUsers);
    const track = user.preferredTrack || 'k12';
    const hasScore = faker.datatype.boolean();
    
    const daysAgo = faker.number.int({ min: 0, max: 30 });
    const createdAt = new Date();
    createdAt.setDate(createdAt.getDate() - daysAgo);
    
    await db.insert(roleplays).values({
      title: `${track === 'k12' ? 'K-12' : 'Enterprise'} Roleplay Session`,
      persona: track === 'k12' 
        ? faker.helpers.arrayElement(['K-12 Superintendent', 'School Principal', 'District IT Director'])
        : faker.helpers.arrayElement(['CIO', 'VP of Sales', 'Procurement Manager', 'CFO']),
      track,
      userBaseline: user.baselineLevel || 'intermediate',
      userId: user.id,
      organizationId: orgId,
      isDemo: true,
      meddicStatus: generateMeddicStatus(track),
      messages: generateMessages(),
      feedback: hasScore ? faker.lorem.paragraph() : null,
      score: hasScore ? faker.number.int({ min: 50, max: 100 }) : null,
      totalInputTokens: faker.number.int({ min: 500, max: 5000 }),
      totalOutputTokens: faker.number.int({ min: 200, max: 2000 }),
      estimatedCost: faker.number.float({ min: 0.01, max: 0.50, fractionDigits: 4 }),
    });
  }
  
  console.log(`Created ${roleplayCount} demo roleplay sessions`);
  
  return {
    organizations: createdOrgs.length,
    users: createdUsers.length,
    roleplays: roleplayCount,
  };
}

export async function clearDemoData() {
  console.log('Clearing demo data...');
  
  const deletedRoleplays = await db.delete(roleplays).where(eq(roleplays.isDemo, true)).returning();
  console.log(`Deleted ${deletedRoleplays.length} demo roleplays`);
  
  const deletedUsers = await db.delete(users).where(eq(users.isDemo, true)).returning();
  console.log(`Deleted ${deletedUsers.length} demo users`);
  
  const deletedOrgs = await db.delete(organizations).where(eq(organizations.isDemo, true)).returning();
  console.log(`Deleted ${deletedOrgs.length} demo organizations`);
  
  return {
    organizations: deletedOrgs.length,
    users: deletedUsers.length,
    roleplays: deletedRoleplays.length,
  };
}

export async function resetEnvironment() {
  console.log('Resetting environment (preserving Master org and Admin users)...');
  
  // First, get the master org to preserve it
  const masterOrgs = await db.select().from(organizations).where(eq(organizations.isMaster, true));
  const masterOrgId = masterOrgs[0]?.id;
  
  if (!masterOrgId) {
    throw new Error('No master organization found - cannot reset environment');
  }
  
  // Count preserved users in master org before deletion
  const preservedUsers = await db.select().from(users).where(eq(users.organizationId, masterOrgId));
  console.log(`Preserving ${preservedUsers.length} admin users in master org`);
  
  // Delete ALL roleplays (including any test sessions by admin users)
  const deletedRoleplays = await db.delete(roleplays).returning();
  console.log(`Deleted ${deletedRoleplays.length} roleplays`);
  
  // Delete all users except those in master org (admin accounts)
  const deletedUsers = await db.delete(users)
    .where(ne(users.organizationId, masterOrgId))
    .returning();
  console.log(`Deleted ${deletedUsers.length} users`);
  
  // Delete all organizations except master
  const deletedOrgs = await db.delete(organizations)
    .where(ne(organizations.id, masterOrgId))
    .returning();
  console.log(`Deleted ${deletedOrgs.length} organizations`);
  
  return {
    organizations: deletedOrgs.length,
    users: deletedUsers.length,
    roleplays: deletedRoleplays.length,
    preserved: {
      masterOrgId,
      masterOrgName: masterOrgs[0]?.name,
      adminUsers: preservedUsers.length,
    }
  };
}

// ESM-compatible main module check
const isMainModule = import.meta.url === `file://${process.argv[1]}` || 
                      process.argv[1]?.endsWith('seed-demo.ts');

if (isMainModule) {
  seedDemoData()
    .then((result) => {
      console.log('Demo data generation complete:', result);
      process.exit(0);
    })
    .catch((error) => {
      console.error('Error generating demo data:', error);
      process.exit(1);
    });
}
