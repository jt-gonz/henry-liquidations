<!-- Privacy Policy -->
<script>
	import { page } from '$app/stores';
	import { STORE_EMAIL } from '$lib/constants/delivery.js';
	import { DEFAULT_OG_IMAGE } from '$lib/constants/seo.js';

	const pageTitle = "Privacy Policy | Henry's Liquidation Store";
	const pageDescription =
		"How Henry's Liquidation Store collects, uses, and protects your information.";
	let ogImage = $derived($page.url.origin + DEFAULT_OG_IMAGE);
</script>

<svelte:head>
	<title>{pageTitle}</title>
	<meta name="description" content={pageDescription} />
	<link rel="canonical" href={$page.url.origin + '/privacy-policy'} />
	<meta property="og:title" content={pageTitle} />
	<meta property="og:description" content={pageDescription} />
	<meta property="og:type" content="website" />
	<meta property="og:image" content={ogImage} />
	<meta property="og:url" content={$page.url.origin + '/privacy-policy'} />
	<meta name="twitter:card" content="summary_large_image" />
	<meta name="twitter:title" content={pageTitle} />
	<meta name="twitter:description" content={pageDescription} />
	<meta name="twitter:image" content={ogImage} />
</svelte:head>

<div class="mx-auto max-w-3xl px-4 py-10 sm:px-6 sm:py-14">
	<h1 class="text-3xl font-extrabold text-brand-dark sm:text-4xl">Privacy Policy</h1>
	<p class="mt-3 text-sm text-gray-500"><strong>Last updated:</strong> December 2026</p>
	<p class="mt-4 text-base leading-7 text-gray-600">
		This page explains what information <strong class="text-brand-dark"
			>Henry's Liquidation Store</strong
		> collects when you visit or buy from us, why we collect it, and who we share it with. We don't sell
		your information for money.
	</p>

	<div class="mt-10 space-y-10">
		<!-- 1 -->
		<section>
			<h2 class="text-xl font-bold text-brand-dark">1. Information You Give Us</h2>
			<p class="mt-3 text-base leading-7 text-gray-600">
				When you place an order, checkout is handled by <strong class="text-brand-dark"
					>Stripe</strong
				>, our payment processor. We receive your name, email, and shipping address (for delivery
				orders) so we can fulfill and follow up on your order. We never see or store your full card
				number — Stripe handles that directly.
			</p>
			<p class="mt-3 text-base leading-7 text-gray-600">
				If you email or call us, we keep that correspondence to respond to your question or request.
			</p>
			<p class="mt-3 text-base leading-7 text-gray-600">
				If you use the chat on our site, your messages are answered by an automated assistant, and
				our staff can read them and join in. We save the conversation, the page you were on, whether
				you opened your cart afterward, and the name, phone number, or email you choose to leave. We
				use chats to help you and to see what customers ask about, and delete them 12 months after
				the last message. Please don't share card numbers or other sensitive details in chat.
			</p>
		</section>

		<!-- 2 -->
		<section>
			<h2 class="text-xl font-bold text-brand-dark">2. Information Collected Automatically</h2>
			<p class="mt-3 text-base leading-7 text-gray-600">
				Like most websites, we collect some information automatically to understand how the site is
				used and to keep it working well:
			</p>
			<ul class="mt-3 list-outside list-disc space-y-3 pl-5 text-base leading-7 text-gray-600">
				<li>
					<strong class="text-brand-dark">Basic traffic analytics.</strong> We log which pages are viewed
					and, when you search our catalog, what you searched for — tied to an anonymous, randomly generated
					id stored in a cookie on your browser, never to your name or email. This helps us see which
					products and searches aren't turning up good results.
				</li>
				<li>
					<strong class="text-brand-dark"
						>Session recordings and heatmaps (Microsoft Clarity).</strong
					>
					We use
					<a
						href="https://clarity.microsoft.com"
						target="_blank"
						rel="noopener noreferrer"
						class="text-brand-mid-text underline hover:text-brand-dark">Microsoft Clarity</a
					>
					to record anonymized mouse movement, clicks, scrolling, and page interactions, and to build
					aggregate heatmaps of how visitors use our pages. Clarity masks the content of form fields by
					default, so what you type into the checkout or search box is never captured as text. See Microsoft's
					<a
						href="https://www.microsoft.com/privacy/privacystatement"
						target="_blank"
						rel="noopener noreferrer"
						class="text-brand-mid-text underline hover:text-brand-dark">Privacy Statement</a
					> for how Microsoft itself handles this data.
				</li>
				<li>
					<strong class="text-brand-dark">Hosting analytics (Vercel).</strong> Our hosting provider,
					Vercel, collects standard aggregate traffic metrics (page views, approximate device type)
					for every site it hosts. See
					<a
						href="https://vercel.com/legal/privacy-policy"
						target="_blank"
						rel="noopener noreferrer"
						class="text-brand-mid-text underline hover:text-brand-dark">Vercel's Privacy Policy</a
					>.
				</li>
				<li>
					<strong class="text-brand-dark"
						>Advertising measurement (Google Ads and Meta Pixel).</strong
					>
					When we advertise on Google, Facebook, or Instagram, these tools tell us whether an ad led to
					a visit or an order. They receive the pages and products you view, what you add to your cart,
					and the total and reference number of an order, along with standard browser details such as
					your IP address. We don't send them your name, email, phone number, or address.
				</li>
			</ul>
		</section>

		<!-- 3 -->
		<section>
			<h2 class="text-xl font-bold text-brand-dark">3. Cookies</h2>
			<p class="mt-3 text-base leading-7 text-gray-600">
				We use a small number of cookies: one anonymous id (described above) that lets us count
				unique visitors without identifying you, one that keeps your chat open for up to two days if
				you use it, your shopping cart (stored in your browser, not on our servers), and cookies set
				by Microsoft Clarity to recognize a return visit within the same session. Google and Meta
				also set advertising cookies, which let them connect a visit or order to one of our ads and
				may be used to show you our ads on their services.
			</p>
		</section>

		<!-- 4 -->
		<section>
			<h2 class="text-xl font-bold text-brand-dark">4. How We Use This Information</h2>
			<ul class="mt-3 list-outside list-disc space-y-2 pl-5 text-base leading-7 text-gray-600">
				<li>To process and fulfill your order, and contact you about it if needed</li>
				<li>To respond to questions you send us</li>
				<li>
					To understand how shoppers actually use the site — what gets searched for, scrolled past,
					or clicked on — so we can fix what's confusing and improve the catalog and layout
				</li>
			</ul>
		</section>

		<!-- 5 -->
		<section>
			<h2 class="text-xl font-bold text-brand-dark">5. Who We Share Information With</h2>
			<p class="mt-3 text-base leading-7 text-gray-600">
				We share information with the companies that help us run and advertise the store:
			</p>
			<ul class="mt-3 list-outside list-disc space-y-2 pl-5 text-base leading-7 text-gray-600">
				<li><strong class="text-brand-dark">Stripe</strong> — payment processing</li>
				<li><strong class="text-brand-dark">Supabase</strong> — our database host</li>
				<li><strong class="text-brand-dark">Vercel</strong> — our web host</li>
				<li>
					<strong class="text-brand-dark">Anthropic</strong> — the AI service that writes the chat assistant's
					answers and sorts finished chats by topic
				</li>
				<li><strong class="text-brand-dark">Microsoft Clarity</strong> — behavior analytics</li>
				<li>
					<strong class="text-brand-dark">Google and Meta</strong> — advertising and measuring our ads,
					under their own privacy policies
				</li>
			</ul>
			<p class="mt-3 text-base leading-7 text-gray-600">
				We don't sell or rent your name or contact details to anyone.
			</p>
		</section>

		<!-- 6 -->
		<section>
			<h2 class="text-xl font-bold text-brand-dark">6. Your Choices</h2>
			<p class="mt-3 text-base leading-7 text-gray-600">
				You can clear your browser's cookies at any time, which resets the anonymous id described
				above. Microsoft offers a separate opt-out for its analytics products through the
				<a
					href="https://optout.aboutads.info/"
					target="_blank"
					rel="noopener noreferrer"
					class="text-brand-mid-text underline hover:text-brand-dark"
					>Digital Advertising Alliance</a
				>. If you'd like us to delete information we hold about you, contact us below and we'll take
				care of it.
			</p>
			<p class="mt-3 text-base leading-7 text-gray-600">
				To turn off the Google and Meta advertising tools on our site, use a browser or extension
				that sends the Global Privacy Control signal. We honor it automatically.
			</p>
		</section>

		<!-- 7 -->
		<section>
			<h2 class="text-xl font-bold text-brand-dark">7. Children's Privacy</h2>
			<p class="mt-3 text-base leading-7 text-gray-600">
				Our site is intended for a general audience and isn't directed at children. We don't
				knowingly collect personal information from children under 13.
			</p>
		</section>

		<!-- 8 -->
		<section>
			<h2 class="text-xl font-bold text-brand-dark">8. Changes to This Policy</h2>
			<p class="mt-3 text-base leading-7 text-gray-600">
				If we change what we collect or how we use it, we'll update this page and the "Last updated"
				date above.
			</p>
		</section>

		<!-- Contact -->
		<section class="rounded-[var(--radius-xl)] bg-brand-bg px-5 py-6">
			<h2 class="text-xl font-bold text-brand-dark">Contact Us</h2>
			<p class="mt-2 text-base leading-7 text-gray-600">
				Questions about this policy, or want your information deleted? Reach out:
			</p>
			<ul class="mt-2 text-base text-gray-600">
				<li class="flex min-h-11 items-center break-all">
					<a
						href="mailto:{STORE_EMAIL}"
						class="inline-flex min-h-11 items-center text-brand-mid-text underline hover:text-brand-dark"
					>
						{STORE_EMAIL}
					</a>
				</li>
				<li class="flex min-h-11 items-center break-all">
					<a
						href="tel:+17659772492"
						class="inline-flex min-h-11 items-center text-brand-mid-text underline hover:text-brand-dark"
					>
						(765) 977-2492
					</a>
				</li>
			</ul>
		</section>
	</div>
</div>
