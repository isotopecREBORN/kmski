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
  Settings,
  Info
} from "lucide-react";
import { motion } from "framer-motion";

export default function Dashboard() {
  const containerVariants = {
    hidden: { opacity: 0 },
    visible: {
      opacity: 1,
      transition: {
        staggerChildren: 0.1
      }
    }
  };

  const itemVariants = {
    hidden: { y: 20, opacity: 0 },
    visible: { y: 0, opacity: 1 }
  };

  return (
    <Layout>
      <div className="flex flex-col flex-1 pb-24 overflow-y-auto custom-scrollbar bg-[radial-gradient(circle_at_top_right,rgba(0,255,0,0.05),transparent_40%)]">
        {/* Header */}
        <header className="flex items-center justify-between p-6 sticky top-0 z-30 bg-background/80 backdrop-blur-xl border-b border-white/5">
          <motion.h1 
            initial={{ x: -20, opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            className="font-display font-black text-2xl tracking-tighter text-primary neon-text"
          >
            KAMSKI<span className="text-white">TRADE</span>
          </motion.h1>
          <motion.div 
            initial={{ x: 20, opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            className="flex items-center gap-2 bg-secondary/50 px-4 py-2 rounded-2xl border border-white/5 neo-shadow"
          >
            <div className="flex flex-col items-end">
              <span className="text-[10px] text-muted-foreground font-bold uppercase tracking-widest">БАЛАНС</span>
              <div className="flex items-center gap-1.5">
                <span className="font-display font-black text-xl text-white">75</span>
                <span className="text-[10px] text-primary font-bold">PTS</span>
              </div>
            </div>
            <div className="w-8 h-8 rounded-xl bg-primary/20 flex items-center justify-center border border-primary/30">
              <Wallet className="w-4 h-4 text-primary" />
            </div>
          </motion.div>
        </header>

        <motion.div 
          variants={containerVariants}
          initial="hidden"
          animate="visible"
          className="flex flex-col gap-6 p-6"
        >
          {/* Tournament Banner */}
          <motion.div 
            variants={itemVariants}
            className="p-6 rounded-3xl bg-gradient-to-br from-primary/20 via-primary/5 to-transparent border border-primary/20 relative overflow-hidden group cursor-pointer neo-shadow"
          >
            <div className="absolute top-0 right-0 w-32 h-32 bg-primary/10 rounded-full blur-3xl -mr-16 -mt-16 group-hover:bg-primary/20 transition-all duration-700" />
            
            <div className="relative z-10">
              <div className="flex items-center gap-2 mb-4">
                <div className="p-2 rounded-xl bg-primary/20 border border-primary/30">
                  <Trophy className="w-5 h-5 text-primary" />
                </div>
                <span className="text-[10px] font-black tracking-[0.2em] text-primary uppercase">ТУРНИР</span>
              </div>
              <h3 className="font-display font-black text-4xl text-white mb-1 tracking-tighter">$5,000</h3>
              <p className="text-xs text-muted-foreground font-medium mb-6 uppercase tracking-widest">Еженедельный призовой фонд</p>
              
              <button className="flex items-center justify-between w-full bg-white text-black px-6 py-3 rounded-2xl font-display font-black text-xs tracking-widest uppercase hover:bg-primary hover:text-black transition-all group/btn">
                <span>Узнать больше</span>
                <ArrowRight className="w-4 h-4 group-hover/btn:translate-x-1 transition-transform" />
              </button>
            </div>
          </motion.div>

          {/* Grid */}
          <div className="grid grid-cols-2 gap-4">
            <MenuCard icon={Newspaper} title="Новости" desc="Свежая аналитика" delay={0.1} />
            <MenuCard icon={GraduationCap} title="Обучение" desc="Курсы трейдинга" delay={0.2} />
            <MenuCard icon={ListTodo} title="Задания" desc="Выполняй и получай" delay={0.3} className="col-span-2" />
          </div>

          {/* Status Section */}
          <motion.div variants={itemVariants} className="glass-panel p-6 rounded-3xl flex items-center justify-between">
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 rounded-2xl bg-secondary flex items-center justify-center border border-white/5">
                <Info className="w-6 h-6 text-primary" />
              </div>
              <div>
                <h4 className="text-sm font-bold text-white uppercase tracking-wider">Статус VIP</h4>
                <p className="text-[10px] text-muted-foreground font-medium uppercase tracking-widest">Активен до 12.04.2026</p>
              </div>
            </div>
            <div className="w-2 h-2 rounded-full bg-primary animate-pulse shadow-[0_0_10px_#00ff00]" />
          </motion.div>
        </motion.div>
      </div>

      {/* Bottom Navigation */}
      <div className="fixed bottom-6 left-6 right-6 h-20 bg-card/40 backdrop-blur-2xl border border-white/5 rounded-[2.5rem] flex items-center justify-around px-4 z-50 neo-shadow">
        <NavButton icon={Home} label="Home" active />
        <NavButton icon={LineChart} label="Trade" />
        <NavButton icon={ListTodo} label="Tasks" />
        <NavButton icon={User} label="Profile" />
      </div>
    </Layout>
  );
}

function MenuCard({ icon: Icon, title, desc, className, delay }: { icon: any, title: string, desc: string, className?: string, delay: number }) {
  return (
    <motion.div 
      initial={{ y: 20, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      transition={{ delay }}
      className={`glass-panel p-5 rounded-[2rem] flex flex-col items-start gap-4 cursor-pointer group hover:border-primary/50 transition-all duration-500 ${className || ''}`}
    >
      <div className="w-12 h-12 rounded-2xl bg-secondary flex items-center justify-center border border-white/5 group-hover:border-primary/30 group-hover:bg-primary/10 transition-all">
        <Icon className="w-5 h-5 text-white group-hover:text-primary transition-colors" />
      </div>
      <div>
        <h3 className="font-display font-black text-sm tracking-tight text-white mb-0.5 group-hover:text-primary transition-colors uppercase">
          {title}
        </h3>
        <p className="text-[10px] text-muted-foreground font-medium uppercase tracking-widest">{desc}</p>
      </div>
    </motion.div>
  );
}

function NavButton({ icon: Icon, label, active }: { icon: any, label: string, active?: boolean }) {
  return (
    <button className="flex flex-col items-center justify-center gap-1 w-14 group relative">
      {active && (
        <motion.div 
          layoutId="nav-active"
          className="absolute -top-1 w-1 h-1 rounded-full bg-primary shadow-[0_0_10px_#00ff00]"
        />
      )}
      <div className={`p-2 rounded-2xl transition-all duration-300 ${active ? 'text-primary' : 'text-muted-foreground group-hover:text-white'}`}>
        <Icon className={`w-6 h-6 ${active ? 'drop-shadow-[0_0_8px_rgba(0,255,0,0.5)]' : ''}`} />
      </div>
      <span className={`text-[8px] font-black uppercase tracking-widest transition-colors ${active ? 'text-primary' : 'text-muted-foreground'}`}>
        {label}
      </span>
    </button>
  );
}
