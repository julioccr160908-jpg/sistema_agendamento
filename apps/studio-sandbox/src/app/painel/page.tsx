'use client';

import { useEffect, useState } from 'react';
import {
  CalendarDays,
  Users,
  Briefcase,
  Clock,
  TrendingUp,
  AlertCircle,
  CheckCircle,
  XCircle,
  Loader2,
} from 'lucide-react';
import Link from 'next/link';

interface DashboardStats {
  totalBookingsToday: number;
  totalBookingsWeek: number;
  pendingBookings: number;
  confirmedBookings: number;
  cancelledBookings: number;
  totalServices: number;
  totalProfessionals: number;
}

interface DashboardData {
  stats: DashboardStats;
  todayBookings: Array<{
    id: string;
    time: string;
    service: string;
    professional: string;
    customer: string;
    status: 'pending' | 'confirmed' | 'cancelled';
  }>;
  upcomingBookings: Array<{
    id: string;
    date: string;
    time: string;
    service: string;
    professional: string;
    customer: string;
    status: 'pending' | 'confirmed' | 'cancelled';
  }>;
  topServices?: Array<{ name: string; count: number }>;
}

export default function PainelPage() {
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  async function fetchDashboard() {
    try {
      const res = await fetch('/api/painel/dashboard');
      if (!res.ok) throw new Error('Erro ao carregar dashboard');
      const json = await res.json();
      if (!json.ok) throw new Error(json.error);
      setData(json.data);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Erro desconhecido');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    fetchDashboard();
  }, []);

  function formatStatus(status: string) {
    switch (status) {
      case 'confirmed':
        return { label: 'Confirmado', icon: CheckCircle, color: 'text-green-600 bg-green-50' };
      case 'pending':
        return { label: 'Pendente', icon: Clock, color: 'text-amber-600 bg-amber-50' };
      case 'cancelled':
        return { label: 'Cancelado', icon: XCircle, color: 'text-red-600 bg-red-50' };
      default:
        return { label: status, icon: AlertCircle, color: 'text-neutral-600 bg-neutral-50' };
    }
  }

  if (loading) {
    return (
      <main className="space-y-6" role="status" aria-label="Carregando dashboard">
        <div className="flex items-center justify-between">
          <h1 className="text-2xl font-bold">Dashboard</h1>
          <Loader2 className="h-6 w-6 animate-spin text-bronze" aria-hidden="true" />
        </div>
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
          {[...Array(4)].map((_, i) => (
            <div key={i} className="animate-pulse">
              <div className="h-4 bg-neutral-200 rounded w-3/4 mb-2" />
              <div className="h-8 bg-neutral-200 rounded w-1/2" />
            </div>
          ))}
        </div>
        {data?.topServices && data.topServices.length > 0 && (
        <section className="rounded-xl border border-neutral-200 bg-white p-6">
          <h2 className="text-base font-semibold text-neutral-900 mb-4">Serviços mais solicitados na semana</h2>
          <ul className="space-y-2.5">
            {data.topServices.map((srv) => (
              <li key={srv.name} className="flex items-center justify-between text-sm">
                <span className="text-neutral-700 font-medium">{srv.name}</span>
                <span className="rounded-full bg-neutral-100 px-2.5 py-0.5 text-xs font-semibold text-neutral-700">
                  {srv.count} {srv.count === 1 ? 'agendamento' : 'agendamentos'}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </main>
    );
  }

  if (error) {
    return (
      <main className="space-y-6">
        <div className="flex items-center justify-between">
          <h1 className="text-2xl font-bold">Dashboard</h1>
        </div>
        <div className="p-4 text-red-600 bg-red-50 border border-red-200 rounded-lg" role="alert">
          {error}
        </div>
        {data?.topServices && data.topServices.length > 0 && (
        <section className="rounded-xl border border-neutral-200 bg-white p-6">
          <h2 className="text-base font-semibold text-neutral-900 mb-4">Serviços mais solicitados na semana</h2>
          <ul className="space-y-2.5">
            {data.topServices.map((srv) => (
              <li key={srv.name} className="flex items-center justify-between text-sm">
                <span className="text-neutral-700 font-medium">{srv.name}</span>
                <span className="rounded-full bg-neutral-100 px-2.5 py-0.5 text-xs font-semibold text-neutral-700">
                  {srv.count} {srv.count === 1 ? 'agendamento' : 'agendamentos'}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </main>
    );
  }

  const stats = data?.stats ?? {
    totalBookingsToday: 0,
    totalBookingsWeek: 0,
    pendingBookings: 0,
    confirmedBookings: 0,
    cancelledBookings: 0,
    totalServices: 0,
    totalProfessionals: 0,
  };

  const statCards = [
    { label: 'Agendamentos hoje', value: stats.totalBookingsToday, icon: CalendarDays, color: 'text-bronze bg-bronze/10', href: '/painel/agendamentos' },
    { label: 'Esta semana', value: stats.totalBookingsWeek, icon: TrendingUp, color: 'text-blue-600 bg-blue-50', href: '/painel/agendamentos' },
    { label: 'Pendentes', value: stats.pendingBookings, icon: Clock, color: 'text-amber-600 bg-amber-50', href: '/painel/agendamentos?status=pending' },
    { label: 'Confirmados', value: stats.confirmedBookings, icon: CheckCircle, color: 'text-green-600 bg-green-50', href: '/painel/agendamentos?status=confirmed' },
  ];

  return (
    <main className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Dashboard</h1>
        <div className="flex gap-2">
          <Link
            href="/painel/agendamentos"
            className="px-4 py-2 bg-bronze text-white rounded-lg text-sm font-medium hover:bg-bronze/90 transition-colors"
          >
            Ver todos agendamentos
          </Link>
        </div>
      </div>

      {/* Cards de estatísticas */}
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4" role="list" aria-label="Estatísticas principais">
        {statCards.map((stat) => {
          const Icon = stat.icon;
          return (
            <Link
              key={stat.label}
              href={stat.href}
              className="p-5 bg-white border border-neutral-200 rounded-xl hover:border-bronze/30 hover:shadow-md transition-all group"
              role="listitem"
            >
              <div className="flex items-start justify-between">
                <div>
                  <p className="text-sm text-neutral-500 group-hover:text-neutral-700">{stat.label}</p>
                  <p className="mt-1 text-3xl font-bold text-neutral-900">{stat.value}</p>
                </div>
                <div className={`p-3 rounded-xl ${stat.color}`}>
                  <Icon className="h-6 w-6" aria-hidden="true" />
                </div>
              </div>
            </Link>
          );
        })}
      </div>

      {/* Agendamentos de hoje */}
      <section aria-labelledby="today-bookings-heading" className="bg-white border border-neutral-200 rounded-xl p-5">
        <div className="flex items-center justify-between mb-4">
          <h2 id="today-bookings-heading" className="text-lg font-semibold flex items-center gap-2">
            <CalendarDays className="h-5 w-5 text-bronze" aria-hidden="true" />
            Agendamentos de hoje
          </h2>
          <Link
            href="/painel/agendamentos"
            className="text-sm text-bronze hover:underline"
          >
            Ver todos →
          </Link>
        </div>

        {data?.todayBookings.length === 0 ? (
          <div className="text-center py-8 text-neutral-500">
            <CalendarDays className="h-12 w-12 mx-auto mb-3 text-neutral-300" aria-hidden="true" />
            <p>Nenhum agendamento para hoje</p>
          </div>
        ) : (
          <>
          <div className="space-y-3 md:hidden">
            {data?.todayBookings.map((booking) => {
              const status = formatStatus(booking.status);
              const StatusIcon = status.icon;
              return <article key={booking.id} className="rounded-xl border border-neutral-200 p-3">
                <div className="flex items-center justify-between gap-2"><p className="font-semibold">{booking.time}</p><span className={`inline-flex items-center gap-1 rounded-full px-2 py-1 text-xs font-medium ${status.color}`}><StatusIcon className="h-3.5 w-3.5" aria-hidden="true" />{status.label}</span></div>
                <p className="mt-2 break-words font-medium">{booking.service}</p><p className="mt-1 text-sm text-neutral-500">{booking.customer}</p><p className="mt-1 text-sm text-neutral-500">{booking.professional}</p>
              </article>;
            })}
          </div>
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full" role="table">
              <thead>
                <tr className="text-left text-sm text-neutral-500 border-b border-neutral-200">
                  <th className="pb-2 font-medium">Horário</th>
                  <th className="pb-2 font-medium">Serviço</th>
                  <th className="pb-2 font-medium">Profissional</th>
                  <th className="pb-2 font-medium">Cliente</th>
                  <th className="pb-2 font-medium">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-100">
                {data?.todayBookings.map((booking) => {
                  const status = formatStatus(booking.status);
                  const StatusIcon = status.icon;
                  return (
                    <tr key={booking.id} className="hover:bg-neutral-50">
                      <td className="py-3 text-sm font-medium">{booking.time}</td>
                      <td className="py-3 text-sm">{booking.service}</td>
                      <td className="py-3 text-sm">{booking.professional}</td>
                      <td className="py-3 text-sm">{booking.customer}</td>
                      <td className="py-3">
                        <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium ${status.color}`}>
                          <StatusIcon className="h-3.5 w-3.5" aria-hidden="true" />
                          {status.label}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          </>
        )}
      </section>

      {/* Próximos agendamentos */}
      <section aria-labelledby="upcoming-bookings-heading" className="bg-white border border-neutral-200 rounded-xl p-5">
        <div className="flex items-center justify-between mb-4">
          <h2 id="upcoming-bookings-heading" className="text-lg font-semibold flex items-center gap-2">
            <Clock className="h-5 w-5 text-bronze" aria-hidden="true" />
            Próximos agendamentos
          </h2>
          <Link
            href="/painel/agendamentos"
            className="text-sm text-bronze hover:underline"
          >
            Ver todos →
          </Link>
        </div>

        {data?.upcomingBookings.length === 0 ? (
          <div className="text-center py-8 text-neutral-500">
            <Clock className="h-12 w-12 mx-auto mb-3 text-neutral-300" aria-hidden="true" />
            <p>Nenhum agendamento futuro</p>
          </div>
        ) : (
          <>
          <div className="space-y-3 md:hidden">
            {data?.upcomingBookings.slice(0, 10).map((booking) => {
              const status = formatStatus(booking.status);
              const StatusIcon = status.icon;
              return <article key={booking.id} className="rounded-xl border border-neutral-200 p-3">
                <div className="flex items-center justify-between gap-2"><div><p className="text-sm text-neutral-500">{booking.date}</p><p className="font-semibold">{booking.time}</p></div><span className={`inline-flex items-center gap-1 rounded-full px-2 py-1 text-xs font-medium ${status.color}`}><StatusIcon className="h-3.5 w-3.5" aria-hidden="true" />{status.label}</span></div>
                <p className="mt-2 break-words font-medium">{booking.service}</p><p className="mt-1 text-sm text-neutral-500">{booking.customer}</p><p className="mt-1 text-sm text-neutral-500">{booking.professional}</p>
              </article>;
            })}
          </div>
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full" role="table">
              <thead>
                <tr className="text-left text-sm text-neutral-500 border-b border-neutral-200">
                  <th className="pb-2 font-medium">Data</th>
                  <th className="pb-2 font-medium">Horário</th>
                  <th className="pb-2 font-medium">Serviço</th>
                  <th className="pb-2 font-medium">Profissional</th>
                  <th className="pb-2 font-medium">Cliente</th>
                  <th className="pb-2 font-medium">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-100">
                {data?.upcomingBookings.slice(0, 10).map((booking) => {
                  const status = formatStatus(booking.status);
                  const StatusIcon = status.icon;
                  return (
                    <tr key={booking.id} className="hover:bg-neutral-50">
                      <td className="py-3 text-sm">{booking.date}</td>
                      <td className="py-3 text-sm font-medium">{booking.time}</td>
                      <td className="py-3 text-sm">{booking.service}</td>
                      <td className="py-3 text-sm">{booking.professional}</td>
                      <td className="py-3 text-sm">{booking.customer}</td>
                      <td className="py-3">
                        <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium ${status.color}`}>
                          <StatusIcon className="h-3.5 w-3.5" aria-hidden="true" />
                          {status.label}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          </>
        )}
      </section>

      {/* Acesso rápido */}
      <section aria-labelledby="quick-access-heading" className="bg-white border border-neutral-200 rounded-xl p-5">
        <h2 id="quick-access-heading" className="text-lg font-semibold mb-4">Acesso rápido</h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <Link href="/painel/servicos" className="p-4 border border-neutral-200 rounded-lg hover:border-bronze/30 hover:bg-bronze/5 transition-colors group">
            <div className="flex items-center gap-3">
              <div className="p-2 rounded-lg bg-bronze/10 text-bronze group-hover:bg-bronze group-hover:text-white transition-colors">
                <Briefcase className="h-5 w-5" aria-hidden="true" />
              </div>
              <div>
                <p className="font-medium group-hover:text-bronze transition-colors">Gerenciar Serviços</p>
                <p className="text-sm text-neutral-500">Criar, editar e organizar serviços</p>
              </div>
            </div>
          </Link>

          <Link href="/painel/profissionais" className="p-4 border border-neutral-200 rounded-lg hover:border-bronze/30 hover:bg-bronze/5 transition-colors group">
            <div className="flex items-center gap-3">
              <div className="p-2 rounded-lg bg-bronze/10 text-bronze group-hover:bg-bronze group-hover:text-white transition-colors">
                <Users className="h-5 w-5" aria-hidden="true" />
              </div>
              <div>
                <p className="font-medium group-hover:text-bronze transition-colors">Gerenciar Profissionais</p>
                <p className="text-sm text-neutral-500">Equipe, especialidades e vínculos</p>
              </div>
            </div>
          </Link>

          <Link href="/painel/disponibilidade" className="p-4 border border-neutral-200 rounded-lg hover:border-bronze/30 hover:bg-bronze/5 transition-colors group">
            <div className="flex items-center gap-3">
              <div className="p-2 rounded-lg bg-bronze/10 text-bronze group-hover:bg-bronze group-hover:text-white transition-colors">
                <CalendarDays className="h-5 w-5" aria-hidden="true" />
              </div>
              <div>
                <p className="font-medium group-hover:text-bronze transition-colors">Configurar Disponibilidade</p>
                <p className="text-sm text-neutral-500">Horários, feriados, férias e bloqueios</p>
              </div>
            </div>
          </Link>

          <Link href="/painel/agendamentos" className="p-4 border border-neutral-200 rounded-lg hover:border-bronze/30 hover:bg-bronze/5 transition-colors group">
            <div className="flex items-center gap-3">
              <div className="p-2 rounded-lg bg-bronze/10 text-bronze group-hover:bg-bronze group-hover:text-white transition-colors">
                <CheckCircle className="h-5 w-5" aria-hidden="true" />
              </div>
              <div>
                <p className="font-medium group-hover:text-bronze transition-colors">Todos os Agendamentos</p>
                <p className="text-sm text-neutral-500">Visualizar, confirmar, cancelar, histórico</p>
              </div>
            </div>
          </Link>

          <Link href="/painel/configuracoes" className="p-4 border border-neutral-200 rounded-lg hover:border-bronze/30 hover:bg-bronze/5 transition-colors group">
            <div className="flex items-center gap-3">
              <div className="p-2 rounded-lg bg-bronze/10 text-bronze group-hover:bg-bronze group-hover:text-white transition-colors">
                <Clock className="h-5 w-5" aria-hidden="true" />
              </div>
              <div>
                <p className="font-medium group-hover:text-bronze transition-colors">Configurações</p>
                <p className="text-sm text-neutral-500">Fuso, granularidade, lead time, preços</p>
              </div>
            </div>
          </Link>
        </div>
      </section>
      {data?.topServices && data.topServices.length > 0 && (
        <section className="rounded-xl border border-neutral-200 bg-white p-6">
          <h2 className="text-base font-semibold text-neutral-900 mb-4">Serviços mais solicitados na semana</h2>
          <ul className="space-y-2.5">
            {data.topServices.map((srv) => (
              <li key={srv.name} className="flex items-center justify-between text-sm">
                <span className="text-neutral-700 font-medium">{srv.name}</span>
                <span className="rounded-full bg-neutral-100 px-2.5 py-0.5 text-xs font-semibold text-neutral-700">
                  {srv.count} {srv.count === 1 ? 'agendamento' : 'agendamentos'}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </main>
  );
}
