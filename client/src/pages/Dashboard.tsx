import { Layout } from "@/components/Layout";
import { 
  Wallet, 
  Newspaper, 
  GraduationCap, 
  ListTodo, 
  Trophy, 
  ArrowRight,
  Home,
  LineChart,
  User,
  Settings
} from "lucide-react";

export default function Dashboard() {
  return (
    <Layout>
      <div className="flex flex-col flex-1 pb-20 overflow-y-auto custom-scrollbar animate-in fade-in duration-700">
        {/* Header */}
        <header className="flex items-center justify-between p-6 border-b border-white/5 bg-black/20 sticky top-0 z-20 backdrop-blur-md">
          <h1 className="font-display font-bold text-2xl tracking-wider text-primary neon-text">
            KAMSKI<span className="text-white">TRADE</span>
          </h1>
          <div className="flex items-center gap-2 bg-primary/10 px-4 py-2 rounded-full border border-primary/30 shadow-[0_0_10px_rgba(0,255,0,0.1)]">
            <Wallet className="w-4 h-4 text-primary" />
            <span className="font-mono font-bold text-white">75</span>
          </div>
        </header>

        {/* Tournament Banner */}
        <div className="mx-6 mt-6 p-6 rounded-2xl bg-gradient-to-br from-[#0a2e12] to-black border border-primary/30 relative overflow-hidden group cursor-pointer hover:border-primary transition-all duration-500 hover:shadow-[0_0_20px_rgba(0,255,0,0.15)] hover:-translate-y-1">
          <div className="absolute top-[-50%] right-[-20%] w-48 h-48 bg-primary/20 rounded-full blur-[50px] group-hover:bg-primary/30 transition-colors" />
          
          <div className="relative z-10">
            <Trophy className="w-8 h-8 text-primary mb-4 drop-shadow-[0_0_8px_rgba(0,255,0,0.8)]" />
            <h3 className="font-display font-bold text-lg text-white mb-1 uppercase tracking-wide">Weekly Tournament</h3>
            <p className="text-primary font-mono text-3xl font-bold mb-4 neon-text">$5,000</p>
            <div className="flex items-center text-sm font-semibold text-primary/80 gap-2 group-hover:text-primary transition-colors">
              <span>УЧАСТВОВАТЬ</span> <ArrowRight className="w-4 h-4" />
            </div>
          </div>
        </div>

        {/* Menu Grid */}
        <div className="grid grid-cols-2 gap-4 p-6">
          <MenuCard icon={Newspaper} title="НОВОСТИ" delay="100ms" />
          <MenuCard icon={GraduationCap} title="ОБУЧЕНИЕ" delay="200ms" />
          <MenuCard icon={ListTodo} title="ЗАДАНИЯ" delay="300ms" className="col-span-2" />
        </div>
      </div>

      {/* Bottom Navigation */}
      <div className="absolute bottom-0 left-0 right-0 h-20 bg-black/80 backdrop-blur-xl border-t border-white/10 flex items-center justify-around px-6 z-30">
        <NavButton icon={Home} label="Главная" active />
        <NavButton icon={LineChart} label="Торговля" />
        <NavButton icon={User} label="Профиль" />
        <NavButton icon={Settings} label="Настройки" />
      </div>
    </Layout>
  );
}

function MenuCard({ icon: Icon, title, className, delay }: { icon: any, title: string, className?: string, delay: string }) {
  return (
    <div 
      className={`glass-panel p-6 rounded-2xl flex flex-col items-center justify-center gap-4 cursor-pointer hover:bg-white/5 hover:border-primary/50 transition-all duration-300 group ${className || ''}`}
      style={{ animationDelay: delay, animationFillMode: 'both' }}
    >
      <div className="w-14 h-14 rounded-full bg-black/50 border border-white/10 flex items-center justify-center group-hover:border-primary group-hover:shadow-[0_0_15px_rgba(0,255,0,0.3)] transition-all">
        <Icon className="w-6 h-6 text-white/70 group-hover:text-primary transition-colors" />
      </div>
      <span className="font-display font-bold text-xs tracking-widest text-white/80 group-hover:text-white transition-colors">
        {title}
      </span>
    </div>
  );
}

function NavButton({ icon: Icon, label, active }: { icon: any, label: string, active?: boolean }) {
  return (
    <button className="flex flex-col items-center justify-center gap-1.5 w-16 group">
      <div className={`relative p-2 rounded-xl transition-all duration-300 ${active ? 'bg-primary/10 text-primary' : 'text-muted-foreground group-hover:text-white group-hover:bg-white/5'}`}>
        <Icon className={`w-6 h-6 ${active ? 'drop-shadow-[0_0_8px_rgba(0,255,0,0.8)]' : ''}`} />
      </div>
      <span className={`text-[10px] font-medium transition-colors ${active ? 'text-primary' : 'text-muted-foreground'}`}>
        {label}
      </span>
    </button>
  );
}
