import {
  ArrowLeftRight,
  LayoutDashboard,
  MoreHorizontal,
  PiggyBank,
} from 'lucide-react';
import { Language, UI_TEXT } from '../i18n/translations';
import { AppView } from '../types/finance';

interface NavigationProps {
  activeView: AppView;
  onSelectView: (view: AppView) => void;
  userEmail: string | null;
  isDemo: boolean;
  lang: Language;
}

const NAV_ICONS: Record<AppView, typeof LayoutDashboard> = {
  resumo: LayoutDashboard,
  lancamentos: ArrowLeftRight,
  caixinhas: PiggyBank,
  mais: MoreHorizontal,
};

const NAV_ORDER: AppView[] = ['resumo', 'lancamentos', 'caixinhas', 'mais'];

export function Sidebar({
  activeView,
  onSelectView,
  userEmail,
  isDemo,
  lang,
}: NavigationProps) {
  const t = UI_TEXT[lang];

  return (
    <>
      {/* Desktop sidebar */}
      <aside className="hidden lg:flex lg:w-60 lg:shrink-0 lg:sticky lg:top-0 lg:h-screen flex-col bg-white dark:bg-[#141A13] border-r border-[#E2E5DF] dark:border-[#273125]">
        <div className="h-16 px-6 flex items-center border-b border-[#E2E5DF] dark:border-[#273125]">
          <button
            type="button"
            onClick={() => onSelectView('resumo')}
            className="text-xl font-bold tracking-tight text-[#23331E] dark:text-[#DCE8D6] whitespace-nowrap cursor-pointer"
          >
            FinPlan
          </button>
        </div>

        <nav
          className="flex-1 px-3 py-5 space-y-1"
          aria-label={lang === 'en' ? 'Main navigation' : 'Navegação principal'}
        >
          {NAV_ORDER.map((id) => {
            const Icon = NAV_ICONS[id];
            const active = activeView === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => onSelectView(id)}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 text-sm font-medium rounded-xl transition-colors whitespace-nowrap cursor-pointer ${
                  active
                    ? 'bg-[#EEF2EC] dark:bg-[#22301E] text-[#23331E] dark:text-[#CBE3C0]'
                    : 'text-[#5A6357] dark:text-[#9BA896] hover:bg-[#F6F7F5] dark:hover:bg-[#1C251A] hover:text-[#161B15] dark:hover:text-[#EAF0E7]'
                }`}
              >
                <Icon
                  className={`h-4 w-4 shrink-0 ${
                    active
                      ? 'text-[#3F5A36] dark:text-[#86C976]'
                      : 'text-[#7C8579] dark:text-[#7A8775]'
                  }`}
                />
                <span>{t.nav[id]}</span>
              </button>
            );
          })}
        </nav>

        <div className="px-5 py-4 border-t border-[#E2E5DF] dark:border-[#273125]">
          <p className="text-xs font-medium text-[#161B15] dark:text-[#EAF0E7] truncate">
            {isDemo ? t.demoShort : (userEmail ?? t.connectedAccount)}
          </p>
          <p className="text-[11px] text-[#5A6357] dark:text-[#9BA896] mt-0.5">
            {isDemo ? t.savedLocal : t.syncedSupabase}
          </p>
        </div>
      </aside>

      {/* Mobile bottom navigation */}
      <nav
        aria-label={lang === 'en' ? 'Bottom navigation' : 'Navegação inferior'}
        className="lg:hidden fixed bottom-0 inset-x-0 z-30 h-16 bg-white/95 dark:bg-[#141A13]/95 backdrop-blur-xs border-t border-[#E2E5DF] dark:border-[#273125] grid grid-cols-4 pb-[env(safe-area-inset-bottom)]"
      >
        {NAV_ORDER.map((id) => {
          const Icon = NAV_ICONS[id];
          const active = activeView === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => onSelectView(id)}
              className={`flex flex-col items-center justify-center gap-1 text-[11px] font-medium transition-colors cursor-pointer ${
                active
                  ? 'text-[#3F5A36] dark:text-[#86C976]'
                  : 'text-[#5A6357] dark:text-[#9BA896]'
              }`}
            >
              <Icon className="h-5 w-5" />
              <span>{t.nav[id]}</span>
            </button>
          );
        })}
      </nav>
    </>
  );
}
