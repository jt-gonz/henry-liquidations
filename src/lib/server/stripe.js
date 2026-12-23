import Stripe from 'stripe';
import { env } from '$env/dynamic/private';

/**
 * The Stripe settings are read at runtime because only Vercel's Production
 * environment has them. A static import would fail every preview build. The
 * placeholder lets the module load without a key; Stripe then rejects any call.
 */
export const stripe = new Stripe(env.STRIPE_SECRET_KEY || 'sk_not_configured');
