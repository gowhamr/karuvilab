import Link from "next/link";
import { CategoryEntry } from "@/src/tool-registry";

interface BreadcrumbsProps {
  category?: CategoryEntry | undefined;
  title?: string | undefined;
}

export function Breadcrumbs({ category, title }: BreadcrumbsProps) {
  const showTitle = Boolean(title && title.toLowerCase() !== category?.label.toLowerCase());

  return (
    <nav 
      aria-label="Breadcrumb"
      className="flex flex-wrap items-center gap-2 text-[13px] font-medium text-text-muted mb-6"
    >
      <Link
        href="/"
        aria-label="KV Home"
        className="inline-flex items-center min-h-11 px-1.5 -mx-1.5 hov:text-accent-text transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus rounded-sm"
      >
        Home
      </Link>
      {category && (
        <>
          <span aria-hidden="true">/</span>
          <Link
            href={category.href}
            className="inline-flex items-center min-h-11 px-1.5 -mx-1.5 hov:text-accent-text transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus rounded-sm"
          >
            {category.label}
          </Link>
        </>
      )}
      {showTitle && (
        <>
          <span aria-hidden="true">/</span>
          <span aria-current="page" className="text-text truncate max-w-[200px] sm:max-w-xs">{title}</span>
        </>
      )}
    </nav>
  );
}
