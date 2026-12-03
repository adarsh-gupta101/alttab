import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronRight, Globe, ShieldCheck } from "lucide-react";
import { CATEGORY_MAP, getTool, relatedTools, TOOLS } from "@/lib/registry";
import { ToolTile } from "@/components/ToolTile";
import { ToolCard } from "@/components/ToolCard";
import { ToolRunner } from "@/components/tool/ToolRunner";
import { FavoriteButton } from "@/components/tool/FavoriteButton";

export const dynamicParams = false;

export function generateStaticParams() {
  return TOOLS.map((t) => ({ slug: t.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const tool = getTool(slug);
  if (!tool) return {};
  const title = `${tool.name}: free, online, private`;
  return {
    title,
    description: `${tool.description} Runs entirely in your browser. Nothing is uploaded.`,
    alternates: { canonical: `/${tool.slug}` },
    openGraph: { title, description: tool.description, url: `/${tool.slug}`, siteName: "alttab", type: "website", images: [{ url: `/og/${tool.slug}.jpg`, width: 1200, height: 630, alt: tool.name }] },
    twitter: { card: "summary_large_image", title, description: tool.description, images: [`/og/${tool.slug}.jpg`] },
  };
}

export default async function ToolPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const tool = getTool(slug);
  if (!tool) notFound();
  const cat = CATEGORY_MAP[tool.category];
  const related = relatedTools(tool);

  return (
    <div className="mx-auto max-w-[1400px] px-4 pt-5 pb-20 sm:px-6">
      <nav className="mb-5 flex min-w-0 items-center gap-1 whitespace-nowrap text-[12.5px] text-faint">
        <Link href="/" className="hover:text-fg">Home</Link>
        <ChevronRight className="h-3 w-3" />
        <Link href={`/category/${cat.id}`} className="hover:text-fg">{cat.short}</Link>
        <ChevronRight className="h-3 w-3" />
        <span className="truncate text-muted">{tool.name}</span>
      </nav>

      <header className="mb-6 flex flex-wrap items-start gap-4">
        <ToolTile tool={tool} size="lg" />
        <div className="min-w-0 flex-1">
          <h1 className="text-2xl font-bold tracking-tight sm:text-[28px]">{tool.name}</h1>
          <p className="mt-1 text-[14.5px] text-muted">{tool.description}</p>
        </div>
        {/* on phones the badges get their own row so the title and description keep the full width */}
        <div className="flex w-full items-center gap-2 sm:w-auto">
          {tool.network ? (
            <span className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-border bg-surface px-2.5 text-[12.5px] font-medium text-muted" title="This tool makes the network request you ask it to">
              <Globe className="h-3.5 w-3.5 text-warn" /> Uses network
            </span>
          ) : (
            <span className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-ok/30 bg-ok/8 px-2.5 text-[12.5px] font-medium text-ok">
              <ShieldCheck className="h-3.5 w-3.5" /> Runs locally
            </span>
          )}
          <FavoriteButton slug={tool.slug} />
        </div>
      </header>

      <ToolRunner slug={tool.slug} impl={tool.impl} preset={tool.preset} />

      {related.length > 0 && (
        <section className="mt-16">
          <h2 className="mb-4 text-lg font-semibold tracking-tight">Related tools</h2>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {related.map((t) => (
              <ToolCard key={t.slug} tool={t} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
