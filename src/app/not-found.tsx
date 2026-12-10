import Link from "next/link";

export default function NotFound() {
  return (
    <main className="flex min-h-screen flex-1 items-center justify-center bg-ground p-6">
      <div className="max-w-md rounded-2xl border border-line bg-white p-8 text-center">
        <div className="text-sm font-semibold text-brand">404</div>
        <h1 className="mt-2 font-display text-2xl font-bold">Page not found</h1>
        <p className="mt-2 text-ink-2">This page doesn&apos;t exist, or the batch or booking was removed.</p>
        <Link href="/" className="mt-6 inline-flex h-11 items-center rounded-[10px] bg-brand px-5 text-sm font-semibold text-white hover:bg-brand-dark">Go to my home screen</Link>
      </div>
    </main>
  );
}
