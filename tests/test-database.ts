// The test run drops this database, so refuse anything not clearly marked as a test one.
export function getTestDatabaseUrl() {
  const url = process.env.TEST_DATABASE_URL;
  if (!url) throw new Error("TEST_DATABASE_URL is not set, see .env.example");
  if (!/^\w+_test$/.test(new URL(url).pathname.slice(1))) {
    throw new Error("TEST_DATABASE_URL must point to a database whose name ends with _test");
  }
  return url;
}

/** A database of its own, so that e2e and integration tests can run at the same time. */
export function getE2eDatabaseUrl() {
  const url = new URL(getTestDatabaseUrl());
  url.pathname = url.pathname.replace(/_test$/, "_e2e_test");
  return url.href;
}
