import {
  ArrowLeftRight,
  ChevronLeft,
  ChevronRight,
  DatabaseBackup,
  Heart,
  LayoutDashboard,
  PiggyBank,
  Repeat,
  Tags,
  UserCog,
  Wallet,
} from 'lucide-react';
import { Language, UI_TEXT } from '../i18n/translations';
import { AppView } from '../types/finance';

interface NavigationProps {
  activeView: AppView;
  onSelectView: (view: AppView) => void;
  collapsed: boolean;
  onToggleCollapse: () => void;
  userEmail: string | null;
  isDemo: boolean;
  lang: Language;
}

const NAV_ICONS: Record<AppView, typeof LayoutDashboard> = {
  resumo: LayoutDashboard,
  lancamentos: ArrowLeftRight,
  caixinhas: PiggyBank,
  desejos: Heart,
  contas: Wallet,
  categorias: Tags,
  recorrencias: Repeat,
  backup: DatabaseBackup,
  conta: UserCog,
};

const PRIMARY_NAV: AppView[] = [
  'resumo',
  'lancamentos',
  'caixinhas',
  'desejos',
];

const SETTINGS_NAV: AppView[] = [
  'contas',
  'categorias',
  'recorrencias',
  'backup',
  'conta',
];

const ALL_NAV: AppView[] = [...PRIMARY_NAV, ...SETTINGS_NAV];

export function Sidebar({
  activeView,
  onSelectView,
  collapsed,
  onToggleCollapse,
  userEmail,
  isDemo,
  lang,
}: NavigationProps) {
  const t = UI_TEXT[lang];

  const renderDesktopItem = (id: AppView) => {
    const Icon = NAV_ICONS[id];
    const active = activeView === id;
    return (
      <button
        key={id}
        type="button"
        title={collapsed ? t.nav[id] : undefined}
        aria-label={t.nav[id]}
        onClick={() => onSelectView(id)}
        className={`w-full flex items-center text-sm font-medium rounded-xl transition-colors whitespace-nowrap cursor-pointer ${
          collapsed ? 'justify-center px-0 py-2.5' : 'gap-3 px-3.5 py-2.5'
        } ${
          active
            ? 'bg-[#E8EDE2] dark:bg-[#22301E] text-[#23331E] dark:text-[#CBE3C0]'
            : 'text-[#625F53] dark:text-[#9BA896] hover:bg-[#EFE9DC] dark:hover:bg-[#1C251A] hover:text-[#1F211B] dark:hover:text-[#EAF0E7]'
        }`}
      >
        <Icon
          className={`h-4 w-4 shrink-0 ${
            active
              ? 'text-[#3F5A36] dark:text-[#86C976]'
              : 'text-[#7A7566] dark:text-[#7A8775]'
          }`}
        />
        {!collapsed && <span className="truncate">{t.nav[id]}</span>}
      </button>
    );
  };

  return (
    <>
      {/* Desktop sidebar (recolhível com seta) */}
      <aside
        className={`hidden lg:flex lg:shrink-0 lg:sticky lg:top-0 lg:h-screen flex-col bg-[#FAF6EE] dark:bg-[#141A13] border-r border-[#DFD6C5] dark:border-[#273125] transition-[width] duration-200 relative ${
          collapsed ? 'lg:w-[72px]' : 'lg:w-60'
        }`}
      >
        <div
          className={`h-16 shrink-0 flex items-center border-b border-[#DFD6C5] dark:border-[#273125] ${
            collapsed ? 'justify-center px-2' : 'justify-between px-5'
          }`}
        >
          <button
            type="button"
            onClick={() => onSelectView('resumo')}
            title="FinPlan"
            className="inline-flex items-center gap-2.5 text-lg font-bold tracking-tight text-[#23331E] dark:text-[#DCE8D6] whitespace-nowrap cursor-pointer min-w-0"
          >
            <img
              src="/finplan-icon.jpg"
              alt="FinPlan"
              className="h-8 w-8 rounded-lg object-cover shrink-0 border border-[#DFD6C5] dark:border-[#2E3A2B]"
            />
            {!collapsed && <span className="truncate">FinPlan</span>}
          </button>

          {!collapsed && (
            <button
              type="button"
              onClick={onToggleCollapse}
              title={t.sidebar.collapse}
              aria-label={t.sidebar.collapse}
              className="h-7 w-7 inline-flex items-center justify-center rounded-lg text-[#625F53] dark:text-[#9BA896] hover:bg-[#EFE9DC] dark:hover:bg-[#1C251A] hover:text-[#1F211B] dark:hover:text-[#EAF0E7] cursor-pointer shrink-0"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
          )}
        </div>

        {/* Seta flutuante para expandir quando recolhida */}
        {collapsed && (
          <button
            type="button"
            onClick={onToggleCollapse}
            title={t.sidebar.expand}
            aria-label={t.sidebar.expand}
            className="absolute -right-3 top-20 z-30 h-6 w-6 rounded-full bg-[#FAF6EE] dark:bg-[#1C251A] border border-[#DFD6C5] dark:border-[#2E3A2B] text-[#625F53] dark:text-[#CFE4C8] hover:text-[#1F211B] dark:hover:text-white shadow-xs inline-flex items-center justify-center cursor-pointer"
          >
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
        )}

        <nav
          className="flex-1 overflow-y-auto table-scroll px-2.5 py-4 space-y-4"
          aria-label={lang === 'en' ? 'Main navigation' : 'Navegação principal'}
        >
          <div className="space-y-1">{PRIMARY_NAV.map(renderDesktopItem)}</div>

          <div className="border-t border-[#DFD6C5] dark:border-[#273125] pt-3 space-y-1">
            {!collapsed && (
              <p className="px-3.5 pb-1 text-[10px] font-semibold uppercase tracking-wider text-[#867F70] dark:text-[#6E7C6A]">
                {t.sidebar.manage}
              </p>
            )}
            {SETTINGS_NAV.map(renderDesktopItem)}
          </div>
        </nav>

        <div
          className={`py-4 shrink-0 border-t border-[#DFD6C5] dark:border-[#273125] ${
            collapsed ? 'px-2 text-center' : 'px-5'
          }`}
        >
          {collapsed ? (
            <span
              title={isDemo ? t.demoShort : (userEmail ?? t.connectedAccount)}
              className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-[#E8EDE2] dark:bg-[#22301E] text-xs font-semibold text-[#23331E] dark:text-[#CBE3C0]"
            >
              {(isDemo ? 'D' : (userEmail?.[0] ?? 'F')).toUpperCase()}
            </span>
          ) : (
            <>
              <p className="text-xs font-medium text-[#1F211B] dark:text-[#EAF0E7] truncate">
                {isDemo ? t.demoShort : (userEmail ?? t.connectedAccount)}
              </p>
              <p className="text-[11px] text-[#625F53] dark:text-[#9BA896] mt-0.5">
                {isDemo ? t.savedLocal : t.syncedSupabase}
              </p>
            </>
          )}
        </div>
      </aside>

      {/* Mobile bottom navigation (rolável para acesso direto a todas as áreas) */}
      <nav
        aria-label={lang === 'en' ? 'Bottom navigation' : 'Navegação inferior'}
        className="lg:hidden fixed bottom-0 inset-x-0 z-30 h-16 bg-[#FAF6EE]/95 dark:bg-[#141A13]/95 backdrop-blur-xs border-t border-[#DFD6C5] dark:border-[#273125] flex items-stretch overflow-x-auto table-scroll pb-[env(safe-area-inset-bottom)]"
      >
        {ALL_NAV.map((id) => {
          const Icon = NAV_ICONS[id];
          const active = activeView === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => onSelectView(id)}
              className={`shrink-0 min-w-[74px] flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium transition-colors cursor-pointer px-2 ${
                active
                  ? 'text-[#3F5A36] dark:text-[#86C976]'
                  : 'text-[#625F53] dark:text-[#9BA896]'
              }`}
            >
              <Icon className="h-5 w-5 shrink-0" />
              <span className="truncate max-w-full">{t.nav[id]}</span>
            </button>
          );
        })}
      </nav>
    </>
  );
}
