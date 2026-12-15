export default defineEventHandler(event => {
  if (/^\/sysadmin(?:\/|$)/.test(getRequestURL(event).pathname)) setResponseHeader(event,'Cache-Control','private, no-store')
})
