/**
 * The API contract (domain, query and API types) is owned by the library. The mock backend only
 * imports it type-only, so there is no runtime dependency on `@jentsch/quasar-dashboard`.
 */
export type * from '../../dashboard/src/types'
