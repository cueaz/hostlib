/**
 * @license
 * Adapted from @cloudflare/workers-types@5.20261217.1/index.d.ts
 * Copyright (c) Cloudflare. All rights reserved.
 * Copyright (c) Microsoft Corporation. All rights reserved.
 * Modifications Copyright 2026-present cueaz
 * SPDX-License-Identifier: MIT AND Apache-2.0
 * See dist/workerd-LICENSE.txt in the package.
 */
import type { Cloudflare, Rpc, CloudflareWorkersModule as Workers } from '../globals.js';
export type RpcStub<T extends Rpc.Stubable> = Workers.RpcStub<T>;
export type RpcTarget = Workers.RpcTarget;
export type WorkerEntrypoint<Env = Cloudflare.Env, Props = {}> = Workers.WorkerEntrypoint<Env, Props>;
export type DurableObject<Env = Cloudflare.Env, Props = {}> = Workers.DurableObject<Env, Props>;
export type WorkflowDurationLabel = Workers.WorkflowDurationLabel;
export type WorkflowSleepDuration = Workers.WorkflowSleepDuration;
export type WorkflowDelayDuration = Workers.WorkflowDelayDuration;
export type WorkflowDynamicDelayContext = Workers.WorkflowDynamicDelayContext;
export type WorkflowDelayFunction = Workers.WorkflowDelayFunction;
export type WorkflowTimeoutDuration = Workers.WorkflowTimeoutDuration;
export type WorkflowRetentionDuration = Workers.WorkflowRetentionDuration;
export type WorkflowBackoff = Workers.WorkflowBackoff;
export type WorkflowStepSensitivity = Workers.WorkflowStepSensitivity;
export type WorkflowStepConfig = Workers.WorkflowStepConfig;
export type WorkflowStepConfigWithStaticDelay = Workers.WorkflowStepConfigWithStaticDelay;
export type WorkflowStepConfigWithDelayFunction = Workers.WorkflowStepConfigWithDelayFunction;
export type WorkflowStepRollbackConfig = Workers.WorkflowStepRollbackConfig;
export type WorkflowCronSchedule = Workers.WorkflowCronSchedule;
export type WorkflowEvent<T> = Workers.WorkflowEvent<T>;
export type WorkflowStepEvent<T> = Workers.WorkflowStepEvent<T>;
export type WorkflowStepContext<Delay = WorkflowDelayDuration | number> = Workers.WorkflowStepContext<Delay>;
export type WorkflowRollbackContext<T = unknown, Delay = WorkflowDelayDuration | number> = Workers.WorkflowRollbackContext<T, Delay>;
export type WorkflowRollbackHandler<T = unknown, Delay = WorkflowDelayDuration | number> = Workers.WorkflowRollbackHandler<T, Delay>;
export type WorkflowStepRollbackOptions<T = unknown, Delay = WorkflowDelayDuration | number> = Workers.WorkflowStepRollbackOptions<T, Delay>;
export type WorkflowStep = Workers.WorkflowStep;
export type WorkflowInstanceStatus = Workers.WorkflowInstanceStatus;
export type WorkflowEntrypoint<Env = unknown, T extends Rpc.Serializable<T> | unknown = unknown> = Workers.WorkflowEntrypoint<Env, T>;
export declare const DurableObject: typeof Workers.DurableObject;
export declare const RpcStub: typeof Workers.RpcStub;
export declare const RpcTarget: typeof Workers.RpcTarget;
export declare const WorkerEntrypoint: typeof Workers.WorkerEntrypoint;
export declare const WorkflowEntrypoint: typeof Workers.WorkflowEntrypoint;
export declare const cache: typeof Workers.cache;
export declare const env: typeof Workers.env;
export declare const exports: typeof Workers.exports;
export declare const tracing: typeof Workers.tracing;
export declare const waitUntil: typeof Workers.waitUntil;
export declare const withEnv: typeof Workers.withEnv;
export declare const withEnvAndExports: typeof Workers.withEnvAndExports;
export declare const withExports: typeof Workers.withExports;
