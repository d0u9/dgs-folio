import { bindPanels } from './page/panels.js';
import { bindReplaceOnFocus } from './page/replace-on-focus.js';
import { Shell } from './page/shell.js';

const shell = new Shell();
bindPanels();
bindReplaceOnFocus();
await shell.start();
