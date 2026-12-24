// Test only. Preload it into the local app server so the guest form can be tested end to end:
//   NODE_OPTIONS="--import ./tests/support/siteverify.mjs"
// Cloudflare's public dummy secret never returns our hostname or action, so its reply is replaced here.
// The app's own hostname and action checks still run against this reply.
const DUMMY_SECRET = '1x0000000000000000000000000000000AA';
export const TEST_TOKEN = 'one-listing-test-token';
const url = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';

if (process.env.TURNSTILE_SECRET_KEY === DUMMY_SECRET) {
  if (process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_URL !== 'http://127.0.0.1:54321') {
    throw new Error('The Siteverify stand-in requires the local database');
  }
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (input, init) => {
    if (String(input?.url ?? input) !== url) return realFetch(input, init);
    const { secret, response } = JSON.parse(init.body);
    return Response.json({
      success: secret === DUMMY_SECRET && response === TEST_TOKEN,
      hostname: process.env.TURNSTILE_HOSTNAME, action: 'guest_sighting',
    });
  };
}
