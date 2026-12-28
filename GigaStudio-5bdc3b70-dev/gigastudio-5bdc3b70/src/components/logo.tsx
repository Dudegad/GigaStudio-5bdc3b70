import { Play } from "lucide-react";

import { cn } from "@/lib/utils";

export function Logo({
  className,
  large = false,
}: {
  className?: string;
  large?: boolean;
}) {
  return (
    <span className={cn("inline-flex items-center gap-2", className)}>
      <span
        aria-hidden
        className={cn(
          "flex shrink-0 items-center justify-center border-2 border-current bg-primary text-primary-foreground shadow-retro-sm",
          large ? "h-12 w-12 rounded-[4px]" : "h-6 w-6 rounded-[3px]"
        )}
      >
        <Play
          className={cn("translate-x-px fill-current", large ? "h-7 w-7" : "h-3.5 w-3.5")}
        />
      </span>
      <span
        className={cn(
          "font-display font-black uppercase leading-none tracking-wide",
          large ? "text-3xl sm:text-4xl" : "text-base"
        )}
      >
        Смотрим <span className="text-primary">вместе</span>
      </span>
    </span>
  );
}
