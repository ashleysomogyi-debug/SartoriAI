import { db } from "./db";
import { roleplays, users, type Roleplay, type InsertRoleplay, type User, type InsertUser } from "@shared/schema";
import { eq, desc } from "drizzle-orm";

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
}

export const storage = new DatabaseStorage();
