'use client';

import { useEffect, useState } from 'react';
import { Loader2, AlertCircle, Search, Filter, ChevronLeft, ChevronRight, CheckCircle, XCircle, Clock, Calendar, User, Phone, Mail, MoreVertical, Check, X } from 'lucide-react';
import {
  listAllBookingsAction,
  confirmBookingAction,
  cancelBookingAction,
} from '../actions';
import type { BookingWithDetails, BookingStatus } from '@agendamento/booking-core';

const STATUS_LABELS: Record<BookingStatus, string> = {
  pending: 'Pendente',
  confirmed: 'Confirmado',
  cancelled: 'Cancelado',
  completed: 'Concluído',
  no_show: 'Não compareceu',
};

const STATUS_COLORS: Record<BookingStatus, string> = {
  pending: 'bg-yellow-50 text-yellow-600',
  confirmed: 'bg-green-50 text-green-600',
  cancelled: 'bg-red-50 text-red-600',
  completed: 'bg-blue-50 text-blue-600',
  no_show: 'bg-gray-50 text-gray-600',
};

export default function AgendamentosClient({
  initialBookings,
}: {
  initialBookings: BookingWithDetails[];
}) {
  const [bookings, setBookings] = useState<BookingWithDetails[]>(initialBookings);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<BookingStatus | 'all'>('all');
  const [dateFilter, setDateFilter] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize] = useState(10);
  const [processingId, setProcessingId] = useState<string | null>(null);
  const [cancelTarget, setCancelTarget] = useState<string | null>(null);

  async function fetchBookings() {
    try {
      setError(null);
      setLoading(true);
      const res = await listAllBookingsAction({ status: statusFilter === 'all' ? undefined : statusFilter });
      if (!res.ok) throw new Error(res.error);
      setBookings(res.data);
      setCurrentPage(1);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Erro ao carregar agendamentos');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    fetchBookings();
  }, [statusFilter]);

  const filteredBookings = bookings.filter((booking) => {
    const matchesSearch = !search ||
      booking.customerName.toLowerCase().includes(search.toLowerCase()) ||
      booking.customerEmail?.toLowerCase().includes(search.toLowerCase()) ||
      booking.customerPhone.includes(search) ||
      booking.service?.name?.toLowerCase().includes(search.toLowerCase()) ||
      booking.professional?.name?.toLowerCase().includes(search.toLowerCase());

    const matchesDate = !dateFilter || booking.startsAtUtc.startsWith(dateFilter);

    return matchesSearch && matchesDate;
  });

  const totalPages = Math.ceil(filteredBookings.length / pageSize);
  const paginatedBookings = filteredBookings.slice(
    (currentPage - 1) * pageSize,
    currentPage * pageSize
  );

  async function handleConfirm(id: string) {
    if (!confirm('Confirmar este agendamento?')) return;
    setProcessingId(id);
    try {
      const res = await confirmBookingAction(id);
      if (!res.ok) throw new Error(res.error);
      fetchBookings();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Erro ao confirmar');
    } finally {
      setProcessingId(null);
    }
  }

  async function handleCancel(id: string) {
    setProcessingId(id);
    try {
      const res = await cancelBookingAction(id);
      if (!res.ok) throw new Error(res.error);
      fetchBookings();
      setCancelTarget(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Erro ao cancelar');
    } finally {
      setProcessingId(null);
    }
  }

  function formatDateTime(iso: string) {
    const date = new Date(iso);
    return date.toLocaleString('pt-BR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  }

  function formatDate(iso: string) {
    const date = new Date(iso);
    return date.toLocaleDateString('pt-BR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    });
  }

  if (loading && bookings.length === 0) {
    return (
      <main className="space-y-6" role="status" aria-label="Carregando agendamentos">
        <div className="flex items-center justify-between">
          <h1 className="text-2xl font-bold">Agendamentos</h1>
          <Loader2 className="h-6 w-6 animate-spin text-bronze" aria-hidden="true" />
        </div>
        <div className="animate-pulse space-y-3">
          {[...Array(5)].map((_, i) => (
            <div key={i} className="h-16 bg-neutral-100 rounded-lg" />
          ))}
        </div>
      </main>
    );
  }

  return (
    <main className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Agendamentos</h1>
      </div>

      {error && (
        <div className="p-4 text-red-600 bg-red-50 border border-red-200 rounded-lg" role="alert">
          {error}
        </div>
      )}

      {/* Filtros */}
      <div className="bg-white border border-neutral-200 rounded-xl p-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:gap-4">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-neutral-400" aria-hidden="true" />
            <input
              type="text"
              placeholder="Buscar por cliente, serviço, profissional..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-10 pr-4 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-bronze focus:border-transparent"
            />
          </div>

          <div className="grid grid-cols-1 gap-2 sm:flex">
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as BookingStatus | 'all')}
              className="w-full min-w-0 px-3 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-bronze focus:border-transparent sm:w-auto sm:px-4"
            >
              <option value="all">Todos os status</option>
              <option value="pending">Pendente</option>
              <option value="confirmed">Confirmado</option>
              <option value="cancelled">Cancelado</option>
              <option value="completed">Concluído</option>
            </select>

            <input
              type="date"
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value)}
              className="w-full min-w-0 px-3 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-bronze focus:border-transparent sm:w-auto sm:px-4"
            />
          </div>
        </div>
      </div>

      {/* Tabela */}
      <div className="bg-white border border-neutral-200 rounded-xl overflow-hidden">
        {filteredBookings.length === 0 ? (
          <div className="text-center py-12">
            <Calendar className="h-12 w-12 mx-auto mb-3 text-neutral-300" aria-hidden="true" />
            <p className="text-neutral-500">
              {bookings.length === 0 ? 'Nenhum agendamento cadastrado' : 'Nenhum agendamento encontrado com estes filtros'}
            </p>
          </div>
        ) : (
          <>
            <div className="space-y-3 p-3 md:hidden">
              {paginatedBookings.map((booking) => (
                <article key={booking.id} className="rounded-xl border border-neutral-200 bg-white p-4 shadow-sm">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-semibold">{formatDateTime(booking.startsAtUtc)}</p>
                      <p className="mt-1 text-sm text-neutral-500">Duração: {booking.service?.durationMin ?? '—'} min</p>
                    </div>
                    <span className={`shrink-0 inline-flex rounded-full px-2.5 py-1 text-xs font-medium ${STATUS_COLORS[booking.status]}`}>
                      {STATUS_LABELS[booking.status]}
                    </span>
                  </div>
                  <div className="mt-4 border-t border-neutral-100 pt-3">
                    <p className="font-medium break-words">{booking.customerName}</p>
                    <p className="mt-1 break-all text-sm text-neutral-500">{booking.customerPhone}</p>
                    {booking.customerEmail && <p className="mt-1 break-all text-sm text-neutral-500">{booking.customerEmail}</p>}
                  </div>
                  <dl className="mt-3 grid grid-cols-2 gap-3 text-sm">
                    <div className="min-w-0"><dt className="text-xs text-neutral-500">Serviço</dt><dd className="mt-1 break-words font-medium">{booking.service?.name ?? '—'}</dd></div>
                    <div className="min-w-0"><dt className="text-xs text-neutral-500">Profissional</dt><dd className="mt-1 break-words font-medium">{booking.professional?.name ?? 'Qualquer um'}</dd></div>
                  </dl>
                  {(booking.status === 'pending' || booking.status === 'confirmed') && (
                    <div className="mt-4 flex gap-2 border-t border-neutral-100 pt-3">
                      {booking.status === 'pending' && <button onClick={() => handleConfirm(booking.id)} disabled={processingId === booking.id} className="min-h-11 flex-1 rounded-lg border border-green-200 bg-green-50 px-3 text-sm font-medium text-green-700 disabled:opacity-50">{processingId === booking.id ? 'Aguarde…' : 'Confirmar'}</button>}
                      <button onClick={() => setCancelTarget(booking.id)} disabled={processingId === booking.id} className="min-h-11 flex-1 rounded-lg border border-red-200 bg-red-50 px-3 text-sm font-medium text-red-700 disabled:opacity-50">Cancelar</button>
                    </div>
                  )}
                </article>
              ))}
            </div>
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full" role="table">
                <thead>
                  <tr className="text-left text-sm text-neutral-500 border-b border-neutral-200 bg-neutral-50">
                    <th className="p-4 font-medium">Data / Hora</th>
                    <th className="p-4 font-medium">Cliente</th>
                    <th className="p-4 font-medium">Serviço</th>
                    <th className="p-4 font-medium">Profissional</th>
                    <th className="p-4 font-medium">Status</th>
                    <th className="p-4 font-medium text-right">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-100">
                  {paginatedBookings.map((booking) => (
                    <tr key={booking.id} className="hover:bg-neutral-50">
                      <td className="p-4">
                        <div className="flex items-center gap-2 text-sm">
                          <Calendar className="h-4 w-4 text-neutral-400" aria-hidden="true" />
                          <span>{formatDateTime(booking.startsAtUtc)}</span>
                        </div>
                        <div className="flex items-center gap-2 text-sm text-neutral-500 mt-1">
                          <Clock className="h-4 w-4" aria-hidden="true" />
                          <span>{booking.service?.durationMin} min</span>
                        </div>
                      </td>
                      <td className="p-4">
                        <p className="font-medium">{booking.customerName}</p>
                        <div className="flex flex-wrap gap-3 text-sm text-neutral-500 mt-1">
                          <span className="flex items-center gap-1">
                            <Mail className="h-3 w-3" aria-hidden="true" />
                            {booking.customerEmail ?? '—'}
                          </span>
                          <span className="flex items-center gap-1">
                            <Phone className="h-3 w-3" aria-hidden="true" />
                            {booking.customerPhone}
                          </span>
                        </div>
                      </td>
                      <td className="p-4">
                        <p className="font-medium">{booking.service?.name ?? '—'}</p>
                        <p className="text-sm text-neutral-500">{booking.service?.durationMin ?? '—'} min</p>
                      </td>
                      <td className="p-4">
                        {booking.professional ? (
                          <>
                            <p className="font-medium">{booking.professional.name}</p>
                          </>
                        ) : (
                          <p className="text-neutral-400 text-sm">Qualquer um</p>
                        )}
                      </td>
                      <td className="p-4">
                        <span className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium ${STATUS_COLORS[booking.status]}`}>
                          {STATUS_LABELS[booking.status]}
                        </span>
                      </td>
                      <td className="p-4 text-right">
                        <div className="flex items-center justify-end gap-2">
                          {booking.status === 'pending' && (
                            <>
                              <button
                                onClick={() => handleConfirm(booking.id)}
                                disabled={processingId === booking.id}
                                className="px-3 py-1.5 text-xs font-medium text-green-600 bg-green-50 border border-green-200 rounded-lg hover:bg-green-100 transition-colors disabled:opacity-50 flex items-center gap-1"
                              >
                                {processingId === booking.id ? (
                                  <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
                                ) : (
                                  <Check className="h-3 w-3" aria-hidden="true" />
                                )}
                                Confirmar
                              </button>
                              <button
                                onClick={() => setCancelTarget(booking.id)}
                                disabled={processingId === booking.id}
                                className="px-3 py-1.5 text-xs font-medium text-red-600 bg-red-50 border border-red-200 rounded-lg hover:bg-red-100 transition-colors disabled:opacity-50 flex items-center gap-1"
                              >
                                {processingId === booking.id ? (
                                  <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
                                ) : (
                                  <X className="h-3 w-3" aria-hidden="true" />
                                )}
                                Cancelar
                              </button>
                            </>
                          )}
                          {booking.status === 'confirmed' && (
                            <button
                              onClick={() => setCancelTarget(booking.id)}
                              disabled={processingId === booking.id}
                              className="px-3 py-1.5 text-xs font-medium text-red-600 bg-red-50 border border-red-200 rounded-lg hover:bg-red-100 transition-colors disabled:opacity-50 flex items-center gap-1"
                            >
                              {processingId === booking.id ? (
                                <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
                              ) : (
                                <X className="h-3 w-3" aria-hidden="true" />
                              )}
                              Cancelar
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Paginação */}
            {totalPages > 1 && (
              <div className="flex flex-col gap-3 border-t border-neutral-200 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-center text-sm text-neutral-500 sm:text-left">
                  Página {currentPage} de {totalPages} — {filteredBookings.length} agendamento{filteredBookings.length !== 1 ? 's' : ''}
                </p>
                <div className="flex gap-2">
                  <button
                    onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                    disabled={currentPage === 1}
                    className="p-2 border border-neutral-300 rounded-lg hover:bg-neutral-50 disabled:opacity-50 disabled:cursor-not-allowed"
                    aria-label="Página anterior"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </button>
                  <button
                    onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                    disabled={currentPage === totalPages}
                    className="p-2 border border-neutral-300 rounded-lg hover:bg-neutral-50 disabled:opacity-50 disabled:cursor-not-allowed"
                    aria-label="Próxima página"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </div>
      {cancelTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" role="dialog" aria-modal="true" aria-labelledby="cancel-title">
          <div className="w-full max-w-sm rounded-xl bg-white p-6 shadow-xl">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 id="cancel-title" className="text-lg font-semibold">Cancelar agendamento?</h2>
                <p className="mt-2 text-sm text-neutral-500">Essa ação libera o horário e não pode ser desfeita.</p>
              </div>
              <button type="button" onClick={() => setCancelTarget(null)} className="rounded-lg p-1 text-neutral-400 hover:bg-neutral-100" aria-label="Fechar"><X className="h-5 w-5" /></button>
            </div>
            <div className="mt-6 flex justify-end gap-3">
              <button type="button" onClick={() => setCancelTarget(null)} className="rounded-lg border border-neutral-300 px-4 py-2 text-sm font-medium hover:bg-neutral-50">Voltar</button>
              <button type="button" onClick={() => handleCancel(cancelTarget)} disabled={processingId === cancelTarget} className="rounded-lg bg-red-600 px-4 py-2 text-sm font-medium text-white hover:bg-red-700 disabled:opacity-50">{processingId === cancelTarget ? 'Cancelando...' : 'Cancelar agendamento'}</button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
