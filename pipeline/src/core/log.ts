// Minimal structured-ish console logging. Quiet in tests.
const quiet = () => process.env.PIPELINE_QUIET === "1";
const stamp = () => new Date().toISOString().slice(11, 19);

let listener: ((msg: string) => void) | null = null;
/** Follows what is logged, for the control panel's live line. */
export const onLog = (fn: ((msg: string) => void) | null) => void (listener = fn);

export const log = {
  info(msg: string) {
    listener?.(msg);
    if (!quiet()) console.log(`${stamp()} ${msg}`);
  },
  warn(msg: string) {
    listener?.(msg);
    if (!quiet()) console.warn(`${stamp()} ! ${msg}`);
  },
  error(msg: string) {
    console.error(`${stamp()} ✗ ${msg}`);
  },
};
