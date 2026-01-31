import { db } from "./db";
import { roleplays, users, reviewQuestionAttempts, organizations, tokenUsage, type Roleplay, type InsertRoleplay, type User, type InsertUser, type ReviewQuestionAttempt, type InsertReviewQuestionAttempt, type ReviewProgress, type Organization, type InsertOrganization, type TokenUsage, type InsertTokenUsage } from "@shared/schema";
import { eq, desc, sql, and, gte, lte } from "drizzle-orm";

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
  
  // Token usage methods
  logTokenUsage(usage: InsertTokenUsage): Promise<TokenUsage>;
  getTokenUsageByOrg(orgId: number, startDate?: Date, endDate?: Date): Promise<TokenUsage[]>;
  getTokenUsageSummaryByOrg(orgId: number, startDate?: Date, endDate?: Date): Promise<{ totalTokens: number; promptTokens: number; completionTokens: number; byFeature: Record<string, number>; byModel: Record<string, number> }>;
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

  // Token usage methods
  async logTokenUsage(usage: InsertTokenUsage): Promise<TokenUsage> {
    const [logged] = await db.insert(tokenUsage).values(usage).returning();
    return logged;
  }

  async getTokenUsageByOrg(orgId: number, startDate?: Date, endDate?: Date): Promise<TokenUsage[]> {
    let query = db.select().from(tokenUsage).where(eq(tokenUsage.organizationId, orgId));
    
    if (startDate && endDate) {
      query = db.select().from(tokenUsage).where(
        and(
          eq(tokenUsage.organizationId, orgId),
          gte(tokenUsage.createdAt, startDate),
          lte(tokenUsage.createdAt, endDate)
        )
      );
    }
    
    return await query.orderBy(desc(tokenUsage.createdAt));
  }

  async getTokenUsageSummaryByOrg(orgId: number, startDate?: Date, endDate?: Date): Promise<{ totalTokens: number; promptTokens: number; completionTokens: number; byFeature: Record<string, number>; byModel: Record<string, number> }> {
    const records = await this.getTokenUsageByOrg(orgId, startDate, endDate);
    
    const summary = {
      totalTokens: 0,
      promptTokens: 0,
      completionTokens: 0,
      byFeature: {} as Record<string, number>,
      byModel: {} as Record<string, number>,
    };
    
    for (const record of records) {
      summary.totalTokens += record.totalTokens;
      summary.promptTokens += record.promptTokens;
      summary.completionTokens += record.completionTokens;
      
      summary.byFeature[record.feature] = (summary.byFeature[record.feature] || 0) + record.totalTokens;
      summary.byModel[record.model] = (summary.byModel[record.model] || 0) + record.totalTokens;
    }
    
    return summary;
  }
}

export const storage = new DatabaseStorage();
