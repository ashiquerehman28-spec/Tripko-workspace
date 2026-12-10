import Link from "next/link";
import { getStaff } from "@/lib/auth";
import { MENUS, ROLE_LABEL } from "@/lib/roles";
import { signOut } from "@/app/sign-in/actions";
import { NavLinks } from "./nav-links";
import { Icon } from "./icons";
import { company } from "@/lib/company";

function initials(name: string) {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join("");
}

// Reads the session, so it renders inside <Suspense> (see SidebarSkeleton).
export async function SidebarContent() {
  const staff = await getStaff();
  if (!staff) return null;
  return (
    <>
      <NavLinks items={MENUS[staff.role]} />
      <div className="flex items-center gap-2.5 rounded-[10px] border border-line p-2 md:mt-auto md:p-3">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand-soft text-sm font-semibold text-brand">{initials(staff.fullName)}</div>
        <div className="min-w-0 flex-1">
          <div className="truncate text-sm font-semibold">{staff.fullName}</div>
          <div className="truncate text-xs text-muted">{ROLE_LABEL[staff.role]}{staff.team ? ` · ${staff.team}` : ""}</div>
          <Link href="/account" className="whitespace-nowrap text-xs font-semibold text-brand hover:underline">Change password</Link>
        </div>
        <form action={signOut}>
          <button aria-label="Sign out" className="flex h-9 w-9 items-center justify-center rounded-lg text-muted hover:bg-[#EEF1F4] hover:text-ink">
            <Icon name="logout" size={16} />
          </button>
        </form>
      </div>
    </>
  );
}

export function SidebarSkeleton() {
  return (
    <div className="flex flex-col gap-2" aria-hidden="true">
      {[0, 1, 2, 3].map((i) => <div key={i} className="h-11 animate-pulse rounded-lg bg-[#EEF1F4]" />)}
    </div>
  );
}

export function Brand() {
  return (
    <div className="flex items-center gap-2.5 px-2">
      <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand text-white"><Icon name="logo" /></div>
      <div className="min-w-0">
        <div className="truncate font-display text-base font-bold">{company().name}</div>
        <div className="text-xs text-muted">Team workspace</div>
      </div>
    </div>
  );
}
