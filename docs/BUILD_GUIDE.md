# Local Build and Demo

Use Node.js 24, Corepack with pnpm 12.26.0, and Chrome for the optional browser verification. Run commands from this snapshot's root.

```powershell
corepack pnpm@12.26.0 install --frozen-lockfile
Copy-Item .env.example .env
```

In the ignored `.env`, set `SEED_ADMIN_USERNAME` and `SEED_ADMIN_PASSWORD` to your own local credentials (at least 12 characters for the password). The example's relative SQLite URL creates `prisma/portfolio.db`.

```powershell
corepack pnpm@12.26.0 exec prisma migrate diff --from-empty --to-schema-datamodel prisma/schema.prisma --script --output portfolio-schema.sql
corepack pnpm@12.26.0 exec prisma db execute --file portfolio-schema.sql --schema prisma/schema.prisma
corepack pnpm@12.26.0 db:seed
corepack pnpm@12.26.0 dev -H 127.0.0.1 -p 3100
```

Open the local catalog at `http://127.0.0.1:3100` and log in through `/admin/login`. The seed expects a fresh database and leaves existing accounts untouched. To get a clean demo later, use a new SQLite filename in `.env` and initialize it again. Avoid pointing the seed at any live database.

```powershell
corepack pnpm@12.26.0 test
corepack pnpm@12.26.0 build
```

For the stock/finance smoke check, load the login values into the shell as environment variables (use the same credentials as the seed) and run `corepack pnpm@12.26.0 demo:verify` while the local server is running. It writes a fictional sale and reverses it, preserving both rows in the demo ledger. Set `DEMO_CAPTURE=1` to regenerate the gallery. Set `DEMO_CHROME_CHANNEL=msedge` for Edge. The verification script is fixed to loopback port 3100.
