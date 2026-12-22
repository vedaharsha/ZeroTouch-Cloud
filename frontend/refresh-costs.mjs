import { execFileSync } from 'node:child_process'
import { writeFileSync, renameSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'

function aws(region, ...args) {
  return JSON.parse(execFileSync('aws', [
    ...args,
    '--profile', 'zerotouch',
    '--region', region,
    '--output', 'json',
    '--no-cli-pager'
  ], { encoding: 'utf8', timeout: 45000 }))
}

const region = 'ap-southeast-2'

const account = aws(region, 'sts', 'get-caller-identity').Account

if (account !== '950219439886') {
  throw Error('Unexpected AWS account')
}

const budget = aws(
  'us-east-1',
  'budgets',
  'describe-budget',
  '--account-id', account,
  '--budget-name', 'ZeroTouch-Account-Monthly-Budget'
).Budget

const limit = Number(budget.BudgetLimit.Amount)
const spent = Number(budget.CalculatedSpend?.ActualSpend?.Amount)

if (!(limit > 0) || !Number.isFinite(spent) ||
    budget.BudgetLimit.Unit !== 'USD' ||
    budget.TimeUnit !== 'MONTHLY') {
  throw Error('Invalid budget data')
}

const end = Math.floor(Date.now() / 300000) * 300000

function stats(metric, ...statistics) {
  return aws(
    region,
    'cloudwatch',
    'get-metric-statistics',
    '--namespace', 'AWS/EC2',
    '--dimensions', 'Name=InstanceId,Value=i-0f012701759b57673',
    '--metric-name', metric,
    '--start-time', new Date(end - 86400000).toISOString(),
    '--end-time', new Date(end).toISOString(),
    '--period', '300',
    '--statistics', ...statistics
  ).Datapoints
}

const cpu = stats('CPUUtilization', 'Average', 'Maximum')

if (!cpu.length) throw Error('No CPU samples available')

function traffic(metric) {
  const rows = stats(metric, 'Sum')

  return rows.length
    ? (rows.reduce((n, r) => n + r.Sum, 0) / 1048576).toFixed(2) + ' MiB'
    : 'Unavailable'
}

const rules = JSON.parse(aws(
  region,
  'ecr',
  'get-lifecycle-policy',
  '--repository-name', 'zerotouch-cloud-demo'
).lifecyclePolicyText).rules

const selection = rules
  .filter(r => r.action.type === 'expire')
  .map(r => r.selection)

const keep = selection.find(s =>
  s.tagStatus === 'tagged' &&
  s.countType === 'imageCountMoreThan' &&
  s.tagPatternList?.join() === '*-*-*'
)

const age = selection.find(s =>
  s.tagStatus === 'untagged' &&
  s.countType === 'sinceImagePushed' &&
  s.countUnit === 'days'
)

const data = {
  at: new Date().toISOString(),
  spent,
  limit,
  beforeCredits: budget.CostTypes?.IncludeCredit === false,
  samples: cpu.length,
  avg: (cpu.reduce((n,r) => n+r.Average,0)/cpu.length).toFixed(2),
  peak: Math.max(...cpu.map(r => r.Maximum)).toFixed(2),
  incoming: traffic('NetworkIn'),
  outgoing: traffic('NetworkOut'),
  keep: keep?.countNumber,
  days: age?.countNumber
}

const file = join(homedir(), '.zerotouch-cost.json')

writeFileSync(file + '.tmp', JSON.stringify(data), { mode: 0o600 })
renameSync(file + '.tmp', file)

console.log(data)
console.log('COST DATA COLLECTION SUCCESSFUL')
