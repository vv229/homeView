// https://nuxt.com/docs/api/configuration/nuxt-config
export default defineNuxtConfig({
  compatibilityDate: '2025-07-15',
  devtools: { enabled: false },
  css: ['~/assets/css/main.css'],
  app: {
    head: { link: [{ rel:'icon', type:'image/svg+xml', href:'/art/mark.svg' }] },
  },
  routeRules: {
    '/account': { headers: { 'Cache-Control':'private, no-store' } },
    '/shop': { headers: { 'Cache-Control':'private, no-store' } },
    '/sysadmin': { headers: { 'Cache-Control':'private, no-store' } },
    '/sysadmin/**': { headers: { 'Cache-Control':'private, no-store' } },
    '/forum': { headers: { 'Cache-Control':'private, no-store' } },
    '/forum/**': { headers: { 'Cache-Control':'private, no-store' } },
  },
  postcss: { plugins: { tailwindcss: {}, autoprefixer: {} } },
})
