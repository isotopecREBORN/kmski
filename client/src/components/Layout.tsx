import { ReactNode } from "react";

export function Layout({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col items-center relative overflow-hidden">
      {/* Background ambient effects */}
      <div className="absolute top-[-10%] left-1/2 -translate-x-1/2 w-[80vw] h-[40vh] bg-primary/10 blur-[120px] rounded-full pointer-events-none" />
      <div className="absolute bottom-[-10%] right-[-10%] w-[50vw] h-[50vh] bg-primary/5 blur-[100px] rounded-full pointer-events-none" />
      
      {/* Mobile container constraint */}
      <main className="w-full max-w-md min-h-screen flex flex-col relative z-10 bg-black/50 backdrop-blur-3xl border-x border-white/5 shadow-2xl">
        {children}
      </main>
    </div>
  );
}
