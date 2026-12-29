/** Devuelve el tipo de recurso de Google (Docs, Slides o Sites) de una URL, o null. */
export function getGoogleResourceType(url) {
  try {
    const { protocol, hostname, pathname } = new URL(url)

    if (protocol !== 'https:' && protocol !== 'http:') {
      return null
    }

    if (hostname === 'sites.google.com') {
      const isSite =
        /^\/(?:view|site)\/[^/]+/.test(pathname) ||
        /^\/a\/[^/]+\/[^/]+/.test(pathname) ||
        /^\/(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}\/[^/]+/i.test(pathname)
      return isSite ? 'google-site' : null
    }

    if (hostname === 'docs.google.com') {
      if (pathname.startsWith('/document/d/')) return 'google-doc'
      if (pathname.startsWith('/presentation/d/')) return 'google-slide'
    }

    return null
  } catch {
    return null
  }
}
