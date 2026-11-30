import type { ComputedRef, InjectionKey } from 'vue'

export interface FieldContext {
  id: string
  describedBy: ComputedRef<string | undefined>
  invalid: ComputedRef<boolean>
  required: boolean
}

export const FIELD_KEY: InjectionKey<FieldContext> = Symbol('aftercare-field')

export function useFieldControl(): FieldContext | null {
  return inject(FIELD_KEY, null)
}
