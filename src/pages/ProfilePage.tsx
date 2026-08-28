import { useRef, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext'
import { ROLE_HOME } from '../auth/roles'
import { useDataStore } from '../data/DataStore'
import { fileToAvatarDataUrl } from '../data/profileStorage'
import './ProfilePage.css'

function initials(nombre: string) {
  return nombre
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? '')
    .join('')
}

export function ProfilePage() {
  const { user } = useAuth()
  const { updateUsuario } = useDataStore()
  const fileRef = useRef<HTMLInputElement>(null)
  const [frase, setFrase] = useState(user?.frase ?? '')
  const [foto, setFoto] = useState<string | null>(user?.foto ?? null)
  const [error, setError] = useState('')
  const [saved, setSaved] = useState(false)
  const [busy, setBusy] = useState(false)

  if (!user) return null

  async function onPickPhoto(file: File | undefined) {
    if (!file) return
    if (!file.type.startsWith('image/')) {
      setError('Elige una imagen (JPG, PNG o WebP).')
      return
    }
    if (file.size > 4 * 1024 * 1024) {
      setError('La imagen debe pesar menos de 4 MB.')
      return
    }
    setBusy(true)
    setError('')
    try {
      const dataUrl = await fileToAvatarDataUrl(file)
      setFoto(dataUrl)
      setSaved(false)
    } catch {
      setError('No se pudo leer la imagen.')
    } finally {
      setBusy(false)
    }
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault()
    updateUsuario(user!.id_usuario, {
      foto,
      frase: frase.trim().slice(0, 120),
    })
    setSaved(true)
  }

  return (
    <div className="page profile-page">
      <div className="page-header">
        <div>
          <h1>Configuración de perfil</h1>
          <p>Tu foto y la frase con la que te identifica el equipo.</p>
        </div>
        <Link className="btn btn-nav" to={ROLE_HOME[user.rol]}>
          Volver
        </Link>
      </div>

      <form className="card profile-card stack" onSubmit={onSubmit}>
        <div className="profile-photo-block">
          <div className="profile-avatar xl" aria-hidden>
            {foto ? (
              <img src={foto} alt="" />
            ) : (
              <span>{initials(user.nombre)}</span>
            )}
          </div>
          <div className="stack">
            <strong>{user.nombre}</strong>
            <span className="profile-role">{user.rol}</span>
            <div className="row profile-photo-actions">
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                disabled={busy}
                onClick={() => fileRef.current?.click()}
              >
                {busy ? 'Procesando…' : 'Cambiar foto'}
              </button>
              {foto ? (
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => {
                    setFoto(null)
                    setSaved(false)
                  }}
                >
                  Quitar foto
                </button>
              ) : null}
            </div>
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              hidden
              onChange={(e) => {
                void onPickPhoto(e.target.files?.[0])
                e.target.value = ''
              }}
            />
          </div>
        </div>

        <div className="field">
          <label htmlFor="frase">Frase con la que te identificas</label>
          <textarea
            id="frase"
            rows={3}
            maxLength={120}
            value={frase}
            placeholder="Ej. Del canasto al camión, sin enredos"
            onChange={(e) => {
              setFrase(e.target.value)
              setSaved(false)
            }}
          />
          <span className="field-hint">{frase.length}/120</span>
        </div>

        {frase.trim() ? (
          <blockquote className="profile-quote-preview">
            “{frase.trim()}”
          </blockquote>
        ) : null}

        {error ? <p className="form-error">{error}</p> : null}
        {saved ? (
          <p className="form-ok">Perfil actualizado. Ya se ve en tu menú.</p>
        ) : null}

        <div className="form-actions">
          <button type="submit" className="btn btn-primary">
            Guardar perfil
          </button>
        </div>
      </form>
    </div>
  )
}
