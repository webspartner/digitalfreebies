import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  serverExternalPackages: ['geoip-country'],
  // Allow other devices on the local network to access the dev server
  allowedDevOrigins: [
    '192.168.1.8',
    '192.168.1.14',
    '100.119.231.119',
  ],
  images: {
    formats: ['image/avif', 'image/webp'],
    minimumCacheTTL: 86400,
  },
  async redirects() {
    return [
      {
        source: '/privacy',
        destination: '/privacy-policy',
        permanent: true,
      },
      {
        source: '/terms',
        destination: '/terms-of-service',
        permanent: true,
      },
      {
        source: '/category/vpns',
        destination: '/category/vpn-security',
        permanent: true,
      },
      {
        source: '/category/hosting-web',
        destination: '/category/hosting-coding',
        permanent: true,
      },
      {
        source: '/category/education',
        destination: '/category/learning',
        permanent: true,
      },
      {
        source: '/category/startups',
        destination: '/category/startup-freebies',
        permanent: true,
      },
      {
        source: '/category/student-freebies',
        destination: '/students',
        permanent: true,
      },
    ];
  },
  async rewrites() {
    return [
      {
        source: '/images/:folder(offers|brands|sliders|banners|assets|hero)/:path*',
        destination: '/api/serve-image/:folder/:path*',
      },
    ];
  },
  async headers() {
    const contentSecurityPolicy = [
      "default-src 'self'",
      "script-src 'self' 'unsafe-inline' https://www.googletagmanager.com https://www.google-analytics.com https://challenges.cloudflare.com https://pagead2.googlesyndication.com https://static.cloudflareinsights.com",
      "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
      "img-src 'self' data: blob: https:",
      "font-src 'self' data: https://fonts.gstatic.com",
      "connect-src 'self' https://www.google-analytics.com https://region1.google-analytics.com https://analytics.google.com https://challenges.cloudflare.com https://cloudflareinsights.com",
      "frame-src 'self' https://challenges.cloudflare.com https://googleads.g.doubleclick.net",
      "frame-ancestors 'self'",
      "object-src 'none'",
      "base-uri 'self'",
      "form-action 'self'",
    ].join('; ');

    const securityHeaders = [
      {
        key: 'Strict-Transport-Security',
        value: 'max-age=31536000; includeSubDomains',
      },
      {
        key: 'Content-Security-Policy',
        value: contentSecurityPolicy,
      },
      {
        key: 'X-Content-Type-Options',
        value: 'nosniff',
      },
      {
        key: 'X-Frame-Options',
        value: 'SAMEORIGIN',
      },
      {
        key: 'Referrer-Policy',
        value: 'strict-origin-when-cross-origin',
      },
      {
        key: 'Permissions-Policy',
        value: 'camera=(), microphone=(), geolocation=(), interest-cohort=()',
      },
    ];

    const noIndexHeaders = [
      {
        key: 'X-Robots-Tag',
        value: 'noindex, nofollow, noarchive, nosnippet, noimageindex',
      },
      {
        key: 'Cache-Control',
        value: 'no-store, no-cache, must-revalidate, proxy-revalidate',
      },
    ];

    return [
      {
        source: '/:path*',
        headers: securityHeaders,
      },
      {
        source: '/df-admin77',
        headers: noIndexHeaders,
      },
      {
        source: '/df-admin77/:path*',
        headers: noIndexHeaders,
      },
      {
        source: '/api/:path*',
        headers: [
          {
            key: 'X-Robots-Tag',
            value: 'noindex, nofollow, noarchive, nosnippet',
          },
        ],
      },
      {
        source: '/forum/:page(login|register|forgot-password|reset-password|verify-email|profile|new)',
        headers: [
          {
            key: 'X-Robots-Tag',
            value: 'noindex, nofollow',
          },
        ],
      },
    ];
  },
};

export default nextConfig;
