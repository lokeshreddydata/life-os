import type { HTMLAttributes, ReactNode } from "react";
import { cn } from "@/lib/cn";

export function Card({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("lo-card p-5", className)} {...props} />;
}

export function CardHeader({
  title,
  subtitle,
  icon,
  action,
}: {
  title: ReactNode;
  subtitle?: ReactNode;
  icon?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="mb-4 flex items-start justify-between gap-3">
      <div className="flex items-center gap-2.5">
        {icon ? <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-surface-2 text-text-muted">{icon}</span> : null}
        <div>
          <h2 className="text-[15px] font-semibold tracking-tight">{title}</h2>
          {subtitle ? <p className="text-caption text-text-muted">{subtitle}</p> : null}
        </div>
      </div>
      {action}
    </div>
  );
}
