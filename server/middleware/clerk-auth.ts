import { clerkMiddleware, getAuth, requireAuth } from "@clerk/express";
import type { Request, Response, NextFunction } from "express";
import { db } from "../db";
import { organizations } from "@shared/schema";
import { eq, sql } from "drizzle-orm";

declare global {
  namespace Express {
    interface Request {
      clerkUserId?: string | null;
      clerkOrgId?: string | null;
    }
  }
}

export const clerkAuthMiddleware = () => {
  if (!process.env.CLERK_SECRET_KEY) {
    return (_req: Request, _res: Response, next: NextFunction) => {
      next();
    };
  }
  return clerkMiddleware();
};

export const optionalAuth = (req: Request, res: Response, next: NextFunction) => {
  if (!process.env.CLERK_SECRET_KEY) {
    return next();
  }
  
  try {
    const auth = getAuth(req);
    req.clerkUserId = auth.userId;
    req.clerkOrgId = auth.orgId;
  } catch {
    req.clerkUserId = null;
    req.clerkOrgId = null;
  }
  
  next();
};

export const requireAuthentication = (req: Request, res: Response, next: NextFunction) => {
  if (!process.env.CLERK_SECRET_KEY) {
    return next();
  }
  
  const auth = getAuth(req);
  if (!auth.userId) {
    return res.status(401).json({ message: "Authentication required" });
  }
  
  req.clerkUserId = auth.userId;
  req.clerkOrgId = auth.orgId;
  next();
};

interface DomainMapping {
  domain: string;
  organizationId: number;
}

let domainMappingCache: DomainMapping[] = [];
let lastCacheUpdate = 0;
const CACHE_TTL = 60000;

async function refreshDomainCache() {
  const now = Date.now();
  if (now - lastCacheUpdate < CACHE_TTL && domainMappingCache.length > 0) {
    return;
  }
  
  try {
    const orgs = await db.select().from(organizations);
    domainMappingCache = orgs
      .filter(org => org.emailDomain)
      .map(org => ({
        domain: org.emailDomain!.toLowerCase(),
        organizationId: org.id,
      }));
    lastCacheUpdate = now;
  } catch (error) {
    console.error("Failed to refresh domain mapping cache:", error);
  }
}

export async function getOrganizationByEmailDomain(email: string): Promise<number | null> {
  await refreshDomainCache();
  
  const domain = email.split("@")[1]?.toLowerCase();
  if (!domain) return null;
  
  const mapping = domainMappingCache.find(m => m.domain === domain);
  return mapping?.organizationId || null;
}

export async function setAuthenticatedOrgContext(req: Request, res: Response, next: NextFunction) {
  if (!process.env.CLERK_SECRET_KEY) {
    return next();
  }
  
  try {
    const auth = getAuth(req);
    if (!auth.userId) {
      return next();
    }
    
    req.clerkUserId = auth.userId;
    req.clerkOrgId = auth.orgId;
    
    if (auth.orgId) {
      const [org] = await db.select()
        .from(organizations)
        .where(eq(organizations.clerkOrgId, auth.orgId));
      
      if (org) {
        req.organizationId = org.id;
        await db.execute(sql`SELECT set_config('app.current_organization_id', ${org.id.toString()}, true)`);
      }
    }
  } catch (error) {
    console.error("Error setting authenticated org context:", error);
  }
  
  next();
}
