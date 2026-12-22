'use client';

import { useEffect, useState } from 'react';
import { Loader2, AlertCircle, Check, Save, Eye, EyeOff } from 'lucide-react';
import {
  getSettingsAction,
  updateSettingsAction,
  updateSiteSettingsAction,
} from '../actions';
import type { BookingSettings, SiteSettings, UpdateSettingsInput, UpdateSiteSettingsInput } from '@agendamento/booking-core';
import { getAdminCache, setAdminCache } from '../admin-cache';
import { IdentidadeVisualPanel } from '../../../components/IdentidadeVisualPanel';

const SECTIONS = [
  { key: 'business', label: 'Dados do estabelecimento', icon: '🏢' },
  { key: 'booking', label: 'Regras de agendamento', icon: '📅' },
  { key: 'notifications', label: 'Notificações', icon: '🔔' },
  { key: 'appearance', label: 'Identidade Visual', icon: '🎨' },
] as const;

type SectionKey = typeof SECTIONS[number]['key'];

export default function ConfiguracoesPage() {
  const cachedSettings = getAdminCache<{ booking: BookingSettings; site: SiteSettings }>('settings');
  const [bookingSettings, setBookingSettings] = useState<BookingSettings | null>(cachedSettings?.booking ?? null);
  const [siteSettings, setSiteSettings] = useState<SiteSettings | null>(cachedSettings?.site ?? null);
  const [loading, setLoading] = useState(cachedSettings === undefined);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [activeSection, setActiveSection] = useState<SectionKey>('business');
  const [formData, setFormData] = useState<Record<string, any>>({});
  const [submitting, setSubmitting] = useState(false);
  const [showPasswords, setShowPasswords] = useState(false);

  async function fetchSettings() {
    try {
      setError(null);
      const res = await getSettingsAction();
      if (!res.ok) throw new Error(res.error);
      const data = setAdminCache('settings', res.data);
      setBookingSettings(data.booking);
      setSiteSettings(data.site);
      // Merge both settings into formData for the form
      setFormData({ ...res.data.site, ...res.data.booking });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Erro ao carregar configurações');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    fetchSettings();
  }, []);

  function handleChange(key: string, value: any) {
    setFormData((prev) => ({ ...prev, [key]: value }));
  }

  function handleNestedChange(parentKey: string, childKey: string, value: any) {
    setFormData((prev) => ({
      ...prev,
      [parentKey]: { ...prev[parentKey], [childKey]: value },
    }));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    setSubmitting(true);

    try {
      // Send booking settings fields to updateSettingsAction
      const bookingFields: UpdateSettingsInput = {};
      const bookingKeys = ['timezone', 'slotGranularityMin', 'minLeadTimeHours', 'maxAdvanceDays', 'bufferMin', 'showPrices'];
      for (const key of bookingKeys) {
        if (formData[key] !== undefined) {
          bookingFields[key as keyof UpdateSettingsInput] = formData[key];
        }
      }
      const bookingRes = await updateSettingsAction(bookingFields);
      if (!bookingRes.ok) throw new Error(bookingRes.error);
      setBookingSettings(bookingRes.data);

      // Send site settings fields to updateSiteSettingsAction
      const siteFields: UpdateSiteSettingsInput = {};
      const siteKeys = ['companyName', 'contactPhone', 'contactEmail', 'address', 'mapsUrl', 'primaryColor', 'secondaryColor', 'logoUrl', 'themeMode'];
      for (const key of siteKeys) {
        if (formData[key] !== undefined) {
          siteFields[key as keyof UpdateSiteSettingsInput] = formData[key];
        }
      }
      const siteRes = await updateSiteSettingsAction(siteFields);
      if (!siteRes.ok) throw new Error(siteRes.error);
      setSiteSettings(siteRes.data);

      setSuccess('Configurações salvas com sucesso!');
      setTimeout(() => setSuccess(null), 3000);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Erro ao salvar configurações');
    } finally {
      setSubmitting(false);
    }
  }

  function renderSection(section: SectionKey) {
    if (!siteSettings && !bookingSettings) return null;

    switch (section) {
      case 'business':
        return (
          <div className="space-y-6">
            <h3 className="text-lg font-semibold">Informações básicas</h3>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="companyName" className="block text-sm font-medium mb-1">Nome do estabelecimento *</label>
                <input
                  id="companyName"
                  type="text"
                  value={formData.companyName ?? ''}
                  onChange={(e) => handleChange('companyName', e.target.value)}
                  className="w-full px-3 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-bronze focus:border-transparent"
                  required
                />
              </div>
              <div>
                <label htmlFor="contactPhone" className="block text-sm font-medium mb-1">Telefone</label>
                <input
                  id="contactPhone"
                  type="tel"
                  value={formData.contactPhone ?? ''}
                  onChange={(e) => handleChange('contactPhone', e.target.value)}
                  className="w-full px-3 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-bronze focus:border-transparent"
                  placeholder="(11) 99999-9999"
                />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="contactEmail" className="block text-sm font-medium mb-1">E-mail</label>
                <input
                  id="contactEmail"
                  type="email"
                  value={formData.contactEmail ?? ''}
                  onChange={(e) => handleChange('contactEmail', e.target.value)}
                  className="w-full px-3 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-bronze focus:border-transparent"
                />
              </div>
            </div>

            <div>
              <label htmlFor="logoFile" className="block text-sm font-medium mb-1">Logo PNG</label>
              <input id="logoFile" type="file" accept="image/png" className="w-full text-sm" onChange={(e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                if (file.type !== 'image/png' || file.size > 1024 * 1024) { setError('Envie somente PNG de até 1 MB.'); e.currentTarget.value = ''; return; }
                const body = new FormData();
                body.append('file', file);
                fetch('/api/painel/logo', { method: 'POST', body })
                  .then(async (response) => { const result = await response.json(); if (!response.ok) throw new Error(result.error); return result; })
                  .then((result) => setFormData((prev) => ({ ...prev, logoUrl: result.url })))
                  .catch((uploadError) => setError(uploadError instanceof Error ? uploadError.message : 'Falha ao enviar logo.'));
              }} />
              <p className="mt-1 text-xs text-neutral-500">PNG, no máximo 1 MB. O conteúdo é validado antes de salvar.</p>
            </div>

            <div>
              <label htmlFor="address" className="block text-sm font-medium mb-1">Endereço completo</label>
              <textarea
                id="address"
                value={formData.address ?? ''}
                onChange={(e) => handleChange('address', e.target.value)}
                rows={3}
                className="w-full px-3 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-bronze focus:border-transparent"
              />
            </div>
            <div>
              <label htmlFor="mapsUrl" className="block text-sm font-medium mb-1">Link de localização (Google Maps)</label>
              <input
                id="mapsUrl"
                type="url"
                value={formData.mapsUrl ?? ''}
                onChange={(e) => handleChange('mapsUrl', e.target.value)}
                placeholder="https://maps.google.com/..."
                className="w-full px-3 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-bronze focus:border-transparent"
              />
            </div>
          </div>
        );

      case 'booking':
        return (
          <div className="space-y-6">
            <h3 className="text-lg font-semibold">Regras de agendamento</h3>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="slotGranularityMin" className="block text-sm font-medium mb-1">Intervalo entre horários (minutos) *</label>
                <input
                  id="slotGranularityMin"
                  type="number"
                  min="5"
                  max="120"
                  step="5"
                  value={formData.slotGranularityMin ?? 30}
                  onChange={(e) => handleChange('slotGranularityMin', parseInt(e.target.value) || 30)}
                  className="w-full px-3 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-bronze focus:border-transparent"
                  required
                />
              </div>
              <div>
                <label htmlFor="timezone" className="block text-sm font-medium mb-1">Fuso horário *</label>
                <input
                  id="timezone"
                  type="text"
                  value={formData.timezone ?? 'America/Sao_Paulo'}
                  onChange={(e) => handleChange('timezone', e.target.value)}
                  className="w-full px-3 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-bronze focus:border-transparent"
                  required
                  placeholder="America/Sao_Paulo"
                />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="minLeadTimeHours" className="block text-sm font-medium mb-1">Antecedência mínima (horas) *</label>
                <input
                  id="minLeadTimeHours"
                  type="number"
                  min="0"
                  max="168"
                  value={formData.minLeadTimeHours ?? 2}
                  onChange={(e) => handleChange('minLeadTimeHours', parseInt(e.target.value) || 0)}
                  className="w-full px-3 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-bronze focus:border-transparent"
                  required
                />
              </div>
              <div>
                <label htmlFor="maxAdvanceDays" className="block text-sm font-medium mb-1">Antecedência máxima (dias) *</label>
                <input
                  id="maxAdvanceDays"
                  type="number"
                  min="1"
                  max="365"
                  value={formData.maxAdvanceDays ?? 60}
                  onChange={(e) => handleChange('maxAdvanceDays', parseInt(e.target.value) || 60)}
                  className="w-full px-3 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-bronze focus:border-transparent"
                  required
                />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="bufferMin" className="block text-sm font-medium mb-1">Descanso entre atendimentos (minutos) *</label>
                <input
                  id="bufferMin"
                  type="number"
                  min="0"
                  max="120"
                  value={formData.bufferMin ?? 0}
                  onChange={(e) => handleChange('bufferMin', parseInt(e.target.value) || 0)}
                  className="w-full px-3 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-bronze focus:border-transparent"
                  required
                />
              </div>
              <div className="flex items-center">
                <input
                  id="showPrices"
                  type="checkbox"
                  checked={formData.showPrices ?? false}
                  onChange={(e) => handleChange('showPrices', e.target.checked)}
                  className="h-4 w-4 rounded border-neutral-300 text-bronze focus:ring-bronze"
                />
                <label htmlFor="showPrices" className="ml-2 text-sm">Exibir preços na página pública</label>
              </div>
            </div>
          </div>
        );

      case 'notifications':
        return (
          <div className="space-y-6">
            <h3 className="text-lg font-semibold">Configurações de notificação</h3>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="flex items-center">
                <input
                  id="notifyEmail"
                  type="checkbox"
                  checked={formData.notifyEmail ?? false}
                  onChange={(e) => handleChange('notifyEmail', e.target.checked)}
                  className="h-4 w-4 rounded border-neutral-300 text-bronze focus:ring-bronze"
                />
                <label htmlFor="notifyEmail" className="ml-2 text-sm">Enviar notificações por e-mail</label>
              </div>
              <div className="flex items-center">
                <input
                  id="notifyWhatsApp"
                  type="checkbox"
                  checked={formData.notifyWhatsApp ?? false}
                  onChange={(e) => handleChange('notifyWhatsApp', e.target.checked)}
                  className="h-4 w-4 rounded border-neutral-300 text-bronze focus:ring-bronze"
                />
                <label htmlFor="notifyWhatsApp" className="ml-2 text-sm">Enviar notificações por WhatsApp</label>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="smtpHost" className="block text-sm font-medium mb-1">SMTP Host</label>
                <input
                  id="smtpHost"
                  type="text"
                  value={formData.smtpHost ?? ''}
                  onChange={(e) => handleChange('smtpHost', e.target.value)}
                  className="w-full px-3 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-bronze focus:border-transparent"
                  disabled={!formData.notifyEmail}
                />
              </div>
              <div>
                <label htmlFor="smtpPort" className="block text-sm font-medium mb-1">SMTP Port</label>
                <input
                  id="smtpPort"
                  type="number"
                  value={formData.smtpPort ?? 587}
                  onChange={(e) => handleChange('smtpPort', parseInt(e.target.value) || 587)}
                  className="w-full px-3 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-bronze focus:border-transparent"
                  disabled={!formData.notifyEmail}
                />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="smtpUser" className="block text-sm font-medium mb-1">SMTP Usuário</label>
                <input
                  id="smtpUser"
                  type="text"
                  value={formData.smtpUser ?? ''}
                  onChange={(e) => handleChange('smtpUser', e.target.value)}
                  className="w-full px-3 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-bronze focus:border-transparent"
                  disabled={!formData.notifyEmail}
                />
              </div>
              <div>
                <label htmlFor="smtpPass" className="block text-sm font-medium mb-1">SMTP Senha</label>
                <div className="relative">
                  <input
                    id="smtpPass"
                    type={showPasswords ? 'text' : 'password'}
                    value={formData.smtpPass ?? ''}
                    onChange={(e) => handleChange('smtpPass', e.target.value)}
                    className="w-full px-3 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-bronze focus:border-transparent pr-10"
                    disabled={!formData.notifyEmail}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPasswords(!showPasswords)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-neutral-600"
                    disabled={!formData.notifyEmail}
                  >
                    {showPasswords ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
                  </button>
                </div>
              </div>
            </div>

            <div>
              <label htmlFor="smtpFrom" className="block text-sm font-medium mb-1">E-mail remetente</label>
              <input
                id="smtpFrom"
                type="email"
                value={formData.smtpFrom ?? ''}
                onChange={(e) => handleChange('smtpFrom', e.target.value)}
                className="w-full px-3 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-bronze focus:border-transparent"
                disabled={!formData.notifyEmail}
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="whatsappApiUrl" className="block text-sm font-medium mb-1">WhatsApp API URL</label>
                <input
                  id="whatsappApiUrl"
                  type="url"
                  value={formData.whatsappApiUrl ?? ''}
                  onChange={(e) => handleChange('whatsappApiUrl', e.target.value)}
                  className="w-full px-3 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-bronze focus:border-transparent"
                  disabled={!formData.notifyWhatsApp}
                />
              </div>
              <div>
                <label htmlFor="whatsappToken" className="block text-sm font-medium mb-1">WhatsApp Token</label>
                <div className="relative">
                  <input
                    id="whatsappToken"
                    type={showPasswords ? 'text' : 'password'}
                    value={formData.whatsappToken ?? ''}
                    onChange={(e) => handleChange('whatsappToken', e.target.value)}
                    className="w-full px-3 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-bronze focus:border-transparent pr-10"
                    disabled={!formData.notifyWhatsApp}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPasswords(!showPasswords)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-neutral-600"
                    disabled={!formData.notifyWhatsApp}
                  >
                    {showPasswords ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
                  </button>
                </div>
              </div>
            </div>

            <div>
              <label htmlFor="whatsappPhoneNumberId" className="block text-sm font-medium mb-1">Phone Number ID</label>
              <input
                id="whatsappPhoneNumberId"
                type="text"
                value={formData.whatsappPhoneNumberId ?? ''}
                onChange={(e) => handleChange('whatsappPhoneNumberId', e.target.value)}
                className="w-full px-3 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-bronze focus:border-transparent"
                disabled={!formData.notifyWhatsApp}
              />
            </div>
          </div>
        );

      case 'appearance':
        return (
          <div className="space-y-6">
            <h3 className="text-lg font-semibold">Identidade Visual</h3>
            <IdentidadeVisualPanel
              initialPrimaryColor={formData.primaryColor}
              initialSecondaryColor={formData.secondaryColor}
              initialThemeMode={formData.themeMode === 'dark' ? 'dark' : 'light'}
              companyName={formData.companyName ?? 'Minha Empresa'}
              saving={submitting}
              onSave={async (values) => {
                setError(null);
                setSuccess(null);
                setSubmitting(true);
                try {
                  const res = await updateSiteSettingsAction(values);
                  if (!res.ok) throw new Error(res.error);
                  setFormData((prev) => ({ ...prev, ...values }));
                  setSuccess('Identidade visual salva com sucesso.');
                } catch (err) {
                  setError(err instanceof Error ? err.message : 'Erro ao salvar identidade visual');
                } finally {
                  setSubmitting(false);
                }
              }}
            />

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="primaryColor" className="block text-sm font-medium mb-1">Cor primária</label>
                <div className="flex items-center gap-3">
                  <input
                    id="primaryColor"
                    type="color"
                    value={formData.primaryColor ?? '#B8860B'}
                    onChange={(e) => handleChange('primaryColor', e.target.value)}
                    className="h-10 w-14 rounded-lg border border-neutral-300 cursor-pointer"
                  />
                  <input
                    type="text"
                    value={formData.primaryColor ?? '#B8860B'}
                    onChange={(e) => handleChange('primaryColor', e.target.value)}
                    className="flex-1 px-3 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-bronze focus:border-transparent font-mono text-sm"
                    placeholder="#B8860B"
                  />
                </div>
              </div>
              <div>
                <label htmlFor="secondaryColor" className="block text-sm font-medium mb-1">Cor secundária</label>
                <div className="flex items-center gap-3">
                  <input
                    id="secondaryColor"
                    type="color"
                    value={formData.secondaryColor ?? '#1A1A2E'}
                    onChange={(e) => handleChange('secondaryColor', e.target.value)}
                    className="h-10 w-14 rounded-lg border border-neutral-300 cursor-pointer"
                  />
                  <input
                    type="text"
                    value={formData.secondaryColor ?? '#1A1A2E'}
                    onChange={(e) => handleChange('secondaryColor', e.target.value)}
                    className="flex-1 px-3 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-bronze focus:border-transparent font-mono text-sm"
                    placeholder="#1A1A2E"
                  />
                </div>
              </div>
            </div>

            <div>
              <label htmlFor="themeMode" className="block text-sm font-medium mb-1">Modo do site público</label>
              <select id="themeMode" value={formData.themeMode ?? 'light'} onChange={(e) => handleChange('themeMode', e.target.value as 'light' | 'dark')} className="w-full px-3 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-bronze focus:border-transparent">
                <option value="light">Claro</option>
                <option value="dark">Escuro</option>
              </select>
              <p className="mt-1 text-xs text-neutral-500">Aplica o tema à página inicial e ao agendamento público.</p>
            </div>

            <div className="rounded-xl border border-neutral-200 bg-neutral-50 p-4">
              <p className="mb-3 text-sm font-medium">Pré-visualização</p>
              <div className={`${formData.themeMode === 'dark' ? 'bg-slate-950 text-white' : 'bg-white text-neutral-900'} rounded-lg p-4 shadow-sm`}>
                <p className="text-xs font-semibold uppercase tracking-widest" style={{ color: formData.secondaryColor || '#1e293b' }}>{formData.companyName || 'Nome da empresa'}</p>
                <p className="mt-2 text-lg font-bold">Reserve seu horário</p>
                <button type="button" className="mt-3 rounded-lg px-3 py-2 text-sm font-semibold text-white" style={{ backgroundColor: formData.primaryColor || '#b45309' }}>Agendar horário</button>
              </div>
            </div>

            <p className="text-xs text-neutral-500">O logo é armazenado no Supabase Storage e aplicado após salvar as alterações.</p>

          </div>
        );

      default:
        return null;
    }
  }

  if (loading) {
    return (
      <main className="space-y-6" role="status" aria-label="Carregando configurações">
        <div className="flex items-center justify-between">
          <h1 className="text-2xl font-bold">Configurações</h1>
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
      <h1 className="text-2xl font-bold">Configurações</h1>

      {error && (
        <div className="p-4 text-red-600 bg-red-50 border border-red-200 rounded-lg" role="alert">
          {error}
        </div>
      )}

      {success && (
        <div className="p-4 text-green-600 bg-green-50 border border-green-200 rounded-lg flex items-center gap-2" role="status">
          <Check className="h-5 w-5" aria-hidden="true" />
          {success}
        </div>
      )}

      <div className="bg-white border border-neutral-200 rounded-xl overflow-hidden">
        <div className="flex flex-col lg:flex-row">
          {/* Sidebar */}
          <nav className="lg:w-56 border-r border-neutral-200 bg-neutral-50 p-4" aria-label="Seções de configurações">
            <ul className="space-y-1" role="list">
              {SECTIONS.map((section) => (
                <li key={section.key}>
                  <button
                    onClick={() => setActiveSection(section.key)}
                    className={`w-full text-left px-3 py-2 rounded-lg text-sm font-medium transition-colors flex items-center gap-2 ${
                      activeSection === section.key
                        ? 'bg-bronze text-white'
                        : 'text-neutral-600 hover:bg-neutral-200'
                    }`}
                    role="tab"
                    aria-selected={activeSection === section.key}
                  >
                    <span aria-hidden="true">{section.icon}</span>
                    {section.label}
                  </button>
                </li>
              ))}
            </ul>
          </nav>

          {/* Content */}
          <div className="flex-1 p-6 lg:p-8 overflow-y-auto">
            <form onSubmit={handleSubmit} className="space-y-6">
              {renderSection(activeSection)}

              <div className="pt-6 border-t border-neutral-200 flex justify-end gap-3">
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-6 py-3 bg-bronze text-white rounded-lg font-medium hover:bg-bronze/90 transition-colors disabled:opacity-50 flex items-center gap-2"
                >
                  <Save className="h-4 w-4" aria-hidden="true" />
                  {submitting ? 'Salvando...' : 'Salvar alterações'}
                </button>
              </div>
            </form>
          </div>
        </div>
      </div>
    </main>
  );
}
