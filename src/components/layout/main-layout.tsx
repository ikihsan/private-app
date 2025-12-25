"use client";

import { ReactNode, useEffect } from "react";
import { useRouter, usePathname } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import { Toaster } from "react-hot-toast";
import { Sidebar, MobileNav, MobileHeader } from "./sidebar";
import { Drawer } from "./drawer";
import { useAuth } from "@/lib/convex";
import { useThemeStore } from "@/lib/store";
import { Skeleton } from "@/components/ui/skeleton";

const pageVariants = {
  initial: { opacity: 0, y: 10 },
  animate: { opacity: 1, y: 0 },
  exit: { opacity: 0, y: -10 },
};

interface MainLayoutProps {
  children: ReactNode;
}

export function MainLayout({ children }: MainLayoutProps) {
  const router = useRouter();
  const pathname = usePathname();
  const { isAuthenticated, isLoading } = useAuth();
  const { theme } = useThemeStore();

  // Apply theme
  useEffect(() => {
    const root = document.documentElement;
    root.classList.remove("light", "dark");

    if (theme === "system") {
      const systemTheme = window.matchMedia("(prefers-color-scheme: dark)").matches
        ? "dark"
        : "light";
      root.classList.add(systemTheme);
    } else {
      root.classList.add(theme);
    }
  }, [theme]);

  // Auth redirect
  useEffect(() => {
    if (!isLoading && !isAuthenticated && !pathname.startsWith("/auth") && !pathname.startsWith("/invite")) {
      router.push("/auth/login");
    }
  }, [isLoading, isAuthenticated, pathname, router]);

  if (isLoading) {
    return (
      <div className="flex h-screen items-center justify-center">
        <div className="space-y-4 text-center">
          <div className="h-12 w-12 rounded-xl gradient-primary flex items-center justify-center mx-auto animate-pulse">
            <span className="text-white text-xl">📅</span>
          </div>
          <Skeleton className="h-4 w-32 mx-auto" />
        </div>
      </div>
    );
  }

  // Auth pages don't need the layout
  if (pathname.startsWith("/auth") || pathname.startsWith("/invite")) {
    return (
      <>
        <Toaster
          position="top-center"
          toastOptions={{
            className: "!bg-card !text-foreground !border !rounded-xl !shadow-lg",
          }}
        />
        {children}
      </>
    );
  }

  if (!isAuthenticated) {
    return null;
  }

  return (
    <div className="flex h-screen overflow-hidden bg-background">
      <Sidebar />
      
      <div className="flex-1 flex flex-col overflow-hidden">
        <MobileHeader />
        
        <main className="flex-1 overflow-auto pb-20 lg:pb-0">
          <AnimatePresence mode="wait">
            <motion.div
              key={pathname}
              variants={pageVariants}
              initial="initial"
              animate="animate"
              exit="exit"
              transition={{ duration: 0.2 }}
              className="h-full"
            >
              {children}
            </motion.div>
          </AnimatePresence>
        </main>
        
        <MobileNav />
      </div>

      <Drawer />
      
      <Toaster
        position="top-center"
        toastOptions={{
          className: "!bg-card !text-foreground !border !rounded-xl !shadow-lg",
        }}
      />
    </div>
  );
}
