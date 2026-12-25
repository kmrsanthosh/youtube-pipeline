// @react-three/fiber still makes a THREE.Clock for every scene, and three.js warns about it in every
// tab of every render. The clock isn't used here (each frame is drawn from its frame number) and the
// latest fiber (9.8.2) still does it, so that one message is dropped. All others are passed on.
// Delete this file once fiber uses THREE.Timer.
import { setConsoleFunction } from "three";

setConsoleFunction((type: "log" | "warn" | "error", message: string, ...params: unknown[]) => {
  if (message.startsWith("THREE.Clock: This module has been deprecated")) return;
  const trace = params[0] as { isStackTrace?: boolean; getError?: (m: string) => unknown } | undefined;
  if (trace?.isStackTrace && trace.getError) console[type](trace.getError(message));
  else console[type](message, ...params);
});
