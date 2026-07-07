import { Switch, Route, useLocation } from "wouter";
import { queryClient } from "./lib/queryClient";
import { QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import NotFound from "@/pages/not-found";

import Home from "@/pages/Home";
import Login from "@/pages/Login";
import CountrySelect from "@/pages/CountrySelect";
import RegisterRu from "@/pages/RegisterRu";
import RegisterOther from "@/pages/RegisterOther";
import Dashboard from "@/pages/Dashboard";
import Signals from "@/pages/Signals";
import Mine from "@/pages/Mine";
import News from "@/pages/News";
import Education from "@/pages/Education";
import Tournaments from "@/pages/Tournaments";
import AdminPanel from "@/pages/AdminPanel";
import AdminAnalytics from "@/pages/AdminAnalytics";
import CopyTrading from "@/pages/CopyTrading";
import Profile from "@/pages/Profile";
import RiskManagement from "@/pages/RiskManagement";
import Leaderboard from "@/pages/Leaderboard";
import TraderDetails from "@/pages/TraderDetails";
import LowBalance from "@/pages/LowBalance";
import UidAlreadyRegistered from "@/pages/UidAlreadyRegistered";
import Tasks from "@/pages/Tasks";
import Market from "@/pages/Market";
import Game from "@/pages/Game";
import { useEffect } from "react";
import { bootstrapTelegramIdentity } from "@/lib/admin";
import { LanguageProvider } from "@/lib/i18n";
import { TelegramGate } from "@/components/TelegramGate";

function Router() {
  const [location] = useLocation();
  const forcedLanguage = location === "/admin" || location.startsWith("/admin/") ? "ru" : undefined;

  return (
    <LanguageProvider forcedLanguage={forcedLanguage}>
      <Switch>
        <Route path="/" component={Home} />
        <Route path="/login" component={Login} />
        <Route path="/country" component={CountrySelect} />
        <Route path="/register-ru" component={RegisterRu} />
        <Route path="/register-other" component={RegisterOther} />
        <Route path="/low-balance" component={LowBalance} />
        <Route path="/uid-already-registered" component={UidAlreadyRegistered} />
        <Route path="/dashboard" component={Dashboard} />
        <Route path="/signals" component={Signals} />
        <Route path="/mine" component={Mine} />
        <Route path="/news" component={News} />
        <Route path="/education" component={Education} />
        <Route path="/tournaments" component={Tournaments} />
        <Route path="/admin" component={AdminPanel} />
        <Route path="/admin/analytics" component={AdminAnalytics} />
        <Route path="/copytrading" component={CopyTrading} />
        <Route path="/profile" component={Profile} />
        <Route path="/tasks" component={Tasks} />
        <Route path="/market" component={Market} />
        <Route path="/game" component={Game} />
        <Route path="/risk-management" component={RiskManagement} />
        <Route path="/leaderboard" component={Leaderboard} />
        <Route path="/leaderboard/:uid" component={TraderDetails} />
        <Route component={NotFound} />
      </Switch>
    </LanguageProvider>
  );
}

function App() {
  useEffect(() => {
    bootstrapTelegramIdentity();
  }, []);

  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <Toaster />
        <TelegramGate>
          <Router />
        </TelegramGate>
      </TooltipProvider>
    </QueryClientProvider>
  );
}

export default App;
