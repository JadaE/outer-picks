// Test-only stand-in for Galaxy Gridiron's app/src/config.ts. GG builds SITE_ORIGIN as `https://${siteSlug}.here.now`
// from its own siteSlug; Outer Picks is configured with that SAME slug, so the test feeds GG the same value.
import generated from '../../../src/appconfig.generated.json';
export const SITE_ORIGIN = `https://${(generated as any).siteSlug}.here.now`;
