import { Link, useLocation } from "wouter";
import { LayoutDashboard, MessageSquare, Menu, Award, BookOpen, ClipboardCheck, BarChart3 } from "lucide-react";
import { useState } from "react";
import { Sheet, SheetContent, SheetTrigger } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";

export default function Layout({ children }: { children: React.ReactNode }) {
  const [location] = useLocation();
  const [isMobileOpen, setIsMobileOpen] = useState(false);

  const NavContent = ({ onNavigate }: { onNavigate?: () => void }) => (
    <div className="flex flex-col h-full bg-slate-900 text-white p-6 space-y-8 border-r border-slate-800">
      <div className="flex items-center space-x-3 px-2">
        <div className="bg-primary/20 p-2 rounded-lg">
          <Award className="w-6 h-6 text-primary" />
        </div>
        <div>
          <h1 className="text-xl font-bold tracking-tight">Satori AI</h1>
          <p className="text-xs text-slate-400">Sales Training Platform</p>
        </div>
      </div>

      <nav className="flex-1 space-y-2">
        <Link href="/dashboard" onClick={onNavigate} className={`
          flex items-center space-x-3 px-4 py-3 rounded-xl transition-all duration-200 group
          ${location === "/dashboard" 
            ? "bg-primary text-white shadow-lg shadow-primary/25 font-medium" 
            : "text-slate-400 hover:text-white hover:bg-white/5"}
        `}>
          <LayoutDashboard className="w-5 h-5" />
          <span>Dashboard</span>
        </Link>
        
        <Link href="/lessons" onClick={onNavigate} className={`
          flex items-center space-x-3 px-4 py-3 rounded-xl transition-all duration-200 group
          ${location === "/lessons" || location.startsWith("/lessons/")
            ? "bg-primary text-white shadow-lg shadow-primary/25 font-medium" 
            : "text-slate-400 hover:text-white hover:bg-white/5"}
        `} data-testid="link-lessons">
          <BookOpen className="w-5 h-5" />
          <span>Lessons</span>
        </Link>
        
        <Link href="/diagnostic" onClick={onNavigate} className={`
          flex items-center space-x-3 px-4 py-3 rounded-xl transition-all duration-200 group
          ${location === "/diagnostic"
            ? "bg-primary text-white shadow-lg shadow-primary/25 font-medium" 
            : "text-slate-400 hover:text-white hover:bg-white/5"}
        `} data-testid="link-diagnostic-nav">
          <ClipboardCheck className="w-5 h-5" />
          <span>Diagnostic</span>
        </Link>
        
        <Link href="/manager" onClick={onNavigate} className={`
          flex items-center space-x-3 px-4 py-3 rounded-xl transition-all duration-200 group
          ${location === "/manager"
            ? "bg-primary text-white shadow-lg shadow-primary/25 font-medium" 
            : "text-slate-400 hover:text-white hover:bg-white/5"}
        `} data-testid="link-manager-nav">
          <BarChart3 className="w-5 h-5" />
          <span>Manager Dashboard</span>
        </Link>
        
        <div className="pt-4 pb-2 px-4 text-xs font-semibold text-slate-500 uppercase tracking-wider">
          Recent Sessions
        </div>
        
        {/* In a real app, map recent sessions here */}
        <Link href="/roleplay/new" onClick={onNavigate} className={`
          flex items-center space-x-3 px-4 py-3 rounded-xl transition-all duration-200
          ${location.startsWith("/roleplay") 
            ? "bg-slate-800 text-primary border border-primary/20" 
            : "text-slate-400 hover:text-white hover:bg-white/5"}
        `}>
          <MessageSquare className="w-5 h-5" />
          <span>Active Session</span>
        </Link>
      </nav>

      <div className="mt-auto px-4 py-6 border-t border-slate-800">
        <div className="flex items-center space-x-3">
          <div className="w-10 h-10 rounded-full bg-gradient-to-br from-indigo-500 to-purple-600 flex items-center justify-center text-sm font-bold shadow-lg">
            JD
          </div>
          <div className="overflow-hidden">
            <p className="text-sm font-medium truncate">John Doe</p>
            <p className="text-xs text-slate-500 truncate">Enterprise Rep</p>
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
      <div className="md:hidden fixed top-4 left-4 z-50">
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
