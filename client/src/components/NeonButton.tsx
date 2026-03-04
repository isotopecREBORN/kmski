import { ButtonHTMLAttributes, forwardRef } from "react";
import { cn } from "@/lib/utils";
import { Loader2 } from "lucide-react";
import { motion } from "framer-motion";

interface NeonButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'solid' | 'outline' | 'ghost';
  isLoading?: boolean;
}

export const NeonButton = forwardRef<HTMLButtonElement, NeonButtonProps>(
  ({ className, variant = 'solid', isLoading, children, disabled, ...props }, ref) => {
    return (
      <motion.button
        ref={ref}
        disabled={disabled || isLoading}
        whileHover={{ y: -2 }}
        whileTap={{ scale: 0.98 }}
        className={cn(
          "relative w-full py-4 px-6 rounded-2xl font-display font-black tracking-widest uppercase transition-all duration-300 flex items-center justify-center gap-2 overflow-hidden group neo-shadow",
          variant === 'solid'
            ? "bg-primary text-black shadow-[0_0_20px_rgba(0,255,0,0.2)] hover:shadow-[0_0_30px_rgba(0,255,0,0.4)] border border-primary/50"
            : variant === 'outline'
            ? "bg-transparent text-primary border-2 border-primary/50 hover:bg-primary/10"
            : "bg-transparent text-muted-foreground hover:text-primary hover:bg-primary/5",
          "disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:translate-y-0 disabled:hover:shadow-none",
          className
        )}
        {...props}
      >
        {/* Shine effect for solid button */}
        {variant === 'solid' && !disabled && !isLoading && (
          <div className="absolute inset-0 -translate-x-full bg-gradient-to-r from-transparent via-white/40 to-transparent group-hover:animate-[shimmer_1.5s_infinite]" />
        )}
        
        {isLoading ? <Loader2 className="w-5 h-5 animate-spin" /> : children}
      </motion.button>
    );
  }
);
NeonButton.displayName = "NeonButton";
