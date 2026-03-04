import { useLocation } from "wouter";
import { Layout } from "@/components/Layout";
import { NeonButton } from "@/components/NeonButton";
import { ShieldCheck, ArrowRight } from "lucide-react";

export default function Home() {
  const [, setLocation] = useLocation();

  return (
    <Layout>
      <div className="flex-1 flex flex-col items-center justify-center p-6 text-center animate-in fade-in slide-in-from-bottom-8 duration-700">
        
        <div className="w-24 h-24 rounded-full border-2 border-primary/30 flex items-center justify-center mb-8 relative neon-border">
          <div className="absolute inset-0 bg-primary/20 rounded-full animate-pulse" />
          <ShieldCheck className="w-12 h-12 text-primary relative z-10" />
        </div>

        <h1 className="text-3xl font-display font-bold text-white mb-2 leading-tight">
          ВЫ ЯВЛЯЕТЕСЬ НАШИМ <span className="text-primary neon-text">ПАРТНЁРОМ?</span>
        </h1>
        
        <p className="text-muted-foreground mt-4 mb-12 max-w-xs">
          Для доступа к приложению необходимо подтвердить статус партнера.
        </p>

        <div className="w-full space-y-4">
          <NeonButton onClick={() => setLocation('/login')}>
            ДА, Я ПАРТНЕР <ArrowRight className="w-5 h-5" />
          </NeonButton>
          
          <NeonButton variant="outline" onClick={() => setLocation('/country')}>
            НЕТ, СТАТЬ ПАРТНЕРОМ
          </NeonButton>
        </div>
      </div>
    </Layout>
  );
}
