import { defineEnvVars } from '@sveltejs/kit/env';

// Every variable SvelteKit may read. One without a `schema` is required, so a
// build or server start fails if it is missing. The pass-through schemas mark
// the optional ones; the code that reads them handles a missing value.
export const variables = defineEnvVars({
	PUBLIC_SUPABASE_URL: { public: true, static: true },
	PUBLIC_SUPABASE_ANON_KEY: { public: true, static: true },
	ADMIN_EMAILS: { schema: (input) => input },
	PUBLIC_CLARITY_PROJECT_ID: { public: true, static: true, schema: (input) => input ?? '' },
	STRIPE_SECRET_KEY: { schema: (input) => input },
	STRIPE_WEBHOOK_SECRET: { schema: (input) => input },
	CRON_SECRET: { schema: (input) => input },
	REPORT_TO_EMAIL: { schema: (input) => input },
	RESEND_FROM_EMAIL: { schema: (input) => input },
	RESEND_API_KEY: { schema: (input) => input },
	SUPABASE_SERVICE_ROLE_KEY: { static: true }
});
