import { Suspense } from "react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getAuthenticatedWorkspaceContext } from "@/lib/auth/workspace";
import { getWorkspaceCategories } from "@/lib/finance/transactions";
import { CategoriesWorkspace } from "@/components/features/categories/categories-workspace";

export const metadata: Metadata = {
  title: "Categories — SpendWise AI",
};

function CategoriesSkeleton() {
  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="h-8 w-48 animate-pulse rounded bg-muted" />
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="h-64 animate-pulse rounded-xl bg-muted lg:col-span-5" />
        <div className="h-64 animate-pulse rounded-xl bg-muted lg:col-span-7" />
      </div>
    </div>
  );
}

async function CategoriesContent() {
  const context = await getAuthenticatedWorkspaceContext();
  if (!context) redirect("/login");
  if (!context.activeWorkspace) redirect("/settings");

  const { categories, error } = await getWorkspaceCategories(
    context.activeWorkspace.id
  );

  return (
    <CategoriesWorkspace
      categories={categories}
      workspaceRole={context.activeWorkspace.role}
      loadError={error}
    />
  );
}

export default function CategoriesPage() {
  return (
    <Suspense fallback={<CategoriesSkeleton />}>
      <CategoriesContent />
    </Suspense>
  );
}
