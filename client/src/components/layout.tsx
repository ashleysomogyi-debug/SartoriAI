import { Link, useLocation } from "wouter";
import { LayoutDashboard, MessageSquare, Menu, Award, BookOpen, ClipboardCheck, BarChart3, Building2 } from "lucide-react";
import { useState, useEffect, useRef } from "react";
import { Sheet, SheetContent, SheetTrigger } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { useIsAdmin } from "@/components/auth/admin-protected-route";

export default function Layout({ children }: { children: React.ReactNode }) {
  const [location] = useLocation();
  const [isMobileOpen, setIsMobileOpen] = useState(false);
  const [showMobileMenu, setShowMobileMenu] = useState(true);
  const lastScrollY = useRef(0);
  const isAdmin = useIsAdmin();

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

  const NavContent = ({ onNavigate }: { onNavigate?: () => void }) => (
    <div className="flex flex-col h-full bg-muted/50 text-foreground p-6 space-y-8 border-r border-border">
      <div className="flex items-center space-x-3 px-2">
        <div className="bg-primary/10 p-2 rounded-lg">
          <Award className="w-6 h-6 text-primary" />
        </div>
        <div>
          <h1 className="text-xl font-bold tracking-tight">SartoriAI</h1>
          <p className="text-xs text-muted-foreground">Sales Training Platform</p>
        </div>
      </div>

      <nav className="flex-1 space-y-2">
        <Link href="/dashboard" onClick={onNavigate} className={`
          flex items-center space-x-3 px-4 py-3 rounded-xl transition-all duration-200 group
          ${location === "/dashboard" 
            ? "bg-[#4900E7] text-white shadow-lg shadow-[#4900E7]/25 font-medium" 
            : "text-muted-foreground hover:text-foreground hover:bg-background"}
        `}>
          <LayoutDashboard className="w-5 h-5" />
          <span>Dashboard</span>
        </Link>
        
        <Link href="/lessons" onClick={onNavigate} className={`
          flex items-center space-x-3 px-4 py-3 rounded-xl transition-all duration-200 group
          ${location === "/lessons" || location.startsWith("/lessons/")
            ? "bg-[#4900E7] text-white shadow-lg shadow-[#4900E7]/25 font-medium" 
            : "text-muted-foreground hover:text-foreground hover:bg-background"}
        `} data-testid="link-lessons">
          <BookOpen className="w-5 h-5" />
          <span>Lessons</span>
        </Link>
        
        <Link href="/diagnostic" onClick={onNavigate} className={`
          flex items-center space-x-3 px-4 py-3 rounded-xl transition-all duration-200 group
          ${location === "/diagnostic"
            ? "bg-[#4900E7] text-white shadow-lg shadow-[#4900E7]/25 font-medium" 
            : "text-muted-foreground hover:text-foreground hover:bg-background"}
        `} data-testid="link-diagnostic-nav">
          <ClipboardCheck className="w-5 h-5" />
          <span>Diagnostic</span>
        </Link>
        
        <Link href="/manager" onClick={onNavigate} className={`
          flex items-center space-x-3 px-4 py-3 rounded-xl transition-all duration-200 group
          ${location === "/manager"
            ? "bg-[#4900E7] text-white shadow-lg shadow-[#4900E7]/25 font-medium" 
            : "text-muted-foreground hover:text-foreground hover:bg-background"}
        `} data-testid="link-manager-nav">
          <BarChart3 className="w-5 h-5" />
          <span>Manager Dashboard</span>
        </Link>
        
        {isAdmin && (
          <Link href="/partner-admin" onClick={onNavigate} className={`
            flex items-center space-x-3 px-4 py-3 rounded-xl transition-all duration-200 group
            ${location === "/partner-admin"
              ? "bg-[#4900E7] text-white shadow-lg shadow-[#4900E7]/25 font-medium" 
              : "text-muted-foreground hover:text-foreground hover:bg-background"}
          `} data-testid="link-partner-admin-nav">
            <Building2 className="w-5 h-5" />
            <span>Partner Dashboard</span>
          </Link>
        )}
        
        <div className="pt-4 pb-2 px-4 text-xs font-semibold text-muted-foreground uppercase tracking-wider">
          Recent Sessions
        </div>
        
        {/* In a real app, map recent sessions here */}
        <Link href="/roleplay/new" onClick={onNavigate} className={`
          flex items-center space-x-3 px-4 py-3 rounded-xl transition-all duration-200
          ${location.startsWith("/roleplay") 
            ? "bg-primary/10 text-primary border border-primary/20" 
            : "text-muted-foreground hover:text-foreground hover:bg-background"}
        `}>
          <MessageSquare className="w-5 h-5" />
          <span>Active Session</span>
        </Link>
      </nav>

      <div className="mt-auto px-4 py-6 border-t border-border">
        <div className="flex items-center space-x-3">
          <div className="w-10 h-10 rounded-full bg-gradient-to-br from-indigo-500 to-purple-600 flex items-center justify-center text-sm font-bold text-white shadow-lg">
            JD
          </div>
          <div className="overflow-hidden">
            <p className="text-sm font-medium truncate">John Doe</p>
            <p className="text-xs text-muted-foreground truncate">Enterprise Rep</p>
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-background">
      {/* Desktop Sidebar */}
      <aside className="hidden md:block w-72 sticky top-0 h-screen">
        <NavContent />
      </aside>

      {/* Mobile Sidebar */}
      <div 
        className={`md:hidden fixed top-4 left-4 z-50 transition-all duration-300 ${
          showMobileMenu ? 'opacity-100 translate-y-0' : 'opacity-0 -translate-y-4 pointer-events-none'
        }`}
      >
        <Sheet open={isMobileOpen} onOpenChange={setIsMobileOpen}>
          <SheetTrigger asChild>
            <Button variant="outline" size="icon" className="shadow-lg border-primary/20" data-testid="button-mobile-menu">
              <Menu className="w-5 h-5" />
            </Button>
          </SheetTrigger>
          <SheetContent side="left" className="p-0 border-none w-72">
            <NavContent onNavigate={() => setIsMobileOpen(false)} />
          </SheetContent>
        </Sheet>
      </div>

      {/* Main Content */}
      <main className="flex-1 w-full max-w-7xl mx-auto md:px-0">
        {children}
      </main>
    </div>
  );
}
