// See https://svelte.dev/docs/kit/types#app.d.ts
import type { Locale } from '#lib/i18n/index.js';

declare global {
  namespace App {
    // interface Error {}
    interface Locals {
      locale: Locale;
    }
    // interface PageData {}
    // interface PageState {}
    // interface Platform {}
  }
}

export {};
