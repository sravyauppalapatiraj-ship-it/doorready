import { Package } from 'lucide-react';
import type { Language, Role } from '@/lib/types';
import { t } from '@/lib/i18n';
import { useApp } from '@/lib/app-context';

const LANGS: { code: Language; labelKey: string }[] = [
  { code: 'en', labelKey: 'english' },
  { code: 'hi', labelKey: 'hindi' },
  { code: 'te', labelKey: 'telugu' },
];

export function Header() {
  const { lang, setLang, role, setRole } = useApp();

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/90 backdrop-blur">
      <div className="mx-auto flex max-w-5xl flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-600 text-white shadow-sm">
            <Package className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-lg font-bold leading-tight text-slate-900">
              {t(lang, 'app_name')}
            </h1>
            <p className="text-xs text-slate-500">{t(lang, 'app_tagline')}</p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {/* Language selector */}
          <div className="flex items-center gap-1 rounded-xl bg-slate-100 p-1">
            {LANGS.map((l) => (
              <button
                key={l.code}
                onClick={() => setLang(l.code)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  lang === l.code
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-500 hover:text-slate-700'
                }`}
                aria-pressed={lang === l.code}
              >
                {t(lang, l.labelKey)}
              </button>
            ))}
          </div>

          {/* Demo role switch */}
          <div className="flex items-center gap-2">
            <span className="hidden rounded-full bg-amber-100 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-amber-700 sm:inline">
              {t(lang, 'demo_mode')}
            </span>
            <div className="flex items-center gap-1 rounded-xl bg-slate-100 p-1">
              <RoleBtn current={role} value="guard" setRole={setRole} />
              <RoleBtn current={role} value="resident" setRole={setRole} />
            </div>
          </div>
        </div>
      </div>
    </header>
  );
}

function RoleBtn({
  current,
  value,
  setRole,
}: {
  current: Role;
  value: Role;
  setRole: (r: Role) => void;
}) {
  const { lang } = useApp();
  const active = current === value;
  const labelKey = value === 'guard' ? 'guard_mode' : 'resident_mode';
  return (
    <button
      onClick={() => setRole(value)}
      className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
        active ? 'bg-slate-900 text-white shadow-sm' : 'text-slate-500 hover:text-slate-700'
      }`}
      aria-pressed={active}
    >
      {t(lang, labelKey)}
    </button>
  );
}
