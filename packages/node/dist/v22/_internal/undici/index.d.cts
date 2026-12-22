/**
 * @license
 * Adapted from undici-types@6.21.0
 * Copyright (c) Matteo Collina and Undici contributors
 * Modifications Copyright 2026-present cueaz
 * SPDX-License-Identifier: MIT
 * See undici-LICENSE.txt in the package.
 */
import { File, FormData, Headers, Request, Response, fetch } from "../scope.cjs";
import Dispatcher from"./dispatcher.cjs"
import { setGlobalDispatcher, getGlobalDispatcher } from "./global-dispatcher.cjs"
import { setGlobalOrigin, getGlobalOrigin } from "./global-origin.cjs"
import Pool from"./pool.cjs"
import { RedirectHandler, DecoratorHandler } from "./handlers.cjs"
import BalancedPool from "./balanced-pool.cjs"
import Client from"./client.cjs"
import buildConnector from"./connector.cjs"
import errors from"./errors.cjs"
import Agent from"./agent.cjs"
import MockClient from"./mock-client.cjs"
import MockPool from"./mock-pool.cjs"
import MockAgent from"./mock-agent.cjs"
import mockErrors from"./mock-errors.cjs"
import ProxyAgent from"./proxy-agent.cjs"
import EnvHttpProxyAgent from "./env-http-proxy-agent.cjs"
import RetryHandler from"./retry-handler.cjs"
import RetryAgent from"./retry-agent.cjs"
import { request, pipeline, stream, connect, upgrade } from "./api.cjs"
import interceptors from "./interceptors.cjs"
export * from "./util.cjs"
export * from "./cookies.cjs"
export * from "./eventsource.cjs"
export * from "./fetch.cjs"
export * from "./file.cjs"
export * from "./filereader.cjs"
export * from "./formdata.cjs"
export * from "./diagnostics-channel.cjs"
export * from "./websocket.cjs"
export * from "./content-type.cjs"
export * from "./cache.cjs"
export { Interceptable } from "./mock-interceptor.cjs"
export { Dispatcher, BalancedPool, Pool, Client, buildConnector, errors, Agent, request, stream, pipeline, connect, upgrade, setGlobalDispatcher, getGlobalDispatcher, setGlobalOrigin, getGlobalOrigin, interceptors, MockClient, MockPool, MockAgent, mockErrors, ProxyAgent, EnvHttpProxyAgent, RedirectHandler, DecoratorHandler, RetryHandler, RetryAgent }
export default Undici
declare namespace Undici {
  var Dispatcher: typeof import("./dispatcher.cjs").default
  var Pool: typeof import("./pool.cjs").default;
  var RedirectHandler: typeof import ("./handlers.cjs").RedirectHandler
  var DecoratorHandler: typeof import ("./handlers.cjs").DecoratorHandler
  var RetryHandler: typeof import ("./retry-handler.cjs").default
  var createRedirectInterceptor: typeof import ("./interceptors.cjs").default.createRedirectInterceptor
  var BalancedPool: typeof import("./balanced-pool.cjs").default;
  var Client: typeof import("./client.cjs").default;
  var buildConnector: typeof import("./connector.cjs").default;
  var errors: typeof import("./errors.cjs").default;
  var Agent: typeof import("./agent.cjs").default;
  var setGlobalDispatcher: typeof import("./global-dispatcher.cjs").setGlobalDispatcher;
  var getGlobalDispatcher: typeof import("./global-dispatcher.cjs").getGlobalDispatcher;
  var request: typeof import("./api.cjs").request;
  var stream: typeof import("./api.cjs").stream;
  var pipeline: typeof import("./api.cjs").pipeline;
  var connect: typeof import("./api.cjs").connect;
  var upgrade: typeof import("./api.cjs").upgrade;
  var MockClient: typeof import("./mock-client.cjs").default;
  var MockPool: typeof import("./mock-pool.cjs").default;
  var MockAgent: typeof import("./mock-agent.cjs").default;
  var mockErrors: typeof import("./mock-errors.cjs").default;
  var fetch: typeof import("./fetch.cjs").fetch;
  var Headers: typeof import("./fetch.cjs").Headers;
  var Response: typeof import("./fetch.cjs").Response;
  var Request: typeof import("./fetch.cjs").Request;
  var FormData: typeof import("./formdata.cjs").FormData;
  var File: typeof import("./file.cjs").File;
  var FileReader: typeof import("./filereader.cjs").FileReader;
  var caches: typeof import("./cache.cjs").caches;
  var interceptors: typeof import("./interceptors.cjs").default;
}
