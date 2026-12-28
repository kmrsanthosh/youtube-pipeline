// Turns of their own (src/core/turns.ts), so a test never waits for a film that is being made.
process.env.PIPELINE_TURNS = `halfpenny-test-${process.pid}`;
