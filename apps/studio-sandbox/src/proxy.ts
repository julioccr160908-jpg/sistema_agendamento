import { NextResponse, type NextRequest } from 'next/server';

// Rotas públicas que não precisam de autenticação
const PUBLIC_ROUTES = ['/', '/agendar', '/api/public'];
// Rotas do painel que precisam de autenticação
const PROTECTED_PREFIX = '/painel';

export async function proxy(request: NextRequest) {
  // O proxy faz apenas um redirecionamento rápido quando não existe
  // cookie de sessão. A autorização real continua em cada Server Action e API,
  // que chamam requireAdminUser()/auth.getUser() antes de acessar os dados.
  const { pathname } = request.nextUrl;
  const isProtected = pathname.startsWith(PROTECTED_PREFIX);
  const isPublic = PUBLIC_ROUTES.some((r) => pathname === r || pathname.startsWith(r + '/'));

  if (isProtected && !isPublic) {
    const hasSessionCookie = request.cookies.getAll().some(({ name, value }) =>
      /^sb-.+-auth-token(?:\.\d+)?$/.test(name) && value.length > 0
    );

    if (!hasSessionCookie) {
      const redirectUrl = new URL('/login', request.url);
      redirectUrl.searchParams.set('redirectTo', pathname);
      return NextResponse.redirect(redirectUrl);
    }
  }

  return NextResponse.next();
}

export const config = {
  matcher: ['/painel/:path*', '/login'],
};
