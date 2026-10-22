import { http, HttpResponse } from 'msw'
import type { Chart, ChartCreate, Id } from '../contract'
import { runQueryContext } from './chartData'
import {
  appendChartItem,
  chartDashboardIds,
  removeChartFromDashboard,
  serializeChart,
} from './relations'
import {
  applyListQuery,
  badRequest,
  checkVersion,
  guarded,
  notFound,
  parseId,
  parseListQuery,
  readJson,
  url,
  type MockContext,
} from './util'

/**
 * Viz types are not restricted to the built-in ones: hosts register their own plugins
 * (`registerVizType`), so any identifier-like name is accepted.
 */
const VIZ_TYPE_PATTERN = /^[a-z][a-z0-9_]{0,63}$/

function validateChart(
  ctx: MockContext,
  body: Partial<ChartCreate>,
  partial: boolean,
  existing?: Chart,
): void {
  const errors: Record<string, string[]> = {}
  const req = (field: keyof ChartCreate) => !partial || body[field] !== undefined
  if (req('slice_name')) {
    if (
      typeof body.slice_name !== 'string' ||
      body.slice_name.trim().length < 1 ||
      body.slice_name.length > 250
    ) {
      errors.slice_name = ['Length must be between 1 and 250.']
    }
  }
  if (
    req('viz_type') &&
    (typeof body.viz_type !== 'string' || !VIZ_TYPE_PATTERN.test(body.viz_type))
  )
    errors.viz_type = ['Must match ^[a-z][a-z0-9_]{0,63}$.']
  if (req('datasource_id') && !ctx.db.datasets.has(Number(body.datasource_id))) {
    errors.datasource_id = ['Dataset does not exist.']
  }
  if (req('datasource_type') && body.datasource_type !== 'table')
    errors.datasource_type = ['Must be "table".']
  if (
    req('params') &&
    (typeof body.params !== 'object' || body.params === null || Array.isArray(body.params))
  ) {
    errors.params = ['Must be an object.']
  }
  const qc: unknown = body.query_context
  if (qc !== undefined && qc !== null) {
    if (typeof qc !== 'object' || Array.isArray(qc)) {
      errors.query_context = ['Must be an object.']
    } else {
      // the saved data endpoint runs the context: it must query the chart's own dataset
      const ctxDataset = (qc as { datasource?: { id?: unknown } }).datasource?.id
      const datasetId = body.datasource_id ?? existing?.datasource_id
      if (ctxDataset !== undefined && datasetId !== undefined && ctxDataset !== datasetId)
        errors.query_context = ['datasource.id must equal datasource_id.']
    }
  }
  if (body.dashboards !== undefined) {
    if (
      !Array.isArray(body.dashboards) ||
      body.dashboards.some((id) => !ctx.db.dashboards.has(id))
    ) {
      errors.dashboards = ['Dashboard does not exist.']
    }
  }
  if (
    body.description !== undefined &&
    body.description !== null &&
    typeof body.description !== 'string'
  ) {
    errors.description = ['Must be a string.']
  }
  if (Object.keys(errors).length > 0) throw badRequest(errors)
}

/** Adds the chart to the given dashboards (additive, appended at the bottom). */
function linkDashboards(ctx: MockContext, chart: Chart, dashboardIds: Id[] | undefined): void {
  for (const id of dashboardIds ?? []) {
    const d = ctx.db.dashboards.get(id)
    if (d && !chartDashboardIds(ctx.db, chart.id).includes(id)) {
      appendChartItem(d, chart)
      d.changed_on = ctx.now().toISOString()
      d.version += 1
    }
  }
}

export const chartHandlers = (ctx: MockContext) => [
  http.get(
    url(ctx, '/chart/'),
    guarded(ctx, ({ request }) => {
      const q = parseListQuery(request.url)
      const list = applyListQuery<Chart>(
        [...ctx.db.charts.values()],
        q,
        {
          slice_name: (c) => c.slice_name,
          viz_type: (c) => c.viz_type,
          datasource_id: (c) => c.datasource_id,
          id: (c) => c.id,
        },
        {
          slice_name: (c) => c.slice_name,
          viz_type: (c) => c.viz_type,
          datasource_id: (c) => c.datasource_id,
          changed_on: (c) => c.changed_on,
          id: (c) => c.id,
        },
        { column: 'changed_on', direction: 'desc' },
      )
      return HttpResponse.json({
        ...list,
        result: list.result.map((c) => serializeChart(ctx.db, c)),
      })
    }),
  ),

  http.get(
    url(ctx, '/chart/:id'),
    guarded(ctx, ({ params }) => {
      const id = parseId(params.id, 'Chart')
      const chart = ctx.db.charts.get(id)
      if (!chart) throw notFound('Chart')
      return HttpResponse.json({ id, result: serializeChart(ctx.db, chart) })
    }),
  ),

  http.get(
    url(ctx, '/chart/:id/data'),
    guarded(ctx, ({ params, request }) => {
      const id = parseId(params.id, 'Chart')
      const chart = ctx.db.charts.get(id)
      if (!chart) throw notFound('Chart')
      if (!chart.query_context) throw badRequest('Chart has no saved query context')
      const format = new URL(request.url).searchParams.get('format') ?? 'json'
      if (format !== 'json' && format !== 'csv')
        throw badRequest({ format: ['Must be "json" or "csv"'] })
      return runQueryContext(
        ctx,
        {
          ...chart.query_context,
          // always the chart's own dataset, whatever the stored context says
          datasource: { id: chart.datasource_id, type: 'table' },
          result_format: format,
          result_type: chart.query_context.result_type ?? 'full',
        },
        chart.slice_name,
      )
    }),
  ),

  http.post(
    url(ctx, '/chart/'),
    guarded(ctx, async ({ request }) => {
      const body = await readJson<ChartCreate>(request)
      validateChart(ctx, body, false)
      const id = ctx.db.nextId('charts')
      const chart: Chart = {
        id,
        slice_name: body.slice_name.trim(),
        description: body.description ?? null,
        viz_type: body.viz_type,
        datasource_id: body.datasource_id,
        datasource_type: 'table',
        params: { ...body.params, viz_type: body.viz_type },
        query_context: body.query_context ?? null,
        cache_timeout: null,
        changed_on: ctx.now().toISOString(),
        version: 1,
        dashboards: [],
      }
      ctx.db.charts.set(id, chart)
      linkDashboards(ctx, chart, body.dashboards)
      ctx.db.commit()
      return HttpResponse.json({ id, result: serializeChart(ctx.db, chart) }, { status: 201 })
    }),
  ),

  http.put(
    url(ctx, '/chart/:id'),
    guarded(ctx, async ({ params, request }) => {
      const id = parseId(params.id, 'Chart')
      const existing = ctx.db.charts.get(id)
      if (!existing) throw notFound('Chart')
      const body = await readJson<Partial<ChartCreate>>(request)
      checkVersion(body.version, existing.version, 'Chart')
      validateChart(ctx, body, true, existing)
      const vizType = body.viz_type ?? existing.viz_type
      const chart: Chart = {
        ...existing,
        ...(body.slice_name !== undefined && { slice_name: body.slice_name.trim() }),
        ...(body.description !== undefined && { description: body.description }),
        ...(body.datasource_id !== undefined && { datasource_id: body.datasource_id }),
        ...(body.query_context !== undefined && { query_context: body.query_context }),
        viz_type: vizType,
        params: { ...(body.params ?? existing.params), viz_type: vizType },
        changed_on: ctx.now().toISOString(),
        version: existing.version + 1,
      }
      ctx.db.charts.set(id, chart)
      linkDashboards(ctx, chart, body.dashboards)
      ctx.db.commit()
      return HttpResponse.json({ id, result: serializeChart(ctx.db, chart) })
    }),
  ),

  http.delete(
    url(ctx, '/chart/:id'),
    guarded(ctx, ({ params }) => {
      const id = parseId(params.id, 'Chart')
      if (!ctx.db.charts.has(id)) throw notFound('Chart')
      ctx.db.charts.delete(id)
      for (const d of ctx.db.dashboards.values()) {
        if (removeChartFromDashboard(d, id)) {
          d.changed_on = ctx.now().toISOString()
          d.version += 1
        }
      }
      ctx.db.commit()
      return HttpResponse.json({ message: 'OK' })
    }),
  ),
]
