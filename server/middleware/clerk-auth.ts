import { clerkMiddleware, getAuth, requireAuth } from "@clerk/express";
import { createClerkClient, verifyToken } from "@clerk/backend";
import type { Request, Response, NextFunction } from "express";
import { db } from "../db";
import { organizations, users, type OrgRole } from "@shared/schema";
import { eq, sql, and } from "drizzle-orm";

// Create a Clerk client for backend operations
const clerkBackend = createClerkClient({
  secretKey: process.env.CLERK_SECRET_KEY,
  publishableKey: process.env.CLERK_PUBLISHABLE_KEY || process.env.VITE_CLERK_PUBLISHABLE_KEY,
});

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
  // Use VITE_CLERK_PUBLISHABLE_KEY if CLERK_PUBLISHABLE_KEY is not set
  const publishableKey = process.env.CLERK_PUBLISHABLE_KEY || process.env.VITE_CLERK_PUBLISHABLE_KEY;
  
  // Log the middleware setup once
  console.log("[ClerkAuth] Setting up middleware with publishableKey:", publishableKey?.slice(0, 15) + "...");
  console.log("[ClerkAuth] Secret key prefix:", process.env.CLERK_SECRET_KEY?.slice(0, 15) + "...");
  
  const middleware = clerkMiddleware({
    publishableKey,
    secretKey: process.env.CLERK_SECRET_KEY,
  });
  
  // Wrap to add debugging
  return async (req: Request, res: Response, next: NextFunction) => {
    // Log incoming cookies for debugging
    const sessionCookie = req.headers.cookie?.split(';').find(c => c.trim().startsWith('__session'));
    const clientUat = req.headers.cookie?.split(';').find(c => c.trim().startsWith('__client_uat'));
    
    // Try to extract the session token value
    const sessionToken = sessionCookie?.split('=')[1]?.trim();
    
    middleware(req, res, async (err?: any) => {
      if (err) {
        console.error("[ClerkAuth] Middleware error:", err);
        return next(err);
      }
      
      // After Clerk middleware, try to get auth
      try {
        const auth = getAuth(req);
        console.log("[ClerkAuth] Post-middleware auth:", { userId: auth.userId, orgId: auth.orgId });
        
        // If no userId from standard middleware, try verifying the session token manually
        if (!auth.userId && sessionToken) {
          try {
            const verified = await verifyToken(sessionToken, {
              secretKey: process.env.CLERK_SECRET_KEY!,
            });
            console.log("[ClerkAuth] Manual token verification success:", { sub: verified?.sub });
            if (verified?.sub) {
              // Store the verified userId on the request
              (req as any).manualClerkUserId = verified.sub;
            }
          } catch (verifyError: any) {
            console.log("[ClerkAuth] Token verification failed:", verifyError?.message || verifyError);
          }
        }
      } catch (e) {
        console.log("[ClerkAuth] Could not get auth after middleware:", e);
      }
      
      next();
    });
  };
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

export const requireAuthentication = async (req: Request, res: Response, next: NextFunction) => {
  if (!process.env.CLERK_SECRET_KEY) {
    return next();
  }
  
  const auth = getAuth(req);
  if (auth.userId) {
    req.clerkUserId = auth.userId;
    req.clerkOrgId = auth.orgId;
    return next();
  }
  
  // Check for manually verified userId (fallback when middleware fails)
  const manualUserId = (req as any).manualClerkUserId;
  if (manualUserId) {
    console.log("[RequireAuth] Using manually verified userId:", manualUserId);
    req.clerkUserId = manualUserId;
    return next();
  }
  
  // Check for guest session token in Authorization header OR cookie
  let guestToken: string | null = null;
  
  const authHeader = req.headers.authorization;
  console.log("[RequireAuth] Authorization header present:", !!authHeader);
  
  if (authHeader?.startsWith('Bearer ')) {
    guestToken = authHeader.substring(7);
  }
  
  // Fall back to cookie (more reliable on mobile browsers)
  if (!guestToken && req.cookies?.guestToken) {
    guestToken = req.cookies.guestToken;
    console.log("[RequireAuth] Found guest token in cookie:", guestToken);
  }
  
  if (guestToken) {
    // Try simple format first: guest_{userId}
    if (guestToken.startsWith('guest_')) {
      const guestIdStr = guestToken.replace('guest_', '');
      const parsedId = parseInt(guestIdStr, 10);
      if (!isNaN(parsedId)) {
        req.clerkUserId = guestToken;
        console.log("[RequireAuth] Simple guest auth successful:", req.clerkUserId);
        return next();
      }
    }
    
    // Try legacy base64 JSON format
    try {
      const decoded = JSON.parse(Buffer.from(guestToken, 'base64').toString('utf-8'));
      console.log("[RequireAuth] Decoded legacy guest token:", { 
        isGuest: decoded.isGuest, 
        hasGuestId: !!decoded.guestId,
        expired: decoded.expiresAt <= Date.now()
      });
      
      if (decoded.isGuest && decoded.expiresAt > Date.now() && decoded.guestId) {
        req.clerkUserId = `guest_${decoded.guestId}`;
        console.log("[RequireAuth] Legacy guest auth successful:", req.clerkUserId);
        return next();
      }
    } catch (e) {
      console.log("[RequireAuth] Guest token decode error:", e);
    }
  }
  
  return res.status(401).json({ message: "Authentication required" });
};

interface DomainMapping {
  domain: string;
  organizationId: number;
}

interface UserOrgMapping {
  userId: string;
  organizationId: number;
  cachedAt: number;
}

let domainMappingCache: DomainMapping[] = [];
let lastCacheUpdate = 0;
const CACHE_TTL = 60000;

// Cache user→organization lookups to reduce Clerk API calls
const userOrgCache = new Map<string, UserOrgMapping>();
const USER_ORG_CACHE_TTL = 300000; // 5 minutes

function getCachedUserOrg(userId: string): number | null {
  const cached = userOrgCache.get(userId);
  if (cached && Date.now() - cached.cachedAt < USER_ORG_CACHE_TTL) {
    return cached.organizationId;
  }
  return null;
}

function setCachedUserOrg(userId: string, organizationId: number): void {
  userOrgCache.set(userId, {
    userId,
    organizationId,
    cachedAt: Date.now(),
  });
}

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
    console.log("[OrgContext] No CLERK_SECRET_KEY, skipping");
    return next();
  }
  
  try {
    const auth = getAuth(req);
    // Also check for manually verified userId from @clerk/backend verifyToken
    const manualUserId = (req as any).manualClerkUserId;
    let userId = auth.userId || manualUserId;
    let guestUserId: number | null = null;
    
    // Check for guest session token in Authorization header or cookie
    if (!userId) {
      let guestToken: string | null = null;
      
      // Check Authorization header first
      const authHeader = req.headers.authorization;
      if (authHeader?.startsWith('Bearer ')) {
        guestToken = authHeader.substring(7);
      }
      
      // Fall back to cookie (more reliable on mobile)
      if (!guestToken) {
        guestToken = req.cookies?.guestToken;
        if (guestToken) {
          console.log("[OrgContext] Found guest token in cookie:", guestToken);
        }
      }
      
      if (guestToken) {
        // Try simple format first: guest_{userId}
        if (guestToken.startsWith('guest_')) {
          const guestIdStr = guestToken.replace('guest_', '');
          const parsedId = parseInt(guestIdStr, 10);
          if (!isNaN(parsedId)) {
            userId = guestToken;
            guestUserId = parsedId;
            console.log("[OrgContext] Simple guest token detected, guestId:", parsedId);
          }
        } else {
          // Try legacy base64 JSON format
          try {
            const decoded = JSON.parse(Buffer.from(guestToken, 'base64').toString('utf-8'));
            
            if (decoded.isGuest && decoded.expiresAt > Date.now() && decoded.guestId) {
              userId = `guest_${decoded.guestId}`;
              guestUserId = decoded.guestId;
              console.log("[OrgContext] Legacy guest token detected, guestId:", decoded.guestId);
            }
          } catch (e) {
            // Invalid token format, continue without guest auth
            console.log("[OrgContext] Could not parse guest token:", guestToken?.substring(0, 20));
          }
        }
      }
    }
    
    console.log("[OrgContext] Auth result:", { userId: auth.userId, manualUserId, orgId: auth.orgId, guestUserId });
    if (!userId) {
      console.log("[OrgContext] No userId, skipping");
      return next();
    }
    
    req.clerkUserId = userId;
    req.clerkOrgId = auth.orgId;
    
    let organizationId: number | null = null;
    
    // Check cache first for performance
    const cachedOrgId = getCachedUserOrg(userId);
    console.log("[OrgContext] Cache lookup:", cachedOrgId);
    if (cachedOrgId) {
      organizationId = cachedOrgId;
    } else {
      // Special handling for guest users - look up by user ID directly
      if (guestUserId) {
        const [guestRecord] = await db.select({ organizationId: users.organizationId })
          .from(users)
          .where(eq(users.id, guestUserId));
        
        if (guestRecord?.organizationId) {
          organizationId = guestRecord.organizationId;
          console.log("[OrgContext] Found by guest user record:", organizationId);
        }
      }
      
      // First try: Clerk org ID mapping (for non-guest users)
      if (!organizationId && auth.orgId) {
        const [org] = await db.select()
          .from(organizations)
          .where(eq(organizations.clerkOrgId, auth.orgId));
        
        if (org) {
          organizationId = org.id;
          console.log("[OrgContext] Found by Clerk orgId:", organizationId);
        }
      }
      
      // Second try: Look up user's organization_id from users table (for invite link signups)
      if (!organizationId && !guestUserId) {
        const [userRecord] = await db.select({ organizationId: users.organizationId })
          .from(users)
          .where(eq(users.clerkUserId, userId));
        
        if (userRecord?.organizationId) {
          organizationId = userRecord.organizationId;
          console.log("[OrgContext] Found by user record:", organizationId);
        }
      }
      
      // Third try: Look up user's email domain from Clerk (for non-guest users)
      if (!organizationId && !guestUserId) {
        try {
          const { clerkClient } = await import("@clerk/express");
          const user = await clerkClient.users.getUser(userId);
          const primaryEmail = user.emailAddresses.find(e => e.id === user.primaryEmailAddressId);
          console.log("[OrgContext] User email lookup:", primaryEmail?.emailAddress);
          
          if (primaryEmail?.emailAddress) {
            const emailDomain = primaryEmail.emailAddress.split("@")[1]?.toLowerCase();
            if (emailDomain) {
              const [domainOrg] = await db.select()
                .from(organizations)
                .where(eq(organizations.emailDomain, emailDomain));
              
              if (domainOrg) {
                organizationId = domainOrg.id;
                console.log("[OrgContext] Found by email domain:", organizationId);
              }
            }
          }
        } catch (emailError) {
          console.error("Error fetching user email for org lookup:", emailError);
        }
      }
      
      // Fourth: Fall back to master organization for authenticated users without org
      if (!organizationId) {
        console.log("[OrgContext] Falling back to master org");
        const [masterOrg] = await db.select()
          .from(organizations)
          .where(eq(organizations.isMaster, true));
        
        if (masterOrg) {
          organizationId = masterOrg.id;
          console.log("[OrgContext] Master org found:", organizationId);
        } else {
          console.log("[OrgContext] No master org found!");
        }
      }
      
      // Cache the result for future requests
      if (organizationId) {
        setCachedUserOrg(userId, organizationId);
      }
    }
    
    // Set organization context for RLS
    console.log("[OrgContext] Final organizationId:", organizationId);
    if (organizationId) {
      req.organizationId = organizationId;
      await db.execute(sql`SELECT set_config('app.current_organization_id', ${organizationId.toString()}, true)`);
    }
  } catch (error) {
    console.error("Error setting authenticated org context:", error);
  }
  
  next();
}

// Helper function to check if a user has a specific org role
export async function hasOrgRole(clerkUserId: string | null | undefined, role: OrgRole): Promise<boolean> {
  if (!clerkUserId) return false;
  
  try {
    const [user] = await db.select()
      .from(users)
      .where(eq(users.clerkUserId, clerkUserId));
    
    if (!user) return false;
    
    const roles = (user.orgRoles as OrgRole[]) || ["learner"];
    return roles.includes(role);
  } catch (error) {
    console.error("[OrgRole] Error checking user role:", error);
    return false;
  }
}

// Helper function to get user's org roles
export async function getUserOrgRoles(clerkUserId: string | null | undefined): Promise<OrgRole[]> {
  if (!clerkUserId) return ["learner"];
  
  try {
    const [user] = await db.select()
      .from(users)
      .where(eq(users.clerkUserId, clerkUserId));
    
    if (!user) return ["learner"];
    
    return (user.orgRoles as OrgRole[]) || ["learner"];
  } catch (error) {
    console.error("[OrgRole] Error getting user roles:", error);
    return ["learner"];
  }
}

// Middleware to require org admin role (for org-level data access)
export function requireOrgAdmin(req: Request, res: Response, next: NextFunction) {
  const clerkUserId = req.clerkUserId;
  
  if (!clerkUserId) {
    return res.status(401).json({ message: "Authentication required" });
  }
  
  hasOrgRole(clerkUserId, "admin").then(isAdmin => {
    if (!isAdmin) {
      return res.status(403).json({ message: "Organization admin access required" });
    }
    next();
  }).catch(error => {
    console.error("[OrgRole] Middleware error:", error);
    return res.status(500).json({ message: "Failed to check permissions" });
  });
}
