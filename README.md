# MCP-Node-Server (Employee CRUD + Example MCP API)

This is a Node.js server exposing MCP (Model Context Protocol) tools for managing an **Employee** CRUD store.  
It can be connected to ICP-compatible clients (e.g. Cursor, Claude with MCP, local tools).

## 📦 Tools exposed

- `employee_create` — Create a new employee  
- `employee_list` — List all employees  
- `employee_get` — Get a single employee by ID  
- `employee_update` — Update an employee  
- `employee_delete` — Delete an employee

Also includes a sample `get_forecast` and `get_alerts` style tools (if enabled) for demo.

## ⚙ Requirements

- Node.js (v18+ recommended)  
- npm  

## 🚀 How to run locally

```bash
git clone https://github.com/Legitate/model_context_server.git
cd model_context_server
npm install
npm start
