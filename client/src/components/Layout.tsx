import { ReactNode } from "react";
import { cn } from "@/lib/utils";

function GridBackdrop() {
  return (
    <svg
      className="pointer-events-none absolute inset-0 h-full w-full text-border opacity-[0.35]"
      xmlns="http://www.w3.org/2000/svg"
      preserveAspectRatio="none"
    >
      <defs>
        <pattern id="app-grid" width="24" height="24" patternUnits="userSpaceOnUse">
          <path d="M 24 0 L 0 0 0 24" fill="none" stroke="currentColor" strokeWidth="0.5" />
        </pattern>
      </defs>
      <rect width="100%" height="100%" fill="url(#app-grid)" />
      <line x1="0" y1="0" x2="100%" y2="100%" stroke="currentColor" strokeWidth="0.33" opacity="0.2" />
      <line x1="100%" y1="0" x2="0" y2="100%" stroke="currentColor" strokeWidth="0.33" opacity="0.2" />
    </svg>
  );
}

export function Layout({
  children,
  wide = false,
}: {
  children: ReactNode;
  wide?: boolean;
}) {
  return (
    <div className="relative flex min-h-[100dvh] flex-col items-center overflow-x-hidden bg-background text-foreground">
      <div className="pointer-events-none absolute inset-0">
        <GridBackdrop />
      </div>

      <main
        className={cn(
          "app-shell relative z-10 mx-auto h-[100dvh] w-full overflow-x-hidden overflow-y-auto border-x border-border custom-scrollbar",
          wide
            ? "max-w-[1440px] md:my-3 md:h-[calc(100dvh-1.5rem)] md:rounded-[1.5rem] md:border"
            : "max-w-[420px] md:my-3 md:h-[calc(100dvh-1.5rem)] md:rounded-[1.75rem] md:border",
        )}
      >
        {children}
      </main>
    </div>
  );
}
