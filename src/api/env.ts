/** true cuando el front habla con la API real (fase 3). */
export function isApiMode(): boolean {
  return import.meta.env.VITE_USE_API === 'true'
}

export function apiBaseUrl(): string {
  return (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/$/, '') ||
    'http://localhost:3001'
}
