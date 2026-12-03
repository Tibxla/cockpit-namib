/** @param {Pick<Request, 'method' | 'url' | 'mode'>} request @param {string} scope */
export function cacheKey(request, scope) {
  const url = new URL(request.url)
  if (request.method !== 'GET' || url.origin !== new URL(scope).origin) return null
  if (request.mode === 'navigate') {
    url.search = ''
    url.hash = ''
    const home = new URL('index.html', scope).href
    if (url.href === scope || url.href === home) return home
  }
  return request.url
}
