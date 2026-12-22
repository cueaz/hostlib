// Adapted by hostlib from undici-types@8.9.0
import Dispatcher from "./dispatcher.cjs"
declare function setGlobalDispatcher<DispatcherImplementation extends Dispatcher> (dispatcher: DispatcherImplementation): void
declare function getGlobalDispatcher (): Dispatcher
export {
  getGlobalDispatcher,
  setGlobalDispatcher
}
