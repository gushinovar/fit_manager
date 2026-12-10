#!/usr/bin/env node
import type { ClientDTO } from "@fit-manager/shared";
import { ApiError, createApiClient } from "./http.js";

interface ParsedArgs {
  positionals: string[];
  flags: Record<string, string | boolean>;
}

function parseArgs(argv: string[]): ParsedArgs {
  const positionals: string[] = [];
  const flags: Record<string, string | boolean> = {};

  for (let i = 0; i < argv.length; i++) {
    const token = argv[i]!;
    if (token.startsWith("--")) {
      const key = token.slice(2);
      const next = argv[i + 1];
      if (next !== undefined && !next.startsWith("--")) {
        flags[key] = next;
        i++;
      } else {
        flags[key] = true;
      }
    } else {
      positionals.push(token);
    }
  }

  return { positionals, flags };
}

function strFlag(flags: Record<string, string | boolean>, key: string): string | undefined {
  const val = flags[key];
  return typeof val === "string" ? val : undefined;
}

function printClientsTable(rows: ClientDTO[]) {
  if (rows.length === 0) {
    console.log("No clients found.");
    return;
  }
  console.table(
    rows.map((c) => ({
      id: c.id.slice(0, 8),
      name: c.fullName,
      phone: c.phone,
      status: c.status,
      goals: c.goals ?? "-",
    }))
  );
}

function printHelp() {
  console.log(`fitm — FitManager CLI (Cloudflare Workers API)

Usage:
  fitm health [--json]
  fitm client list [--status active|inactive|prospect] [--search <text>] [--json]
  fitm client add --name "Juan Pérez" --phone "+34612345678" [--email <email>] [--goals <text>] [--status <status>] [--json]
  fitm client show <id> [--json]
  fitm client update <id> [--name <name>] [--phone <phone>] [--status <status>] [--goals <text>] [--json]
  fitm client deactivate <id> [--json]

Environment:
  FITMANAGER_API_URL  (default: http://127.0.0.1:8787/api/v1)
  FITMANAGER_API_KEY  (optional in local dev, required in production)`);
}

async function main() {
  const { positionals, flags } = parseArgs(process.argv.slice(2));
  const jsonOutput = Boolean(flags.json);
  const [resource, action, targetId] = positionals;

  if (!resource || resource === "help" || flags.help) {
    printHelp();
    return;
  }

  const api = createApiClient({
    baseUrl: strFlag(flags, "api-url"),
    apiKey: strFlag(flags, "api-key"),
  });

  if (resource === "health") {
    const res = await api.request<Record<string, unknown>>("/health");
    if (jsonOutput) {
      console.log(JSON.stringify(res, null, 2));
    } else {
      console.log(`Status: ${res.status} | Runtime: ${res.runtime} | DB: ${res.database}`);
    }
    return;
  }

  if (resource === "client") {
    if (action === "list") {
      const qs = new URLSearchParams();
      const status = strFlag(flags, "status");
      const search = strFlag(flags, "search");
      if (status) qs.set("status", status);
      if (search) qs.set("search", search);
      const query = qs.toString() ? `?${qs.toString()}` : "";
      const res = await api.request<{ data: ClientDTO[]; meta: { total: number } }>(`/clients${query}`);
      if (jsonOutput) {
        console.log(JSON.stringify(res, null, 2));
      } else {
        printClientsTable(res.data);
        console.log(`Total: ${res.meta.total}`);
      }
      return;
    }

    if (action === "add") {
      const payload: Record<string, unknown> = {
        name: strFlag(flags, "name"),
        firstName: strFlag(flags, "first-name"),
        lastName: strFlag(flags, "last-name"),
        phone: strFlag(flags, "phone"),
        email: strFlag(flags, "email"),
        goals: strFlag(flags, "goals"),
        status: strFlag(flags, "status"),
        notes: strFlag(flags, "notes"),
      };
      const fee = strFlag(flags, "monthly-fee");
      if (fee) payload.monthlyFee = Number(fee);

      const res = await api.request<{ data: ClientDTO }>("/clients", {
        method: "POST",
        body: JSON.stringify(payload),
      });
      if (jsonOutput) {
        console.log(JSON.stringify(res, null, 2));
      } else {
        console.log(`Created client ${res.data.fullName} (${res.data.id})`);
      }
      return;
    }

    if (action === "show" && targetId) {
      const res = await api.request<{ data: ClientDTO }>(`/clients/${targetId}`);
      console.log(JSON.stringify(res.data, null, 2));
      return;
    }

    if (action === "update" && targetId) {
      const payload: Record<string, unknown> = {};
      for (const [flagKey, field] of [
        ["name", "name"],
        ["first-name", "firstName"],
        ["last-name", "lastName"],
        ["phone", "phone"],
        ["email", "email"],
        ["goals", "goals"],
        ["status", "status"],
        ["notes", "notes"],
      ] as const) {
        const val = strFlag(flags, flagKey);
        if (val !== undefined) payload[field] = val;
      }
      const fee = strFlag(flags, "monthly-fee");
      if (fee) payload.monthlyFee = Number(fee);

      const res = await api.request<{ data: ClientDTO }>(`/clients/${targetId}`, {
        method: "PUT",
        body: JSON.stringify(payload),
      });
      if (jsonOutput) {
        console.log(JSON.stringify(res, null, 2));
      } else {
        console.log(`Updated client ${res.data.fullName} (${res.data.id})`);
      }
      return;
    }

    if (action === "deactivate" && targetId) {
      const res = await api.request<{ data: ClientDTO }>(`/clients/${targetId}`, {
        method: "DELETE",
      });
      if (jsonOutput) {
        console.log(JSON.stringify(res, null, 2));
      } else {
        console.log(`Deactivated client ${res.data.fullName} (${res.data.id})`);
      }
      return;
    }
  }

  console.error("Unknown command. Run `fitm help` for usage.");
  process.exitCode = 1;
}

main().catch((err) => {
  if (err instanceof ApiError) {
    console.error(JSON.stringify({ status: err.status, error: err.payload }, null, 2));
  } else {
    console.error(err instanceof Error ? err.message : String(err));
  }
  process.exitCode = 1;
});
