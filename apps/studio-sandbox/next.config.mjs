/** @type {import('next').NextConfig} */
const nextConfig = {
  // Transpila o Core (fonte TypeScript direto do workspace) junto com o app.
  transpilePackages: ['@agendamento/booking-core'],
  images: {
    // Exportação estática / deploy simples (regra global do usuário).
    unoptimized: true,
  },
  async headers() {
    return [{
      source: '/(.*)',
      headers: [
        { key: 'X-Content-Type-Options', value: 'nosniff' },
        { key: 'X-Frame-Options', value: 'DENY' },
        { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
        { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
      ],
    }];
  },
};

export default nextConfig;
