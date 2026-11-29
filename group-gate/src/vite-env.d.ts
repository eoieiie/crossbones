/// <reference types="vite/client" />
interface ImportMetaEnv {
  /** UIL-14. URL of the other app, for the recap link. Unset hides the link. */
  readonly VITE_OTHER_APP_URL?: string;
}
