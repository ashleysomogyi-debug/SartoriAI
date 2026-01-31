import { Link, useLocation } from "wouter";
import { LayoutDashboard, MessageSquare, Menu, Award, BookOpen, ClipboardCheck, BarChart3, Building2, LogOut } from "lucide-react";
import { useState, useEffect, useRef } from "react";
import { Sheet, SheetContent, SheetTrigger } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { useIsAdmin } from "@/components/auth/admin-protected-route";
import { ThemeToggle } from "@/components/theme-toggle";
import { useClerk, useUser } from "@clerk/clerk-react";

export default function Layout({ children }: { children: React.ReactNode }) {
  const [location] = useLocation();
  const [isMobileOpen, setIsMobileOpen] = useState(false);
  const [showMobileMenu, setShowMobileMenu] = useState(true);
  const lastScrollY = useRef(0);
  const isAdmin = useIsAdmin();
  const { signOut } = useClerk();
  const { user } = useUser();

  const handleLogout = () => {
    // Clear guest token from localStorage
    localStorage.removeItem("guestToken");
    localStorage.removeItem("guest_org_id");
    // Sign out from Clerk (if applicable)
    signOut({ redirectUrl: "/" });
    // Force redirect for guest users
    window.location.href = "/";
  };

  const userInitials = user?.firstName && user?.lastName 
    ? `${user.firstName[0]}${user.lastName[0]}`.toUpperCase()
    : user?.emailAddresses?.[0]?.emailAddress?.slice(0, 2).toUpperCase() || "U";
  
  const displayName = user?.fullName || user?.emailAddresses?.[0]?.emailAddress || "User";

  useEffect(() => {
    const handleScroll = () => {
      const currentScrollY = window.scrollY;
      
      if (currentScrollY < 50) {
        setShowMobileMenu(true);
      } else if (currentScrollY > lastScrollY.current) {
        setShowMobileMenu(false);
      } else {
        setShowMobileMenu(true);
      }
      
      lastScrollY.current = currentScrollY;
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  const NavItem = ({ href, icon: Icon, label, onClick, testId }: { 
    href: string; 
    icon: React.ElementType; 
    label: string; 
    onClick?: () => void;
    testId?: string;
  }) => {
    const isActive = location === href || (href !== "/dashboard" && location.startsWith(href + "/"));
    
    return (
      <Link 
        href={href} 
        onClick={onClick} 
        data-testid={testId}
        className={`
          relative flex items-center gap-3 px-3 py-2.5 rounded-md text-sm font-medium transition-all duration-200
          ${isActive 
            ? "bg-sidebar-accent text-sidebar-accent-foreground before:absolute before:left-0 before:top-1/2 before:-translate-y-1/2 before:w-0.5 before:h-4 before:rounded-full before:bg-primary" 
            : "text-sidebar-foreground/70 hover:bg-sidebar-accent/50 hover:text-sidebar-accent-foreground"}
        `}
      >
        <Icon className="w-4 h-4" />
        <span>{label}</span>
      </Link>
    );
  };

  const NavContent = ({ onNavigate }: { onNavigate?: () => void }) => (
    <div className="flex flex-col h-full bg-sidebar text-sidebar-foreground p-4 space-y-6">
      <div className="flex items-center justify-between px-2 py-2">
        <div className="flex items-center gap-3">
          <div className="bg-primary/15 p-2 rounded-lg">
            <Award className="w-5 h-5 text-primary" />
          </div>
          <div>
            <h1 className="text-base font-semibold tracking-tight">SartoriAI</h1>
            <p className="text-xs text-sidebar-foreground/60">Sales Training</p>
          </div>
        </div>
        <ThemeToggle />
      </div>

      <nav className="flex-1 space-y-1">
        <NavItem 
          href="/dashboard" 
          icon={LayoutDashboard} 
          label="Dashboard" 
          onClick={onNavigate}
        />
        <NavItem 
          href="/lessons" 
          icon={BookOpen} 
          label="Lessons" 
          onClick={onNavigate}
          testId="link-lessons"
        />
        <NavItem 
          href="/diagnostic" 
          icon={ClipboardCheck} 
          label="Diagnostic" 
          onClick={onNavigate}
          testId="link-diagnostic-nav"
        />
        <NavItem 
          href="/manager" 
          icon={BarChart3} 
          label="Manager Dashboard" 
          onClick={onNavigate}
          testId="link-manager-nav"
        />
        {isAdmin && (
          <NavItem 
            href="/partner-admin" 
            icon={Building2} 
            label="Partner Dashboard" 
            onClick={onNavigate}
            testId="link-partner-admin-nav"
          />
        )}
        
        <div className="pt-4 pb-2 px-2">
          <span className="heading-wide text-sidebar-foreground/50">Recent Sessions</span>
        </div>
        
        <Link 
          href="/roleplay/new" 
          onClick={onNavigate} 
          className={`
            relative flex items-center gap-3 px-3 py-2.5 rounded-md text-sm font-medium transition-all duration-200
            ${location.startsWith("/roleplay") 
              ? "bg-primary/15 text-primary border border-primary/25" 
              : "text-sidebar-foreground/70 hover:bg-sidebar-accent/50 hover:text-sidebar-accent-foreground"}
          `}
        >
          <MessageSquare className="w-4 h-4" />
          <span>Active Session</span>
        </Link>
      </nav>

      <div className="mt-auto px-2 py-4 border-t border-sidebar-border space-y-3">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-full bg-gradient-to-br from-primary to-violet-500 flex items-center justify-center text-xs font-semibold text-white">
            {userInitials}
          </div>
          <div className="overflow-hidden flex-1">
            <p className="text-sm font-medium truncate">{displayName}</p>
            <p className="text-xs text-sidebar-foreground/60 truncate">Sales Trainee</p>
          </div>
        </div>
        <Button 
          variant="ghost" 
          size="sm" 
          onClick={handleLogout}
          className="w-full justify-start text-sidebar-foreground/70 hover:text-sidebar-foreground"
          data-testid="button-logout"
        >
          <LogOut className="w-4 h-4 mr-2" />
          Log out
        </Button>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-background">
      <aside className="hidden md:block w-64 sticky top-0 h-screen border-r border-border">
        <NavContent />
      </aside>

      <div 
        className={`md:hidden fixed top-4 left-4 z-50 transition-all duration-300 ${
          showMobileMenu ? 'opacity-100 translate-y-0' : 'opacity-0 -translate-y-4 pointer-events-none'
        }`}
      >
        <Sheet open={isMobileOpen} onOpenChange={setIsMobileOpen}>
          <SheetTrigger asChild>
            <Button variant="outline" size="icon" className="shadow-soft bg-background" data-testid="button-mobile-menu">
              <Menu className="w-5 h-5" />
            </Button>
          </SheetTrigger>
          <SheetContent side="left" className="p-0 border-none w-64">
            <NavContent onNavigate={() => setIsMobileOpen(false)} />
          </SheetContent>
        </Sheet>
      </div>

      <main className="flex-1 w-full max-w-7xl mx-auto">
        {children}
      </main>
    </div>
  );
}
