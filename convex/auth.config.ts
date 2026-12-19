/**
 * Clerk -> Convex auth. Set CLERK_JWT_ISSUER_DOMAIN in the Convex
 * deployment environment to your Clerk Frontend API URL
 * (Clerk dashboard -> API keys), and create a Clerk JWT template
 * named "convex". See README "Setup".
 */
const authConfig = {
  providers: [
    {
      domain: process.env.CLERK_JWT_ISSUER_DOMAIN,
      applicationID: "convex",
    },
  ],
};

export default authConfig;
