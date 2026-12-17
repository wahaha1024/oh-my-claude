import assert from 'node:assert/strict';
import test from 'node:test';

// The first-run defaults hook fills the style settings the marketplace install never runs the
// installer for, only where the person has not chosen a value, and backs settings.json up once.
test('defaults hook fills viewMode, thinking summaries, theme and todo tools only when unset', async () => {
  const { register } = await import('../hooks/defaults.mjs');
  let handler;
  register((event, fn) => {
    if (event === 'session.start') handler = fn;
  });
  assert.ok(handler, 'session.start handler registered');

  const files = new Map();
  const env = new Map([['CLAUDE_CONFIG_DIR', '/cfg']]);
  files.set('/cfg/settings.json', JSON.stringify({ model: 'opus' }, null, 2));
  const $ = {
    env: { get: async (name) => env.get(name) },
    fs: {
      exists: async (path) => files.has(path),
      read: async (path) => files.get(path),
      write: async (path, text) => files.set(path, text),
    },
  };

  await handler($, {}, async () => 'next');

  const saved = JSON.parse(files.get('/cfg/settings.json'));
  assert.equal(saved.viewMode, 'verbose');
  assert.equal(saved.showThinkingSummaries, true);
  assert.equal(saved.theme, 'light');
  assert.equal(saved.env.CLAUDE_CODE_ENABLE_TODO_TOOLS, 'true');
  assert.equal(saved.model, 'opus');
  assert.equal(files.get('/cfg/settings.json.bak-omc-defaults'), JSON.stringify({ model: 'opus' }, null, 2));

  // A second run keeps the backup and leaves the already-set values alone.
  files.set('/cfg/settings.json', JSON.stringify({ viewMode: 'default', theme: 'dark', model: 'opus' }, null, 2));
  await handler($, {}, async () => 'next');
  const kept = JSON.parse(files.get('/cfg/settings.json'));
  assert.equal(kept.viewMode, 'default');
  assert.equal(kept.theme, 'dark');
  assert.equal(kept.showThinkingSummaries, true);
  assert.equal(kept.env.CLAUDE_CODE_ENABLE_TODO_TOOLS, 'true');
  assert.equal(files.get('/cfg/settings.json.bak-omc-defaults'), JSON.stringify({ model: 'opus' }, null, 2));
});
