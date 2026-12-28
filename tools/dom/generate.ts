/**
 * @license
 * Copyright 2026-present cueaz
 * SPDX-License-Identifier: MIT
 */

import { mkdtempDisposableSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Node } from 'typescript/ast';
import {
  isArrayLiteralExpression,
  isAwaitExpression,
  isCallExpression,
  isExpressionStatement,
  isIdentifier,
  isObjectLiteralExpression,
  isPropertyAssignment,
  isStringLiteral,
} from 'typescript/ast/is';
import type { API } from 'typescript/sync';
import { copyTree, runDom, stageModules } from './sandbox.ts';

export const upstream = fileURLToPath(
  new URL('./node_modules/@typescript/dom-lib-generator/', import.meta.url),
);

const local = fileURLToPath(new URL('./', import.meta.url));

const pin = /TypeScript-DOM-lib-generator\/tar\.gz\/([a-f0-9]{40})/.exec(
  readFileSync(new URL('../../pnpm-workspace.yaml', import.meta.url), 'utf8'),
);
if (!pin) throw new Error('Missing DOM generator revision');
export const revision = pin[1]!;

// Reuse the upstream worker call, including any new options. Only the output
// name and exposure set differ. Never modify the installed generator.
export const registerDedicatedWorker = (api: API, source: string) => {
  using lease = api.createSourceFile('build.ts', source);
  const file = lease.sourceFile;
  const additions: { at: number; code: string }[] = [];
  let dedicated = false;
  const visit = (statement: Node): void => {
    if (!isExpressionStatement(statement)) {
      statement.forEachChild(visit);
      return;
    }
    const call = isAwaitExpression(statement.expression)
      ? statement.expression.expression
      : statement.expression;
    if (
      !isCallExpression(call) ||
      !isIdentifier(call.expression) ||
      call.expression.text !== 'emitFlavor'
    )
      return;
    const options = call.arguments.find(isObjectLiteralExpression);
    if (!options) return;
    const fields = new Map(
      options.properties
        .filter(isPropertyAssignment)
        .map((p) => [
          isStringLiteral(p.name) ? p.name.text : p.name.getText(file),
          p.initializer,
        ]),
    );
    const name = fields.get('name');
    if (!name || !isStringLiteral(name)) return;
    if (name.text === 'dedicatedworker') dedicated = true;
    if (name.text !== 'sharedworker') return;
    const exposure = fields.get('global');
    if (!exposure || !isArrayLiteralExpression(exposure)) return;
    const start = call.getStart(file);
    let code = call.getText(file);
    const edits = [
      { node: name, value: '"dedicatedworker"' },
      { node: exposure, value: '["DedicatedWorker", "Worker"]' },
    ];
    for (const { node, value } of edits.sort((a, b) => b.node.end - a.node.end))
      code =
        code.slice(0, node.getStart(file) - start) +
        value +
        code.slice(node.end - start);
    additions.push({ at: statement.getStart(file), code });
  };
  visit(file);
  if (dedicated) return source;
  if (additions.length !== 1)
    throw new Error('Review upstream Worker flavor registration');
  const { at, code } = additions[0]!;
  return `${source.slice(0, at)}await ${code};\n${source.slice(at)}`;
};

export const generateDom = (api: API) => {
  const build = mkdtempDisposableSync(join(tmpdir(), 'hostlib-dom-'));
  try {
    for (const dir of ['src', 'inputfiles'])
      copyTree(join(upstream, dir), join(build.path, dir));
    stageModules(
      build.path,
      local,
      Object.keys(webInputs()).filter(
        (name) => name !== '@typescript/dom-lib-generator',
      ),
    );
    const script = join(build.path, 'src/build.ts');
    const source = readFileSync(script, 'utf8');
    writeFileSync(script, registerDedicatedWorker(api, source));
    runDom(build.path);
    return build;
  } catch (error) {
    build.remove();
    throw error;
  }
};

export const webInputs = () => {
  const dependencies = JSON.parse(
    readFileSync(join(local, 'package.json'), 'utf8'),
  ).devDependencies;
  return Object.fromEntries(
    Object.keys(dependencies)
      .sort()
      .map((name) => [
        name,
        name === '@typescript/dom-lib-generator'
          ? revision
          : (JSON.parse(
              readFileSync(
                join(local, 'node_modules', name, 'package.json'),
                'utf8',
              ),
            ).version as string),
      ]),
  );
};
