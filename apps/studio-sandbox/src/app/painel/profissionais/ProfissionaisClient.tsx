'use client';

import { useEffect, useState } from 'react';
import { Plus, Edit, Trash2, Loader2, AlertCircle, Check, X } from 'lucide-react';
import {
  getProfessionalsPageDataAction,
  createProfessionalAction,
  updateProfessionalAction,
  deleteProfessionalAction,
} from '../actions';
import type { Professional, Service, CreateProfessionalInput, UpdateProfessionalInput } from '@agendamento/booking-core';
import { getAdminCache, setAdminCache } from '../admin-cache';

export default function ProfissionaisClient({
  initialProfessionals,
  initialServices,
}: {
  initialProfessionals: Professional[];
  initialServices: Service[];
}) {
  const [professionals, setProfessionals] = useState<Professional[]>(() =>
    setAdminCache('professionals', initialProfessionals),
  );
  const [services, setServices] = useState<Service[]>(() => setAdminCache('services', initialServices));
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showModal, setShowModal] = useState(false);
  const [editingProfessional, setEditingProfessional] = useState<Professional | null>(null);
  const [formData, setFormData] = useState<CreateProfessionalInput>({
    name: '',
    slug: '',
    bio: '',
    email: '',
    phone: '',
    active: true,
    sortOrder: 0,
    serviceIds: [],
  });
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  async function fetchData() {
    try {
      const res = await getProfessionalsPageDataAction();
      if (!res.ok) throw new Error(res.error);
      setProfessionals(setAdminCache('professionals', res.data.professionals));
      setServices(setAdminCache('services', res.data.services));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Erro ao carregar dados');
    } finally {
      setLoading(false);
    }
  }

  // Dados iniciais já chegam via SSR; fetchData() é usado após mutações.

  function openCreateModal() {
    setEditingProfessional(null);
    setFormData({ name: '', slug: '', bio: '', email: '', phone: '', active: true, sortOrder: 0, serviceIds: [] });
    setFormError(null);
    setShowModal(true);
  }

  function openEditModal(prof: Professional) {
    setEditingProfessional(prof);
    setFormData({
      name: prof.name,
      slug: prof.slug,
      bio: prof.bio ?? '',
      email: prof.email ?? '',
      phone: prof.phone ?? '',
      active: prof.active,
      sortOrder: prof.sortOrder,
      serviceIds: [], // Os serviceIds não vêm do listAllProfessionals, mas no edit modal podemos deixar vazio ou buscar separado
    });
    setFormError(null);
    setShowModal(true);
  }

  function closeModal() {
    setShowModal(false);
    setEditingProfessional(null);
    setFormError(null);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);
    setSubmitting(true);

    try {
      if (editingProfessional) {
        const res = await updateProfessionalAction(editingProfessional.id, formData);
        if (!res.ok) throw new Error(res.error);
      } else {
        const res = await createProfessionalAction(formData);
        if (!res.ok) throw new Error(res.error);
      }
      closeModal();
      fetchData();
    } catch (e) {
      setFormError(e instanceof Error ? e.message : 'Erro ao salvar');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDelete(id: string) {
    if (!confirm('Tem certeza que deseja desativar este profissional?')) return;
    try {
      const res = await deleteProfessionalAction(id);
      if (!res.ok) throw new Error(res.error);
      fetchData();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Erro ao remover');
    }
  }

  if (loading) {
    return (
      <main className="space-y-6" role="status" aria-label="Carregando profissionais">
        <div className="flex items-center justify-between">
          <h1 className="text-2xl font-bold">Profissionais</h1>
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
        <h1 className="text-2xl font-bold">Profissionais</h1>
        <button
          onClick={openCreateModal}
          className="px-4 py-2 bg-bronze text-white rounded-lg text-sm font-medium hover:bg-bronze/90 transition-colors flex items-center gap-2"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          Novo profissional
        </button>
      </div>

      {error && (
        <div className="p-4 text-red-600 bg-red-50 border border-red-200 rounded-lg" role="alert">
          {error}
        </div>
      )}

      <div className="bg-white border border-neutral-200 rounded-xl overflow-hidden">
        {professionals.length === 0 ? (
          <div className="text-center py-12">
            <AlertCircle className="h-12 w-12 mx-auto mb-3 text-neutral-300" aria-hidden="true" />
            <p className="text-neutral-500">Nenhum profissional cadastrado</p>
            <button
              onClick={openCreateModal}
              className="mt-4 px-4 py-2 bg-bronze text-white rounded-lg text-sm font-medium hover:bg-bronze/90 transition-colors"
            >
              Cadastrar primeiro profissional
            </button>
          </div>
        ) : (
          <>
          <div className="space-y-3 p-3 md:hidden">
            {professionals.map((prof) => (
              <article key={prof.id} className="rounded-xl border border-neutral-200 bg-white p-4 shadow-sm">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h2 className="break-words font-semibold">{prof.name}</h2>
                    {prof.bio && <p className="mt-1 break-words text-sm text-neutral-500">{prof.bio}</p>}
                  </div>
                  <span className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-medium ${prof.active ? 'bg-green-50 text-green-700' : 'bg-neutral-100 text-neutral-600'}`}>
                    {prof.active ? 'Ativo' : 'Inativo'}
                  </span>
                </div>
                <dl className="mt-4 space-y-2 border-t border-neutral-100 pt-3 text-sm">
                  <div className="grid grid-cols-[5rem_minmax(0,1fr)] gap-2"><dt className="text-neutral-500">E-mail</dt><dd className="break-all">{prof.email ?? '—'}</dd></div>
                  <div className="grid grid-cols-[5rem_minmax(0,1fr)] gap-2"><dt className="text-neutral-500">Telefone</dt><dd className="break-words">{prof.phone ?? '—'}</dd></div>
                  <div className="grid grid-cols-[5rem_minmax(0,1fr)] gap-2"><dt className="text-neutral-500">Ordem</dt><dd>{prof.sortOrder}</dd></div>
                </dl>
                <div className="mt-3 flex gap-2 border-t border-neutral-100 pt-3">
                  <button onClick={() => openEditModal(prof)} className="min-h-11 flex-1 rounded-lg border border-neutral-200 px-3 text-sm font-medium text-neutral-700">Editar</button>
                  <button onClick={() => handleDelete(prof.id)} className="min-h-11 flex-1 rounded-lg border border-red-200 bg-red-50 px-3 text-sm font-medium text-red-700">Desativar</button>
                </div>
              </article>
            ))}
          </div>
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full" role="table">
              <thead>
                <tr className="text-left text-sm text-neutral-500 border-b border-neutral-200 bg-neutral-50">
                  <th className="p-4 font-medium">Profissional</th>
                  <th className="p-4 font-medium">E-mail</th>
                  <th className="p-4 font-medium">Telefone</th>
                  <th className="p-4 font-medium">Ordem</th>
                  <th className="p-4 font-medium">Status</th>
                  <th className="p-4 font-medium text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-100">
                {professionals.map((prof) => (
                  <tr key={prof.id} className="hover:bg-neutral-50">
                    <td className="p-4">
                      <p className="font-medium">{prof.name}</p>
                      {prof.bio && <p className="text-sm text-neutral-500 line-clamp-1">{prof.bio}</p>}
                    </td>
                    <td className="p-4 text-sm">{prof.email ?? '—'}</td>
                    <td className="p-4 text-sm">{prof.phone ?? '—'}</td>
                    <td className="p-4 text-sm">{prof.sortOrder}</td>
                    <td className="p-4">
                      <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium ${
                        prof.active ? 'bg-green-50 text-green-600' : 'bg-neutral-100 text-neutral-600'
                      }`}>
                        {prof.active ? 'Ativo' : 'Inativo'}
                      </span>
                    </td>
                    <td className="p-4 text-right">
                      <div className="flex items-center justify-end gap-2">
                        <button
                          onClick={() => openEditModal(prof)}
                          className="p-2 text-neutral-500 hover:text-bronze hover:bg-bronze/10 rounded-lg transition-colors"
                          aria-label={`Editar ${prof.name}`}
                        >
                          <Edit className="h-4 w-4" aria-hidden="true" />
                        </button>
                        <button
                          onClick={() => handleDelete(prof.id)}
                          className="p-2 text-neutral-500 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                          aria-label={`Remover ${prof.name}`}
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
          <div className="bg-white rounded-xl w-full max-w-md p-6 max-h-[90vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-4">
              <h2 id="modal-title" className="text-lg font-semibold">
                {editingProfessional ? 'Editar profissional' : 'Novo profissional'}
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
                <label htmlFor="slug" className="block text-sm font-medium mb-1">Slug *</label>
                <input
                  id="slug"
                  type="text"
                  value={formData.slug}
                  onChange={(e) => setFormData({ ...formData, slug: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '') })}
                  required
                  className="w-full px-3 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-bronze focus:border-transparent"
                  placeholder="ex: maria-silva"
                />
                <p className="mt-1 text-xs text-neutral-500">Apenas letras minúsculas, números e hífens</p>
              </div>

              <div>
                <label htmlFor="bio" className="block text-sm font-medium mb-1">Bio</label>
                <textarea
                  id="bio"
                  value={formData.bio ?? ''}
                  onChange={(e) => setFormData({ ...formData, bio: e.target.value })}
                  rows={3}
                  className="w-full px-3 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-bronze focus:border-transparent"
                />
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="email" className="block text-sm font-medium mb-1">E-mail</label>
                  <input
                    id="email"
                    type="email"
                    value={formData.email ?? ''}
                    onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                    className="w-full px-3 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-bronze focus:border-transparent"
                  />
                </div>

                <div>
                  <label htmlFor="phone" className="block text-sm font-medium mb-1">Telefone</label>
                  <input
                    id="phone"
                    type="tel"
                    value={formData.phone ?? ''}
                    onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                    className="w-full px-3 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-bronze focus:border-transparent"
                    placeholder="(11) 99999-9999"
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium mb-1">Serviços atendidos</label>
                <div className="space-y-2 max-h-40 overflow-y-auto border border-neutral-200 rounded-lg p-3">
                  {services.map((service) => (
                    <label key={service.id} className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={formData.serviceIds.includes(service.id)}
                        onChange={(e) => {
                          const newIds = e.target.checked
                            ? [...formData.serviceIds, service.id]
                            : formData.serviceIds.filter((id) => id !== service.id);
                          setFormData({ ...formData, serviceIds: newIds });
                        }}
                        className="h-4 w-4 rounded border-neutral-300 text-bronze focus:ring-bronze"
                      />
                      <span className="text-sm">{service.name}</span>
                    </label>
                  ))}
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="sortOrder" className="block text-sm font-medium mb-1">Ordem</label>
                  <input
                    id="sortOrder"
                    type="number"
                    min="0"
                    value={formData.sortOrder}
                    onChange={(e) => setFormData({ ...formData, sortOrder: parseInt(e.target.value) || 0 })}
                    className="w-full px-3 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-bronze focus:border-transparent"
                  />
                </div>

                <div className="flex items-end">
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
                    editingProfessional ? 'Atualizar' : 'Criar'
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
