import { watchEffect, type Directive, type DirectiveBinding } from 'vue'
import { userSession } from '@/store/user'
export function hasPermission(code: string): boolean { return userSession.permissions.includes(code) }
export function hasAnyPermission(codes: readonly string[]): boolean { return codes.some(hasPermission) }
export function canAskEmploymentPolicy(): boolean {
  return hasAnyPermission(['policy:manage', 'policy:qa:use'])
}
export function canAccessPath(path: string): boolean {
  if (path === '/pending-authorization') return true
  if (path === '/policy' && !canAskEmploymentPolicy()) return false
  return path !== '/interview' && userSession.menus.some(menu => menu.path === path)
}
export function getLandingPath(): string {
  if (canAccessPath('/role')) return '/role'
  return userSession.menus.find(menu => canAccessPath(menu.path))?.path || '/pending-authorization'
}
const stops = new WeakMap<HTMLElement, () => void>()
const originalDisplay = new WeakMap<HTMLElement, string>()
function bind(el: HTMLElement, binding: DirectiveBinding<string | string[]>) {
  stops.get(el)?.()
  if (!originalDisplay.has(el)) originalDisplay.set(el, el.style.display)
  const required = Array.isArray(binding.value) ? binding.value : [binding.value]
  stops.set(el, watchEffect(() => { el.style.display = hasAnyPermission(required) ? originalDisplay.get(el)! : 'none' }, { flush: 'sync' }))
}
export const vPermission: Directive<HTMLElement, string | string[]> = {
  mounted: bind, updated: bind,
  unmounted(el) { stops.get(el)?.(); stops.delete(el); originalDisplay.delete(el) }
}
