# 🏋️ FitManager — Cloudflare Native Edition

**Sistema Agéntico de Gestión para Personal Training** sobre **Cloudflare Workers + D1 (SQLite) + Drizzle ORM + Hono + TypeScript CLI (`fitm`)**.

> [!NOTE]
> La versión anterior en Elixir/Phoenix + Terraform GCP se conserva intacta en la rama y tag [`legacy-elixir-gcp`](https://github.com/gushinovar/fit_manager/tree/legacy-elixir-gcp).

---

## Arquitectura

- **`apps/api` (`@fit-manager/api`)**: Cloudflare Worker con **Hono**, **Drizzle ORM** sobre **Cloudflare D1** (6 tablas relacionales) y **Cron Triggers** horarios para marcar pagos vencidos y disparar recordatorios.
- **`apps/cli` (`@fit-manager/cli` — `fitm`)**: CLI en TypeScript con salida legible y modo `--json` para automatización con el agente IA.
- **`packages/shared` (`@fit-manager/shared`)**: Esquemas **Zod** y tipos TypeScript compartidos entre API y CLI.

### Modelo de Datos (D1 / SQLite)

1. `clients` — clientes y prospectos (teléfono E.164 único, objetivos, notas médicas, estado)
2. `training_plans` — planes de entrenamiento y `plan_details` JSON
3. `sessions` — sesiones programadas, completadas o canceladas
4. `measurements` — peso, grasa corporal, masa muscular y medidas JSON
5. `payments` — pagos, vencimientos y detección automática de morosidad vía Cron Trigger
6. `conversations` — historial de mensajes WhatsApp (Meta Cloud API) y manuales

---

## Desarrollo Local (Sin cuenta de Cloudflare aún)

```bash
# 1. Instalar dependencias
npm install

# 2. Aplicar migraciones a D1 local
npm run db:migrate:local

# 3. Correr suite de tests (Cloudflare Workers + D1 local en Miniflare)
npm test

# 4. Levantar la API local en http://127.0.0.1:8787
npm run dev:api
```

### Usar la CLI `fitm` en local

```bash
npm run fitm -- health
npm run fitm -- client add --name "Juan Pérez" --phone "+34612345678" --status active --goals "Hipertrofia"
npm run fitm -- client list --json
```

---

## Despliegue a Cloudflare (cuando tengas tu cuenta)

```bash
# 1. Iniciar sesión en Cloudflare
npx wrangler login

# 2. Crear la base de datos D1 en tu cuenta
npx wrangler d1 create fit-manager-db
# -> Copia el database_id que devuelva y pégalo en apps/api/wrangler.jsonc

# 3. Aplicar migraciones en D1 remoto
npm run db:migrate:remote

# 4. Configurar secretos en producción
npx wrangler secret put FITMANAGER_API_KEY --config apps/api/wrangler.jsonc
# (Más adelante en Fase 4: WHATSAPP_ACCESS_TOKEN, WHATSAPP_PHONE_NUMBER_ID, WHATSAPP_VERIFY_TOKEN)

# 5. Desplegar el Worker
npm run deploy:api
```

### Limpieza de GCP (tras verificar Cloudflare en producción)

La instancia `fit-manager-vm` en GCP puede eliminarse cuando el Worker esté verificado ejecutando `terraform destroy` desde el directorio de estado de Terraform correspondiente.
