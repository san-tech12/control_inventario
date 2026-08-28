const MAX_BYTES = 1.5 * 1024 * 1024

export async function fileToDataUrl(file: File): Promise<{
  nombre: string
  mime: string
  data: string
}> {
  if (file.size > MAX_BYTES) {
    throw new Error('El archivo supera 1.5 MB. Usa PDF o imagen más ligera.')
  }
  const data = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => {
      if (typeof reader.result === 'string') resolve(reader.result)
      else reject(new Error('No se pudo leer el archivo'))
    }
    reader.onerror = () => reject(new Error('Error al leer el archivo'))
    reader.readAsDataURL(file)
  })
  return {
    nombre: file.name.slice(0, 120),
    mime: file.type || 'application/octet-stream',
    data,
  }
}
