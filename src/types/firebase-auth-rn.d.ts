// The `firebase` npm package's `firebase/auth` re-export shim resolves
// `getReactNativePersistence` fine at runtime - Metro follows
// @firebase/auth's "react-native" export condition down to its RN build -
// but the shim's own .d.ts doesn't forward that condition, so TypeScript
// doesn't see this export. This just fills the type gap; see
// firebase-js-sdk's various open issues about RN persistence typings.
import 'firebase/auth';

declare module 'firebase/auth' {
  export function getReactNativePersistence(storage: unknown): Persistence;
}
