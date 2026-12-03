import Link from "next/link";

export default function NotFound() {
  return (
    <div className="mx-auto flex max-w-md flex-col items-center px-4 py-32 text-center">
      <p className="font-mono text-6xl font-bold text-accent">404</p>
      <h1 className="mt-4 text-xl font-semibold">That tool doesn&apos;t exist (yet)</h1>
      <p className="mt-2 text-sm text-muted">Press Ctrl K to search every tool, or head back home.</p>
      <Link href="/" className="mt-6 rounded-lg bg-accent px-4 py-2 text-sm font-medium text-accent-fg">
        Browse all tools
      </Link>
    </div>
  );
}
