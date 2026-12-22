'use client';

import { useEffect, useRef, useState } from 'react';
import { Plus, Edit, Trash2, Loader2, AlertCircle, X, Calendar, Clock, Sun, Moon } from 'lucide-react';
import {
  listAllBusinessHoursAction,
  listAllTimeOffsAction,
  listAllHolidaysAction,
  createBusinessHourAction,
  updateBusinessHourAction,
  deleteBusinessHourAction,
  createTimeOffAction,
  updateTimeOffAction,
  deleteTimeOffAction,
  createHolidayAction,
  updateHolidayAction,
  deleteHolidayAction,
  getAvailabilityPageDataAction,
} from '../actions';
import type {
  BusinessHour,
  TimeOff,
  Holiday,
  CreateBusinessHourInput,
  UpdateBusinessHourInput,
  CreateTimeOffInput,
  UpdateTimeOffInput,
  CreateHolidayInput,
  UpdateHolidayInput,
} from '@agendamento/booking-core';

type TabType = 'business-hours' | 'time-offs' | 'holidays';

const DAY_LABELS = ['Domingo', 'Segunda-feira', 'Terça-feira', 'Quarta-feira', 'Quinta-feira', 'Sexta-feira', 'Sábado'];

export default function DisponibilidadeClient({
  initialBusinessHours,
}: {
  initialBusinessHours: BusinessHour[];
}) {
  const [activeTab, setActiveTab] = useState<TabType>('business-hours');
  const [businessHours, setBusinessHours] = useState<BusinessHour[]>(initialBusinessHours);
  const [timeOffs, setTimeOffs] = useState<TimeOff[]>([]);
  const [holidays, setHolidays] = useState<Holiday[]>([]);
  const [professionals, setProfessionals] = useState<{ id: string; name: string }[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showModal, setShowModal] = useState(false);
  const [editingItem, setEditingItem] = useState<BusinessHour | TimeOff | Holiday | null>(null);
  const [formData, setFormData] = useState<any>({});
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const firstLoad = useRef(true);

  async function fetchData() {
    try {
      setError(null);
      if (activeTab === 'business-hours') {
        const res = await listAllBusinessHoursAction();
        if (!res.ok) throw new Error(res.error);
        setBusinessHours(res.data);
      } else if (activeTab === 'time-offs') {
        const res = await listAllTimeOffsAction();
        if (!res.ok) throw new Error(res.error);
        setTimeOffs(res.data);
      } else {
        const res = await listAllHolidaysAction();
        if (!res.ok) throw new Error(res.error);
        setHolidays(res.data);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Erro ao carregar dados');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (firstLoad.current && activeTab === 'business-hours') {
      firstLoad.current = false;
      getAvailabilityPageDataAction().then((result) => {
        if (!result.ok) {
          setError(result.error);
          return;
        }
        setBusinessHours(result.data.businessHours);
        setProfessionals(result.data.professionals.filter((p) => p.active).map(({ id, name }) => ({ id, name })));
      }).catch(() => setError('Erro ao carregar disponibilidade')).finally(() => setLoading(false));
      return;
    }
    fetchData();
  }, [activeTab]);

  function getEmptyFormData() {
    switch (activeTab) {
      case 'business-hours':
        return { professionalId: '', weekday: 1, startTime: '09:00', endTime: '18:00', breakStart: '', breakEnd: '' };
      case 'time-offs':
        return { professionalId: '', startAt: '', endAt: '', reason: '' };
      case 'holidays':
        return { date: '', name: '', recurring: false };
    }
  }

  function openCreateModal() {
    setEditingItem(null);
    setFormData(getEmptyFormData());
    setFormError(null);
    setShowModal(true);
  }

  function openEditModal(item: BusinessHour | TimeOff | Holiday) {
    setEditingItem(item);
    if (activeTab === 'business-hours') {
      const bh = item as BusinessHour;
      setFormData({ professionalId: bh.professionalId ?? '', weekday: bh.weekday, startTime: bh.startTime, endTime: bh.endTime, breakStart: bh.breakStart ?? '', breakEnd: bh.breakEnd ?? '' });
    } else if (activeTab === 'time-offs') {
      const to = item as TimeOff;
      setFormData({
        professionalId: to.professionalId ?? '',
        startAt: to.startsAt.slice(0, 16),
        endAt: to.endsAt.slice(0, 16),
        reason: to.reason ?? '',
      });
    } else {
      const h = item as Holiday;
      setFormData({ date: h.date, name: h.name, recurringYearly: h.recurringYearly });
    }
    setFormError(null);
    setShowModal(true);
  }

  function closeModal() {
    setShowModal(false);
    setEditingItem(null);
    setFormError(null);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);
    setSubmitting(true);

    try {
      if (activeTab === 'business-hours') {
        if (editingItem) {
          const res = await updateBusinessHourAction((editingItem as BusinessHour).id, { professionalId: (editingItem as BusinessHour).professionalId, weekday: Number(formData.weekday), startTime: formData.startTime, endTime: formData.endTime, breakStart: formData.breakStart || null, breakEnd: formData.breakEnd || null });
          if (!res.ok) throw new Error(res.error);
        } else {
          const res = await createBusinessHourAction({
            professionalId: formData.professionalId || null,
            weekday: Number(formData.weekday ?? 1),
            startTime: formData.startTime ?? '09:00',
            endTime: formData.endTime ?? '18:00',
            breakStart: formData.breakStart || null,
            breakEnd: formData.breakEnd || null,
          });
          if (!res.ok) throw new Error(res.error);
        }
      } else if (activeTab === 'time-offs') {
        if (editingItem) {
          const res = await updateTimeOffAction((editingItem as TimeOff).id, formData);
          if (!res.ok) throw new Error(res.error);
        } else {
          const res = await createTimeOffAction({ professionalId: formData.professionalId || null, startsAt: new Date(formData.startAt).toISOString(), endsAt: new Date(formData.endAt).toISOString() });
          if (!res.ok) throw new Error(res.error);
        }
      } else {
        if (editingItem) {
          const res = await updateHolidayAction((editingItem as Holiday).id, formData);
          if (!res.ok) throw new Error(res.error);
        } else {
          const res = await createHolidayAction(formData);
          if (!res.ok) throw new Error(res.error);
        }
      }
      closeModal();
      setNotice(editingItem ? 'Alterações salvas.' : 'Item cadastrado.');
      await fetchData();
    } catch (e) {
      setFormError(e instanceof Error ? e.message : 'Erro ao salvar');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDelete(id: string) {
    try {
      if (activeTab === 'business-hours') {
        const res = await deleteBusinessHourAction(id);
        if (!res.ok) throw new Error(res.error);
      } else if (activeTab === 'time-offs') {
        const res = await deleteTimeOffAction(id);
        if (!res.ok) throw new Error(res.error);
      } else {
        const res = await deleteHolidayAction(id);
        if (!res.ok) throw new Error(res.error);
      }
      setDeleteTarget(null);
      setNotice('Item removido.');
      await fetchData();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Erro ao remover');
    }
  }

  if (loading) {
    return (
      <main className="space-y-6" role="status" aria-label="Carregando disponibilidade">
        <div className="flex items-center justify-between">
          <h1 className="text-2xl font-bold">Disponibilidade</h1>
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
        <h1 className="text-2xl font-bold">Disponibilidade</h1>
        <button
          onClick={openCreateModal}
          className="px-4 py-2 bg-bronze text-white rounded-lg text-sm font-medium hover:bg-bronze/90 transition-colors flex items-center gap-2"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          {activeTab === 'business-hours' && 'Novo horário'}
          {activeTab === 'time-offs' && 'Nova folga'}
          {activeTab === 'holidays' && 'Novo feriado'}
        </button>
      </div>

      {/* Tabs */}
      <div className="border-b border-neutral-200">
        <nav className="flex gap-1" role="tablist" aria-label="Tipos de disponibilidade">
          <button
            role="tab"
            aria-selected={activeTab === 'business-hours'}
            onClick={() => setActiveTab('business-hours')}
            className={`px-4 py-2 text-sm font-medium rounded-t-lg transition-colors ${
              activeTab === 'business-hours'
                ? 'bg-bronze text-white'
                : 'text-neutral-500 hover:text-neutral-700 hover:bg-neutral-100'
            }`}
          >
            <Calendar className="h-4 w-4 inline mr-1" aria-hidden="true" />
            Horários de funcionamento
          </button>
          <button
            role="tab"
            aria-selected={activeTab === 'time-offs'}
            onClick={() => setActiveTab('time-offs')}
            className={`px-4 py-2 text-sm font-medium rounded-t-lg transition-colors ${
              activeTab === 'time-offs'
                ? 'bg-bronze text-white'
                : 'text-neutral-500 hover:text-neutral-700 hover:bg-neutral-100'
            }`}
          >
            <Clock className="h-4 w-4 inline mr-1" aria-hidden="true" />
            Folgas de profissionais
          </button>
          <button
            role="tab"
            aria-selected={activeTab === 'holidays'}
            onClick={() => setActiveTab('holidays')}
            className={`px-4 py-2 text-sm font-medium rounded-t-lg transition-colors ${
              activeTab === 'holidays'
                ? 'bg-bronze text-white'
                : 'text-neutral-500 hover:text-neutral-700 hover:bg-neutral-100'
            }`}
          >
            <Sun className="h-4 w-4 inline mr-1" aria-hidden="true" />
            Feriados
          </button>
        </nav>
      </div>

      {error && (
        <div className="p-4 text-red-600 bg-red-50 border border-red-200 rounded-lg" role="alert">
          {error}
        </div>
      )}
      {notice && <div className="rounded-lg border border-green-200 bg-green-50 p-3 text-sm text-green-800" role="status">{notice}<button className="ml-3 underline" onClick={() => setNotice(null)}>Fechar</button></div>}

      <div className="bg-white border border-neutral-200 rounded-xl overflow-hidden">
        {/* Business Hours */}
        {activeTab === 'business-hours' && (
          <>
            {businessHours.length === 0 ? (
              <div className="text-center py-12">
                <Calendar className="h-12 w-12 mx-auto mb-3 text-neutral-300" aria-hidden="true" />
                <p className="text-neutral-500">Nenhum horário de funcionamento cadastrado</p>
                <button
                  onClick={openCreateModal}
                  className="mt-4 px-4 py-2 bg-bronze text-white rounded-lg text-sm font-medium hover:bg-bronze/90 transition-colors"
                >
                  Cadastrar primeiro horário
                </button>
              </div>
            ) : (
              <>
              <div className="space-y-3 p-3 md:hidden">
                {DAY_LABELS.map((day, index) => {
                  const dayHours = businessHours.filter((hour) => hour.weekday === index);
                  return (
                    <article key={day} className="rounded-xl border border-neutral-200 bg-white p-4 shadow-sm">
                      <div className="flex items-center justify-between gap-2">
                        <h2 className="font-semibold">{day}</h2>
                        <button onClick={() => { setFormData({ ...getEmptyFormData(), weekday: index }); setEditingItem(null); setFormError(null); setShowModal(true); }} className="inline-flex min-h-10 items-center gap-1 rounded-lg border border-bronze/30 px-3 text-sm font-medium text-bronze" aria-label={`Adicionar período em ${day}`}><Plus className="h-4 w-4" />Adicionar</button>
                      </div>
                      {dayHours.length === 0 ? (
                        <p className="mt-3 rounded-lg bg-neutral-50 px-3 py-2 text-sm text-neutral-500">Sem horário configurado</p>
                      ) : (
                        <div className="mt-3 space-y-2">
                          {dayHours.map((bh) => (
                            <div key={bh.id} className="rounded-lg bg-neutral-50 p-3">
                              <div className="flex items-center justify-between gap-2">
                                <p className="font-medium">{bh.startTime} – {bh.endTime}</p>
                                <div className="flex gap-1">
                                  <button onClick={() => openEditModal(bh)} className="min-h-10 min-w-10 rounded-lg text-neutral-600 hover:bg-white" aria-label={`Editar horário de ${day}`}><Edit className="mx-auto h-4 w-4" /></button>
                                  <button onClick={() => setDeleteTarget(bh.id)} className="min-h-10 min-w-10 rounded-lg text-red-600 hover:bg-white" aria-label={`Remover horário de ${day}`}><Trash2 className="mx-auto h-4 w-4" /></button>
                                </div>
                              </div>
                              {(bh.professionalId || bh.breakStart) && <p className="mt-1 text-sm text-neutral-500">{bh.professionalId ? professionals.find((p) => p.id === bh.professionalId)?.name ?? 'Profissional' : 'Todos os profissionais'}{bh.breakStart ? ` · Intervalo ${bh.breakStart}–${bh.breakEnd}` : ''}</p>}
                            </div>
                          ))}
                        </div>
                      )}
                    </article>
                  );
                })}
              </div>
              <div className="hidden overflow-x-auto md:block">
                <table className="w-full" role="table">
                  <thead>
                    <tr className="text-left text-sm text-neutral-500 border-b border-neutral-200 bg-neutral-50">
                      <th className="p-4 font-medium">Dia da semana</th>
                      <th className="p-4 font-medium">Abertura</th>
                      <th className="p-4 font-medium">Fechamento</th>
                      <th className="p-4 font-medium">Status</th>
                      <th className="p-4 font-medium text-right">Ações</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-neutral-100">
                    {DAY_LABELS.map((day, index) => {
                      const dayHours = businessHours.filter((h) => h.weekday === index);
                      const rows = dayHours.length ? dayHours : [null];
                      return rows.map((bh) => (
                        <tr key={bh?.id ?? `closed-${index}`} className={`hover:bg-neutral-50 ${!bh ? 'bg-neutral-50' : ''}`}>
                          <td className="p-4 font-medium"><span>{day}</span>{bh?.professionalId && <span className="mt-1 block text-xs font-normal text-neutral-500">{professionals.find((p) => p.id === bh.professionalId)?.name ?? 'Profissional'}</span>}</td>
                          <td className="p-4">{bh ? bh.startTime : '—'}</td>
                          <td className="p-4">{bh ? bh.endTime : '—'}</td>
                          <td className="p-4">
                            {bh ? (
                              <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium ${
                                bh ? 'bg-green-50 text-green-600' : 'bg-neutral-100 text-neutral-600'
                              }`}>
                                {bh ? 'Aberto' : 'Fechado'}
                              </span>
                            ) : (
                              <span className="text-neutral-400 text-sm">Não configurado</span>
                            )}
                          </td>
                          <td className="p-4 text-right">
                            <div className="flex items-center justify-end gap-2">
                              {bh && (
                                <button
                                  onClick={() => openEditModal(bh)}
                                  className="p-2 text-neutral-500 hover:text-bronze hover:bg-bronze/10 rounded-lg transition-colors"
                                  aria-label={`Editar ${day}`}
                                >
                                  <Edit className="h-4 w-4" aria-hidden="true" />
                                </button>
                              )}
                              {bh && (
                                <button
                                  onClick={() => setDeleteTarget(bh.id)}
                                  className="p-2 text-neutral-500 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                                  aria-label={`Remover ${day}`}
                                >
                                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                                </button>
                              )}
                              <button
                                onClick={() => {
                                  setFormData({ ...getEmptyFormData(), weekday: index });
                                  setEditingItem(null);
                                  setFormError(null);
                                  setShowModal(true);
                                }}
                                className="p-2 text-bronze hover:bg-bronze/10 rounded-lg transition-colors"
                                aria-label={`Adicionar período em ${day}`}
                              >
                                <Plus className="h-4 w-4" aria-hidden="true" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ));
                    })}
                  </tbody>
                </table>
              </div>
              </>
            )}
          </>
        )}

        {/* Time Offs */}
        {activeTab === 'time-offs' && (
          <>
            {timeOffs.length === 0 ? (
              <div className="text-center py-12">
                <Moon className="h-12 w-12 mx-auto mb-3 text-neutral-300" aria-hidden="true" />
                <p className="text-neutral-500">Nenhuma folga cadastrada</p>
                <button
                  onClick={openCreateModal}
                  className="mt-4 px-4 py-2 bg-bronze text-white rounded-lg text-sm font-medium hover:bg-bronze/90 transition-colors"
                >
                  Cadastrar primeira folga
                </button>
              </div>
            ) : (
              <>
              <div className="space-y-3 p-3 md:hidden">
                {timeOffs.map((to) => (
                  <article key={to.id} className="rounded-xl border border-neutral-200 bg-white p-4 shadow-sm">
                    <div className="flex items-start justify-between gap-3"><div><p className="font-semibold">{to.professional?.name ?? 'Geral (todos)'}</p><p className="mt-1 text-sm text-neutral-500">{to.reason ?? 'Folga / ausência'}</p></div><Moon className="h-5 w-5 shrink-0 text-neutral-400" aria-hidden="true" /></div>
                    <dl className="mt-3 space-y-2 border-t border-neutral-100 pt-3 text-sm"><div className="grid grid-cols-[3.5rem_minmax(0,1fr)] gap-2"><dt className="text-neutral-500">Início</dt><dd>{new Date(to.startsAt).toLocaleString('pt-BR')}</dd></div><div className="grid grid-cols-[3.5rem_minmax(0,1fr)] gap-2"><dt className="text-neutral-500">Fim</dt><dd>{new Date(to.endsAt).toLocaleString('pt-BR')}</dd></div></dl>
                    <div className="mt-3 flex gap-2 border-t border-neutral-100 pt-3"><button onClick={() => openEditModal(to)} className="min-h-11 flex-1 rounded-lg border border-neutral-200 text-sm font-medium">Editar</button><button onClick={() => setDeleteTarget(to.id)} className="min-h-11 flex-1 rounded-lg border border-red-200 bg-red-50 text-sm font-medium text-red-700">Remover</button></div>
                  </article>
                ))}
              </div>
              <div className="hidden overflow-x-auto md:block">
                <table className="w-full" role="table">
                  <thead>
                    <tr className="text-left text-sm text-neutral-500 border-b border-neutral-200 bg-neutral-50">
                      <th className="p-4 font-medium">Profissional</th>
                      <th className="p-4 font-medium">Início</th>
                      <th className="p-4 font-medium">Fim</th>
                      <th className="p-4 font-medium">Motivo</th>
                      <th className="p-4 font-medium text-right">Ações</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-neutral-100">
                    {timeOffs.map((to) => (
                      <tr key={to.id} className="hover:bg-neutral-50">
                        <td className="p-4 font-medium">{to.professional?.name ?? 'Geral (todos)'}</td>
                        <td className="p-4 text-sm">{new Date(to.startsAt).toLocaleString('pt-BR')}</td>
                        <td className="p-4 text-sm">{new Date(to.endsAt).toLocaleString('pt-BR')}</td>
                        <td className="p-4 text-sm text-neutral-500">{to.reason ?? '—'}</td>
                        <td className="p-4 text-right">
                          <div className="flex items-center justify-end gap-2">
                            <button
                              onClick={() => openEditModal(to)}
                              className="p-2 text-neutral-500 hover:text-bronze hover:bg-bronze/10 rounded-lg transition-colors"
                              aria-label={`Editar folga`}
                            >
                              <Edit className="h-4 w-4" aria-hidden="true" />
                            </button>
                            <button
                              onClick={() => setDeleteTarget(to.id)}
                              className="p-2 text-neutral-500 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                              aria-label={`Remover folga`}
                            >
                              <Trash2 className="h-4 w-4" aria-hidden="true" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              </>
            )}
          </>
        )}

        {/* Holidays */}
        {activeTab === 'holidays' && (
          <>
            {holidays.length === 0 ? (
              <div className="text-center py-12">
                <Sun className="h-12 w-12 mx-auto mb-3 text-neutral-300" aria-hidden="true" />
                <p className="text-neutral-500">Nenhum feriado cadastrado</p>
                <button
                  onClick={openCreateModal}
                  className="mt-4 px-4 py-2 bg-bronze text-white rounded-lg text-sm font-medium hover:bg-bronze/90 transition-colors"
                >
                  Cadastrar primeiro feriado
                </button>
              </div>
            ) : (
              <>
              <div className="space-y-3 p-3 md:hidden">
                {holidays.map((holiday) => (
                  <article key={holiday.id} className="rounded-xl border border-neutral-200 bg-white p-4 shadow-sm">
                    <div className="flex items-start justify-between gap-3"><div className="min-w-0"><p className="font-semibold">{holiday.name}</p><p className="mt-1 text-sm text-neutral-500">{new Date(holiday.date).toLocaleDateString('pt-BR')}</p></div><span className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-medium ${holiday.recurringYearly ? 'bg-blue-50 text-blue-700' : 'bg-neutral-100 text-neutral-600'}`}>{holiday.recurringYearly ? 'Anual' : 'Único'}</span></div>
                    <div className="mt-3 flex gap-2 border-t border-neutral-100 pt-3"><button onClick={() => openEditModal(holiday)} className="min-h-11 flex-1 rounded-lg border border-neutral-200 text-sm font-medium">Editar</button><button onClick={() => setDeleteTarget(holiday.id)} className="min-h-11 flex-1 rounded-lg border border-red-200 bg-red-50 text-sm font-medium text-red-700">Remover</button></div>
                  </article>
                ))}
              </div>
              <div className="hidden overflow-x-auto md:block">
                <table className="w-full" role="table">
                  <thead>
                    <tr className="text-left text-sm text-neutral-500 border-b border-neutral-200 bg-neutral-50">
                      <th className="p-4 font-medium">Data</th>
                      <th className="p-4 font-medium">Nome</th>
                      <th className="p-4 font-medium">Recorrente</th>
                      <th className="p-4 font-medium text-right">Ações</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-neutral-100">
                    {holidays.map((h) => (
                      <tr key={h.id} className="hover:bg-neutral-50">
                        <td className="p-4 font-medium">{new Date(h.date).toLocaleDateString('pt-BR')}</td>
                        <td className="p-4">{h.name}</td>
                        <td className="p-4">
                          <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium ${
                            h.recurringYearly ? 'bg-blue-50 text-blue-600' : 'bg-neutral-100 text-neutral-600'
                          }`}>
                            {h.recurringYearly ? 'Anual' : 'Único'}
                          </span>
                        </td>
                        <td className="p-4 text-right">
                          <div className="flex items-center justify-end gap-2">
                            <button
                              onClick={() => openEditModal(h)}
                              className="p-2 text-neutral-500 hover:text-bronze hover:bg-bronze/10 rounded-lg transition-colors"
                              aria-label={`Editar feriado`}
                            >
                              <Edit className="h-4 w-4" aria-hidden="true" />
                            </button>
                            <button
                              onClick={() => setDeleteTarget(h.id)}
                              className="p-2 text-neutral-500 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                              aria-label={`Remover feriado`}
                            >
                              <Trash2 className="h-4 w-4" aria-hidden="true" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              </>
            )}
          </>
        )}
      </div>

      {/* Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 sm:items-center sm:p-4" onClick={closeModal} role="dialog" aria-modal="true" aria-labelledby="modal-title">
          <div className="max-h-[92dvh] w-full overflow-y-auto rounded-t-2xl bg-white p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:max-w-md sm:rounded-xl sm:p-6" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-4">
              <h2 id="modal-title" className="text-lg font-semibold">
                {editingItem ? 'Editar' : 'Novo'} {activeTab === 'business-hours' ? 'horário' : activeTab === 'time-offs' ? 'folga' : 'feriado'}
              </h2>
              <button onClick={closeModal} className="p-1 text-neutral-400 hover:text-neutral-600" aria-label="Fechar">
                <X className="h-5 w-5" />
              </button>
            </div>

            {formError && (
              <div className="mb-4 p-3 text-sm text-red-600 bg-red-50 border border-red-200 rounded-lg" role="alert">
                {formError}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              {activeTab === 'business-hours' && (
                <>
                  <div>
                    <label htmlFor="dayOfWeek" className="block text-sm font-medium mb-1">Dia da semana *</label>
                    <select
                      id="weekday"
                      value={formData.weekday}
                      onChange={(e) => setFormData({ ...formData, weekday: parseInt(e.target.value) })}
                      required
                      className="w-full px-3 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-bronze focus:border-transparent"
                    >
                      {DAY_LABELS.map((day, index) => (
                        <option key={index} value={index}>{day}</option>
                      ))}
                    </select>
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <label htmlFor="openTime" className="block text-sm font-medium mb-1">Horário de abertura *</label>
                      <input
                        id="startTime"
                        type="time"
                        value={formData.startTime}
                        onChange={(e) => setFormData({ ...formData, startTime: e.target.value })}
                        required
                        className="w-full px-3 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-bronze focus:border-transparent"
                      />
                    </div>
                    <div>
                      <label htmlFor="closeTime" className="block text-sm font-medium mb-1">Horário de fechamento *</label>
                      <input
                        id="endTime"
                        type="time"
                        value={formData.endTime}
                        onChange={(e) => setFormData({ ...formData, endTime: e.target.value })}
                        required
                        className="w-full px-3 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-bronze focus:border-transparent"
                      />
                    </div>
                  </div>

                  <div>
                    <label htmlFor="scheduleProfessional" className="block text-sm font-medium mb-1">Aplica-se a</label>
                    <select id="scheduleProfessional" value={formData.professionalId ?? ''} onChange={(e) => setFormData({ ...formData, professionalId: e.target.value })} className="w-full rounded-lg border border-neutral-300 px-3 py-2">
                      <option value="">Estabelecimento (todos os profissionais)</option>
                      {professionals.map((professional) => <option key={professional.id} value={professional.id}>{professional.name}</option>)}
                    </select>
                  </div>
                  <p className="text-xs text-neutral-500">Os horários individuais substituem os horários gerais daquele profissional no dia. Para fechar um dia, não cadastre período.</p>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <label htmlFor="breakStart" className="block text-sm font-medium mb-1">Início da pausa (opcional)</label>
                      <input id="breakStart" type="time" value={formData.breakStart ?? ''} onChange={(e) => setFormData({ ...formData, breakStart: e.target.value })} className="w-full px-3 py-2 border border-neutral-300 rounded-lg" />
                    </div>
                    <div>
                      <label htmlFor="breakEnd" className="block text-sm font-medium mb-1">Fim da pausa (opcional)</label>
                      <input id="breakEnd" type="time" value={formData.breakEnd ?? ''} onChange={(e) => setFormData({ ...formData, breakEnd: e.target.value })} className="w-full px-3 py-2 border border-neutral-300 rounded-lg" />
                    </div>
                  </div>
                </>
              )}

              {activeTab === 'time-offs' && (
                <>
                  <div>
                    <label htmlFor="professionalId" className="block text-sm font-medium mb-1">Profissional (opcional - deixa vazio para todos)</label>
                    <select
                      id="professionalId"
                      value={formData.professionalId}
                      onChange={(e) => setFormData({ ...formData, professionalId: e.target.value })}
                      className="w-full px-3 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-bronze focus:border-transparent"
                    >
                      <option value="">Todos os profissionais</option>
                    </select>
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <label htmlFor="startAt" className="block text-sm font-medium mb-1">Início *</label>
                      <input
                        id="startAt"
                        type="datetime-local"
                        value={formData.startAt}
                        onChange={(e) => setFormData({ ...formData, startAt: e.target.value })}
                        required
                        className="w-full px-3 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-bronze focus:border-transparent"
                      />
                    </div>
                    <div>
                      <label htmlFor="endAt" className="block text-sm font-medium mb-1">Fim *</label>
                      <input
                        id="endAt"
                        type="datetime-local"
                        value={formData.endAt}
                        onChange={(e) => setFormData({ ...formData, endAt: e.target.value })}
                        required
                        className="w-full px-3 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-bronze focus:border-transparent"
                      />
                    </div>
                  </div>

                  <div>
                    <label htmlFor="reason" className="block text-sm font-medium mb-1">Motivo</label>
                    <input
                      id="reason"
                      type="text"
                      value={formData.reason}
                      onChange={(e) => setFormData({ ...formData, reason: e.target.value })}
                      className="w-full px-3 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-bronze focus:border-transparent"
                      placeholder="Ex: Férias, Consulta médica, Curso..."
                    />
                  </div>
                </>
              )}

              {activeTab === 'holidays' && (
                <>
                  <div>
                    <label htmlFor="date" className="block text-sm font-medium mb-1">Data *</label>
                    <input
                      id="date"
                      type="date"
                      value={formData.date}
                      onChange={(e) => setFormData({ ...formData, date: e.target.value })}
                      required
                      className="w-full px-3 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-bronze focus:border-transparent"
                    />
                  </div>

                  <div>
                    <label htmlFor="name" className="block text-sm font-medium mb-1">Nome *</label>
                    <input
                      id="name"
                      type="text"
                      value={formData.name}
                      onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                      required
                      className="w-full px-3 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-bronze focus:border-transparent"
                      placeholder="Ex: Natal, Ano Novo, Tiradentes..."
                    />
                  </div>

                  <div className="flex items-center">
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={formData.recurringYearly}
                        onChange={(e) => setFormData({ ...formData, recurringYearly: e.target.checked })}
                        className="h-4 w-4 rounded border-neutral-300 text-bronze focus:ring-bronze"
                      />
                      <span className="text-sm">Feriado recorrente (repete todos os anos)</span>
                    </label>
                  </div>
                </>
              )}

              <div className="sticky bottom-0 flex flex-col-reverse gap-3 bg-white pt-4 sm:flex-row sm:justify-end">
                <button
                  type="button"
                  onClick={closeModal}
                  className="px-4 py-2 border border-neutral-300 rounded-lg text-sm font-medium hover:bg-neutral-50 transition-colors"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-2 bg-bronze text-white rounded-lg text-sm font-medium hover:bg-bronze/90 transition-colors disabled:opacity-50"
                >
                  {submitting ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin mr-2" aria-hidden="true" />
                      Salvando...
                    </>
                  ) : (
                    editingItem ? 'Atualizar' : 'Criar'
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {deleteTarget && <div className="fixed inset-0 z-[60] flex items-end justify-center bg-black/50 p-0 sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-labelledby="delete-title"><div className="w-full rounded-t-2xl bg-white p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:max-w-sm sm:rounded-xl sm:p-6"><h2 id="delete-title" className="text-lg font-semibold">Remover este item?</h2><p className="mt-2 text-sm text-neutral-600">A alteração afeta os horários que os clientes podem reservar.</p><div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end"><button onClick={() => setDeleteTarget(null)} className="rounded-lg border px-4 py-2">Manter</button><button onClick={() => handleDelete(deleteTarget)} className="rounded-lg bg-red-600 px-4 py-2 text-white">Remover</button></div></div></div>}
    </main>
  );
}
