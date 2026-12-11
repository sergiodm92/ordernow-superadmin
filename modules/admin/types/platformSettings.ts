import type { Schemas } from "@/types/api";

/** GET /platform-settings/contact: how OrderNow can be reached. A `null` field is not shown by the public pages. */
export type ContactInfo = Schemas["ContactInfoDto"];

/** PUT /platform-settings/contact body: a partial update. Absent keeps the field; `null` (or empty text) clears it. */
export type UpdateContactInfoPayload = Schemas["UpdateContactInfoDto"];

/** One payment period and the percent off the list price for paying it at once. */
export type BillingTerm = Schemas["BillingTermDto"];

/** GET /platform-settings/billing-terms: the periods (1, 3, 6 and 12 months), the monthly one always 0 %. */
export type BillingTerms = Schemas["BillingTermsDto"];

/** PUT /platform-settings/billing-terms body: the periods to change (3, 6 or 12 months). */
export type UpdateBillingTermsPayload = Schemas["UpdateBillingTermsDto"];

/** The periods that can carry a discount: every one but the monthly payment, which is the list price. */
export type DiscountedTermMonths = UpdateBillingTermsPayload["terms"][number]["months"];

/** One line the pricing page can say a plan has. `code` is its stable id (what a plan stores); the order is `displayOrder`. */
export type PricingFeature = Schemas["PricingFeatureDto"];

/** POST /platform-settings/pricing-features body: the line in both languages. The backend generates the code and puts it last. */
export type CreatePricingFeaturePayload = Schemas["CreatePricingFeatureDto"];

/** PUT /platform-settings/pricing-features/{code} body: a partial update. The code never changes. */
export type UpdatePricingFeaturePayload = Schemas["UpdatePricingFeatureDto"];

/** DELETE /platform-settings/pricing-features/{code} answer: how many plans listed it and no longer do. */
export type DeletedPricingFeature = Schemas["DeletedPricingFeatureDto"];
