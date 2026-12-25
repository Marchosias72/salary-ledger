import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

/** 앱이 자기 파일과 GitHub API 외에는 아무 데도 연결하지 못하게 막아 토큰을 보호한다. */
const contentSecurityPolicy: Plugin = {
  name: 'content-security-policy',
  apply: 'build',
  transformIndexHtml: () => [
    {
      tag: 'meta',
      attrs: {
        'http-equiv': 'Content-Security-Policy',
        content: [
          "default-src 'none'",
          "script-src 'self'",
          "style-src 'self'",
          "img-src 'self' blob:",
          "manifest-src 'self'",
          "worker-src 'self'",
          "connect-src 'self' https://api.github.com",
          "base-uri 'none'",
          "form-action 'none'",
        ].join('; '),
      },
      injectTo: 'head-prepend',
    },
  ],
};

export default defineConfig({
  // 하위 경로(예: GitHub Pages)에 올려도 동작하도록 상대 경로를 쓴다.
  base: './',
  define: { __BUILD_TIME__: JSON.stringify(new Date().toISOString()) },
  plugins: [
    react(),
    contentSecurityPolicy,
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['apple-touch-icon.png', 'favicon.svg'],
      manifest: {
        name: '월급 가계부',
        short_name: '가계부',
        description: '남은 식비와 예산을 바로 확인하는 월급 가계부',
        lang: 'ko',
        display: 'standalone',
        start_url: './',
        scope: './',
        background_color: '#f4f6f4',
        theme_color: '#f4f6f4',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
    }),
  ],
});
