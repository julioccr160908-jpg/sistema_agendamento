import { NextResponse } from 'next/server';
import { getAdminClient } from '../../../../lib/supabase/public';
import { requireAdminUser, UnauthorizedError } from '../../../../lib/supabase/auth';

const PNG_SIGNATURE = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

export async function POST(request: Request) {
  try {
    await requireAdminUser();
    const form = await request.formData();
    const file = form.get('file');
    if (!(file instanceof File) || file.size === 0 || file.size > 1024 * 1024 || file.type !== 'image/png') {
      return NextResponse.json({ error: 'Envie um arquivo PNG de até 1 MB.' }, { status: 400 });
    }
    const bytes = Buffer.from(await file.arrayBuffer());
    if (!bytes.subarray(0, PNG_SIGNATURE.length).equals(PNG_SIGNATURE)) {
      return NextResponse.json({ error: 'O arquivo não possui uma assinatura PNG válida.' }, { status: 400 });
    }
    const path = `settings/logo-${Date.now()}.png`;
    const supabase = getAdminClient();
    const { error } = await supabase.storage.from('site-assets').upload(path, bytes, { contentType: 'image/png', cacheControl: '31536000', upsert: false });
    if (error) throw error;
    return NextResponse.json({ url: supabase.storage.from('site-assets').getPublicUrl(path).data.publicUrl });
  } catch (error) {
    if (error instanceof UnauthorizedError) return NextResponse.json({ error: 'Não autenticado.' }, { status: 401 });
    console.error('[LOGO_UPLOAD_FAILURE]', error);
    return NextResponse.json({ error: 'Não foi possível enviar o logo.' }, { status: 500 });
  }
}
