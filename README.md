# sv

Everything you need to build a Svelte project, powered by [`sv`](https://github.com/sveltejs/cli).

## Creating a project

If you're seeing this, you've probably already done this step. Congrats!

```sh
# create a new project
npx sv create my-app
```

To recreate this project with the same configuration:

```sh
# recreate this project
bun x sv create --template minimal --types jsdoc --add prettier eslint tailwindcss="plugins:forms" sveltekit-adapter="adapter:vercel" --install bun liquidations
```

## Developing

Once you've created a project and installed dependencies with `npm install` (or `pnpm install` or `yarn`), start a development server:

```sh
npm run dev

# or start the server and open the app in a new browser tab
npm run dev -- --open
```

## Building

To create a production version of your app:

```sh
npm run build
```

You can preview the production build with `npm run preview`.

> To deploy your app, you may need to install an [adapter](https://svelte.dev/docs/kit/adapters) for your target environment.

## Store chat

The chat button on the store pages is answered by Claude (`src/lib/server/chat`), and staff can join from `/admin/chats`. To turn it on:

1. Run `docs/sql/2026-12-26_chat.sql` in Supabase.
2. Set `ANTHROPIC_API_KEY` in the hosting settings and redeploy. Without it the chat button doesn't show.
3. Optional: set `CHAT_ALERT_EMAIL` to choose who is emailed when a customer asks for a person. It defaults to `GMAIL_USER`.

`/api/cron/chats` runs daily: it sorts finished chats by topic and deletes chats 12 months after their last message.
