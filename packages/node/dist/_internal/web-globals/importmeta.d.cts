import { ImportMeta } from "../scope.cjs";
// Adapted by hostlib from @types/node@26.6.11
export {};
import { URL } from "../../url.cjs";
declare module "../scope.cjs" {
    interface ImportMeta {
        dirname: string;
        filename: string;
        main: boolean;
        url: string;
        resolve(specifier: string, parent?: string | URL): string;
    }
}
