/**
 * @license
 * Copyright 2026-present cueaz
 * SPDX-License-Identifier: MIT
 */
import { formatDiagnostics, ModuleKind } from 'typescript/sync';
export const options = {
    types: [],
    lib: ['es2025', 'esnext.disposable'],
    module: ModuleKind.NodeNext,
    strict: true,
    exactOptionalPropertyTypes: true,
    skipLibCheck: false,
};
export const validate = (program) => {
    const diagnostics = [
        ...program.getProgramDiagnostics(),
        ...program.getGlobalDiagnostics(),
        ...program.getSyntacticDiagnostics(),
        ...program.getSemanticDiagnostics(),
    ];
    if (diagnostics.length)
        throw new Error(formatDiagnostics(diagnostics, program));
};
