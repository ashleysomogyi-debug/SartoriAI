import { ClerkProvider, SignedIn, SignedOut, RedirectToSignIn, useUser, useOrganization } from "@clerk/clerk-react";
import { useEffect } from "react";
import { apiRequest } from "@/lib/queryClient";

const CLERK_PUBLISHABLE_KEY = import.meta.env.VITE_CLERK_PUBLISHABLE_KEY;

interface AuthProviderProps {
  children: React.ReactNode;
}

function OrganizationSync({ children }: { children: React.ReactNode }) {
  const { user, isLoaded: userLoaded } = useUser();
  const { organization, isLoaded: orgLoaded } = useOrganization();
  
  useEffect(() => {
    if (userLoaded && user) {
      // Server derives email from authenticated Clerk token for security
      apiRequest("POST", "/api/auth/sync-organization", {})
        .then(res => res.json())
        .then(data => {
          if (data.matched && data.organizationId) {
            console.log(`Assigned to organization: ${data.organizationName}`);
          }
        })
        .catch(console.error);
    }
  }, [user, userLoaded, organization, orgLoaded]);
  
  return <>{children}</>;
}

export function AuthProvider({ children }: AuthProviderProps) {
  if (!CLERK_PUBLISHABLE_KEY) {
    console.warn("Clerk publishable key not found. Auth will be disabled.");
    return <>{children}</>;
  }

  return (
    <ClerkProvider publishableKey={CLERK_PUBLISHABLE_KEY}>
      <SignedIn>
        <OrganizationSync>
          {children}
        </OrganizationSync>
      </SignedIn>
      <SignedOut>
        <RedirectToSignIn />
      </SignedOut>
    </ClerkProvider>
  );
}

export function OptionalAuthProvider({ children }: AuthProviderProps) {
  if (!CLERK_PUBLISHABLE_KEY) {
    return <>{children}</>;
  }

  return (
    <ClerkProvider publishableKey={CLERK_PUBLISHABLE_KEY}>
      {children}
    </ClerkProvider>
  );
}

export { SignedIn, SignedOut, useUser, useOrganization };
