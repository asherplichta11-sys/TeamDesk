for (const key of ['SITE_LOGIN_USERNAME', 'SITE_LOGIN_PASSWORD_HASH', 'SITE_LOGIN_SESSION_KEY']) {
  if (!process.env[key]) throw new Error(`Set ${key} in your local environment before starting the site.`);
}
await import('./server.mjs');
