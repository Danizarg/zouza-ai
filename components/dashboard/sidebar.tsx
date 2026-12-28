"use client";

import { useT } from "@/lib/i18n/client";
import { cn } from "@/lib/utils";
import {
  Building2,
  CreditCard,
  Heart,
  LayoutDashboard,
  MessageCircle,
  User,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";

const links = [
  { href: "/dashboard", label: "dashboard.overview", icon: LayoutDashboard },
  { href: "/dashboard/listings", label: "dashboard.myListings", icon: Building2 },
  { href: "/dashboard/messages", label: "messages.title", icon: MessageCircle },
  { href: "/dashboard#saved", label: "dashboard.savedHomes", icon: Heart },
  { href: "/dashboard#profile", label: "dashboard.profile", icon: User },
] as const;

const billingLink = { href: "/dashboard/billing", label: "dashboard.billing", icon: CreditCard };

export function DashboardSidebar({ billing = false }: { billing?: boolean }) {
  const pathname = usePathname();
  const t = useT();
  return (
    <nav className="flex gap-1 overflow-x-auto border-b border-border bg-white px-4 py-3 lg:sticky lg:top-14 lg:h-[calc(100dvh-3.5rem)] lg:w-56 lg:flex-col lg:overflow-visible lg:border-e lg:border-b-0 lg:p-4">
      {[...links, ...(billing ? [billingLink] : [])].map((link) => {
        const active = pathname === link.href.split("#")[0] && !link.href.includes("#");
        return (
          <Link
            key={link.href}
            href={link.href}
            className={cn(
              "flex shrink-0 items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium whitespace-nowrap transition-colors",
              active ? "bg-paper-2 text-ink" : "text-muted hover:bg-paper-2 hover:text-ink",
            )}
          >
            <link.icon className="h-4 w-4" aria-hidden />
            {t(link.label)}
          </Link>
        );
      })}
    </nav>
  );
}
