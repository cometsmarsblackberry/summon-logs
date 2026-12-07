// A site named after its domain, such as "logs.example.com", shows the
// top-level domain in its own element, so a theme can style it apart from the
// rest of the name, as many sites do in their wordmark. Other names are shown
// whole.

export interface SiteNameParts {
  /** The name up to its top-level domain, or the whole name. */
  name: string;
  /** The top-level domain with its dot, such as ".com", or an empty string. */
  suffix: string;
}

const DOMAIN_SUFFIX_RE = /^(\S*[^\s.])(\.[a-z]{2,})$/i;

export function splitSiteName(siteName: string): SiteNameParts {
  const match = DOMAIN_SUFFIX_RE.exec(siteName);
  return match ? { name: match[1], suffix: match[2] } : { name: siteName, suffix: '' };
}
