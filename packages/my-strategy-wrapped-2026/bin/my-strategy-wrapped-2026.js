#!/usr/bin/env node
// npx my-strategy-wrapped-2026: the same as npx my-strategy-wrapped 2026.
process.env.MY_STRATEGY_WRAPPED_YEAR ||= '2026';
process.env.MY_STRATEGY_WRAPPED_NAME ||= 'my-strategy-wrapped-2026';
try {
  await import('my-strategy-wrapped/bin/my-strategy-wrapped.js');
} catch (e) {
  if (e.code !== 'ERR_MODULE_NOT_FOUND' || !String(e.message).includes('my-strategy-wrapped')) throw e;
  await import('../../my-strategy-wrapped/bin/my-strategy-wrapped.js'); // inside the vindaris-cli repo
}
