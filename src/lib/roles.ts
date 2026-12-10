// Roles, their home screens and their menus. Each role sees only its own menu;
// admin sees everything. Matches the design canvas.

export type Role = "admin" | "sales" | "ticketing" | "client_relations";

export const ROLE_LABEL: Record<Role, string> = {
  admin: "Admin",
  sales: "Sales",
  ticketing: "Ticketing",
  client_relations: "Client relations",
};

export type MenuIcon = "chart" | "sun" | "grid" | "calendar" | "plus" | "people" | "ticket" | "phone" | "user-cog" | "upload";
export type MenuItem = { href: string; label: string; icon: MenuIcon };

export const MENUS: Record<Role, MenuItem[]> = {
  sales: [
    { href: "/my-day", label: "My day", icon: "sun" },
    { href: "/batches", label: "Batches", icon: "grid" },
    { href: "/calendar", label: "Batch calendar", icon: "calendar" },
    { href: "/bookings/new", label: "New booking", icon: "plus" },
    { href: "/bookings", label: "My bookings", icon: "people" },
  ],
  ticketing: [
    { href: "/ticketing", label: "Dashboard", icon: "grid" },
    { href: "/ticketing/batches", label: "Batch tickets", icon: "ticket" },
    { href: "/calendar", label: "Batch calendar", icon: "calendar" },
  ],
  client_relations: [
    { href: "/client-relations", label: "Today", icon: "sun" },
    { href: "/client-relations/clients", label: "Send tickets", icon: "phone" },
    { href: "/calendar", label: "Batch calendar", icon: "calendar" },
  ],
  admin: [
    { href: "/overview", label: "Overview", icon: "chart" },
    { href: "/calendar", label: "Batch calendar", icon: "calendar" },
    { href: "/batches", label: "Batches", icon: "grid" },
    { href: "/ticketing", label: "Ticketing", icon: "ticket" },
    { href: "/client-relations", label: "Client relations", icon: "phone" },
    { href: "/admin/staff", label: "Staff", icon: "user-cog" },
    { href: "/admin/import", label: "Import", icon: "upload" },
  ],
};

export function homeFor(role: Role) {
  return MENUS[role][0].href;
}

// Which roles may open a path (longest matching prefix wins). Admin may open everything.
const ACCESS: [prefix: string, roles: Role[]][] = [
  ["/my-day", ["sales"]],
  ["/bookings", ["sales"]],
  ["/batches", ["sales"]],
  ["/calendar", ["sales", "ticketing", "client_relations"]], // incl. /calendar/<code>/itinerary (PDF)
  ["/ticketing", ["ticketing"]],
  ["/client-relations", ["client_relations"]],
  ["/files", ["sales", "ticketing", "client_relations"]],
  ["/account", ["sales", "ticketing", "client_relations"]],
  ["/overview", []],
  ["/admin", []],
];

export function canOpen(role: Role, path: string) {
  if (role === "admin") return true;
  const match = ACCESS.filter(([p]) => path === p || path.startsWith(p + "/")).sort((a, b) => b[0].length - a[0].length)[0];
  return match ? match[1].includes(role) : false;
}
