import { useState, useCallback } from 'react';
import { AppContext } from '@/lib/app-context';
import type { Language, Role } from '@/lib/types';
import { useToasts, ToastViewport } from '@/components/Toast';
import { Header } from '@/components/Header';
import { Dashboard } from '@/views/Dashboard';
import { RegisterParcel } from '@/views/RegisterParcel';
import { PendingApprovals, GuardReceipt } from '@/views/GuardViews';
import { ParcelHistory } from '@/views/ParcelHistory';
import { TrackParcel, MyParcels, Collection } from '@/views/ResidentViews';
import { Home, Package, ShieldCheck, PackageCheck, History, Search, HandCoins } from 'lucide-react';
import { t } from '@/lib/i18n';

type View =
  | 'dashboard'
  | 'register'
  | 'pending'
  | 'receipt'
  | 'history'
  | 'track'
  | 'my-parcels'
  | 'collection';

function App() {
  const [lang, setLang] = useState<Language>('en');
  const [role, setRole] = useState<Role>('guard');
  const [view, setView] = useState<View>('dashboard');
  const { toasts, push, dismiss } = useToasts();

  const notify = useCallback(
    (kind: 'success' | 'error' | 'info' | 'warning', msg: string) => push(kind, msg),
    [push]
  );

  const nav = useCallback((v: string) => setView(v as View), []);

  // When switching role, return to dashboard.
  const switchRole = useCallback((r: Role) => {
    setRole(r);
    setView('dashboard');
  }, []);

  const guardNav: { key: View; labelKey: string; Icon: typeof Home }[] = [
    { key: 'dashboard', labelKey: 'dashboard', Icon: Home },
    { key: 'register', labelKey: 'register_parcel', Icon: Package },
    { key: 'pending', labelKey: 'pending_approvals', Icon: ShieldCheck },
    { key: 'receipt', labelKey: 'guard_receipt', Icon: PackageCheck },
    { key: 'history', labelKey: 'parcel_history', Icon: History },
  ];

  const residentNav: { key: View; labelKey: string; Icon: typeof Home }[] = [
    { key: 'dashboard', labelKey: 'dashboard', Icon: Home },
    { key: 'my-parcels', labelKey: 'my_parcels', Icon: Package },
    { key: 'track', labelKey: 'track_parcel', Icon: Search },
    { key: 'collection', labelKey: 'collection', Icon: HandCoins },
    { key: 'history', labelKey: 'parcel_history', Icon: History },
  ];

  const navItems = role === 'guard' ? guardNav : residentNav;

  function renderView() {
    switch (view) {
      case 'dashboard':
        return <Dashboard onNavigate={nav} notify={notify} />;
      case 'register':
        return <RegisterParcel notify={notify} onDone={() => setView('dashboard')} />;
      case 'pending':
        return <PendingApprovals notify={notify} />;
      case 'receipt':
        return <GuardReceipt notify={notify} />;
      case 'history':
        return <ParcelHistory notify={notify} />;
      case 'track':
        return <TrackParcel notify={notify} />;
      case 'my-parcels':
        return <MyParcels notify={notify} />;
      case 'collection':
        return <Collection notify={notify} />;
      default:
        return <Dashboard onNavigate={nav} notify={notify} />;
    }
  }

  return (
    <AppContext.Provider value={{ lang, role, setLang, setRole: switchRole }}>
      <div className="min-h-screen bg-slate-50">
        <Header />
        <div className="mx-auto flex max-w-5xl flex-col gap-4 px-4 py-5 pb-28 sm:pb-8 lg:flex-row">
          {/* Side nav (desktop) / bottom nav (mobile) */}
          <nav className="hidden shrink-0 lg:block lg:w-52">
            <ul className="space-y-1">
              {navItems.map((item) => (
                <li key={item.key}>
                  <button
                    onClick={() => setView(item.key)}
                    className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-semibold transition ${
                      view === item.key
                        ? 'bg-slate-900 text-white'
                        : 'text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    <item.Icon className="h-4 w-4" />
                    {t(lang, item.labelKey)}
                  </button>
                </li>
              ))}
            </ul>
          </nav>

          <main className="min-w-0 flex-1">{renderView()}</main>
        </div>

        {/* Mobile bottom navigation */}
        <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white/95 backdrop-blur lg:hidden">
          <ul className="flex">
            {navItems.map((item) => (
              <li key={item.key} className="flex-1">
                <button
                  onClick={() => setView(item.key)}
                  className={`flex w-full flex-col items-center gap-0.5 py-2.5 text-[10px] font-semibold transition ${
                    view === item.key ? 'text-brand-700' : 'text-slate-500'
                  }`}
                >
                  <item.Icon className="h-5 w-5" />
                  <span className="max-w-full truncate px-1">{t(lang, item.labelKey)}</span>
                </button>
              </li>
            ))}
          </ul>
        </nav>

        <ToastViewport toasts={toasts} dismiss={dismiss} />
      </div>
    </AppContext.Provider>
  );
}

export default App;
