'use client';

import { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  LayoutDashboard,
  Briefcase,
  Users,
  Calendar,
  CalendarCheck,
  Settings,
  LogOut,
  Menu,
  X,
  ChevronLeft,
} from 'lucide-react';

const navItems = [
  { href: '/painel', label: 'Dashboard', icon: LayoutDashboard },
  { href: '/painel/servicos', label: 'Serviços', icon: Briefcase },
  { href: '/painel/profissionais', label: 'Profissionais', icon: Users },
  { href: '/painel/disponibilidade', label: 'Disponibilidade', icon: Calendar },
  { href: '/painel/agendamentos', label: 'Agendamentos', icon: CalendarCheck },
  { href: '/painel/configuracoes', label: 'Configurações', icon: Settings },
] as const;

export default function PainelLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);

  return (
    <div className="min-h-screen bg-neutral-50 flex">
      {/* Sidebar */}
      <aside
        id="sidebar"
        className={`
          fixed inset-y-0 left-0 z-40 bg-white border-r border-neutral-200 transition-all duration-300
          ${collapsed ? 'w-16' : 'w-64'}
          ${sidebarOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'}
        `}
        aria-label="Navegação principal"
      >
        <div className="flex h-full flex-col">
          {/* Header do sidebar */}
          <div className="flex h-16 items-center justify-between px-4 border-b border-neutral-200">
            {!collapsed && (
              <Link href="/painel" className="font-bold text-lg text-bronze">
                Painel Admin
              </Link>
            )}
            <button
              onClick={() => setCollapsed(!collapsed)}
              className="hidden rounded-lg p-2 text-neutral-500 transition-colors hover:bg-neutral-100 lg:inline-flex"
              aria-label={collapsed ? 'Expandir menu' : 'Colapsar menu'}
              aria-expanded={!collapsed}
            >
              {collapsed ? <ChevronLeft className="h-5 w-5 rotate-180" /> : <ChevronLeft className="h-5 w-5" />}
            </button>
          </div>

          {/* Navegação */}
          <nav className="flex-1 py-4 px-2 overflow-y-auto" aria-label="Menu principal">
            <ul className="space-y-1" role="list">
              {navItems.map((item) => {
                const isActive = pathname === item.href || pathname.startsWith(item.href + '/');
                const Icon = item.icon;
                return (
                  <li key={item.href}>
                    <Link
                      prefetch
                      href={item.href}
                      onClick={() => setSidebarOpen(false)}
                      className={`
                        flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors
                        ${isActive
                          ? 'bg-bronze/10 text-bronze'
                          : 'text-neutral-600 hover:bg-neutral-100 hover:text-neutral-900'}
                        ${collapsed ? 'justify-center' : ''}
                      `}
                      aria-current={isActive ? 'page' : undefined}
                      title={collapsed ? item.label : undefined}
                    >
                      <Icon className="h-5 w-5 flex-shrink-0" aria-hidden="true" />
                      {!collapsed && <span>{item.label}</span>}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </nav>

          {/* Footer do sidebar - Logout */}
          <div className="p-4 border-t border-neutral-200">
            <form action="/api/auth/logout" method="POST" className="w-full">
              <button
                type="submit"
                className={`
                  flex items-center gap-3 w-full px-3 py-2.5 rounded-lg text-sm font-medium
                  text-neutral-600 hover:bg-neutral-100 hover:text-red-600 transition-colors
                  ${collapsed ? 'justify-center' : ''}
                `}
                title={collapsed ? 'Sair' : undefined}
              >
                <LogOut className="h-5 w-5 flex-shrink-0" aria-hidden="true" />
                {!collapsed && <span>Sair</span>}
              </button>
            </form>
          </div>
        </div>
      </aside>

      {/* Overlay mobile */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-30 bg-black/50 lg:hidden"
          onClick={() => setSidebarOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Conteúdo principal */}
      <main className={`
        flex-1 min-h-screen transition-all duration-300
        ${collapsed ? 'lg:pl-16' : 'lg:pl-64'}
      `}>
        {/* Top bar mobile */}
        <header className="lg:hidden h-16 bg-white border-b border-neutral-200 flex items-center px-4">
          <button
            onClick={() => setSidebarOpen(true)}
            className="p-2 rounded-lg hover:bg-neutral-100 text-neutral-600"
            aria-label="Abrir menu"
            aria-expanded={sidebarOpen}
            aria-controls="sidebar"
          >
            <Menu className="h-6 w-6" />
          </button>
          <h1 className="ml-4 font-bold text-lg">Painel Admin</h1>
        </header>

        <div className="p-4 sm:p-6 lg:p-8">
          {children}
        </div>
      </main>
    </div>
  );
}
