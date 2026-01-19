import { useUser } from "@clerk/clerk-react";
import { useLocation } from "wouter";
import { useEffect } from "react";
import { useToast } from "@/hooks/use-toast";
import { Loader2 } from "lucide-react";

interface AdminProtectedRouteProps {
  children: React.ReactNode;
}

export function AdminProtectedRoute({ children }: AdminProtectedRouteProps) {
  const { user, isLoaded, isSignedIn } = useUser();
  const [, setLocation] = useLocation();
  const { toast } = useToast();

  const isAdmin = user?.publicMetadata?.role === "admin";

  useEffect(() => {
    if (isLoaded) {
      if (!isSignedIn) {
        toast({
          title: "Access Denied",
          description: "Please sign in to access this page.",
          variant: "destructive",
        });
        setLocation("/");
      } else if (!isAdmin) {
        toast({
          title: "Access Denied",
          description: "You do not have permission to access this page.",
          variant: "destructive",
        });
        setLocation("/");
      }
    }
  }, [isLoaded, isSignedIn, isAdmin, setLocation, toast]);

  if (!isLoaded) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
      </div>
    );
  }

  if (!isSignedIn || !isAdmin) {
    return null;
  }

  return <>{children}</>;
}

export function useIsAdmin(): boolean {
  const { user, isLoaded } = useUser();
  
  if (!isLoaded || !user) {
    return false;
  }
  
  return user.publicMetadata?.role === "admin";
}
