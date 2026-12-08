import { readFileSync } from "node:fs";

const readProductName = () =>
  JSON.parse(
    readFileSync(
      new URL("../src/resources/branding.json", import.meta.url),
      "utf-8"
    )
  ).name;

export const PRODUCT_NAME = readProductName();

// These names refer to upstream services, hardware, or installation types.
const PRODUCT_REFERENCE =
  /(?<!My |Works with )\bHome Assistant\b(?! (?:Link|Cloud|Companion|app\b|App\b|OS\b|Operating System|Supervised|Container|Core\b|Supervisor|Cast\b|Green\b|Yellow\b|Blue\b|Connect\b|Voice\b|SkyConnect\b))/g;

export const brandTranslations = (
  data,
  key = "",
  productName = readProductName()
) => {
  if (
    key.startsWith("ui.panel.config.cloud.") ||
    key === "ui.panel.config.info.upstream_credit" ||
    key.startsWith("ui.panel.page-onboarding.analytics.")
  ) {
    return data;
  }
  if (typeof data === "string") {
    return data.replace(PRODUCT_REFERENCE, () => productName);
  }
  if (data === null || typeof data !== "object") {
    return data;
  }
  return Object.fromEntries(
    Object.entries(data).map(([name, value]) => [
      name,
      brandTranslations(value, key ? `${key}.${name}` : name, productName),
    ])
  );
};
