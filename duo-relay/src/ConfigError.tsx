// DUO-09. An invalid config stops the app and shows the failing path.
import type { CrossbonesError } from '@crossbones/core';

export function ConfigError({ error }: { error: CrossbonesError }) {
  return (
    <main className="cb-app" role="alert">
      <h1>Invalid app.config.ts</h1>
      <pre className="cb-body" data-testid="config-error">
        {error.message}
      </pre>
      {error.hint ? <p className="cb-muted">{error.hint}</p> : null}
    </main>
  );
}
