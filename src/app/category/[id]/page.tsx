import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronRight } from "lucide-react";
import { CATEGORIES, CATEGORY_MAP, toolsInCategory, type CategoryId } from "@/lib/registry";
import { CategoryTile } from "@/components/ToolTile";
import { ToolCard } from "@/components/ToolCard";

export const dynamicParams = false;

export function generateStaticParams() {
  return CATEGORIES.map((c) => ({ id: c.id }));
}

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const cat = CATEGORY_MAP[id as CategoryId];
  if (!cat) return {};
  return { title: `${cat.name}: ${toolsInCategory(cat.id).length} free tools`, description: cat.description, alternates: { canonical: `/category/${cat.id}` }, openGraph: { title: cat.name, description: cat.description, url: `/category/${cat.id}`, siteName: "alttab", type: "website", images: [{ url: `/og/category/${cat.id}.jpg`, width: 1200, height: 630, alt: cat.name }] }, twitter: { card: "summary_large_image", title: cat.name, description: cat.description, images: [`/og/category/${cat.id}.jpg`] } };
}

export default async function CategoryPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const cat = CATEGORY_MAP[id as CategoryId];
  if (!cat) notFound();
  const tools = toolsInCategory(cat.id);
  return (
    <div className="mx-auto max-w-6xl px-4 pt-5 pb-20 sm:px-6">
      <nav className="mb-6 flex items-center gap-1 text-[12.5px] text-faint">
        <Link href="/" className="hover:text-fg">Home</Link>
        <ChevronRight className="h-3 w-3" />
        <span className="text-muted">{cat.name}</span>
      </nav>
      <header className="mb-8 flex items-center gap-4">
        <CategoryTile id={cat.id} size="xl" />
        <div>
          <h1 className="text-3xl font-bold tracking-tight">{cat.name}</h1>
          <p className="mt-1 text-muted">
            {tools.length} tools · {cat.description}
          </p>
        </div>
      </header>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {tools.map((t) => (
          <ToolCard key={t.slug} tool={t} showCategory={false} />
        ))}
      </div>
    </div>
  );
}
