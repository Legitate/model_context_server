// src/server.js
import express from "express";
import fs from "fs/promises";
import path from "path";
import dotenv from "dotenv";

dotenv.config();

const PORT = process.env.PORT || 8080;
const API_KEY = process.env.API_KEY || "supersecret-test-key";
const SERVER_ID = process.env.SERVER_ID || "my-weather-server";

const app = express();
app.use(express.json());

// ---------------------------------------------------
// Simple file-based employee store (dev only)
// ---------------------------------------------------
// ensure data path is resolved relative to the server file, not process.cwd()
import { fileURLToPath } from "url";
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DATA_DIR = path.join(__dirname, "..", "data"); // project-root/data when server in src/
const EMP_FILE = path.join(DATA_DIR, "employees.json");

// debug log so you can see exactly which file the server reads (remove later if you want)
console.log("EMP_FILE (absolute) ->", EMP_FILE);


async function readEmployees() {
  try {
    const raw = await fs.readFile(EMP_FILE, "utf8");
    return JSON.parse(raw || "[]");
  } catch (e) {
    // If file missing, return empty list
    return [];
  }
}

async function writeEmployees(list) {
  await fs.mkdir(DATA_DIR, { recursive: true });
  await fs.writeFile(EMP_FILE, JSON.stringify(list, null, 2), "utf8");
}

// Generate a simple numeric id
async function nextEmployeeId() {
  const list = await readEmployees();
  const max = list.reduce((m, e) => Math.max(m, Number(e.id || 0)), 0);
  return String(max + 1);
}

// ---------------------------------------------------
// Existing weather tools
// ---------------------------------------------------
const tools = {
  get_forecast: {
    name: "get_forecast",
    title: "Get forecast",
    description: "Return a sample weather forecast for a city",
    parameters: {
      type: "object",
      properties: { city: { type: "string" } },
      required: ["city"]
    },
    handler: async (params) => {
      const city = (params && params.city) || "unknown";
      return {
        status: "ok",
        city,
        forecast: [
          { day: "today", summary: "Partly cloudy", high: 30, low: 22 },
          { day: "tomorrow", summary: "Sunny", high: 31, low: 21 }
        ]
      };
    }
  },
  get_alerts: {
    name: "get_alerts",
    title: "Get alerts",
    description: "Return active alerts for the requested city",
    parameters: {
      type: "object",
      properties: { city: { type: "string" } },
      required: ["city"]
    },
    handler: async (params) => {
      const city = (params && params.city) || "unknown";
      return { status: "ok", city, alerts: [] };
    }
  },

  // ---------------------------------------------------
  // Employee CRUD tools (new)
  // ---------------------------------------------------

  // 1) list employees (optional filter object)
  employee_list: {
    name: "employee_list",
    title: "List employees",
    description: "Return a list of employees. Optional 'filter' object may include keys like 'department' or 'name'.",
    parameters: {
      type: "object",
      properties: {
        filter: {
          type: "object",
          description: "Optional filter object, e.g. {\"department\":\"eng\"}"
        },
        limit: { type: "number" },
        offset: { type: "number" }
      }
    },
    handler: async (params) => {
      const all = await readEmployees();
      const filter = (params && params.filter) || null;
      let out = all;
      if (filter && typeof filter === "object") {
        out = out.filter(emp => {
          return Object.entries(filter).every(([k,v]) => {
            if (emp[k] === undefined) return false;
            return String(emp[k]).toLowerCase().includes(String(v).toLowerCase());
          });
        });
      }
      const offset = Number(params?.offset || 0);
      const limit = params?.limit ? Number(params.limit) : undefined;
      if (limit !== undefined) out = out.slice(offset, offset + limit);
      else if (offset) out = out.slice(offset);
      return { status: "ok", count: out.length, employees: out };
    }
  },

  // 2) get employee by id
  employee_get: {
    name: "employee_get",
    title: "Get employee",
    description: "Get an employee by id",
    parameters: {
      type: "object",
      properties: { id: { type: "string" } },
      required: ["id"]
    },
    handler: async (params) => {
      const id = String(params.id);
      const all = await readEmployees();
      const emp = all.find(e => String(e.id) === id);
      if (!emp) return { status: "error", message: "Not found", id };
      return { status: "ok", employee: emp };
    }
  },

  // 3) create employee
  employee_create: {
    name: "employee_create",
    title: "Create employee",
    description: "Create a new employee record. Required fields: name (string). Optional: department, role, email.",
    parameters: {
      type: "object",
      properties: {
        name: { type: "string" },
        department: { type: "string" },
        role: { type: "string" },
        email: { type: "string" },
        meta: { type: "object" }
      },
      required: ["name"]
    },
    handler: async (params) => {
      const id = await nextEmployeeId();
      const emp = {
        id,
        name: params.name,
        department: params.department || null,
        role: params.role || null,
        email: params.email || null,
        meta: params.meta || {}
      };
      const all = await readEmployees();
      all.push(emp);
      await writeEmployees(all);
      return { status: "ok", employee: emp };
    }
  },

  // 4) update employee by id (partial update)
  employee_update: {
    name: "employee_update",
    title: "Update employee",
    description: "Update fields on an employee by id. Provide 'id' and fields to change.",
    parameters: {
      type: "object",
      properties: {
        id: { type: "string" },
        updates: { type: "object" }
      },
      required: ["id", "updates"]
    },
    handler: async (params) => {
      const id = String(params.id);
      const updates = params.updates || {};
      const all = await readEmployees();
      const idx = all.findIndex(e => String(e.id) === id);
      if (idx === -1) return { status: "error", message: "Not found", id };
      all[idx] = { ...all[idx], ...updates };
      await writeEmployees(all);
      return { status: "ok", employee: all[idx] };
    }
  },

  // 5) delete employee by id
  employee_delete: {
    name: "employee_delete",
    title: "Delete employee",
    description: "Delete an employee by id",
    parameters: {
      type: "object",
      properties: { id: { type: "string" } },
      required: ["id"]
    },
    handler: async (params) => {
      const id = String(params.id);
      const all = await readEmployees();
      const idx = all.findIndex(e => String(e.id) === id);
      if (idx === -1) return { status: "error", message: "Not found", id };
      const removed = all.splice(idx, 1)[0];
      await writeEmployees(all);
      return { status: "ok", deleted: removed };
    }
  }
};

// ---------------------------------------------------
// Auth middleware: keep discovery public and require API key for calls
// ---------------------------------------------------
function requireAuth(req, res, next) {
  // allow discovery
  if (req.method === "GET" && (req.path === "/mcp/.well-known" || req.path === "/.well-known")) {
    return next();
  }
  // allow health
  if (req.method === "GET" && req.path === "/") return next();

  const auth = req.headers.authorization || "";
  const token = auth.startsWith("Bearer ") ? auth.slice(7) : null;
  const headerKey = req.headers["x-api-key"];
  const provided = token || headerKey;

  if (!provided || provided !== API_KEY) {
    return res.status(401).json({ error: "Unauthorized (invalid API key)" });
  }
  next();
}
app.use("/mcp", requireAuth);

// ---------------------------------------------------
// Discovery handler (advertise all tools)
// ---------------------------------------------------
app.get("/mcp/.well-known", (req, res) => {
  const host = `${req.protocol}://${req.get("host")}`;
  const toolList = Object.values(tools).map(t => ({
    name: t.name,
    title: t.title,
    description: t.description,
    parameters: t.parameters
  }));

  res.json({
    id: SERVER_ID,
    title: "Example MCP-like Node Server (dev)",
    description: "Local dev MCP server exposing weather & employee CRUD tools.",
    tools: toolList,
    invoke_url: `${host}/mcp/call`
  });
});

// ---------------------------------------------------
// Invocation endpoint (single entry point)
// Body: { tool: "<tool_name>", params: {...}, invoke_id?: string }
// ---------------------------------------------------
app.post("/mcp/call", async (req, res) => {
  try {
    const { tool, params, invoke_id } = req.body || {};
    if (!tool) return res.status(400).json({ error: "Missing 'tool' in request body" });
    const toolDef = tools[tool];
    if (!toolDef) return res.status(404).json({ error: `Tool not found: ${tool}` });

    // Basic param validation
    if (toolDef.parameters && Array.isArray(toolDef.parameters.required)) {
      const missing = [];
      for (const k of toolDef.parameters.required) {
        if (!(params && Object.prototype.hasOwnProperty.call(params, k))) {
          missing.push(k);
        }
      }
      if (missing.length) return res.status(400).json({ error: `Missing required params: ${missing.join(", ")}` });
    }

    const result = await toolDef.handler(params || {});
    return res.json({ invoke_id: invoke_id || null, tool, result });
  } catch (err) {
    console.error("Invocation error:", err);
    return res.status(500).json({ error: "Invocation failed", details: String(err) });
  }
});

// basic health
app.get("/", (req, res) => res.send("MCP-like server running"));

app.listen(PORT, () => {
  console.log(`Server listening at http://localhost:${PORT}`);
  console.log(`Discovery: http://localhost:${PORT}/mcp/.well-known`);
  console.log(`Invocation: http://localhost:${PORT}/mcp/call`);
});
