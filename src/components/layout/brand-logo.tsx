import Link from "next/link";
import { Wallet } from "lucide-react";
import { Badge } from "@/components/ui/badge";

interface BrandLogoProps {
  href?: string;
}

export function BrandLogo({ href = "/" }: BrandLogoProps) {
  return (
    <Link
      href={href}
      className="inline-flex items-center gap-2.5 font-semibold tracking-tight text-foreground transition-opacity hover:opacity-90"
    >
      <span className="flex size-9 items-center justify-center rounded-xl bg-emerald-600 text-white shadow-sm dark:bg-emerald-500 dark:text-slate-950">
        <Wallet className="size-5" />
      </span>
      <span className="flex items-center gap-1.5 text-lg">
        <span>SpendWise</span>
        <Badge
          variant="secondary"
          className="bg-emerald-500/15 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300"
        >
          AI
        </Badge>
      </span>
    </Link>
  );
}
