import type { Request, Response, NextFunction } from "express";
import { db } from "../db";
import { sql } from "drizzle-orm";

declare global {
  namespace Express {
    interface Request {
      organizationId?: number | null;
    }
  }
}

export async function setOrganizationContext(
  req: Request,
  _res: Response,
  next: NextFunction
) {
  const orgId = req.headers["x-organization-id"];
  
  if (orgId && typeof orgId === "string") {
    const parsedOrgId = parseInt(orgId, 10);
    if (!isNaN(parsedOrgId)) {
      req.organizationId = parsedOrgId;
      
      try {
        await db.execute(sql`SELECT set_config('app.current_organization_id', ${parsedOrgId.toString()}, true)`);
      } catch (error) {
        console.error("Failed to set organization context:", error);
      }
    }
  }
  // Don't overwrite organizationId if already set by setAuthenticatedOrgContext
  
  next();
}

export function requireOrganization(
  req: Request,
  res: Response,
  next: NextFunction
) {
  if (!req.organizationId) {
    return res.status(403).json({ message: "Organization context required" });
  }
  next();
}
