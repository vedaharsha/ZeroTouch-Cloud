import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'

const prom = 'http://127.0.0.1:19090/api/v1/'
const api = 'http://127.0.0.1:18000'


// Fetch API Data

async function get(url) {

  try {

    const response = await fetch(url, {
      signal: AbortSignal.timeout(5000),
      redirect: 'error'
    })

    if (response.ok) {
      return await response.json()
    }

    console.error(
      'API request failed:',
      response.status,
      url
    )

  } catch (error) {

    console.error(
      'Connection error:',
      error.message
    )

  }

  return null
}


// Terraform Infrastructure Inventory

export function inventory(state) {

  return state.resources
    .filter(resource => resource.mode === 'managed')
    .flatMap(resource =>
      resource.instances.map(instance => [
        resource.type,
        resource.name,
        instance.attributes?.tags?.Name ||
        instance.attributes?.name ||
        ''
      ])
    )
}


// Read Terraform Resources

async function resources() {

  try {

    const state = await readFile(
      '../infrastructure/terraform/terraform.tfstate',
      'utf8'
    )

    return inventory(JSON.parse(state))

  } catch (error) {

    console.error(
      'Terraform state unavailable:',
      error.message
    )

    return null
  }
}


// GitHub Actions Integration

let cache = null
let expires = 0

async function history() {

  if (Date.now() < expires) {
    return cache
  }

  const path =
    'repos/vedaharsha/ZeroTouch-Cloud/actions/workflows/ci.yml/runs?branch=main&per_page=10'

  let data = await get(
    'https://api.github.com/' + path
  )

  if (!data) {

    try {

      const result = await promisify(execFile)(
        'gh',
        ['api', path],
        { timeout: 6000 }
      )

      data = JSON.parse(result.stdout)

    } catch {

      console.error('GitHub history unavailable')

    }
  }

  cache = data?.workflow_runs?.map(run => [
    run.id,
    run.run_number,
    run.display_title,
    run.conclusion || run.status
  ]) ?? null

  expires = Date.now() + 90000

  return cache
}


// Monitoring Time Range

export function duration(n) {

  return [15, 60, 360].includes(n) ? n : 15

}


// Prometheus Monitoring Integration

async function monitor(n) {

  // Convert milliseconds to Unix seconds

  const now = Math.floor(Date.now() / 1000)

  const step = n === 360 ? 120 : 15

  const end = Math.floor(now / step) * step

  const start = end - (n * 60)

  const job = '{job="zerotouch-ec2"}'


  // Prometheus Queries

  const queries = {

    UP:
      'up' + job,

    CPU:
      '100 * rate(zerotouch_cpu_seconds_total' +
      job + '[2m])',

    Memory:
      'zerotouch_memory_bytes' +
      job + ' / 1048576',

    Traffic:
      'sum(rate(zerotouch_http_requests_total' +
      job + '[2m]))',

    Latency:
      '1000 * histogram_quantile(0.95, sum by(le) ' +
      '(rate(zerotouch_http_duration_seconds_bucket' +
      job + '[5m])))'
  }


  // Retrieve Monitoring Data

  const series = Promise.all(

    Object.entries(queries).map(

      async ([key, query]) => {

        const params = new URLSearchParams({

          query: query,
          start: String(start),
          end: String(end),
          step: String(step)

        })

        const result = await get(
          prom + 'query_range?' + params.toString()
        )

        const values =
          result?.data?.result?.[0]?.values || []

        return [

          key,

          values.map(([timestamp, value]) => [

            Number(timestamp),

            Number.isFinite(Number(value))
              ? Number(value)
              : null

          ])

        ]

      }

    )

  )


  // Collect Cloud Infrastructure Information

  const [

    health,
    info,
    rules,
    infra,
    metrics

  ] = await Promise.all([

    get(api + '/health'),

    get(api + '/'),

    get(prom + 'rules?type=alert'),

    resources(),

    series

  ])


  // Return Dashboard Data

  return {

    health,
    info,
    infra,
    end,
    step,
    n,

    metrics: Object.fromEntries(metrics),

    alerts: rules?.data?.groups?.flatMap(

      group => group.rules.map(rule => [

        rule.name,
        rule.state,
        rule.annotations?.summary

      ])

    ) ?? []

  }

}


// Dashboard HTTP Server

if (process.argv[1]?.endsWith('server.mjs')) {

  createServer(async (req, res) => {

    function send(code, type, body) {

      res.writeHead(code, {

        'Content-Type': type,
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff'

      })

      res.end(body)

    }


    // Restrict Dashboard to Local Access

    if (

      req.method !== 'GET' ||

      req.headers.host !== '127.0.0.1:5173'

    ) {

      return send(

        403,
        'text/plain',
        'Use 127.0.0.1:5173'

      )

    }


    try {

      const url = new URL(

        req.url,
        'http://127.0.0.1:5173'

      )

      const path = url.pathname


      // Monitoring and GitHub APIs

      if (path === '/monitor' || path === '/runs') {

        const data = path === '/runs'

          ? await history()

          : await monitor(
              duration(
                Number(url.searchParams.get('m'))
              )
            )

        return send(

          200,
          'application/json',
          JSON.stringify(data)

        )

      }


            // ZeroTouch cost management snapshot
      if (path === '/api/zerotouch-cost') {
        if (req.method !== 'GET') {
          res.writeHead(405)
          res.end()
          return
        }

        res.setHeader('Content-Type', 'application/json')
        res.setHeader('Cache-Control', 'no-store')

        try {
          const { homedir } = await import('node:os')
          const { join } = await import('node:path')

          const snapshot = JSON.parse(
            await readFile(
              join(homedir(), '.zerotouch-cost.json'),
              'utf8'
            )
          )

          const {
            at, spent, limit, beforeCredits, samples,
            avg, peak, incoming, outgoing, keep, days
          } = snapshot

          res.writeHead(200)
          res.end(JSON.stringify({
            at, spent, limit, beforeCredits, samples,
            avg, peak, incoming, outgoing, keep, days
          }))
        } catch {
          res.writeHead(503)
          res.end(JSON.stringify({
            error: 'Cost snapshot unavailable'
          }))
        }

        return
      }

      // React Dashboard

      if (path === '/') {

        return send(

          200,
          'text/html',
          await readFile('dist/index.html')

        )

      }


      // React Static Assets

      if (/^\/assets\/[\w-]+\.(js|css)$/.test(path)) {

        return send(

          200,

          path.endsWith('.js')
            ? 'text/javascript'
            : 'text/css',

          await readFile('dist' + path)

        )

      }

      send(404, 'text/plain', 'Missing')

    } catch (error) {

      console.error('Server Error:', error.message)

      send(503, 'text/plain', 'Unavailable')

    }

  }).listen(5173, '127.0.0.1', () => {

    console.log('========================================')
    console.log('       ZEROTOUCH CLOUD DASHBOARD')
    console.log('========================================')
    console.log('Frontend   : http://127.0.0.1:5173')
    console.log('AWS Backend: http://127.0.0.1:18000')
    console.log('Prometheus : http://127.0.0.1:19090')
    console.log('Grafana    : http://127.0.0.1:13000')
    console.log('========================================')
    console.log('Dashboard server started successfully')
    console.log('========================================')

  })

}