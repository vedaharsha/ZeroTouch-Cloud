import * as ZTCostReact from 'react'
import React, { useState, useEffect } from "react"
import { createRoot } from "react-dom/client"

import {
  LayoutDashboard, Server, Rocket, GitBranch,
  ShieldCheck, Container, Activity, DollarSign,
  FileText, Bell, History, Layers, Settings,
  Network, Cloud, Moon, Sun, RefreshCw,
  ExternalLink, Cpu, MemoryStick, Clock,
  CheckCircle2, XCircle, Search, Menu,
  ChartNoAxesCombined, Database, Box,
  Globe, Lock, ArrowUpRight, Zap
} from "lucide-react"

import {
  AreaChart, Area, XAxis, YAxis,
  CartesianGrid, Tooltip, ResponsiveContainer,
  PieChart, Pie, Cell
} from "recharts"

import "./style.css"

const github =
  "https://github.com/vedaharsha/ZeroTouch-Cloud"

const actions = github + "/actions"

const workflow =
  actions + "/workflows/ci.yml"

const aws =
  "https://ap-southeast-2.console.aws.amazon.com"

const navigation = [
  ["Overview", LayoutDashboard],
  ["Infrastructure", Server],
  ["Deployment Center", Rocket],
  ["CI/CD Pipelines", GitBranch],
  ["Security Center", ShieldCheck],
  ["Containers", Container],
  ["Monitoring", Activity],
  ["Cost Management", DollarSign],
  ["Logs Explorer", FileText],
  ["Alert Center", Bell],
  ["Rollback Center", History],
  ["Environments", Layers],
  ["Architecture", Network],
  ["Analytics", ChartNoAxesCombined],
  ["Settings", Settings]
]

const metrics = {
  Traffic: ["API Traffic", "req/s", "#6366f1"],
  CPU: ["CPU Usage", "%", "#10b981"],
  Memory: ["Memory Usage", "MiB", "#f59e0b"],
  Latency: ["P95 Response Time", "ms", "#ec4899"]
}

function formatUptime(seconds) {

  if (!Number.isFinite(seconds)) return "—"

  const days = Math.floor(seconds / 86400)
  const hours = Math.floor(seconds % 86400 / 3600)
  const minutes = Math.floor(seconds % 3600 / 60)

  return `${days}d ${hours}h ${minutes}m`
}

function Card({ title, value, icon: Icon, color, note }) {

  return (
    <div className="card">

      <div className="cardTop">
        <span>{title}</span>

        <div
          className="iconBox"
          style={{
            color: color,
            background: color + "18"
          }}
        >
          <Icon size={21} />
        </div>
      </div>

      <h2>{value}</h2>

      <small>{note}</small>

    </div>
  )
}

function LinkButton({ href, children }) {

  return (
    <a
      className="linkButton"
      href={href}
      target="_blank"
      rel="noreferrer"
    >
      {children}
      <ExternalLink size={15} />
    </a>
  )
}

function App() {

  const [page, setPage] = useState("Overview")

  const [dark, setDark] = useState(
    localStorage.getItem("zt-theme") === "dark"
  )

  const [collapsed, setCollapsed] = useState(false)

  const [data, setData] = useState(null)

  const [runs, setRuns] = useState(null)

  const [metric, setMetric] = useState("Traffic")

  const [period, setPeriod] = useState(15)

  const [search, setSearch] = useState("")

  const [updated, setUpdated] = useState(null)

  const [refresh, setRefresh] = useState(0)

  useEffect(() => {

    localStorage.setItem(
      "zt-theme",
      dark ? "dark" : "light"
    )

  }, [dark])

  useEffect(() => {

    let active = true

    async function load() {

      try {

        const response = await fetch(
          `/monitor?m=${period}`
        )

        if (!response.ok) throw new Error()

        const result = await response.json()

        if (active) {
          setData(result)
          setUpdated(new Date())
        }

      } catch {

        if (active) {
          setData(null)
          setUpdated(null)
        }

      }
    }

    load()

    const timer = setInterval(load, 15000)

    return () => {
      active = false
      clearInterval(timer)
    }

  }, [period, refresh])

  useEffect(() => {

    let active = true

    async function loadRuns() {

      try {

        const response = await fetch("/runs")

        if (!response.ok) throw new Error()

        const result = await response.json()

        if (active) setRuns(result)

      } catch {

        if (active) setRuns(null)
      }
    }

    loadRuns()

    const timer = setInterval(loadRuns, 90000)

    return () => {
      active = false
      clearInterval(timer)
    }

  }, [refresh])

  const latest = key => {

    const point = data?.metrics?.[key]?.at(-1)

    if (!point) return null

    if (data.end - point[0] > data.step) {
      return null
    }

    return point[1]
  }

  const up = latest("UP") === 1

  const healthy = data?.health?.status === "Healthy"

  const infra = data?.infra || []

  const alerts = data?.alerts || []

  const activeAlerts =
    alerts.filter(a => a[1] === "firing").length

  const success =
    runs?.filter(r => r[3] === "success").length || 0

  const failed =
    runs?.filter(r => r[3] === "failure").length || 0

  const total = success + failed

  const rate = total
    ? ((success / total) * 100).toFixed(1) + "%"
    : "—"

  const showMetric = key => {

    const value = latest(key)

    return up && Number.isFinite(value)
      ? value.toFixed(key === "Traffic" ? 3 : 2)
        + " " + metrics[key][1]
      : "—"
  }

  const chartData = (data?.metrics?.[metric] || [])
    .map(([time, value]) => ({
      time: new Date(time * 1000).toLocaleTimeString(
        "en-IN",
        {
          hour: "2-digit",
          minute: "2-digit"
        }
      ),
      value: Number.isFinite(value)
        ? Number(value.toFixed(4))
        : null
    }))

  const pieData = [
    { name: "Successful", value: success },
    { name: "Failed", value: failed }
  ]

  const links = {
    "Security Center": [
      [
        "GitHub Security",
        "Review repository security findings",
        github + "/security"
      ],
      [
        "Trivy Scanning",
        "Open workflow logs to review HIGH and CRITICAL findings",
        actions
      ],
      [
        "IAM Management",
        "Review cloud roles and access permissions",
        "https://console.aws.amazon.com/iam/"
      ]
    ],

    "Containers": [
      [
        "Amazon ECR",
        "View application image versions and repositories",
        aws + "/ecr/repositories?region=ap-southeast-2"
      ],
      [
        "EC2 Server",
        "View the Docker application host",
        aws + "/ec2/home?region=ap-southeast-2#Instances:"
      ]
    ],

    "Cost Management": [
      [
        "AWS Billing",
        "Review actual account expenditure and credits",
        "https://console.aws.amazon.com/billing/home"
      ],
      [
        "AWS Budgets",
        "Review spending limits and budget alerts",
        "https://console.aws.amazon.com/billing/home#/budgets"
      ],
      [
        "Cost Explorer",
        "Analyze AWS service expenditure",
        "https://console.aws.amazon.com/costmanagement/home#/cost-explorer"
      ]
    ],

    "Logs Explorer": [
      [
        "Pipeline Logs",
        "Review build, testing and deployment execution logs",
        actions
      ],
      [
        "Systems Manager",
        "Review remote command execution history",
        aws + "/systems-manager/run-command?region=ap-southeast-2"
      ],
      [
        "CloudWatch Logs",
        "Open AWS log groups. Application forwarding is pending.",
        aws + "/cloudwatch/home?region=ap-southeast-2#logsV2:log-groups"
      ]
    ]
  }

  function pipelineTable(limit = 10) {

    return (
      <section className="panel">

        <div className="panelHead">
          <h3>Pipeline Execution History</h3>
          <LinkButton href={actions}>
            GitHub Actions
          </LinkButton>
        </div>

        {runs?.length ? (

          <div className="tableWrap">

            <table>
              <thead>
                <tr>
                  <th>RUN</th>
                  <th>WORKFLOW</th>
                  <th>STATUS</th>
                  <th>DETAILS</th>
                </tr>
              </thead>

              <tbody>

                {runs.slice(0, limit).map(
                  ([id, number, title, status]) => (

                    <tr key={id}>

                      <td>#{number}</td>

                      <td>{title}</td>

                      <td>
                        <span className={"badge " + status}>
                          {status}
                        </span>
                      </td>

                      <td>
                        <a
                          href={`${actions}/runs/${id}`}
                          target="_blank"
                          rel="noreferrer"
                        >
                          <ArrowUpRight size={19} />
                        </a>
                      </td>

                    </tr>
                  )
                )}

              </tbody>
            </table>

          </div>

        ) : (
          <p>Pipeline history unavailable.</p>
        )}

      </section>
    )
  }

  function performanceChart() {

    return (
      <section className="panel">

        <div className="panelHead">

          <h3>Application Performance</h3>

          <select
            value={period}
            onChange={e => setPeriod(Number(e.target.value))}
          >
            <option value={15}>Last 15 minutes</option>
            <option value={60}>Last 1 hour</option>
            <option value={360}>Last 6 hours</option>
          </select>

        </div>

        <div className="tabs">

          {Object.keys(metrics).map(key => (

            <button
              key={key}
              className={metric === key ? "selected" : ""}
              onClick={() => setMetric(key)}
            >
              {key}
            </button>

          ))}

        </div>

        <h2 className="chartValue">
          {showMetric(metric)}
        </h2>

        <small>{metrics[metric][0]}</small>

        {chartData.some(point =>
          Number.isFinite(point.value)
        ) ? (

          <ResponsiveContainer width="100%" height={280}>

            <AreaChart
              data={chartData}
              margin={{
                top: 25,
                right: 15,
                bottom: 5,
                left: 0
              }}
            >

              <defs>
                <linearGradient
                  id="chartFill"
                  x1="0"
                  y1="0"
                  x2="0"
                  y2="1"
                >

                  <stop
                    offset="0%"
                    stopColor={metrics[metric][2]}
                    stopOpacity={0.35}
                  />

                  <stop
                    offset="100%"
                    stopColor={metrics[metric][2]}
                    stopOpacity={0.01}
                  />

                </linearGradient>
              </defs>

              <CartesianGrid
                strokeDasharray="4 4"
                stroke="var(--border)"
                vertical={false}
              />

              <XAxis
                dataKey="time"
                stroke="var(--muted)"
                fontSize={11}
                minTickGap={45}
              />

              <YAxis
                stroke="var(--muted)"
                fontSize={11}
                width={52}
              />

              <Tooltip
                contentStyle={{
                  background: "var(--panel)",
                  border: "1px solid var(--border)",
                  borderRadius: "12px",
                  color: "var(--text)"
                }}
              />

              <Area
                type="monotone"
                dataKey="value"
                name={metrics[metric][0]}
                stroke={metrics[metric][2]}
                strokeWidth={3}
                fill="url(#chartFill)"
                isAnimationActive={false}
              />

            </AreaChart>

          </ResponsiveContainer>

        ) : (
          <p className="empty">
            Waiting for Prometheus samples
          </p>
        )}

      </section>
    )
  }

  function analytics() {

    return (
      <section className="panel">

        <h3>Workflow Success Rate</h3>

        {total > 0 ? (

          <>

            <div className="donut">

              <ResponsiveContainer width="100%" height={210}>

                <PieChart>

                  <Pie
                    data={pieData}
                    dataKey="value"
                    innerRadius={65}
                    outerRadius={88}
                    paddingAngle={3}
                  >
                    <Cell fill="#10b981" />
                    <Cell fill="#ef4444" />
                  </Pie>

                  <Tooltip />

                </PieChart>

              </ResponsiveContainer>

              <strong>{rate}</strong>

            </div>

            <div className="statRow">
              <span>Successful</span>
              <b className="green">{success}</b>
            </div>

            <div className="statRow">
              <span>Failed</span>
              <b className="red">{failed}</b>
            </div>

            <small>
              Latest 10 runs · success and failure outcomes only
            </small>

          </>

        ) : (
          <p>Waiting for workflow results</p>
        )}

      </section>
    )
  }

  function serviceHealth() {

    const services = [
      ["AWS Backend", healthy],
      ["Prometheus Target", up],
      ["GitHub Pipeline Data", Array.isArray(runs)],
      ["Terraform Inventory", Array.isArray(data?.infra)],
      ["Alert Rules", Array.isArray(data?.alerts)]
    ]

    return (
      <section className="panel">

        <h3>Service Health</h3>

        {services.map(([name, available]) => (

          <div className="statRow" key={name}>

            <span>{name}</span>

            <span
              className={
                available ? "green" : "orange"
              }
            >
              {available ? "Available" : "Unavailable"}
            </span>

          </div>

        ))}

      </section>
    )
  }

  return (

    <div className={
      "app " +
      (dark ? "dark " : "") +
      (collapsed ? "collapsed" : "")
    }>

      <aside>

        <div className="brand">

          <div className="logo">
            <Cloud size={27} />
          </div>

          <div className="brandText">
            <strong>ZeroTouch</strong>
            <small>CLOUD PLATFORM</small>
          </div>

        </div>

        <div className="sideTitle">
          MANAGEMENT CONSOLE
        </div>

        <nav>

          {navigation.map(([name, Icon]) => (

            <button
              key={name}
              title={name}
              className={page === name ? "active" : ""}
              onClick={() => {
                setPage(name)
                setSearch("")
                window.scrollTo(0, 0)
              }}
            >

              <Icon size={19} />

              <span>{name}</span>

              {name === "Alert Center" &&
                activeAlerts > 0 &&
                <b>{activeAlerts}</b>
              }

            </button>

          ))}

        </nav>

        <div className="sideFooter">

          <a
            href="http://127.0.0.1:5174"
            target="_blank"
            rel="noreferrer"
            title="Cloud Management Console"
          >
            <Server size={18} />
            <span>Cloud Management</span>
          </a>

          <a
            href="http://127.0.0.1:13000"
            target="_blank"
            rel="noreferrer"
          >
            <Activity size={18} />
            <span>Grafana</span>
          </a>

          <a
            href="http://127.0.0.1:19090/targets"
            target="_blank"
            rel="noreferrer"
          >
            <Database size={18} />
            <span>Prometheus</span>
          </a>

        </div>

      </aside>

      <main>

        <header>

          <div className="headerGroup">

            <button
              className="iconButton"
              aria-label="Toggle navigation"
              onClick={() => setCollapsed(!collapsed)}
            >
              <Menu size={21} />
            </button>

            <span className="region">
              <Globe size={16} />
              AWS Sydney
            </span>

            <span className="environment">
              Development
            </span>

          </div>

          <div className="headerGroup">

            <button
              className="iconButton"
              aria-label="Refresh dashboard"
              onClick={() => setRefresh(refresh + 1)}
            >
              <RefreshCw size={19} />
            </button>

            <button
              className="iconButton"
              aria-label="Change theme"
              onClick={() => setDark(!dark)}
            >
              {dark ? <Sun size={20} /> : <Moon size={20} />}
            </button>

            <button
              className="iconButton"
              aria-label="Open alerts"
              onClick={() => setPage("Alert Center")}
            >
              <Bell size={20} />
            </button>

            <div className="avatar">VH</div>

          </div>

        </header>

        <div className="content">

          {page === "Overview" && (

            <section className="panel">

              <div className="panelHead">

                <div>

                  <h3>Cloud Operations</h3>

                  <p>
                    Manage EC2 instances, deploy applications
                    and inspect container images.
                  </p>

                </div>

                <a
                  className="primary"
                  href="http://127.0.0.1:5174"
                  target="_blank"
                  rel="noreferrer"
                >
                  <Zap size={18} />
                  Open Cloud Management
                </a>

              </div>

            </section>

          )}

          {page === "Cost Management" && <ZeroTouchCostPanel />}

          <div className="pageHeading">

            <div>
              <h1>
                {page === "Overview"
                  ? "Cloud Overview"
                  : page}
              </h1>

              <p>
                ZeroTouch Cloud / {page}
              </p>
            </div>

            <a
              className="primary"
              href={workflow}
              target="_blank"
              rel="noreferrer"
            >
              <Rocket size={18} />
              Open Deployment Workflow
            </a>

          </div>

          {(!healthy || !up) && (

            <div className="warning">
              {!healthy
                ? "Backend unavailable. Check the AWS SSM tunnel."
                : "Prometheus target unavailable. Check monitoring services."}
            </div>

          )}

          {(page === "Overview" ||
            page === "Monitoring") && (

            <>

              <div className="cards">

                <Card
                  title="API Status"
                  value={healthy ? "Healthy" : "Unavailable"}
                  icon={healthy ? CheckCircle2 : XCircle}
                  color={healthy ? "#10b981" : "#ef4444"}
                  note={"Version " + (data?.info?.version || "—")}
                />

                <Card
                  title="Application Uptime"
                  value={formatUptime(
                    data?.health?.uptime_seconds
                  )}
                  icon={Clock}
                  color="#6366f1"
                  note="Current application process"
                />

                <Card
                  title="Process CPU"
                  value={showMetric("CPU")}
                  icon={Cpu}
                  color="#f59e0b"
                  note="Two-minute average"
                />

                <Card
                  title="Process Memory"
                  value={showMetric("Memory")}
                  icon={MemoryStick}
                  color="#ec4899"
                  note="Resident memory"
                />

              </div>

              <div className="dashboardGrid">
                {performanceChart()}
                {analytics()}
              </div>

              <div className="dashboardGrid">

                {pipelineTable(4)}

                {serviceHealth()}

              </div>

            </>

          )}

          {page === "Infrastructure" && (

            <>

              <div className="cards">

                <Card
                  title="Managed Resources"
                  value={data?.infra?.length ?? "—"}
                  icon={Layers}
                  color="#6366f1"
                  note="Terraform state"
                />

                <Card
                  title="EC2 Instances"
                  value={data?.infra
                    ? infra.filter(r =>
                        r[0] === "aws_instance"
                      ).length
                    : "—"}
                  icon={Server}
                  color="#10b981"
                  note="Managed instances"
                />

                <Card
                  title="IAM Resources"
                  value={data?.infra
                    ? infra.filter(r =>
                        r[0].startsWith("aws_iam")
                      ).length
                    : "—"}
                  icon={Lock}
                  color="#f59e0b"
                  note="Identity management"
                />

                <Card
                  title="Cloud Region"
                  value="Sydney"
                  icon={Globe}
                  color="#0891b2"
                  note="ap-southeast-2"
                />

              </div>

              <section className="panel">

                <div className="panelHead">

                  <h3>Terraform Resource Inventory</h3>

                  <a
                    className="primary"
                    href="http://127.0.0.1:5174"
                    target="_blank"
                    rel="noreferrer"
                  >
                    <Server size={18} />
                    Manage AWS Resources
                  </a>

                  <div className="search">

                    <Search size={17} />

                    <input
                      placeholder="Search resources..."
                      value={search}
                      onChange={e => setSearch(e.target.value)}
                    />

                  </div>

                </div>

                <p>Read-only local Terraform state snapshot</p>

                <div className="tableWrap">

                  <table>

                    <thead>
                      <tr>
                        <th>RESOURCE TYPE</th>
                        <th>IDENTIFIER</th>
                        <th>NAME</th>
                      </tr>
                    </thead>

                    <tbody>

                      {infra.filter(row =>
                        row.join(" ").toLowerCase()
                          .includes(search.toLowerCase())
                      ).map(([type, name, label], index) => (

                        <tr key={index}>
                          <td>{type}</td>
                          <td>{name}</td>
                          <td>{label || "—"}</td>
                        </tr>

                      ))}

                    </tbody>

                  </table>

                </div>

              </section>

            </>

          )}

          {page === "Deployment Center" && (

            <>

              <section className="panel">

                <Rocket size={34} color="#6366f1" />

                <h2>Deploy ZeroTouch Cloud</h2>

                <div className="statRow">
                  <span>Cloud Management Console</span>

                  <a
                    className="primary"
                    href="http://127.0.0.1:5174"
                    target="_blank"
                    rel="noreferrer"
                  >
                    <Rocket size={18} />
                    Manage and Deploy
                  </a>
                </div>

                <div className="statRow">
                  <span>Management Authentication</span>
                  <b className="green">Temporary Access Code</b>
                </div>

                <div className="statRow">
                  <span>AWS Management Role</span>
                  <b>ZeroTouchDashboardRole</b>
                </div>

                <div className="statRow">
                  <span>Available Operations</span>
                  <b>Start / Stop / Restart / Deploy</b>
                </div>

                <div className="statRow">
                  Repository
                  <b>vedaharsha/ZeroTouch-Cloud</b>
                </div>

                <div className="statRow">
                  Branch
                  <b>main</b>
                </div>

                <div className="statRow">
                  Deployment Target
                  <b>AWS EC2</b>
                </div>

                <div className="statRow">
                  Authentication
                  <b>GitHub OIDC</b>
                </div>

                <p>
                  Open GitHub Actions and select Run workflow
                  to start an authenticated deployment.
                </p>

                <LinkButton href={workflow}>
                  Launch GitHub Deployment
                </LinkButton>

              </section>

              {pipelineTable()}

            </>

          )}

          {page === "CI/CD Pipelines" && (

            <>
              {analytics()}
              {pipelineTable()}
            </>

          )}

          {links[page] && (

            <div className="linkGrid">

              {links[page].map(([title, description, url]) => (

                <section className="panel linkCard" key={title}>

                  <Box size={30} color="#6366f1" />

                  <h2>{title}</h2>

                  <p>{description}</p>

                  <LinkButton href={url}>
                    Open Console
                  </LinkButton>

                </section>

              ))}

            </div>

          )}

          {page === "Alert Center" && (

            <section className="panel">

              <h3>Prometheus Alert Rules</h3>

              {alerts.length ? alerts.map(
                ([name, state, description]) => (

                  <div className="statRow" key={name}>

                    <div>
                      <b>{name}</b>
                      <p>{description}</p>
                    </div>

                    <span className={"badge " + state}>
                      {state}
                    </span>

                  </div>

                )
              ) : (
                <p>No alert data available.</p>
              )}

              <LinkButton href="http://127.0.0.1:19090/alerts">
                Prometheus Alerts
              </LinkButton>

            </section>
          )}

          {page === "Rollback Center" && (

            <>

              <section className="panel">

                <History size={32} color="#6366f1" />

                <h2>Deployment Recovery</h2>

                <p>
                  The SSM deployment script attempts to restore
                  the previous container when the new release
                  fails its health check.
                </p>

                <p>
                  Live rollback testing and manual rollback
                  controls are pending.
                </p>

              </section>

              {pipelineTable()}

            </>

          )}

          {page === "Environments" && (

            <div className="linkGrid">

              {["Development", "Staging", "Production"]
                .map((name, index) => (

                  <section className="panel" key={name}>

                    <Layers size={32} color="#6366f1" />

                    <h2>{name}</h2>

                    <span className={
                      "badge " +
                      (index === 0 && healthy
                        ? "success"
                        : "pending")
                    }>

                      {index === 0
                        ? healthy
                          ? "Healthy"
                          : "Unavailable"
                        : "Not configured"}

                    </span>

                  </section>

                ))}

            </div>

          )}

          {page === "Architecture" && (

            <section className="panel">

              <h3>Application Delivery Architecture</h3>

              <div className="architecture">

                {[
                  "Developer · VS Code",
                  "GitHub Repository",
                  "GitHub Actions",
                  "Automated Tests",
                  "Docker Image Build",
                  "Trivy Security Gate",
                  "AWS OIDC Authentication",
                  "Amazon ECR",
                  "AWS Systems Manager",
                  "EC2 Docker Application",
                  "Prometheus and Grafana"
                ].map((item, index) => (

                  <React.Fragment key={item}>

                    {index > 0 &&
                      <div className="arrow">↓</div>
                    }

                    <div className="architectureNode">
                      <Zap size={17} />
                      {item}
                    </div>

                  </React.Fragment>

                ))}

              </div>

            </section>

          )}

          {page === "Analytics" && (

            <>

              <div className="cards">

                <Card
                  title="Recent Workflow Runs"
                  value={runs?.length ?? "—"}
                  icon={GitBranch}
                  color="#6366f1"
                  note="Latest ten runs"
                />

                <Card
                  title="Successful Runs"
                  value={runs ? success : "—"}
                  icon={CheckCircle2}
                  color="#10b981"
                  note="Completed successfully"
                />

                <Card
                  title="Failed Runs"
                  value={runs ? failed : "—"}
                  icon={XCircle}
                  color="#ef4444"
                  note="Failure outcomes"
                />

                <Card
                  title="Success Rate"
                  value={rate}
                  icon={ChartNoAxesCombined}
                  color="#0891b2"
                  note="Workflow outcomes"
                />

              </div>

              <div className="dashboardGrid">

                {performanceChart()}

                {analytics()}

              </div>

            </>

          )}

          {page === "Settings" && (

            <section className="panel">

              <h3>Platform Settings</h3>

              <div className="statRow">
                Appearance

                <button
                  className="primary"
                  onClick={() => setDark(!dark)}
                >
                  {dark ? "Light Mode" : "Dark Mode"}
                </button>
              </div>

              <div className="statRow">
                Cloud Provider
                <b>Amazon Web Services</b>
              </div>

              <div className="statRow">
                Region
                <b>ap-southeast-2</b>
              </div>

              <div className="statRow">
                Metrics Refresh
                <b>15 seconds</b>
              </div>

              <div className="statRow">
                Pipeline Refresh
                <b>90 seconds</b>
              </div>

              <div className="statRow">
                Backend Version
                <b>{data?.info?.version || "—"}</b>
              </div>

            </section>

          )}

          <footer>

            <span>ZeroTouch Cloud · LG-4</span>

            <span>
              Last dashboard response:
              {" "}
              {updated?.toLocaleTimeString() || "Unavailable"}
            </span>

          </footer>

        </div>

      </main>

    </div>

  )
}

createRoot(
  document.getElementById("root")
).render(<App />)

function ZeroTouchCostPanel() {
  const [cost, setCost] = ZTCostReact.useState(null)
  const [error, setError] = ZTCostReact.useState(false)

  async function refresh() {
    try {
      const response = await fetch('/api/zerotouch-cost', {
        cache: 'no-store'
      })

      if (!response.ok) throw Error('Unavailable')

      const data = await response.json()

      if (!Number.isFinite(data.spent) || !(data.limit > 0)) {
        throw Error('Invalid cost data')
      }

      setCost(data)
      setError(false)
    } catch {
      setError(true)
    }
  }

  ZTCostReact.useEffect(() => {
    refresh()
  }, [])

  if (error) return (
    <section className="panel">
      <h3>Cost data unavailable</h3>
      <p>Run node refresh-costs.mjs and reload the snapshot.</p>
      <button className="primary" onClick={refresh}>Retry</button>
    </section>
  )

  if (!cost) return (
    <section className="panel">Loading cost data...</section>
  )

  const percent = cost.spent / cost.limit * 100

  const color = percent >= 100
    ? '#ef4444'
    : percent >= 80 ? '#f59e0b' : '#10b981'

  const cards = [
    ['Monthly budget', '$' + cost.limit.toFixed(2)],
    ['Account expenditure', '$' + cost.spent.toFixed(2)],
    ['Budget utilization', percent.toFixed(2) + '%'],
    ['Average EC2 CPU', cost.avg + '%'],
    ['Peak EC2 CPU', cost.peak + '%'],
    ['Network received', cost.incoming],
    ['Network transmitted', cost.outgoing],
    ['Deployment retention', cost.keep == null
      ? 'Unavailable' : cost.keep + ' versions']
  ]

  return (
    <section className="panel" style={{marginBottom:24}}>
      <div className="panelHead">
        <div>
          <h3>AWS Cost Management</h3>
          <p>Account-wide monthly budget · USD</p>
        </div>
        <button className="primary" onClick={refresh}>
          Reload snapshot
        </button>
      </div>

      <div style={{
        display:'grid',
        gridTemplateColumns:'repeat(auto-fit,minmax(210px,1fr))',
        gap:16,
        marginTop:20
      }}>
        {cards.map(([label,value]) => (
          <div key={label} style={{
            padding:20,
            border:'1px solid rgba(128,145,180,.25)',
            borderRadius:14
          }}>
            <div style={{opacity:.75,fontSize:14}}>{label}</div>
            <div style={{
              fontSize:25,
              fontWeight:700,
              marginTop:12,
              color:label === 'Budget utilization' ? color : 'inherit'
            }}>
              {value}
            </div>
          </div>
        ))}
      </div>

      <div style={{marginTop:26}}>
        <h3>Budget utilization</h3>
        <div style={{
          height:12,
          background:'rgba(128,145,180,.2)',
          borderRadius:10,
          overflow:'hidden'
        }}>
          <div style={{
            width:Math.max(0,Math.min(percent,100))+'%',
            height:'100%',
            background:color
          }} />
        </div>

        <p style={{color,fontWeight:600}}>
          {percent > 100
            ? 'Budget exceeded by $' + (cost.spent-cost.limit).toFixed(2)
            : 'Remaining budget $' + (cost.limit-cost.spent).toFixed(2)}
        </p>

        <p>
          {cost.beforeCredits
            ? 'Expenditure excludes AWS credits. Check AWS Billing for estimated charges after credits.'
            : 'Check AWS Billing for estimated charges and credit adjustments.'}
        </p>
      </div>

      <h3 style={{marginTop:26}}>Optimization recommendations</h3>

      <div className="statRow">
        <span>EC2 utilization</span>
        <b>{Number(cost.avg) < 10
          ? 'Low average CPU. Review longer-term usage.'
          : 'Continue monitoring CPU and memory.'}</b>
      </div>

      <div className="statRow">
        <span>Eligible untagged image expiration</span>
        <b>{cost.days == null ? 'Unavailable' : cost.days + ' days'}</b>
      </div>

      <div className="statRow">
        <span>CloudWatch CPU samples</span>
        <b>{cost.samples} / 288</b>
      </div>

      <div className="statRow">
        <span>Budget status</span>
        <b style={{color}}>
          {percent > 100 ? 'Exceeded' : 'Within budget'}
        </b>
      </div>

      <p style={{opacity:.75,marginTop:20}}>
        EC2 metrics cover available samples from the last 24 hours.
        Snapshot collected {new Date(cost.at).toLocaleString()}.
      </p>

      {Date.now()-Date.parse(cost.at) > 86400000 && (
        <p style={{color:'#f59e0b'}}>
          Snapshot is older than 24 hours. Refresh the AWS data.
        </p>
      )}
    </section>
  )
}
