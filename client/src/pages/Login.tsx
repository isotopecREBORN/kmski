import { useState } from "react";
import { useLocation } from "wouter";
import { Layout } from "@/components/Layout";
import { NeonButton } from "@/components/NeonButton";
import { useVerifyUid } from "@/hooks/use-verify";
import { useToast } from "@/hooks/use-toast";
import { KeyRound, ArrowLeft } from "lucide-react";
import { motion } from "framer-motion";

export default function Login() {
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const verifyMutation = useVerifyUid();
  const [uid, setUid] = useState("");

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!uid.trim()) return;

    verifyMutation.mutate(uid, {
      onSuccess: (data) => {
        if (data.success) {
          toast({
            title: "Успешно!",
            description: "Доступ разрешен.",
            className: "bg-black border-primary text-primary font-display",
          });
          setLocation('/dashboard');
        } else {
          toast({
            variant: "destructive",
            title: "Ошибка доступа",
            description: data.message,
            className: "bg-black border-destructive font-display",
          });
          setTimeout(() => setLocation('/country'), 1500);
        }
      },
      onError: (err: any) => {
        toast({
          variant: "destructive",
          title: "Ошибка сервера",
          description: err.message,
          className: "bg-black border-destructive font-display",
        });
      }
    });
  };

  return (
    <Layout>
      <div className="flex flex-col flex-1 p-6 items-center justify-center bg-[radial-gradient(circle_at_center,rgba(0,255,0,0.03),transparent_70%)]">
        <motion.button 
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          onClick={() => setLocation("/")}
          className="absolute top-8 left-6 p-3 rounded-2xl bg-secondary border border-white/5 text-muted-foreground hover:text-primary transition-colors"
        >
          <ArrowLeft className="w-5 h-5" />
        </motion.button>

        <motion.div 
          initial={{ y: 20, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          className="w-full max-w-sm space-y-12 text-center"
        >
          <div className="space-y-4">
            <h1 className="text-5xl font-black text-white tracking-tighter uppercase italic">Вход</h1>
            <p className="text-sm text-muted-foreground font-bold uppercase tracking-[0.2em]">Введите ваш PocketOption ID</p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-6">
            <div className="relative group">
              <div className="absolute inset-y-0 left-5 flex items-center pointer-events-none">
                <KeyRound className="w-5 h-5 text-muted-foreground group-focus-within:text-primary transition-colors" />
              </div>
              <input
                type="text"
                value={uid}
                onChange={(e) => setUid(e.target.value.replace(/\D/g, ''))}
                placeholder="ВВЕДИТЕ ВАШ ID"
                className="w-full bg-secondary/50 border-2 border-white/5 rounded-2xl py-5 pl-14 pr-6 text-white font-display font-black tracking-widest placeholder:text-muted-foreground/30 focus:outline-none focus:border-primary/50 focus:ring-4 focus:ring-primary/10 transition-all text-center"
              />
            </div>

            <NeonButton isLoading={verifyMutation.isPending} type="submit" className="h-16 text-lg">
              ВОЙТИ В СИСТЕМУ
            </NeonButton>
          </form>

          <div className="pt-8">
            <div className="bg-secondary/30 rounded-2xl p-4 border border-white/5 inline-flex items-center gap-3">
              <div className="w-8 h-5 bg-[#0052b4] rounded-sm relative overflow-hidden flex flex-col">
                <div className="h-1/3 bg-white" />
                <div className="h-1/3 bg-blue-600" />
                <div className="h-1/3 bg-red-600" />
              </div>
              <span className="text-[10px] font-black tracking-widest text-muted-foreground uppercase">RU - РУССКИЙ</span>
            </div>
          </div>
        </motion.div>
      </div>
    </Layout>
  );
}
