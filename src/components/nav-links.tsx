"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { MenuItem } from "@/lib/roles";
import { Icon } from "./icons";

// Highlights the menu item for the current screen (the longest matching path wins).
export function NavLinks({ items }: { items: MenuItem[] }) {
  const path = usePathname();
  const active = items
    .filter((i) => path === i.href || path.startsWith(i.href + "/"))
    .sort((a, b) => b.href.length - a.href.length)[0]?.href;
  return (
    <nav className="flex flex-col gap-0.5" aria-label="Main">
      {items.map((i) => (
        <Link
          key={i.href}
          href={i.href}
          aria-current={i.href === active ? "page" : undefined}
          className={`flex min-h-11 items-center gap-2.5 rounded-lg px-3 text-sm font-medium ${
            i.href === active ? "bg-brand-soft text-brand" : "text-ink-2 hover:bg-[#EEF1F4] hover:text-ink"
          }`}
        >
          <Icon name={i.icon} />
          {i.label}
        </Link>
      ))}
    </nav>
  );
}
