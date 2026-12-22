import { URL } from "../scope.cjs";
// Adapted by hostlib from undici-types@8.9.0
declare function setGlobalOrigin (origin: string | URL | undefined): void
declare function getGlobalOrigin (): URL | undefined
export {
  setGlobalOrigin,
  getGlobalOrigin
}
