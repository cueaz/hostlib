#!/usr/bin/env node
/**
 * @license
 * Copyright 2026-present cueaz
 * SPDX-License-Identifier: MIT
 */
import { runCli } from './api.js';
try {
    console.log(await runCli(process.argv.slice(2)));
}
catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
}
