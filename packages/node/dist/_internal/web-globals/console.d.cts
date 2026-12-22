import { Console } from "../scope.cjs";
// Adapted by hostlib from @types/node@26.6.11
export {};
import * as console from "../../console.cjs";
declare module "../scope.cjs" {
    interface Console extends console.Console {}

    var console: Console;
}
