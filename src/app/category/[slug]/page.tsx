import type { Metadata } from 'next';
import { getCategoryMetadata, renderCategoryPage } from '@/lib/categoryPage';

export const dynamic = 'force-dynamic';

interface PageProps {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  return getCategoryMetadata(slug);
}

export default async function CategoryPage({ params }: PageProps) {
  const { slug } = await params;
  return renderCategoryPage(slug);
}
