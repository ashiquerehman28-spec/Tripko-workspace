import { Suspense } from "react";
import { Brand, SidebarContent, SidebarSkeleton } from "@/components/sidebar";

// Shell for every staff screen: sidebar (menu for the signed-in role) + content.
// On a phone the sidebar stacks above the content.
export default function StaffLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="flex min-h-screen flex-wrap">
      <aside className="w-full border-b border-line bg-white md:w-[248px] md:self-stretch md:border-b-0 md:border-r">
        <div className="flex flex-col gap-3 px-4 py-4 md:sticky md:top-0 md:h-screen md:gap-6 md:py-6">
          <Brand />
          <Suspense fallback={<SidebarSkeleton />}>
            <SidebarContent />
          </Suspense>
        </div>
      </aside>
      <main className="min-w-0 flex-[999_1_560px] px-5 py-8 sm:px-10">{children}</main>
    </div>
  );
}
