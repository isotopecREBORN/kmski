import { useState } from "react";
import { useLocation } from "wouter";
import { Layout } from "@/components/Layout";
import { NeonButton } from "@/components/NeonButton";
import { useVerifyUid } from "@/hooks/use-verify";
import { useToast } from "@/hooks/use-toast";
import { KeyRound, ChevronLeft } from "lucide-react";

export default function Login() {
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const verifyMutation = useVerifyUid();
  const [uid, setUid] = useState("");

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!uid.trim()) return;

    verifyMutation.mutate(uid, {
      onSuccess: () => {
        toast({
          title: "Успешно!",
          description: "Доступ разрешен.",
          className: "bg-black border-primary text-primary font-display",
        });
        setLocation('/dashboard');
      },
      onError: (err) => {
        toast({
          variant: "destructive",
          title: "Ошибка доступа",
          description: err.message,
          className: "bg-black border-destructive font-display",
        });
        // Redirect to registration on failure
        setTimeout(() => setLocation('/country'), 1500);
      }
    });
  };

  return (
    <Layout>
      <div className="p-6 pt-12 flex flex-col flex-1 animate-in fade-in slide-in-from-right-8 duration-500">
        <button 
          onClick={() => setLocation('/')}
          className="w-10 h-10 rounded-full bg-white/5 flex items-center justify-center text-white/70 hover:text-primary hover:bg-primary/10 transition-colors mb-8"
        >
          <ChevronLeft className="w-6 h-6" />
        </button>

        <div className="mb-10">
          <div className="w-16 h-16 rounded-2xl bg-primary/10 flex items-center justify-center mb-6 border border-primary/20">
            <KeyRound className="w-8 h-8 text-primary" />
          </div>
          <h1 className="text-3xl font-display font-bold text-white mb-2">ВХОД</h1>
          <p className="text-muted-foreground text-sm">
            Введите ваш <span className="text-white">PocketOption ID</span> для проверки статуса
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-6 mt-auto mb-12">
          <div className="space-y-2">
            <label className="text-xs font-display text-primary/80 uppercase tracking-wider ml-1">
              Ваш UID
            </label>
            <input
              type="text"
              value={uid}
              onChange={(e) => setUid(e.target.value)}
              placeholder="Например: 12345678"
              className="w-full bg-black/50 border border-white/10 rounded-xl px-5 py-4 text-white placeholder:text-white/20 focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary transition-all font-mono text-lg"
              autoFocus
            />
          </div>

          <NeonButton 
            type="submit" 
            disabled={!uid.trim()}
            isLoading={verifyMutation.isPending}
          >
            ВОЙТИ
          </NeonButton>
        </form>
      </div>
    </Layout>
  );
}
