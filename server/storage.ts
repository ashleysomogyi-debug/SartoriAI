import { db } from "./db";
import { roleplays, users, reviewQuestionAttempts, organizations, resources, type Roleplay, type InsertRoleplay, type User, type InsertUser, type ReviewQuestionAttempt, type InsertReviewQuestionAttempt, type ReviewProgress, type Organization, type InsertOrganization, type Resource, type InsertResource, type ResourceType, type ResourceCategory } from "@shared/schema";
import { eq, desc, sql, and, ilike, or } from "drizzle-orm";

export interface IStorage {
  createRoleplay(roleplay: InsertRoleplay): Promise<Roleplay>;
  getRoleplays(): Promise<Roleplay[]>;
  getRoleplay(id: number): Promise<Roleplay | undefined>;
  updateRoleplay(id: number, updates: Partial<Roleplay>): Promise<Roleplay>;
  
  // User methods
  createUser(user: any): Promise<User>;
  getUsers(): Promise<User[]>;
  getUser(id: number): Promise<User | undefined>;
  updateUser(id: number, updates: Partial<User>): Promise<User>;
  
  // Review question attempt methods
  logReviewAttempt(attempt: InsertReviewQuestionAttempt): Promise<ReviewQuestionAttempt>;
  getReviewProgress(): Promise<ReviewProgress>;
  getAttemptCount(lessonId: string, questionIndex: number): Promise<number>;
  
  // Organization methods
  createOrganization(org: InsertOrganization): Promise<Organization>;
  getOrganizations(): Promise<Organization[]>;
  getOrganization(id: number): Promise<Organization | undefined>;
  getMasterOrganization(): Promise<Organization | undefined>;
  updateOrganization(id: number, updates: Partial<Organization>): Promise<Organization>;
  deleteOrganization(id: number): Promise<void>;
  
  // Resource Library methods
  createResource(resource: InsertResource): Promise<Resource>;
  getResources(filters?: { type?: ResourceType; category?: ResourceCategory; search?: string; featured?: boolean }): Promise<Resource[]>;
  getResource(id: number): Promise<Resource | undefined>;
  updateResource(id: number, updates: Partial<Resource>): Promise<Resource>;
  deleteResource(id: number): Promise<void>;
  incrementResourceViewCount(id: number): Promise<void>;
}

export class DatabaseStorage implements IStorage {
  async createRoleplay(insertRoleplay: any): Promise<Roleplay> {
    const [roleplay] = await db.insert(roleplays).values(insertRoleplay).returning();
    return roleplay;
  }

  async getRoleplays(): Promise<Roleplay[]> {
    return await db.select().from(roleplays).orderBy(desc(roleplays.createdAt));
  }

  async getRoleplay(id: number): Promise<Roleplay | undefined> {
    const [roleplay] = await db.select().from(roleplays).where(eq(roleplays.id, id));
    return roleplay;
  }

  async updateRoleplay(id: number, updates: Partial<Roleplay>): Promise<Roleplay> {
    const [updated] = await db.update(roleplays)
      .set(updates)
      .where(eq(roleplays.id, id))
      .returning();
    return updated;
  }

  // User methods
  async createUser(insertUser: any): Promise<User> {
    const [user] = await db.insert(users).values({
      ...insertUser,
      diagnosticCompleted: true,
      diagnosticScore: insertUser.diagnosticScore || 0,
      diagnosticCategoryScores: insertUser.diagnosticCategoryScores || null,
    }).returning();
    return user;
  }

  async getUsers(): Promise<User[]> {
    return await db.select().from(users).orderBy(desc(users.createdAt));
  }

  async getUser(id: number): Promise<User | undefined> {
    const [user] = await db.select().from(users).where(eq(users.id, id));
    return user;
  }

  async updateUser(id: number, updates: Partial<User>): Promise<User> {
    const [updated] = await db.update(users)
      .set(updates)
      .where(eq(users.id, id))
      .returning();
    return updated;
  }

  // Review question attempt methods
  async logReviewAttempt(attempt: InsertReviewQuestionAttempt): Promise<ReviewQuestionAttempt> {
    const [logged] = await db.insert(reviewQuestionAttempts).values(attempt).returning();
    return logged;
  }

  async getAttemptCount(lessonId: string, questionIndex: number): Promise<number> {
    const result = await db.select({ count: sql<number>`count(*)` })
      .from(reviewQuestionAttempts)
      .where(and(
        eq(reviewQuestionAttempts.lessonId, lessonId),
        eq(reviewQuestionAttempts.questionIndex, questionIndex)
      ));
    return Number(result[0]?.count || 0);
  }

  async getReviewProgress(): Promise<ReviewProgress> {
    const letterMapping: Record<string, keyof ReviewProgress> = {
      'M': 'metrics',
      'E': 'economic_buyer',
      'D1': 'decision_criteria',
      'D2': 'decision_process',
      'P': 'paper_process',
      'I': 'identify_pain',
      'C': 'champion'
    };

    const defaultProgress: ReviewProgress = {
      metrics: { correct: 0, total: 0 },
      economic_buyer: { correct: 0, total: 0 },
      decision_criteria: { correct: 0, total: 0 },
      decision_process: { correct: 0, total: 0 },
      paper_process: { correct: 0, total: 0 },
      identify_pain: { correct: 0, total: 0 },
      champion: { correct: 0, total: 0 },
    };

    const allAttempts = await db.select().from(reviewQuestionAttempts);
    
    for (const attempt of allAttempts) {
      const key = letterMapping[attempt.meddicLetter];
      if (key && defaultProgress[key]) {
        defaultProgress[key]!.total += 1;
        if (attempt.wasCorrect) {
          defaultProgress[key]!.correct += 1;
        }
      }
    }

    return defaultProgress;
  }

  // Organization methods
  async createOrganization(insertOrg: InsertOrganization): Promise<Organization> {
    const [org] = await db.insert(organizations).values(insertOrg).returning();
    return org;
  }

  async getOrganizations(): Promise<Organization[]> {
    return await db.select().from(organizations).orderBy(desc(organizations.createdAt));
  }

  async getOrganization(id: number): Promise<Organization | undefined> {
    const [org] = await db.select().from(organizations).where(eq(organizations.id, id));
    return org;
  }

  async getMasterOrganization(): Promise<Organization | undefined> {
    const [org] = await db.select().from(organizations).where(eq(organizations.isMaster, true));
    return org;
  }

  async updateOrganization(id: number, updates: Partial<Organization>): Promise<Organization> {
    const [updated] = await db.update(organizations)
      .set(updates)
      .where(eq(organizations.id, id))
      .returning();
    return updated;
  }

  async deleteOrganization(id: number): Promise<void> {
    await db.delete(organizations).where(eq(organizations.id, id));
  }
  
  // Resource Library methods
  async createResource(resource: InsertResource): Promise<Resource> {
    const [created] = await db.insert(resources).values([resource as any]).returning();
    return created;
  }
  
  async getResources(filters?: { type?: ResourceType; category?: ResourceCategory; search?: string; featured?: boolean }): Promise<Resource[]> {
    let query = db.select().from(resources).where(eq(resources.isPublished, true));
    
    const conditions: any[] = [eq(resources.isPublished, true)];
    
    if (filters?.type) {
      conditions.push(eq(resources.type, filters.type));
    }
    if (filters?.category) {
      conditions.push(eq(resources.category, filters.category));
    }
    if (filters?.featured) {
      conditions.push(eq(resources.isFeatured, true));
    }
    if (filters?.search) {
      conditions.push(
        or(
          ilike(resources.title, `%${filters.search}%`),
          ilike(resources.description, `%${filters.search}%`)
        )
      );
    }
    
    return await db.select().from(resources)
      .where(and(...conditions))
      .orderBy(desc(resources.isFeatured), desc(resources.createdAt));
  }
  
  async getResource(id: number): Promise<Resource | undefined> {
    const [resource] = await db.select().from(resources).where(eq(resources.id, id));
    return resource;
  }
  
  async updateResource(id: number, updates: Partial<Resource>): Promise<Resource> {
    const [updated] = await db.update(resources)
      .set({ ...updates, updatedAt: new Date() })
      .where(eq(resources.id, id))
      .returning();
    return updated;
  }
  
  async deleteResource(id: number): Promise<void> {
    await db.delete(resources).where(eq(resources.id, id));
  }
  
  async incrementResourceViewCount(id: number): Promise<void> {
    await db.update(resources)
      .set({ viewCount: sql`${resources.viewCount} + 1` })
      .where(eq(resources.id, id));
  }
}

export const storage = new DatabaseStorage();
