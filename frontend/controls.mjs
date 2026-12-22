import { createServer } from "node:http"
import { execFile } from "node:child_process"
import { promisify } from "node:util"
import { randomBytes } from "node:crypto"

const execute = promisify(execFile)

const PORT = 5174
const HOST = "127.0.0.1"

const REGION = "ap-southeast-2"
const PROFILE = "zerotouch-dashboard"

const INSTANCE = "i-0f012701759b57673"
const REPOSITORY = "zerotouch-cloud-demo"
const GITHUB = "vedaharsha/ZeroTouch-Cloud"
const WORKFLOW = "462853670"

const ACCESS_CODE = randomBytes(16).toString("hex")

const ENABLE_ACTIONS =
  process.env.ZT_ENABLE_ACTIONS === "true"

let busy = false
let lastOperation = 0


// Execute fixed CLI commands

async function command(program, args) {

  const result = await execute(program, args, {

    timeout: 30000,
    windowsHide: true,
    maxBuffer: 4 * 1024 * 1024,

    env: {
      ...process.env,
      AWS_PAGER: "",
      GH_PROMPT_DISABLED: "1",
      GH_NO_UPDATE_NOTIFIER: "1"
    }

  })

  return result.stdout.trim()
}


// AWS CLI Integration

async function aws(args) {

  const output = await command("aws", [

    ...args,

    "--profile", PROFILE,

    "--region", REGION,

    "--output", "json",

    "--no-cli-pager"

  ])

  return output ? JSON.parse(output) : {}
}


// EC2 Live Information

async function getInstance() {

  const result = await aws([

    "ec2",
    "describe-instances",

    "--instance-ids", INSTANCE,

    "--query",

    "Reservations[0].Instances[0].{State:State.Name,Type:InstanceType,Zone:Placement.AvailabilityZone,Id:InstanceId,Launch:LaunchTime}"

  ])

  if (!result || result.Id !== INSTANCE) {
    throw new Error("Instance unavailable")
  }

  return result
}


// Amazon ECR Inventory

async function getImages() {

  const result = await aws([

    "ecr",
    "describe-images",

    "--repository-name",
    REPOSITORY

  ])

  const images = result.imageDetails || []

  return images

    .sort((a, b) =>
      new Date(b.imagePushedAt) -
      new Date(a.imagePushedAt)
    )

    .map(image => ({

      tag: image.imageTags?.join(", ") || "Untagged",

      size: (
        (image.imageSizeInBytes || 0) /
        1048576
      ).toFixed(2),

      pushed: image.imagePushedAt,

      digest: image.imageDigest?.slice(0, 20)

    }))
}


// GitHub Workflow History

async function getRuns() {

  const output = await command("C:/Program Files/GitHub CLI/gh.exe", [

    "run",
    "list",

    "--repo", GITHUB,

    "--workflow", WORKFLOW,

    "--branch", "main",

    "--limit", "10",

    "--json",

    "databaseId,number,displayTitle,status,conclusion,createdAt,url"

  ])

  return JSON.parse(output)
}


// Cloud Status Collection

async function getStatus() {

  const results = await Promise.allSettled([

    getInstance(),
    getImages(),
    getRuns()

  ])

  const names = ["EC2", "ECR", "GitHub"]

  const errors = []

  results.forEach((result, index) => {

    if (result.status === "rejected") {

      errors.push(
        names[index] + " connection failed"
      )

      console.error(
        names[index],
        result.reason?.message
      )

    }

  })

  return {

    instance: results[0].value || null,

    images: results[1].value || null,

    runs: results[2].value || null,

    actionsEnabled: ENABLE_ACTIONS,

    timestamp: new Date().toISOString(),

    errors

  }
}


// Restricted Management Operations

async function performAction(action) {

  if (!ENABLE_ACTIONS) {
    throw new Error("Read-only mode")
  }

  if (busy) {
    throw new Error("Operation already running")
  }

  if (Date.now() - lastOperation < 30000) {
    throw new Error("Wait before another operation")
  }

  const allowed = [
    "start",
    "stop",
    "restart",
    "deploy"
  ]

  if (!allowed.includes(action)) {
    throw new Error("Unsupported action")
  }

  busy = true

  try {

    const instance = await getInstance()

    if (action === "start") {

      if (instance.State !== "stopped") {
        return "Instance must be stopped first."
      }

      await aws([

        "ec2",
        "start-instances",

        "--instance-ids", INSTANCE

      ])

      lastOperation = Date.now()

      return "EC2 start requested."

    }

    if (instance.State !== "running") {
      return "EC2 must be running."
    }

    const runs = await getRuns()

    if (runs.some(run =>
      run.status !== "completed"
    )) {

      return "Wait for the active workflow to finish."

    }

    if (action === "stop") {

      await aws([

        "ec2",
        "stop-instances",

        "--instance-ids", INSTANCE

      ])

      lastOperation = Date.now()

      return "EC2 stop requested."

    }

    if (action === "restart") {

      await aws([

        "ec2",
        "reboot-instances",

        "--instance-ids", INSTANCE

      ])

      lastOperation = Date.now()

      return "EC2 reboot requested."

    }

    if (action === "deploy") {

      await command("C:/Program Files/GitHub CLI/gh.exe", [

        "workflow",
        "run",

        WORKFLOW,

        "--repo", GITHUB,

        "--ref", "main"

      ])

      lastOperation = Date.now()

      return "Deployment requested. Check workflow progress."

    }

  } finally {

    busy = false

  }

}


// Management Dashboard

const html = `<!DOCTYPE html>

<html lang="en">

<head>

<meta charset="UTF-8">

<meta name="viewport"
content="width=device-width, initial-scale=1">

<title>ZeroTouch Cloud Management</title>

<style>

* {
  box-sizing: border-box;
}

body {
  margin: 0;
  background: #0b1120;
  color: #e7edf8;
  font-family: "Segoe UI", sans-serif;
}

header {
  background: #141e31;
  padding: 22px 5%;
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 16px;
  border-bottom: 1px solid #28354a;
  flex-wrap: wrap;
}

main {
  max-width: 1450px;
  margin: auto;
  padding: 30px 5%;
}

h1 {
  font-size: 26px;
  margin: 0;
}

h2 {
  font-size: 19px;
  margin-top: 0;
}

p, small {
  color: #a8b5ce;
}

a {
  color: #a5b4fc;
  text-decoration: none;
}

.cards {
  display: grid;
  grid-template-columns: repeat(4,minmax(0,1fr));
  gap: 18px;
  margin-bottom: 22px;
}

.card, section {
  padding: 24px;
  border-radius: 16px;
  background: #141e31;
  border: 1px solid #28354a;
  min-width: 0;
}

.card strong {
  display: block;
  font-size: 23px;
  margin-top: 15px;
  overflow-wrap: anywhere;
}

section {
  margin-bottom: 22px;
}

.buttons {
  display: flex;
  gap: 12px;
  flex-wrap: wrap;
}

button {
  padding: 13px 20px;
  border: none;
  border-radius: 9px;
  font-weight: 600;
  color: white;
  cursor: pointer;
  background: #6366f1;
}

button:hover {
  filter: brightness(1.12);
}

button:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}

.start {
  background: #059669;
}

.stop {
  background: #dc2626;
}

.restart {
  background: #b45309;
}

input {
  padding: 13px;
  border-radius: 9px;
  border: 1px solid #43516b;
  background: #0b1120;
  color: white;
  min-width: 250px;
  max-width: 100%;
}

.tableWrap {
  overflow-x: auto;
}

table {
  width: 100%;
  border-collapse: collapse;
}

th, td {
  text-align: left;
  padding: 15px 12px;
  border-bottom: 1px solid #293752;
  font-size: 13px;
  overflow-wrap: anywhere;
}

th {
  color: #a5b4fc;
  background: #10192e;
}

#mode {
  color: #fbbf24;
  font-weight: 600;
}

#message {
  color: #93c5fd;
  min-height: 24px;
}

#error {
  color: #fca5a5;
}

#login {
  max-width: 560px;
  margin: 80px auto;
}

.success {
  color: #34d399;
}

.failure {
  color: #f87171;
}

[hidden] {
  display: none !important;
}

@media(max-width:900px) {

  .cards {
    grid-template-columns: repeat(2,minmax(0,1fr));
  }

}

@media(max-width:550px) {

  .cards {
    grid-template-columns: 1fr;
  }

  input {
    min-width: 0;
    width: 100%;
  }

}

</style>

</head>

<body>

<header>

  <h1>ZeroTouch Cloud Management</h1>

  <a href="http://127.0.0.1:5173">
    Back to Dashboard
  </a>

</header>

<main>

  <section id="login">

    <h2>Management Access</h2>

    <p>
      Enter the temporary access code
      displayed in your local VS Code terminal.
    </p>

    <form id="loginForm" class="buttons">

      <input
        type="password"
        id="code"
        autocomplete="off"
        placeholder="Temporary access code"
        required
      >

      <button type="submit">Connect</button>

    </form>

    <p id="loginError"></p>

  </section>

  <div id="dashboard" hidden>

    <h2>Cloud Operations</h2>

    <p>AWS Sydney · Development Environment</p>

    <p id="mode"></p>

    <div class="cards">

      <div class="card">
        <small>EC2 Status</small>
        <strong id="state">—</strong>
      </div>

      <div class="card">
        <small>Instance Type</small>
        <strong id="type">—</strong>
      </div>

      <div class="card">
        <small>Availability Zone</small>
        <strong id="zone">—</strong>
      </div>

      <div class="card">
        <small>ECR Image Records</small>
        <strong id="count">—</strong>
      </div>

    </div>

    <section>

      <h2>Instance and Deployment Controls</h2>

      <div class="buttons">

        <button class="start" data-action="start">
          Start EC2
        </button>

        <button class="stop" data-action="stop">
          Stop EC2
        </button>

        <button class="restart" data-action="restart">
          Restart EC2
        </button>

        <button data-action="deploy">
          Deploy Application
        </button>

        <button id="refresh">Refresh</button>

      </div>

      <p id="message"></p>

      <p id="error"></p>

    </section>

    <section>

      <h2>Amazon ECR Image Inventory</h2>

      <div class="tableWrap">

        <table>

          <thead>

            <tr>
              <th>IMAGE TAG</th>
              <th>SIZE</th>
              <th>PUSHED</th>
              <th>DIGEST</th>
            </tr>

          </thead>

          <tbody id="images"></tbody>

        </table>

      </div>

    </section>

    <section>

      <h2>Deployment Progress and History</h2>

      <div class="tableWrap">

        <table>

          <thead>

            <tr>
              <th>RUN</th>
              <th>WORKFLOW</th>
              <th>STATUS</th>
              <th>DETAILS</th>
            </tr>

          </thead>

          <tbody id="runs"></tbody>

        </table>

      </div>

    </section>

    <p id="updated"></p>

    <button id="logout">Disconnect</button>

  </div>

</main>

<script>

let key = ""
let timer
let loading = false
let operating = false

const element = id => document.getElementById(id)

function text(id, value) {

  element(id).textContent = value ?? "—"

}

async function request(path, method = "GET") {

  const response = await fetch(path, {

    method,

    headers: {
      "X-ZeroTouch-Code": key
    },

    cache: "no-store"

  })

  const result = await response.json()

  if (!response.ok) {

    throw new Error(result.error || "Request failed")

  }

  return result

}

function row(parent, values, url) {

  const tr = document.createElement("tr")

  for (const value of values) {

    const td = document.createElement("td")

    td.textContent = value

    if (value === "success") {
      td.className = "success"
    }

    if (value === "failure") {
      td.className = "failure"
    }

    tr.appendChild(td)

  }

  if (url) {

    const td = document.createElement("td")

    const a = document.createElement("a")

    a.textContent = "View Run"
    a.href = url
    a.target = "_blank"
    a.rel = "noreferrer"

    td.appendChild(a)
    tr.appendChild(td)

  }

  element(parent).appendChild(tr)

}

async function refresh() {

  if (loading) return

  loading = true

  try {

    const data = await request("/status")

    if (!key) return

    element("login").hidden = true
    element("dashboard").hidden = false

    text("state", data.instance?.State)

    text("type", data.instance?.Type)

    text("zone", data.instance?.Zone)

    text("count", data.images?.length)

    text("mode", data.actionsEnabled
      ? "Management controls enabled"
      : "Read-only mode")

    text("error", data.errors.join(" | "))

    element("images").replaceChildren()

    element("runs").replaceChildren()

    for (const image of data.images || []) {

      row("images", [

        image.tag,

        image.size + " MiB",

        new Date(image.pushed).toLocaleString(),

        image.digest

      ])

    }

    for (const run of data.runs || []) {

      row("runs", [

        "#" + run.number,

        run.displayTitle,

        run.conclusion || run.status

      ], run.url)

    }

    for (const button of
      document.querySelectorAll("[data-action]")) {

      const action = button.dataset.action

      const state = data.instance?.State

      const validState = action === "start"
        ? state === "stopped"
        : state === "running"

      button.disabled =
        operating ||
        !data.actionsEnabled ||
        !validState

    }

    text("updated",
      "Last updated: " +
      new Date().toLocaleTimeString()
    )

  } catch (error) {

    text("error", error.message)

    text("loginError", error.message)

    document.querySelectorAll("[data-action]")
      .forEach(button => button.disabled = true)

  } finally {

    loading = false

  }

}

element("loginForm").onsubmit = async event => {

  event.preventDefault()

  key = element("code").value.trim()

  element("code").value = ""

  await refresh()

  if (!element("dashboard").hidden) {

    clearInterval(timer)

    timer = setInterval(refresh, 60000)

  }

}

element("refresh").onclick = refresh

element("logout").onclick = () => {

  key = ""

  clearInterval(timer)

  window.location.reload()

}

for (const button of
  document.querySelectorAll("[data-action]")) {

  button.onclick = async () => {

    if (operating) return

    const action = button.dataset.action

    const messages = {

      start: "Start the EC2 instance? AWS usage may incur charges.",

      stop: "Stop EC2? Your application and monitoring tunnel will disconnect.",

      restart: "Reboot EC2? The application will be temporarily unavailable.",

      deploy: "Deploy the current main branch to AWS EC2?"

    }

    if (!confirm(messages[action])) return

    operating = true

    document.querySelectorAll("[data-action]")
      .forEach(item => item.disabled = true)

    text("message", "Processing request...")

    try {

      const result = await request(
        "/action/" + action,
        "POST"
      )

      text("message", result.message)

    } catch (error) {

      text("message", error.message)

    } finally {

      operating = false

      await refresh()

    }

  }

}

</script>

</body>

</html>`


// Local HTTP Server

const server = createServer(async (req, res) => {

  function send(status, contentType, content) {

    res.writeHead(status, {

      "Content-Type": contentType,

      "Cache-Control": "no-store",

      "X-Content-Type-Options": "nosniff",

      "X-Frame-Options": "DENY",

      "Referrer-Policy": "no-referrer"

    })

    res.end(content)

  }

  function json(status, data) {

    send(
      status,
      "application/json",
      JSON.stringify(data)
    )

  }

  if (req.headers.host !== HOST + ":" + PORT) {

    return json(403, {
      error: "Invalid host"
    })

  }

  if (req.method === "GET" && req.url === "/") {

    return send(
      200,
      "text/html; charset=utf-8",
      html
    )

  }

  if (req.headers["x-zerotouch-code"] !== ACCESS_CODE) {

    return json(401, {
      error: "Invalid management access code"
    })

  }

  try {

    if (req.method === "GET" &&
        req.url === "/status") {

      return json(200, await getStatus())

    }

    if (req.method === "POST") {

      if (req.headers.origin !==
          "http://" + HOST + ":" + PORT) {

        return json(403, {
          error: "Invalid request origin"
        })

      }

      if (!ENABLE_ACTIONS) {

        return json(403, {
          error: "Read-only mode"
        })

      }

      const routes = {

        "/action/start": "start",

        "/action/stop": "stop",

        "/action/restart": "restart",

        "/action/deploy": "deploy"

      }

      const action = routes[req.url]

      if (typeof action !== "string") {

        return json(404, {
          error: "Unknown action"
        })

      }

      const message = await performAction(action)

      return json(200, { message })

    }

    return json(404, {
      error: "Unknown request"
    })

  } catch (error) {

    console.error("Management error:", error.message)

    return json(500, {
      error: "Operation failed. Check the management terminal."
    })

  }

})

server.on("error", error => {

  console.error("Server error:", error.message)

  process.exitCode = 1

})

async function verifyManagementIdentity() {

  const identity = await aws([
    "sts",
    "get-caller-identity"
  ])

  const expectedRole =
    "arn:aws:sts::950219439886:assumed-role/ZeroTouchDashboardRole/"

  if (!identity.Arn?.startsWith(expectedRole)) {

    throw new Error(
      "Restricted AWS dashboard role verification failed."
    )

  }

  const user = await command(
    "C:/Program Files/GitHub CLI/gh.exe",
    ["api", "user", "--jq", ".login"]
  )

  if (user !== "vedaharsha") {

    throw new Error(
      "Expected GitHub account vedaharsha."
    )

  }

  console.log("Restricted AWS role verified.")
  console.log("GitHub account verified.")

}

try {

  await verifyManagementIdentity()

} catch (error) {

  console.error("Management startup blocked:", error.message)

  process.exit(1)

}

server.listen(PORT, HOST, () => {

  console.log("========================================")

  console.log("ZEROTOUCH CLOUD MANAGEMENT")

  console.log("========================================")

  console.log("URL: http://127.0.0.1:5174")

  console.log("Mode:",
    ENABLE_ACTIONS ? "MANAGEMENT" : "READ ONLY"
  )

  console.log("")

  console.log("Temporary access code:")

  console.log(ACCESS_CODE)

  console.log("")

  console.log("Keep this code private.")

  console.log("========================================")

})