import { http, HttpResponse } from 'msw'
import type {
  Dashboard,
  DashboardCreate,
  DashboardListItem,
  DashboardMetadata,
  DashboardPosition,
  NativeFilter,
} from '../contract'
import { defaultMetadata, emptyPosition } from '../db/seed'
import { dashboardChartIds, serializeChart, serializeDashboard } from './relations'
import {
  applyListQuery,
  badRequest,
  checkVersion,
  guarded,
  HttpError,
  notFound,
  parseId,
  parseListQuery,
  readJson,
  url,
  type MockContext,
} from './util'

const SLUG_RE = /^[a-z0-9-]{1,255}$/

function toListItem(d: Dashboard): DashboardListItem {
  const { position_json: _p, json_metadata: _m, ...rest } = serializeDashboard(d)
  return rest
}

function isPosition(p: unknown): p is DashboardPosition {
  if (!p || typeof p !== 'object') return false
  const pos = p as Partial<DashboardPosition>
  return (
    pos.version === 1 &&
    (pos.columns === 12 || pos.columns === 24) &&
    typeof pos.rowHeight === 'number' &&
    Array.isArray(pos.items) &&
    Array.isArray(pos.layout) &&
    pos.layout.every(
      (l) =>
        typeof l?.i === 'string' &&
        [l.x, l.y, l.w, l.h].every((n) => Number.isInteger(n) && n >= 0) &&
        l.w > 0 &&
        l.h > 0,
    ) &&
    pos.items.every(
      (i) =>
        typeof i?.id === 'string' &&
        (i.type === 'chart'
          ? typeof i.chartId === 'number'
          : i.type === 'markdown' && typeof i.markdown === 'string'),
    )
  )
}

function validateFilters(filters: unknown): filters is NativeFilter[] {
  return (
    Array.isArray(filters) &&
    filters.every(
      (f: Partial<NativeFilter>) =>
        typeof f?.id === 'string' &&
        typeof f.name === 'string' &&
        typeof f.filterType === 'string' &&
        Array.isArray(f.targets) &&
        typeof f.scope === 'object' &&
        Array.isArray(f.scope?.excluded),
    )
  )
}

function validateDashboard(
  ctx: MockContext,
  body: Partial<DashboardCreate>,
  partial: boolean,
  selfId?: number,
): void {
  const errors: Record<string, string[]> = {}
  if (!partial || body.dashboard_title !== undefined) {
    const t = body.dashboard_title
    if (typeof t !== 'string' || t.trim().length < 1 || t.length > 500) {
      errors.dashboard_title = ['Length must be between 1 and 500.']
    }
  }
  if (
    body.slug !== undefined &&
    body.slug !== null &&
    (typeof body.slug !== 'string' || !SLUG_RE.test(body.slug))
  ) {
    errors.slug = ['Must match ^[a-z0-9-]{1,255}$.']
  }
  if (body.published !== undefined && typeof body.published !== 'boolean')
    errors.published = ['Must be a boolean.']
  if (body.position_json !== undefined && !isPosition(body.position_json))
    errors.position_json = ['Invalid layout.']
  if (body.json_metadata !== undefined) {
    const m = body.json_metadata
    if (typeof m !== 'object' || m === null) errors.json_metadata = ['Must be an object.']
    else if (
      m.native_filter_configuration !== undefined &&
      !validateFilters(m.native_filter_configuration)
    ) {
      errors.json_metadata = ['Invalid native_filter_configuration.']
    } else if (
      m.refresh_frequency !== undefined &&
      (!Number.isInteger(m.refresh_frequency) || m.refresh_frequency < 0)
    ) {
      errors.json_metadata = ['refresh_frequency must be an integer >= 0.']
    }
  }
  if (Object.keys(errors).length > 0) throw badRequest(errors)
  if (body.slug) {
    const clash = [...ctx.db.dashboards.values()].find(
      (d) => d.slug === body.slug && d.id !== selfId,
    )
    if (clash) throw new HttpError(409, { message: { slug: ['Slug already exists.'] } })
  }
}

function mergeMetadata(
  base: DashboardMetadata,
  patch: Partial<DashboardMetadata> | undefined,
): DashboardMetadata {
  return { ...base, ...(patch ?? {}) }
}

function findDashboard(ctx: MockContext, idOrSlug: string): Dashboard {
  const asId = Number(idOrSlug)
  const d =
    Number.isInteger(asId) && asId > 0
      ? ctx.db.dashboards.get(asId)
      : [...ctx.db.dashboards.values()].find((x) => x.slug === idOrSlug)
  if (!d) throw notFound('Dashboard')
  return d
}

export const dashboardHandlers = (ctx: MockContext) => [
  http.get(
    url(ctx, '/dashboard/'),
    guarded(ctx, ({ request }) => {
      const q = parseListQuery(request.url)
      const list = applyListQuery<Dashboard>(
        [...ctx.db.dashboards.values()],
        q,
        {
          dashboard_title: (d) => d.dashboard_title,
          published: (d) => d.published,
          slug: (d) => d.slug,
          id: (d) => d.id,
        },
        {
          dashboard_title: (d) => d.dashboard_title,
          changed_on: (d) => d.changed_on,
          published: (d) => d.published,
          id: (d) => d.id,
        },
        { column: 'changed_on', direction: 'desc' },
      )
      return HttpResponse.json({ ...list, result: list.result.map(toListItem) })
    }),
  ),

  http.get(
    url(ctx, '/dashboard/:idOrSlug'),
    guarded(ctx, ({ params }) => {
      const d = findDashboard(ctx, decodeURIComponent(String(params.idOrSlug)))
      return HttpResponse.json({ id: d.id, result: serializeDashboard(d) })
    }),
  ),

  http.get(
    url(ctx, '/dashboard/:id/charts'),
    guarded(ctx, ({ params }) => {
      const d = findDashboard(ctx, String(params.id))
      const charts = dashboardChartIds(d)
        .map((id) => ctx.db.charts.get(id))
        .filter((c) => c !== undefined)
        .map((c) => serializeChart(ctx.db, c))
      return HttpResponse.json({ result: charts })
    }),
  ),

  http.post(
    url(ctx, '/dashboard/'),
    guarded(ctx, async ({ request }) => {
      const body = await readJson<DashboardCreate>(request)
      validateDashboard(ctx, body, false)
      const id = ctx.db.nextId('dashboards')
      const d: Dashboard = {
        id,
        dashboard_title: body.dashboard_title.trim(),
        slug: body.slug ?? null,
        description: body.description ?? null,
        published: body.published ?? false,
        css: body.css ?? null,
        position_json: body.position_json ?? emptyPosition(),
        json_metadata: mergeMetadata(defaultMetadata(), body.json_metadata),
        charts: [],
        changed_on: ctx.now().toISOString(),
        version: 1,
      }
      ctx.db.dashboards.set(id, d)
      ctx.db.commit()
      return HttpResponse.json({ id, result: serializeDashboard(d) }, { status: 201 })
    }),
  ),

  http.put(
    url(ctx, '/dashboard/:id/filters'),
    guarded(ctx, async ({ params, request }) => {
      const id = parseId(params.id, 'Dashboard')
      const d = ctx.db.dashboards.get(id)
      if (!d) throw notFound('Dashboard')
      const body = await readJson<{
        native_filter_configuration: NativeFilter[]
        version?: number
      }>(request)
      checkVersion(body?.version, d.version, 'Dashboard')
      if (!validateFilters(body?.native_filter_configuration)) {
        throw badRequest({ native_filter_configuration: ['Invalid filter configuration.'] })
      }
      d.json_metadata = {
        ...d.json_metadata,
        native_filter_configuration: body.native_filter_configuration,
      }
      d.changed_on = ctx.now().toISOString()
      d.version += 1
      ctx.db.commit()
      return HttpResponse.json({ id, result: serializeDashboard(d) })
    }),
  ),

  http.put(
    url(ctx, '/dashboard/:id'),
    guarded(ctx, async ({ params, request }) => {
      const id = parseId(params.id, 'Dashboard')
      const existing = ctx.db.dashboards.get(id)
      if (!existing) throw notFound('Dashboard')
      const body = await readJson<Partial<DashboardCreate>>(request)
      checkVersion(body.version, existing.version, 'Dashboard')
      validateDashboard(ctx, body, true, id)
      const d: Dashboard = {
        ...existing,
        ...(body.dashboard_title !== undefined && { dashboard_title: body.dashboard_title.trim() }),
        ...(body.slug !== undefined && { slug: body.slug }),
        ...(body.description !== undefined && { description: body.description }),
        ...(body.published !== undefined && { published: body.published }),
        ...(body.css !== undefined && { css: body.css }),
        ...(body.position_json !== undefined && { position_json: body.position_json }),
        json_metadata: mergeMetadata(existing.json_metadata, body.json_metadata),
        changed_on: ctx.now().toISOString(),
        version: existing.version + 1,
      }
      ctx.db.dashboards.set(id, d)
      ctx.db.commit()
      return HttpResponse.json({ id, result: serializeDashboard(d) })
    }),
  ),

  http.delete(
    url(ctx, '/dashboard/:id'),
    guarded(ctx, ({ params }) => {
      const id = parseId(params.id, 'Dashboard')
      if (!ctx.db.dashboards.delete(id)) throw notFound('Dashboard')
      ctx.db.commit()
      return HttpResponse.json({ message: 'OK' })
    }),
  ),
]
