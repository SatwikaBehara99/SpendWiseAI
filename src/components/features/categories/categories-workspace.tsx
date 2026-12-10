"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  Lock,
  Plus,
  Tag,
  Trash2,
} from "lucide-react";
import {
  createCategoryAction,
  deleteCategoryAction,
} from "@/lib/finance/categories-actions";
import type { WorkspaceCategoryOption } from "@/lib/finance/transactions";
import { CATEGORY_COLOR_PRESETS } from "@/lib/validations/category-budget";
import type { WorkspaceRole } from "@/types/database";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

interface CategoriesWorkspaceProps {
  categories: WorkspaceCategoryOption[];
  workspaceRole: WorkspaceRole;
  loadError: string | null;
}

export function CategoriesWorkspace({
  categories,
  workspaceRole,
  loadError,
}: CategoriesWorkspaceProps) {
  const router = useRouter();
  const [name, setName] = React.useState("");
  const [type, setType] = React.useState<"income" | "expense">("expense");
  const [color, setColor] = React.useState<string>(CATEGORY_COLOR_PRESETS[0]);
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const [deletingId, setDeletingId] = React.useState<string | null>(null);
  const [statusMessage, setStatusMessage] = React.useState<string | null>(null);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);

  const canCreate = workspaceRole !== "viewer";
  const canDelete = workspaceRole === "owner" || workspaceRole === "admin";

  const customCategories = categories.filter((c) => !c.is_system);
  const systemCategories = categories.filter((c) => c.is_system);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setErrorMessage(null);
    setStatusMessage(null);
    setIsSubmitting(true);

    const res = await createCategoryAction({ name, type, color, icon: "tag" });
    setIsSubmitting(false);

    if (res.success) {
      setName("");
      setStatusMessage(res.message ?? "Category added.");
      router.refresh();
    } else {
      setErrorMessage(res.message ?? "Could not create category.");
    }
  }

  async function handleDelete(id: string) {
    setErrorMessage(null);
    setStatusMessage(null);
    setDeletingId(id);

    const res = await deleteCategoryAction(id);
    setDeletingId(null);

    if (res.success) {
      setStatusMessage(res.message ?? "Category deleted.");
      router.refresh();
    } else {
      setErrorMessage(res.message ?? "Could not delete category.");
    }
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
          Categories
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Combine built-in system categories with custom workspace income and expense tags.
        </p>
      </div>

      {statusMessage && (
        <div
          role="status"
          className="flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3.5 text-sm text-emerald-700 dark:text-emerald-300"
        >
          <CheckCircle2 className="size-4 shrink-0" />
          <span>{statusMessage}</span>
        </div>
      )}

      {(errorMessage || loadError) && (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-xl border border-destructive/30 bg-destructive/10 p-3.5 text-sm text-destructive"
        >
          <AlertCircle className="size-4 shrink-0" />
          <span>{errorMessage ?? loadError}</span>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-12">
        {canCreate && (
          <Card className="lg:col-span-5">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Plus className="size-4 text-emerald-600 dark:text-emerald-400" />
                Add Custom Category
              </CardTitle>
              <CardDescription>
                Available immediately to all members in this workspace.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleCreate} className="space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor="cat-name">Category name</Label>
                  <Input
                    id="cat-name"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g., Pet Care, Side Hustle"
                    className="h-10"
                    required
                  />
                </div>

                <div className="space-y-1.5">
                  <Label>Type</Label>
                  <div className="grid grid-cols-2 gap-2 rounded-lg border border-border bg-muted/40 p-1">
                    {(["expense", "income"] as const).map((t) => (
                      <button
                        key={t}
                        type="button"
                        onClick={() => setType(t)}
                        className={`cursor-pointer rounded-md px-3 py-1.5 text-sm font-medium capitalize transition-colors ${
                          type === t
                            ? "bg-background text-foreground shadow-xs"
                            : "text-muted-foreground hover:text-foreground"
                        }`}
                      >
                        {t}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label>Accent color</Label>
                  <div className="flex flex-wrap gap-2">
                    {CATEGORY_COLOR_PRESETS.map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        aria-label={`Select color ${preset}`}
                        onClick={() => setColor(preset)}
                        className={`size-7 cursor-pointer rounded-full border-2 transition-transform ${
                          color === preset
                            ? "scale-110 border-foreground"
                            : "border-transparent"
                        }`}
                        style={{ backgroundColor: preset }}
                      />
                    ))}
                  </div>
                </div>

                <Button
                  type="submit"
                  disabled={isSubmitting}
                  className="h-10 w-full cursor-pointer gap-2 bg-emerald-600 text-white hover:bg-emerald-700 dark:bg-emerald-500 dark:text-slate-950"
                >
                  {isSubmitting ? (
                    <Loader2 className="size-4 animate-spin" />
                  ) : (
                    <Plus className="size-4" />
                  )}
                  Create category
                </Button>
              </form>
            </CardContent>
          </Card>
        )}

        <Card className={canCreate ? "lg:col-span-7" : "lg:col-span-12"}>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Tag className="size-4 text-emerald-600 dark:text-emerald-400" />
              Workspace Custom Categories ({customCategories.length})
            </CardTitle>
            <CardDescription>
              Custom categories created for your active workspace.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {customCategories.length === 0 ? (
              <div className="rounded-xl border border-dashed border-border/80 bg-muted/20 p-8 text-center text-sm text-muted-foreground">
                No custom categories added yet. Use the form to create workspace-specific categories.
              </div>
            ) : (
              <div className="divide-y divide-border/60 rounded-xl border border-border/70">
                {customCategories.map((cat) => (
                  <div
                    key={cat.id}
                    className="flex items-center justify-between gap-3 p-3"
                  >
                    <div className="flex items-center gap-2.5">
                      <span
                        className="size-3 rounded-full"
                        style={{ backgroundColor: cat.color }}
                      />
                      <span className="font-medium text-foreground">
                        {cat.name}
                      </span>
                      <Badge variant="outline" className="capitalize text-[10px]">
                        {cat.type}
                      </Badge>
                    </div>
                    {canDelete && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        disabled={deletingId === cat.id}
                        onClick={() => handleDelete(cat.id)}
                        aria-label={`Delete ${cat.name}`}
                        className="cursor-pointer text-muted-foreground hover:text-destructive"
                      >
                        <Trash2 className="size-4" />
                      </Button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Lock className="size-4 text-muted-foreground" />
            Default System Categories ({systemCategories.length})
          </CardTitle>
          <CardDescription>
            Standard income and expense categories available across all workspaces.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-6 md:grid-cols-2">
          {(["income", "expense"] as const).map((groupType) => {
            const items = systemCategories.filter((c) => c.type === groupType);
            return (
              <div key={groupType} className="space-y-2.5">
                <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  {groupType} ({items.length})
                </p>
                <div className="flex flex-wrap gap-2">
                  {items.map((cat) => (
                    <span
                      key={cat.id}
                      className="inline-flex items-center gap-1.5 rounded-full border border-border/80 bg-muted/30 px-3 py-1 text-xs font-medium text-foreground"
                    >
                      <span
                        className="size-2 rounded-full"
                        style={{ backgroundColor: cat.color }}
                      />
                      {cat.name}
                    </span>
                  ))}
                </div>
              </div>
            );
          })}
        </CardContent>
      </Card>
    </div>
  );
}
