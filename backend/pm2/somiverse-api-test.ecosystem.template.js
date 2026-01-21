/**
 * PM2 ecosystem template for the test backend.
 *
 * IMPORTANT:
 * - Do NOT commit real secrets.
 * - On the server, save this as:
 *   /var/www/somiverse-api-test/ecosystem.config.js
 */
module.exports = {
  apps: [
    {
      name: 'somiverse-api-test',
      cwd: '/var/www/somiverse-api-test',
      script: 'backend/src/app.js',
      env: {
        NODE_ENV: 'production',
        PORT: 3031,

        SUPABASE_URL: 'replace_me',
        SUPABASE_ANON_KEY: 'replace_me',
        SUPABASE_SERVICE_ROLE_KEY: 'replace_me',
        JWT_SECRET: 'replace_me',
        JWT_ACCESS_EXPIRES_IN: 'replace_me',
        JWT_REFRESH_EXPIRES_IN: 'replace_me',
        NONCE_EXPIRY_MINUTES: 'replace_me',
        DOMAIN: 'replace_me'

      },
    },
  ],
};

