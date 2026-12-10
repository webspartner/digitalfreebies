import type { Metadata } from 'next';
import { getCategoryMetadata, renderCategoryPage } from '@/lib/categoryPage';

export const dynamic = 'force-dynamic';

export async function generateMetadata(): Promise<Metadata> {
  return getCategoryMetadata('student-freebies', '/students');
}

export default async function StudentsPage() {
  return renderCategoryPage('student-freebies');
}
