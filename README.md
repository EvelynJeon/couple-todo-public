# couple-todo-public

A shared dashboard for two people. Both people sign in with Clerk. One creates a space and sends the invitation code to the other. The other signs in with their own account and enters the code to join. A code can be used once and expires after 24 hours.

Both accounts share the task board, calendar, weekly schedules, Food Map, movies, and theme. Each person sees their own assignments under **My Tasks**. Changes refresh in the other person's open tab within a few seconds. The previous browser-only release saved its data to that browser, and new shared spaces start empty.

## Deploy

1. Create a Clerk application. Configure its sign-in methods and use a production instance on a domain you own for a production rollout.
2. Connect a PostgreSQL database to the Vercel project and run [the schema](lib/schema.sql) on the database.
3. Configure these Vercel environment variables before deploying.

| Name | Value |
| --- | --- |
| `CLERK_PUBLISHABLE_KEY` | Clerk publishable key |
| `CLERK_SECRET_KEY` | Server-side Clerk secret key |
| `DATABASE_URL` | PostgreSQL connection URL. `POSTGRES_URL` also works. |
| `APP_ORIGIN` | Exact site origin, such as `https://tasks.example.com`. Use a comma-separated list for explicitly allowed origins. Defaults to the current public Vercel URL. |

Use separate Clerk and PostgreSQL instances for testing. Start the app locally with `npx vercel dev` after configuring environment variables, including the local origin in `APP_ORIGIN`. Use `node build.mjs` to verify that the static assets build.

Clerk verifies the caller before executing any board action. The server looks up membership by verified Clerk user ID. The database allows only two distinct seats per space, and invite redemption and data updates run in transactions.
