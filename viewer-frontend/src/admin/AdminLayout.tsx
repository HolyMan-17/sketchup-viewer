import { Box, Users } from 'lucide-react';
import { NavLink, Outlet } from 'react-router-dom';
import { Badge, Wordmark } from '../components/ui';
import { IS_PROTOTYPE_MODE } from '../lib/config';
import { cx } from '../lib/cx';

const NAV_ITEMS = [
  { to: '/admin/quotes', label: 'Presupuestos', icon: Box },
  { to: '/admin/clients', label: 'Clientes', icon: Users },
] as const;

export function AdminLayout() {
  return (
    <div className="min-h-[100dvh] bg-paper text-ink-950 md:flex">
      <aside className="bg-blueprint border-b border-white/10 px-4 py-3 text-fog-100 md:flex md:w-64 md:shrink-0 md:flex-col md:justify-between md:border-r md:border-b-0 md:px-5 md:py-7">
        <div>
          <div className="flex items-center justify-between gap-3 md:block">
            <Wordmark tone="dark" />
            {IS_PROTOTYPE_MODE ? (
              <Badge tone="brass" surface="dark" className="md:hidden">
                Prototipo
              </Badge>
            ) : null}
          </div>

          <nav
            aria-label="Navegación del taller"
            className="mt-3 flex gap-1.5 md:mt-8 md:flex-col md:gap-1"
          >
            {NAV_ITEMS.map(({ to, label, icon: Icon }) => (
              <NavLink
                key={to}
                to={to}
                className={({ isActive }) =>
                  cx(
                    'flex min-h-11 items-center gap-2.5 rounded-md px-3 text-sm font-medium transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fog-100 md:rounded-r-md md:rounded-l-none md:border-l-2',
                    isActive
                      ? 'bg-white/10 text-fog-100 md:border-fog-100'
                      : 'text-steel-400 hover:bg-white/5 hover:text-fog-100 md:border-transparent',
                  )
                }
              >
                <Icon className="size-4 shrink-0" aria-hidden="true" />
                <span>{label}</span>
              </NavLink>
            ))}
          </nav>
        </div>

        <div className="hidden md:block">
          {IS_PROTOTYPE_MODE ? (
            <div className="border-t border-white/10 pt-4">
              <Badge tone="brass" surface="dark" className="whitespace-nowrap">
                Prototipo · local
              </Badge>
            </div>
          ) : null}
        </div>
      </aside>

      <main className="min-w-0 flex-1 px-4 py-6 sm:px-8 sm:py-8 lg:px-10">
        <div className="mx-auto max-w-5xl">
          <Outlet />
        </div>
      </main>
    </div>
  );
}
