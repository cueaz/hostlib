/**
 * @license
 * Adapted from undici-types@6.21.0
 * Copyright (c) Matteo Collina and Undici contributors
 * Modifications Copyright 2026-present cueaz
 * SPDX-License-Identifier: MIT
 * See undici-LICENSE.txt in the package.
 */
import Agent from "./agent.cjs"
import Dispatcher from "./dispatcher.cjs"
export default EnvHttpProxyAgent
declare class EnvHttpProxyAgent extends Dispatcher {
  constructor(opts?: EnvHttpProxyAgent.Options)

  dispatch(options: Agent.DispatchOptions, handler: Dispatcher.DispatchHandlers): boolean;
}
declare namespace EnvHttpProxyAgent {
  export interface Options extends Agent.Options {
    /** Overrides the value of the HTTP_PROXY environment variable  */
    httpProxy?: string;
    /** Overrides the value of the HTTPS_PROXY environment variable  */
    httpsProxy?: string;
    /** Overrides the value of the NO_PROXY environment variable  */
    noProxy?: string;
  }
}
