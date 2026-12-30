import { createLog, toBrowserConsole } from '../log.mjs';

/** The log of the page, at the level the server was started with. */
export const log = createLog({ level: document.documentElement.dataset.logLevel, write: toBrowserConsole });
