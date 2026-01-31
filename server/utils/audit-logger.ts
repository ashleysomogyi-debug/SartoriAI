import type { Request } from "express";
import { db } from "../db";
import { auditLogs, type InsertAuditLog } from "@shared/schema";
import { desc, eq, and, gte, lte, sql } from "drizzle-orm";

export type AuditAction = 
  | "lesson_created"
  | "lesson_updated"
  | "lesson_deleted"
  | "user_created"
  | "user_updated"
  | "user_deleted"
  | "ai_vibe_updated"
  | "organization_created"
  | "organization_updated"
  | "organization_deleted"
  | "system_prompt_updated"
  | "lesson_structure_updated"
  | "security_settings_updated"
  | "guest_login"
  | "lessons_pushed"
  | "demo_data_generated"
  | "demo_data_cleared"
  | "learner_preview_started"
  | "environment_reset"
  | "user_assigned_to_organization"
  | "blueprint_created"
  | "blueprint_deleted"
  | "custom_lesson_created"
  | "custom_lesson_updated"
  | "learners_bulk_created"
  | "lesson_video_uploaded"
  | "lesson_video_deleted"
  | "personas_generated"
  | "blueprint_settings_updated"
  | "batch_content_processed"
  | "sales_team_account_created"
  | "sales_team_account_deleted";

export type ResourceType = 
  | "lesson"
  | "user"
  | "organization"
  | "system_prompt"
  | "ai_vibe"
  | "security"
  | "system"
  | "roleplay"
  | "blueprint"
  | "lesson_video";

interface AuditLogParams {
  req: Request;
  action: AuditAction;
  resourceType: ResourceType;
  resourceId?: string;
  details?: Record<string, unknown>;
  organizationId?: number;
}

export async function createAuditLog(params: AuditLogParams): Promise<void> {
  const { req, action, resourceType, resourceId, details, organizationId } = params;
  
  const ipAddress = 
    (req.headers["x-forwarded-for"] as string)?.split(",")[0]?.trim() ||
    req.socket?.remoteAddress ||
    "unknown";
  
  const userAgent = req.headers["user-agent"] || "unknown";
  
  const logEntry: InsertAuditLog = {
    userId: (req as any).clerkUserId || null,
    userName: null,
    userEmail: null,
    organizationId: organizationId || (req as any).organizationId || null,
    action,
    resourceType,
    resourceId: resourceId?.toString() || null,
    details: details || null,
    ipAddress,
    userAgent,
  };

  try {
    await db.insert(auditLogs).values(logEntry);
  } catch (error) {
    console.error("Failed to create audit log:", error);
  }
}

export async function getAuditLogs(options: {
  organizationId?: number;
  startDate?: Date;
  endDate?: Date;
  limit?: number;
  offset?: number;
}) {
  const { organizationId, startDate, endDate, limit = 100, offset = 0 } = options;
  
  const conditions = [];
  
  if (organizationId !== undefined) {
    conditions.push(eq(auditLogs.organizationId, organizationId));
  }
  
  if (startDate) {
    conditions.push(gte(auditLogs.timestamp, startDate));
  }
  
  if (endDate) {
    conditions.push(lte(auditLogs.timestamp, endDate));
  }
  
  const query = db.select().from(auditLogs);
  
  if (conditions.length > 0) {
    return await query
      .where(and(...conditions))
      .orderBy(desc(auditLogs.timestamp))
      .limit(limit)
      .offset(offset);
  }
  
  return await query
    .orderBy(desc(auditLogs.timestamp))
    .limit(limit)
    .offset(offset);
}

export async function getAuditLogCount(options: {
  organizationId?: number;
  startDate?: Date;
  endDate?: Date;
}): Promise<number> {
  const { organizationId, startDate, endDate } = options;
  const conditions = [];
  
  if (organizationId !== undefined) {
    conditions.push(eq(auditLogs.organizationId, organizationId));
  }
  
  if (startDate) {
    conditions.push(gte(auditLogs.timestamp, startDate));
  }
  
  if (endDate) {
    conditions.push(lte(auditLogs.timestamp, endDate));
  }
  
  const result = await db.select({ count: sql<number>`count(*)` })
    .from(auditLogs)
    .where(conditions.length > 0 ? and(...conditions) : undefined);
  
  return Number(result[0]?.count || 0);
}
