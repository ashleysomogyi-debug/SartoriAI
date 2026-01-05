import { db } from "./db";
import { roleplays, type Roleplay, type InsertRoleplay } from "@shared/schema";
import { eq, desc } from "drizzle-orm";

export interface IStorage {
  createRoleplay(roleplay: InsertRoleplay): Promise<Roleplay>;
  getRoleplays(): Promise<Roleplay[]>;
  getRoleplay(id: number): Promise<Roleplay | undefined>;
  updateRoleplay(id: number, updates: Partial<Roleplay>): Promise<Roleplay>;
}

export class DatabaseStorage implements IStorage {
  async createRoleplay(insertRoleplay: InsertRoleplay): Promise<Roleplay> {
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
}

export const storage = new DatabaseStorage();
