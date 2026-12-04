"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { LogOut, Menu, Mountain } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { Badge } from "@/components/ui/badge";
import { logoutAction } from "@/modules/auth/actions";
import { findNav } from "@/config/nav";

/** Plain data only: server → client props must be serialisable, so icons are looked up client-side by href. */
export interface SidebarItem { href: string; label: string }
export interface SidebarProps {
  items: SidebarItem[];
  stage: "SETUP" | "LIVE";
  propertyName: string;
  user: { name: string; role: string };
}

function NavList({ items, onNavigate }: { items: SidebarItem[]; onNavigate?: () => void }) {
  const pathname = usePathname();
  return (
    <nav aria-label="Main" className="flex-1 space-y-0.5 overflow-y-auto px-3 py-2">
      {items.map(({ href, label }) => {
        const Icon = findNav(href)!.icon;
        const active = href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(href + "/");
        return (
          <Link
            key={href}
            href={href}
            onClick={onNavigate}
            aria-current={active ? "page" : undefined}
            className={cn(
              "flex items-center gap-3 rounded-md px-3 py-2 text-sm text-sidebar-foreground/80 transition-colors hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
              active && "bg-sidebar-accent font-medium text-sidebar-accent-foreground",
            )}
          >
            <Icon className="size-4 shrink-0" />
            <span className="truncate">{label}</span>
          </Link>
        );
      })}
    </nav>
  );
}

function Panel({ items, stage, propertyName, user, onNavigate }: SidebarProps & { onNavigate?: () => void }) {
  return (
    <div className="flex h-full flex-col bg-sidebar text-sidebar-foreground">
      <div className="px-5 pb-3 pt-5">
        <div className="flex items-center gap-2 text-sidebar-primary">
          <Mountain className="size-5" aria-hidden />
          <span className="text-sm font-semibold tracking-[0.2em]">RAAHI TAILS</span>
        </div>
        <p className="mt-3 truncate text-sm">{propertyName}</p>
        <Badge variant="secondary" className="mt-1.5">{stage === "SETUP" ? "Phase 1 · Pre-opening" : "Phase 2 · Live"}</Badge>
      </div>
      <NavList items={items} onNavigate={onNavigate} />
      <div className="border-t border-sidebar-border p-3">
        <div className="mb-2 px-2">
          <p className="truncate text-sm font-medium">{user.name}</p>
          <p className="text-xs capitalize text-sidebar-foreground/60">{user.role.toLowerCase()}</p>
        </div>
        <form action={logoutAction}>
          <Button type="submit" variant="ghost" size="sm" className="w-full justify-start text-sidebar-foreground/80 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground">
            <LogOut aria-hidden /> Sign out
          </Button>
        </form>
      </div>
    </div>
  );
}

export function Sidebar(props: SidebarProps) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 lg:block">
        <Panel {...props} />
      </aside>
      <header className="sticky top-0 z-20 flex h-14 items-center gap-3 border-b bg-background/95 px-4 backdrop-blur lg:hidden">
        <Button variant="ghost" size="icon" aria-label="Open menu" onClick={() => setOpen(true)}>
          <Menu />
        </Button>
        <span className="text-sm font-semibold tracking-[0.2em] text-primary">RAAHI TAILS</span>
      </header>
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent side="left" className="w-72 p-0">
          <SheetTitle className="sr-only">Navigation</SheetTitle>
          <Panel {...props} onNavigate={() => setOpen(false)} />
        </SheetContent>
      </Sheet>
    </>
  );
}
