import { describe, it, expect, vi } from 'vitest';
import { SupabaseBookingRepo } from '../supabase/repositories';

describe('Auditoria e LGPD (SupabaseBookingRepo)', () => {
  it('recordAuditLog sanitiza chaves sensíveis e PII do payload', async () => {
    const insertMock = vi.fn().mockResolvedValue({ error: null });
    const fakeClient = {
      from: vi.fn().mockReturnValue({ insert: insertMock }),
    } as unknown as Parameters<typeof SupabaseBookingRepo.prototype.recordAuditLog>[0] extends never
      ? never
      : any;

    const repo = new SupabaseBookingRepo(fakeClient);
    await repo.recordAuditLog({
      actor: 'admin-uuid-1',
      action: 'anonymize_pii',
      entity: 'booking',
      payload: {
        anonymizedCount: 2,
        password: 'secret',
        token: 'tok',
        customerEmail: 'a@b.com',
        customerPhone: '11999999999',
        customerName: 'Fulano',
      },
    });

    expect(fakeClient.from).toHaveBeenCalledWith('audit_log');
    expect(insertMock).toHaveBeenCalledWith({
      actor: 'admin-uuid-1',
      action: 'anonymize_pii',
      entity: 'booking',
      entity_id: null,
      payload: { anonymizedCount: 2 },
    });
  });

  it('anonymizeCustomerDataByEmail limpa PII e retorna contagem', async () => {
    const selectMock = vi.fn().mockResolvedValue({ data: [{ id: 'b1' }, { id: 'b2' }], error: null });
    const isMock = vi.fn().mockReturnValue({ select: selectMock });
    const ilikeMock = vi.fn().mockReturnValue({ is: isMock });
    const updateMock = vi.fn().mockReturnValue({ ilike: ilikeMock });
    const fakeClient = {
      from: vi.fn().mockReturnValue({ update: updateMock }),
    } as any;

    const repo = new SupabaseBookingRepo(fakeClient);
    const res = await repo.anonymizeCustomerDataByEmail('  Cliente@Exemplo.com ');

    expect(res).toEqual({ anonymizedCount: 2 });
    expect(ilikeMock).toHaveBeenCalledWith('customer_email', 'cliente@exemplo.com');
    expect(updateMock).toHaveBeenCalledWith(
      expect.objectContaining({
        customer_name: 'Titular Anonimizado',
        customer_email: 'anonimizado@lgpd.local',
        customer_phone: null,
        notes: null,
      }),
    );
  });
});
