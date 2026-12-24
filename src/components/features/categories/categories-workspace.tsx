"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  Archive,
  Briefcase,
  Car,
  CheckCircle2,
  Film,
  Gift,
  GraduationCap,
  HeartPulse,
  Home,
  Laptop,
  Loader2,
  Lock,
  Pencil,
  Plane,
  Plus,
  RotateCcw,
  ShoppingBag,
  ShoppingCart,
  Tag,
  Trash2,
  TrendingUp,
  Utensils,
  Wallet,
  Zap,
} from "lucide-react";
import {
  archiveCategoryAction,
  createCategoryAction,
  deleteCategoryAction,
  updateCategoryAction,
} from "@/lib/finance/categories-actions";
import type { WorkspaceCategoryOption } from "@/lib/finance/transactions";
import {
  CATEGORY_COLOR_PRESETS,
  CATEGORY_ICON_PRESETS,
} from "@/lib/validations/category-budget";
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

const LUCIDE_ICON_MAP: Record<string, React.ComponentType<{ className?: string }>> = {
  tag: Tag,
  utensils: Utensils,
  "shopping-cart": ShoppingCart,
  "shopping-bag": ShoppingBag,
  car: Car,
  home: Home,
  zap: Zap,
  "heart-pulse": HeartPulse,
  film: Film,
  "graduation-cap": GraduationCap,
  plane: Plane,
  briefcase: Briefcase,
  laptop: Laptop,
  "trending-up": TrendingUp,
  gift: Gift,
  wallet: Wallet,
};

function CategoryIconGlyph({
  icon,
  color,
}: {
  icon: string;
  color: string;
}) {
  const IconComp = LUCIDE_ICON_MAP[icon] ?? Tag;
  return (
    <span
      className="flex size-7 shrink-0 items-center justify-center rounded-lg"
      style={{ backgroundColor: `${color}22`, color }}
    >
      <IconComp className="size-3.5" />
    </span>
  );
}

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
  const [editingCat, setEditingCat] =
    React.useState<WorkspaceCategoryOption | null>(null);
  const [name, setName] = React.useState("");
  const [type, setType] = React.useState<"income" | "expense">("expense");
  const [color, setColor] = React.useState<string>(CATEGORY_COLOR_PRESETS[0]);
  const [icon, setIcon] = React.useState<string>(CATEGORY_ICON_PRESETS[0].id);
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = React.useState<string | null>(
    null
  );
  const [deletingId, setDeletingId] = React.useState<string | null>(null);
  const [statusMessage, setStatusMessage] = React.useState<string | null>(null);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);

  const canCreate = workspaceRole !== "viewer";
  const canDelete = workspaceRole === "owner" || workspaceRole === "admin";

  const activeCustomCategories = categories.filter(
    (c) => !c.is_system && !c.is_archived
  );
  const archivedCustomCategories = categories.filter(
    (c) => !c.is_system && c.is_archived
  );
  const systemCategories = categories.filter((c) => c.is_system);

  function resetForm() {
    setEditingCat(null);
    setName("");
    setType("expense");
    setColor(CATEGORY_COLOR_PRESETS[0]);
    setIcon(CATEGORY_ICON_PRESETS[0].id);
  }

  function startEdit(cat: WorkspaceCategoryOption) {
    setErrorMessage(null);
    setStatusMessage(null);
    setEditingCat(cat);
    setName(cat.name);
    setType(cat.type);
    setColor(cat.color || CATEGORY_COLOR_PRESETS[0]);
    setIcon(cat.icon || "tag");
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrorMessage(null);
    setStatusMessage(null);
    setIsSubmitting(true);

    const res = editingCat
      ? await updateCategoryAction(editingCat.id, { name, color, icon })
      : await createCategoryAction({ name, type, color, icon });
    setIsSubmitting(false);

    if (res.success) {
      resetForm();
      setStatusMessage(res.message ?? "Category saved.");
      router.refresh();
    } else {
      setErrorMessage(res.message ?? "Could not save category.");
    }
  }

  async function handleArchive(cat: WorkspaceCategoryOption, archived: boolean) {
    setErrorMessage(null);
    setStatusMessage(null);
    setDeletingId(cat.id);
    const res = await archiveCategoryAction(cat.id, archived);
    setDeletingId(null);
    if (res.success) {
      if (editingCat?.id === cat.id) resetForm();
      setStatusMessage(res.message ?? "Archive updated.");
      router.refresh();
    } else {
      setErrorMessage(res.message ?? "Unable to update archive status.");
    }
  }

  async function handleDelete(id: string) {
    setErrorMessage(null);
    setStatusMessage(null);
    setDeletingId(id);

    const res = await deleteCategoryAction(id);
    setDeletingId(null);
    setConfirmDeleteId(null);

    if (res.success) {
      if (editingCat?.id === id) resetForm();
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
                {editingCat ? (
                  <Pencil className="size-4 text-emerald-600 dark:text-emerald-400" />
                ) : (
                  <Plus className="size-4 text-emerald-600 dark:text-emerald-400" />
                )}
                {editingCat
                  ? `Edit Category: ${editingCat.name}`
                  : "Add Custom Category"}
              </CardTitle>
              <CardDescription>
                Available immediately to all members in this workspace.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleSubmit} className="space-y-4">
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

                {!editingCat && (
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
                )}

                <div className="space-y-1.5">
                  <Label>Icon</Label>
                  <div className="flex flex-wrap gap-1.5">
                    {CATEGORY_ICON_PRESETS.map((preset) => {
                      const Glyph = LUCIDE_ICON_MAP[preset.id] ?? Tag;
                      const active = icon === preset.id;
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          title={preset.label}
                          aria-label={`Select ${preset.label} icon`}
                          onClick={() => setIcon(preset.id)}
                          className={`flex size-9 cursor-pointer items-center justify-center rounded-lg border transition-colors ${
                            active
                              ? "border-emerald-600 bg-emerald-500/15 text-emerald-700 dark:border-emerald-400 dark:text-emerald-300"
                              : "border-border bg-muted/30 text-muted-foreground hover:text-foreground"
                          }`}
                        >
                          <Glyph className="size-4" />
                        </button>
                      );
                    })}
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

                <div className="flex gap-2">
                  <Button
                    type="submit"
                    disabled={isSubmitting}
                    className="h-10 flex-1 cursor-pointer gap-2 bg-emerald-600 text-white hover:bg-emerald-700 dark:bg-emerald-500 dark:text-slate-950"
                  >
                    {isSubmitting ? (
                      <Loader2 className="size-4 animate-spin" />
                    ) : editingCat ? (
                      <CheckCircle2 className="size-4" />
                    ) : (
                      <Plus className="size-4" />
                    )}
                    {editingCat ? "Save changes" : "Create category"}
                  </Button>
                  {editingCat && (
                    <Button
                      type="button"
                      variant="outline"
                      onClick={resetForm}
                      className="h-10 cursor-pointer"
                    >
                      Cancel
                    </Button>
                  )}
                </div>
              </form>
            </CardContent>
          </Card>
        )}

        <div className={canCreate ? "space-y-6 lg:col-span-7" : "space-y-6 lg:col-span-12"}>
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Tag className="size-4 text-emerald-600 dark:text-emerald-400" />
                Workspace Custom Categories ({activeCustomCategories.length})
              </CardTitle>
              <CardDescription>
                Custom categories created for your active workspace. In-use categories should be archived rather than deleted to preserve transaction history.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {activeCustomCategories.length === 0 ? (
                <div className="rounded-xl border border-dashed border-border/80 bg-muted/20 p-8 text-center text-sm text-muted-foreground">
                  No active custom categories added yet.
                </div>
              ) : (
                <div className="divide-y divide-border/60 rounded-xl border border-border/70">
                  {activeCustomCategories.map((cat) => (
                    <div key={cat.id} className="space-y-2 p-3">
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex items-center gap-2.5">
                          <CategoryIconGlyph icon={cat.icon} color={cat.color} />
                          <span className="font-medium text-foreground">
                            {cat.name}
                          </span>
                          <Badge variant="outline" className="capitalize text-[10px]">
                            {cat.type}
                          </Badge>
                        </div>
                        <div className="flex items-center gap-1">
                          {canCreate && (
                            <>
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon-sm"
                                onClick={() => startEdit(cat)}
                                aria-label={`Edit ${cat.name}`}
                                className="cursor-pointer text-muted-foreground hover:text-foreground"
                              >
                                <Pencil className="size-3.5" />
                              </Button>
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon-sm"
                                disabled={deletingId === cat.id}
                                onClick={() => handleArchive(cat, true)}
                                aria-label={`Archive ${cat.name}`}
                                title="Archive category"
                                className="cursor-pointer text-muted-foreground hover:text-amber-600"
                              >
                                <Archive className="size-3.5" />
                              </Button>
                            </>
                          )}
                          {canDelete && (
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon-sm"
                              disabled={deletingId === cat.id}
                              onClick={() => setConfirmDeleteId(cat.id)}
                              aria-label={`Delete ${cat.name}`}
                              className="cursor-pointer text-muted-foreground hover:text-destructive"
                            >
                              <Trash2 className="size-3.5" />
                            </Button>
                          )}
                        </div>
                      </div>
                      {confirmDeleteId === cat.id && (
                        <div className="flex items-center justify-between gap-2 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs">
                          <span className="font-medium text-destructive">
                            Delete &ldquo;{cat.name}&rdquo;? (Blocked automatically if referenced by transactions, budgets, or bills.)
                          </span>
                          <div className="flex shrink-0 items-center gap-1.5">
                            <Button
                              type="button"
                              variant="outline"
                              size="xs"
                              onClick={() => setConfirmDeleteId(null)}
                            >
                              Cancel
                            </Button>
                            <Button
                              type="button"
                              variant="destructive"
                              size="xs"
                              onClick={() => handleDelete(cat.id)}
                            >
                              Confirm
                            </Button>
                          </div>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          {archivedCustomCategories.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base text-muted-foreground">
                  <Archive className="size-4" />
                  Archived Categories ({archivedCustomCategories.length})
                </CardTitle>
                <CardDescription>
                  Hidden from new transactions and budgets while keeping past records intact.
                </CardDescription>
              </CardHeader>
              <CardContent className="divide-y divide-border/60 rounded-xl border border-border/70 p-0">
                {archivedCustomCategories.map((cat) => (
                  <div
                    key={cat.id}
                    className="flex items-center justify-between gap-3 p-3"
                  >
                    <div className="flex items-center gap-2.5 opacity-75">
                      <CategoryIconGlyph icon={cat.icon} color={cat.color} />
                      <span className="font-medium">{cat.name}</span>
                      <Badge variant="outline" className="capitalize text-[10px]">
                        {cat.type}
                      </Badge>
                    </div>
                    <div className="flex items-center gap-1">
                      {canCreate && (
                        <Button
                          type="button"
                          variant="outline"
                          size="xs"
                          disabled={deletingId === cat.id}
                          onClick={() => handleArchive(cat, false)}
                          className="cursor-pointer gap-1"
                        >
                          <RotateCcw className="size-3" />
                          Restore
                        </Button>
                      )}
                    </div>
                  </div>
                ))}
              </CardContent>
            </Card>
          )}
        </div>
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
