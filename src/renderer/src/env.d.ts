/// <reference types="svelte" />
/// <reference types="vite/client" />
import type { TypeOMathsApi } from '@shared/api'

declare global {
  interface Window {
    api: TypeOMathsApi
  }
}
