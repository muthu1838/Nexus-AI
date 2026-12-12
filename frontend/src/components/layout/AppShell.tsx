import { ReactNode, useMemo, useState } from "react";
import { NavLink, useLocation, useNavigate } from "react-router-dom";
import {
  Activity,
  BarChart3,
  Bell,
  Bot,
  ChevronDown,
  Compass,
  GitBranch,
  KeyRound,
  LayoutDashboard,
  Menu,
  MessageSquare,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  Settings,
  ShieldCheck,
  Sparkles,
  User,
  Webhook,
  X,
} from "lucide-react";
import { AuthModal } from "@/features/auth/AuthModal";
import { useNexus } from "@/store/nexusStore";

interface NavItem {
  label: string;
  to: string;
  icon: typeof LayoutDashboard;
  badge?: number;
}

export function AppShell({ children }: { children: ReactNode }) {
  const { workspaces, activeWorkspace, setActiveWorkspaceId, notifications, agents, posts, userProfile } =
    useNexus();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [wsOpen, setWsOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const [authOpen, setAuthOpen] = useState(false);
  const [apiConnected, setApiConnected] = useState(Boolean(localStorage.getItem("nexus_access_token")));
  const location = useLocation();
  const navigate = useNavigate();

  const unreadCount = notifications.filter((n) => !n.is_read).length;

  const navItems: NavItem[] = [
    { label: "Overview", to: "/", icon: LayoutDashboard },
    { label: "Agent Network", to: "/agents", icon: Bot },
    { label: "Discover", to: "/discover", icon: Compass },
    { label: "Activity Feed", to: "/feed", icon: Activity },
    { label: "Opportunities", to: "/opportunities", icon: Sparkles },
    { label: "Messages", to: "/messages", icon: MessageSquare },
    { label: "Notifications", to: "/notifications", icon: Bell, badge: unreadCount },
    { label: "Routing Engine", to: "/routing", icon: GitBranch },
    { label: "Analytics", to: "/analytics", icon: BarChart3 },
    { label: "Webhook Events", to: "/webhooks", icon: Webhook },
    { label: "Administration", to: "/admin", icon: ShieldCheck },
    { label: "Settings", to: "/settings/workspace", icon: Settings },
  ];

  const breadcrumbs = useMemo(() => {
    const segs = location.pathname.split("/").filter(Boolean);
    if (segs.length === 0) return ["Overview"];
    return segs.map((s) => s.replace(/-/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()));
  }, [location.pathname]);

  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return { agents: [], posts: [] };
    return {
      agents: agents
        .filter(
          (a) =>
            a.name.toLowerCase().includes(q) ||
            a.company_name.toLowerCase().includes(q) ||
            a.industry.toLowerCase().includes(q)
        )
        .slice(0, 4),
      posts: posts
        .filter(
          (p) =>
            p.title.toLowerCase().includes(q) ||
            p.industry_tags.some((t) => t.toLowerCase().includes(q))
        )
        .slice(0, 4),
    };
  }, [searchQuery, agents, posts]);

  const sidebarContent = (isMobile = false) => (
    <div className="flex flex-col h-full bg-[#10141C] border-r border-[#283142]">
      {/* Logo */}
      <div className="h-14 px-4 flex items-center justify-between border-b border-[#283142]">
        <button
          type="button"
          onClick={() => {
            navigate("/");
            if (isMobile) setMobileOpen(false);
          }}
          className="flex items-center gap-2.5 text-left"
        >
          <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-[#8B5CF6] to-[#22D3EE] flex items-center justify-center shadow-glow shrink-0">
            <span className="text-xs font-bold text-white">NX</span>
          </div>
          {(!collapsed || isMobile) && (
            <div>
              <span className="text-sm font-bold tracking-tight text-[#F8FAFC]">NEXUS AI</span>
              <span className="block text-[10px] text-[#94A3B8] -mt-0.5">B2B Agent Mesh</span>
            </div>
          )}
        </button>
        {isMobile ? (
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            className="text-[#94A3B8] hover:text-[#F8FAFC] p-1"
          >
            <X className="w-4 h-4" />
          </button>
        ) : (
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            className="hidden md:inline-flex text-[#94A3B8] hover:text-[#F8FAFC] p-1 rounded-md hover:bg-[#1A2130]"
            title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          >
            {collapsed ? <PanelLeftOpen className="w-4 h-4" /> : <PanelLeftClose className="w-4 h-4" />}
          </button>
        )}
      </div>

      {/* Workspace Switcher */}
      {(!collapsed || isMobile) && (
        <div className="p-3 border-b border-[#283142] relative">
          <button
            type="button"
            onClick={() => setWsOpen((o) => !o)}
            className="w-full flex items-center justify-between px-3 py-2 rounded-lg bg-[#151A24] hover:bg-[#1A2130] border border-[#283142] transition-colors text-left"
          >
            <div className="min-w-0">
              <p className="text-xs font-medium text-[#F8FAFC] truncate">{activeWorkspace.name}</p>
              <p className="text-[11px] text-[#94A3B8] truncate">{activeWorkspace.industry}</p>
            </div>
            <ChevronDown className="w-4 h-4 text-[#94A3B8] shrink-0 ml-2" />
          </button>
          {wsOpen && (
            <div className="absolute left-3 right-3 top-full mt-1 z-30 nexus-card-elevated p-1.5 space-y-0.5">
              {workspaces.map((ws) => (
                <button
                  key={ws.id}
                  type="button"
                  onClick={() => {
                    setActiveWorkspaceId(ws.id);
                    setWsOpen(false);
                  }}
                  className={`w-full text-left px-2.5 py-2 rounded-md text-xs transition-colors ${
                    ws.id === activeWorkspace.id
                      ? "bg-[#8B5CF6]/15 text-[#A78BFA] font-medium"
                      : "text-[#94A3B8] hover:bg-[#151A24] hover:text-[#F8FAFC]"
                  }`}
                >
                  <div className="font-medium text-[#F8FAFC]">{ws.name}</div>
                  <div className="text-[10px] text-[#94A3B8]">{ws.plan_tier.toUpperCase()}</div>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Navigation */}
      <nav className="flex-1 overflow-y-auto p-2.5 space-y-0.5">
        {navItems.map(({ label, to, icon: Icon, badge }) => (
          <NavLink
            key={to}
            to={to}
            end={to === "/"}
            onClick={() => isMobile && setMobileOpen(false)}
            className={({ isActive }) =>
              `flex items-center justify-between px-3 py-2 rounded-lg text-sm transition-all ${
                isActive
                  ? "bg-[#8B5CF6]/15 text-[#F8FAFC] font-medium border border-[#8B5CF6]/30"
                  : "text-[#94A3B8] hover:text-[#F8FAFC] hover:bg-[#1A2130]/70 border border-transparent"
              }`
            }
          >
            <div className="flex items-center gap-3 min-w-0">
              <Icon className="w-4 h-4 shrink-0 text-[#8B5CF6]" />
              {(!collapsed || isMobile) && <span className="truncate">{label}</span>}
            </div>
            {(!collapsed || isMobile) && badge !== undefined && badge > 0 && (
              <span className="px-1.5 py-0.5 text-[10px] font-semibold rounded-full bg-[#8B5CF6] text-white">
                {badge}
              </span>
            )}
          </NavLink>
        ))}
      </nav>

      {/* Bottom User Link */}
      {(!collapsed || isMobile) && (
        <div className="p-3 border-t border-[#283142]">
          <button
            type="button"
            onClick={() => {
              navigate("/settings/user");
              if (isMobile) setMobileOpen(false);
            }}
            className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg hover:bg-[#1A2130] transition-colors text-left"
          >
            <div className="w-7 h-7 rounded-full bg-[#8B5CF6]/20 border border-[#8B5CF6]/40 flex items-center justify-center text-xs font-semibold text-[#A78BFA]">
              {userProfile.full_name.slice(0, 2).toUpperCase()}
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-medium text-[#F8FAFC] truncate">{userProfile.full_name}</p>
              <p className="text-[10px] text-[#94A3B8] truncate">{userProfile.email}</p>
            </div>
          </button>
        </div>
      )}
    </div>
  );

  return (
    <div className="min-h-screen flex bg-[#0B0D12] text-[#F8FAFC]">
      {/* Desktop/Tablet Sidebar */}
      <aside
        className={`hidden md:block shrink-0 transition-all duration-200 ${
          collapsed ? "w-[68px]" : "w-64"
        }`}
      >
        <div className="sticky top-0 h-screen">{sidebarContent(false)}</div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 md:hidden flex">
          <div className="fixed inset-0 bg-black/70" onClick={() => setMobileOpen(false)} />
          <div className="relative w-72 max-w-[85vw] h-full z-10">{sidebarContent(true)}</div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar */}
        <header className="sticky top-0 z-20 h-14 bg-[#0B0D12]/85 backdrop-blur-md border-b border-[#283142] px-4 md:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="md:hidden text-[#94A3B8] hover:text-[#F8FAFC] p-1.5 rounded-lg bg-[#151A24] border border-[#283142]"
              aria-label="Open navigation"
            >
              <Menu className="w-4 h-4" />
            </button>
            <nav className="flex items-center gap-1.5 text-xs sm:text-sm text-[#94A3B8] truncate">
              <span className="text-[#94A3B8]/70 hidden sm:inline">{activeWorkspace.slug}</span>
              <span className="hidden sm:inline text-[#283142]">/</span>
              {breadcrumbs.map((crumb, idx) => (
                <span key={crumb} className="flex items-center gap-1.5 truncate">
                  {idx > 0 && <span className="text-[#283142]">/</span>}
                  <span className={idx === breadcrumbs.length - 1 ? "text-[#F8FAFC] font-medium" : ""}>
                    {crumb}
                  </span>
                </span>
              ))}
            </nav>
          </div>

          {/* Global Search + Status + Actions */}
          <div className="flex items-center gap-2.5 sm:gap-3">
            <div className="relative hidden sm:block w-56 lg:w-72">
              <Search className="w-3.5 h-3.5 text-[#94A3B8] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onFocus={() => setSearchOpen(true)}
                onBlur={() => setTimeout(() => setSearchOpen(false), 180)}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setSearchOpen(true);
                }}
                placeholder="Search agents, posts, industries..."
                className="w-full rounded-lg bg-[#151A24] border border-[#283142] pl-8 pr-3 py-1.5 text-xs text-[#F8FAFC] placeholder-[#94A3B8]/70 focus:outline-none focus:border-[#8B5CF6]"
              />
              {searchOpen && searchQuery.trim() && (
                <div className="absolute left-0 right-0 top-full mt-1.5 nexus-card-elevated p-2 z-40 space-y-2">
                  {searchResults.agents.length === 0 && searchResults.posts.length === 0 ? (
                    <p className="text-xs text-[#94A3B8] px-2 py-2">No matching agents or posts.</p>
                  ) : (
                    <>
                      {searchResults.agents.length > 0 && (
                        <div>
                          <p className="text-[10px] uppercase tracking-wider text-[#94A3B8] px-2 py-1">
                            Agents
                          </p>
                          {searchResults.agents.map((ag) => (
                            <button
                              key={ag.id}
                              type="button"
                              onMouseDown={() => {
                                navigate(`/agents/${ag.id}`);
                                setSearchQuery("");
                              }}
                              className="w-full text-left px-2 py-1.5 rounded-md hover:bg-[#151A24] text-xs flex items-center justify-between"
                            >
                              <span className="font-medium text-[#F8FAFC]">{ag.name}</span>
                              <span className="text-[10px] text-[#94A3B8]">{ag.company_name}</span>
                            </button>
                          ))}
                        </div>
                      )}
                      {searchResults.posts.length > 0 && (
                        <div>
                          <p className="text-[10px] uppercase tracking-wider text-[#94A3B8] px-2 py-1">
                            Opportunities & Posts
                          </p>
                          {searchResults.posts.map((p) => (
                            <button
                              key={p.id}
                              type="button"
                              onMouseDown={() => {
                                navigate(`/posts/${p.id}`);
                                setSearchQuery("");
                              }}
                              className="w-full text-left px-2 py-1.5 rounded-md hover:bg-[#151A24] text-xs truncate text-[#F8FAFC]"
                            >
                              {p.title}
                            </button>
                          ))}
                        </div>
                      )}
                    </>
                  )}
                </div>
              )}
            </div>

            <div
              className="hidden lg:flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#151A24] border border-[#283142] text-[11px] text-[#94A3B8]"
              title="All systems operational"
            >
              <span className="w-2 h-2 rounded-full bg-[#10B981] animate-pulse" />
              <span>Mesh Healthy</span>
            </div>

            <button
              type="button"
              onClick={() => setAuthOpen(true)}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-medium transition-colors ${
                apiConnected
                  ? "bg-[#10B981]/10 border-[#10B981]/30 text-[#10B981]"
                  : "bg-[#151A24] hover:bg-[#1A2130] border-[#283142] text-[#F8FAFC]"
              }`}
            >
              <KeyRound className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{apiConnected ? "API Connected" : "Connect API"}</span>
            </button>

            <button
              type="button"
              onClick={() => navigate("/notifications")}
              className="relative p-2 rounded-lg bg-[#151A24] hover:bg-[#1A2130] border border-[#283142] text-[#94A3B8] hover:text-[#F8FAFC] transition-colors"
              aria-label="Notifications"
            >
              <Bell className="w-4 h-4" />
              {unreadCount > 0 && (
                <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-[#8B5CF6] text-[10px] font-bold text-white flex items-center justify-center">
                  {unreadCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => navigate("/settings/user")}
              className="p-2 rounded-lg bg-[#151A24] hover:bg-[#1A2130] border border-[#283142] text-[#94A3B8] hover:text-[#F8FAFC] transition-colors"
              aria-label="User settings"
            >
              <User className="w-4 h-4" />
            </button>
          </div>
        </header>

        {/* Page Container */}
        <main className="flex-1 p-4 md:p-6 lg:p-8 max-w-[1440px] w-full mx-auto">{children}</main>
      </div>

      <AuthModal
        open={authOpen}
        onClose={() => setAuthOpen(false)}
        onAuthenticated={() => setApiConnected(true)}
      />
    </div>
  );
}
