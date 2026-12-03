import { createContext } from 'svelte';
import type { I18n } from './index.js';

/** The root layout sets the translator; any component can then call `getI18n()` while it initialises. */
export const [getI18n, setI18n] = createContext<I18n>();
