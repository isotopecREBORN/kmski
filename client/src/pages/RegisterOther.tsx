import { useLocation } from "wouter";
import { Layout } from "@/components/Layout";
import { NeonButton } from "@/components/NeonButton";
import { Globe2, ChevronLeft, ExternalLink } from "lucide-react";

export default function RegisterOther() {
  const [, setLocation] = useLocation();
  
  const handleRegisterClick = () => {
    window.open('https://u2.shortink.io/register?utm_campaign=5982&utm_source=affiliate&utm_medium=sr&a=xWoVsrBgDIPDkj&ac=rabotaet', '_blank');
  };

  return (
    <Layout>
      <div className="p-6 pt-12 flex flex-col flex-1 animate-in fade-in zoom-in-95 duration-500">
        <button 
          onClick={() => setLocation('/country')}
          className="w-10 h-10 rounded-full bg-white/5 flex items-center justify-center text-white/70 hover:text-primary hover:bg-primary/10 transition-colors mb-6"
        >
          <ChevronLeft className="w-6 h-6" />
        </button>

        <div className="glass-panel p-6 rounded-2xl mb-8 border-primary/20">
          <div className="flex items-center gap-4 mb-4">
            <div className="w-12 h-12 bg-primary/10 rounded-full flex items-center justify-center border border-primary/30">
              <Globe2 className="w-6 h-6 text-primary" />
            </div>
            <h1 className="text-xl font-display font-bold text-white uppercase leading-tight">
              Регистрация <br/><span className="text-primary">На PocketOption</span>
            </h1>
          </div>
          
          <div className="space-y-4 text-sm text-muted-foreground">
            <p>1. Нажмите кнопку "РЕГИСТРАЦИЯ" ниже.</p>
            <p>2. Пройдите процесс создания аккаунта у брокера.</p>
            <p>3. Скопируйте ваш уникальный идентификатор (UID).</p>
            <p>4. Вернитесь в приложение и перейдите к входу.</p>
          </div>
        </div>

        <div className="space-y-4 mt-auto mb-12">
          <NeonButton onClick={handleRegisterClick} className="shadow-[0_0_20px_rgba(0,255,0,0.2)]">
            РЕГИСТРАЦИЯ <ExternalLink className="w-5 h-5" />
          </NeonButton>
          
          <NeonButton variant="outline" onClick={() => setLocation('/login')}>
            ДАЛЕЕ (У МЕНЯ ЕСТЬ UID)
          </NeonButton>
        </div>
      </div>
    </Layout>
  );
}
