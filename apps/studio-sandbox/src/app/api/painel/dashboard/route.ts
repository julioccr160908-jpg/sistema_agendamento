import { NextResponse } from 'next/server';
import { SupabaseBookingRepo } from '@agendamento/booking-core';
import { getAdminClient } from '../../../../lib/supabase/public';
import { requireAdminUser } from '../../../../lib/supabase/auth';

export async function GET() {
  try {
    try {
      await requireAdminUser();
    } catch {
      return NextResponse.json({ ok: false, error: 'Não autenticado', code: 'UNAUTHORIZED' }, { status: 401 });
    }

    const admin = getAdminClient();
    const repo = new SupabaseBookingRepo(admin);

    // Obter configurações para fuso horário
    const settings = await repo.findSettings();
    const tz = settings?.timezone ?? 'America/Sao_Paulo';

    // Data de hoje no fuso do negócio
    const now = new Date();
    const formatter = new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' });
    const todayStr = formatter.format(now);

    // Buscar agendamentos da semana
    const weekStart = new Date(now);
    weekStart.setDate(now.getDate() - now.getDay()); // Domingo
    const weekEnd = new Date(weekStart);
    weekEnd.setDate(weekStart.getDate() + 6); // Sábado

    // Essas consultas não dependem umas das outras: executá-las juntas evita
    // várias viagens sequenciais entre a função e o banco.
    const [todayBookings, weekRes, servicesRes, professionalsRes] = await Promise.all([
      repo.findBookingsForDay(new Date(todayStr + 'T00:00:00'), null),
      admin
        .from('bookings')
        .select('id, service_id, professional_id, customer_name, starts_at, ends_at, status')
        .neq('status', 'cancelled')
        .gte('starts_at', weekStart.toISOString())
        .lte('starts_at', weekEnd.toISOString())
        .order('starts_at'),
      admin.from('services').select('id, name'),
      admin.from('professionals').select('id, name'),
    ]);

    if (weekRes.error) throw weekRes.error;
    const weekBookingsData = weekRes.data;

    if (servicesRes.error) throw servicesRes.error;
    if (professionalsRes.error) throw professionalsRes.error;

    const servicesMap = new Map((servicesRes.data ?? []).map((s) => [s.id, s.name]));
    const professionalsMap = new Map((professionalsRes.data ?? []).map((p) => [p.id, p.name]));

    // Formatar agendamentos de hoje
    const formattedToday = todayBookings.map((b) => ({
      id: b.id,
      time: new Date(b.startsAtUtc).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: tz }),
      service: servicesMap.get(b.serviceId) ?? 'Serviço removido',
      professional: b.professionalId ? professionalsMap.get(b.professionalId) ?? 'Profissional removido' : 'Qualquer um',
      customer: b.customerName,
      status: b.status as 'pending' | 'confirmed' | 'cancelled',
    }));

    // Formatar agendamentos da semana (próximos 10)
    const formattedUpcoming = (weekBookingsData ?? [])
      .filter((b) => new Date(b.starts_at) >= now)
      .slice(0, 10)
      .map((b) => ({
        id: b.id,
        date: new Date(b.starts_at).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', timeZone: tz }),
        time: new Date(b.starts_at).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: tz }),
        service: servicesMap.get(b.service_id) ?? 'Serviço removido',
        professional: b.professional_id ? professionalsMap.get(b.professional_id) ?? 'Profissional removido' : 'Qualquer um',
        customer: b.customer_name,
        status: b.status as 'pending' | 'confirmed' | 'cancelled',
      }));

    // Contadores
    const allBookings = [
      ...(weekBookingsData ?? []).map((b) => ({ status: b.status })),
      ...todayBookings.map((b) => ({ status: b.status })),
    ];
    const stats = {
      totalBookingsToday: todayBookings.length,
      totalBookingsWeek: allBookings.length,
      pendingBookings: allBookings.filter((b) => b.status === 'pending').length,
      confirmedBookings: allBookings.filter((b) => b.status === 'confirmed').length,
      cancelledBookings: allBookings.filter((b) => b.status === 'cancelled').length,
      totalServices: servicesMap.size,
      totalProfessionals: professionalsMap.size,
    };

    return NextResponse.json({ ok: true, data: { stats, todayBookings: formattedToday, upcomingBookings: formattedUpcoming } });
  } catch (e) {
    console.error('Dashboard API error:', e);
    return NextResponse.json({ ok: false, error: e instanceof Error ? e.message : 'Erro interno' }, { status: 500 });
  }
}
