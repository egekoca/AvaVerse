/**
 * PM2 ecosystem template for the test frontend.
 *
 * IMPORTANT:
 * - Do NOT commit real secrets.
 * - On the server, save this as:
 *   /var/www/somiverse-app-test/ecosystem.config.js
 */
module.exports = {
  apps: [
    {
      name: 'somiverse-app-test',
      cwd: '/var/www/somiverse-app-test',
      script: 'npm',
      args: 'run preview --workspace frontend -- --port 3021',
      env: {
        NODE_ENV: 'production',
        PORT: 3021,
      },
    },
  ],
};
