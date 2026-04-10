/**
 * Sentinel Debug Proxy - Production Grade
 * Listens on http://localhost:42969 (or custom port)
 * Forwards everything to target URL (configurable)
 *
 * Configuration (in order of priority):
 *   1. config.json file in same directory
 *   2. Environment variables: PROXY_PORT, TARGET_URL
 *   3. Hardcoded defaults below
 */

const http = require("http");
const https = require("https");
const fs = require("fs");
const path = require("path");
const { URL } = require("url");

// ─── Load configuration ─────────────────────────────────────────────────────
let config = {
  port: 42969,
  target: "https://sentinelsonixaep.dpdns.org",
};

const configPath = path.join(__dirname, "config.json");
if (fs.existsSync(configPath)) {
  try {
    const fileConfig = JSON.parse(fs.readFileSync(configPath, "utf8"));
    if (fileConfig.port) config.port = fileConfig.port;
    if (fileConfig.target) config.target = fileConfig.target;
    console.log(`📄 Loaded config from ${configPath}`);
  } catch (err) {
    console.warn(`⚠ Could not parse config.json: ${err.message}`);
  }
}

if (process.env.PROXY_PORT) config.port = parseInt(process.env.PROXY_PORT, 10);
if (process.env.TARGET_URL) config.target = process.env.TARGET_URL;

const PROXY_PORT = config.port;
const TARGET_URL_STR = config.target;

// Validate target URL
let TARGET_URL;
try {
  TARGET_URL = new URL(TARGET_URL_STR);
  if (!["http:", "https:"].includes(TARGET_URL.protocol)) {
    throw new Error("Target URL must use http:// or https://");
  }
} catch (err) {
  console.error(`❌ Invalid target URL "${TARGET_URL_STR}": ${err.message}`);
  process.exit(1);
}

// ─── Colours (only used if console is interactive) ─────────────────────────
const C = {
  reset: "\x1b[0m",
  dim: "\x1b[2m",
  cyan: "\x1b[36m",
  green: "\x1b[32m",
  yellow: "\x1b[33m",
  red: "\x1b[31m",
  magenta: "\x1b[35m",
  blue: "\x1b[34m",
  bold: "\x1b[1m",
};

let reqCounter = 0;

function ts() {
  return new Date().toISOString().slice(11, 23);
}

function log(color, tag, ...args) {
  console.log(`${C.dim}[${ts()}]${C.reset} ${color}${tag}${C.reset}`, ...args);
}

function printHeaders(label, headers, color) {
  log(color, label);
  for (const [k, v] of Object.entries(headers)) {
    console.log(`   ${C.dim}${k}:${C.reset} ${v}`);
  }
}

// Helper to choose http or https module
function getRequestModule(url) {
  return url.protocol === "https:" ? https : http;
}

// ─── Main proxy handler ──────────────────────────────────────────────────────
const server = http.createServer((clientReq, clientRes) => {
  const id = ++reqCounter;
  const method = clientReq.method;
  const url = clientReq.url;
  const isSSE = clientReq.headers["accept"] === "text/event-stream";
  const isOptions = method === "OPTIONS";

  console.log();
  log(
    C.bold + C.cyan,
    `[#${id}] ▶ ${method} ${url}`,
    isSSE ? C.magenta + "[SSE]" + C.reset : "",
    isOptions ? C.yellow + "[PREFLIGHT]" + C.reset : ""
  );
  printHeaders("  → Request Headers:", clientReq.headers, C.blue);

  // Build target URL
  const targetUrl = new URL(TARGET_URL.origin + url);

  // Forward headers
  const forwardHeaders = {
    ...clientReq.headers,
    host: targetUrl.host,
  };

  if (!forwardHeaders["authorization"] && !isOptions) {
    log(C.red, `  ⚠  [#${id}] NO Authorization header in request!`);
  } else if (forwardHeaders["authorization"]) {
    log(C.green, `  ✓  [#${id}] Authorization: ${forwardHeaders["authorization"].slice(0, 30)}…`);
  }

  const options = {
    hostname: targetUrl.hostname,
    port: targetUrl.port || (targetUrl.protocol === "https:" ? 443 : 80),
    path: targetUrl.pathname + targetUrl.search,
    method,
    headers: forwardHeaders,
    // Recommended: set a timeout for the request
    timeout: 30000,
  };

  const reqModule = getRequestModule(targetUrl);
  const proxyReq = reqModule.request(options, (proxyRes) => {
    const status = proxyRes.statusCode;
    const statusColor = status < 300 ? C.green : status < 400 ? C.yellow : C.red;

    log(statusColor, `  ← [#${id}] Response: HTTP ${status}`);
    printHeaders("  ← Response Headers:", proxyRes.headers, C.dim);

    const responseHeaders = { ...proxyRes.headers };
    // Remove headers that might cause conflicts
    delete responseHeaders["transfer-encoding"];
    delete responseHeaders["content-length"]; // Let Node chunk if needed

    responseHeaders["access-control-allow-origin"] = "*";
    responseHeaders["access-control-allow-headers"] =
      "Authorization, Content-Type";
    responseHeaders["access-control-allow-methods"] =
      "GET, POST, PUT, PATCH, DELETE, OPTIONS";

    clientRes.writeHead(status, responseHeaders);

    if (isSSE) {
      log(C.magenta, `  ⟳  [#${id}] SSE stream open — piping events…`);
      
      const dataHandler = (chunk) => {
        const text = chunk.toString();
        log(C.magenta, `  ⟳  [#${id}] SSE chunk:`, text.trim().slice(0, 120));
        clientRes.write(chunk);
      };
      
      proxyRes.on("data", dataHandler);
      
      proxyRes.on("end", () => {
        log(C.magenta, `  ✗  [#${id}] SSE stream closed by server`);
        clientRes.end();
        proxyRes.off("data", dataHandler);
      });
      
      clientReq.on("close", () => {
        log(C.dim, `  ✗  [#${id}] SSE client disconnected`);
        if (!proxyReq.destroyed) proxyReq.destroy();
      });
    } else {
      let body = "";
      proxyRes.on("data", (chunk) => {
        body += chunk.toString();
        clientRes.write(chunk);
      });
      proxyRes.on("end", () => {
        clientRes.end();
        try {
          const parsed = JSON.parse(body);
          log(C.green, `  ← [#${id}] Body:`, JSON.stringify(parsed, null, 2));
        } catch {
          if (body.length > 0) {
            log(C.dim, `  ← [#${id}] Body (raw):`, body.slice(0, 300));
          }
        }
        if (status === 401 || status === 403) {
          log(
            C.red,
            `  ✗  [#${id}] AUTH FAILURE (${status}) — ` +
              `token sent: ${!!forwardHeaders["authorization"]}`
          );
        }
      });
    }
  });

  proxyReq.on("timeout", () => {
    log(C.red, `  ✗  [#${id}] Proxy request timeout (30s)`);
    proxyReq.destroy();
    if (!clientRes.headersSent) {
      clientRes.writeHead(504, { "Content-Type": "application/json" });
      clientRes.end(JSON.stringify({ error: "Gateway Timeout", detail: "Upstream server did not respond" }));
    }
  });

  proxyReq.on("error", (err) => {
    log(C.red, `  ✗  [#${id}] Proxy request error:`, err.message);
    if (!clientRes.headersSent) {
      clientRes.writeHead(502, { "Content-Type": "application/json" });
      clientRes.end(
        JSON.stringify({ error: "Proxy error", detail: err.message })
      );
    } else {
      clientRes.end();
    }
  });

  clientReq.pipe(proxyReq);

  clientReq.on("error", (err) => {
    log(C.red, `  ✗  [#${id}] Client request error:`, err.message);
    if (!proxyReq.destroyed) proxyReq.destroy();
  });
});

server.on("error", (err) => {
  console.error(`${C.red}Failed to start proxy: ${err.message}${C.reset}`);
  process.exit(1);
});

server.listen(PROXY_PORT, "127.0.0.1", () => {
  console.log();
  console.log(
    `${C.bold}${C.green}╔══════════════════════════════════════════════╗${C.reset}`
  );
  console.log(
    `${C.bold}${C.green}║       Sentinel Debug Proxy  RUNNING          ║${C.reset}`
  );
  console.log(
    `${C.bold}${C.green}╚══════════════════════════════════════════════╝${C.reset}`
  );
  console.log();
  console.log(`  ${C.cyan}Local  :${C.reset}  http://localhost:${PROXY_PORT}`);
  console.log(`  ${C.cyan}Target :${C.reset}  ${TARGET_URL_STR}`);
  console.log();
  console.log(
    `  ${C.yellow}Set plugin URL to:${C.reset}  http://localhost:${PROXY_PORT}`
  );
  console.log(
    `  ${C.dim}(Keep your sentinelToken the same in plugin settings)${C.reset}`
  );
  console.log();
  console.log(`  ${C.dim}Waiting for requests…${C.reset}`);
  console.log();
});