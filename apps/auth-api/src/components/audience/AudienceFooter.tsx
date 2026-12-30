import { Link } from "@tanstack/solid-router";
import { AUDIENCE_TEXT } from "../../lib/audience-pages";
import { COMMERCIAL_LICENSE_ROUTE } from "../../lib/commercial-license";
import { PRIVACY_POLICY_ROUTE } from "../../lib/privacy-policy";
import { TERMS_ROUTE } from "../../lib/terms";
import { useSiteChrome } from "../landing/SiteText";

export function AudienceFooter() {
  const chrome = useSiteChrome();
  const text = () => chrome().text.footer;
  return (
    <footer class="landing-footer audience-footer">
      <div class="audience-footer-inner">
        <p>{text().rights}</p>
        <nav aria-label={AUDIENCE_TEXT.footer.label}>
          <Link to={PRIVACY_POLICY_ROUTE}>{text().links.privacy}</Link>
          <Link to={TERMS_ROUTE}>{text().links.terms}</Link>
          <Link to={COMMERCIAL_LICENSE_ROUTE}>{text().links.commercialLicense}</Link>
          <Link to="/contact">{text().links.contact}</Link>
        </nav>
      </div>
    </footer>
  );
}
