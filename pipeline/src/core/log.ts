// Minimal structured-ish console logging. Quiet in tests.
const quiet = () => process.env.PIPELINE_QUIET === "1";
const stamp = () => new Date().toISOString().slice(11, 19);

export const log = {
  info(msg: string) {
    if (!quiet()) console.log(`${stamp()} ${msg}`);
  },
  warn(msg: string) {
    if (!quiet()) console.warn(`${stamp()} ! ${msg}`);
  },
  error(msg: string) {
    console.error(`${stamp()} ✗ ${msg}`);
  },
};
