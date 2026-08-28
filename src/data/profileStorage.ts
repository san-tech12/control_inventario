const KEY = 'ci_profiles'

export interface ProfileExtras {
  foto: string | null
  frase: string
}

type ProfileMap = Record<string, ProfileExtras>

function readAll(): ProfileMap {
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return {}
    const parsed = JSON.parse(raw) as ProfileMap
    return parsed && typeof parsed === 'object' ? parsed : {}
  } catch {
    return {}
  }
}

export function loadProfileExtras(id_usuario: number): ProfileExtras | null {
  return readAll()[String(id_usuario)] ?? null
}

export function saveProfileExtras(
  id_usuario: number,
  extras: ProfileExtras,
): void {
  const all = readAll()
  all[String(id_usuario)] = {
    foto: extras.foto,
    frase: extras.frase.slice(0, 120),
  }
  localStorage.setItem(KEY, JSON.stringify(all))
}

export async function fileToAvatarDataUrl(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file)
  const max = 256
  const scale = Math.min(1, max / Math.max(bitmap.width, bitmap.height))
  const w = Math.max(1, Math.round(bitmap.width * scale))
  const h = Math.max(1, Math.round(bitmap.height * scale))
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')
  if (!ctx) {
    bitmap.close()
    throw new Error('No se pudo procesar la imagen')
  }
  ctx.drawImage(bitmap, 0, 0, w, h)
  bitmap.close()
  return canvas.toDataURL('image/jpeg', 0.85)
}
