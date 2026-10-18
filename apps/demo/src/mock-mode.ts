/**
 * `VITE_MOCK_API` – Quasar defines "true"/"false" from env files as boolean literals, process env
 * values may be strings; both are accepted.
 */
export const MOCK_API: boolean = String(import.meta.env.VITE_MOCK_API) === 'true'
