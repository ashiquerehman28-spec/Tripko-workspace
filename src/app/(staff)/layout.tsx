import { Suspense } from "react";
import { Brand, SidebarContent, SidebarSkeleton } from "@/components/sidebar";

// Shell for every staff screen: sidebar (menu for the signed-in role) + content.
// On a phone the sidebar stacks above the content.
export default function StaffLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="flex min-h-screen flex-wrap">
      <aside className="flex w-full flex-col gap-6 border-line bg-white px-4 py-6 md:sticky md:top-0 md:h-screen md:w-[248px] md:border-r">
        <Brand />
        <Suspense fallback={<SidebarSkeleton />}>
          <SidebarContent />
        </Suspense>
      </aside>
      <main className="min-w-0 flex-[999_1_560px] px-5 py-8 sm:px-10">{children}</main>
    </div>
  );
}
