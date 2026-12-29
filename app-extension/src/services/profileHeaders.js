export function profileHeaders(profile) {
  if (!profile?.sub) {
    throw new Error('Perfil no disponible')
  }

  return {
    headers: {
      'X-User-Sub': profile.sub,
      'X-User-Email': profile.email,
    },
  }
}
