const TEST_DATABASE = 'looma_test';

export function databaseNameFromUrl(dsn: string): string {
  const name = decodeURIComponent(new URL(dsn).pathname.replace(/^\//, ''));
  return name.split('?')[0] ?? '';
}

export function resolveTestDatabaseUrl(dsn: string): string {
  const url = new URL(dsn);
  const name = databaseNameFromUrl(dsn);
  if (name !== 'looma' && name !== TEST_DATABASE) {
    throw new Error(
      `Refusing to run tests against database "${name || '(missing)'}". Tests only use ${TEST_DATABASE}.`,
    );
  }
  url.pathname = `/${TEST_DATABASE}`;
  return url.toString();
}

export function assertTestDatabaseUrl(dsn: string | undefined): string {
  if (!dsn) {
    throw new Error('DATABASE_URL is required to run tests.');
  }
  const name = databaseNameFromUrl(dsn);
  if (name !== TEST_DATABASE) {
    throw new Error(
      `Tests refused to start because DATABASE_URL points at "${name || '(missing)'}", not ${TEST_DATABASE}.`,
    );
  }
  return dsn;
}
