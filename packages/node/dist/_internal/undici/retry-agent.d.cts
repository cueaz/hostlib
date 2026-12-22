// Adapted by hostlib from undici-types@8.9.0
import Dispatcher from "./dispatcher.cjs"
import RetryHandler from "./retry-handler.cjs"
export default RetryAgent
declare class RetryAgent extends Dispatcher {
  constructor (dispatcher: Dispatcher, options?: RetryHandler.RetryOptions)
}
