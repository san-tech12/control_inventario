import type { KeyboardEvent } from 'react'

/** Enfoca el primer campo de una fila de alta (`data-alta-row`). */
export function focusAltaRow(rowKey: string) {
  const run = () => {
    const safe =
      typeof CSS !== 'undefined' && typeof CSS.escape === 'function'
        ? CSS.escape(rowKey)
        : rowKey.replace(/"/g, '\\"')
    const root = document.querySelector(`[data-alta-row="${safe}"]`)
    const el = root?.querySelector<HTMLElement>(
      'input:not([type="hidden"]):not([disabled]), textarea:not([disabled]), select:not([disabled])',
    )
    el?.focus()
    if (el instanceof HTMLInputElement && el.type === 'text') {
      el.select()
    }
  }
  // Esperar el commit de React antes de buscar el nodo nuevo
  window.setTimeout(run, 0)
}

/** Enter en input (no textarea/select/button) dispara submit del form si es válido. */
export function onAltaFormKeyDown(e: KeyboardEvent<HTMLFormElement>) {
  if (e.key !== 'Enter') return
  const target = e.target as HTMLElement
  const tag = target.tagName
  if (tag === 'TEXTAREA' || tag === 'SELECT' || tag === 'BUTTON') return
  if (target.getAttribute('type') === 'submit') return
  e.preventDefault()
  const form = e.currentTarget
  if (!form.checkValidity()) {
    form.reportValidity()
    return
  }
  form.requestSubmit()
}
