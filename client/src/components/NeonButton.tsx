import { ButtonHTMLAttributes, forwardRef } from "react";
import { cn } from "@/lib/utils";
import { Loader2 } from "lucide-react";

interface NeonButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'solid' | 'outline' | 'ghost';
  isLoading?: boolean;
}

export const NeonButton = forwardRef<HTMLButtonElement, NeonButtonProps>(
  ({ className, variant = 'solid', isLoading, children, disabled, ...props }, ref) => {
    return (
      <button
        ref={ref}
        disabled={disabled || isLoading}
        className={cn(
          "relative w-full py-4 px-6 rounded-xl font-display font-bold tracking-widest uppercase transition-all duration-300 flex items-center justify-center gap-2 overflow-hidden group",
          variant === 'solid'
            ? "bg-primary text-primary-foreground shadow-[0_0_15px_rgba(0,255,0,0.3)] hover:shadow-[0_0_25px_rgba(0,255,0,0.5)] hover:-translate-y-0.5 active:translate-y-0 border border-primary/50"
            : variant === 'outline'
            ? "bg-transparent text-primary border-2 border-primary neon-border hover:bg-primary/10 hover:-translate-y-0.5 active:translate-y-0"
            : "bg-transparent text-muted-foreground hover:text-primary hover:bg-primary/5",
          "disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:translate-y-0 disabled:hover:shadow-none disabled:hover:bg-transparent",
          className
        )}
        {...props}
      >
        {/* Shine effect for solid button */}
        {variant === 'solid' && !disabled && !isLoading && (
          <div className="absolute inset-0 -translate-x-full bg-gradient-to-r from-transparent via-white/40 to-transparent group-hover:animate-[shimmer_1.5s_infinite]" />
        )}
        
        {isLoading ? <Loader2 className="w-5 h-5 animate-spin" /> : children}
      </button>
    );
  }
);
NeonButton.displayName = "NeonButton";
