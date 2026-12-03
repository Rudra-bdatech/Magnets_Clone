"use client";

import Link from "next/link";
import Image from "next/image";
import { usePathname, useRouter } from "next/navigation";
import { FileText, FolderOpen, Users, Sliders, Palette, User, CircleHelp, Menu, X, Search, ChevronRight, HelpCircle, Sun, Moon, Monitor, Smartphone, Bug, Lightbulb, BookOpen, Gift, Compass, Send, GitFork, Calendar, Settings, Globe, Mail, Share2, Cpu, Slack, Zap, Link as LinkIcon, BarChart3, PlayCircle, CheckCircle2, ArrowLeft, Sparkles, Rocket, ExternalLink, ListChecks, Loader2, FileLock, Lock, LayoutDashboard, Linkedin, PanelLeftClose, PanelLeftOpen, PanelLeft, ShieldCheck } from "lucide-react";
import { useState, useEffect, useRef, useMemo, useCallback, createContext, useContext } from "react";
import { createPortal } from "react-dom";
import ThemeToggle from "@/components/theme-toggle";
import { toggleThemeWithRipple } from "@/lib/theme-transition";
import { createTickPlayer, type TickPlayer } from "@/lib/tick-sound";
import BrandLogo from "@/components/brand";
import type { Account } from "@/lib/data";
import { motion, AnimatePresence } from "framer-motion";
import dynamic from "next/dynamic";
import { ExpandableScreen, ExpandableScreenTrigger } from "@/components/ui/expandable-screen";
import { isSessionValid, loadAccount, setSessionExpiry, loadPages, loadSequences, loadIntegrations } from "@/lib/store";
import { computeOnboardingStatus, type OnboardingStatus } from "@/lib/onboarding";
import { signOut } from "next-auth/react";
import { CommandMenu } from "@/components/dashboard/command-menu";
import GmailSyncTour from "@/components/dashboard/gmail-sync-tour";
import { LogoutIcon } from "@/components/icons/logout-icon";
import type { AnimatedIconHandle } from "@/components/icons/types";
import { useIsMobile } from "@/lib/use-mobile";
import { SubscriptionGate, TrialBanner, useAccountAccess } from "@/components/dashboard/subscription-gate";
import { resetInstaFlowUser } from "@/components/instaflow-identity";

export interface SidebarContextType {
  isCollapsed: boolean;
  toggleSidebar: () => void;
  setIsCollapsed: (collapsed: boolean | ((prev: boolean) => boolean)) => void;
}

export const SidebarContext = createContext<SidebarContextType>({
  isCollapsed: false,
  toggleSidebar: () => { },
  setIsCollapsed: () => { },
});

export const useSidebar = () => useContext(SidebarContext);

const HelpCenterContent = dynamic(() => import("./HelpCenterContent"), {
  ssr: false,
});

const baseNavItems: { href: string; label: string; icon: any; isModal?: boolean; badge?: string }[] = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/dashboard/analytics", label: "Analytics", icon: BarChart3 },
  { href: "/dashboard/leads", label: "Leads", icon: Users },
  { href: "/dashboard/landing-page", label: "Landing Page", icon: FileText },
  { href: "/dashboard/locked-pdf", label: "Locked PDF", icon: Lock },
  { href: "/dashboard/sequences", label: "Email Sequences", icon: Mail },
  { href: "/dashboard/assets", label: "Assets", icon: FolderOpen },
  { href: "/dashboard/integration", label: "Integration", icon: Sliders },
  // { href: "/dashboard/linkedin", label: "LinkedIn Auto-Reply", icon: Linkedin },
  { href: "/dashboard/templates", label: "Templates", icon: Palette },
];


const getDashboardPageInfo = (pathname: string, defaultTitle?: string) => {
  if (pathname === "/dashboard") return { title: "Dashboard", icon: LayoutDashboard };
  if (pathname.includes("/analytics") || pathname.endsWith("/analytics") || pathname.startsWith("/dashboard/analytics")) {
    return { title: "Analytics", icon: BarChart3 };
  }
  if (pathname.startsWith("/dashboard/settings")) return { title: "Settings", icon: Settings };
  if (pathname.startsWith("/dashboard/leads")) return { title: "Leads", icon: Users };
  if (pathname.startsWith("/dashboard/landing-page")) return { title: "Landing Page", icon: FileText };
  if (pathname.startsWith("/dashboard/locked-pdf")) return { title: "Locked PDF", icon: Lock };
  if (pathname.startsWith("/dashboard/sequences")) {
    return {
      title: pathname === "/dashboard/sequences" ? "Email Sequences" : "Sequence Details",
      icon: Mail,
    };
  }
  if (pathname.startsWith("/dashboard/assets")) return { title: "Assets", icon: FolderOpen };
  if (pathname.startsWith("/dashboard/integration") || pathname.startsWith("/dashboard/integrations")) {
    return { title: "Integration", icon: Sliders };
  }
  if (pathname.startsWith("/dashboard/templates") || pathname.startsWith("/dashboard/template")) {
    return { title: "Templates", icon: Palette };
  }
  if (pathname.startsWith("/dashboard/brand")) return { title: "Brand Identity", icon: Sparkles };
  if (pathname.startsWith("/dashboard/get-started")) return { title: "Get Started", icon: Rocket };
  if (pathname.startsWith("/dashboard/setup")) return { title: "Setup", icon: Sliders };
  if (pathname.startsWith("/dashboard/help")) return { title: "Help Center", icon: CircleHelp };
  if (pathname.startsWith("/dashboard/leadmagnets") || pathname.startsWith("/dashboard/lead-magnets")) {
    return {
      title: pathname === "/dashboard/leadmagnets" || pathname === "/dashboard/lead-magnets" ? "Lead Magnets" : "Lead Magnet Details",
      icon: FileText,
    };
  }
  if (pathname.startsWith("/dashboard/linkedin")) return { title: "LinkedIn", icon: Linkedin };
  if (pathname.startsWith("/dashboard/signups")) return { title: "Signups", icon: Users };
  if (pathname.startsWith("/dashboard/hostresources")) return { title: "Host Resources", icon: FolderOpen };
  if (pathname.startsWith("/admin")) return { title: "Super Admin", icon: ShieldCheck };

  return { title: defaultTitle || "Dashboard", icon: LayoutDashboard };
};

function ejectSuspendedOrExpired(suspended = false) {
  if (typeof window === "undefined") return;
  try {
    window.Libredesk?.logout?.();
  } catch (_) {}
  resetInstaFlowUser();
  try {
    const lastMethod = localStorage.getItem("leadmagnets_last_auth_method");
    const lastEmail = localStorage.getItem("leadmagnets_last_auth_email");
    const themeMode = localStorage.getItem("leadmagnets-theme-mode");
    const theme = localStorage.getItem("leadmagnets-theme");

    localStorage.clear();
    sessionStorage.clear();

    if (lastMethod) localStorage.setItem("leadmagnets_last_auth_method", lastMethod);
    if (lastEmail) localStorage.setItem("leadmagnets_last_auth_email", lastEmail);
    if (themeMode) localStorage.setItem("leadmagnets-theme-mode", themeMode);
    if (theme) localStorage.setItem("leadmagnets-theme", theme);
  } catch (_) {}

  fetch("/api/auth/logout", { method: "POST" }).catch(() => {});
  window.location.href = suspended ? "/login?error=suspended" : "/login?error=session_expired";
}

export default function DashboardShell({
  account,
  title = "Dashboard",
  activeNavHref,
  children,
}: {
  account?: Account | null;
  title?: string;
  activeNavHref?: string;
  children: React.ReactNode;
}) {
  const [currentAccount, setCurrentAccount] = useState<Account | null>(account || null);
  const pathname = usePathname();
  // Trial / subscription state for the trial banner and the paywall (lib/subscription.ts)
  const accountAccess = useAccountAccess(pathname);
  const router = useRouter();
  const [menuOpen, setMenuOpen] = useState(false);
  const [showHelp, setShowHelp] = useState(false);
  const [hasOpenedHelp, setHasOpenedHelp] = useState(false);
  const [selectedTopic, setSelectedTopic] = useState<string | null>(null);

  useEffect(() => {
    if (showHelp) {
      setHasOpenedHelp(true);
    }
  }, [showHelp]);
  const [showProfileMenu, setShowProfileMenu] = useState(false);
  const [showDrawerProfileMenu, setShowDrawerProfileMenu] = useState(false);
  const [hoveredNavHref, setHoveredNavHref] = useState<string | null>(null);
  const profileMenuRef = useRef<HTMLDivElement>(null);
  const tickPlayerRef = useRef<TickPlayer | null>(null);
  const mobileDrawerProfileMenuRef = useRef<HTMLDivElement>(null);
  const logoutIconRef = useRef<AnimatedIconHandle>(null);
  const mobileLogoutIconRef = useRef<AnimatedIconHandle>(null);
  const isMobile = useIsMobile();

  const [isCollapsed, setIsCollapsed] = useState(false);
  const [isCommandMenuOpen, setIsCommandMenuOpen] = useState(false);

  const [isScrolled, setIsScrolled] = useState(false);
  const lastScrollYRef = useRef(0);
  const mainRef = useRef<HTMLElement>(null);

  // Close mobile drawer on route change & reset scroll
  useEffect(() => {
    setMenuOpen(false);
    if (mainRef.current) {
      mainRef.current.scrollTop = 0;
    }
    if (typeof window !== "undefined") {
      window.scrollTo({ top: 0, left: 0 });
    }
    setIsScrolled(false);
    lastScrollYRef.current = 0;
  }, [pathname]);

  // Scroll listener that handles both window scroll (mobile) and container scroll (desktop)
  useEffect(() => {
    let ticking = false;

    const handleScroll = () => {
      if (!ticking) {
        window.requestAnimationFrame(() => {
          const mainEl = mainRef.current;
          const isDesktop = window.innerWidth >= 768;

          if (isDesktop) {
            const scrollY = mainEl ? mainEl.scrollTop : 0;
            setIsScrolled(scrollY > 40);
          } else {
            // Mobile: check overall scroll first to guarantee false when at or near top
            const scrollY = window.scrollY || document.documentElement.scrollTop || (mainEl ? mainEl.scrollTop : 0) || 0;
            const diff = scrollY - lastScrollYRef.current;

            if (scrollY <= 15) {
              setIsScrolled(false);
            } else {
              // Mobile: find the first VISIBLE heading (filter out desktop-only headings with display: none)
              const headings = mainEl ? Array.from(mainEl.querySelectorAll("h1, h2, [data-page-heading]")) : [];
              const visibleHeading = headings.find((el) => {
                const rect = el.getBoundingClientRect();
                return rect.height > 0 && rect.width > 0;
              });

              if (visibleHeading) {
                const rect = visibleHeading.getBoundingClientRect();
                setIsScrolled(rect.bottom <= 48);
              } else {
                setIsScrolled(scrollY > 45);
              }
            }

            lastScrollYRef.current = scrollY;
          }

          ticking = false;
        });
        ticking = true;
      }
    };

    const mainEl = mainRef.current;
    if (mainEl) {
      mainEl.addEventListener("scroll", handleScroll, { passive: true });
    }
    window.addEventListener("scroll", handleScroll, { passive: true });
    handleScroll();

    return () => {
      if (mainEl) mainEl.removeEventListener("scroll", handleScroll);
      window.removeEventListener("scroll", handleScroll);
    };
  }, [pathname]);

  const { title: pageHeaderTitle, icon: PageHeaderIcon } = useMemo(() => {
    return getDashboardPageInfo(pathname, title !== "Dashboard" ? title : undefined);
  }, [pathname, title]);


  useEffect(() => {
    try {
      const saved = localStorage.getItem("leadmagnets_sidebar_collapsed");
      if (saved !== null) {
        setIsCollapsed(saved === "true");
      }
    } catch (_) { }
  }, []);

  const toggleSidebar = useCallback(() => {
    try {
      if (!tickPlayerRef.current) {
        tickPlayerRef.current = createTickPlayer();
      }
      tickPlayerRef.current?.play();
    } catch (_) { }
    if (typeof window !== "undefined" && "vibrate" in navigator) {
      try { navigator.vibrate(8); } catch (_) { }
    }
    setIsCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem("leadmagnets_sidebar_collapsed", String(next));
      } catch (_) { }
      return next;
    });
  }, []);

  // Global Keyboard Shortcuts: Cmd+B (Sidebar) and Cmd+K (Command Center)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      const isInput = tag === "INPUT" || tag === "TEXTAREA" || (e.target as HTMLElement)?.isContentEditable;

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setIsCommandMenuOpen((prev) => !prev);
        return;
      }

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "b") {
        if (isInput) return;
        e.preventDefault();
        toggleSidebar();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [toggleSidebar]);

  useEffect(() => {
    const lenis = typeof window !== "undefined" ? (window as any).__lenis : null;
    if (showHelp) {
      document.body.style.overflow = "hidden";
      document.documentElement.style.overflow = "hidden";
      if (lenis && typeof lenis.stop === "function") lenis.stop();
    } else {
      document.body.style.overflow = "";
      document.documentElement.style.overflow = "";
      if (lenis && typeof lenis.start === "function") lenis.start();
    }
    return () => {
      document.body.style.overflow = "";
      document.documentElement.style.overflow = "";
      if (lenis && typeof lenis.start === "function") lenis.start();
    };
  }, [showHelp]);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent | TouchEvent) {
      const target = event.target as Node;
      const clickedInsideDesktop = profileMenuRef.current?.contains(target);
      const clickedInsideMobileDrawer = mobileDrawerProfileMenuRef.current?.contains(target);
      const clickedInsideBottomSheet = (target as HTMLElement)?.closest?.('[data-bottom-sheet]');

      if (!clickedInsideDesktop && !clickedInsideMobileDrawer && !clickedInsideBottomSheet) {
        setShowProfileMenu(false);
        setShowDrawerProfileMenu(false);
      }
    }
    if (showProfileMenu || showDrawerProfileMenu) {
      document.addEventListener("mousedown", handleClickOutside);
      document.addEventListener("touchstart", handleClickOutside);
    }
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("touchstart", handleClickOutside);
    };
  }, [showProfileMenu, showDrawerProfileMenu]);

  useEffect(() => {
    if (showDrawerProfileMenu && typeof window !== "undefined") {
      const prevOverflow = document.body.style.overflow;
      document.body.style.overflow = "hidden";
      return () => {
        document.body.style.overflow = prevOverflow;
      };
    }
  }, [showDrawerProfileMenu]);
  const [dark, setDark] = useState(false);
  const [themeMode, setThemeMode] = useState<"light" | "dark" | "system">("system");
  const [showCreateMagnetModal, setShowCreateMagnetModal] = useState(false);
  const [selectedMagnetType, setSelectedMagnetType] = useState<"classic" | "locked-pdf">("locked-pdf");
  const [createMagnetName, setCreateMagnetName] = useState("");

  const [feedbackModal, setFeedbackModal] = useState<"bug" | "feature" | null>(null);
  const [feedbackText, setFeedbackText] = useState("");
  const [feedbackSent, setFeedbackSent] = useState(false);

  const applyThemeMode = (mode: "light" | "dark" | "system", event?: React.MouseEvent<any>) => {
    try {
      if (!tickPlayerRef.current) {
        tickPlayerRef.current = createTickPlayer();
      }
      tickPlayerRef.current?.play();
    } catch (_) { }
    if (typeof window !== "undefined" && "vibrate" in navigator) {
      try { navigator.vibrate(10); } catch (_) { }
    }
    const doApply = () => {
      setThemeMode(mode);
      let isDark = false;
      if (mode === "system") {
        isDark = typeof window !== "undefined" && window.matchMedia("(prefers-color-scheme: dark)").matches;
      } else {
        isDark = mode === "dark";
      }
      setDark(isDark);
      document.documentElement.classList.toggle("dark", isDark);
      document.documentElement.classList.toggle("light", !isDark);
      document.documentElement.dataset.theme = isDark ? "dark" : "light";
      document.documentElement.style.colorScheme = isDark ? "dark" : "light";
      try {
        localStorage.setItem("leadmagnets-theme-mode", mode);
        localStorage.setItem("leadmagnets-theme", isDark ? "dark" : "light");
      } catch (_) { }
      window.dispatchEvent(new CustomEvent("leadmagnets-theme-changed", { detail: { isDark } }));
    };

    if (event) {
      toggleThemeWithRipple(event, doApply);
    } else {
      doApply();
    }
  };

  const openGmailCompose = (type: "bug" | "feature") => {
    const email = "info@bdatechnologies.com";
    const subject = type === "bug" ? "[Bug Report] Issue on Funnels" : "[Feature Request] Suggestion for Funnels";
    const body = type === "bug"
      ? `Hi Support Team,\r\n\r\nI encountered the following issue:\r\n\r\n`
      : `Hi Support Team,\r\n\r\nI would like to request the following feature:\r\n\r\n`;

    const gmailUrl = `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(email)}&su=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
    if (typeof window !== "undefined") {
      const win = window.open(gmailUrl, "_blank", "noopener,noreferrer");
      if (!win) {
        window.location.href = `mailto:${email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
      }
    }
  };

  const [isLoggingOut, setIsLoggingOut] = useState(false);

  // Periodic breathing animation on mobile for Sign out button:
  // When the mobile drawer or profile menu is open, pulse the logout icon every ~2.5s
  // so the user sees the animated door & arrow without needing a hover cursor.
  useEffect(() => {
    if (!isMobile || isLoggingOut) return;
    if (!menuOpen && !showProfileMenu) return;

    // Small delay after menu opens so entrance transition settles first
    const initialTimer = setTimeout(() => {
      if (menuOpen) mobileLogoutIconRef.current?.startAnimation();
      if (showProfileMenu) logoutIconRef.current?.startAnimation();
    }, 600);

    const interval = setInterval(() => {
      if (typeof document !== "undefined" && document.visibilityState === "visible") {
        if (menuOpen) mobileLogoutIconRef.current?.startAnimation();
        if (showProfileMenu) logoutIconRef.current?.startAnimation();
      }
    }, 2400);

    return () => {
      clearTimeout(initialTimer);
      clearInterval(interval);
    };
  }, [isMobile, menuOpen, showProfileMenu, isLoggingOut]);

  const dismissSheet = useCallback((callback: () => void) => {
    setShowDrawerProfileMenu(false);
    setTimeout(callback, 240);
  }, []);

  const handleLogout = async () => {
    if (isLoggingOut) return;
    setIsLoggingOut(true);

    try {
      window.Libredesk?.logout?.();
    } catch (_) {}
    resetInstaFlowUser();

    if (typeof window !== "undefined") {
      try {
        const lastMethod = localStorage.getItem("leadmagnets_last_auth_method");
        const lastEmail = localStorage.getItem("leadmagnets_last_auth_email") || localStorage.getItem("currentUserEmail");
        const themeMode = localStorage.getItem("leadmagnets-theme-mode");
        const theme = localStorage.getItem("leadmagnets-theme");

        localStorage.clear();
        sessionStorage.clear();

        // Restore non-sensitive device preferences so "Last used" and theme stay active
        if (lastMethod) localStorage.setItem("leadmagnets_last_auth_method", lastMethod);
        if (lastEmail) localStorage.setItem("leadmagnets_last_auth_email", lastEmail);
        if (themeMode) localStorage.setItem("leadmagnets-theme-mode", themeMode);
        if (theme) localStorage.setItem("leadmagnets-theme", theme);
      } catch (_) { }
    }

    try {
      await fetch("/api/auth/logout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        cache: "no-store",
      });
    } catch (_) { }

    try {
      await signOut({ callbackUrl: "/login", redirect: false });
    } catch (_) { }

    if (typeof window !== "undefined") {
      window.location.replace("/login");
    }
  };

  const [mounted, setMounted] = useState(false);
  const [avatarError, setAvatarError] = useState(false);
  const [navigatingTarget, setNavigatingTarget] = useState<string | null>(null);
  const [isAuthenticated, setIsAuthenticated] = useState<boolean | null>(null);
  const [hoveredProfileMenuKey, setHoveredProfileMenuKey] = useState<string | null>(null);

  useEffect(() => {
    setNavigatingTarget(null);
  }, [pathname]);

  useEffect(() => {
    setMounted(true);
    if (typeof window !== "undefined") {
      const savedMode = (localStorage.getItem("leadmagnets-theme-mode") as "light" | "dark" | "system") || "system";
      setThemeMode(savedMode);
    }
    setDark(typeof document !== "undefined" && document.documentElement.classList.contains("dark"));

    const loaded = loadAccount();
    if (loaded) {
      setCurrentAccount(loaded);
    }

    const handleAccountUpdate = () => {
      const loaded = loadAccount();
      if (loaded) {
        setCurrentAccount(loaded);
        setAvatarError(false);
      }
    };

    const handleOpenHelpTopic = (e: Event) => {
      const customEvent = e as CustomEvent;
      if (customEvent.detail?.topic) {
        setSelectedTopic(customEvent.detail.topic);
      } else {
        setSelectedTopic("Account settings");
      }
      setShowHelp(true);
    };

    if (typeof window !== "undefined") {
      window.addEventListener("accountUpdated", handleAccountUpdate);
      window.addEventListener("storage", handleAccountUpdate);
      window.addEventListener("openHelpTopic", handleOpenHelpTopic);
    }

    if (typeof window !== "undefined") {
      const activeEmail = localStorage.getItem("currentUserEmail");
      const activeAccount = loadAccount();
      if (!isSessionValid() || !activeEmail || !activeAccount) {
        // Verify HTTP-Only cookie as fallback
        fetch("/api/auth/me")
          .then((res) => res.json())
          .then((data) => {
            if (data.authenticated && data.email && !data.suspended) {
              localStorage.setItem("currentUserEmail", data.email);
              localStorage.setItem("leadmagnets_last_auth_email", data.email);
              setSessionExpiry(7);
              if (data.user) {
                localStorage.setItem("currentUserAccount", JSON.stringify(data.user));
                setCurrentAccount(data.user);
                setAvatarError(false);
              }
              setIsAuthenticated(true);
            } else {
              setIsAuthenticated(false);
              ejectSuspendedOrExpired(data.suspended === true);
            }
          })
          .catch(() => {
            setIsAuthenticated(false);
            ejectSuspendedOrExpired();
          });
        return;
      } else {
        setIsAuthenticated(true);
        // Stale-While-Revalidate: verify with server in background on every mount/refresh
        fetch("/api/auth/me", { cache: "no-store" })
          .then((res) => res.json())
          .then((data) => {
            if (!data.authenticated || data.suspended) {
              setIsAuthenticated(false);
              ejectSuspendedOrExpired(data.suspended === true);
            }
          })
          .catch(() => {});
      }
    }

    return () => {
      if (typeof window !== "undefined") {
        window.removeEventListener("accountUpdated", handleAccountUpdate);
        window.removeEventListener("storage", handleAccountUpdate);
        window.removeEventListener("openHelpTopic", handleOpenHelpTopic);
      }
    };
  }, [pathname, router]);

  const [onboardingStatus, setOnboardingStatus] = useState<OnboardingStatus | null>(null);

  const refreshOnboarding = useCallback(() => {
    const p = loadPages();
    const s = loadSequences();
    const a = loadAccount() || currentAccount;
    const i = loadIntegrations();
    setOnboardingStatus(computeOnboardingStatus({ pages: p, sequences: s, account: a, integrations: i }));
  }, [currentAccount]);

  useEffect(() => {
    refreshOnboarding();

    const handleStorage = (e: StorageEvent) => {
      if (
        e.key === "currentUserPages" ||
        e.key === "currentUserAccount" ||
        e.key === "currentUserSequences" ||
        e.key === "currentUserIntegrations" ||
        e.key === "leadmagnets_last_sync"
      ) {
        refreshOnboarding();
      }
    };

    window.addEventListener("storage", handleStorage);

    let bc: BroadcastChannel | null = null;
    try {
      if ("BroadcastChannel" in window) {
        bc = new BroadcastChannel("leadmagnets_live_sync");
        bc.onmessage = () => {
          refreshOnboarding();
        };
      }
    } catch (_) { }

    return () => {
      window.removeEventListener("storage", handleStorage);
      if (bc) bc.close();
    };
  }, [refreshOnboarding]);

  const computedNav = useMemo(() => {
    const showGetStarted = onboardingStatus !== null && !onboardingStatus.isAllCompleted;
    const isSuperAdmin = (currentAccount?.role ?? account?.role) === "super_admin";

    let list = showGetStarted
      ? [{ href: "/dashboard/get-started", label: "Get Started", icon: Rocket, badge: onboardingStatus ? `${onboardingStatus.completedCount}/${onboardingStatus.totalCount}` : undefined } as { href: string; label: string; icon: any; isModal?: boolean; badge?: string }, ...baseNavItems]
      : [...baseNavItems];

    if (isSuperAdmin) {
      list = [...list, { href: "/admin", label: "Super Admin", icon: ShieldCheck }];
    }

    return list;
  }, [onboardingStatus, currentAccount, account]);

  const isCurrentLockedPdf = useMemo(() => {
    if (typeof window === "undefined") return false;
    if (!pathname.startsWith("/dashboard/leadmagnets/")) return false;
    try {
      const id = pathname.split("/")[3];
      const sp = new URLSearchParams(window.location.search);
      if (sp.get("type") === "locked-pdf") return true;
      if (id) {
        const p = loadPages().find((item) => item.id === id);
        if (p && (p.template === "locked-pdf" || (p.pdfPages && p.pdfPages.length > 0))) return true;
      }
    } catch (_) { }
    return false;
  }, [pathname]);

  const rawAccount = currentAccount || account;
  const activeEmail = (typeof window !== "undefined" ? localStorage.getItem("currentUserEmail") : null) || rawAccount?.email || "";
  const displayAccount = {
    name: rawAccount?.name || "User",
    email: activeEmail,
    plan: rawAccount?.plan || "Free",
    brandColor: rawAccount?.brandColor || "#0066B2",
    avatar: rawAccount?.avatar || null,
  };

  useEffect(() => {
    setAvatarError(false);
  }, [displayAccount.avatar]);

  // Presence heartbeat (100% in-memory Redis, works on both localhost & production)
  useEffect(() => {
    if (!pathname || !pathname.startsWith("/dashboard")) return;

    const ping = () => {
      if (typeof document !== "undefined" && document.visibilityState === "hidden") return;
      fetch("/api/user-presence", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ page: pathname }),
      })
        .then(async (res) => {
          if (res.status === 401) {
            const data = await res.json().catch(() => ({}));
            setIsAuthenticated(false);
            ejectSuspendedOrExpired(data.suspended !== false);
          }
        })
        .catch(() => {});
    };

    ping();
    const interval = setInterval(ping, 30_000);

    const onVisibilityChange = () => {
      if (typeof document !== "undefined" && document.visibilityState === "visible") {
        ping();
      }
    };
    document.addEventListener("visibilitychange", onVisibilityChange);

    return () => {
      clearInterval(interval);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [pathname]);

  const sidebarContextValue = useMemo(
    () => ({ isCollapsed, toggleSidebar, setIsCollapsed }),
    [isCollapsed, toggleSidebar]
  );

  if (mounted && isAuthenticated === false) {
    return null;
  }

  if (isAuthenticated === null) {
    return (
      <div className="flex h-screen w-screen items-center justify-center bg-white dark:bg-[#0a0a0a]">
        <div className="h-6 w-6 animate-spin rounded-full border-2 border-[#0066B2] border-t-transparent" />
      </div>
    );
  }

  return (
    <SidebarContext.Provider value={sidebarContextValue}>
      <ExpandableScreen
        isOpen={showHelp}
        onOpenChange={(open) => {
          setShowHelp(open);
          if (!open) setTimeout(() => setSelectedTopic(null), 320);
        }}
        layoutId="sidebar-help-card"
        triggerRadius="8px"
        contentRadius="20px"
      >
        <div className="dashboard-canvas flex min-h-screen relative w-full max-w-full">

          {/* Desktop Fixed Sidebar Spacer (preserves layout flow width) */}
          <motion.div
            animate={{ width: isCollapsed ? 68 : 232 }}
            transition={{ type: "spring", stiffness: 520, damping: 38, mass: 0.5 }}
            className="hidden md:block shrink-0"
            aria-hidden="true"
          />

          {/* Desktop Fixed Sidebar (anchored to viewport, immune to scroll position or body scroll lock shifts) */}
          <motion.aside
            animate={{ width: isCollapsed ? 68 : 232 }}
            transition={{ type: "spring", stiffness: 520, damping: 38, mass: 0.5 }}
            className="shadow-sm hidden h-screen shrink-0 flex-col border-r border-[#E0EDFB] bg-[#F0F7FF] text-zinc-900 fixed left-0 top-0 bottom-0 md:flex z-40 dark:border-white/[0.08] dark:bg-[#171717] dark:text-zinc-400 overflow-visible select-none"
          >
            {/* Header & Logo Area */}
            <div className={`flex shrink-0 items-center ${isCollapsed ? "justify-center px-2" : "justify-between px-3.5"} pt-3.5 pb-2 h-16 relative`}>
              <Link
                href="/dashboard"
                aria-label="Dashboard"
                className={`flex items-center group relative h-10 rounded-xl focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0066B2] ${isCollapsed ? "w-10 justify-center" : ""}`}
                title={isCollapsed ? "Dashboard" : undefined}
              >
                <AnimatePresence mode="wait" initial={false}>
                  {isCollapsed ? (
                    <motion.div
                      key="collapsed-logo"
                      initial={{ opacity: 0, scale: 0.85 }}
                      animate={{ opacity: 1, scale: 1 }}
                      exit={{ opacity: 0, scale: 0.85 }}
                      transition={{ duration: 0.15 }}
                      className="flex items-center justify-center w-10 h-10"
                    >
                      <BrandLogo collapsed={true} height="h-7" />
                    </motion.div>
                  ) : (
                    <motion.div
                      key="expanded-logo"
                      initial={{ opacity: 0, x: -6 }}
                      animate={{ opacity: 1, x: 0 }}
                      exit={{ opacity: 0, x: -6 }}
                      transition={{ duration: 0.15 }}
                      className="flex items-center h-9 max-w-[140px] overflow-hidden"
                    >
                      <BrandLogo collapsed={false} height="h-7" />
                    </motion.div>
                  )}
                </AnimatePresence>
              </Link>

              {/* Toggle Collapse / Expand Button */}
              <AnimatePresence mode="wait" initial={false}>
                {!isCollapsed ? (
                  <motion.button
                    key="sidebar-collapse-btn"
                    type="button"
                    onClick={toggleSidebar}
                    title="Collapse sidebar (⌘B)"
                    initial={{ opacity: 0, scale: 0.9 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.9 }}
                    transition={{ duration: 0.15, ease: [0.16, 1, 0.3, 1] }}
                    className="group flex h-8 w-8 items-center justify-center rounded-lg text-zinc-400 hover:text-zinc-800 hover:bg-[#E2F0FD] dark:text-zinc-400 dark:hover:text-white dark:hover:bg-zinc-800/80 transition-colors duration-150 active:scale-95 cursor-pointer transform-gpu"
                    aria-label="Collapse sidebar"
                  >
                    <PanelLeftClose className="h-4 w-4 transition-transform duration-150 group-hover:-translate-x-0.5" />
                  </motion.button>
                ) : (
                  <motion.button
                    key="sidebar-expand-btn"
                    type="button"
                    onClick={toggleSidebar}
                    title="Expand sidebar (⌘B)"
                    initial={{ opacity: 0, scale: 0.85 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.85 }}
                    transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                    className="group absolute -right-3.5 top-4.5 z-[70] flex h-7 w-7 items-center justify-center rounded-full bg-white dark:bg-[#171717] border border-zinc-200/90 dark:border-white/10 shadow-[0_2px_8px_rgba(0,0,0,0.12)] dark:shadow-[0_2px_12px_rgba(0,0,0,0.5)] text-zinc-500 hover:text-zinc-900 dark:text-zinc-300 dark:hover:text-white hover:bg-[#E2F0FD] dark:hover:bg-white/10 hover:border-zinc-300 dark:hover:border-white/20 hover:shadow-md transition-colors duration-150 cursor-pointer active:scale-95 transform-gpu before:absolute before:-inset-1 before:content-[''] before:rounded-full"
                    aria-label="Expand sidebar"
                  >
                    <PanelLeftOpen className="h-3.5 w-3.5 transition-transform duration-150 group-hover:translate-x-0.5" />
                  </motion.button>
                )}
              </AnimatePresence>
            </div>

            {/* Nav Items */}
            <nav
              className={`flex-1 space-y-1 px-2 mt-3 ${isCollapsed ? "overflow-visible" : "overflow-y-auto overflow-x-hidden scrollbar-none"
                }`}
              aria-label="Dashboard"
              onMouseLeave={() => setHoveredNavHref(null)}
            >
              {computedNav.map((item) => {
                const active = activeNavHref
                  ? item.href === activeNavHref
                  : item.href === "/dashboard"
                    ? pathname === "/dashboard"
                    : item.href === "/dashboard/locked-pdf"
                      ? (pathname === "/dashboard/locked-pdf" || isCurrentLockedPdf)
                      : item.href === "/dashboard/landing-page"
                        ? (!isCurrentLockedPdf && (pathname === "/dashboard/landing-page" || pathname === "/dashboard/leadmagnets" || pathname.startsWith("/dashboard/leadmagnets/")))
                        : (pathname === item.href || (item.href !== "/dashboard" && item.href !== "/dashboard/landing-page" && item.href !== "/dashboard/locked-pdf" && pathname.startsWith(`${item.href}/`)));
                const isHovered = hoveredNavHref === item.href; if (item.isModal) {
                  return (
                    <div
                      key={item.href}
                      className="relative group flex items-center justify-center"
                      onMouseEnter={() => setHoveredNavHref(item.href)}
                    >
                      <ExpandableScreenTrigger className="w-full">
                        <motion.button
                          type="button"
                          whileTap={{ scale: 0.95 }}
                          transition={{ type: "spring", stiffness: 600, damping: 28 }}
                          className={`relative flex items-center rounded-xl font-medium transition-colors cursor-pointer text-zinc-600 dark:text-zinc-400 dark:hover:text-white ${isCollapsed
                            ? "h-10 w-10 mx-auto justify-center"
                            : "w-full gap-2.5 px-2.5 py-2 text-sm"
                            }`}
                        >
                          {isHovered && (
                            <motion.div
                              layoutId="leftPanelHoverPill"
                              transition={{ type: "spring", stiffness: 800, damping: 38, mass: 0.2 }}
                              className="absolute inset-0 rounded-xl bg-[#E2F0FD] dark:bg-white/5"
                            />
                          )}
                          <item.icon
                            className={`shrink-0 relative z-10 text-zinc-500 group-hover:text-zinc-900 dark:text-zinc-400 dark:group-hover:text-white ${isCollapsed ? "h-4.5 w-4.5" : "h-4 w-4"
                              }`}
                            aria-hidden="true"
                          />
                          {!isCollapsed && (
                            <span className="flex-1 text-left relative z-10 flex items-center justify-between whitespace-nowrap overflow-hidden">
                              <span className="truncate">{item.label}</span>
                              {item.badge && (
                                <span className="text-[10px] font-bold px-1.5 py-0.2 rounded-full bg-[#0066B2]/10 text-[#0066B2] dark:bg-[#38BDF8]/15 dark:text-[#38BDF8]">
                                  {item.badge}
                                </span>
                              )}
                            </span>
                          )}
                        </motion.button>
                      </ExpandableScreenTrigger>

                      {/* Apple-grade Collapsed Floating Tooltip with Translucent Frosted Glass */}
                      <AnimatePresence>
                        {isCollapsed && isHovered && (
                          <div className="absolute left-full ml-3.5 top-1/2 -translate-y-1/2 z-[100] pointer-events-none flex items-center">
                            <motion.div
                              layoutId="collapsedNavFloatingTooltip"
                              initial={{ opacity: 0, x: -6, scale: 0.95 }}
                              animate={{ opacity: 1, x: 0, scale: 1 }}
                              exit={{ opacity: 0, x: -4, scale: 0.95, transition: { duration: 0.06 } }}
                              transition={{ type: "spring", stiffness: 850, damping: 38, mass: 0.2 }}
                              className="relative flex items-center gap-2 px-3 py-1.5 rounded-xl bg-white/80 text-zinc-900 text-xs font-semibold border border-zinc-200/90 shadow-[0_10px_25px_-4px_rgba(0,0,0,0.15)] dark:bg-[#171717]/95 dark:text-zinc-100 dark:border-white/10 dark:shadow-[0_12px_32px_-4px_rgba(0,0,0,0.6)] whitespace-nowrap backdrop-blur-xl transform-gpu will-change-transform"
                            >
                              {/* Micro Arrow Pointer */}
                              <div className="absolute -left-1 top-1/2 -translate-y-1/2 w-2 h-2 rotate-45 bg-white/80 border-l border-b border-zinc-200/90 dark:bg-[#171717]/95 dark:border-white/10" />
                              <motion.div
                                key={item.label}
                                initial={{ opacity: 0.5, y: 1 }}
                                animate={{ opacity: 1, y: 0 }}
                                exit={{ opacity: 0, y: -1 }}
                                transition={{ duration: 0.06 }}
                                className="relative z-10 flex items-center gap-2"
                              >
                                <span>{item.label}</span>
                                {item.badge && (
                                  <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-md bg-[#0066B2]/20 text-[#0066B2] dark:bg-[#38BDF8]/20 dark:text-[#38BDF8] border border-[#0066B2]/30 dark:border-[#38BDF8]/30">
                                    {item.badge}
                                  </span>
                                )}
                              </motion.div>
                            </motion.div>
                          </div>
                        )}
                      </AnimatePresence>
                    </div>
                  );
                }

                return (
                  <div
                    key={item.href}
                    className="relative group flex items-center justify-center"
                    onMouseEnter={() => setHoveredNavHref(item.href)}
                  >
                    <motion.div
                      className={isCollapsed ? "w-10 h-10 flex items-center justify-center" : "w-full"}
                      whileTap={{ scale: 0.95 }}
                      transition={{ type: "spring", stiffness: 600, damping: 28 }}
                    >
                      <Link
                        href={item.href}
                        className={`relative flex items-center rounded-xl font-medium transition-colors cursor-pointer ${isCollapsed
                          ? "h-10 w-10 mx-auto justify-center"
                          : "w-full gap-2.5 px-2.5 py-2 text-sm"
                          } ${active
                            ? "text-white font-bold dark:text-white"
                            : "text-zinc-600 dark:text-zinc-400 dark:hover:text-white"
                          }`}
                        onClick={(e) => {
                          if (pathname !== item.href) {
                            e.preventDefault();
                            router.push(item.href);
                          }
                        }}
                      >
                        {/* Active Page Solid Pill */}
                        {active && (
                          <motion.div
                            layoutId="leftPanelActivePill"
                            transition={{ type: "spring", stiffness: 600, damping: 34 }}
                            className="absolute inset-0 rounded-xl bg-[#0066B2] shadow-xs dark:bg-[#0066B2]/20 dark:border dark:border-[#0066B2]/40"
                          />
                        )}
                        {/* Hover Morphing Pill */}
                        {!active && isHovered && (
                          <motion.div
                            layoutId="leftPanelHoverPill"
                            transition={{ type: "spring", stiffness: 800, damping: 38, mass: 0.2 }}
                            className="absolute inset-0 rounded-xl bg-[#E2F0FD] dark:bg-white/5"
                          />
                        )}
                        <item.icon
                          className={`shrink-0 relative z-10 ${active
                            ? "text-white"
                            : "text-zinc-500 group-hover:text-zinc-900 dark:text-zinc-400 dark:group-hover:text-white"
                            } ${isCollapsed ? "h-4.5 w-4.5" : "h-4 w-4"}`}
                          aria-hidden="true"
                        />
                        {!isCollapsed && (
                          <span className="flex-1 relative z-10 flex items-center justify-between whitespace-nowrap overflow-hidden">
                            <span className="truncate">{item.label}</span>
                            {item.badge && (
                              <span
                                className={`text-[10px] font-bold px-1.5 py-0.5 rounded-md ${active
                                  ? "bg-white/20 text-white"
                                  : "bg-[#0066B2]/10 text-[#0066B2] dark:bg-[#38BDF8]/15 dark:text-[#38BDF8]"
                                  }`}
                              >
                                {item.badge}
                              </span>
                            )}
                          </span>
                        )}
                        {/* Collapsed badge dot */}
                        {isCollapsed && item.badge && !active && (
                          <span className="absolute top-1.5 right-1.5 h-2 w-2 rounded-full bg-[#0066B2] dark:bg-[#38BDF8] ring-2 ring-white dark:ring-[#171717]" />
                        )}
                      </Link>
                    </motion.div>

                    {/* Apple-grade Collapsed Floating Tooltip with Translucent Frosted Glass */}
                    <AnimatePresence>
                      {isCollapsed && isHovered && (
                        <div className="absolute left-full ml-3.5 top-1/2 -translate-y-1/2 z-[100] pointer-events-none flex items-center">
                          <motion.div
                            layoutId="collapsedNavFloatingTooltip"
                            initial={{ opacity: 0, x: -6, scale: 0.95 }}
                            animate={{ opacity: 1, x: 0, scale: 1 }}
                            exit={{ opacity: 0, x: -4, scale: 0.95, transition: { duration: 0.06 } }}
                            transition={{ type: "spring", stiffness: 850, damping: 38, mass: 0.2 }}
                            className="relative flex items-center gap-2 px-3 py-1.5 rounded-xl bg-white/80 text-zinc-900 text-xs font-semibold border border-zinc-200/90 shadow-[0_10px_25px_-4px_rgba(0,0,0,0.15)] dark:bg-[#171717]/95 dark:text-zinc-100 dark:border-white/10 dark:shadow-[0_12px_32px_-4px_rgba(0,0,0,0.6)] whitespace-nowrap backdrop-blur-xl transform-gpu will-change-transform"
                          >
                            {/* Micro Arrow Pointer */}
                            <div className="absolute -left-1 top-1/2 -translate-y-1/2 w-2 h-2 rotate-45 bg-white/80 border-l border-b border-zinc-200/90 dark:bg-[#171717]/95 dark:border-white/10" />
                            <motion.div
                              key={item.label}
                              initial={{ opacity: 0.5, y: 1 }}
                              animate={{ opacity: 1, y: 0 }}
                              exit={{ opacity: 0, y: -1 }}
                              transition={{ duration: 0.06 }}
                              className="relative z-10 flex items-center gap-2"
                            >
                              <span>{item.label}</span>
                              {item.badge && (
                                <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-md bg-[#0066B2]/20 text-[#0066B2] dark:bg-[#38BDF8]/20 dark:text-[#38BDF8] border border-[#0066B2]/30 dark:border-[#38BDF8]/30">
                                  {item.badge}
                                </span>
                              )}
                            </motion.div>
                          </motion.div>
                        </div>
                      )}
                    </AnimatePresence>
                  </div>
                );
              })}
            </nav>

            {/* Bottom Profile Section */}
            <div className={`px-2 pt-1.5 pb-2 border-t border-[#E0EDFB]/60 dark:border-white/5 overflow-visible ${isCollapsed ? "flex justify-center" : ""}`}>
              <div ref={profileMenuRef} className="relative w-full overflow-visible">
                {/* Profile Popover Menu */}
                <AnimatePresence>
                  {showProfileMenu && (
                    <motion.div
                      initial={isCollapsed ? { opacity: 0, scale: 0.95, x: -8 } : { opacity: 0, scale: 0.95, y: 4 }}
                      animate={{ opacity: 1, scale: 1, x: 0, y: 0 }}
                      exit={isCollapsed ? { opacity: 0, scale: 0.95, x: -8 } : { opacity: 0, scale: 0.95, y: 4 }}
                      transition={{ duration: 0.15, ease: [0.16, 1, 0.3, 1] }}
                      style={{ transformOrigin: isCollapsed ? "bottom left" : "bottom left" }}
                      className={`absolute rounded-2xl border border-zinc-200/80 bg-white/95 p-1.5 shadow-2xl backdrop-blur-md z-[100] text-zinc-900 flex flex-col gap-0.5 dark:border-white/10 dark:bg-[#171717]/95 dark:text-white dark:shadow-[0_12px_36px_-6px_rgba(0,0,0,0.6),0_0_0_1px_rgba(255,255,255,0.06)] ${isCollapsed ? "w-56 left-full bottom-0 ml-3.5" : "w-full bottom-full mb-2 left-0"
                        }`}
                      onClick={(e) => e.stopPropagation()}
                    >
                      {/* Theme Switcher Segmented Control */}
                      <div className="relative flex items-center justify-between p-1 bg-zinc-100/90 dark:bg-zinc-900/80 rounded-xl border border-zinc-200/80 dark:border-zinc-800/90 mb-1 select-none">
                        {(["light", "dark", "system"] as const).map((mode) => {
                          const Icon = mode === "light" ? Sun : mode === "dark" ? Moon : Monitor;
                          const isActive = themeMode === mode;
                          return (
                            <button
                              key={mode}
                              type="button"
                              title={`${mode.charAt(0).toUpperCase() + mode.slice(1)} mode`}
                              onClick={(e) => applyThemeMode(mode, e)}
                              className={`relative flex-1 flex items-center justify-center py-1.5 text-xs font-medium transition-colors duration-150 cursor-pointer z-10 ${isActive
                                ? mode === "light"
                                  ? "text-amber-500 font-semibold"
                                  : mode === "dark"
                                    ? "text-sky-400 dark:text-zinc-100 font-semibold"
                                    : "text-zinc-900 dark:text-white font-semibold"
                                : "text-zinc-500 hover:text-zinc-800 dark:text-zinc-400 dark:hover:text-zinc-200"
                                }`}
                            >
                              {isActive && (
                                <motion.div
                                  layoutId="activeThemePillSidebar"
                                  transition={{ type: "spring", stiffness: 450, damping: 35 }}
                                  className="absolute inset-0.5 bg-white dark:bg-white/10 rounded-[9px] shadow-sm border border-black/[0.04] dark:border-white/[0.08]"
                                />
                              )}
                              <span className="relative z-10 flex items-center justify-center">
                                <Icon className="h-3.5 w-3.5" strokeWidth={1.85} />
                              </span>
                            </button>
                          );
                        })}
                      </div>

                      <div onMouseLeave={() => setHoveredProfileMenuKey(null)} className="flex flex-col gap-0.5">
                        {/* Account / User Section */}
                        <motion.button
                          type="button"
                          whileTap={{ scale: 0.97 }}
                          transition={{ type: "spring", stiffness: 600, damping: 28 }}
                          onMouseEnter={() => setHoveredProfileMenuKey("account")}
                          onClick={() => {
                            setShowProfileMenu(false);
                            router.push("/dashboard/settings");
                          }}
                          className="relative flex items-center gap-2.5 rounded-[10px] px-2.5 py-2 text-left text-xs font-medium text-zinc-600 transition-colors w-full dark:text-zinc-400 dark:hover:text-white cursor-pointer"
                        >
                          {hoveredProfileMenuKey === "account" && (
                            <motion.div
                              layoutId="profileMenuHoverPill"
                              transition={{ type: "spring", stiffness: 500, damping: 32 }}
                              className="absolute inset-0 rounded-[10px] bg-[#E2F0FD] dark:bg-zinc-800/80"
                            />
                          )}
                          <span className="relative z-10 flex h-4 w-4 shrink-0 items-center justify-center">
                            <User className="h-4 w-4 text-zinc-500 dark:text-zinc-400" strokeWidth={1.85} />
                          </span>
                          <span className="relative z-10">Account</span>
                        </motion.button>

                        {/* Semantic Divider between Account and Support */}
                        <div className="my-1 border-t border-zinc-100 dark:border-zinc-800/70" />

                        {/* Support & Feedback Section */}
                        <motion.button
                          type="button"
                          whileTap={{ scale: 0.97 }}
                          transition={{ type: "spring", stiffness: 600, damping: 28 }}
                          onMouseEnter={() => setHoveredProfileMenuKey("help")}
                          onClick={() => {
                            setShowProfileMenu(false);
                            setShowHelp(true);
                          }}
                          className="relative flex items-center gap-2.5 rounded-[10px] px-2.5 py-2 text-left text-xs font-medium text-zinc-600 transition-colors w-full dark:text-zinc-400 dark:hover:text-white cursor-pointer"
                        >
                          {hoveredProfileMenuKey === "help" && (
                            <motion.div
                              layoutId="profileMenuHoverPill"
                              transition={{ type: "spring", stiffness: 500, damping: 32 }}
                              className="absolute inset-0 rounded-[10px] bg-[#E2F0FD] dark:bg-zinc-800/80"
                            />
                          )}
                          <span className="relative z-10 flex h-4 w-4 shrink-0 items-center justify-center">
                            <CircleHelp className="h-4 w-4 text-zinc-500 dark:text-zinc-400" strokeWidth={1.85} />
                          </span>
                          <span className="relative z-10">Help</span>
                        </motion.button>

                        <motion.button
                          type="button"
                          whileTap={{ scale: 0.97 }}
                          transition={{ type: "spring", stiffness: 600, damping: 28 }}
                          onMouseEnter={() => setHoveredProfileMenuKey("bug")}
                          onClick={() => {
                            openGmailCompose("bug");
                            setShowProfileMenu(false);
                          }}
                          className="relative flex items-center gap-2.5 rounded-[10px] px-2.5 py-2 text-left text-xs font-medium text-zinc-600 transition-colors w-full dark:text-zinc-400 dark:hover:text-white cursor-pointer"
                        >
                          {hoveredProfileMenuKey === "bug" && (
                            <motion.div
                              layoutId="profileMenuHoverPill"
                              transition={{ type: "spring", stiffness: 500, damping: 32 }}
                              className="absolute inset-0 rounded-[10px] bg-[#E2F0FD] dark:bg-zinc-800/80"
                            />
                          )}
                          <span className="relative z-10 flex h-4 w-4 shrink-0 items-center justify-center">
                            <Bug className="h-4 w-4 text-zinc-500 dark:text-zinc-400" strokeWidth={1.85} />
                          </span>
                          <span className="relative z-10">Report a bug</span>
                        </motion.button>

                        <motion.button
                          type="button"
                          whileTap={{ scale: 0.97 }}
                          transition={{ type: "spring", stiffness: 600, damping: 28 }}
                          onMouseEnter={() => setHoveredProfileMenuKey("feature")}
                          onClick={() => {
                            openGmailCompose("feature");
                            setShowProfileMenu(false);
                          }}
                          className="relative flex items-center gap-2.5 rounded-[10px] px-2.5 py-2 text-left text-xs font-medium text-zinc-600 transition-colors w-full dark:text-zinc-400 dark:hover:text-white cursor-pointer"
                        >
                          {hoveredProfileMenuKey === "feature" && (
                            <motion.div
                              layoutId="profileMenuHoverPill"
                              transition={{ type: "spring", stiffness: 500, damping: 32 }}
                              className="absolute inset-0 rounded-[10px] bg-[#E2F0FD] dark:bg-zinc-800/80"
                            />
                          )}
                          <span className="relative z-10 flex h-4 w-4 shrink-0 items-center justify-center">
                            <Sparkles className="h-4 w-4 text-zinc-500 dark:text-zinc-400" strokeWidth={1.85} />
                          </span>
                          <span className="relative z-10">Request a feature</span>
                        </motion.button>
                      </div>

                      {/* Divider before Destructive Action */}
                      <div className="my-1 border-t border-zinc-100 dark:border-zinc-800/70" />

                      <motion.button
                        type="button"
                        disabled={isLoggingOut}
                        whileTap={{ scale: 0.97 }}
                        transition={{ type: "spring", stiffness: 600, damping: 28 }}
                        onMouseEnter={() => logoutIconRef.current?.startAnimation()}
                        onMouseLeave={() => logoutIconRef.current?.stopAnimation()}
                        onClick={() => {
                          setShowProfileMenu(false);
                          handleLogout();
                        }}
                        className="flex items-center gap-2.5 rounded-[10px] px-2.5 py-2 text-left text-xs font-medium text-rose-600 hover:bg-rose-50/80 transition-colors w-full dark:text-rose-400 dark:hover:bg-rose-950/30 cursor-pointer disabled:opacity-50"
                      >
                        <span className="flex h-4 w-4 shrink-0 items-center justify-center">
                          {isLoggingOut ? (
                            <Loader2 className="h-4 w-4 animate-spin text-rose-500" />
                          ) : (
                            <LogoutIcon ref={logoutIconRef} size={16} strokeWidth={1.85} color="currentColor" />
                          )}
                        </span>
                        <span>{isLoggingOut ? "Signing out..." : "Sign out"}</span>
                      </motion.button>
                    </motion.div>
                  )}
                </AnimatePresence>

                <button
                  data-tour="account-menu"
                  onClick={() => setShowProfileMenu(!showProfileMenu)}
                  title={isCollapsed ? `${displayAccount.name}` : undefined}
                  className={`flex items-center rounded-xl transition cursor-pointer hover:bg-[#E2F0FD] dark:hover:bg-white/5 ${isCollapsed
                    ? "h-10 w-10 mx-auto justify-center p-0"
                    : "w-full justify-between gap-2.5 p-2 text-left"
                    }`}
                >
                  {displayAccount.avatar && !avatarError ? (
                    <img
                      src={displayAccount.avatar}
                      alt={displayAccount.name}
                      referrerPolicy="no-referrer"
                      onError={() => setAvatarError(true)}
                      className="h-8 w-8 shrink-0 rounded-full object-cover border border-[#0066B2]/40"
                    />
                  ) : (
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#0066B2] text-xs font-extrabold text-white dark:bg-white dark:text-[#0066B2]" suppressHydrationWarning>
                      {mounted
                        ? (displayAccount.name.split(" ").map(n => n[0]).join("").slice(0, 2).toUpperCase() || displayAccount.name.charAt(0))
                        : (displayAccount.name.split(" ").map(n => n[0]).join("").slice(0, 2).toUpperCase() || "RK")}
                    </span>
                  )}
                  {!isCollapsed && (
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-bold text-zinc-900 leading-tight dark:text-white" suppressHydrationWarning>{displayAccount.name}</p>
                      <p className="truncate text-[10px] text-zinc-500 leading-tight mt-0.5 dark:text-zinc-400" suppressHydrationWarning>{displayAccount.email}</p>
                    </div>
                  )}
                </button>
              </div>
            </div>
          </motion.aside>

          <AnimatePresence>
            {menuOpen && (
              <div className="fixed inset-0 z-50 md:hidden">
                {/* Backdrop with fade and blur */}
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.22, ease: "easeInOut" }}
                  className="fixed inset-0 bg-black/45 backdrop-blur-sm"
                  onClick={() => setMenuOpen(false)}
                />

                {/* Apple-grade Spring Drawer Panel */}
                <motion.div
                  initial={{ x: "-100%" }}
                  animate={{ x: 0 }}
                  exit={{ x: "-100%" }}
                  transition={{ type: "spring", stiffness: 380, damping: 34, mass: 0.85 }}
                  className="relative z-10 flex h-full w-72 max-w-[85vw] flex-col bg-[#F0F7FF] dark:bg-[#171717] border-y border-r border-[#E0EDFB] dark:border-white/[0.08] rounded-r-3xl p-4 text-zinc-900 dark:text-zinc-400 shadow-2xl overflow-hidden"
                  onClick={(e) => e.stopPropagation()}
                >
                  <div className="mb-4 flex items-center justify-between pb-3">
                    <Link href="/dashboard" aria-label="Dashboard" onClick={() => setMenuOpen(false)}>
                      <BrandLogo height="h-9" />
                    </Link>
                    <button
                      aria-label="Close menu"
                      className="flex h-8 w-8 items-center justify-center rounded-full bg-zinc-200/70 hover:bg-zinc-300/80 text-zinc-600 hover:text-zinc-900 dark:bg-white/10 dark:hover:bg-white/20 dark:text-zinc-300 dark:hover:text-white transition-all active:scale-90 cursor-pointer"
                      onClick={() => setMenuOpen(false)}
                    >
                      <X className="h-4 w-4" strokeWidth={2.2} aria-hidden="true" />
                    </button>
                  </div>

                  {/* Navigation links */}
                  <nav className="flex-1 overflow-y-auto space-y-1.5 pr-1 no-scrollbar" aria-label="Dashboard">
                    {computedNav.map((item) => {
                      const active = activeNavHref
                        ? item.href === activeNavHref
                        : item.href === "/dashboard"
                          ? pathname === "/dashboard"
                          : item.href === "/dashboard/locked-pdf"
                            ? (pathname === "/dashboard/locked-pdf" || isCurrentLockedPdf)
                            : item.href === "/dashboard/landing-page"
                              ? (!isCurrentLockedPdf && (pathname === "/dashboard/landing-page" || pathname === "/dashboard/leadmagnets" || pathname.startsWith("/dashboard/leadmagnets/")))
                              : (pathname === item.href || (item.href !== "/dashboard" && item.href !== "/dashboard/landing-page" && item.href !== "/dashboard/locked-pdf" && pathname.startsWith(`${item.href}/`)));
                      if (item.isModal) {
                        return (
                          <button
                            key={item.href}
                            onClick={() => {
                              setMenuOpen(false);
                              setShowHelp(true);
                            }}
                            className="flex w-full items-center gap-2 rounded-lg px-2 py-2 text-sm font-medium transition text-zinc-600 hover:bg-[#E2F0FD] hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-[#0066B2]/15 dark:hover:text-white cursor-pointer"
                          >
                            <item.icon className="h-4 w-4 shrink-0 text-zinc-500 dark:text-zinc-400" aria-hidden="true" />
                            <span className="flex-1 text-left flex items-center justify-between">
                              <span>{item.label}</span>
                              {item.badge && (
                                <span className="text-[10px] font-bold px-1.5 py-0.2 rounded-full bg-[#0066B2]/10 text-[#0066B2] dark:bg-[#38BDF8]/15 dark:text-[#38BDF8]">
                                  {item.badge}
                                </span>
                              )}
                            </span>
                          </button>
                        );
                      }
                      return (
                        <div key={item.href}>
                          <Link
                            href={item.href}
                            onClick={(e) => {
                              setMenuOpen(false);
                              if (pathname !== item.href) {
                                e.preventDefault();
                                router.push(item.href);
                              }
                            }}
                            className={`flex items-center gap-2 rounded-lg px-2 py-2 text-sm font-medium transition cursor-pointer ${active
                              ? "bg-[#0066B2] text-white font-bold dark:bg-[#0066B2]/20 dark:text-[#38BDF8]"
                              : "text-zinc-600 hover:bg-[#E2F0FD] hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-[#0066B2]/15 dark:hover:text-white"
                              }`}
                          >
                            <item.icon className={`h-4 w-4 shrink-0 ${active ? "text-white dark:text-[#38BDF8]" : "text-zinc-500 dark:text-zinc-400"}`} aria-hidden="true" />
                            <span className="flex-1 flex items-center justify-between">
                              <span>{item.label}</span>
                              {item.badge && (
                                <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded-md ${active
                                  ? "bg-white/20 text-white"
                                  : "bg-[#0066B2]/10 text-[#0066B2] dark:bg-[#38BDF8]/15 dark:text-[#38BDF8]"
                                  }`}>
                                  {item.badge}
                                </span>
                              )}
                            </span>
                          </Link>
                        </div>
                      );
                    })}
                  </nav>

                  {/* Bottom Profile Section in Mobile Drawer */}
                  <div ref={mobileDrawerProfileMenuRef} className="pt-3 relative">
                    <button
                      type="button"
                      onClick={() => setShowDrawerProfileMenu(!showDrawerProfileMenu)}
                      className="flex w-full items-center justify-between gap-2.5 rounded-xl p-2 text-left hover:bg-[#E2F0FD] transition dark:hover:bg-[#25252A] cursor-pointer"
                    >
                      {displayAccount.avatar && !avatarError ? (
                        <img
                          src={displayAccount.avatar}
                          alt={displayAccount.name}
                          referrerPolicy="no-referrer"
                          onError={() => setAvatarError(true)}
                          className="h-8 w-8 shrink-0 rounded-full object-cover border border-[#0066B2]/40"
                        />
                      ) : (
                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#0066B2] text-xs font-extrabold text-white dark:bg-white dark:text-[#0066B2]">
                          {mounted
                            ? (displayAccount.name.split(" ").map(n => n[0]).join("").slice(0, 2).toUpperCase() || displayAccount.name.charAt(0))
                            : (displayAccount.name.split(" ").map(n => n[0]).join("").slice(0, 2).toUpperCase() || "RK")}
                        </span>
                      )}
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs font-bold text-zinc-900 leading-tight dark:text-white">{displayAccount.name}</p>
                        <p className="truncate text-[10px] text-zinc-500 leading-tight mt-0.5 dark:text-zinc-400">{displayAccount.email}</p>
                      </div>
                    </button>

                    {/* Apple-grade Mobile Bottom Action Sheet (Portaled to document.body) */}
                    {mounted && typeof document !== "undefined" && createPortal(
                      <AnimatePresence>
                        {showDrawerProfileMenu && (
                          <div data-bottom-sheet="true" className="fixed inset-0 z-[120] flex items-end justify-center pointer-events-auto">
                            {/* Native Apple-grade Dimmed Frosted Backdrop */}
                            <motion.div
                              initial={{ opacity: 0 }}
                              animate={{ opacity: 1 }}
                              exit={{ opacity: 0 }}
                              transition={{ duration: 0.22, ease: "easeOut" }}
                              onClick={() => setShowDrawerProfileMenu(false)}
                              className="fixed inset-0 bg-black/60 backdrop-blur-md cursor-pointer"
                            />

                            {/* Apple-style Bottom Sheet with Deep OLED Frosted Glass Surface */}
                            <motion.div
                              initial={{ y: "100%" }}
                              animate={{ y: 0 }}
                              exit={{ y: "100%" }}
                              transition={{ type: "spring", damping: 32, stiffness: 400, mass: 0.8 }}
                              className="relative z-10 w-full max-w-md rounded-t-[28px] bg-white/95 dark:bg-[#121214]/95 backdrop-blur-2xl border-t border-zinc-200/90 dark:border-white/[0.08] p-4 pt-3 pb-6 sm:pb-7 shadow-[0_-12px_40px_rgba(0,0,0,0.35)] dark:shadow-[0_-16px_50px_rgba(0,0,0,0.9)] overscroll-contain max-h-[82vh] overflow-y-auto touch-pan-y"
                              onClick={(e) => e.stopPropagation()}
                            >
                              {/* Grab Handle Pill */}
                              <div className="w-9 h-1 bg-zinc-300 dark:bg-white/20 rounded-full mx-auto mb-3" />

                              {/* User Header Profile Row */}
                              <div className="flex items-center justify-between gap-3 pb-3 mb-3 border-b border-zinc-100 dark:border-white/[0.06]">
                                <div className="flex items-center gap-3 min-w-0">
                                  {displayAccount.avatar && !avatarError ? (
                                    <img
                                      src={displayAccount.avatar}
                                      alt={displayAccount.name}
                                      referrerPolicy="no-referrer"
                                      onError={() => setAvatarError(true)}
                                      className="h-10 w-10 shrink-0 rounded-full object-cover border border-zinc-200/80 dark:border-white/10 shadow-xs"
                                    />
                                  ) : (
                                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#0066B2] text-xs font-bold text-white dark:bg-white dark:text-[#0066B2] shadow-xs">
                                      {displayAccount.name.split(" ").map(n => n[0]).join("").slice(0, 2).toUpperCase() || "RK"}
                                    </span>
                                  )}
                                  <div className="min-w-0">
                                    <p className="truncate text-sm font-semibold text-zinc-900 dark:text-zinc-100 leading-tight">
                                      {displayAccount.name}
                                    </p>
                                    <p className="truncate text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">
                                      {displayAccount.email}
                                    </p>
                                  </div>
                                </div>

                                <button
                                  type="button"
                                  onClick={() => setShowDrawerProfileMenu(false)}
                                  className="h-7 w-7 rounded-full flex items-center justify-center bg-zinc-100 hover:bg-zinc-200 dark:bg-white/[0.06] dark:hover:bg-white/10 text-zinc-500 dark:text-zinc-400 transition cursor-pointer active:scale-95"
                                  aria-label="Close"
                                >
                                  <X className="h-3.5 w-3.5" />
                                </button>
                              </div>

                              {/* Appearance Segmented Control */}
                              <div className="mb-3">
                                <div className="text-[10px] font-bold text-zinc-400 dark:text-zinc-500 uppercase tracking-wider mb-1.5 px-0.5">
                                  Appearance
                                </div>
                                <div className="relative flex items-center justify-between p-0.5 bg-zinc-100 dark:bg-black/40 rounded-xl border border-zinc-200/70 dark:border-white/[0.06] select-none">
                                  {(["light", "dark", "system"] as const).map((mode) => {
                                    const Icon = mode === "light" ? Sun : mode === "dark" ? Moon : Smartphone;
                                    const isActive = themeMode === mode;
                                    return (
                                      <button
                                        key={mode}
                                        type="button"
                                        onClick={(e) => applyThemeMode(mode, e)}
                                        className={`relative flex-1 flex items-center justify-center gap-1.5 py-1.5 text-[11px] font-semibold transition-colors duration-150 cursor-pointer z-10 capitalize ${
                                          isActive
                                            ? "text-zinc-900 dark:text-white"
                                            : "text-zinc-500 hover:text-zinc-800 dark:text-zinc-400 dark:hover:text-zinc-200"
                                        }`}
                                      >
                                        {isActive && (
                                          <motion.div
                                            layoutId="activeThemePillBottomSheet"
                                            transition={{ type: "spring", stiffness: 450, damping: 35 }}
                                            className="absolute inset-0.5 bg-white dark:bg-[#1E1E22] rounded-[10px] shadow-xs border border-black/[0.04] dark:border-white/[0.08]"
                                          />
                                        )}
                                        <Icon className="h-3.5 w-3.5 relative z-10 shrink-0" strokeWidth={2} />
                                        <span className="relative z-10">{mode}</span>
                                      </button>
                                    );
                                  })}
                                </div>
                              </div>

                              {/* Unified Grouped Navigation Actions */}
                              <div className="rounded-xl border border-zinc-200/80 dark:border-white/[0.06] bg-zinc-50/60 dark:bg-white/[0.025] divide-y divide-zinc-200/60 dark:divide-white/[0.04] overflow-hidden mb-3">
                                <button
                                  type="button"
                                  onClick={() => dismissSheet(() => {
                                    setMenuOpen(false);
                                    router.push("/dashboard/settings");
                                  })}
                                  className="flex w-full items-center justify-between py-2.5 px-3 text-left text-xs font-medium text-zinc-800 dark:text-zinc-200 hover:bg-zinc-100/70 dark:hover:bg-white/5 active:bg-zinc-200/60 dark:active:bg-white/10 transition cursor-pointer"
                                >
                                  <div className="flex items-center gap-2.5">
                                    <div className="w-7 h-7 rounded-lg bg-zinc-200/60 dark:bg-white/[0.06] text-zinc-700 dark:text-zinc-300 flex items-center justify-center shrink-0">
                                      <User className="h-3.5 w-3.5" />
                                    </div>
                                    <span>Account Settings</span>
                                  </div>
                                  <ChevronRight className="h-3.5 w-3.5 text-zinc-400 dark:text-zinc-500" />
                                </button>

                                <button
                                  type="button"
                                  onClick={() => dismissSheet(() => {
                                    setMenuOpen(false);
                                    setShowHelp(true);
                                  })}
                                  className="flex w-full items-center justify-between py-2.5 px-3 text-left text-xs font-medium text-zinc-800 dark:text-zinc-200 hover:bg-zinc-100/70 dark:hover:bg-white/5 active:bg-zinc-200/60 dark:active:bg-white/10 transition cursor-pointer"
                                >
                                  <div className="flex items-center gap-2.5">
                                    <div className="w-7 h-7 rounded-lg bg-zinc-200/60 dark:bg-white/[0.06] text-zinc-700 dark:text-zinc-300 flex items-center justify-center shrink-0">
                                      <CircleHelp className="h-3.5 w-3.5" />
                                    </div>
                                    <span>Help & Support</span>
                                  </div>
                                  <ChevronRight className="h-3.5 w-3.5 text-zinc-400 dark:text-zinc-500" />
                                </button>

                                <button
                                  type="button"
                                  onClick={() => dismissSheet(() => openGmailCompose("bug"))}
                                  className="flex w-full items-center justify-between py-2.5 px-3 text-left text-xs font-medium text-zinc-800 dark:text-zinc-200 hover:bg-zinc-100/70 dark:hover:bg-white/5 active:bg-zinc-200/60 dark:active:bg-white/10 transition cursor-pointer"
                                >
                                  <div className="flex items-center gap-2.5">
                                    <div className="w-7 h-7 rounded-lg bg-zinc-200/60 dark:bg-white/[0.06] text-zinc-700 dark:text-zinc-300 flex items-center justify-center shrink-0">
                                      <Bug className="h-3.5 w-3.5" />
                                    </div>
                                    <span>Report a Bug</span>
                                  </div>
                                  <ChevronRight className="h-3.5 w-3.5 text-zinc-400 dark:text-zinc-500" />
                                </button>

                                <button
                                  type="button"
                                  onClick={() => dismissSheet(() => openGmailCompose("feature"))}
                                  className="flex w-full items-center justify-between py-2.5 px-3 text-left text-xs font-medium text-zinc-800 dark:text-zinc-200 hover:bg-zinc-100/70 dark:hover:bg-white/5 active:bg-zinc-200/60 dark:active:bg-white/10 transition cursor-pointer"
                                >
                                  <div className="flex items-center gap-2.5">
                                    <div className="w-7 h-7 rounded-lg bg-zinc-200/60 dark:bg-white/[0.06] text-zinc-700 dark:text-zinc-300 flex items-center justify-center shrink-0">
                                      <Sparkles className="h-3.5 w-3.5" />
                                    </div>
                                    <span>Request a Feature</span>
                                  </div>
                                  <ChevronRight className="h-3.5 w-3.5 text-zinc-400 dark:text-zinc-500" />
                                </button>
                              </div>

                              {/* Crisp, High-Contrast Red Sign Out Action */}
                              <button
                                type="button"
                                disabled={isLoggingOut}
                                onTouchStart={() => mobileLogoutIconRef.current?.startAnimation()}
                                onMouseEnter={() => mobileLogoutIconRef.current?.startAnimation()}
                                onMouseLeave={() => mobileLogoutIconRef.current?.stopAnimation()}
                                onClick={() => {
                                  dismissSheet(() => {
                                    setMenuOpen(false);
                                    handleLogout();
                                  });
                                }}
                                className="w-full py-2.5 px-3 rounded-xl bg-red-500/[0.07] hover:bg-red-500/[0.14] text-red-600 dark:text-red-400 font-semibold text-xs flex items-center justify-center gap-2 border border-red-500/20 active:scale-[0.98] transition cursor-pointer disabled:opacity-50"
                              >
                                {isLoggingOut ? (
                                  <Loader2 className="h-3.5 w-3.5 animate-spin text-red-500" />
                                ) : (
                                  <LogoutIcon ref={mobileLogoutIconRef} size={15} strokeWidth={2} color="currentColor" />
                                )}
                                <span>{isLoggingOut ? "Signing out..." : "Sign out"}</span>
                              </button>
                            </motion.div>
                          </div>
                        )}
                      </AnimatePresence>,
                      document.body
                    )}
                  </div>
                </motion.div>
              </div>
            )}
          </AnimatePresence>

          <div className="flex min-h-screen min-w-0 flex-1 flex-col bg-[#FAFAFA] dark:bg-[#0a0a0a] w-full max-w-full">
            <header
              className="sticky top-0 z-30 flex h-[calc(3rem+env(safe-area-inset-top,0px))] pt-[env(safe-area-inset-top,0px)] shrink-0 items-center justify-between px-3 sm:px-4 md:hidden w-full max-w-full border-b border-black/[0.04] dark:border-white/[0.05] bg-white/40 dark:bg-black/40 backdrop-blur-md"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <button
                  type="button"
                  aria-label="Open menu"
                  data-tour="mobile-menu"
                  className="flex h-9 w-9 items-center justify-center rounded-lg text-zinc-700 dark:text-zinc-300 md:hidden hover:bg-zinc-100/80 dark:hover:bg-white/10 active:scale-90 transition-all cursor-pointer shrink-0"
                  onClick={() => setMenuOpen(true)}
                >
                  <Menu className="h-5.5 w-5.5" aria-hidden="true" strokeWidth={2} />
                </button>

                {/* Scroll-Aware Title (iOS Large Title style: smoothly appears when user scrolls past header) */}
                <AnimatePresence>
                  {isScrolled && (
                    <motion.div
                      key={pathname}
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -4 }}
                      transition={{ duration: 0.18, ease: "easeOut" }}
                      className="flex items-center gap-2 min-w-0"
                    >
                      <PageHeaderIcon className="h-4 w-4 text-[#0066B2] dark:text-[#38BDF8] shrink-0" />
                      <span className="text-sm font-semibold text-zinc-900 dark:text-white truncate">
                        {pageHeaderTitle}
                      </span>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <ThemeToggle size="sm" />
              </div>
            </header>
            <main ref={mainRef} className="min-w-0 flex-1 bg-[#FAFAF8] dark:bg-[#0a0a0a] w-full max-w-full">
              <TrialBanner access={accountAccess} />
              <SubscriptionGate access={accountAccess} pathname={pathname} onSignOut={handleLogout}>
              <AnimatePresence mode="wait" initial={false}>
                <motion.div
                  key={pathname}
                  initial={{ opacity: 0, y: 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, transition: { duration: 0.05, ease: "easeOut" } }}
                  transition={{
                    duration: 0.13,
                    ease: [0.22, 1, 0.36, 1],
                  }}
                  className="w-full h-full max-w-full"
                >
                  {children}
                </motion.div>
              </AnimatePresence>
              </SubscriptionGate>
            </main>
          </div>



          {/* Help Centre Expandable Content (Dynamically Loaded) */}
          {hasOpenedHelp && (
            <HelpCenterContent
              onClose={() => {
                setShowHelp(false);
                setTimeout(() => setSelectedTopic(null), 320);
              }}
              selectedTopic={selectedTopic}
              setSelectedTopic={setSelectedTopic}
              onCreateMagnet={() => setShowCreateMagnetModal(true)}
            />
          )}

          {/* 'Create a magnet' Popup Modal Overlay triggered from DashboardShell */}
          {showCreateMagnetModal && (
            <div
              className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm p-0 sm:p-4 transition-all duration-200"
              onClick={() => setShowCreateMagnetModal(false)}
            >
              <div
                className="relative w-full max-w-[480px] rounded-t-3xl sm:rounded-2xl border-t sm:border border-zinc-200/80 dark:border-[#2e2e38] bg-white dark:bg-[#18181c] p-5 sm:p-6 text-zinc-900 dark:text-white shadow-2xl space-y-4 sm:space-y-5 max-h-[92vh] overflow-y-auto animate-in fade-in zoom-in-95 duration-200"
                onClick={(e) => e.stopPropagation()}
              >
                {/* Mobile Drag Indicator */}
                <div className="flex sm:hidden justify-center pb-1 -mt-1">
                  <div className="w-10 h-1.5 rounded-full bg-zinc-300 dark:bg-zinc-700" />
                </div>

                {/* Modal Header */}
                <div className="flex items-center justify-between">
                  <h3 className="text-base font-bold text-zinc-900 dark:text-white">
                    Create a funnel
                  </h3>
                  <button
                    type="button"
                    onClick={() => setShowCreateMagnetModal(false)}
                    className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-100 dark:hover:bg-[#25252b] dark:hover:text-white transition-colors cursor-pointer"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                {/* Form */}
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const isLockedPdf = selectedMagnetType === "locked-pdf";
                    const defaultName = isLockedPdf ? "Locked PDF Document" : "Untitled Page";
                    const name = createMagnetName.trim() || defaultName;
                    const defaultSlug = isLockedPdf ? "locked-pdf" : "untitled-page";
                    const cleanSlug =
                      createMagnetName
                        .toLowerCase()
                        .trim()
                        .replace(/[^a-z0-9\s-]/g, "")
                        .replace(/\s+/g, "-") || defaultSlug;
                    const newId = `page-${Date.now()}`;

                    try {
                      const { loadPages, savePages } = require("@/lib/store");
                      const currentPages = loadPages();
                      const newPage = isLockedPdf
                        ? {
                          id: newId,
                          name,
                          slug: cleanSlug,
                          status: "draft",
                          headline: name,
                          subheadline: "Enter your email to verify and unlock full PDF access instantly.",
                          cta: "Verify & Unlock PDF",
                          deliverable: "Locked PDF Document",
                          accent: "#0066B2",
                          views: 0,
                          signups: 0,
                          conversionRate: 0,
                          template: "locked-pdf",
                          pdfPages: [],
                          pdfFreePages: 2,
                          pdfTitle: name,
                          pdfPageCount: 0,
                          updatedAt: new Date().toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }),
                        }
                        : {
                          id: newId,
                          name,
                          slug: cleanSlug,
                          status: "draft",
                          headline: name,
                          subheadline: "Enter your email to get instant access.",
                          buttonText: "Get instant access",
                          accent: "#0066B2",
                          views: 0,
                          signups: 0,
                          updatedAt: new Date().toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }),
                          deliveryEmail: {
                            subject: "Your resource is inside",
                            previewText: "Here is your link",
                            body: "Thanks for signing up!",
                            linkText: "Access resource",
                            linkUrl: "",
                          },
                        };
                      savePages([newPage, ...currentPages]);
                    } catch (_) { }

                    setShowCreateMagnetModal(false);
                    setCreateMagnetName("");
                    if (isLockedPdf) {
                      router.push("/dashboard/locked-pdf");
                    } else {
                      router.push(`/dashboard/leadmagnets/${newId}`);
                    }
                  }}
                  className="space-y-4"
                >
                  {/* Format Selection Cards */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {/* Locked PDF Card */}
                    <button
                      type="button"
                      onClick={() => setSelectedMagnetType("locked-pdf")}
                      className={`relative flex items-start gap-3 p-3 rounded-xl border text-left cursor-pointer transition-colors duration-75 ${selectedMagnetType === "locked-pdf"
                        ? "border-amber-500/90 bg-amber-500/10 dark:bg-amber-500/10 dark:border-amber-500/70"
                        : "border-zinc-200 dark:border-[#2e2e38] bg-zinc-50/70 dark:bg-[#121214] hover:border-zinc-300 dark:hover:border-[#3e3e4a]"
                        }`}
                    >
                      <div
                        className={`p-2 rounded-lg shrink-0 ${selectedMagnetType === "locked-pdf"
                          ? "bg-amber-600 text-white"
                          : "bg-zinc-200 dark:bg-[#25252b] text-zinc-600 dark:text-zinc-400"
                          }`}
                      >
                        <Lock className="h-4 w-4" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <span className="text-xs font-bold text-zinc-900 dark:text-white">
                          Locked PDF
                        </span>
                        <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5 leading-snug">
                          OTP verification gate with live interactive preview.
                        </p>
                      </div>
                    </button>

                    {/* Classic Landing Page Card */}
                    <button
                      type="button"
                      onClick={() => setSelectedMagnetType("classic")}
                      className={`relative flex items-start gap-3 p-3 rounded-xl border text-left cursor-pointer transition-colors duration-75 ${selectedMagnetType === "classic"
                        ? "border-emerald-600/90 bg-emerald-500/10 dark:bg-emerald-500/10 dark:border-emerald-500/70"
                        : "border-zinc-200 dark:border-[#2e2e38] bg-zinc-50/70 dark:bg-[#121214] hover:border-zinc-300 dark:hover:border-[#3e3e4a]"
                        }`}
                    >
                      <div
                        className={`p-2 rounded-lg shrink-0 ${selectedMagnetType === "classic"
                          ? "bg-[#059669] text-white"
                          : "bg-zinc-200 dark:bg-[#25252b] text-zinc-600 dark:text-zinc-400"
                          }`}
                      >
                        <FileText className="h-4 w-4" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <span className="text-xs font-bold text-zinc-900 dark:text-white">
                          Landing Page
                        </span>
                        <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5 leading-snug">
                          Opt-in landing page with automated lead delivery.
                        </p>
                      </div>
                    </button>
                  </div>

                  {/* Page Name */}
                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-zinc-700 dark:text-[#d4c8bc]">Page name</label>
                    <input
                      type="text"
                      autoFocus={!isMobile}
                      value={createMagnetName}
                      onChange={(e) => setCreateMagnetName(e.target.value)}
                      placeholder={
                        selectedMagnetType === "locked-pdf"
                          ? "e.g. AI Pipeline Playbook"
                          : "e.g. 2026 Growth Checklist"
                      }
                      className="w-full rounded-xl border border-zinc-200 dark:border-[#2e2e38] bg-zinc-50 dark:bg-[#121214] px-3.5 py-2.5 text-xs text-zinc-900 dark:text-white placeholder:text-zinc-400 dark:placeholder:text-[#52525b] outline-none focus:ring-2 focus:ring-[#0066B2] focus:border-[#0066B2] transition-all"
                    />
                  </div>

                  {/* URL Slug */}
                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-zinc-700 dark:text-[#d4c8bc]">URL slug</label>
                    <div className="flex items-center rounded-xl border border-zinc-200 dark:border-[#2e2e38] bg-zinc-50 dark:bg-[#121214] px-3.5 py-2.5 text-xs text-zinc-500 dark:text-zinc-400">
                      <span className="text-zinc-400 dark:text-[#666675] shrink-0 mr-1.5 font-mono">/</span>
                      <span className="font-mono text-zinc-800 dark:text-[#d4c8bc] truncate">
                        {createMagnetName
                          .toLowerCase()
                          .trim()
                          .replace(/[^a-z0-9\s-]/g, "")
                          .replace(/\s+/g, "-") ||
                          (selectedMagnetType === "locked-pdf"
                            ? "locked-pdf"
                            : "untitled-page")}
                      </span>
                    </div>
                    <p className="text-[11px] text-zinc-400 dark:text-[#666675]">The path of the page. Lowercase, digits, and hyphens only.</p>
                  </div>

                  {/* Modal Action Buttons */}
                  <div className="pt-3 flex items-center justify-end gap-2.5 w-full">
                    <button
                      type="button"
                      onClick={() => setShowCreateMagnetModal(false)}
                      className="flex-1 sm:flex-initial rounded-xl border border-zinc-200 dark:border-[#2e2e38] bg-white dark:bg-[#222228] px-4 py-2.5 text-xs font-semibold text-zinc-700 dark:text-white hover:bg-zinc-100 dark:hover:bg-[#2c2c34] transition-all cursor-pointer text-center"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      className={`flex-[1.5] sm:flex-initial inline-flex items-center justify-center gap-1.5 rounded-xl px-5 py-2.5 text-xs font-bold text-white shadow-md active:scale-95 transition-all cursor-pointer ${selectedMagnetType === "locked-pdf"
                        ? "bg-[#0066B2] hover:bg-[#005291] shadow-[0_4px_14px_rgba(0,102,178,0.3)]"
                        : "bg-[#059669] hover:bg-[#047857] shadow-[0_4px_14px_rgba(5,150,105,0.3)]"
                        }`}
                    >
                      {selectedMagnetType === "locked-pdf" ? (
                        <>
                          <Lock className="h-3.5 w-3.5" />
                          <span>Create Locked PDF</span>
                        </>
                      ) : (
                        <>
                          <FileText className="h-3.5 w-3.5" />
                          <span>Create Landing Page</span>
                        </>
                      )}
                    </button>
                  </div>
                </form>
              </div>
            </div>
          )}

          {/* In-App Feedback / Bug Report / Feature Request Modal */}
          {feedbackModal && (
            <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 animate-in fade-in duration-150">
              <div className="w-full max-w-md rounded-2xl border border-zinc-200 bg-white p-6 shadow-2xl dark:border-zinc-800 dark:bg-[#18181B] dark:text-white">
                <div className="flex items-center justify-between pb-3 border-b border-zinc-100 dark:border-zinc-800">
                  <div className="flex items-center gap-2 font-bold text-sm text-zinc-900 dark:text-white">
                    {feedbackModal === "bug" ? (
                      <>
                        <Bug className="h-4.5 w-4.5 text-rose-500" />
                        <span>Report a Bug</span>
                      </>
                    ) : (
                      <>
                        <Sparkles className="h-4.5 w-4.5 text-[#0066B2]" />
                        <span>Request a Feature</span>
                      </>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => setFeedbackModal(null)}
                    className="rounded-lg p-1 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700 dark:hover:bg-zinc-800 dark:hover:text-white transition cursor-pointer"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                {feedbackSent ? (
                  <div className="py-8 flex flex-col items-center justify-center text-center space-y-3">
                    <CheckCircle2 className="h-10 w-10 text-emerald-500 animate-bounce" />
                    <h4 className="text-sm font-bold text-zinc-900 dark:text-white">Thank you for your feedback!</h4>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400 max-w-xs">
                      {feedbackModal === "bug"
                        ? "Our engineering team has received your bug report and will investigate."
                        : "We've added your feature suggestion to our product roadmap."}
                    </p>
                    <button
                      type="button"
                      onClick={() => setFeedbackModal(null)}
                      className="mt-2 rounded-xl bg-[#0066B2] px-5 py-2 text-xs font-bold text-white hover:bg-[#005799] transition cursor-pointer"
                    >
                      Close
                    </button>
                  </div>
                ) : (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (!feedbackText.trim()) return;
                      setFeedbackSent(true);
                    }}
                    className="mt-4 space-y-4"
                  >
                    <div>
                      <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5">
                        {feedbackModal === "bug" ? "What issue did you encounter?" : "What feature would you like to see?"}
                      </label>
                      <textarea
                        rows={4}
                        required
                        value={feedbackText}
                        onChange={(e) => setFeedbackText(e.target.value)}
                        placeholder={
                          feedbackModal === "bug"
                            ? "Please describe what happened, expected behavior, or steps to reproduce..."
                            : "Describe the feature or workflow improvement you'd love..."
                        }
                        className="w-full rounded-xl border border-zinc-200 bg-zinc-50 dark:border-zinc-800 dark:bg-[#121214] p-3 text-xs text-zinc-900 dark:text-white outline-none focus:border-[#0066B2] transition placeholder:text-zinc-400 dark:placeholder:text-zinc-600"
                      />
                    </div>

                    <div className="flex items-center justify-end gap-2.5 pt-2">
                      <button
                        type="button"
                        onClick={() => setFeedbackModal(null)}
                        className="rounded-xl border border-zinc-200 bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-800 px-4 py-2 text-xs font-semibold text-zinc-700 dark:text-zinc-300 hover:bg-zinc-200 dark:hover:bg-zinc-700 transition cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        disabled={!feedbackText.trim()}
                        className="rounded-xl bg-[#0066B2] px-4 py-2 text-xs font-bold text-white hover:bg-[#005799] disabled:opacity-50 disabled:cursor-not-allowed transition cursor-pointer shadow-sm"
                      >
                        Submit Feedback
                      </button>
                    </div>
                  </form>
                )}
              </div>
            </div>
          )}
        </div>
        <CommandMenu isOpen={isCommandMenuOpen} onClose={() => setIsCommandMenuOpen(false)} />
        {/* <GmailSyncTour /> */}
      </ExpandableScreen>
    </SidebarContext.Provider>
  );
}

