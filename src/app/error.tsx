"use client";

import { ErrorScreen } from "@/components/error-screen";

// Sign-in and customer form pages: same screen, centred.
export default function RootError(props: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <main className="flex flex-1 items-center justify-center bg-ground p-6">
      <ErrorScreen {...props} />
    </main>
  );
}
