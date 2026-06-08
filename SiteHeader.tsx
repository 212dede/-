import { Link, useLocation, useNavigate } from "react-router-dom";
import { BrandLogo } from "./BrandLogo";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/hooks/useAuth";
import { LogOut, Shield, Home, BookOpen } from "lucide-react";

export const SiteHeader = () => {
  const { user, profile, role, signOut } = useAuth();
  const nav = useNavigate();
  const loc = useLocation();

  return (
    <header className="sticky top-0 z-40 border-b border-border bg-background/85 backdrop-blur-md">
      <div className="container flex items-center justify-between gap-4 py-3">
        <Link to="/" className="flex items-center gap-3 group">
          <BrandLogo size={48} glow />
          <div className="hidden sm:flex flex-col leading-tight">
            <span className="brass-text font-display text-lg font-bold">الهلال الأحمر</span>
            <span className="text-xs text-muted-foreground">Saudi Red Crescent Authority</span>
          </div>
        </Link>

        <nav className="flex items-center gap-2">
          <Button asChild variant="ghost" size="sm">
            <Link to="/">
              <Home className="ms-1 h-4 w-4" /> الرئيسية
            </Link>
          </Button>
          <Button asChild variant="ghost" size="sm">
            <Link to="/courses">
              <BookOpen className="ms-1 h-4 w-4" /> الدورات
            </Link>
          </Button>

          {user ? (
            <>
              <Button asChild variant="ghost" size="sm">
                <Link to="/dashboard">
                  <Shield className="ms-1 h-4 w-4" />
                  لوحة {role === "admin" ? "الأدمن" : "المدرّب"}
                </Link>
              </Button>
              <span className="hidden md:inline text-xs text-muted-foreground border-s border-border ps-3">
                {profile?.username}
              </span>
              <Button
                size="sm"
                variant="outline"
                onClick={async () => {
                  await signOut();
                  nav("/");
                }}
              >
                <LogOut className="ms-1 h-4 w-4" /> خروج
              </Button>
            </>
          ) : (
            loc.pathname !== "/login" && (
              <Button asChild size="sm" variant="default" className="bg-gradient-brass text-primary-foreground shadow-brass">
                <Link to="/login">تسجيل الدخول</Link>
              </Button>
            )
          )}
        </nav>
      </div>
    </header>
  );
};
