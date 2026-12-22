/**
 * @license
 * Adapted from undici-types@8.9.0
 * Copyright (c) Matteo Collina and Undici contributors
 * Modifications Copyright 2026-present cueaz
 * SPDX-License-Identifier: MIT
 * See dist/undici-LICENSE.txt in the package.
 */
import { FormData, Headers, Request, Response, fetch } from "../scope.cjs";
import Dispatcher from "./dispatcher.cjs"
import { setGlobalDispatcher, getGlobalDispatcher } from "./global-dispatcher.cjs"
import { setGlobalOrigin, getGlobalOrigin } from "./global-origin.cjs"
import Pool from "./pool.cjs"
import { RedirectHandler, DecoratorHandler } from "./handlers.cjs"
import BalancedPool from "./balanced-pool.cjs"
import RoundRobinPool from "./round-robin-pool.cjs"
import Client from "./client.cjs"
import H2CClient from "./h2c-client.cjs"
import buildConnector from "./connector.cjs"
import errors from "./errors.cjs"
import Agent from "./agent.cjs"
import Dispatcher1Wrapper from "./dispatcher1-wrapper.cjs"
import MockClient from "./mock-client.cjs"
import MockPool from "./mock-pool.cjs"
import MockAgent from "./mock-agent.cjs"
import { SnapshotAgent } from "./snapshot-agent.cjs"
import { MockCallHistory, MockCallHistoryLog } from "./mock-call-history.cjs"
import mockErrors from "./mock-errors.cjs"
import ProxyAgent from "./proxy-agent.cjs"
import Socks5ProxyAgent from "./socks5-proxy-agent.cjs"
import EnvHttpProxyAgent from "./env-http-proxy-agent.cjs"
import RetryHandler from "./retry-handler.cjs"
import RetryAgent from "./retry-agent.cjs"
import { request, pipeline, stream, connect, upgrade } from "./api.cjs"
import interceptors from "./interceptors.cjs"
import CacheInterceptor from "./cache-interceptor.cjs"
declare const cacheStores: {
  MemoryCacheStore: typeof CacheInterceptor.MemoryCacheStore;
  SqliteCacheStore: typeof CacheInterceptor.SqliteCacheStore;
}
export * from "./util.cjs"
export * from "./cookies.cjs"
export * from "./eventsource.cjs"
export * from "./fetch.cjs"
export * from "./formdata.cjs"
export * from "./diagnostics-channel.cjs"
export * from "./websocket.cjs"
export * from "./content-type.cjs"
export * from "./cache.cjs"
export { Interceptable } from "./mock-interceptor.cjs"
declare function globalThisInstall (): void
export { Dispatcher, BalancedPool, RoundRobinPool, Pool, Client, buildConnector, errors, Agent, Dispatcher1Wrapper, request, stream, pipeline, connect, upgrade, setGlobalDispatcher, getGlobalDispatcher, setGlobalOrigin, getGlobalOrigin, interceptors, cacheStores, MockClient, MockPool, MockAgent, SnapshotAgent, MockCallHistory, MockCallHistoryLog, mockErrors, ProxyAgent, Socks5ProxyAgent, EnvHttpProxyAgent, RedirectHandler, DecoratorHandler, RetryHandler, RetryAgent, H2CClient, globalThisInstall as install }
export default Undici
declare namespace Undici {
  const Dispatcher: typeof import("./dispatcher.cjs").default
  const Pool: typeof import("./pool.cjs").default
  const RedirectHandler: typeof import ("./handlers.cjs").RedirectHandler
  const DecoratorHandler: typeof import ("./handlers.cjs").DecoratorHandler
  const RetryHandler: typeof import ("./retry-handler.cjs").default
  const BalancedPool: typeof import("./balanced-pool.cjs").default
  const RoundRobinPool: typeof import("./round-robin-pool.cjs").default
  const Client: typeof import("./client.cjs").default
  const H2CClient: typeof import("./h2c-client.cjs").default
  const buildConnector: typeof import("./connector.cjs").default
  const errors: typeof import("./errors.cjs").default
  const Agent: typeof import("./agent.cjs").default
  const Dispatcher1Wrapper: typeof import("./dispatcher1-wrapper.cjs").default
  const setGlobalDispatcher: typeof import("./global-dispatcher.cjs").setGlobalDispatcher
  const getGlobalDispatcher: typeof import("./global-dispatcher.cjs").getGlobalDispatcher
  const request: typeof import("./api.cjs").request
  const stream: typeof import("./api.cjs").stream
  const pipeline: typeof import("./api.cjs").pipeline
  const connect: typeof import("./api.cjs").connect
  const upgrade: typeof import("./api.cjs").upgrade
  const MockClient: typeof import("./mock-client.cjs").default
  const MockPool: typeof import("./mock-pool.cjs").default
  const MockAgent: typeof import("./mock-agent.cjs").default
  const SnapshotAgent: typeof import("./snapshot-agent.cjs").SnapshotAgent
  const MockCallHistory: typeof import("./mock-call-history.cjs").MockCallHistory
  const MockCallHistoryLog: typeof import("./mock-call-history.cjs").MockCallHistoryLog
  const mockErrors: typeof import("./mock-errors.cjs").default
  const ProxyAgent: typeof import("./proxy-agent.cjs").default
  const Socks5ProxyAgent: typeof import("./socks5-proxy-agent.cjs").default
  const fetch: typeof import("./fetch.cjs").fetch
  const Headers: typeof import("./fetch.cjs").Headers
  const Response: typeof import("./fetch.cjs").Response
  const Request: typeof import("./fetch.cjs").Request
  const FormData: typeof import("./formdata.cjs").FormData
  const caches: typeof import("./cache.cjs").caches
  const interceptors: typeof import("./interceptors.cjs").default
  const cacheStores: {
    MemoryCacheStore: typeof import("./cache-interceptor.cjs").default.MemoryCacheStore,
    SqliteCacheStore: typeof import("./cache-interceptor.cjs").default.SqliteCacheStore
  }
  const install: typeof globalThisInstall
}
