'use client';

import { useEffect, useState } from 'react';
import { Plus, Edit, Trash2, Loader2, Check, X, AlertCircle, GripVertical } from 'lucide-react';
import { listAllServicesAction, createServiceAction, updateServiceAction, deleteServiceAction } from '../actions';
import type { Service, CreateServiceInput, UpdateServiceInput } from '@agendamento/booking-core';
import { getAdminCache, setAdminCache } from '../admin-cache';

export default function ServicosClient({ initialServices }: { initialServices: Service[] }) {
  const [services, setServices] = useState<Service[]>(() => setAdminCache('services', initialServices));
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showModal, setShowModal] = useState(false);
  const [editingService, setEditingService] = useState<Service | null>(null);
  const [formData, setFormData] = useState<CreateServiceInput>({
    name: '',
    description: '',
    durationMin: 30,
    priceCents: null,
    active: true,
    sortOrder: 0,
  });
  const [priceInput, setPriceInput] = useState('');
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  async function fetchServices() {
    try {
      const res = await listAllServicesAction();
      if (!res.ok) throw new Error(res.error);
      setServices(setAdminCache('services', res.data));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Erro ao carregar serviços');
    } finally {
      setLoading(false);
    }
  }

  // Dados iniciais já chegam via SSR; fetchServices() é usado após mutações.

  function openCreateModal() {
    setEditingService(null);
    setFormData({ name: '', description: '', durationMin: 30, priceCents: null, active: true, sortOrder: services.length });
    setPriceInput('');
    setFormError(null);
    setShowModal(true);
  }

  function openEditModal(service: Service) {
    setEditingService(service);
    setFormData({
      name: service.name,
      description: service.description ?? '',
      durationMin: service.durationMin,
      priceCents: service.priceCents,
      active: service.active,
      sortOrder: service.sortOrder,
    });
    setPriceInput(service.priceCents !== null ? (service.priceCents / 100).toFixed(2).replace('.', ',') : '');
    setFormError(null);
    setShowModal(true);
  }

  function closeModal() {
    setShowModal(false);
    setEditingService(null);
    setFormError(null);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);
    setSubmitting(true);

    try {
      if (editingService) {
        const res = await updateServiceAction(editingService.id, formData);
        if (!res.ok) throw new Error(res.error);
      } else {
        const res = await createServiceAction(formData);
        if (!res.ok) throw new Error(res.error);
      }
      closeModal();
      fetchServices();
    } catch (e) {
      setFormError(e instanceof Error ? e.message : 'Erro ao salvar');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDelete(id: string) {
    if (!confirm('Tem certeza que deseja desativar este serviço?')) return;
    try {
      const res = await deleteServiceAction(id);
      if (!res.ok) throw new Error(res.error);
      fetchServices();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Erro ao remover');
    }
  }

  function formatPrice(cents: number | null) {
    if (cents === null) return '—';
    return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(cents / 100);
  }

  if (loading) {
    return (
      <main className="space-y-6" role="status" aria-label="Carregando serviços">
        <div className="flex items-center justify-between">
          <h1 className="text-2xl font-bold">Serviços</h1>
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
        <h1 className="text-2xl font-bold">Serviços</h1>
        <button
          onClick={openCreateModal}
          className="px-4 py-2 bg-bronze text-white rounded-lg text-sm font-medium hover:bg-bronze/90 transition-colors flex items-center gap-2"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          Novo serviço
        </button>
      </div>

      {error && (
        <div className="p-4 text-red-600 bg-red-50 border border-red-200 rounded-lg" role="alert">
          {error}
        </div>
      )}

      <div className="bg-white border border-neutral-200 rounded-xl overflow-hidden">
        {services.length === 0 ? (
          <div className="text-center py-12">
            <AlertCircle className="h-12 w-12 mx-auto mb-3 text-neutral-300" aria-hidden="true" />
            <p className="text-neutral-500">Nenhum serviço cadastrado</p>
            <button
              onClick={openCreateModal}
              className="mt-4 px-4 py-2 bg-bronze text-white rounded-lg text-sm font-medium hover:bg-bronze/90 transition-colors"
            >
              Criar primeiro serviço
            </button>
          </div>
        ) : (
          <>
          <div className="space-y-3 p-3 md:hidden">
            {services.map((service) => (
              <article key={service.id} className="rounded-xl border border-neutral-200 bg-white p-4 shadow-sm">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h2 className="break-words font-semibold">{service.name}</h2>
                    {service.description && <p className="mt-1 break-words text-sm text-neutral-500">{service.description}</p>}
                  </div>
                  <span className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-medium ${service.active ? 'bg-green-50 text-green-700' : 'bg-neutral-100 text-neutral-600'}`}>
                    {service.active ? 'Ativo' : 'Inativo'}
                  </span>
                </div>
                <dl className="mt-4 grid grid-cols-3 gap-2 border-t border-neutral-100 pt-3 text-sm">
                  <div><dt className="text-xs text-neutral-500">Duração</dt><dd className="mt-1 font-medium">{service.durationMin} min</dd></div>
                  <div><dt className="text-xs text-neutral-500">Preço</dt><dd className="mt-1 font-medium">{formatPrice(service.priceCents)}</dd></div>
                  <div><dt className="text-xs text-neutral-500">Ordem</dt><dd className="mt-1 font-medium">{service.sortOrder}</dd></div>
                </dl>
                <div className="mt-3 flex gap-2 border-t border-neutral-100 pt-3">
                  <button onClick={() => openEditModal(service)} className="min-h-11 flex-1 rounded-lg border border-neutral-200 px-3 text-sm font-medium text-neutral-700">Editar</button>
                  <button onClick={() => handleDelete(service.id)} className="min-h-11 flex-1 rounded-lg border border-red-200 bg-red-50 px-3 text-sm font-medium text-red-700">Desativar</button>
                </div>
              </article>
            ))}
          </div>
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full" role="table">
              <thead>
                <tr className="text-left text-sm text-neutral-500 border-b border-neutral-200 bg-neutral-50">
                  <th className="p-4 font-medium">Serviço</th>
                  <th className="p-4 font-medium">Duração</th>
                  <th className="p-4 font-medium">Preço</th>
                  <th className="p-4 font-medium">Ordem</th>
                  <th className="p-4 font-medium">Status</th>
                  <th className="p-4 font-medium text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-100">
                {services.map((service) => (
                  <tr
                    key={service.id}
                    draggable
                    onDragStart={() => setDraggedId(service.id)}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={async () => {
                      if (!draggedId || draggedId === service.id) return;
                      const fromIndex = services.findIndex((s) => s.id === draggedId);
                      const toIndex = services.findIndex((s) => s.id === service.id);
                      if (fromIndex < 0 || toIndex < 0) return;
                      const reordered = [...services];
                      const [moved] = reordered.splice(fromIndex, 1);
                      reordered.splice(toIndex, 0, moved!);
                      const updated = reordered.map((s, idx) => ({ ...s, sortOrder: idx }));
                      setServices(updated);
                      setDraggedId(null);
                      await Promise.all(
                        updated.map((s) => updateServiceAction(s.id, { sortOrder: s.sortOrder })),
                      );
                    }}
                    className="hover:bg-neutral-50 cursor-grab active:cursor-grabbing"
                    title="Arraste para reordenar"
                  >
                    <td className="p-4">
                      <div className="flex items-center gap-3">
                        <GripVertical className="h-4 w-4 shrink-0 text-neutral-400" aria-hidden="true" />
                        <div>
                          <p className="font-medium">{service.name}</p>
                          {service.description && (
                            <p className="text-sm text-neutral-500 line-clamp-1">{service.description}</p>
                          )}
                        </div>
                      </div>
                    </td>
                    <td className="p-4 text-sm">{service.durationMin} min</td>
                    <td className="p-4 text-sm">{formatPrice(service.priceCents)}</td>
                    <td className="p-4 text-sm">{service.sortOrder}</td>
                    <td className="p-4">
                      <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium ${
                        service.active ? 'bg-green-50 text-green-600' : 'bg-neutral-100 text-neutral-600'
                      }`}>
                        {service.active ? 'Ativo' : 'Inativo'}
                      </span>
                    </td>
                    <td className="p-4 text-right">
                      <div className="flex items-center justify-end gap-2">
                        <button
                          onClick={() => openEditModal(service)}
                          className="p-2 text-neutral-500 hover:text-bronze hover:bg-bronze/10 rounded-lg transition-colors"
                          aria-label={`Editar ${service.name}`}
                        >
                          <Edit className="h-4 w-4" aria-hidden="true" />
                        </button>
                        <button
                          onClick={() => handleDelete(service.id)}
                          className="p-2 text-neutral-500 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                          aria-label={`Remover ${service.name}`}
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
      </div>

      {/* Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50" onClick={closeModal} role="dialog" aria-modal="true" aria-labelledby="modal-title">
          <div className="bg-white rounded-xl w-full max-w-md p-6" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-4">
              <h2 id="modal-title" className="text-lg font-semibold">
                {editingService ? 'Editar serviço' : 'Novo serviço'}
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
              <div>
                <label htmlFor="name" className="block text-sm font-medium mb-1">Nome *</label>
                <input
                  id="name"
                  type="text"
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  required
                  className="w-full px-3 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-bronze focus:border-transparent"
                />
              </div>

              <div>
                <label htmlFor="description" className="block text-sm font-medium mb-1">Descrição</label>
                <textarea
                  id="description"
                  value={formData.description ?? ''}
                  onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                  rows={3}
                  className="w-full px-3 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-bronze focus:border-transparent"
                />
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="durationMin" className="block text-sm font-medium mb-1">Duração (min) *</label>
                  <input
                    id="durationMin"
                    type="number"
                    min="5"
                    max="480"
                    value={formData.durationMin}
                    onChange={(e) => setFormData({ ...formData, durationMin: parseInt(e.target.value) || 0 })}
                    required
                    className="w-full px-3 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-bronze focus:border-transparent"
                  />
                </div>

                <div>
                  <label htmlFor="priceReais" className="block text-sm font-medium mb-1">Preço (R$)</label>
                  <input
                    id="priceReais"
                    type="text"
                    inputMode="decimal"
                    value={priceInput}
                    onChange={(e) => {
                      const raw = e.target.value;
                      setPriceInput(raw);
                      const normalized = raw.replace(/\./g, '').replace(',', '.').trim();
                      if (!normalized) {
                        setFormData({ ...formData, priceCents: null });
                      } else {
                        const num = Number(normalized);
                        setFormData({ ...formData, priceCents: Number.isFinite(num) && num >= 0 ? Math.round(num * 100) : null });
                      }
                    }}
                    className="w-full px-3 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-bronze focus:border-transparent"
                    placeholder="Ex: 50,00 (Opcional)"
                  />
                </div>
              </div>

              <div className="flex items-center pt-1">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={formData.active}
                    onChange={(e) => setFormData({ ...formData, active: e.target.checked })}
                    className="h-4 w-4 rounded border-neutral-300 text-bronze focus:ring-bronze"
                  />
                  <span className="text-sm">Ativo</span>
                </label>
              </div>

              <div className="flex justify-end gap-3 pt-4">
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
                    editingService ? 'Atualizar' : 'Criar'
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </main>
  );
}
