import { ButtonHTMLAttributes, forwardRef } from "react";
import { cn } from "@/lib/utils";
import { Loader2 } from "lucide-react";
import { motion, type HTMLMotionProps } from "framer-motion";

type MotionButtonBase = Omit<ButtonHTMLAttributes<HTMLButtonElement>, "onAnimationStart" | "onAnimationEnd"> &
  HTMLMotionProps<"button">;

interface NeonButtonProps extends MotionButtonBase {
  variant?: "solid" | "outline" | "ghost";
  isLoading?: boolean;
}

export const NeonButton = forwardRef<HTMLButtonElement, NeonButtonProps>(
  ({ className, variant = "solid", isLoading, children, disabled, ...props }, ref) => {
    return (
      <motion.button
        ref={ref}
        disabled={disabled || isLoading}
        whileHover={{ y: -2 }}
        whileTap={{ scale: 0.985 }}
        className={cn(
          "relative flex w-full items-center justify-center gap-2 overflow-hidden rounded-md border px-6 py-3.5 text-sm font-semibold uppercase tracking-widest transition-colors duration-200",
          variant === "solid"
            ? "border-border bg-secondary text-foreground hover:bg-muted"
            : variant === "outline"
              ? "border-border bg-transparent text-foreground hover:bg-muted/60"
              : "border-transparent bg-transparent text-muted-foreground hover:bg-muted/50 hover:text-foreground",
          "disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:translate-y-0",
          className,
        )}
        {...props}
      >
        {isLoading ? <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" /> : children}
      </motion.button>
    );
  },
);

NeonButton.displayName = "NeonButton";
