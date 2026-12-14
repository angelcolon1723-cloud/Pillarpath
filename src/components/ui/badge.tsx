import { cn } from "@/lib/utils";

function Badge({
  className,
  tone = "accent",
  ...props
}: React.ComponentProps<"span"> & {
  tone?: "accent" | "danger" | "muted" | "warn";
}) {
  return (
    <span
      data-slot="badge"
      className={cn(
        "inline-flex min-h-5 min-w-5 shrink-0 items-center justify-center whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-semibold tabular-nums leading-none",
        tone === "accent" && "bg-accent text-accent-foreground",
        tone === "danger" && "bg-danger text-danger-foreground",
        tone === "warn" && "bg-warn-soft text-warn",
        tone === "muted" && "bg-surface-2 text-muted",
        className,
      )}
      {...props}
    />
  );
}

export { Badge };
