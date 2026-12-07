// See https://svelte.dev/docs/kit/types#app.d.ts
import type { Locale } from '#lib/i18n/index.js';

declare global {
  namespace App {
    // interface Error {}
    interface Locals {
      locale: Locale;
    }
    interface PageData {
      /** The page's own description and link preview text, instead of the site's. */
      description?: string;
      /** The page's own link preview image, instead of OG_IMAGE_URL. */
      image?: { url: string; width: number; height: number; alt: string };
    }
    // interface PageState {}
    // interface Platform {}
  }
}

export {};
