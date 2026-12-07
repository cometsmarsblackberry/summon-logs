// The class icons for the preview image, as data: URLs, because satori draws
// only images it is given. Vite inlines them when it builds the server.
import type { ClassIcons } from './previewImage.js';
import scout from '#lib/assets/icons/tf/scout.png?inline';
import soldier from '#lib/assets/icons/tf/soldier.png?inline';
import pyro from '#lib/assets/icons/tf/pyro.png?inline';
import demoman from '#lib/assets/icons/tf/demoman.png?inline';
import heavy from '#lib/assets/icons/tf/heavy.png?inline';
import engineer from '#lib/assets/icons/tf/engineer.png?inline';
import medic from '#lib/assets/icons/tf/medic.png?inline';
import sniper from '#lib/assets/icons/tf/sniper.png?inline';
import spy from '#lib/assets/icons/tf/spy.png?inline';

export const PREVIEW_CLASS_ICONS: ClassIcons = {
  scout,
  soldier,
  pyro,
  demoman,
  heavy,
  heavyweapons: heavy,
  engineer,
  medic,
  sniper,
  spy,
};
